-- ==============================================================================
-- Migration 0051: Ping Shield Authorization Hardening (Moments, Signals & Receipts)
--
-- Reconciles the remaining authorization protections from the Ping Shield audit
-- cleanly on top of migrations 0042 (Moments/Hubs/Signals restoration) and
-- 0050 (Launch Readiness Security & Entitlement Unification), without
-- regressing 0050's private-profile, block, or highlighted-Moment guarantees
-- and without breaking 0042's public Signal read analytics.
--
-- Forward-only, idempotent SQL migration. Rollback strategy:
--   Restore prior policies from 0011/0012/0042/0050 and re-grant direct
--   INSERT privileges on signal_reads/moment_views/ping_read_receipts if needed.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. CENTRALIZED, CALLER-BOUND MOMENT VISIBILITY PREDICATE
--    Preserves ALL 0050 H-4 guards (deleted_at, expiry OR visible highlight,
--    mutual blocks, private-profile protection, followers, active hub member,
--    close circle) while preventing cross-user probing via explicit _viewer.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_view_moment(
  _moment_id uuid,
  _viewer uuid DEFAULT auth.uid()
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_is_service boolean := (coalesce(auth.role(), '') = 'service_role' OR current_user = 'service_role');
  v_moment public.moments;
  v_profile_visibility text;
BEGIN
  IF _moment_id IS NULL THEN
    RETURN false;
  END IF;

  -- Non-service callers may only evaluate visibility for themselves (never probe another user).
  IF NOT v_is_service AND _viewer IS DISTINCT FROM v_caller THEN
    RETURN false;
  END IF;

  SELECT *
  INTO v_moment
  FROM public.moments m
  WHERE m.id = _moment_id
    AND m.deleted_at IS NULL;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Author can always view their own non-deleted Moment (including expired ones).
  IF _viewer IS NOT NULL AND v_moment.author_id = _viewer THEN
    RETURN true;
  END IF;

  -- Enforce expiry unless the Moment is preserved in a highlight visible to _viewer.
  IF v_moment.expires_at IS NOT NULL AND v_moment.expires_at <= now() THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.highlight_items hi
      JOIN public.highlights h ON h.id = hi.highlight_id
      WHERE hi.moment_id = v_moment.id
        AND (
          h.is_private = false
          OR (_viewer IS NOT NULL AND h.user_id = _viewer)
        )
    ) THEN
      RETURN false;
    END IF;
  END IF;

  -- Block check (mutual block denies Moment access).
  IF _viewer IS NOT NULL AND public.has_block_between(v_moment.author_id, _viewer) THEN
    RETURN false;
  END IF;

  -- Audience-specific checks.
  IF v_moment.audience = 'public' THEN
    SELECT coalesce(p.profile_visibility, 'public')
    INTO v_profile_visibility
    FROM public.profiles p
    WHERE p.id = v_moment.author_id;

    IF NOT FOUND THEN
      RETURN false;
    END IF;

    IF v_profile_visibility = 'public' THEN
      RETURN true;
    END IF;

    IF _viewer IS NULL THEN
      RETURN false;
    END IF;

    IF v_profile_visibility = 'followers' THEN
      RETURN EXISTS (
        SELECT 1
        FROM public.follows f
        WHERE f.follower_id = _viewer
          AND f.following_id = v_moment.author_id
      );
    END IF;

    IF v_profile_visibility = 'private' THEN
      RETURN public.is_mutual_follow(_viewer, v_moment.author_id);
    END IF;

    RETURN false;
  END IF;

  IF _viewer IS NULL THEN
    RETURN false;
  END IF;

  IF v_moment.audience = 'followers' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.follows f
      WHERE f.follower_id = _viewer
        AND f.following_id = v_moment.author_id
    );
  END IF;

  IF v_moment.audience = 'hub' THEN
    RETURN v_moment.hub_id IS NOT NULL AND EXISTS (
      SELECT 1
      FROM public.hub_members hm
      WHERE hm.hub_id = v_moment.hub_id
        AND hm.user_id = _viewer
        AND hm.status = 'active'
    );
  END IF;

  IF v_moment.audience = 'close_circle' THEN
    RETURN public.is_in_close_circle(v_moment.author_id, _viewer);
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.can_view_moment(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_view_moment(uuid, uuid) TO anon, authenticated, service_role;

-- Align Moments, Moment likes, and Moment re-pings SELECT policies on can_view_moment
DROP POLICY IF EXISTS "Moments viewable by authorized audience" ON public.moments;
CREATE POLICY "Moments viewable by authorized audience" ON public.moments
  FOR SELECT TO anon, authenticated
  USING (public.can_view_moment(id, (select auth.uid())));

DROP POLICY IF EXISTS "Moment likes viewable by eligible viewers" ON public.moment_likes;
CREATE POLICY "Moment likes viewable by eligible viewers" ON public.moment_likes
  FOR SELECT TO anon, authenticated
  USING (
    user_id = (select auth.uid())
    OR public.can_view_moment(moment_id, (select auth.uid()))
  );

DROP POLICY IF EXISTS "Users like moments" ON public.moment_likes;
CREATE POLICY "Users like moments" ON public.moment_likes
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND public.can_view_moment(moment_id, (select auth.uid()))
  );

DROP POLICY IF EXISTS "Repings viewable according to original moment" ON public.moment_repings;
CREATE POLICY "Repings viewable according to original moment" ON public.moment_repings
  FOR SELECT TO anon, authenticated
  USING (
    user_id = (select auth.uid())
    OR (
      public.can_view_moment(moment_id, (select auth.uid()))
      AND EXISTS (
        SELECT 1
        FROM public.moments m
        WHERE m.id = moment_repings.moment_id
          AND m.deleted_at IS NULL
          AND m.allow_repings = true
      )
    )
  );

-- ------------------------------------------------------------------------------
-- 2. HARDEN MOMENT INTERACTION RPCs & DIRECT TABLE PRIVILEGES
--    - Views must be recorded via view_moment() (no direct client INSERT).
--    - view_moment(), toggle_like_moment(), and reping_moment() enforce
--      can_view_moment() and revoke anon execution.
--    - moment_replies & moment_repings direct INSERT policies enforce audience
--      visibility and prevent audience expansion via PostgREST.
-- ------------------------------------------------------------------------------
REVOKE INSERT, UPDATE, DELETE ON public.moment_views FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.moment_views TO authenticated;
DROP POLICY IF EXISTS "Viewers record views" ON public.moment_views;

CREATE OR REPLACE FUNCTION public.view_moment(_moment_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_viewer uuid := auth.uid();
  v_author uuid;
BEGIN
  IF v_viewer IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.can_view_moment(_moment_id, v_viewer) THEN
    RAISE EXCEPTION 'Moment not found';
  END IF;

  SELECT author_id INTO v_author
  FROM public.moments
  WHERE id = _moment_id AND deleted_at IS NULL;

  IF v_author IS NULL OR v_author = v_viewer THEN
    RETURN;
  END IF;

  INSERT INTO public.moment_views (moment_id, viewer_id)
  VALUES (_moment_id, v_viewer)
  ON CONFLICT (moment_id, viewer_id) DO UPDATE
    SET viewed_at = now();

  UPDATE public.moments
  SET view_count = (SELECT count(*) FROM public.moment_views WHERE moment_id = _moment_id)
  WHERE id = _moment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.view_moment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.view_moment(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.toggle_like_moment(
  _moment_id uuid,
  _reaction text DEFAULT '❤️'
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_liked boolean;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT public.can_view_moment(_moment_id, v_user) THEN
    RAISE EXCEPTION 'Moment not found';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.moment_likes
    WHERE moment_id = _moment_id AND user_id = v_user
  ) THEN
    DELETE FROM public.moment_likes
    WHERE moment_id = _moment_id AND user_id = v_user;
    v_liked := false;
  ELSE
    INSERT INTO public.moment_likes (moment_id, user_id, reaction)
    VALUES (_moment_id, v_user, left(coalesce(_reaction, '❤️'), 16));
    v_liked := true;
  END IF;

  UPDATE public.moments
  SET like_count = (SELECT count(*) FROM public.moment_likes WHERE moment_id = _moment_id)
  WHERE id = _moment_id;

  RETURN v_liked;
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_like_moment(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_like_moment(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.reping_moment(
  _moment_id uuid,
  _caption text DEFAULT NULL,
  _audience text DEFAULT 'public'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_target_audience text := coalesce(_audience, 'public');
  v_moment public.moments;
  v_reping_id uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF v_target_audience NOT IN ('public', 'followers') THEN
    RAISE EXCEPTION 'Invalid Re-Ping audience';
  END IF;

  IF NOT public.can_view_moment(_moment_id, v_user) THEN
    RAISE EXCEPTION 'Moment not found';
  END IF;

  SELECT *
  INTO v_moment
  FROM public.moments
  WHERE id = _moment_id
    AND deleted_at IS NULL
    AND (expires_at IS NULL OR expires_at > now());

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Moment not found';
  END IF;

  IF v_moment.author_id = v_user THEN
    RAISE EXCEPTION 'You cannot Re-Ping your own Moment';
  END IF;

  IF NOT v_moment.allow_repings THEN
    RAISE EXCEPTION 'The creator has disabled re-pings for this moment.';
  END IF;

  IF v_moment.audience IN ('hub', 'close_circle') THEN
    RAISE EXCEPTION 'Private Hub and Close Circle moments cannot be re-pinged.';
  END IF;

  IF v_moment.audience = 'followers' AND v_target_audience = 'public' THEN
    RAISE EXCEPTION 'Cannot expand a followers-only moment to public.';
  END IF;

  INSERT INTO public.moment_repings (moment_id, user_id, caption, audience)
  VALUES (_moment_id, v_user, left(_caption, 500), v_target_audience)
  ON CONFLICT (moment_id, user_id) DO UPDATE
    SET caption = EXCLUDED.caption,
        audience = EXCLUDED.audience,
        created_at = now()
  RETURNING id INTO v_reping_id;

  UPDATE public.moments
  SET reping_count = (SELECT count(*) FROM public.moment_repings WHERE moment_id = _moment_id)
  WHERE id = _moment_id;

  RETURN v_reping_id;
END;
$$;

REVOKE ALL ON FUNCTION public.reping_moment(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reping_moment(uuid, text, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.delete_reping(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_reping(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Users send moment replies" ON public.moment_replies;
CREATE POLICY "Users send moment replies" ON public.moment_replies
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = (select auth.uid())
    AND public.can_view_moment(moment_id, (select auth.uid()))
    AND EXISTS (
      SELECT 1
      FROM public.moments m
      WHERE m.id = moment_replies.moment_id
        AND m.deleted_at IS NULL
        AND m.author_id = moment_replies.recipient_id
        AND m.allow_comments = true
    )
  );

DROP POLICY IF EXISTS "Users create repings" ON public.moment_repings;
CREATE POLICY "Users create repings" ON public.moment_repings
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND audience IN ('public', 'followers')
    AND public.can_view_moment(moment_id, (select auth.uid()))
    AND EXISTS (
      SELECT 1
      FROM public.moments m
      WHERE m.id = moment_repings.moment_id
        AND m.deleted_at IS NULL
        AND (m.expires_at IS NULL OR m.expires_at > now())
        AND m.author_id <> (select auth.uid())
        AND m.allow_repings = true
        AND m.audience IN ('public', 'followers')
        AND (m.audience <> 'followers' OR moment_repings.audience = 'followers')
    )
  );

-- ------------------------------------------------------------------------------
-- 3. SIGNAL PUBLISHER REVOCATION ENFORCEMENT & SIGNAL READS LOCKDOWN
--    - Revoked publishers can no longer update or delete previously published
--      Signal broadcasts unless they remain an active publisher/admin or creator.
--    - signal_reads can only be written via mark_signal_read() RPC (never direct
--      PostgREST INSERT/UPDATE/DELETE).
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Publishers update own posts" ON public.signal_posts;
CREATE POLICY "Publishers update own posts" ON public.signal_posts
  FOR UPDATE TO authenticated
  USING (
    (
      author_id = (select auth.uid())
      AND public.signal_role(signal_id, (select auth.uid())) IN ('admin', 'publisher')
    )
    OR public.signal_role(signal_id, (select auth.uid())) = 'admin'
    OR EXISTS (
      SELECT 1
      FROM public.signals s
      WHERE s.id = signal_posts.signal_id
        AND s.created_by = (select auth.uid())
    )
  )
  WITH CHECK (
    (
      author_id = (select auth.uid())
      AND public.signal_role(signal_id, (select auth.uid())) IN ('admin', 'publisher')
    )
    OR public.signal_role(signal_id, (select auth.uid())) = 'admin'
    OR EXISTS (
      SELECT 1
      FROM public.signals s
      WHERE s.id = signal_posts.signal_id
        AND s.created_by = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "Publishers delete own or admin deletes posts" ON public.signal_posts;
CREATE POLICY "Publishers delete own or admin deletes posts" ON public.signal_posts
  FOR DELETE TO authenticated
  USING (
    (
      author_id = (select auth.uid())
      AND public.signal_role(signal_id, (select auth.uid())) IN ('admin', 'publisher')
    )
    OR public.signal_role(signal_id, (select auth.uid())) = 'admin'
    OR EXISTS (
      SELECT 1
      FROM public.signals s
      WHERE s.id = signal_posts.signal_id
        AND s.created_by = (select auth.uid())
    )
  );

REVOKE INSERT, UPDATE, DELETE ON public.signal_reads FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.signal_reads TO authenticated;
DROP POLICY IF EXISTS "Users record signal reads" ON public.signal_reads;

-- ------------------------------------------------------------------------------
-- 4. HUB READ RECEIPT PRIVACY LOCKDOWN
--    - Prevent authenticated users from bypassing get_message_read_summary()
--      reciprocal privacy or forging read receipts directly on ping_read_receipts.
-- ------------------------------------------------------------------------------
REVOKE INSERT, UPDATE, DELETE ON public.ping_read_receipts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.ping_read_receipts TO authenticated;

DROP POLICY IF EXISTS "Read receipts visible to hub members" ON public.ping_read_receipts;
CREATE POLICY "Read receipts visible to hub members" ON public.ping_read_receipts
  FOR SELECT TO authenticated
  USING (recipient_id = (select auth.uid()));

DROP POLICY IF EXISTS "Users record own read receipts" ON public.ping_read_receipts;
DROP POLICY IF EXISTS "Users update own read receipts" ON public.ping_read_receipts;

REVOKE ALL ON FUNCTION public.mark_hub_messages_read(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_hub_messages_read(uuid, uuid[]) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_message_read_summary(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_message_read_summary(uuid) TO authenticated, service_role;
