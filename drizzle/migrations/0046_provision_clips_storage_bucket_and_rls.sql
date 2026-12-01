-- ==============================================================================
-- Migration 0046: Provision Dedicated 'clips' Storage Bucket, Owner-Scoped RLS,
-- Audience Access Helper & Multi-Bucket Clip Deletion Cleanup
--
-- Forward-only, idempotent SQL migration. Rollback strategy:
--   DROP POLICY IF EXISTS "Clips owners read own objects" ON storage.objects;
--   DROP POLICY IF EXISTS "Clips owners upload own videos" ON storage.objects;
--   DROP POLICY IF EXISTS "Clips owners update own videos" ON storage.objects;
--   DROP POLICY IF EXISTS "Clips owners delete own videos" ON storage.objects;
--   DROP FUNCTION IF EXISTS public.can_access_clip_storage_object(text);
--   (Keep storage.buckets row to avoid breaking existing Clip URLs.)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. PROVISION DEDICATED 'clips' BUCKET WITH VIDEO/POSTER MIME ALLOWLIST & 50MB CAP
-- ------------------------------------------------------------------------------

INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'clips',
  'clips',
  true,
  52428800,
  ARRAY[
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'video/x-m4v',
    'image/jpeg',
    'image/webp',
    'image/png'
  ]::text[]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ------------------------------------------------------------------------------
-- 2. OWNER-SCOPED STORAGE RLS ON 'clips' (BLOCKS BUCKET-WIDE ENUMERATION)
--    Canonical object key: {creator_user_id}/clips/{unique_filename}
-- ------------------------------------------------------------------------------

DROP POLICY IF EXISTS "Clips owners read own objects" ON storage.objects;
CREATE POLICY "Clips owners read own objects" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'clips'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "Clips owners upload own videos" ON storage.objects;
CREATE POLICY "Clips owners upload own videos" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'clips'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "Clips owners update own videos" ON storage.objects;
CREATE POLICY "Clips owners update own videos" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'clips'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'clips'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "Clips owners delete own videos" ON storage.objects;
CREATE POLICY "Clips owners delete own videos" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'clips'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ------------------------------------------------------------------------------
-- 3. AUDIENCE-AWARE CLIP STORAGE ACCESS HELPER (FOR GATED / SIGNED ACCESS)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.can_access_clip_storage_object(
  p_object_name text
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_parts text[];
  v_owner_text text;
  v_clip record;
BEGIN
  IF p_object_name IS NULL OR btrim(p_object_name) = '' THEN
    RETURN false;
  END IF;

  -- Deny access if object is queued for deletion
  IF to_regprocedure('public.is_storage_object_pending_deletion(text,text)') IS NOT NULL
     AND public.is_storage_object_pending_deletion('clips', p_object_name) THEN
    RETURN false;
  END IF;

  v_parts := storage.foldername(p_object_name);
  v_owner_text := v_parts[1];

  IF v_caller IS NOT NULL AND v_owner_text = v_caller::text THEN
    RETURN true;
  END IF;

  IF to_regclass('public.ping_clips') IS NULL THEN
    RETURN false;
  END IF;

  SELECT c.id, c.creator_id, c.visibility, c.hidden_at
  INTO v_clip
  FROM public.ping_clips c
  WHERE (
    c.video_url LIKE '%/storage/v1/object/public/clips/' || p_object_name
    OR c.poster_url LIKE '%/storage/v1/object/public/clips/' || p_object_name
    OR c.video_url = 'storage://clips/' || p_object_name
    OR c.poster_url = 'storage://clips/' || p_object_name
  )
  ORDER BY c.created_at DESC
  LIMIT 1;

  IF NOT FOUND OR v_clip.hidden_at IS NOT NULL THEN
    RETURN false;
  END IF;

  IF v_caller IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.user_blocks ub
    WHERE (ub.blocker_id = v_clip.creator_id AND ub.blocked_id = v_caller)
       OR (ub.blocker_id = v_caller AND ub.blocked_id = v_clip.creator_id)
  ) THEN
    RETURN false;
  END IF;

  IF v_clip.visibility = 'public' THEN
    RETURN true;
  END IF;

  IF v_clip.visibility = 'followers' AND v_caller IS NOT NULL THEN
    RETURN EXISTS (
      SELECT 1 FROM public.follows f
      WHERE f.follower_id = v_caller
        AND f.following_id = v_clip.creator_id
    );
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.can_access_clip_storage_object(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_access_clip_storage_object(text) TO anon, authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 4. UPGRADE DELETED CLIP CLEANUP TRIGGER TO ENQUEUE BOTH 'clips' AND 'media' KEYS
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.enqueue_deleted_clip_media()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bucket text;
  v_key text;
  v_url text;
  v_marker text;
  v_idx integer;
BEGIN
  IF to_regclass('public.media_deletion_queue') IS NULL THEN
    RETURN OLD;
  END IF;

  FOREACH v_url IN ARRAY ARRAY[OLD.video_url, OLD.poster_url]
  LOOP
    IF v_url IS NULL OR btrim(v_url) = '' THEN
      CONTINUE;
    END IF;

    v_bucket := NULL;
    v_key := NULL;

    FOREACH v_marker IN ARRAY ARRAY['/storage/v1/object/public/clips/', '/storage/v1/object/public/media/']
    LOOP
      v_idx := strpos(v_url, v_marker);
      IF v_idx > 0 THEN
        v_bucket := CASE WHEN v_marker LIKE '%/clips/' THEN 'clips' ELSE 'media' END;
        v_key := split_part(substr(v_url, v_idx + length(v_marker)), '?', 1);
        EXIT;
      END IF;
    END LOOP;

    IF v_bucket IS NOT NULL
       AND v_key IS NOT NULL
       AND v_key <> ''
       AND position('..' IN v_key) = 0
       AND v_key LIKE OLD.creator_id::text || '/%' THEN
      INSERT INTO public.media_deletion_queue (
        provider,
        bucket,
        object_key,
        reason,
        requested_by
      )
      VALUES (
        'supabase_storage',
        v_bucket,
        v_key,
        'clip_deleted',
        OLD.creator_id
      )
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;

  RETURN OLD;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.ping_clips') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_ping_clips_enqueue_media_cleanup ON public.ping_clips;
    CREATE TRIGGER trg_ping_clips_enqueue_media_cleanup
      AFTER DELETE ON public.ping_clips
      FOR EACH ROW
      EXECUTE FUNCTION public.enqueue_deleted_clip_media();
  END IF;
END;
$$;
