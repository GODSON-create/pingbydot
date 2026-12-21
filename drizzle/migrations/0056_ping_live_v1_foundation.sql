-- =============================================================================
-- Migration 0056: Ping Live V1 — Real Streaming Foundation
--
-- Scope:
--   - Creates server-authoritative live streaming tables:
--       public.live_streams
--       public.live_stream_participants
--       public.live_stream_comments
--       public.live_stream_reports
--       public.live_stream_viewer_buckets
--   - Adds strict RLS policies, indexes, constraints, and server-side helpers:
--       public.can_view_live_stream(uuid, uuid)
--       public.live_stream_refresh_viewer_count(uuid)
--       public.cleanup_abandoned_live_streams(integer)
--   - Enforces comment rate limiting at the database boundary (max 5 / 10s).
--   - Preserves all wallet, Paystack, affiliate Diamond, and financial objects
--     completely untouched.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.live_streams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  hub_id uuid NULL REFERENCES public.hubs(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
  cover_image_url text NULL CHECK (cover_image_url IS NULL OR char_length(cover_image_url) <= 2048),
  visibility text NOT NULL DEFAULT 'public'
    CHECK (visibility IN ('public', 'followers', 'hub', 'private')),
  status text NOT NULL DEFAULT 'idle'
    CHECK (status IN ('idle', 'preparing', 'live', 'ending', 'ended')),
  provider text NOT NULL DEFAULT 'livekit'
    CHECK (provider IN ('livekit')),
  room_name text NOT NULL UNIQUE CHECK (char_length(trim(room_name)) BETWEEN 3 AND 160),
  announcement_ping_id uuid NULL REFERENCES public.pings(id) ON DELETE SET NULL,
  allow_comments boolean NOT NULL DEFAULT true,
  allow_cohosts boolean NOT NULL DEFAULT true,
  scheduled_at timestamptz NULL,
  started_at timestamptz NULL,
  ended_at timestamptz NULL,
  last_host_heartbeat_at timestamptz NULL,
  ended_reason text NULL CHECK (
    ended_reason IS NULL OR ended_reason IN (
      'host_ended',
      'abandoned_timeout',
      'moderation',
      'provider_error',
      'room_finished'
    )
  ),
  viewer_count integer NOT NULL DEFAULT 0 CHECK (viewer_count >= 0),
  peak_viewer_count integer NOT NULL DEFAULT 0 CHECK (peak_viewer_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT live_streams_hub_required_for_hub_visibility
    CHECK (visibility <> 'hub' OR hub_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS live_streams_status_started_idx
  ON public.live_streams (status, started_at DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS live_streams_host_created_idx
  ON public.live_streams (host_id, created_at DESC);
CREATE INDEX IF NOT EXISTS live_streams_hub_status_idx
  ON public.live_streams (hub_id, status)
  WHERE hub_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS live_streams_heartbeat_active_idx
  ON public.live_streams (last_host_heartbeat_at)
  WHERE status IN ('preparing', 'live');

CREATE TABLE IF NOT EXISTS public.live_stream_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stream_id uuid NOT NULL REFERENCES public.live_streams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'viewer'
    CHECK (role IN ('host', 'cohost', 'moderator', 'viewer')),
  state text NOT NULL DEFAULT 'invited'
    CHECK (state IN ('invited', 'joined', 'left', 'removed', 'banned')),
  can_publish boolean NOT NULL DEFAULT false,
  invited_by uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  joined_at timestamptz NULL,
  last_seen_at timestamptz NULL,
  left_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT live_stream_participants_stream_user_unique UNIQUE (stream_id, user_id)
);

CREATE INDEX IF NOT EXISTS live_stream_participants_stream_role_idx
  ON public.live_stream_participants (stream_id, role, state);
CREATE INDEX IF NOT EXISTS live_stream_participants_user_idx
  ON public.live_stream_participants (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.live_stream_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stream_id uuid NOT NULL REFERENCES public.live_streams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 400),
  is_pinned boolean NOT NULL DEFAULT false,
  deleted_at timestamptz NULL,
  deleted_by uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS live_stream_comments_stream_created_idx
  ON public.live_stream_comments (stream_id, created_at DESC);
CREATE INDEX IF NOT EXISTS live_stream_comments_rate_limit_idx
  ON public.live_stream_comments (stream_id, user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.live_stream_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stream_id uuid NOT NULL REFERENCES public.live_streams(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (char_length(trim(reason)) BETWEEN 3 AND 120),
  details text NOT NULL DEFAULT '' CHECK (char_length(details) <= 1000),
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS live_stream_reports_stream_status_idx
  ON public.live_stream_reports (stream_id, status, created_at DESC);

-- Scalable active-viewer heartbeat bucket table (avoids single Supabase Presence channel bottlenecks)
CREATE TABLE IF NOT EXISTS public.live_stream_viewer_buckets (
  stream_id uuid NOT NULL REFERENCES public.live_streams(id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bucket_shard smallint NOT NULL DEFAULT 0 CHECK (bucket_shard BETWEEN 0 AND 15),
  last_heartbeat_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (stream_id, viewer_id)
);

CREATE INDEX IF NOT EXISTS live_stream_viewer_buckets_active_idx
  ON public.live_stream_viewer_buckets (stream_id, last_heartbeat_at DESC);

-- -----------------------------------------------------------------------------
-- Authorization & Lifecycle Helper Functions
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.can_view_live_stream(
  p_stream_id uuid,
  p_viewer_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_stream record;
  v_blocked boolean := false;
  v_participant record;
BEGIN
  SELECT id, host_id, hub_id, visibility, status
  INTO v_stream
  FROM public.live_streams
  WHERE id = p_stream_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Host always sees own stream
  IF p_viewer_id IS NOT NULL AND p_viewer_id = v_stream.host_id THEN
    RETURN true;
  END IF;

  -- Reject blocked relationships in either direction when viewer is authenticated
  IF p_viewer_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.blocks b
      WHERE (b.blocker_id = v_stream.host_id AND b.blocked_id = p_viewer_id)
         OR (b.blocker_id = p_viewer_id AND b.blocked_id = v_stream.host_id)
    ) INTO v_blocked;
    IF v_blocked THEN
      RETURN false;
    END IF;

    SELECT role, state
    INTO v_participant
    FROM public.live_stream_participants p
    WHERE p.stream_id = p_stream_id
      AND p.user_id = p_viewer_id;

    IF FOUND AND v_participant.state IN ('banned', 'removed') THEN
      RETURN false;
    END IF;
  END IF;

  IF v_stream.visibility = 'public' THEN
    RETURN true;
  END IF;

  -- Non-public streams always require authentication
  IF p_viewer_id IS NULL THEN
    RETURN false;
  END IF;

  IF v_stream.visibility = 'followers' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.follows f
      WHERE f.follower_id = p_viewer_id
        AND f.following_id = v_stream.host_id
    );
  END IF;

  IF v_stream.visibility = 'hub' THEN
    RETURN v_stream.hub_id IS NOT NULL AND EXISTS (
      SELECT 1
      FROM public.hub_members m
      WHERE m.hub_id = v_stream.hub_id
        AND m.user_id = p_viewer_id
        AND coalesce(m.status, 'active') = 'active'
    );
  END IF;

  IF v_stream.visibility = 'private' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.live_stream_participants p
      WHERE p.stream_id = p_stream_id
        AND p.user_id = p_viewer_id
        AND p.state IN ('invited', 'joined', 'left')
    );
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.live_stream_refresh_viewer_count(
  p_stream_id uuid,
  p_stale_seconds integer DEFAULT 60
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer := 0;
  v_window integer := greatest(15, least(coalesce(p_stale_seconds, 60), 300));
BEGIN
  DELETE FROM public.live_stream_viewer_buckets
  WHERE stream_id = p_stream_id
    AND last_heartbeat_at < now() - make_interval(secs => v_window);

  SELECT count(*)::integer
  INTO v_count
  FROM public.live_stream_viewer_buckets
  WHERE stream_id = p_stream_id;

  UPDATE public.live_streams
  SET viewer_count = v_count,
      peak_viewer_count = greatest(peak_viewer_count, v_count),
      updated_at = now()
  WHERE id = p_stream_id;

  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.cleanup_abandoned_live_streams(
  p_idle_seconds integer DEFAULT 180
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_affected integer := 0;
  v_threshold integer := greatest(60, least(coalesce(p_idle_seconds, 180), 3600));
BEGIN
  WITH terminated AS (
    UPDATE public.live_streams
    SET status = 'ended',
        ended_at = coalesce(ended_at, now()),
        ended_reason = coalesce(ended_reason, 'abandoned_timeout'),
        viewer_count = 0,
        updated_at = now()
    WHERE status IN ('preparing', 'live')
      AND coalesce(last_host_heartbeat_at, started_at, updated_at, created_at)
          < now() - make_interval(secs => v_threshold)
    RETURNING id
  )
  SELECT count(*)::integer INTO v_affected FROM terminated;

  IF v_affected > 0 THEN
    DELETE FROM public.live_stream_viewer_buckets b
    USING public.live_streams s
    WHERE b.stream_id = s.id
      AND s.status = 'ended';
  END IF;

  RETURN v_affected;
END;
$$;

-- Enforce live comment rate limiting at DB layer (max 5 comments per 10s per user per stream)
CREATE OR REPLACE FUNCTION public.enforce_live_comment_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_recent integer := 0;
BEGIN
  SELECT count(*)::integer
  INTO v_recent
  FROM public.live_stream_comments
  WHERE stream_id = NEW.stream_id
    AND user_id = NEW.user_id
    AND created_at >= now() - interval '10 seconds';

  IF v_recent >= 5 THEN
    RAISE EXCEPTION 'Too many live comments. Please slow down.'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_live_comment_rate_limit ON public.live_stream_comments;
CREATE TRIGGER trg_live_comment_rate_limit
  BEFORE INSERT ON public.live_stream_comments
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_live_comment_rate_limit();

-- -----------------------------------------------------------------------------
-- Row Level Security & Least-Privilege Grants
-- -----------------------------------------------------------------------------

ALTER TABLE public.live_streams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_stream_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_stream_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_stream_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_stream_viewer_buckets ENABLE ROW LEVEL SECURITY;

-- Revoke all direct client write privileges on server-authoritative streaming tables
REVOKE ALL ON public.live_streams FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.live_stream_participants FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.live_stream_viewer_buckets FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.live_stream_comments FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.live_stream_reports FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.live_streams TO anon, authenticated;
GRANT SELECT ON public.live_stream_participants TO authenticated;
GRANT SELECT ON public.live_stream_comments TO anon, authenticated;
GRANT INSERT ON public.live_stream_comments TO authenticated;
GRANT SELECT, INSERT ON public.live_stream_reports TO authenticated;

GRANT ALL ON public.live_streams TO service_role;
GRANT ALL ON public.live_stream_participants TO service_role;
GRANT ALL ON public.live_stream_viewer_buckets TO service_role;
GRANT ALL ON public.live_stream_comments TO service_role;
GRANT ALL ON public.live_stream_reports TO service_role;

-- Function execute grants (no public execution of maintenance/count RPCs)
REVOKE ALL ON FUNCTION public.can_view_live_stream(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_view_live_stream(uuid, uuid) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.live_stream_refresh_viewer_count(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.live_stream_refresh_viewer_count(uuid, integer) TO service_role;

REVOKE ALL ON FUNCTION public.cleanup_abandoned_live_streams(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_abandoned_live_streams(integer) TO service_role;

-- Policies: live_streams (server-only mutations via service_role)
DROP POLICY IF EXISTS "Viewable live streams readable" ON public.live_streams;
CREATE POLICY "Viewable live streams readable"
  ON public.live_streams
  FOR SELECT
  TO anon, authenticated
  USING (public.can_view_live_stream(id, auth.uid()));

-- Policies: live_stream_participants (host/cohost/moderator or self only)
DROP POLICY IF EXISTS "Stream participants readable by authorized users" ON public.live_stream_participants;
CREATE POLICY "Stream participants readable by authorized users"
  ON public.live_stream_participants
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM public.live_streams s
      WHERE s.id = stream_id AND s.host_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.live_stream_participants self_p
      WHERE self_p.stream_id = live_stream_participants.stream_id
        AND self_p.user_id = auth.uid()
        AND self_p.role IN ('host', 'moderator')
        AND self_p.state IN ('invited', 'joined')
    )
  );

-- Policies: live_stream_comments
DROP POLICY IF EXISTS "Visible live stream comments readable" ON public.live_stream_comments;
CREATE POLICY "Visible live stream comments readable"
  ON public.live_stream_comments
  FOR SELECT
  TO anon, authenticated
  USING (
    deleted_at IS NULL
    AND public.can_view_live_stream(stream_id, auth.uid())
  );

DROP POLICY IF EXISTS "Authorized viewers post live comments" ON public.live_stream_comments;
CREATE POLICY "Authorized viewers post live comments"
  ON public.live_stream_comments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND deleted_at IS NULL
    AND public.can_view_live_stream(stream_id, auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.live_streams s
      WHERE s.id = stream_id
        AND s.status = 'live'
        AND s.allow_comments = true
    )
  );

-- Policies: live_stream_reports
DROP POLICY IF EXISTS "Reporters read own live stream reports" ON public.live_stream_reports;
CREATE POLICY "Reporters read own live stream reports"
  ON public.live_stream_reports
  FOR SELECT
  TO authenticated
  USING (auth.uid() = reporter_id);

DROP POLICY IF EXISTS "Authorized viewers submit live stream reports" ON public.live_stream_reports;
CREATE POLICY "Authorized viewers submit live stream reports"
  ON public.live_stream_reports
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = reporter_id
    AND public.can_view_live_stream(stream_id, auth.uid())
  );

-- Realtime publication (stream metadata & live comments only; viewer counts aggregated via DB buckets)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'live_streams'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.live_streams;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'live_stream_comments'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.live_stream_comments;
    END IF;
  END IF;
END;
$$;
