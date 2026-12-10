-- Selected finding: enforce membership-specific creator analytics windows.
CREATE OR REPLACE FUNCTION public.get_creator_economic_summary(_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_days integer;
  v_max_days integer := 7;
  v_tier text;
  v_has_grant boolean := false;
  v_has_revoke boolean := false;
  v_since timestamptz;
  v_pings_published integer := 0;
  v_connections_created integer := 0;
  v_communities_joined integer := 0;
  v_meaningful_convs integer := 0;
  v_shares_received integer := 0;
  v_shares_initiated integer := 0;
  v_leads_received integer := 0;
  v_leads_initiated integer := 0;
  v_dot_earned integer := 0;
  v_dot_redeemed integer := 0;
  v_dot_upgrades integer := 0;
  v_verified_tx_count integer := 0;
  v_verified_net_minor bigint := 0;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  v_tier := public.resolve_canonical_membership_tier(v_caller);
  v_max_days := CASE v_tier
    WHEN 'builder_pro' THEN 90
    WHEN 'builder_plus' THEN 30
    ELSE 7
  END;

  SELECT EXISTS (
    SELECT 1 FROM public.feature_entitlement_grants g
    WHERE g.user_id = v_caller
      AND g.feature_key = 'analytics.advanced'
      AND g.effect = 'grant'
      AND g.revoked_at IS NULL
      AND (g.expires_at IS NULL OR g.expires_at > now())
  ) INTO v_has_grant;

  SELECT EXISTS (
    SELECT 1 FROM public.feature_entitlement_grants g
    WHERE g.user_id = v_caller
      AND g.feature_key = 'analytics.advanced'
      AND g.effect = 'revoke'
      AND g.revoked_at IS NULL
      AND (g.expires_at IS NULL OR g.expires_at > now())
  ) INTO v_has_revoke;

  IF v_has_revoke THEN
    v_max_days := 7;
  ELSIF v_has_grant THEN
    v_max_days := 90;
  END IF;

  v_days := least(greatest(coalesce(_days, 30), 7), v_max_days);
  v_since := now() - make_interval(days => v_days);

  SELECT
    count(*) FILTER (WHERE actor_user_id = v_caller AND event_type = 'ping_published'),
    count(*) FILTER (WHERE actor_user_id = v_caller AND event_type = 'connection_created'),
    count(*) FILTER (WHERE actor_user_id = v_caller AND event_type = 'community_joined'),
    count(*) FILTER (WHERE subject_user_id = v_caller AND event_type = 'ping_shared'),
    count(*) FILTER (WHERE actor_user_id = v_caller AND event_type = 'ping_shared'),
    count(*) FILTER (WHERE subject_user_id = v_caller AND event_type = 'business_lead_generated'),
    count(*) FILTER (WHERE actor_user_id = v_caller AND event_type = 'business_lead_generated')
  INTO
    v_pings_published,
    v_connections_created,
    v_communities_joined,
    v_shares_received,
    v_shares_initiated,
    v_leads_received,
    v_leads_initiated
  FROM public.economic_events
  WHERE created_at >= v_since
    AND (actor_user_id = v_caller OR subject_user_id = v_caller);

  SELECT count(*) INTO v_meaningful_convs
  FROM public.economic_events e
  WHERE e.event_type = 'meaningful_conversation_started'
    AND e.created_at >= v_since
    AND e.target_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.conversation_members cm
      WHERE cm.conversation_id = e.target_id::uuid
        AND cm.user_id = v_caller
    );

  SELECT
    coalesce(sum(amount) FILTER (WHERE amount > 0), 0),
    coalesce(sum(-amount) FILTER (WHERE amount < 0), 0),
    count(*) FILTER (WHERE tx_type = 'upgrade')
  INTO v_dot_earned, v_dot_redeemed, v_dot_upgrades
  FROM public.dot_transactions
  WHERE user_id = v_caller
    AND created_at >= v_since;

  SELECT
    count(*),
    coalesce(sum(net_amount_minor), 0)
  INTO v_verified_tx_count, v_verified_net_minor
  FROM public.verified_economic_outcomes
  WHERE beneficiary_user_id = v_caller
    AND settlement_status = 'settled'
    AND created_at >= v_since;

  RETURN jsonb_build_object(
    'days', v_days,
    'engagement', jsonb_build_object(
      'pings_published', v_pings_published,
      'connections_created', v_connections_created,
      'meaningful_conversations', v_meaningful_convs,
      'communities_joined', v_communities_joined
    ),
    'referrals', jsonb_build_object(
      'shares_received', v_shares_received,
      'shares_initiated', v_shares_initiated
    ),
    'leads', jsonb_build_object(
      'leads_received', v_leads_received,
      'leads_initiated', v_leads_initiated
    ),
    'dot_credits', jsonb_build_object(
      'is_cash_revenue', false,
      'currency', 'DOT_CREDIT',
      'earned', v_dot_earned,
      'redeemed', v_dot_redeemed,
      'upgrades_count', v_dot_upgrades
    ),
    'verified_outcomes', jsonb_build_object(
      'is_cash_revenue', true,
      'settled_transactions_count', v_verified_tx_count,
      'verified_net_amount_minor', v_verified_net_minor
    )
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_creator_economic_summary(integer) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_creator_economic_summary(integer) TO authenticated;

-- Selected finding: the create_hub RPC must enforce the same paid gate as the app.
CREATE OR REPLACE FUNCTION public.create_hub(
  _name text,
  _slug text,
  _tagline text DEFAULT '',
  _description text DEFAULT '',
  _rules text DEFAULT '',
  _category text DEFAULT 'community',
  _access text DEFAULT 'public',
  _resources jsonb DEFAULT '[]'::jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  _user_id uuid := auth.uid();
  v_entitlement jsonb;
  new_hub public.hubs;
BEGIN
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Sign in to create hubs' USING ERRCODE = '42501';
  END IF;

  v_entitlement := public.check_feature_entitlement(
    _user_id, 'hubs.create', 'builder_plus', true, 'create_hub'
  );
  IF coalesce((v_entitlement ->> 'allowed')::boolean, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'An active Builder Plus or Builder Pro membership is required to create a Hub' USING ERRCODE = '42501';
  END IF;

  PERFORM public.ensure_my_profile();

  IF _category NOT IN (
    'organization', 'school', 'incubator', 'ecosystem', 'community',
    'university', 'company', 'government', 'ngo', 'association', 'other'
  ) THEN
    RAISE EXCEPTION 'Invalid hub category';
  END IF;

  IF _access NOT IN ('public', 'private') THEN
    RAISE EXCEPTION 'Access must be either public or private';
  END IF;

  INSERT INTO public.hubs (name, slug, tagline, description, rules, category, access, resources, owner_id)
  VALUES (
    btrim(_name),
    lower(btrim(_slug)),
    coalesce(btrim(_tagline), ''),
    coalesce(btrim(_description), ''),
    coalesce(btrim(_rules), ''),
    _category,
    _access,
    coalesce(_resources, '[]'::jsonb),
    _user_id
  )
  RETURNING * INTO new_hub;

  INSERT INTO public.hub_members (hub_id, user_id, role, status)
  VALUES (new_hub.id, _user_id, 'owner', 'active')
  ON CONFLICT (hub_id, user_id) DO UPDATE SET role = 'owner', status = 'active';

  UPDATE public.hubs SET member_count = 1 WHERE id = new_hub.id;
  new_hub.member_count := 1;

  INSERT INTO public.hub_forums (hub_id, slug, name, description, forum_type, access_level, allow_member_posts, created_by)
  VALUES
    (new_hub.id, 'announcements', 'Official Announcements', 'Institutional broadcasts, notices, and scheduled updates from administrators.', 'announcement', 'public', false, _user_id),
    (new_hub.id, 'general', 'General Discussion', 'Open member coordination, introductions, and community updates.', 'general', 'members', true, _user_id),
    (new_hub.id, 'opportunities', 'Opportunities & Needs', 'Subject-specific forum for roles, grants, collaborations, and resource requests.', 'topic', 'members', true, _user_id)
  ON CONFLICT (hub_id, slug) DO NOTHING;

  RETURN to_jsonb(new_hub);
END;
$$;
REVOKE ALL ON FUNCTION public.create_hub(text, text, text, text, text, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_hub(text, text, text, text, text, text, text, jsonb) TO authenticated, service_role;

-- Selected finding: NULL from signal_role must fail closed, not pass the admin check.
CREATE OR REPLACE FUNCTION public.add_signal_publisher(
  _signal uuid,
  _user uuid,
  _role text DEFAULT 'publisher'
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;
  IF public.signal_role(_signal, auth.uid()) IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Only signal admins can add publishers' USING ERRCODE = '42501';
  END IF;
  IF _role NOT IN ('admin', 'publisher') THEN
    RAISE EXCEPTION 'Invalid role: must be admin or publisher';
  END IF;
  INSERT INTO public.signal_publishers (signal_id, user_id, role, assigned_by)
  VALUES (_signal, _user, _role, auth.uid())
  ON CONFLICT (signal_id, user_id) DO UPDATE SET role = _role;
END;
$$;
REVOKE ALL ON FUNCTION public.add_signal_publisher(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_signal_publisher(uuid, uuid, text) TO authenticated, service_role;

-- Selected finding: applicants cannot write their own Pro verification value.
CREATE OR REPLACE FUNCTION public.guard_spotlight_candidate_privileged_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
BEGIN
  IF v_role = 'service_role' OR public.is_ping_admin() OR public.is_spotlight_editor() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.pro_verified_at := CASE
      WHEN public.has_active_pro_membership(NEW.founder_id) THEN now()
      ELSE NULL
    END;
    RETURN NEW;
  END IF;

  IF NEW.pro_verified_at IS DISTINCT FROM OLD.pro_verified_at THEN
    RAISE EXCEPTION 'Pro verification is derived from active membership and cannot be edited directly' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_spotlight_candidate_privileged_fields() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_guard_spotlight_candidate_privileged_fields ON public.spotlight_candidates;
CREATE TRIGGER trg_guard_spotlight_candidate_privileged_fields
  BEFORE INSERT OR UPDATE ON public.spotlight_candidates
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_spotlight_candidate_privileged_fields();

-- Selected finding: clip counters start at zero and cannot be edited by clients.
CREATE OR REPLACE FUNCTION public.guard_ping_clip_server_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  v_is_admin boolean := false;
  v_internal_counter_write boolean := coalesce(current_setting('app.ping_clip_counter_write', true), '') = 'on';
BEGIN
  IF auth.uid() IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('admin', 'super_admin')
    ) INTO v_is_admin;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF v_role <> 'service_role' AND NOT v_is_admin THEN
      NEW.views_count := 0;
      NEW.likes_count := 0;
      NEW.replies_count := 0;
      NEW.shares_count := 0;
      NEW.saves_count := 0;
      NEW.hidden_at := NULL;
    END IF;
    RETURN NEW;
  END IF;

  IF pg_trigger_depth() > 1 OR v_role = 'service_role' OR v_internal_counter_write THEN
    RETURN NEW;
  END IF;

  IF NOT v_is_admin THEN
    NEW.creator_id := OLD.creator_id;
    NEW.hidden_at := OLD.hidden_at;
    NEW.views_count := OLD.views_count;
    NEW.likes_count := OLD.likes_count;
    NEW.replies_count := OLD.replies_count;
    NEW.shares_count := OLD.shares_count;
    NEW.saves_count := OLD.saves_count;
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_ping_clip_server_fields() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_ping_clips_guard_server_fields ON public.ping_clips;
CREATE TRIGGER trg_ping_clips_guard_server_fields
  BEFORE INSERT OR UPDATE ON public.ping_clips
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_ping_clip_server_fields();

-- Keep trusted view/share RPCs able to update counters while the table guard blocks client writes.
CREATE OR REPLACE FUNCTION public.record_clip_view(p_clip_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_views integer;
BEGIN
  PERFORM set_config('app.ping_clip_counter_write', 'on', true);
  UPDATE public.ping_clips
  SET views_count = views_count + 1, updated_at = now()
  WHERE id = p_clip_id AND hidden_at IS NULL
  RETURNING views_count INTO v_views;
  PERFORM set_config('app.ping_clip_counter_write', 'off', true);
  RETURN coalesce(v_views, 0);
END;
$$;

CREATE OR REPLACE FUNCTION public.record_clip_share(p_clip_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM set_config('app.ping_clip_counter_write', 'on', true);
  UPDATE public.ping_clips
  SET shares_count = shares_count + 1
  WHERE id = p_clip_id AND hidden_at IS NULL;
  PERFORM set_config('app.ping_clip_counter_write', 'off', true);
END;
$$;

-- Selected finding: enforce Builder Plus+ on multi-image Ping inserts and edits.
CREATE OR REPLACE FUNCTION public.guard_ping_carousel_entitlement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  v_caller uuid := auth.uid();
  v_slides integer := coalesce(cardinality(NEW.media_urls), 0);
  v_max_slides integer;
  v_tier text;
  v_decision jsonb;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.media_urls IS NOT DISTINCT FROM OLD.media_urls THEN
    RETURN NEW;
  END IF;
  IF v_slides <= 1 OR v_role = 'service_role' THEN
    RETURN NEW;
  END IF;
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required for Ping carousels' USING ERRCODE = '42501';
  END IF;
  IF public.is_ping_admin() THEN
    RETURN NEW;
  END IF;

  v_decision := public.check_feature_entitlement(
    v_caller, 'pings.carousel', 'builder_plus', true, 'pings_carousel_write'
  );
  IF coalesce((v_decision ->> 'allowed')::boolean, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'An active Builder Plus or Builder Pro membership is required for multi-image Pings' USING ERRCODE = '42501';
  END IF;

  v_tier := public.resolve_canonical_membership_tier(v_caller);
  v_max_slides := CASE WHEN v_tier = 'builder_pro' THEN 10 ELSE 6 END;
  IF v_slides > v_max_slides THEN
    RAISE EXCEPTION 'This membership supports up to % images per Ping', v_max_slides USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_ping_carousel_entitlement() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_guard_ping_carousel_entitlement ON public.pings;
CREATE TRIGGER trg_guard_ping_carousel_entitlement
  BEFORE INSERT OR UPDATE ON public.pings
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_ping_carousel_entitlement();

-- Selected finding: music attachment rights come from an owned or approved track row.
CREATE OR REPLACE FUNCTION public.guard_content_music_attachment_license()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  v_track_id uuid;
  v_track public.music_tracks%ROWTYPE;
BEGIN
  IF v_role = 'service_role' OR public.is_ping_admin() THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NULL OR NEW.created_by IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Music attachments must be created by the signed-in owner' USING ERRCODE = '42501';
  END IF;

  IF NEW.track_id IN (
    'ping-stem-horizon-pulse',
    'ping-stem-lagos-sunrise',
    'ping-stem-builder-flow',
    'ping-stem-launch-momentum',
    'ping-stem-warm-keys'
  ) THEN
    IF NEW.license_status IS DISTINCT FROM 'original_user' THEN
      RAISE EXCEPTION 'Ping original tracks cannot be marked as commercial catalog audio' USING ERRCODE = '42501';
    END IF;
    NEW.track_title := CASE NEW.track_id
      WHEN 'ping-stem-horizon-pulse' THEN 'Horizon Pulse (Ambient)'
      WHEN 'ping-stem-lagos-sunrise' THEN 'Lagos Sunrise Groove'
      WHEN 'ping-stem-builder-flow' THEN 'Builder Flow (Lo-Fi)'
      WHEN 'ping-stem-launch-momentum' THEN 'Launch Momentum'
      ELSE 'Warm Rhodes Reflections'
    END;
    NEW.track_artist := 'Ping Studio Originals';
    NEW.preview_url := NULL;
    NEW.attribution_text := 'Ping Studio Originals · CC0 Royalty-Free';
    NEW.available_regions := ARRAY['GLOBAL']::text[];
    RETURN NEW;
  END IF;

  BEGIN
    v_track_id := NEW.track_id::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RAISE EXCEPTION 'Music track is not in the approved catalog' USING ERRCODE = '42501';
  END;

  SELECT * INTO v_track
  FROM public.music_tracks mt
  WHERE mt.id = v_track_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Music track is not in the approved catalog' USING ERRCODE = '42501';
  END IF;

  IF v_track.license_status = 'licensed_catalog' THEN
    NEW.attribution_text := coalesce(nullif(btrim(v_track.provider), ''), 'Licensed catalog') || ' · ' || v_track.artist;
  ELSIF v_track.license_status = 'original_user'
        AND v_track.uploader_id = auth.uid()
        AND v_track.ownership_declared THEN
    NEW.attribution_text := v_track.artist || ' · Original audio';
  ELSE
    RAISE EXCEPTION 'Music track has no active rights clearance' USING ERRCODE = '42501';
  END IF;

  NEW.track_title := v_track.title;
  NEW.track_artist := v_track.artist;
  NEW.preview_url := v_track.preview_url;
  NEW.license_status := v_track.license_status;
  NEW.available_regions := v_track.available_regions;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_content_music_attachment_license() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_guard_content_music_attachment_license ON public.content_music_attachments;
CREATE TRIGGER trg_guard_content_music_attachment_license
  BEFORE INSERT OR UPDATE ON public.content_music_attachments
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_content_music_attachment_license();

-- Selected finding: allow only trusted business-verification changes.
DROP TRIGGER IF EXISTS trg_guard_business_profiles_privileged_fields ON public.business_profiles;
CREATE TRIGGER trg_guard_business_profiles_privileged_fields
  BEFORE UPDATE ON public.business_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_business_profiles_privileged_fields();