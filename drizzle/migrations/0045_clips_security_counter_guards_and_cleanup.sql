-- Migration 0045: Clips Security Hardening, Counter Tamper Guards, Visibility-Scoped Replies & Storage Cleanup
-- Additive, idempotent, zero destructive drops.
--
-- Rollback strategy:
--   DROP TRIGGER IF EXISTS trg_ping_clips_guard_server_fields ON public.ping_clips;
--   DROP TRIGGER IF EXISTS trg_ping_clips_enqueue_media_cleanup ON public.ping_clips;
--   DROP FUNCTION IF EXISTS public.guard_ping_clip_server_fields();
--   DROP FUNCTION IF EXISTS public.enqueue_deleted_clip_media_cleanup();
--   DROP INDEX IF EXISTS public.clip_reports_open_unique_idx;

-- =============================================================================
-- 1. Block direct client manipulation of Clip counters, hidden_at, and creator_id
-- =============================================================================
CREATE OR REPLACE FUNCTION public.guard_ping_clip_server_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_is_admin boolean := false;
BEGIN
  -- Allow trusted internal triggers (pg_trigger_depth() > 1) and service_role operations
  IF pg_trigger_depth() > 1 OR v_role = 'service_role' OR current_user = 'postgres' THEN
    RETURN NEW;
  END IF;

  -- Check if caller is an active platform admin
  IF auth.uid() IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('admin', 'super_admin')
    ) INTO v_is_admin;
  END IF;

  IF NOT v_is_admin THEN
    -- Prevent ownership transfer or moderation bypass
    NEW.creator_id := OLD.creator_id;
    NEW.hidden_at := OLD.hidden_at;
    -- Prevent direct counter inflation/tampering; counters are maintained strictly by triggers/RPCs
    NEW.views_count := OLD.views_count;
    NEW.likes_count := OLD.likes_count;
    NEW.replies_count := OLD.replies_count;
    NEW.shares_count := OLD.shares_count;
    NEW.saves_count := OLD.saves_count;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ping_clips_guard_server_fields ON public.ping_clips;
CREATE TRIGGER trg_ping_clips_guard_server_fields
  BEFORE UPDATE ON public.ping_clips
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_ping_clip_server_fields();

-- =============================================================================
-- 2. Enforce parent Clip visibility on clip_replies SELECT & INSERT
-- =============================================================================
DROP POLICY IF EXISTS "Visible clip replies readable" ON public.clip_replies;
CREATE POLICY "Visible clip replies readable"
  ON public.clip_replies FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.ping_clips c
      WHERE c.id = clip_replies.clip_id
        AND c.hidden_at IS NULL
        AND (
          c.visibility = 'public'
          OR c.creator_id = auth.uid()
          OR (
            c.visibility = 'followers'
            AND auth.uid() IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.follows f
              WHERE f.follower_id = auth.uid() AND f.following_id = c.creator_id
            )
          )
        )
    )
  );

DROP POLICY IF EXISTS "Authenticated users reply to visible clips" ON public.clip_replies;
CREATE POLICY "Authenticated users reply to visible clips"
  ON public.clip_replies FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1
      FROM public.ping_clips c
      WHERE c.id = clip_replies.clip_id
        AND c.hidden_at IS NULL
        AND (
          c.visibility = 'public'
          OR c.creator_id = auth.uid()
          OR (
            c.visibility = 'followers'
            AND EXISTS (
              SELECT 1 FROM public.follows f
              WHERE f.follower_id = auth.uid() AND f.following_id = c.creator_id
            )
          )
        )
    )
  );

-- =============================================================================
-- 3. Prevent duplicate open abuse reports per user per Clip
-- =============================================================================
CREATE UNIQUE INDEX IF NOT EXISTS clip_reports_open_unique_idx
  ON public.clip_reports (clip_id, reporter_id)
  WHERE resolved_at IS NULL;

-- =============================================================================
-- 4. Queue owned Storage media cleanup when a Clip is deleted
-- =============================================================================
CREATE OR REPLACE FUNCTION public.enqueue_deleted_clip_media_cleanup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_marker constant text := '/storage/v1/object/public/media/';
  v_video_key text;
  v_poster_key text;
BEGIN
  IF to_regclass('public.media_deletion_queue') IS NULL THEN
    RETURN OLD;
  END IF;

  IF OLD.video_url IS NOT NULL AND position(v_marker in OLD.video_url) > 0 THEN
    v_video_key := split_part(OLD.video_url, v_marker, 2);
    IF v_video_key LIKE (OLD.creator_id::text || '/%') THEN
      INSERT INTO public.media_deletion_queue (provider, bucket, object_key, reason, eligible_at)
      VALUES ('supabase_storage', 'media', v_video_key, 'clip_deleted', now())
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  IF OLD.poster_url IS NOT NULL AND position(v_marker in OLD.poster_url) > 0 THEN
    v_poster_key := split_part(OLD.poster_url, v_marker, 2);
    IF v_poster_key LIKE (OLD.creator_id::text || '/%') THEN
      INSERT INTO public.media_deletion_queue (provider, bucket, object_key, reason, eligible_at)
      VALUES ('supabase_storage', 'media', v_poster_key, 'clip_poster_deleted', now())
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_ping_clips_enqueue_media_cleanup ON public.ping_clips;
CREATE TRIGGER trg_ping_clips_enqueue_media_cleanup
  AFTER DELETE ON public.ping_clips
  FOR EACH ROW
  EXECUTE FUNCTION public.enqueue_deleted_clip_media_cleanup();

-- =============================================================================
-- 5. Ensure public media bucket supports M4V alongside MP4/WebM/QuickTime
-- =============================================================================
UPDATE storage.buckets
SET allowed_mime_types = array(
  SELECT DISTINCT m
  FROM unnest(
    COALESCE(allowed_mime_types, ARRAY[]::text[]) ||
    ARRAY['video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v']::text[]
  ) AS m
)
WHERE id = 'media';
