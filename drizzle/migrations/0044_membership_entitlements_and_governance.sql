-- 0044_membership_entitlements_and_governance.sql
-- Centralized Standard / Builder Plus / Builder Pro membership statuses,
-- per-feature administrative grants/revocations, immutable entitlement audit log,
-- failed authorization attempt log, usage counters, and server-side entitlement RPCs.
--
-- Safety & Rollback:
-- - Forward-only, non-destructive, idempotent.
-- - Reuses existing `public.membership_plans`, `public.subscription_entitlements`,
--   and `public.subscription_receipts` tables (zero duplicate membership tables).
-- - Strict RLS on all tables (zero open `USING (true)` policies).
-- - Keeps Membership strictly separate from Identity Verification, Admin Roles, and DOT Rewards.
--
-- Rollback strategy (non-destructive):
--   DROP TRIGGER IF EXISTS enforce_ping_scheduling_entitlement_trg ON public.pings;
--   DROP FUNCTION IF EXISTS public.enforce_ping_scheduling_entitlement();
--   DROP FUNCTION IF EXISTS public.admin_revoke_feature_grant(uuid, text);
--   DROP FUNCTION IF EXISTS public.admin_manage_feature_grant(uuid, text, text, timestamptz, text);
--   DROP FUNCTION IF EXISTS public.admin_set_user_membership(uuid, text, text, timestamptz, text);
--   DROP FUNCTION IF EXISTS public.check_feature_entitlement(uuid, text, text, boolean, text);
--   DROP FUNCTION IF EXISTS public.get_effective_user_entitlements(uuid);
--   DROP TABLE IF EXISTS public.entitlement_usage_counters;
--   DROP TABLE IF EXISTS public.entitlement_denial_logs;
--   DROP TABLE IF EXISTS public.entitlement_audit_logs;
--   DROP TABLE IF EXISTS public.feature_entitlement_grants;

-- ============================================================================
-- 1. EXTEND EXISTING MEMBERSHIP & SUBSCRIPTION TABLES NON-DESTRUCTIVELY
-- ============================================================================

UPDATE public.membership_plans
SET name = 'Standard',
    badge = 'Standard',
    tagline = 'Core communication, public Pings, basic voice notes, Moments, Community Hubs, Signals, and essential security.',
    updated_at = now()
WHERE slug = 'free' AND name = 'Free';

DO $$
DECLARE
  v_con text;
BEGIN
  SELECT conname INTO v_con
  FROM pg_constraint
  WHERE conrelid = 'public.subscription_entitlements'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%status%';
  IF v_con IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.subscription_entitlements DROP CONSTRAINT %I', v_con);
  END IF;
END $$;

ALTER TABLE public.subscription_entitlements
  ADD CONSTRAINT subscription_entitlements_status_check
  CHECK (status IN ('standard', 'active', 'pending', 'expired', 'suspended', 'cancelled'));

ALTER TABLE public.subscription_entitlements
  ADD COLUMN IF NOT EXISTS suspended_reason text,
  ADD COLUMN IF NOT EXISTS status_updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

DO $$
DECLARE
  v_con text;
BEGIN
  SELECT conname INTO v_con
  FROM pg_constraint
  WHERE conrelid = 'public.subscription_receipts'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%action%';
  IF v_con IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.subscription_receipts DROP CONSTRAINT %I', v_con);
  END IF;
END $$;

ALTER TABLE public.subscription_receipts
  ADD CONSTRAINT subscription_receipts_action_check
  CHECK (action IN ('activate', 'renew', 'cancel', 'expire', 'admin_update', 'suspend'));

-- ============================================================================
-- 2. FEATURE ENTITLEMENT GRANTS, AUDIT LOGS, DENIAL LOGS & USAGE COUNTERS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.feature_entitlement_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  feature_key text NOT NULL CHECK (char_length(trim(feature_key)) BETWEEN 3 AND 80),
  effect text NOT NULL CHECK (effect IN ('grant', 'revoke')),
  expires_at timestamptz,
  reason text NOT NULL DEFAULT '' CHECK (char_length(reason) <= 500),
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS feature_entitlement_grants_user_idx
  ON public.feature_entitlement_grants (user_id, feature_key)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS public.entitlement_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (
    action IN (
      'membership_updated',
      'membership_suspended',
      'feature_granted',
      'feature_revoked',
      'grant_cancelled'
    )
  ),
  feature_key text,
  previous_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  new_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  reason text NOT NULL DEFAULT '' CHECK (char_length(reason) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS entitlement_audit_logs_target_idx
  ON public.entitlement_audit_logs (target_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.entitlement_denial_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  feature_key text NOT NULL CHECK (char_length(trim(feature_key)) BETWEEN 3 AND 80),
  required_tier text NOT NULL CHECK (required_tier IN ('standard', 'builder_plus', 'builder_pro')),
  effective_tier text NOT NULL CHECK (effective_tier IN ('standard', 'builder_plus', 'builder_pro')),
  membership_status text NOT NULL CHECK (
    membership_status IN ('standard', 'active', 'pending', 'expired', 'suspended', 'cancelled')
  ),
  denial_reason text NOT NULL CHECK (char_length(trim(denial_reason)) BETWEEN 2 AND 80),
  surface text NOT NULL DEFAULT 'server' CHECK (char_length(surface) <= 80),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS entitlement_denial_logs_created_idx
  ON public.entitlement_denial_logs (created_at DESC);

CREATE TABLE IF NOT EXISTS public.entitlement_usage_counters (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  quota_key text NOT NULL CHECK (char_length(trim(quota_key)) BETWEEN 2 AND 64),
  period_key text NOT NULL CHECK (char_length(trim(period_key)) BETWEEN 4 AND 32),
  used_count integer NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, quota_key, period_key)
);

-- ============================================================================
-- 3. STRICT RLS POLICIES (NO CLIENT WRITES, NO OPEN USING(true))
-- ============================================================================

ALTER TABLE public.feature_entitlement_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entitlement_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entitlement_denial_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entitlement_usage_counters ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON
  public.feature_entitlement_grants,
  public.entitlement_audit_logs,
  public.entitlement_denial_logs,
  public.entitlement_usage_counters
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.feature_entitlement_grants TO authenticated;
GRANT SELECT ON public.entitlement_usage_counters TO authenticated;
GRANT SELECT ON public.entitlement_audit_logs TO authenticated;
GRANT SELECT ON public.entitlement_denial_logs TO authenticated;

DROP POLICY IF EXISTS "Users read own feature grants" ON public.feature_entitlement_grants;
CREATE POLICY "Users read own feature grants" ON public.feature_entitlement_grants
  FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    OR public.has_admin_permission('economy.view')
    OR public.is_ping_admin()
  );

DROP POLICY IF EXISTS "Users read own entitlement usage" ON public.entitlement_usage_counters;
CREATE POLICY "Users read own entitlement usage" ON public.entitlement_usage_counters
  FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    OR public.has_admin_permission('economy.view')
    OR public.is_ping_admin()
  );

DROP POLICY IF EXISTS "Admins read entitlement audit logs" ON public.entitlement_audit_logs;
CREATE POLICY "Admins read entitlement audit logs" ON public.entitlement_audit_logs
  FOR SELECT TO authenticated
  USING (
    public.has_admin_permission('economy.view')
    OR public.has_admin_permission('admin.view_audit')
    OR public.is_ping_admin()
  );

DROP POLICY IF EXISTS "Admins read entitlement denial logs" ON public.entitlement_denial_logs;
CREATE POLICY "Admins read entitlement denial logs" ON public.entitlement_denial_logs
  FOR SELECT TO authenticated
  USING (
    public.has_admin_permission('economy.view')
    OR public.has_admin_permission('admin.view_audit')
    OR public.is_ping_admin()
  );

-- ============================================================================
-- 4. AUTHORITATIVE SERVER-SIDE ENTITLEMENT & GOVERNANCE RPCs
-- ============================================================================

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
  v_target uuid := coalesce(p_user_id, auth.uid());
  v_sub public.subscription_entitlements%ROWTYPE;
  v_recorded_tier text := 'standard';
  v_effective_tier text := 'standard';
  v_status text := 'standard';
  v_grants jsonb := '[]'::jsonb;
  v_usage jsonb := '{}'::jsonb;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF v_target <> v_caller
     AND NOT public.has_admin_permission('economy.view')
     AND NOT public.is_ping_admin() THEN
    RAISE EXCEPTION 'Cannot inspect another user''s membership entitlements' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_sub
  FROM public.subscription_entitlements
  WHERE user_id = v_target;

  IF FOUND THEN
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
    'startedAt', v_sub.started_at,
    'expiresAt', v_sub.expires_at,
    'cancelledAt', v_sub.cancelled_at,
    'suspendedReason', v_sub.suspended_reason,
    'grants', v_grants,
    'usage', v_usage
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_effective_user_entitlements(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_effective_user_entitlements(uuid) TO authenticated;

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
  IF v_target IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF v_caller IS NOT NULL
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
GRANT EXECUTE ON FUNCTION public.check_feature_entitlement(uuid, text, text, boolean, text) TO authenticated;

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

  RETURN to_jsonb(v_updated);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_user_membership(uuid, text, text, timestamptz, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_membership(uuid, text, text, timestamptz, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_manage_feature_grant(
  p_target_user_id uuid,
  p_feature_key text,
  p_effect text,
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
  v_clean_reason text := left(btrim(coalesce(p_reason, '')), 500);
  v_grant public.feature_entitlement_grants%ROWTYPE;
BEGIN
  IF v_actor IS NULL
     OR (NOT public.has_admin_permission('economy.manage_plans') AND NOT public.is_ping_admin()) THEN
    RAISE EXCEPTION 'Administrator permission economy.manage_plans required' USING ERRCODE = '42501';
  END IF;

  IF p_target_user_id = v_actor THEN
    RAISE EXCEPTION 'Administrators cannot grant themselves feature entitlements' USING ERRCODE = '42501';
  END IF;

  IF p_effect NOT IN ('grant', 'revoke') THEN
    RAISE EXCEPTION 'Effect must be grant or revoke';
  END IF;

  IF char_length(v_clean_reason) < 3 THEN
    RAISE EXCEPTION 'Audit reason (min 3 characters) is required';
  END IF;

  -- Close prior active grants for the same user+feature so latest rule is unambiguous
  UPDATE public.feature_entitlement_grants
  SET revoked_by = v_actor,
      revoked_at = now(),
      updated_at = now()
  WHERE user_id = p_target_user_id
    AND feature_key = p_feature_key
    AND revoked_at IS NULL;

  INSERT INTO public.feature_entitlement_grants (
    user_id, feature_key, effect, expires_at, reason, granted_by
  )
  VALUES (
    p_target_user_id,
    left(btrim(p_feature_key), 80),
    p_effect,
    p_expires_at,
    v_clean_reason,
    v_actor
  )
  RETURNING * INTO v_grant;

  INSERT INTO public.entitlement_audit_logs (
    target_user_id, actor_id, action, feature_key, previous_state, new_state, reason
  )
  VALUES (
    p_target_user_id,
    v_actor,
    CASE WHEN p_effect = 'grant' THEN 'feature_granted' ELSE 'feature_revoked' END,
    v_grant.feature_key,
    '{}'::jsonb,
    to_jsonb(v_grant),
    v_clean_reason
  );

  RETURN to_jsonb(v_grant);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_manage_feature_grant(uuid, text, text, timestamptz, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_manage_feature_grant(uuid, text, text, timestamptz, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_revoke_feature_grant(
  p_grant_id uuid,
  p_reason text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_clean_reason text := left(btrim(coalesce(p_reason, '')), 500);
  v_existing public.feature_entitlement_grants%ROWTYPE;
  v_updated public.feature_entitlement_grants%ROWTYPE;
BEGIN
  IF v_actor IS NULL
     OR (NOT public.has_admin_permission('economy.manage_plans') AND NOT public.is_ping_admin()) THEN
    RAISE EXCEPTION 'Administrator permission economy.manage_plans required' USING ERRCODE = '42501';
  END IF;

  IF char_length(v_clean_reason) < 3 THEN
    RAISE EXCEPTION 'Audit reason (min 3 characters) is required';
  END IF;

  SELECT * INTO v_existing FROM public.feature_entitlement_grants WHERE id = p_grant_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Feature grant not found';
  END IF;

  UPDATE public.feature_entitlement_grants
  SET revoked_by = v_actor,
      revoked_at = now(),
      updated_at = now()
  WHERE id = p_grant_id
  RETURNING * INTO v_updated;

  INSERT INTO public.entitlement_audit_logs (
    target_user_id, actor_id, action, feature_key, previous_state, new_state, reason
  )
  VALUES (
    v_updated.user_id,
    v_actor,
    'grant_cancelled',
    v_updated.feature_key,
    to_jsonb(v_existing),
    to_jsonb(v_updated),
    v_clean_reason
  );

  RETURN to_jsonb(v_updated);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_revoke_feature_grant(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_revoke_feature_grant(uuid, text) TO authenticated;

-- ============================================================================
-- 5. SERVER-SIDE DATABASE ENFORCEMENT FOR PAID SCHEDULED PINGS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.enforce_ping_scheduling_entitlement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_check jsonb;
BEGIN
  -- Immediate Pings (scheduled_for IS NULL) are always allowed on Standard.
  IF NEW.scheduled_for IS NULL THEN
    RETURN NEW;
  END IF;

  v_check := public.check_feature_entitlement(
    NEW.user_id,
    'content.scheduling',
    'builder_plus',
    true,
    'db_pings_trigger'
  );

  IF coalesce((v_check ->> 'allowed')::boolean, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Scheduled publishing requires an active Builder Plus or Builder Pro membership'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_ping_scheduling_entitlement_trg ON public.pings;
CREATE TRIGGER enforce_ping_scheduling_entitlement_trg
  BEFORE INSERT OR UPDATE OF scheduled_for ON public.pings
  FOR EACH ROW
  WHEN (NEW.scheduled_for IS NOT NULL)
  EXECUTE FUNCTION public.enforce_ping_scheduling_entitlement();
