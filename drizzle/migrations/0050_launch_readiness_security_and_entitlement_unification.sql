-- ==============================================================================
-- Migration 0050: Launch Readiness — P0 Security/RLS Remediation, Account Deletion
-- Repair, Clip Cleanup Fix & Authoritative Account-Entitlement Unification
--
-- Closes Audit Findings:
--   C-1: Arbitrary DOT minting, client fiat_amount_minor, currency mismatch &
--        post-cancel/post-failure settlement replay on dot_topup_intents.
--   C-2: Incomplete & crashing delete_user_account() (purges roles, entitlements,
--        API keys & enqueues Storage/R2 account_deleted cleanup cleanly).
--   C-3: Crashing enqueue_deleted_clip_media() trigger (column mismatch 42703).
--   C-4: Undropped 0018 private_messages SELECT policy bypassing expiry/clearing.
--   C-5: Unauthenticated & cross-user Close Circle enumeration via is_in_close_circle.
--   C-6: business_profiles self-verification & owner_id hijack via UPDATE RLS.
--   C-7: 0044 entitlement RPCs rejecting service_role (failing Business API open).
--   C-9 / Stage 1: Single authoritative effective entitlement resolution across
--        subscription_entitlements, account_subscriptions, public tier RPCs (web
--        & native Capacitor), admin_set_user_membership, Learn, and Chat Retention.
--   H-1: business_enquiries.internal_notes leaked to customers.
--   H-2: developer_api_keys scope escalation & un-revocation via UPDATE RLS.
--   H-3: Unauthenticated/cross-user enumeration via get_user_privacy, hub_role,
--        signal_role, and is_admin.
--   H-4: Private-profile public Moments leak & missing expiry enforcement in RLS.
--   H-5: visibility = 'hub' Pings leaking publicly via Pings SELECT policy.
--   H-6: 'clips' bucket cleanup support in media_deletion_queue.
--   H-11: is_admin() omitting 'platform_owner'.
--   H-12: 0047 profiles SELECT hiding 0-activity new signups while exposing
--        private profiles to anon.
--
-- Forward-only, idempotent SQL migration. Not executed against production
-- without explicit operator approval.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. STAGE 1 — CANONICAL ENTITLEMENT UNIFICATION (DB / WEB / NATIVE CAPACITOR)
--    One authoritative effective tier decision: `public.subscription_entitlements`
--    takes strict precedence. If a canonical row exists (even suspended, expired,
--    pending, or standard), stale legacy `account_subscriptions` rows NEVER
--    override it. Legacy fallback applies ONLY when no canonical row exists.
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.resolve_canonical_membership_tier(
  p_user_id uuid
)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub public.subscription_entitlements%ROWTYPE;
  v_legacy public.account_subscriptions%ROWTYPE;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN 'standard';
  END IF;

  -- 1. Authoritative table: public.subscription_entitlements
  SELECT * INTO v_sub
  FROM public.subscription_entitlements
  WHERE user_id = p_user_id;

  IF FOUND THEN
    IF v_sub.status IN ('suspended', 'pending', 'expired', 'standard') THEN
      RETURN 'standard';
    END IF;
    IF v_sub.expires_at IS NOT NULL AND v_sub.expires_at <= now() THEN
      RETURN 'standard';
    END IF;
    RETURN CASE v_sub.plan_slug
      WHEN 'pro' THEN 'builder_pro'
      WHEN 'business' THEN 'builder_pro'
      WHEN 'plus' THEN 'builder_plus'
      ELSE 'standard'
    END;
  END IF;

  -- 2. Legacy fallback ONLY when user has no canonical subscription_entitlements row
  IF to_regclass('public.account_subscriptions') IS NOT NULL THEN
    SELECT * INTO v_legacy
    FROM public.account_subscriptions
    WHERE user_id = p_user_id;

    IF FOUND
       AND v_legacy.status IN ('active', 'cancelled')
       AND (v_legacy.expires_at IS NULL OR v_legacy.expires_at > now()) THEN
      RETURN CASE v_legacy.tier
        WHEN 'pro' THEN 'builder_pro'
        WHEN 'institution' THEN 'builder_pro'
        WHEN 'plus' THEN 'builder_plus'
        ELSE 'standard'
      END;
    END IF;
  END IF;

  RETURN 'standard';
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_canonical_membership_tier(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_canonical_membership_tier(uuid) TO anon, authenticated, service_role;

-- Unify single-user public badge tier lookup (returns canonical standard/builder_plus/builder_pro)
CREATE OR REPLACE FUNCTION public.get_public_account_tier(_user_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.resolve_canonical_membership_tier(_user_id);
$$;

REVOKE ALL ON FUNCTION public.get_public_account_tier(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_account_tier(uuid) TO anon, authenticated, service_role;

-- Batched public account-tier RPC for Web & Native Capacitor (max 100 UUIDs per call)
-- Returns ONLY non-financial display tiers (`standard` | `builder_plus` | `builder_pro`).
CREATE OR REPLACE FUNCTION public.get_public_account_tiers(
  p_user_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb := '{}'::jsonb;
  v_uid uuid;
  v_count integer := 0;
BEGIN
  IF p_user_ids IS NULL OR array_length(p_user_ids, 1) IS NULL THEN
    RETURN v_result;
  END IF;

  FOR v_uid IN
    SELECT DISTINCT u
    FROM unnest(p_user_ids) AS u
    WHERE u IS NOT NULL
    LIMIT 100
  LOOP
    v_count := v_count + 1;
    v_result := v_result || jsonb_build_object(
      v_uid::text,
      public.resolve_canonical_membership_tier(v_uid)
    );
  END LOOP;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_account_tiers(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_account_tiers(uuid[]) TO anon, authenticated, service_role;

-- Unify has_active_pro_membership onto canonical resolver
CREATE OR REPLACE FUNCTION public.has_active_pro_membership(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.resolve_canonical_membership_tier(_user_id) = 'builder_pro';
$$;

REVOKE ALL ON FUNCTION public.has_active_pro_membership(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_active_pro_membership(uuid) TO authenticated, service_role;

-- Fix C-7: Allow service_role in get_effective_user_entitlements & check_feature_entitlement
CREATE OR REPLACE FUNCTION public.get_effective_user_entitlements(
  p_user_id uuid DEFAULT auth.uid()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_is_service boolean := (
    coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user::text) = 'service_role'
    OR current_user = 'service_role'
  );
  v_target uuid := coalesce(p_user_id, auth.uid());
  v_sub public.subscription_entitlements%ROWTYPE;
  v_legacy public.account_subscriptions%ROWTYPE;
  v_recorded_tier text := 'standard';
  v_effective_tier text := 'standard';
  v_status text := 'standard';
  v_started_at timestamptz := NULL;
  v_expires_at timestamptz := NULL;
  v_cancelled_at timestamptz := NULL;
  v_suspended_reason text := NULL;
  v_grants jsonb := '[]'::jsonb;
  v_usage jsonb := '{}'::jsonb;
BEGIN
  IF NOT v_is_service AND v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF v_target IS NULL THEN
    RAISE EXCEPTION 'Target user ID required' USING ERRCODE = '22023';
  END IF;

  IF NOT v_is_service
     AND v_target <> v_caller
     AND NOT public.has_admin_permission('economy.view')
     AND NOT public.is_ping_admin() THEN
    RAISE EXCEPTION 'Cannot inspect another user''s membership entitlements' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_sub
  FROM public.subscription_entitlements
  WHERE user_id = v_target;

  IF FOUND THEN
    v_started_at := v_sub.started_at;
    v_expires_at := v_sub.expires_at;
    v_cancelled_at := v_sub.cancelled_at;
    v_suspended_reason := v_sub.suspended_reason;
    v_recorded_tier := CASE v_sub.plan_slug
      WHEN 'pro' THEN 'builder_pro'
      WHEN 'business' THEN 'builder_pro'
      WHEN 'plus' THEN 'builder_plus'
      ELSE 'standard'
    END;

    IF v_recorded_tier = 'standard' OR v_sub.status = 'standard' THEN
      v_status := CASE WHEN v_sub.status = 'suspended' THEN 'suspended' ELSE 'standard' END;
      v_effective_tier := 'standard';
    ELSIF v_sub.status = 'suspended' THEN
      v_status := 'suspended';
      v_effective_tier := 'standard';
    ELSIF v_sub.status = 'pending' THEN
      v_status := 'pending';
      v_effective_tier := 'standard';
    ELSIF v_sub.status = 'expired' OR (v_sub.expires_at IS NOT NULL AND v_sub.expires_at <= now()) THEN
      v_status := 'expired';
      v_effective_tier := 'standard';
    ELSE
      v_status := v_sub.status;
      v_effective_tier := v_recorded_tier;
    END IF;
  ELSIF to_regclass('public.account_subscriptions') IS NOT NULL THEN
    -- Legacy fallback ONLY when no canonical subscription_entitlements row exists
    SELECT * INTO v_legacy
    FROM public.account_subscriptions
    WHERE user_id = v_target;

    IF FOUND THEN
      v_started_at := v_legacy.started_at;
      v_expires_at := v_legacy.expires_at;
      v_recorded_tier := CASE v_legacy.tier
        WHEN 'pro' THEN 'builder_pro'
        WHEN 'institution' THEN 'builder_pro'
        WHEN 'plus' THEN 'builder_plus'
        ELSE 'standard'
      END;

      IF v_recorded_tier = 'standard' THEN
        v_status := 'standard';
        v_effective_tier := 'standard';
      ELSIF v_legacy.status IN ('active', 'cancelled')
            AND (v_legacy.expires_at IS NULL OR v_legacy.expires_at > now()) THEN
        v_status := v_legacy.status;
        v_effective_tier := v_recorded_tier;
      ELSE
        v_status := 'expired';
        v_effective_tier := 'standard';
      END IF;
    END IF;
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', g.id,
        'featureKey', g.feature_key,
        'effect', g.effect,
        'expiresAt', g.expires_at,
        'reason', g.reason,
        'createdAt', g.created_at
      )
      ORDER BY g.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_grants
  FROM public.feature_entitlement_grants g
  WHERE g.user_id = v_target
    AND g.revoked_at IS NULL
    AND (g.expires_at IS NULL OR g.expires_at > now());

  SELECT coalesce(
    jsonb_object_agg(u.quota_key, u.used_count),
    '{}'::jsonb
  )
  INTO v_usage
  FROM public.entitlement_usage_counters u
  WHERE u.user_id = v_target
    AND u.period_key = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM');

  RETURN jsonb_build_object(
    'userId', v_target,
    'recordedTier', v_recorded_tier,
    'effectiveTier', v_effective_tier,
    'status', v_status,
    'startedAt', v_started_at,
    'expiresAt', v_expires_at,
    'cancelledAt', v_cancelled_at,
    'suspendedReason', v_suspended_reason,
    'grants', v_grants,
    'usage', v_usage
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_effective_user_entitlements(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_effective_user_entitlements(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.check_feature_entitlement(
  p_user_id uuid,
  p_feature_key text,
  p_min_tier text,
  p_log_denial boolean DEFAULT true,
  p_surface text DEFAULT 'server'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_is_service boolean := (
    coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user::text) = 'service_role'
    OR current_user = 'service_role'
  );
  v_target uuid := coalesce(p_user_id, auth.uid());
  v_snapshot jsonb;
  v_effective_tier text;
  v_status text;
  v_rank int;
  v_req_rank int;
  v_has_grant boolean := false;
  v_has_revoke boolean := false;
  v_allowed boolean := false;
  v_reason text := NULL;
BEGIN
  IF NOT v_is_service AND v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF v_target IS NULL THEN
    RAISE EXCEPTION 'Target user ID required' USING ERRCODE = '22023';
  END IF;

  IF NOT v_is_service
     AND v_target <> v_caller
     AND NOT public.has_admin_permission('economy.view')
     AND NOT public.is_ping_admin() THEN
    RAISE EXCEPTION 'Cannot check another user''s entitlements' USING ERRCODE = '42501';
  END IF;

  IF p_min_tier NOT IN ('standard', 'builder_plus', 'builder_pro') THEN
    RAISE EXCEPTION 'Invalid minimum tier';
  END IF;

  v_snapshot := public.get_effective_user_entitlements(v_target);
  v_effective_tier := v_snapshot ->> 'effectiveTier';
  v_status := v_snapshot ->> 'status';

  v_rank := CASE v_effective_tier WHEN 'builder_pro' THEN 2 WHEN 'builder_plus' THEN 1 ELSE 0 END;
  v_req_rank := CASE p_min_tier WHEN 'builder_pro' THEN 2 WHEN 'builder_plus' THEN 1 ELSE 0 END;

  SELECT EXISTS (
    SELECT 1 FROM public.feature_entitlement_grants g
    WHERE g.user_id = v_target
      AND g.feature_key = p_feature_key
      AND g.effect = 'revoke'
      AND g.revoked_at IS NULL
      AND (g.expires_at IS NULL OR g.expires_at > now())
  ) INTO v_has_revoke;

  SELECT EXISTS (
    SELECT 1 FROM public.feature_entitlement_grants g
    WHERE g.user_id = v_target
      AND g.feature_key = p_feature_key
      AND g.effect = 'grant'
      AND g.revoked_at IS NULL
      AND (g.expires_at IS NULL OR g.expires_at > now())
  ) INTO v_has_grant;

  IF v_has_revoke THEN
    v_allowed := false;
    v_reason := 'admin_revoked';
  ELSIF v_rank >= v_req_rank OR v_has_grant THEN
    v_allowed := true;
  ELSE
    v_allowed := false;
    v_reason := CASE v_status
      WHEN 'suspended' THEN 'membership_suspended'
      WHEN 'expired' THEN 'membership_expired'
      WHEN 'pending' THEN 'membership_pending'
      ELSE 'tier_required'
    END;
  END IF;

  IF NOT v_allowed AND p_log_denial THEN
    INSERT INTO public.entitlement_denial_logs (
      user_id, feature_key, required_tier, effective_tier, membership_status, denial_reason, surface
    )
    VALUES (
      v_target,
      left(btrim(p_feature_key), 80),
      p_min_tier,
      v_effective_tier,
      v_status,
      v_reason,
      left(btrim(coalesce(p_surface, 'server')), 80)
    );
  END IF;

  RETURN jsonb_build_object(
    'allowed', v_allowed,
    'featureKey', p_feature_key,
    'effectiveTier', v_effective_tier,
    'requiredTier', p_min_tier,
    'membershipStatus', v_status,
    'grantedByAdmin', v_has_grant,
    'reason', v_reason
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_feature_entitlement(uuid, text, text, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_feature_entitlement(uuid, text, text, boolean, text) TO authenticated, service_role;

-- Sync legacy account_subscriptions atomically inside admin_set_user_membership
CREATE OR REPLACE FUNCTION public.admin_set_user_membership(
  p_target_user_id uuid,
  p_plan_slug text,
  p_status text,
  p_expires_at timestamptz DEFAULT NULL,
  p_reason text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_prev public.subscription_entitlements%ROWTYPE;
  v_plan public.membership_plans%ROWTYPE;
  v_updated public.subscription_entitlements%ROWTYPE;
  v_clean_reason text := left(btrim(coalesce(p_reason, '')), 500);
  v_legacy_tier text;
  v_legacy_status text;
  v_legacy_expires timestamptz;
BEGIN
  IF v_actor IS NULL
     OR (NOT public.has_admin_permission('economy.manage_plans') AND NOT public.is_ping_admin()) THEN
    RAISE EXCEPTION 'Administrator permission economy.manage_plans required' USING ERRCODE = '42501';
  END IF;

  IF p_target_user_id = v_actor THEN
    RAISE EXCEPTION 'Administrators cannot self-grant membership changes' USING ERRCODE = '42501';
  END IF;

  IF char_length(v_clean_reason) < 3 THEN
    RAISE EXCEPTION 'Audit reason (min 3 characters) is required';
  END IF;

  IF p_status NOT IN ('standard', 'active', 'pending', 'expired', 'suspended', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid membership status';
  END IF;

  SELECT * INTO v_plan FROM public.membership_plans WHERE slug = p_plan_slug;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown membership plan slug';
  END IF;

  SELECT * INTO v_prev FROM public.subscription_entitlements WHERE user_id = p_target_user_id;

  INSERT INTO public.subscription_entitlements (
    user_id, plan_slug, status, auto_renew, started_at, expires_at,
    cancelled_at, suspended_reason, status_updated_by, entitlements, updated_at
  )
  VALUES (
    p_target_user_id,
    v_plan.slug,
    p_status,
    false,
    now(),
    p_expires_at,
    CASE WHEN p_status = 'cancelled' THEN now() ELSE NULL END,
    CASE WHEN p_status = 'suspended' THEN v_clean_reason ELSE NULL END,
    v_actor,
    v_plan.benefits,
    now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    plan_slug = EXCLUDED.plan_slug,
    status = EXCLUDED.status,
    expires_at = EXCLUDED.expires_at,
    cancelled_at = CASE WHEN EXCLUDED.status = 'cancelled' THEN now() ELSE public.subscription_entitlements.cancelled_at END,
    suspended_reason = CASE WHEN EXCLUDED.status = 'suspended' THEN v_clean_reason ELSE NULL END,
    status_updated_by = v_actor,
    entitlements = EXCLUDED.entitlements,
    updated_at = now()
  RETURNING * INTO v_updated;

  -- Mirror consistently into legacy account_subscriptions so suspended/expired rows never drift
  IF to_regclass('public.account_subscriptions') IS NOT NULL THEN
    IF p_status IN ('active', 'cancelled') AND v_plan.slug <> 'free' THEN
      v_legacy_tier := CASE WHEN v_plan.slug = 'business' THEN 'institution' ELSE v_plan.slug END;
      v_legacy_status := p_status;
      v_legacy_expires := p_expires_at;
    ELSE
      v_legacy_tier := 'free';
      v_legacy_status := 'expired';
      v_legacy_expires := now();
    END IF;

    INSERT INTO public.account_subscriptions (
      user_id, tier, status, billing_cycle, started_at, expires_at, updated_at
    )
    VALUES (
      p_target_user_id, v_legacy_tier, v_legacy_status, 'dot_credits', now(), v_legacy_expires, now()
    )
    ON CONFLICT (user_id) DO UPDATE SET
      tier = EXCLUDED.tier,
      status = EXCLUDED.status,
      expires_at = EXCLUDED.expires_at,
      updated_at = now();
  END IF;

  INSERT INTO public.subscription_receipts (
    user_id, plan_slug, action, dot_charged, receipt_number, period_start, period_end, note
  )
  VALUES (
    p_target_user_id,
    v_plan.slug,
    CASE WHEN p_status = 'suspended' THEN 'suspend' ELSE 'admin_update' END,
    0,
    'ADM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
    now(),
    p_expires_at,
    v_clean_reason
  );

  INSERT INTO public.entitlement_audit_logs (
    target_user_id, actor_id, action, previous_state, new_state, reason
  )
  VALUES (
    p_target_user_id,
    v_actor,
    CASE WHEN p_status = 'suspended' THEN 'membership_suspended' ELSE 'membership_updated' END,
    CASE WHEN v_prev.user_id IS NULL THEN '{}'::jsonb ELSE to_jsonb(v_prev) END,
    to_jsonb(v_updated),
    v_clean_reason
  );

  RETURN jsonb_build_object(
    'ok', true,
    'entitlement', to_jsonb(v_updated),
    'effectiveTier', public.resolve_canonical_membership_tier(p_target_user_id)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_user_membership(uuid, text, text, timestamptz, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_membership(uuid, text, text, timestamptz, text) TO authenticated;

-- Revoke legacy upgrade_account_with_dots bypass from client roles
DO $$
BEGIN
  IF to_regprocedure('public.upgrade_account_with_dots(text,text)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.upgrade_account_with_dots(text, text) FROM PUBLIC, anon, authenticated;
  END IF;
END;
$$;

-- Unify chat retention entitlement resolver: canonical subscription_entitlements takes strict precedence
CREATE OR REPLACE FUNCTION public.resolve_user_chat_retention_entitlement(
  p_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_has_canonical boolean := false;
  v_plan_slug text := 'free';
  v_plan_tier text := 'standard_unverified';
  v_is_verified boolean := false;
  v_tier_key text := 'standard_unverified';
  v_rule public.chat_retention_entitlement_rules%ROWTYPE;
  v_saved_bytes bigint := 0;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'tier_key', 'standard_unverified',
      'plan_slug', 'free',
      'is_verified', false,
      'max_retention_policy', '7d',
      'max_retention_rank', 2,
      'saved_storage_quota_bytes', 104857600,
      'saved_storage_used_bytes', 0
    );
  END IF;

  -- 1. Canonical subscription_entitlements strictly governs whenever a row exists
  SELECT EXISTS (
    SELECT 1 FROM public.subscription_entitlements se WHERE se.user_id = p_user_id
  ) INTO v_has_canonical;

  IF v_has_canonical THEN
    SELECT se.plan_slug, coalesce(mp.benefits->>'chat_retention_tier', 'standard_unverified')
    INTO v_plan_slug, v_plan_tier
    FROM public.subscription_entitlements se
    JOIN public.membership_plans mp ON mp.slug = se.plan_slug
    WHERE se.user_id = p_user_id
      AND se.status IN ('active', 'cancelled')
      AND (se.expires_at IS NULL OR se.expires_at > now())
    LIMIT 1;
  ELSE
    -- Legacy fallback ONLY when user has no canonical subscription_entitlements row
    SELECT
      CASE s.tier
        WHEN 'institution' THEN 'business'
        WHEN 'enterprise' THEN 'business'
        WHEN 'pro' THEN 'pro'
        WHEN 'plus' THEN 'plus'
        ELSE 'free'
      END,
      CASE s.tier
        WHEN 'institution' THEN 'premium_eligible'
        WHEN 'enterprise' THEN 'premium_eligible'
        WHEN 'pro' THEN 'paid_eligible'
        WHEN 'plus' THEN 'paid_eligible'
        ELSE 'standard_unverified'
      END
    INTO v_plan_slug, v_plan_tier
    FROM public.account_subscriptions s
    WHERE s.user_id = p_user_id
      AND s.status IN ('active', 'cancelled')
      AND (s.expires_at IS NULL OR s.expires_at > now())
    LIMIT 1;
  END IF;

  v_plan_slug := coalesce(v_plan_slug, 'free');
  v_plan_tier := coalesce(v_plan_tier, 'standard_unverified');

  -- 2. Check active account_verifications
  SELECT EXISTS (
    SELECT 1
    FROM public.account_verifications av
    WHERE av.user_id = p_user_id
      AND av.status = 'verified'
      AND (av.expires_at IS NULL OR av.expires_at > now())
  ) INTO v_is_verified;

  -- 3. Highest earned tier wins
  IF v_plan_tier = 'premium_eligible' THEN
    v_tier_key := 'premium_eligible';
  ELSIF v_plan_tier = 'paid_eligible' THEN
    v_tier_key := 'paid_eligible';
  ELSIF v_is_verified THEN
    v_tier_key := 'verified';
  ELSE
    v_tier_key := 'standard_unverified';
  END IF;

  SELECT * INTO v_rule
  FROM public.chat_retention_entitlement_rules
  WHERE tier_key = v_tier_key;

  SELECT coalesce(sum(sm.saved_bytes), 0)::bigint
  INTO v_saved_bytes
  FROM public.saved_messages sm
  WHERE sm.user_id = p_user_id;

  RETURN jsonb_build_object(
    'tier_key', coalesce(v_rule.tier_key, 'standard_unverified'),
    'plan_slug', v_plan_slug,
    'is_verified', v_is_verified,
    'max_retention_policy', coalesce(v_rule.max_retention_policy, '7d'),
    'max_retention_rank', public.chat_retention_policy_rank(coalesce(v_rule.max_retention_policy, '7d')),
    'saved_storage_quota_bytes', coalesce(v_rule.saved_storage_quota_bytes, 104857600),
    'saved_storage_used_bytes', v_saved_bytes
  );
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_user_chat_retention_entitlement(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_user_chat_retention_entitlement(uuid) TO service_role;

-- Unify is_admin() to recognize platform_owner alongside admin and block cross-user probing
CREATE OR REPLACE FUNCTION public.is_admin(_user uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN _user IS NULL THEN false
    WHEN coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user::text) = 'service_role'
         OR current_user = 'service_role'
      THEN EXISTS (
        SELECT 1 FROM public.user_roles ur
        WHERE ur.user_id = _user AND ur.role IN ('admin', 'platform_owner')
      )
    WHEN auth.uid() IS NULL THEN false
    WHEN _user <> auth.uid()
         AND NOT EXISTS (
           SELECT 1 FROM public.user_roles ur
           WHERE ur.user_id = auth.uid() AND ur.role IN ('admin', 'platform_owner')
         )
      THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = _user AND ur.role IN ('admin', 'platform_owner')
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 2. C-4 — CLOSE DISAPPEARING / EXPIRED & CLEARED DIRECT MESSAGE BYPASS
--    Drops undropped 0018 permissive SELECT policy so 0039 expiry/cleared_at
--    filtering is strictly enforced on public.private_messages.
-- ------------------------------------------------------------------------------

DROP POLICY IF EXISTS "Members read conversation messages" ON public.private_messages;

-- ------------------------------------------------------------------------------
-- 3. C-5 & H-3 — CLOSE CLOSE-CIRCLE, PRIVACY & HUB/SIGNAL ROLE ENUMERATION
-- ------------------------------------------------------------------------------

-- C-5: Prevent anon and cross-user probing of Close Circle membership while
-- preserving safe anon SELECT planning on public.moments.
CREATE OR REPLACE FUNCTION public.is_in_close_circle(_author uuid, _viewer uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN _author IS NULL OR _viewer IS NULL THEN false
    WHEN coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user::text) = 'service_role'
         OR current_user = 'service_role'
      THEN EXISTS (
        SELECT 1
        FROM public.user_close_circle ucc
        WHERE ucc.user_id = _author
          AND ucc.member_id = _viewer
      )
    WHEN auth.uid() IS NULL OR (_viewer IS DISTINCT FROM auth.uid() AND _author IS DISTINCT FROM auth.uid())
      THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.user_close_circle ucc
      WHERE ucc.user_id = _author
        AND ucc.member_id = _viewer
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.is_in_close_circle(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_in_close_circle(uuid, uuid) TO anon, authenticated, service_role;

-- H-3a: Prevent anon & cross-user probing of private settings via get_user_privacy
CREATE OR REPLACE FUNCTION public.get_user_privacy(_user uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN _user IS NULL THEN '{}'::jsonb
    WHEN coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user::text) = 'service_role'
         OR current_user = 'service_role'
         OR auth.uid() = _user
      THEN coalesce(
        (
          SELECT jsonb_build_object(
            'read_receipts_enabled', coalesce(p.read_receipts_enabled, true),
            'active_presence_enabled', coalesce(p.active_presence_enabled, true),
            'last_active_enabled', coalesce(p.last_active_enabled, true)
          )
          FROM public.user_privacy_preferences p
          WHERE p.user_id = _user
        ),
        jsonb_build_object(
          'read_receipts_enabled', true,
          'active_presence_enabled', true,
          'last_active_enabled', true
        )
      )
    ELSE '{}'::jsonb
  END;
$$;

REVOKE ALL ON FUNCTION public.get_user_privacy(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_privacy(uuid) TO authenticated, service_role;

-- H-3b: Prevent anon & cross-user membership enumeration via hub_role & signal_role
CREATE OR REPLACE FUNCTION public.hub_role(_hub uuid, _user uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN _hub IS NULL OR _user IS NULL THEN NULL::text
    WHEN coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user::text) = 'service_role'
         OR current_user = 'service_role'
      THEN (
        SELECT role FROM public.hub_members
        WHERE hub_id = _hub AND user_id = _user AND status = 'active'
      )
    WHEN auth.uid() IS NULL THEN NULL::text
    WHEN _user <> auth.uid()
         AND NOT EXISTS (
           SELECT 1 FROM public.hub_members hm
           WHERE hm.hub_id = _hub
             AND hm.user_id = auth.uid()
             AND hm.status = 'active'
             AND hm.role IN ('owner', 'admin', 'moderator')
         )
      THEN NULL::text
    ELSE (
      SELECT role FROM public.hub_members
      WHERE hub_id = _hub AND user_id = _user AND status = 'active'
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.hub_role(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.hub_role(uuid, uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.signal_role(_signal uuid, _user uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN _signal IS NULL OR _user IS NULL THEN NULL::text
    WHEN coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user::text) = 'service_role'
         OR current_user = 'service_role'
      THEN (
        SELECT role FROM public.signal_publishers
        WHERE signal_id = _signal AND user_id = _user
      )
    WHEN auth.uid() IS NULL THEN NULL::text
    WHEN _user <> auth.uid()
         AND NOT EXISTS (
           SELECT 1 FROM public.signal_publishers sp
           WHERE sp.signal_id = _signal
             AND sp.user_id = auth.uid()
             AND sp.role = 'admin'
         )
      THEN NULL::text
    ELSE (
      SELECT role FROM public.signal_publishers
      WHERE signal_id = _signal AND user_id = _user
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.signal_role(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.signal_role(uuid, uuid) TO anon, authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 4. C-1 — CLOSE DOT TOP-UP MINTING, CLIENT PRICE TAMPERING, CURRENCY MISMATCH
--    & POST-CANCEL SETTLEMENT REPLAY EXPLOITS
-- ------------------------------------------------------------------------------

DROP POLICY IF EXISTS "Users create pending DOT topup intents" ON public.dot_topup_intents;
REVOKE INSERT, UPDATE, DELETE ON public.dot_topup_intents FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.dot_topup_intents TO authenticated;
GRANT ALL ON public.dot_topup_intents TO service_role;

CREATE OR REPLACE FUNCTION public.create_dot_topup_intent(
  p_dot_amount integer,
  p_rail text DEFAULT 'paystack',
  p_currency text DEFAULT 'NGN',
  p_fiat_amount_minor integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_pending_count integer;
  v_currency text := upper(coalesce(NULLIF(trim(p_currency), ''), 'NGN'));
  v_authoritative_minor integer;
  v_ref text;
  v_row public.dot_topup_intents%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_dot_amount IS NULL OR p_dot_amount < 10 OR p_dot_amount > 100000 THEN
    RAISE EXCEPTION 'Top-up amount must be between 10 and 100,000 DOT per transaction';
  END IF;
  IF p_rail <> 'paystack' THEN
    RAISE EXCEPTION 'Unsupported payment rail';
  END IF;

  -- Strictly compute fiat minor amount server-side; client p_fiat_amount_minor is IGNORED
  IF v_currency = 'NGN' THEN
    v_authoritative_minor := p_dot_amount * 2500; -- ₦25.00 per DOT (2500 kobo)
  ELSIF v_currency = 'USD' THEN
    v_authoritative_minor := p_dot_amount * 2;    -- $0.02 per DOT (2 cents)
  ELSE
    RAISE EXCEPTION 'Unsupported payment currency %', v_currency;
  END IF;

  SELECT count(*)::int INTO v_pending_count
  FROM public.dot_topup_intents
  WHERE user_id = v_uid
    AND status IN ('pending', 'awaiting_verification')
    AND created_at > now() - interval '24 hours';

  IF v_pending_count >= 5 THEN
    RAISE EXCEPTION 'Too many pending top-up requests in the last 24 hours. Please wait or complete an existing checkout.';
  END IF;

  v_ref := 'PINGDOT_' || replace(gen_random_uuid()::text, '-', '');

  INSERT INTO public.dot_topup_intents (
    user_id, rail, dot_amount, fiat_currency, fiat_amount_minor, provider_reference, status, receipt_number
  )
  VALUES (
    v_uid,
    'paystack',
    p_dot_amount,
    v_currency,
    v_authoritative_minor,
    v_ref,
    'pending',
    'RCPT-' || upper(left(v_ref, 14))
  )
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

REVOKE ALL ON FUNCTION public.create_dot_topup_intent(integer, text, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_dot_topup_intent(integer, text, text, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.settle_dot_topup_intent(
  p_provider_reference text,
  p_provider_event_id text,
  p_verified_amount_minor integer,
  p_currency text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_intent public.dot_topup_intents%ROWTYPE;
  v_currency text := upper(trim(coalesce(p_currency, '')));
BEGIN
  SELECT * INTO v_intent
  FROM public.dot_topup_intents
  WHERE provider_reference = p_provider_reference
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'DOT top-up intent not found for reference %', p_provider_reference;
  END IF;

  -- Idempotency: already settled -> safe no-op
  IF v_intent.status = 'settled' THEN
    RETURN jsonb_build_object('status', 'already_settled', 'intent_id', v_intent.id, 'dot_amount', v_intent.dot_amount);
  END IF;

  -- Strict state machine guard: never settle cancelled, failed, or refunded intents
  IF v_intent.status NOT IN ('pending', 'awaiting_verification') THEN
    RAISE EXCEPTION 'DOT top-up intent % is in non-settleable status %', v_intent.id, v_intent.status;
  END IF;

  -- Authoritative server amount MUST exist and match verified payment
  IF v_intent.fiat_amount_minor IS NULL OR v_intent.fiat_amount_minor <= 0 THEN
    RAISE EXCEPTION 'DOT top-up intent % is missing authoritative server fiat amount', v_intent.id;
  END IF;

  -- Strict currency equality guard (prevents 2000 kobo settling a $20 USD intent)
  IF v_currency = '' OR v_currency <> upper(coalesce(v_intent.fiat_currency, '')) THEN
    UPDATE public.dot_topup_intents
    SET status = 'failed',
        updated_at = now(),
        metadata = metadata || jsonb_build_object(
          'currency_mismatch_expected', v_intent.fiat_currency,
          'currency_mismatch_received', v_currency
        )
    WHERE id = v_intent.id;
    RAISE EXCEPTION 'Verified payment currency % does not match intent currency %', v_currency, v_intent.fiat_currency;
  END IF;

  IF p_verified_amount_minor IS NULL OR p_verified_amount_minor < v_intent.fiat_amount_minor THEN
    UPDATE public.dot_topup_intents
    SET status = 'failed',
        updated_at = now(),
        metadata = metadata || jsonb_build_object('mismatch_minor', p_verified_amount_minor)
    WHERE id = v_intent.id;
    RAISE EXCEPTION 'Verified payment amount is lower than intent amount';
  END IF;

  INSERT INTO public.dot_wallets (user_id, balance, lifetime_earned)
  VALUES (v_intent.user_id, v_intent.dot_amount, v_intent.dot_amount)
  ON CONFLICT (user_id) DO UPDATE
    SET balance = public.dot_wallets.balance + v_intent.dot_amount,
        lifetime_earned = public.dot_wallets.lifetime_earned + v_intent.dot_amount,
        updated_at = now();

  INSERT INTO public.dot_transactions (user_id, amount, tx_type, source, reference_id, description)
  VALUES (
    v_intent.user_id,
    v_intent.dot_amount,
    'bonus',
    'paystack_topup',
    p_provider_reference,
    'Verified DOT credit top-up (' || coalesce(v_intent.receipt_number, p_provider_reference) || ')'
  )
  ON CONFLICT DO NOTHING;

  UPDATE public.dot_topup_intents
  SET status = 'settled',
      verified_by_webhook = true,
      updated_at = now(),
      metadata = metadata || jsonb_build_object(
        'provider_event_id', p_provider_event_id,
        'verified_amount_minor', p_verified_amount_minor,
        'verified_currency', v_currency
      )
  WHERE id = v_intent.id;

  RETURN jsonb_build_object('status', 'settled', 'intent_id', v_intent.id, 'dot_amount', v_intent.dot_amount);
END;
$$;

REVOKE ALL ON FUNCTION public.settle_dot_topup_intent(text, text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_dot_topup_intent(text, text, integer, text) TO service_role;

-- ------------------------------------------------------------------------------
-- 5. C-6 — PREVENT BUSINESS SELF-VERIFICATION & OWNERSHIP HIJACK
-- ------------------------------------------------------------------------------

-- Ensure authenticated grants on business/developer tables are explicit (RLS enforces row & column rules)
GRANT SELECT, INSERT, UPDATE ON public.business_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.business_enquiries TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.developer_api_keys TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_business_profiles_privileged_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_is_service boolean := (
    coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user::text) = 'service_role'
    OR current_user = 'service_role'
  );
BEGIN
  IF v_is_service OR public.is_ping_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.verified_status IS DISTINCT FROM OLD.verified_status THEN
    RAISE EXCEPTION 'Business verification status can only be changed by Ping administrators' USING ERRCODE = '42501';
  END IF;

  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    RAISE EXCEPTION 'Business ownership cannot be reassigned via direct profile update' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_business_profiles_privileged_fields ON public.business_profiles;
CREATE TRIGGER trg_guard_business_profiles_privileged_fields
  BEFORE UPDATE ON public.business_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_business_profiles_privileged_fields();

-- ------------------------------------------------------------------------------
-- 6. H-1 — PROTECT business_enquiries.internal_notes FROM CUSTOMERS
--    Customers read their own enquiries through `get_my_business_enquiries()`,
--    which strictly omits internal_notes, assigned_agent_id, and internal labels.
-- ------------------------------------------------------------------------------

DROP POLICY IF EXISTS "Customers and business team read enquiries" ON public.business_enquiries;
DROP POLICY IF EXISTS "Business team read enquiries" ON public.business_enquiries;
CREATE POLICY "Business team read enquiries" ON public.business_enquiries
  FOR SELECT TO authenticated
  USING (public.is_business_member(business_id, auth.uid()));

CREATE OR REPLACE FUNCTION public.get_my_business_enquiries()
RETURNS TABLE (
  id uuid,
  business_id uuid,
  customer_id uuid,
  offering_id uuid,
  enquiry_type text,
  subject text,
  message text,
  preferred_date text,
  lead_status text,
  reply_message text,
  first_response_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    e.id,
    e.business_id,
    e.customer_id,
    e.offering_id,
    e.enquiry_type,
    e.subject,
    e.message,
    e.preferred_date,
    e.lead_status,
    e.reply_message,
    e.first_response_at,
    e.created_at,
    e.updated_at
  FROM public.business_enquiries e
  WHERE e.customer_id = auth.uid()
  ORDER BY e.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.get_my_business_enquiries() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_business_enquiries() TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 7. H-2 — LOCK developer_api_keys IMMUTABLE COLUMNS, FORBIDDEN SCOPES & UN-REVOKE
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.guard_developer_api_keys_security()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_is_service boolean := (
    coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user::text) = 'service_role'
    OR current_user = 'service_role'
  );
  v_forbidden text[] := ARRAY[
    'private_messages:read',
    'private_messages:write',
    'admin:*',
    'wallet:debit',
    'entitlements:write'
  ]::text[];
BEGIN
  IF NEW.scopes IS NOT NULL AND NEW.scopes && v_forbidden THEN
    RAISE EXCEPTION 'Forbidden privileged scope requested on developer API key' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE' AND NOT v_is_service THEN
    IF NEW.owner_id IS DISTINCT FROM OLD.owner_id
       OR NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.key_hash IS DISTINCT FROM OLD.key_hash
       OR NEW.key_prefix IS DISTINCT FROM OLD.key_prefix
       OR NEW.environment IS DISTINCT FROM OLD.environment
       OR NEW.scopes IS DISTINCT FROM OLD.scopes
       OR NEW.rate_limit_per_min IS DISTINCT FROM OLD.rate_limit_per_min THEN
      RAISE EXCEPTION 'Developer API key credentials, scopes, and rate limits are immutable after creation' USING ERRCODE = '42501';
    END IF;

    IF OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS NULL THEN
      RAISE EXCEPTION 'Revoked developer API keys cannot be re-activated' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_developer_api_keys_security ON public.developer_api_keys;
CREATE TRIGGER trg_guard_developer_api_keys_security
  BEFORE INSERT OR UPDATE ON public.developer_api_keys
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_developer_api_keys_security();

-- ------------------------------------------------------------------------------
-- 8. H-5, H-4 & H-12 — PINGS, MOMENTS & PROFILES VISIBILITY HARDENING
-- ------------------------------------------------------------------------------

-- H-5: Prevent visibility = 'hub' Pings from leaking publicly
DROP POLICY IF EXISTS "Pings are public" ON public.pings;
CREATE POLICY "Pings are public" ON public.pings
  FOR SELECT TO anon, authenticated
  USING (
    hidden_at IS NULL
    AND (scheduled_for IS NULL OR scheduled_for <= now())
    AND (
      user_id = (select auth.uid())
      OR (
        coalesce(visibility, 'public') = 'public'
        AND public.can_view_profile_content(pings.user_id)
      )
      OR (
        visibility = 'hub'
        AND (select auth.uid()) IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.hub_pings hp
          JOIN public.hub_members hm
            ON hm.hub_id = hp.hub_id
           AND hm.user_id = (select auth.uid())
           AND hm.status = 'active'
          WHERE hp.ping_id = pings.id
            AND hp.removed_at IS NULL
        )
      )
    )
  );

-- H-4: Enforce Moments expiry (unless highlighted/owner) & private-profile guard on public Moments
DROP POLICY IF EXISTS "Moments viewable by authorized audience" ON public.moments;
CREATE POLICY "Moments viewable by authorized audience" ON public.moments
  FOR SELECT TO anon, authenticated
  USING (
    deleted_at IS NULL
    AND (
      author_id = (select auth.uid())
      OR (
        (
          expires_at IS NULL
          OR expires_at > now()
          OR EXISTS (
            SELECT 1
            FROM public.highlight_items hi
            JOIN public.highlights h ON h.id = hi.highlight_id
            WHERE hi.moment_id = moments.id
              AND (h.is_private = false OR h.user_id = (select auth.uid()))
          )
        )
        AND NOT (
          (select auth.uid()) IS NOT NULL
          AND public.is_blocked_with(moments.author_id)
        )
        AND (
          (
            audience = 'public'
            AND public.can_view_profile_content(moments.author_id)
          )
          OR (
            audience = 'followers'
            AND (select auth.uid()) IS NOT NULL
            AND EXISTS (
              SELECT 1
              FROM public.follows f
              WHERE f.follower_id = (select auth.uid())
                AND f.following_id = moments.author_id
            )
          )
          OR (
            audience = 'hub'
            AND hub_id IS NOT NULL
            AND (select auth.uid()) IS NOT NULL
            AND EXISTS (
              SELECT 1
              FROM public.hub_members hm
              WHERE hm.hub_id = moments.hub_id
                AND hm.user_id = (select auth.uid())
                AND hm.status = 'active'
            )
          )
          OR (
            audience = 'close_circle'
            AND (select auth.uid()) IS NOT NULL
            AND public.is_in_close_circle(moments.author_id, (select auth.uid()))
          )
        )
      )
    )
  );

-- H-12: Replace 0047 profiles SELECT policy so 0-activity new signups are visible
-- on /@username & discovery while private profiles are protected from non-mutuals/anon
DROP POLICY IF EXISTS "Profiles are public" ON public.profiles;
CREATE POLICY "Profiles are public" ON public.profiles
  FOR SELECT TO anon, authenticated
  USING (
    (select auth.uid()) = id
    OR (
      NOT (
        (select auth.uid()) IS NOT NULL
        AND public.is_blocked_with(profiles.id)
      )
      AND (
        coalesce(profile_visibility, 'public') <> 'private'
        OR public.can_view_profile_content(profiles.id)
      )
    )
  );

-- ------------------------------------------------------------------------------
-- 9. C-3 & H-6 — FIX CRASHING CLIP DELETION CLEANUP TRIGGER & BUCKET CHECKS
-- ------------------------------------------------------------------------------

DO $$
BEGIN
  IF to_regclass('public.media_deletion_queue') IS NOT NULL THEN
    ALTER TABLE public.media_deletion_queue
      DROP CONSTRAINT IF EXISTS media_deletion_queue_source_type_check;
    ALTER TABLE public.media_deletion_queue
      ADD CONSTRAINT media_deletion_queue_source_type_check
      CHECK (
        source_type IN (
          'private_message_expired',
          'private_message_deleted',
          'hub_message_deleted',
          'moment_deleted',
          'moment_expired',
          'clip_deleted',
          'ping_deleted',
          'staging_orphan',
          'profile_avatar_replaced',
          'account_deleted'
        )
      );
  END IF;
END;
$$;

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

    IF v_url LIKE 'storage://clips/%' THEN
      v_bucket := 'clips';
      v_key := substr(v_url, length('storage://clips/') + 1);
    ELSIF v_url LIKE 'storage://media/%' THEN
      v_bucket := 'media';
      v_key := substr(v_url, length('storage://media/') + 1);
    ELSIF v_url LIKE 'storage://private-moments/%' THEN
      v_bucket := 'private-moments';
      v_key := substr(v_url, length('storage://private-moments/') + 1);
    ELSE
      FOREACH v_marker IN ARRAY ARRAY['/storage/v1/object/public/clips/', '/storage/v1/object/public/media/']
      LOOP
        v_idx := strpos(v_url, v_marker);
        IF v_idx > 0 THEN
          v_bucket := CASE WHEN v_marker LIKE '%/clips/' THEN 'clips' ELSE 'media' END;
          v_key := split_part(substr(v_url, v_idx + length(v_marker)), '?', 1);
          EXIT;
        END IF;
      END LOOP;
    END IF;

    IF v_bucket IS NOT NULL
       AND v_key IS NOT NULL
       AND v_key <> ''
       AND position('..' IN v_key) = 0
       AND v_key LIKE OLD.creator_id::text || '/%' THEN
      INSERT INTO public.media_deletion_queue (
        provider,
        bucket,
        object_key,
        source_type,
        source_id,
        owner_id,
        status
      )
      VALUES (
        'supabase_storage',
        v_bucket,
        v_key,
        'clip_deleted',
        OLD.id,
        CASE
          WHEN EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = OLD.creator_id)
            THEN OLD.creator_id
          ELSE NULL
        END,
        'pending'
      )
      ON CONFLICT (provider, bucket, object_key) DO NOTHING;
    END IF;
  END LOOP;

  RETURN OLD;
END;
$$;

-- Allow GDPR account-deletion anonymization (ON DELETE SET NULL on actor_user_id/subject_user_id)
-- while keeping economic_events strictly append-only against all normal UPDATE/DELETE operations.
CREATE OR REPLACE FUNCTION public.prevent_economic_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND current_setting('ping.account_deletion_anonymizing', true) = 'on'
     AND (NEW.actor_user_id IS NULL OR NEW.actor_user_id = OLD.actor_user_id)
     AND (NEW.subject_user_id IS NULL OR NEW.subject_user_id = OLD.subject_user_id)
     AND NEW.event_type IS NOT DISTINCT FROM OLD.event_type
     AND NEW.event_category IS NOT DISTINCT FROM OLD.event_category
     AND NEW.verification_tier IS NOT DISTINCT FROM OLD.verification_tier
     AND NEW.metadata IS NOT DISTINCT FROM OLD.metadata
     AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'economic_events is an append-only measurement log and cannot be modified or deleted'
    USING ERRCODE = '42501';
END;
$$;

-- ------------------------------------------------------------------------------
-- 10. C-2 — COMPLETE, CRASH-FREE ACCOUNT DELETION RPC (PAIRED WITH /api/account/delete)
--     Enqueues all owned media for storage/R2 deletion, purges privileged roles,
--     entitlements, API keys, and deletes public.profiles without crashing on Clips
--     or append-only economic_events anonymization.
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.delete_user_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_avatar text;
  v_idx integer;
  v_key text;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('ping.account_deletion_anonymizing', 'on', true);

  -- 1. Enqueue all owned media_assets for physical Storage/R2 cleanup
  IF to_regclass('public.media_assets') IS NOT NULL
     AND to_regclass('public.media_deletion_queue') IS NOT NULL THEN
    INSERT INTO public.media_deletion_queue (
      provider, bucket, object_key, source_type, source_id, owner_id, size_bytes, status
    )
    SELECT
      ma.provider,
      ma.bucket,
      ma.object_key,
      'account_deleted',
      v_caller,
      NULL,
      coalesce(ma.size_bytes, 0),
      'pending'
    FROM public.media_assets ma
    WHERE ma.owner_id = v_caller
      AND ma.bucket IS NOT NULL
      AND ma.object_key IS NOT NULL
      AND btrim(ma.object_key) <> ''
      AND position('..' IN ma.object_key) = 0
    ON CONFLICT (provider, bucket, object_key) DO NOTHING;
  END IF;

  -- 2. Enqueue profile avatar if hosted in public 'media' bucket
  IF to_regclass('public.media_deletion_queue') IS NOT NULL THEN
    SELECT avatar_url INTO v_avatar FROM public.profiles WHERE id = v_caller;
    IF v_avatar IS NOT NULL THEN
      v_idx := strpos(v_avatar, '/storage/v1/object/public/media/');
      IF v_idx > 0 THEN
        v_key := split_part(substr(v_avatar, v_idx + length('/storage/v1/object/public/media/')), '?', 1);
        IF v_key <> '' AND position('..' IN v_key) = 0 AND v_key LIKE v_caller::text || '/%' THEN
          INSERT INTO public.media_deletion_queue (
            provider, bucket, object_key, source_type, source_id, owner_id, status
          )
          VALUES ('supabase_storage', 'media', v_key, 'account_deleted', v_caller, NULL, 'pending')
          ON CONFLICT (provider, bucket, object_key) DO NOTHING;
        END IF;
      END IF;
    END IF;
  END IF;

  -- 3. Purge privileged role/admin/API-key/entitlement records not cascading from profiles
  IF to_regclass('public.user_roles') IS NOT NULL THEN
    DELETE FROM public.user_roles WHERE user_id = v_caller;
  END IF;
  IF to_regclass('public.admin_appointments') IS NOT NULL THEN
    DELETE FROM public.admin_appointments WHERE user_id = v_caller;
  END IF;
  IF to_regclass('public.admin_user_permissions') IS NOT NULL THEN
    DELETE FROM public.admin_user_permissions WHERE user_id = v_caller;
  END IF;
  IF to_regclass('public.developer_api_keys') IS NOT NULL THEN
    DELETE FROM public.developer_api_keys WHERE owner_id = v_caller;
  END IF;
  IF to_regclass('public.feature_entitlement_grants') IS NOT NULL THEN
    DELETE FROM public.feature_entitlement_grants WHERE user_id = v_caller;
  END IF;
  IF to_regclass('public.course_entitlements') IS NOT NULL THEN
    DELETE FROM public.course_entitlements WHERE user_id = v_caller;
  END IF;
  IF to_regclass('public.subscription_entitlements') IS NOT NULL THEN
    DELETE FROM public.subscription_entitlements WHERE user_id = v_caller;
  END IF;
  IF to_regclass('public.account_subscriptions') IS NOT NULL THEN
    DELETE FROM public.account_subscriptions WHERE user_id = v_caller;
  END IF;

  -- 4. Delete user profile (cascades to pings, clips [via repaired trigger], moments, comments, etc.)
  DELETE FROM public.profiles WHERE id = v_caller;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_user_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_user_account() TO authenticated, service_role;
