-- ==============================================================================
-- PING BY DOT — MIGRATION 0055: PING AFFILIATES & THE 100 AFRICAN CREATOR ARMY
-- ==============================================================================
-- Reconciles with existing Ping infrastructure:
--   - public.profiles (accounts)
--   - public.dot_wallets (purchased_balance = DOT Credits, earned_balance = earned DOT)
--   - public.dot_transactions (append-only DOT Credit ledger)
--   - public.account_subscriptions / public.user_memberships (Builder Plus / Pro)
--   - public.notifications (creator & campaign owner notifications)
--   - public.is_ping_admin() / public.user_roles (RBAC & founder/internal treasury)
--
-- Financial & Security Invariants:
--   1. DOT Credits (dot_wallets.purchased_balance) and DOT Diamonds
--      (affiliate_diamond_wallets) NEVER share an interchangeable balance.
--   2. Ordinary campaign owners must reserve DOT Credits before activation.
--      Founder/internal campaigns use an explicit, audited `internal_treasury`
--      funding mechanism restricted strictly to authorized Ping administrators.
--   3. All commission calculations, liability creation, atomic settlement, and
--      post-settlement reversals run server-side via SECURITY DEFINER RPCs
--      restricted to service_role (never trusting browser values).
--   4. Append-only ledgers (affiliate_reward_transactions, affiliate_audit_logs)
--      prohibit UPDATE and DELETE at the database trigger level.
--   5. Zero USING (true) or WITH CHECK (true) RLS policies.
-- ==============================================================================

-- ==============================================================================
-- 1. CREATOR PROFILES & 100 AFRICAN CREATOR ARMY COHORT
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.affiliate_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  affiliate_code text NOT NULL UNIQUE CHECK (affiliate_code ~ '^[a-z0-9][a-z0-9_-]{2,31}$'),
  display_name text NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 2 AND 100),
  country text NOT NULL CHECK (char_length(btrim(country)) BETWEEN 2 AND 80),
  region text NOT NULL DEFAULT 'Africa',
  preferred_languages text[] NOT NULL DEFAULT ARRAY['English']::text[],
  social_platforms text[] NOT NULL DEFAULT ARRAY[]::text[],
  social_links jsonb NOT NULL DEFAULT '{}'::jsonb,
  declared_audience_size integer NOT NULL DEFAULT 0 CHECK (declared_audience_size >= 0),
  verified_audience_size integer CHECK (verified_audience_size IS NULL OR verified_audience_size >= 0),
  content_categories text[] NOT NULL DEFAULT ARRAY[]::text[],
  eligibility_status text NOT NULL DEFAULT 'pending_review' CHECK (
    eligibility_status IN ('pending_review', 'approved', 'suspended', 'rejected')
  ),
  kyc_status text NOT NULL DEFAULT 'unverified' CHECK (
    kyc_status IN ('unverified', 'pending', 'verified', 'rejected')
  ),
  payment_eligibility_status text NOT NULL DEFAULT 'pending' CHECK (
    payment_eligibility_status IN ('pending', 'eligible', 'restricted')
  ),
  terms_accepted_at timestamptz,
  terms_version text NOT NULL DEFAULT 'v1.0',
  is_founding_army boolean NOT NULL DEFAULT false,
  founding_cohort_number integer UNIQUE CHECK (
    founding_cohort_number IS NULL OR (founding_cohort_number >= 1 AND founding_cohort_number <= 100)
  ),
  cohort_status text NOT NULL DEFAULT 'none' CHECK (
    cohort_status IN ('none', 'applied', 'shortlisted', 'active', 'alumni', 'inactive')
  ),
  contribution_areas text[] NOT NULL DEFAULT ARRAY[]::text[],
  voluntary_commitments text,
  application_notes text,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS affiliate_profiles_status_idx
  ON public.affiliate_profiles (eligibility_status, is_founding_army, created_at DESC);

CREATE INDEX IF NOT EXISTS affiliate_profiles_country_idx
  ON public.affiliate_profiles (country, cohort_status);

-- Separate DOT Diamonds Creator Reward Wallet (never interchangeable with DOT Credits)
CREATE TABLE IF NOT EXISTS public.affiliate_diamond_wallets (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  available_diamonds numeric(14, 2) NOT NULL DEFAULT 0 CHECK (available_diamonds >= 0),
  pending_diamonds numeric(14, 2) NOT NULL DEFAULT 0 CHECK (pending_diamonds >= 0),
  approved_diamonds numeric(14, 2) NOT NULL DEFAULT 0 CHECK (approved_diamonds >= 0),
  lifetime_settled_diamonds numeric(14, 2) NOT NULL DEFAULT 0 CHECK (lifetime_settled_diamonds >= 0),
  lifetime_reversed_diamonds numeric(14, 2) NOT NULL DEFAULT 0 CHECK (lifetime_reversed_diamonds >= 0),
  recovery_balance_diamonds numeric(14, 2) NOT NULL DEFAULT 0 CHECK (recovery_balance_diamonds >= 0),
  lifetime_redeemed_diamonds numeric(14, 2) NOT NULL DEFAULT 0 CHECK (lifetime_redeemed_diamonds >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ==============================================================================
-- 2. AFFILIATE CAMPAIGNS, COMMISSION RULES & DOT CREDIT BUDGETS
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.affiliate_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_code text NOT NULL UNIQUE CHECK (campaign_code ~ '^[a-z0-9][a-z0-9_-]{2,47}$'),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 3 AND 140),
  owner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  owner_organization_name text NOT NULL CHECK (char_length(btrim(owner_organization_name)) BETWEEN 2 AND 120),
  owner_type text NOT NULL CHECK (
    owner_type IN (
      'ping_admin',
      'avantage_subsidiary',
      'approved_business',
      'institutional_partner',
      'commercial_partner'
    )
  ),
  product_type text NOT NULL CHECK (
    product_type IN ('ping_subscription', 'dot_build_v1', 'venture_product', 'service', 'opportunity')
  ),
  product_name text NOT NULL CHECK (char_length(btrim(product_name)) BETWEEN 2 AND 120),
  product_description text NOT NULL,
  objectives text NOT NULL,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  eligible_countries text[] NOT NULL DEFAULT ARRAY['ALL_AFRICA']::text[],
  eligible_creator_categories text[] NOT NULL DEFAULT ARRAY['all']::text[],
  requires_paid_subscription boolean NOT NULL DEFAULT false,
  founding_army_priority boolean NOT NULL DEFAULT false,
  qualifying_conversion_event text NOT NULL CHECK (
    qualifying_conversion_event IN (
      'first_paid_subscription',
      'valid_application_submitted',
      'application_approved',
      'admission_completed',
      'verified_purchase'
    )
  ),
  attribution_window_days integer NOT NULL DEFAULT 30 CHECK (attribution_window_days BETWEEN 1 AND 365),
  attribution_model text NOT NULL DEFAULT 'last_eligible_click_locked' CHECK (
    attribution_model IN ('last_eligible_click_locked', 'first_eligible_click_locked')
  ),
  commission_base_policy text NOT NULL DEFAULT 'net_paid_excluding_tax_and_refunds',
  upgrade_attribution_rule text NOT NULL DEFAULT 'upgrade_delta_only' CHECK (
    upgrade_attribution_rule IN ('upgrade_delta_only', 'first_purchase_only', 'no_upgrade_commission')
  ),
  refund_cancellation_rules text NOT NULL,
  terms_and_conditions text NOT NULL,
  promotional_assets jsonb NOT NULL DEFAULT '[]'::jsonb,
  destination_path text NOT NULL DEFAULT '/upgrades' CHECK (destination_path LIKE '/%'),
  funding_source text NOT NULL DEFAULT 'dot_credits' CHECK (
    funding_source IN ('dot_credits', 'internal_treasury')
  ),
  status text NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'pending_approval', 'active', 'paused', 'suspended', 'ended', 'archived')
  ),
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS affiliate_campaigns_status_idx
  ON public.affiliate_campaigns (status, created_at DESC);

CREATE INDEX IF NOT EXISTS affiliate_campaigns_owner_idx
  ON public.affiliate_campaigns (owner_user_id, status);

CREATE TABLE IF NOT EXISTS public.affiliate_commission_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.affiliate_campaigns(id) ON DELETE CASCADE,
  product_sku text NOT NULL CHECK (char_length(btrim(product_sku)) BETWEEN 2 AND 64),
  product_label text NOT NULL,
  reward_type text NOT NULL CHECK (reward_type IN ('percentage', 'fixed_diamonds')),
  commission_rate_bps integer CHECK (
    commission_rate_bps IS NULL OR (commission_rate_bps >= 0 AND commission_rate_bps <= 5000)
  ),
  fixed_diamonds numeric(12, 2) CHECK (fixed_diamonds IS NULL OR fixed_diamonds >= 0),
  frequency text NOT NULL DEFAULT 'first_qualifying_only' CHECK (
    frequency IN ('first_qualifying_only', 'milestone_once_per_applicant')
  ),
  qualifying_stage text NOT NULL DEFAULT 'first_paid_subscription',
  renewals_eligible boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, product_sku)
);

CREATE TABLE IF NOT EXISTS public.affiliate_campaign_budgets (
  campaign_id uuid PRIMARY KEY REFERENCES public.affiliate_campaigns(id) ON DELETE CASCADE,
  funding_source text NOT NULL CHECK (funding_source IN ('dot_credits', 'internal_treasury')),
  total_budget_credits numeric(14, 2) NOT NULL DEFAULT 0 CHECK (total_budget_credits >= 0),
  reserved_credits numeric(14, 2) NOT NULL DEFAULT 0 CHECK (reserved_credits >= 0),
  pending_liability_credits numeric(14, 2) NOT NULL DEFAULT 0 CHECK (pending_liability_credits >= 0),
  consumed_credits numeric(14, 2) NOT NULL DEFAULT 0 CHECK (consumed_credits >= 0),
  available_credits numeric(14, 2) NOT NULL DEFAULT 0 CHECK (available_credits >= 0),
  treasury_authorization_ref text,
  authorized_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (available_credits + pending_liability_credits + consumed_credits <= reserved_credits + 0.01)
);

-- ==============================================================================
-- 3. CAMPAIGN MEMBERSHIP, REFERRAL LINKS, CLICKS & ATTRIBUTIONS
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.affiliate_campaign_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.affiliate_campaigns(id) ON DELETE CASCADE,
  creator_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (
    status IN ('pending', 'active', 'suspended', 'removed')
  ),
  joined_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, creator_user_id)
);

CREATE INDEX IF NOT EXISTS affiliate_campaign_members_creator_idx
  ON public.affiliate_campaign_members (creator_user_id, status);

CREATE TABLE IF NOT EXISTS public.affiliate_referral_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.affiliate_campaigns(id) ON DELETE CASCADE,
  creator_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  creator_code text NOT NULL,
  campaign_code text NOT NULL,
  referral_code text NOT NULL UNIQUE CHECK (char_length(referral_code) BETWEEN 4 AND 64),
  destination_path text NOT NULL DEFAULT '/upgrades' CHECK (destination_path LIKE '/%'),
  is_active boolean NOT NULL DEFAULT true,
  click_count integer NOT NULL DEFAULT 0 CHECK (click_count >= 0),
  unique_click_count integer NOT NULL DEFAULT 0 CHECK (unique_click_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, creator_user_id)
);

CREATE TABLE IF NOT EXISTS public.affiliate_click_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_link_id uuid NOT NULL REFERENCES public.affiliate_referral_links(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.affiliate_campaigns(id) ON DELETE CASCADE,
  creator_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  visitor_fingerprint_hash text,
  is_unique_visitor boolean NOT NULL DEFAULT true,
  landing_path text NOT NULL DEFAULT '/',
  referrer_host text,
  country_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS affiliate_click_events_campaign_idx
  ON public.affiliate_click_events (campaign_id, creator_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.affiliate_attributions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referred_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.affiliate_campaigns(id) ON DELETE CASCADE,
  creator_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  referral_link_id uuid REFERENCES public.affiliate_referral_links(id) ON DELETE SET NULL,
  attribution_code text NOT NULL,
  attribution_status text NOT NULL DEFAULT 'locked' CHECK (
    attribution_status IN ('locked', 'expired', 'invalid_self_referral', 'disputed', 'converted')
  ),
  first_click_at timestamptz NOT NULL DEFAULT now(),
  last_click_at timestamptz NOT NULL DEFAULT now(),
  locked_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  account_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (referred_user_id, campaign_id),
  CHECK (referred_user_id <> creator_user_id)
);

CREATE INDEX IF NOT EXISTS affiliate_attributions_creator_idx
  ON public.affiliate_attributions (creator_user_id, campaign_id, created_at DESC);

-- ==============================================================================
-- 4. CONVERSIONS, LIABILITIES & APPEND-ONLY REWARD LEDGER
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.affiliate_conversions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_referral_ref text NOT NULL UNIQUE,
  campaign_id uuid NOT NULL REFERENCES public.affiliate_campaigns(id) ON DELETE RESTRICT,
  creator_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  referred_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  attribution_id uuid REFERENCES public.affiliate_attributions(id) ON DELETE SET NULL,
  product_sku text NOT NULL,
  conversion_stage text NOT NULL DEFAULT 'first_paid_subscription' CHECK (
    conversion_stage IN (
      'opportunity_viewed',
      'application_initiated',
      'valid_application_submitted',
      'application_reviewed',
      'applicant_approved',
      'admission_completed',
      'first_paid_subscription',
      'subscription_upgrade',
      'subscription_renewal'
    )
  ),
  is_first_purchase boolean NOT NULL DEFAULT true,
  is_renewal boolean NOT NULL DEFAULT false,
  is_upgrade boolean NOT NULL DEFAULT false,
  payment_provider text NOT NULL DEFAULT 'paystack',
  payment_reference text NOT NULL,
  payment_verified_at timestamptz,
  gross_amount_minor integer NOT NULL DEFAULT 0 CHECK (gross_amount_minor >= 0),
  tax_amount_minor integer NOT NULL DEFAULT 0 CHECK (tax_amount_minor >= 0),
  qualifying_amount_minor integer NOT NULL DEFAULT 0 CHECK (qualifying_amount_minor >= 0),
  currency text NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  commission_rate_bps integer NOT NULL DEFAULT 1000 CHECK (commission_rate_bps >= 0 AND commission_rate_bps <= 5000),
  calculated_diamonds numeric(14, 2) NOT NULL DEFAULT 0 CHECK (calculated_diamonds >= 0),
  conversion_status text NOT NULL DEFAULT 'pending_verification' CHECK (
    conversion_status IN (
      'pending_verification',
      'qualified',
      'disqualified_renewal',
      'disqualified_self_referral',
      'disqualified_fraud',
      'refunded',
      'chargeback'
    )
  ),
  reward_status text NOT NULL DEFAULT 'pending' CHECK (
    reward_status IN ('ineligible', 'pending', 'approved', 'settled', 'reversed')
  ),
  disqualification_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (payment_reference, campaign_id),
  CHECK (referred_user_id <> creator_user_id)
);

CREATE INDEX IF NOT EXISTS affiliate_conversions_creator_idx
  ON public.affiliate_conversions (creator_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS affiliate_conversions_campaign_idx
  ON public.affiliate_conversions (campaign_id, conversion_status, reward_status);

CREATE TABLE IF NOT EXISTS public.affiliate_reward_liabilities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversion_id uuid NOT NULL UNIQUE REFERENCES public.affiliate_conversions(id) ON DELETE RESTRICT,
  campaign_id uuid NOT NULL REFERENCES public.affiliate_campaigns(id) ON DELETE RESTRICT,
  creator_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  diamonds_amount numeric(14, 2) NOT NULL CHECK (diamonds_amount > 0),
  budget_credits_reserved numeric(14, 2) NOT NULL CHECK (budget_credits_reserved > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'approved', 'settled', 'cancelled', 'reversed')
  ),
  settled_at timestamptz,
  reversed_at timestamptz,
  reversal_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.affiliate_reward_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text NOT NULL UNIQUE,
  ledger_kind text NOT NULL CHECK (ledger_kind IN ('dot_credits_campaign', 'dot_diamonds_creator')),
  entry_type text NOT NULL CHECK (
    entry_type IN (
      'campaign_budget_funded',
      'campaign_treasury_allocated',
      'campaign_liability_reserved',
      'campaign_liability_released',
      'campaign_budget_consumed',
      'diamonds_settled',
      'diamonds_reversed',
      'diamonds_redeemed',
      'admin_adjustment'
    )
  ),
  campaign_id uuid REFERENCES public.affiliate_campaigns(id) ON DELETE RESTRICT,
  creator_user_id uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  conversion_id uuid REFERENCES public.affiliate_conversions(id) ON DELETE RESTRICT,
  liability_id uuid REFERENCES public.affiliate_reward_liabilities(id) ON DELETE RESTRICT,
  related_transaction_id uuid REFERENCES public.affiliate_reward_transactions(id) ON DELETE RESTRICT,
  amount numeric(14, 2) NOT NULL,
  reason text NOT NULL,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS affiliate_reward_tx_creator_idx
  ON public.affiliate_reward_transactions (creator_user_id, created_at DESC)
  WHERE creator_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS affiliate_reward_tx_campaign_idx
  ON public.affiliate_reward_transactions (campaign_id, created_at DESC)
  WHERE campaign_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.affiliate_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  diamonds_amount numeric(14, 2) NOT NULL CHECK (diamonds_amount > 0),
  redemption_method text NOT NULL CHECK (
    redemption_method IN ('bank_payout', 'mobile_money', 'platform_settlement')
  ),
  status text NOT NULL DEFAULT 'requested' CHECK (
    status IN ('requested', 'under_review', 'approved', 'paid', 'rejected')
  ),
  reference_code text NOT NULL UNIQUE,
  reviewer_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ==============================================================================
-- 5. CO-DESIGN FEEDBACK, PRODUCT TESTING ASSIGNMENTS & AUDIT LOGS
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.affiliate_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_number text NOT NULL UNIQUE,
  creator_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (
    category IN (
      'reward_programme',
      'commission_calculations',
      'dot_diamonds',
      'creator_analytics',
      'referral_tracking',
      'campaign_discovery',
      'campaign_joining',
      'mobile_usability',
      'payments_redemption',
      'fraud_abuse',
      'other_recommendations'
    )
  ),
  submission_type text NOT NULL CHECK (
    submission_type IN (
      'bug_report',
      'feature_request',
      'usability_observation',
      'commercial_recommendation',
      'complaint',
      'testing_commitment'
    )
  ),
  impact_level text NOT NULL DEFAULT 'medium' CHECK (
    impact_level IN ('low', 'medium', 'high', 'critical')
  ),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 4 AND 160),
  description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 10 AND 4000),
  status text NOT NULL DEFAULT 'submitted' CHECK (
    status IN (
      'submitted',
      'under_review',
      'accepted',
      'planned',
      'in_development',
      'released',
      'declined'
    )
  ),
  team_response text,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS affiliate_feedback_creator_idx
  ON public.affiliate_feedback (creator_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS affiliate_feedback_status_idx
  ON public.affiliate_feedback (status, category, impact_level);

CREATE TABLE IF NOT EXISTS public.affiliate_testing_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES public.affiliate_campaigns(id) ON DELETE SET NULL,
  contribution_area text NOT NULL CHECK (
    contribution_area IN (
      'reward_design',
      'creator_analytics',
      'attribution',
      'product_testing',
      'community_feedback'
    )
  ),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 4 AND 160),
  instructions text NOT NULL,
  status text NOT NULL DEFAULT 'assigned' CHECK (
    status IN ('assigned', 'in_progress', 'submitted', 'verified', 'skipped')
  ),
  submission_notes text,
  due_at timestamptz,
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.affiliate_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  reason text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS affiliate_audit_logs_created_idx
  ON public.affiliate_audit_logs (created_at DESC);

-- ==============================================================================
-- 6. APPEND-ONLY LEDGER PROTECTION TRIGGERS
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.prevent_affiliate_ledger_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'Affiliate accounting ledgers and audit logs are strictly append-only; record an explicit adjustment or reversal entry instead'
    USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_affiliate_reward_transactions_append_only ON public.affiliate_reward_transactions;
CREATE TRIGGER trg_affiliate_reward_transactions_append_only
  BEFORE UPDATE OR DELETE ON public.affiliate_reward_transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_affiliate_ledger_mutation();

DROP TRIGGER IF EXISTS trg_affiliate_audit_logs_append_only ON public.affiliate_audit_logs;
CREATE TRIGGER trg_affiliate_audit_logs_append_only
  BEFORE UPDATE OR DELETE ON public.affiliate_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_affiliate_ledger_mutation();

-- ==============================================================================
-- 7. ROW LEVEL SECURITY (ZERO USING(true) / TENANT & CREATOR ISOLATION)
-- ==============================================================================

ALTER TABLE public.affiliate_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_diamond_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_commission_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_campaign_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_campaign_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_referral_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_click_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_attributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_conversions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_reward_liabilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_reward_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_testing_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_audit_logs ENABLE ROW LEVEL SECURITY;

-- Explicit table privileges (RLS enforces row-level isolation; direct writes restricted to RPCs/service_role)
GRANT SELECT ON
  public.affiliate_campaigns,
  public.affiliate_commission_rules
TO anon;

GRANT SELECT ON
  public.affiliate_profiles,
  public.affiliate_diamond_wallets,
  public.affiliate_campaigns,
  public.affiliate_commission_rules,
  public.affiliate_campaign_budgets,
  public.affiliate_campaign_members,
  public.affiliate_referral_links,
  public.affiliate_click_events,
  public.affiliate_attributions,
  public.affiliate_conversions,
  public.affiliate_reward_liabilities,
  public.affiliate_reward_transactions,
  public.affiliate_redemptions,
  public.affiliate_feedback,
  public.affiliate_testing_assignments,
  public.affiliate_audit_logs
TO authenticated;

GRANT ALL ON
  public.affiliate_profiles,
  public.affiliate_diamond_wallets,
  public.affiliate_campaigns,
  public.affiliate_commission_rules,
  public.affiliate_campaign_budgets,
  public.affiliate_campaign_members,
  public.affiliate_referral_links,
  public.affiliate_click_events,
  public.affiliate_attributions,
  public.affiliate_conversions,
  public.affiliate_reward_liabilities,
  public.affiliate_reward_transactions,
  public.affiliate_redemptions,
  public.affiliate_feedback,
  public.affiliate_testing_assignments,
  public.affiliate_audit_logs
TO service_role;

-- Revoke direct write access to financial & attribution tables from browser roles
REVOKE INSERT, UPDATE, DELETE ON public.affiliate_diamond_wallets FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.affiliate_campaign_budgets FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.affiliate_click_events FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.affiliate_attributions FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.affiliate_conversions FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.affiliate_reward_liabilities FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.affiliate_reward_transactions FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.affiliate_audit_logs FROM PUBLIC, anon, authenticated;

-- affiliate_profiles: creator views own; admins view all; approved profiles visible to authenticated directory
DROP POLICY IF EXISTS "Creators view own affiliate profile" ON public.affiliate_profiles;
CREATE POLICY "Creators view own affiliate profile" ON public.affiliate_profiles
  FOR SELECT TO authenticated
  USING (
    user_id = (select auth.uid())
    OR public.is_ping_admin()
    OR eligibility_status = 'approved'
  );

-- affiliate_diamond_wallets: strictly creator-owned or admin
DROP POLICY IF EXISTS "Creators view own diamond wallet" ON public.affiliate_diamond_wallets;
CREATE POLICY "Creators view own diamond wallet" ON public.affiliate_diamond_wallets
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR public.is_ping_admin());

-- affiliate_campaigns: active campaigns discoverable; owners manage own; admins view all
DROP POLICY IF EXISTS "Campaign discovery and owner isolation" ON public.affiliate_campaigns;
CREATE POLICY "Campaign discovery and owner isolation" ON public.affiliate_campaigns
  FOR SELECT TO anon, authenticated
  USING (
    status = 'active'
    OR owner_user_id = (select auth.uid())
    OR public.is_ping_admin()
  );

-- affiliate_commission_rules: visible alongside readable campaigns
DROP POLICY IF EXISTS "Commission rules match campaign visibility" ON public.affiliate_commission_rules;
CREATE POLICY "Commission rules match campaign visibility" ON public.affiliate_commission_rules
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.affiliate_campaigns c
      WHERE c.id = affiliate_commission_rules.campaign_id
        AND (c.status = 'active' OR c.owner_user_id = (select auth.uid()) OR public.is_ping_admin())
    )
  );

-- affiliate_campaign_budgets: strictly campaign owner or admin (not public/other owners)
DROP POLICY IF EXISTS "Campaign owners and admins view campaign budgets" ON public.affiliate_campaign_budgets;
CREATE POLICY "Campaign owners and admins view campaign budgets" ON public.affiliate_campaign_budgets
  FOR SELECT TO authenticated
  USING (
    public.is_ping_admin()
    OR EXISTS (
      SELECT 1 FROM public.affiliate_campaigns c
      WHERE c.id = affiliate_campaign_budgets.campaign_id
        AND c.owner_user_id = (select auth.uid())
    )
  );

-- affiliate_campaign_members: creator sees own memberships; campaign owner sees their campaign's creators; admin sees all
DROP POLICY IF EXISTS "Scoped campaign membership reads" ON public.affiliate_campaign_members;
CREATE POLICY "Scoped campaign membership reads" ON public.affiliate_campaign_members
  FOR SELECT TO authenticated
  USING (
    creator_user_id = (select auth.uid())
    OR public.is_ping_admin()
    OR EXISTS (
      SELECT 1 FROM public.affiliate_campaigns c
      WHERE c.id = affiliate_campaign_members.campaign_id
        AND c.owner_user_id = (select auth.uid())
    )
  );

-- affiliate_referral_links: creator owns; campaign owner views campaign links; admin views all
DROP POLICY IF EXISTS "Scoped referral link reads" ON public.affiliate_referral_links;
CREATE POLICY "Scoped referral link reads" ON public.affiliate_referral_links
  FOR SELECT TO authenticated
  USING (
    creator_user_id = (select auth.uid())
    OR public.is_ping_admin()
    OR EXISTS (
      SELECT 1 FROM public.affiliate_campaigns c
      WHERE c.id = affiliate_referral_links.campaign_id
        AND c.owner_user_id = (select auth.uid())
    )
  );

-- affiliate_click_events: creator sees own clicks; campaign owner sees own campaign clicks; admin sees all
DROP POLICY IF EXISTS "Scoped click event reads" ON public.affiliate_click_events;
CREATE POLICY "Scoped click event reads" ON public.affiliate_click_events
  FOR SELECT TO authenticated
  USING (
    creator_user_id = (select auth.uid())
    OR public.is_ping_admin()
    OR EXISTS (
      SELECT 1 FROM public.affiliate_campaigns c
      WHERE c.id = affiliate_click_events.campaign_id
        AND c.owner_user_id = (select auth.uid())
    )
  );

-- affiliate_attributions: strictly creator, campaign owner, or admin (never other creators)
DROP POLICY IF EXISTS "Scoped attribution reads" ON public.affiliate_attributions;
CREATE POLICY "Scoped attribution reads" ON public.affiliate_attributions
  FOR SELECT TO authenticated
  USING (
    creator_user_id = (select auth.uid())
    OR public.is_ping_admin()
    OR EXISTS (
      SELECT 1 FROM public.affiliate_campaigns c
      WHERE c.id = affiliate_attributions.campaign_id
        AND c.owner_user_id = (select auth.uid())
    )
  );

-- affiliate_conversions: creator sees own conversions; campaign owner sees own campaign conversions; admin sees all
DROP POLICY IF EXISTS "Scoped conversion reads" ON public.affiliate_conversions;
CREATE POLICY "Scoped conversion reads" ON public.affiliate_conversions
  FOR SELECT TO authenticated
  USING (
    creator_user_id = (select auth.uid())
    OR public.is_ping_admin()
    OR EXISTS (
      SELECT 1 FROM public.affiliate_campaigns c
      WHERE c.id = affiliate_conversions.campaign_id
        AND c.owner_user_id = (select auth.uid())
    )
  );

-- affiliate_reward_liabilities: creator sees own; campaign owner sees own campaign; admin sees all
DROP POLICY IF EXISTS "Scoped liability reads" ON public.affiliate_reward_liabilities;
CREATE POLICY "Scoped liability reads" ON public.affiliate_reward_liabilities
  FOR SELECT TO authenticated
  USING (
    creator_user_id = (select auth.uid())
    OR public.is_ping_admin()
    OR EXISTS (
      SELECT 1 FROM public.affiliate_campaigns c
      WHERE c.id = affiliate_reward_liabilities.campaign_id
        AND c.owner_user_id = (select auth.uid())
    )
  );

-- affiliate_reward_transactions: creator sees own diamond entries; owner sees own campaign credit entries; admin sees all
DROP POLICY IF EXISTS "Scoped reward ledger reads" ON public.affiliate_reward_transactions;
CREATE POLICY "Scoped reward ledger reads" ON public.affiliate_reward_transactions
  FOR SELECT TO authenticated
  USING (
    (ledger_kind = 'dot_diamonds_creator' AND creator_user_id = (select auth.uid()))
    OR public.is_ping_admin()
    OR (
      ledger_kind = 'dot_credits_campaign'
      AND EXISTS (
        SELECT 1 FROM public.affiliate_campaigns c
        WHERE c.id = affiliate_reward_transactions.campaign_id
          AND c.owner_user_id = (select auth.uid())
      )
    )
  );

-- affiliate_redemptions: creator sees own; admin sees all
DROP POLICY IF EXISTS "Creators view own redemptions" ON public.affiliate_redemptions;
CREATE POLICY "Creators view own redemptions" ON public.affiliate_redemptions
  FOR SELECT TO authenticated
  USING (creator_user_id = (select auth.uid()) OR public.is_ping_admin());

-- affiliate_feedback: creator sees own submissions; admins see all
DROP POLICY IF EXISTS "Creators view own affiliate feedback" ON public.affiliate_feedback;
CREATE POLICY "Creators view own affiliate feedback" ON public.affiliate_feedback
  FOR SELECT TO authenticated
  USING (creator_user_id = (select auth.uid()) OR public.is_ping_admin());

-- affiliate_testing_assignments: creator sees own assignments; admins see all
DROP POLICY IF EXISTS "Creators view own testing assignments" ON public.affiliate_testing_assignments;
CREATE POLICY "Creators view own testing assignments" ON public.affiliate_testing_assignments
  FOR SELECT TO authenticated
  USING (creator_user_id = (select auth.uid()) OR public.is_ping_admin());

-- affiliate_audit_logs: strictly administrators
DROP POLICY IF EXISTS "Admins view affiliate audit logs" ON public.affiliate_audit_logs;
CREATE POLICY "Admins view affiliate audit logs" ON public.affiliate_audit_logs
  FOR SELECT TO authenticated
  USING (public.is_ping_admin());

-- ==============================================================================
-- 8. PRIVACY-PRESERVING CREATOR REFERRALS VIEW (NO CUSTOMER PII)
-- ==============================================================================

CREATE OR REPLACE VIEW public.affiliate_creator_referral_summary
WITH (security_invoker = true) AS
SELECT
  ac.id,
  ac.public_referral_ref AS referral_id,
  ac.created_at AS referral_date,
  ac.campaign_id,
  c.name AS campaign_name,
  c.campaign_code,
  ac.creator_user_id,
  ac.product_sku,
  ac.conversion_stage,
  ac.is_first_purchase,
  ac.is_upgrade,
  ac.is_renewal,
  coalesce(aa.attribution_status, 'locked') AS attribution_status,
  ac.conversion_status,
  ac.reward_status,
  ac.calculated_diamonds,
  ac.currency
FROM public.affiliate_conversions ac
JOIN public.affiliate_campaigns c ON c.id = ac.campaign_id
LEFT JOIN public.affiliate_attributions aa ON aa.id = ac.attribution_id;

GRANT SELECT ON public.affiliate_creator_referral_summary TO authenticated;

-- ==============================================================================
-- 9. CORE SERVER-ENFORCED RPCs (FUNDING, JOINING, TRACKING, ATOMIC SETTLEMENT)
-- ==============================================================================

-- 9A. Creator Affiliate Application / Founding Army Opt-in
CREATE OR REPLACE FUNCTION public.apply_for_affiliate_profile(
  p_affiliate_code text,
  p_display_name text,
  p_country text,
  p_preferred_languages text[],
  p_social_platforms text[],
  p_social_links jsonb,
  p_declared_audience_size integer,
  p_content_categories text[],
  p_contribution_areas text[] DEFAULT ARRAY[]::text[],
  p_apply_founding_army boolean DEFAULT false,
  p_voluntary_commitments text DEFAULT NULL,
  p_accept_terms boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text := lower(btrim(coalesce(p_affiliate_code, '')));
  v_row public.affiliate_profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF NOT coalesce(p_accept_terms, false) THEN
    RAISE EXCEPTION 'Affiliate programme terms must be accepted' USING ERRCODE = '22023';
  END IF;
  IF v_code !~ '^[a-z0-9][a-z0-9_-]{2,31}$' THEN
    RAISE EXCEPTION 'Affiliate code must be 3-32 lowercase alphanumeric characters, hyphens, or underscores'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.affiliate_profiles (
    user_id,
    affiliate_code,
    display_name,
    country,
    preferred_languages,
    social_platforms,
    social_links,
    declared_audience_size,
    content_categories,
    contribution_areas,
    cohort_status,
    voluntary_commitments,
    terms_accepted_at,
    eligibility_status
  )
  VALUES (
    v_uid,
    v_code,
    btrim(p_display_name),
    btrim(p_country),
    coalesce(p_preferred_languages, ARRAY['English']::text[]),
    coalesce(p_social_platforms, ARRAY[]::text[]),
    coalesce(p_social_links, '{}'::jsonb),
    greatest(0, coalesce(p_declared_audience_size, 0)),
    coalesce(p_content_categories, ARRAY[]::text[]),
    coalesce(p_contribution_areas, ARRAY[]::text[]),
    CASE WHEN coalesce(p_apply_founding_army, false) THEN 'applied' ELSE 'none' END,
    p_voluntary_commitments,
    now(),
    'pending_review'
  )
  ON CONFLICT (user_id) DO UPDATE
  SET display_name = EXCLUDED.display_name,
      country = EXCLUDED.country,
      preferred_languages = EXCLUDED.preferred_languages,
      social_platforms = EXCLUDED.social_platforms,
      social_links = EXCLUDED.social_links,
      declared_audience_size = EXCLUDED.declared_audience_size,
      content_categories = EXCLUDED.content_categories,
      contribution_areas = EXCLUDED.contribution_areas,
      voluntary_commitments = EXCLUDED.voluntary_commitments,
      cohort_status = CASE
        WHEN public.affiliate_profiles.cohort_status IN ('active', 'shortlisted')
          THEN public.affiliate_profiles.cohort_status
        WHEN coalesce(p_apply_founding_army, false) THEN 'applied'
        ELSE public.affiliate_profiles.cohort_status
      END,
      terms_accepted_at = coalesce(public.affiliate_profiles.terms_accepted_at, now()),
      updated_at = now()
  RETURNING * INTO v_row;

  INSERT INTO public.affiliate_diamond_wallets (user_id)
  VALUES (v_uid)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN to_jsonb(v_row);
END;
$$;

REVOKE ALL ON FUNCTION public.apply_for_affiliate_profile(text, text, text, text[], text[], jsonb, integer, text[], text[], boolean, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_for_affiliate_profile(text, text, text, text[], text[], jsonb, integer, text[], text[], boolean, text, boolean) TO authenticated;

-- 9B. Create & Fund Affiliate Campaign (Strict DOT Credits Reservation OR Audited Internal Treasury)
CREATE OR REPLACE FUNCTION public.create_and_fund_affiliate_campaign(
  p_campaign_code text,
  p_name text,
  p_owner_organization_name text,
  p_owner_type text,
  p_product_type text,
  p_product_name text,
  p_product_description text,
  p_objectives text,
  p_qualifying_conversion_event text,
  p_budget_credits numeric,
  p_funding_source text DEFAULT 'dot_credits',
  p_attribution_window_days integer DEFAULT 30,
  p_commission_rate_bps integer DEFAULT 1000,
  p_fixed_diamonds numeric DEFAULT NULL,
  p_eligible_countries text[] DEFAULT ARRAY['ALL_AFRICA']::text[],
  p_eligible_creator_categories text[] DEFAULT ARRAY['all']::text[],
  p_refund_rules text DEFAULT 'Refunds or chargebacks before settlement cancel the pending reward; post-settlement reversals follow recovery ledger policy.',
  p_terms text DEFAULT 'Standard Ping Affiliates commercial terms apply.',
  p_destination_path text DEFAULT '/upgrades',
  p_ends_at timestamptz DEFAULT NULL,
  p_treasury_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
  v_code text := lower(btrim(coalesce(p_campaign_code, '')));
  v_budget_int integer;
  v_wallet public.dot_wallets%ROWTYPE;
  v_campaign public.affiliate_campaigns%ROWTYPE;
  v_treasury_ref text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_budget_credits IS NULL OR p_budget_credits <= 0 THEN
    RAISE EXCEPTION 'Campaign budget must be greater than zero' USING ERRCODE = '22023';
  END IF;

  IF v_code !~ '^[a-z0-9][a-z0-9_-]{2,47}$' THEN
    RAISE EXCEPTION 'Invalid campaign code format' USING ERRCODE = '22023';
  END IF;

  IF p_destination_path IS NULL OR p_destination_path NOT LIKE '/%' OR p_destination_path LIKE '//%' THEN
    RAISE EXCEPTION 'Destination path must be a relative Ping path starting with /' USING ERRCODE = '22023';
  END IF;

  v_is_admin := public.is_ping_admin();

  -- Founder & authorized internal campaign treasury exemption (strictly admin-gated)
  IF p_funding_source = 'internal_treasury' THEN
    IF NOT v_is_admin THEN
      RAISE EXCEPTION 'Only Ping founder or authorized internal campaign administrators can use internal treasury funding'
        USING ERRCODE = '42501';
    END IF;
    IF p_treasury_reason IS NULL OR char_length(btrim(p_treasury_reason)) < 5 THEN
      RAISE EXCEPTION 'Internal treasury sponsorship requires an explicit audit reason' USING ERRCODE = '22023';
    END IF;
    v_treasury_ref := 'TREASURY-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  ELSIF p_funding_source = 'dot_credits' THEN
    -- Ordinary campaign owners MUST reserve purchased DOT Credits atomically
    v_budget_int := ceil(p_budget_credits)::integer;
    SELECT * INTO v_wallet
    FROM public.dot_wallets
    WHERE user_id = v_uid
    FOR UPDATE;

    IF NOT FOUND OR coalesce(v_wallet.purchased_balance, 0) < v_budget_int THEN
      RAISE EXCEPTION 'Insufficient purchased DOT Credits to reserve campaign budget (required: %, available purchased: %)',
        v_budget_int, coalesce(v_wallet.purchased_balance, 0)
        USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.dot_wallets
    SET purchased_balance = purchased_balance - v_budget_int,
        balance = (purchased_balance - v_budget_int) + earned_balance,
        lifetime_spent = lifetime_spent + v_budget_int,
        updated_at = now()
    WHERE user_id = v_uid;

    INSERT INTO public.dot_transactions (
      user_id, amount, tx_type, source, reference_id, description, credit_bucket
    )
    VALUES (
      v_uid,
      -v_budget_int,
      'spend',
      'affiliate_campaign_reserve',
      'aff_reserve:' || v_code,
      'Reserved ' || v_budget_int || ' DOT Credits for affiliate campaign ' || p_name,
      'purchased'
    );
  ELSE
    RAISE EXCEPTION 'Unsupported funding source: %', p_funding_source USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.affiliate_campaigns (
    campaign_code,
    name,
    owner_user_id,
    owner_organization_name,
    owner_type,
    product_type,
    product_name,
    product_description,
    objectives,
    ends_at,
    eligible_countries,
    eligible_creator_categories,
    qualifying_conversion_event,
    attribution_window_days,
    refund_cancellation_rules,
    terms_and_conditions,
    destination_path,
    funding_source,
    status,
    approved_by,
    approved_at
  )
  VALUES (
    v_code,
    btrim(p_name),
    v_uid,
    btrim(p_owner_organization_name),
    p_owner_type,
    p_product_type,
    btrim(p_product_name),
    p_product_description,
    p_objectives,
    p_ends_at,
    coalesce(p_eligible_countries, ARRAY['ALL_AFRICA']::text[]),
    coalesce(p_eligible_creator_categories, ARRAY['all']::text[]),
    p_qualifying_conversion_event,
    coalesce(p_attribution_window_days, 30),
    p_refund_rules,
    p_terms,
    p_destination_path,
    p_funding_source,
    CASE WHEN v_is_admin THEN 'active' ELSE 'pending_approval' END,
    CASE WHEN v_is_admin THEN v_uid ELSE NULL END,
    CASE WHEN v_is_admin THEN now() ELSE NULL END
  )
  RETURNING * INTO v_campaign;

  INSERT INTO public.affiliate_campaign_budgets (
    campaign_id,
    funding_source,
    total_budget_credits,
    reserved_credits,
    pending_liability_credits,
    consumed_credits,
    available_credits,
    treasury_authorization_ref,
    authorized_by
  )
  VALUES (
    v_campaign.id,
    p_funding_source,
    p_budget_credits,
    p_budget_credits,
    0,
    0,
    p_budget_credits,
    v_treasury_ref,
    v_uid
  );

  INSERT INTO public.affiliate_commission_rules (
    campaign_id,
    product_sku,
    product_label,
    reward_type,
    commission_rate_bps,
    fixed_diamonds,
    frequency,
    qualifying_stage,
    renewals_eligible
  )
  VALUES (
    v_campaign.id,
    CASE WHEN p_product_type = 'dot_build_v1' THEN 'dot_build_v1' ELSE 'default_offer' END,
    btrim(p_product_name),
    CASE WHEN p_fixed_diamonds IS NOT NULL AND p_fixed_diamonds > 0 THEN 'fixed_diamonds' ELSE 'percentage' END,
    CASE WHEN p_fixed_diamonds IS NOT NULL AND p_fixed_diamonds > 0 THEN NULL ELSE coalesce(p_commission_rate_bps, 1000) END,
    p_fixed_diamonds,
    CASE WHEN p_product_type = 'dot_build_v1' THEN 'milestone_once_per_applicant' ELSE 'first_qualifying_only' END,
    p_qualifying_conversion_event,
    false
  );

  INSERT INTO public.affiliate_reward_transactions (
    idempotency_key,
    ledger_kind,
    entry_type,
    campaign_id,
    amount,
    reason,
    actor_user_id,
    metadata
  )
  VALUES (
    'campaign_fund:' || v_campaign.id::text,
    'dot_credits_campaign',
    CASE WHEN p_funding_source = 'internal_treasury' THEN 'campaign_treasury_allocated' ELSE 'campaign_budget_funded' END,
    v_campaign.id,
    p_budget_credits,
    coalesce(p_treasury_reason, 'Reserved DOT Credits campaign budget before activation'),
    v_uid,
    jsonb_build_object(
      'funding_source', p_funding_source,
      'treasury_ref', v_treasury_ref
    )
  );

  IF p_funding_source = 'internal_treasury' THEN
    INSERT INTO public.affiliate_audit_logs (
      actor_user_id, action, target_type, target_id, reason, details
    )
    VALUES (
      v_uid,
      'internal_treasury_campaign_funded',
      'affiliate_campaign',
      v_campaign.id::text,
      btrim(p_treasury_reason),
      jsonb_build_object(
        'campaign_code', v_campaign.campaign_code,
        'budget_credits', p_budget_credits,
        'treasury_ref', v_treasury_ref
      )
    );
  END IF;

  RETURN to_jsonb(v_campaign);
END;
$$;

REVOKE ALL ON FUNCTION public.create_and_fund_affiliate_campaign(text, text, text, text, text, text, text, text, text, numeric, text, integer, integer, numeric, text[], text[], text, text, text, timestamptz, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_and_fund_affiliate_campaign(text, text, text, text, text, text, text, text, text, numeric, text, integer, integer, numeric, text[], text[], text, text, text, timestamptz, text) TO authenticated;

-- 9C. Creator Joins Eligible Campaign & Receives Unique Referral Link
CREATE OR REPLACE FUNCTION public.join_affiliate_campaign(p_campaign_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_profile public.affiliate_profiles%ROWTYPE;
  v_campaign public.affiliate_campaigns%ROWTYPE;
  v_budget public.affiliate_campaign_budgets%ROWTYPE;
  v_link public.affiliate_referral_links%ROWTYPE;
  v_ref_code text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_profile
  FROM public.affiliate_profiles
  WHERE user_id = v_uid;

  IF NOT FOUND OR v_profile.eligibility_status <> 'approved' THEN
    RAISE EXCEPTION 'Approved affiliate profile required before joining campaigns' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_campaign
  FROM public.affiliate_campaigns
  WHERE id = p_campaign_id;

  IF NOT FOUND OR v_campaign.status <> 'active' THEN
    RAISE EXCEPTION 'Campaign is not currently active' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_budget
  FROM public.affiliate_campaign_budgets
  WHERE campaign_id = p_campaign_id;

  IF NOT FOUND OR v_budget.available_credits <= 0 THEN
    RAISE EXCEPTION 'Campaign has no available reserved reward allocation' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.affiliate_campaign_members (campaign_id, creator_user_id, status)
  VALUES (p_campaign_id, v_uid, 'active')
  ON CONFLICT (campaign_id, creator_user_id) DO UPDATE
  SET status = 'active', updated_at = now();

  v_ref_code := v_profile.affiliate_code || '-' || left(replace(p_campaign_id::text, '-', ''), 6);

  INSERT INTO public.affiliate_referral_links (
    campaign_id,
    creator_user_id,
    creator_code,
    campaign_code,
    referral_code,
    destination_path
  )
  VALUES (
    p_campaign_id,
    v_uid,
    v_profile.affiliate_code,
    v_campaign.campaign_code,
    v_ref_code,
    v_campaign.destination_path
  )
  ON CONFLICT (campaign_id, creator_user_id) DO UPDATE
  SET is_active = true
  RETURNING * INTO v_link;

  INSERT INTO public.notifications (user_id, actor_id, kind, title, body, href)
  VALUES (
    v_uid,
    v_campaign.owner_user_id,
    'system',
    'Referral link ready: ' || v_campaign.name,
    'You joined ' || v_campaign.name || '. Your unique link /r/' || v_link.creator_code || '/' || v_link.campaign_code || ' is active.',
    '/affiliates'
  );

  RETURN jsonb_build_object(
    'member_status', 'active',
    'referral_link', to_jsonb(v_link),
    'share_path', '/r/' || v_link.creator_code || '/' || v_link.campaign_code
  );
END;
$$;

REVOKE ALL ON FUNCTION public.join_affiliate_campaign(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_affiliate_campaign(uuid) TO authenticated;

-- 9D. Record Referral Link Click (Public / Anon Safe)
CREATE OR REPLACE FUNCTION public.record_affiliate_click(
  p_creator_code text,
  p_campaign_code text,
  p_visitor_hash text DEFAULT NULL,
  p_referrer_host text DEFAULT NULL,
  p_country_code text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_link public.affiliate_referral_links%ROWTYPE;
  v_campaign public.affiliate_campaigns%ROWTYPE;
  v_is_unique boolean := true;
BEGIN
  SELECT * INTO v_link
  FROM public.affiliate_referral_links
  WHERE creator_code = lower(btrim(coalesce(p_creator_code, '')))
    AND campaign_code = lower(btrim(coalesce(p_campaign_code, '')))
    AND is_active = true;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  SELECT * INTO v_campaign
  FROM public.affiliate_campaigns
  WHERE id = v_link.campaign_id;

  IF NOT FOUND OR v_campaign.status <> 'active' THEN
    RETURN jsonb_build_object('found', false, 'reason', 'campaign_inactive');
  END IF;

  IF p_visitor_hash IS NOT NULL AND btrim(p_visitor_hash) <> '' THEN
    SELECT NOT EXISTS (
      SELECT 1 FROM public.affiliate_click_events
      WHERE referral_link_id = v_link.id
        AND visitor_fingerprint_hash = p_visitor_hash
        AND created_at >= now() - interval '24 hours'
    ) INTO v_is_unique;
  END IF;

  INSERT INTO public.affiliate_click_events (
    referral_link_id,
    campaign_id,
    creator_user_id,
    visitor_fingerprint_hash,
    is_unique_visitor,
    landing_path,
    referrer_host,
    country_code
  )
  VALUES (
    v_link.id,
    v_link.campaign_id,
    v_link.creator_user_id,
    p_visitor_hash,
    v_is_unique,
    v_link.destination_path,
    left(coalesce(p_referrer_host, ''), 120),
    left(coalesce(p_country_code, ''), 8)
  );

  UPDATE public.affiliate_referral_links
  SET click_count = click_count + 1,
      unique_click_count = unique_click_count + CASE WHEN v_is_unique THEN 1 ELSE 0 END
  WHERE id = v_link.id;

  RETURN jsonb_build_object(
    'found', true,
    'campaign_id', v_campaign.id,
    'campaign_name', v_campaign.name,
    'creator_code', v_link.creator_code,
    'campaign_code', v_link.campaign_code,
    'destination_path', v_link.destination_path,
    'attribution_window_days', v_campaign.attribution_window_days
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_affiliate_click(text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_affiliate_click(text, text, text, text, text) TO anon, authenticated, service_role;

-- 9E. Claim Account-Level Attribution on Registration / Login (Blocks Self-Referrals)
CREATE OR REPLACE FUNCTION public.claim_affiliate_attribution(
  p_creator_code text,
  p_campaign_code text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_link public.affiliate_referral_links%ROWTYPE;
  v_campaign public.affiliate_campaigns%ROWTYPE;
  v_existing public.affiliate_attributions%ROWTYPE;
  v_row public.affiliate_attributions%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_link
  FROM public.affiliate_referral_links
  WHERE creator_code = lower(btrim(coalesce(p_creator_code, '')))
    AND campaign_code = lower(btrim(coalesce(p_campaign_code, '')))
    AND is_active = true;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('attributed', false, 'reason', 'link_not_found');
  END IF;

  IF v_link.creator_user_id = v_uid THEN
    RETURN jsonb_build_object('attributed', false, 'reason', 'self_referral_blocked');
  END IF;

  SELECT * INTO v_campaign
  FROM public.affiliate_campaigns
  WHERE id = v_link.campaign_id AND status = 'active';

  IF NOT FOUND THEN
    RETURN jsonb_build_object('attributed', false, 'reason', 'campaign_inactive');
  END IF;

  SELECT * INTO v_existing
  FROM public.affiliate_attributions
  WHERE referred_user_id = v_uid
    AND campaign_id = v_campaign.id;

  IF FOUND AND v_existing.attribution_status = 'converted' THEN
    RETURN jsonb_build_object('attributed', true, 'locked_conversion', true, 'attribution_id', v_existing.id);
  END IF;

  -- Last eligible creator referral within configurable attribution window
  INSERT INTO public.affiliate_attributions (
    referred_user_id,
    campaign_id,
    creator_user_id,
    referral_link_id,
    attribution_code,
    attribution_status,
    last_click_at,
    locked_at,
    expires_at
  )
  VALUES (
    v_uid,
    v_campaign.id,
    v_link.creator_user_id,
    v_link.id,
    v_link.referral_code,
    'locked',
    now(),
    now(),
    now() + make_interval(days => v_campaign.attribution_window_days)
  )
  ON CONFLICT (referred_user_id, campaign_id) DO UPDATE
  SET creator_user_id = CASE
        WHEN public.affiliate_attributions.attribution_status = 'converted'
          THEN public.affiliate_attributions.creator_user_id
        WHEN v_campaign.attribution_model = 'last_eligible_click_locked'
          THEN EXCLUDED.creator_user_id
        ELSE public.affiliate_attributions.creator_user_id
      END,
      referral_link_id = CASE
        WHEN public.affiliate_attributions.attribution_status = 'converted'
          THEN public.affiliate_attributions.referral_link_id
        WHEN v_campaign.attribution_model = 'last_eligible_click_locked'
          THEN EXCLUDED.referral_link_id
        ELSE public.affiliate_attributions.referral_link_id
      END,
      last_click_at = now(),
      expires_at = greatest(public.affiliate_attributions.expires_at, EXCLUDED.expires_at)
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'attributed', true,
    'attribution_id', v_row.id,
    'expires_at', v_row.expires_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.claim_affiliate_attribution(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_affiliate_attribution(text, text) TO authenticated;

-- 9F. Server-Only Conversion Processing & Liability Reservation (Idempotent, Blocks Renewals)
CREATE OR REPLACE FUNCTION public.process_affiliate_conversion(
  p_referred_user_id uuid,
  p_campaign_id uuid,
  p_product_sku text,
  p_payment_reference text,
  p_gross_amount_minor integer,
  p_tax_amount_minor integer DEFAULT 0,
  p_currency text DEFAULT 'USD',
  p_conversion_stage text DEFAULT 'first_paid_subscription',
  p_is_renewal boolean DEFAULT false,
  p_is_upgrade boolean DEFAULT false,
  p_previous_amount_minor integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.affiliate_conversions%ROWTYPE;
  v_attr public.affiliate_attributions%ROWTYPE;
  v_campaign public.affiliate_campaigns%ROWTYPE;
  v_rule public.affiliate_commission_rules%ROWTYPE;
  v_budget public.affiliate_campaign_budgets%ROWTYPE;
  v_qualifying_minor integer;
  v_diamonds numeric(14, 2);
  v_ref text;
  v_conv public.affiliate_conversions%ROWTYPE;
  v_liab public.affiliate_reward_liabilities%ROWTYPE;
  v_prior_paid_count integer;
BEGIN
  -- Idempotency: one payment reference never produces duplicate commissions
  SELECT * INTO v_existing
  FROM public.affiliate_conversions
  WHERE payment_reference = p_payment_reference
    AND campaign_id = p_campaign_id;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'status', 'already_processed',
      'conversion_id', v_existing.id,
      'reward_status', v_existing.reward_status,
      'calculated_diamonds', v_existing.calculated_diamonds
    );
  END IF;

  SELECT * INTO v_campaign
  FROM public.affiliate_campaigns
  WHERE id = p_campaign_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Affiliate campaign not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_attr
  FROM public.affiliate_attributions
  WHERE referred_user_id = p_referred_user_id
    AND campaign_id = p_campaign_id
    AND attribution_status IN ('locked', 'converted')
    AND expires_at >= now()
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'no_active_attribution');
  END IF;

  IF v_attr.creator_user_id = p_referred_user_id THEN
    RAISE EXCEPTION 'Self-referral conversions are strictly prohibited' USING ERRCODE = '42501';
  END IF;

  -- Check membership active
  IF NOT EXISTS (
    SELECT 1 FROM public.affiliate_campaign_members
    WHERE campaign_id = p_campaign_id
      AND creator_user_id = v_attr.creator_user_id
      AND status = 'active'
  ) THEN
    RETURN jsonb_build_object('status', 'creator_not_active_member');
  END IF;

  SELECT * INTO v_rule
  FROM public.affiliate_commission_rules
  WHERE campaign_id = p_campaign_id
    AND (product_sku = p_product_sku OR product_sku = 'default_offer')
    AND is_active = true
  ORDER BY CASE WHEN product_sku = p_product_sku THEN 0 ELSE 1 END
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active commission rule for product SKU %', p_product_sku USING ERRCODE = 'P0002';
  END IF;

  v_ref := 'REF-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  -- Renewal check: renewals NEVER earn commission under initial subscription campaign
  IF coalesce(p_is_renewal, false) AND NOT coalesce(v_rule.renewals_eligible, false) THEN
    INSERT INTO public.affiliate_conversions (
      public_referral_ref, campaign_id, creator_user_id, referred_user_id, attribution_id,
      product_sku, conversion_stage, is_first_purchase, is_renewal, is_upgrade,
      payment_reference, payment_verified_at, gross_amount_minor, tax_amount_minor,
      qualifying_amount_minor, currency, commission_rate_bps, calculated_diamonds,
      conversion_status, reward_status, disqualification_reason
    )
    VALUES (
      v_ref, p_campaign_id, v_attr.creator_user_id, p_referred_user_id, v_attr.id,
      p_product_sku, 'subscription_renewal', false, true, false,
      p_payment_reference, now(), greatest(0, p_gross_amount_minor), greatest(0, p_tax_amount_minor),
      0, upper(p_currency), coalesce(v_rule.commission_rate_bps, 0), 0,
      'disqualified_renewal', 'ineligible', 'Subscription renewals do not earn commission under initial campaign rules'
    )
    RETURNING * INTO v_conv;

    RETURN jsonb_build_object(
      'status', 'disqualified_renewal',
      'conversion_id', v_conv.id,
      'calculated_diamonds', 0
    );
  END IF;

  -- Check if user already had a first qualifying purchase for this campaign
  SELECT count(*) INTO v_prior_paid_count
  FROM public.affiliate_conversions
  WHERE referred_user_id = p_referred_user_id
    AND campaign_id = p_campaign_id
    AND conversion_status = 'qualified';

  IF v_prior_paid_count > 0 AND (NOT coalesce(p_is_upgrade, false) OR v_campaign.upgrade_attribution_rule <> 'upgrade_delta_only') THEN
    INSERT INTO public.affiliate_conversions (
      public_referral_ref, campaign_id, creator_user_id, referred_user_id, attribution_id,
      product_sku, conversion_stage, is_first_purchase, is_renewal, is_upgrade,
      payment_reference, payment_verified_at, gross_amount_minor, tax_amount_minor,
      qualifying_amount_minor, currency, commission_rate_bps, calculated_diamonds,
      conversion_status, reward_status, disqualification_reason
    )
    VALUES (
      v_ref, p_campaign_id, v_attr.creator_user_id, p_referred_user_id, v_attr.id,
      p_product_sku, p_conversion_stage, false, false, coalesce(p_is_upgrade, false),
      p_payment_reference, now(), greatest(0, p_gross_amount_minor), greatest(0, p_tax_amount_minor),
      0, upper(p_currency), coalesce(v_rule.commission_rate_bps, 0), 0,
      'disqualified_renewal', 'ineligible', 'First qualifying purchase already rewarded for this referred account'
    )
    RETURNING * INTO v_conv;

    RETURN jsonb_build_object(
      'status', 'first_purchase_already_rewarded',
      'conversion_id', v_conv.id,
      'calculated_diamonds', 0
    );
  END IF;

  -- Deterministic net qualifying base (excluding separately charged taxes; upgrade delta when upgrading)
  v_qualifying_minor := greatest(0, coalesce(p_gross_amount_minor, 0) - coalesce(p_tax_amount_minor, 0));
  IF coalesce(p_is_upgrade, false) AND v_prior_paid_count > 0 AND v_campaign.upgrade_attribution_rule = 'upgrade_delta_only' THEN
    v_qualifying_minor := greatest(0, v_qualifying_minor - coalesce(p_previous_amount_minor, 0));
  END IF;

  IF v_rule.reward_type = 'fixed_diamonds' THEN
    v_diamonds := coalesce(v_rule.fixed_diamonds, 0);
  ELSE
    -- Convert qualifying minor units (100 minor = 1 major unit) * rate_bps / 10000 rounded deterministically to 2 decimals
    v_diamonds := round((v_qualifying_minor::numeric / 100.0) * (coalesce(v_rule.commission_rate_bps, 1000)::numeric / 10000.0), 2);
  END IF;

  IF v_diamonds <= 0 THEN
    RETURN jsonb_build_object('status', 'zero_reward_calculated');
  END IF;

  -- Lock campaign budget & reserve liability (budget can NEVER go negative)
  SELECT * INTO v_budget
  FROM public.affiliate_campaign_budgets
  WHERE campaign_id = p_campaign_id
  FOR UPDATE;

  IF NOT FOUND OR v_budget.available_credits < v_diamonds THEN
    RAISE EXCEPTION 'Insufficient available campaign reward allocation (required: %, available: %)',
      v_diamonds, coalesce(v_budget.available_credits, 0)
      USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.affiliate_conversions (
    public_referral_ref, campaign_id, creator_user_id, referred_user_id, attribution_id,
    product_sku, conversion_stage, is_first_purchase, is_renewal, is_upgrade,
    payment_reference, payment_verified_at, gross_amount_minor, tax_amount_minor,
    qualifying_amount_minor, currency, commission_rate_bps, calculated_diamonds,
    conversion_status, reward_status
  )
  VALUES (
    v_ref, p_campaign_id, v_attr.creator_user_id, p_referred_user_id, v_attr.id,
    p_product_sku, p_conversion_stage, (v_prior_paid_count = 0), false, coalesce(p_is_upgrade, false),
    p_payment_reference, now(), greatest(0, p_gross_amount_minor), greatest(0, p_tax_amount_minor),
    v_qualifying_minor, upper(p_currency), coalesce(v_rule.commission_rate_bps, 0), v_diamonds,
    'qualified', 'pending'
  )
  RETURNING * INTO v_conv;

  INSERT INTO public.affiliate_reward_liabilities (
    conversion_id, campaign_id, creator_user_id, diamonds_amount, budget_credits_reserved, status
  )
  VALUES (
    v_conv.id, p_campaign_id, v_attr.creator_user_id, v_diamonds, v_diamonds, 'pending'
  )
  RETURNING * INTO v_liab;

  UPDATE public.affiliate_campaign_budgets
  SET available_credits = available_credits - v_diamonds,
      pending_liability_credits = pending_liability_credits + v_diamonds,
      updated_at = now()
  WHERE campaign_id = p_campaign_id;

  INSERT INTO public.affiliate_diamond_wallets (user_id, pending_diamonds)
  VALUES (v_attr.creator_user_id, v_diamonds)
  ON CONFLICT (user_id) DO UPDATE
  SET pending_diamonds = public.affiliate_diamond_wallets.pending_diamonds + v_diamonds,
      updated_at = now();

  INSERT INTO public.affiliate_reward_transactions (
    idempotency_key, ledger_kind, entry_type, campaign_id, creator_user_id,
    conversion_id, liability_id, amount, reason
  )
  VALUES (
    'liab_reserve:' || v_liab.id::text,
    'dot_credits_campaign',
    'campaign_liability_reserved',
    p_campaign_id,
    v_attr.creator_user_id,
    v_conv.id,
    v_liab.id,
    -v_diamonds,
    'Reserved campaign allocation for verified conversion ' || v_conv.public_referral_ref
  );

  UPDATE public.affiliate_attributions
  SET attribution_status = 'converted'
  WHERE id = v_attr.id;

  INSERT INTO public.notifications (user_id, actor_id, kind, title, body, href)
  VALUES (
    v_attr.creator_user_id,
    v_campaign.owner_user_id,
    'system',
    'Conversion pending verification (' || v_conv.public_referral_ref || ')',
    v_diamonds || ' DOT Diamonds pending settlement from ' || v_campaign.name || '.',
    '/affiliates'
  );

  RETURN jsonb_build_object(
    'status', 'liability_created',
    'conversion_id', v_conv.id,
    'liability_id', v_liab.id,
    'public_referral_ref', v_conv.public_referral_ref,
    'calculated_diamonds', v_diamonds
  );
END;
$$;

REVOKE ALL ON FUNCTION public.process_affiliate_conversion(uuid, uuid, text, text, integer, integer, text, text, boolean, boolean, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_affiliate_conversion(uuid, uuid, text, text, integer, integer, text, text, boolean, boolean, integer) TO service_role;

-- 9G. Atomic Settlement (Debits Campaign Liability & Credits Creator DOT Diamonds in One Transaction)
CREATE OR REPLACE FUNCTION public.settle_affiliate_reward(
  p_liability_id uuid,
  p_actor_user_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_liab public.affiliate_reward_liabilities%ROWTYPE;
  v_budget public.affiliate_campaign_budgets%ROWTYPE;
  v_conv public.affiliate_conversions%ROWTYPE;
  v_campaign public.affiliate_campaigns%ROWTYPE;
  v_tx_debit_id uuid;
  v_tx_credit_id uuid;
BEGIN
  SELECT * INTO v_liab
  FROM public.affiliate_reward_liabilities
  WHERE id = p_liability_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reward liability not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_liab.status = 'settled' THEN
    RETURN jsonb_build_object('status', 'already_settled', 'liability_id', v_liab.id);
  END IF;

  IF v_liab.status NOT IN ('pending', 'approved') THEN
    RAISE EXCEPTION 'Liability % cannot be settled from status %', v_liab.id, v_liab.status USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_budget
  FROM public.affiliate_campaign_budgets
  WHERE campaign_id = v_liab.campaign_id
  FOR UPDATE;

  IF NOT FOUND OR v_budget.pending_liability_credits < v_liab.budget_credits_reserved THEN
    RAISE EXCEPTION 'Campaign budget pending liability mismatch; settlement aborted' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_conv FROM public.affiliate_conversions WHERE id = v_liab.conversion_id FOR UPDATE;
  SELECT * INTO v_campaign FROM public.affiliate_campaigns WHERE id = v_liab.campaign_id;

  -- 1. Consume reserved campaign budget liability
  UPDATE public.affiliate_campaign_budgets
  SET pending_liability_credits = pending_liability_credits - v_liab.budget_credits_reserved,
      consumed_credits = consumed_credits + v_liab.budget_credits_reserved,
      updated_at = now()
  WHERE campaign_id = v_liab.campaign_id;

  -- 2. Credit creator DOT Diamonds wallet (strictly separate from DOT Credits)
  INSERT INTO public.affiliate_diamond_wallets (
    user_id, available_diamonds, pending_diamonds, lifetime_settled_diamonds
  )
  VALUES (
    v_liab.creator_user_id, v_liab.diamonds_amount, 0, v_liab.diamonds_amount
  )
  ON CONFLICT (user_id) DO UPDATE
  SET pending_diamonds = greatest(0, public.affiliate_diamond_wallets.pending_diamonds - v_liab.diamonds_amount),
      available_diamonds = public.affiliate_diamond_wallets.available_diamonds + v_liab.diamonds_amount,
      lifetime_settled_diamonds = public.affiliate_diamond_wallets.lifetime_settled_diamonds + v_liab.diamonds_amount,
      updated_at = now();

  -- 3. Append-only double ledger entries (campaign debit + creator DOT Diamond credit)
  INSERT INTO public.affiliate_reward_transactions (
    idempotency_key, ledger_kind, entry_type, campaign_id, creator_user_id,
    conversion_id, liability_id, amount, reason, actor_user_id
  )
  VALUES (
    'settle_campaign:' || v_liab.id::text,
    'dot_credits_campaign',
    'campaign_budget_consumed',
    v_liab.campaign_id,
    v_liab.creator_user_id,
    v_liab.conversion_id,
    v_liab.id,
    -v_liab.budget_credits_reserved,
    'Settled campaign reward liability for ' || v_conv.public_referral_ref,
    p_actor_user_id
  )
  RETURNING id INTO v_tx_debit_id;

  INSERT INTO public.affiliate_reward_transactions (
    idempotency_key, ledger_kind, entry_type, campaign_id, creator_user_id,
    conversion_id, liability_id, related_transaction_id, amount, reason, actor_user_id
  )
  VALUES (
    'settle_diamonds:' || v_liab.id::text,
    'dot_diamonds_creator',
    'diamonds_settled',
    v_liab.campaign_id,
    v_liab.creator_user_id,
    v_liab.conversion_id,
    v_liab.id,
    v_tx_debit_id,
    v_liab.diamonds_amount,
    'DOT Diamonds settled for verified referral ' || v_conv.public_referral_ref,
    p_actor_user_id
  )
  RETURNING id INTO v_tx_credit_id;

  UPDATE public.affiliate_reward_liabilities
  SET status = 'settled', settled_at = now(), updated_at = now()
  WHERE id = v_liab.id;

  UPDATE public.affiliate_conversions
  SET reward_status = 'settled', updated_at = now()
  WHERE id = v_liab.conversion_id;

  INSERT INTO public.notifications (user_id, actor_id, kind, title, body, href)
  VALUES (
    v_liab.creator_user_id,
    v_campaign.owner_user_id,
    'system',
    'DOT Diamonds credited: +' || v_liab.diamonds_amount,
    'Your reward for ' || v_conv.public_referral_ref || ' (' || v_campaign.name || ') has been settled.',
    '/affiliates'
  );

  RETURN jsonb_build_object(
    'status', 'settled',
    'liability_id', v_liab.id,
    'diamonds_settled', v_liab.diamonds_amount,
    'campaign_tx_id', v_tx_debit_id,
    'creator_tx_id', v_tx_credit_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.settle_affiliate_reward(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_affiliate_reward(uuid, uuid) TO service_role;

-- 9H. Refund / Chargeback Reversal (Pre-Settlement Cancellation OR Post-Settlement Traceable Recovery)
CREATE OR REPLACE FUNCTION public.reverse_affiliate_conversion(
  p_payment_reference text,
  p_reason text DEFAULT 'refund_or_chargeback',
  p_is_chargeback boolean DEFAULT false,
  p_actor_user_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_conv public.affiliate_conversions%ROWTYPE;
  v_liab public.affiliate_reward_liabilities%ROWTYPE;
  v_wallet public.affiliate_diamond_wallets%ROWTYPE;
  v_deduct_available numeric(14, 2) := 0;
  v_recovery_shortfall numeric(14, 2) := 0;
BEGIN
  SELECT * INTO v_conv
  FROM public.affiliate_conversions
  WHERE payment_reference = p_payment_reference
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'conversion_not_found');
  END IF;

  IF v_conv.reward_status = 'reversed' THEN
    RETURN jsonb_build_object('status', 'already_reversed', 'conversion_id', v_conv.id);
  END IF;

  SELECT * INTO v_liab
  FROM public.affiliate_reward_liabilities
  WHERE conversion_id = v_conv.id
  FOR UPDATE;

  IF NOT FOUND THEN
    UPDATE public.affiliate_conversions
    SET conversion_status = CASE WHEN p_is_chargeback THEN 'chargeback' ELSE 'refunded' END,
        reward_status = 'ineligible',
        disqualification_reason = left(coalesce(p_reason, 'refund_or_chargeback'), 240),
        updated_at = now()
    WHERE id = v_conv.id;
    RETURN jsonb_build_object('status', 'marked_refunded_no_liability', 'conversion_id', v_conv.id);
  END IF;

  IF v_liab.status IN ('pending', 'approved') THEN
    -- Pre-settlement refund: cancel liability & restore available campaign budget
    UPDATE public.affiliate_campaign_budgets
    SET pending_liability_credits = greatest(0, pending_liability_credits - v_liab.budget_credits_reserved),
        available_credits = available_credits + v_liab.budget_credits_reserved,
        updated_at = now()
    WHERE campaign_id = v_liab.campaign_id;

    UPDATE public.affiliate_diamond_wallets
    SET pending_diamonds = greatest(0, pending_diamonds - v_liab.diamonds_amount),
        lifetime_reversed_diamonds = lifetime_reversed_diamonds + v_liab.diamonds_amount,
        updated_at = now()
    WHERE user_id = v_liab.creator_user_id;

    INSERT INTO public.affiliate_reward_transactions (
      idempotency_key, ledger_kind, entry_type, campaign_id, creator_user_id,
      conversion_id, liability_id, amount, reason, actor_user_id
    )
    VALUES (
      'release_liab:' || v_liab.id::text,
      'dot_credits_campaign',
      'campaign_liability_released',
      v_liab.campaign_id,
      v_liab.creator_user_id,
      v_conv.id,
      v_liab.id,
      v_liab.budget_credits_reserved,
      'Released pending liability due to ' || coalesce(p_reason, 'refund'),
      p_actor_user_id
    );

    UPDATE public.affiliate_reward_liabilities
    SET status = 'cancelled', reversed_at = now(), reversal_reason = left(coalesce(p_reason, 'refund'), 240), updated_at = now()
    WHERE id = v_liab.id;
  ELSIF v_liab.status = 'settled' THEN
    -- Post-settlement refund/chargeback: append-only reversal & recovery balance if already redeemed
    SELECT * INTO v_wallet
    FROM public.affiliate_diamond_wallets
    WHERE user_id = v_liab.creator_user_id
    FOR UPDATE;

    v_deduct_available := least(coalesce(v_wallet.available_diamonds, 0), v_liab.diamonds_amount);
    v_recovery_shortfall := greatest(0, v_liab.diamonds_amount - v_deduct_available);

    UPDATE public.affiliate_diamond_wallets
    SET available_diamonds = greatest(0, available_diamonds - v_deduct_available),
        recovery_balance_diamonds = recovery_balance_diamonds + v_recovery_shortfall,
        lifetime_reversed_diamonds = lifetime_reversed_diamonds + v_liab.diamonds_amount,
        updated_at = now()
    WHERE user_id = v_liab.creator_user_id;

    INSERT INTO public.affiliate_reward_transactions (
      idempotency_key, ledger_kind, entry_type, campaign_id, creator_user_id,
      conversion_id, liability_id, amount, reason, actor_user_id, metadata
    )
    VALUES (
      'reverse_diamonds:' || v_liab.id::text,
      'dot_diamonds_creator',
      'diamonds_reversed',
      v_liab.campaign_id,
      v_liab.creator_user_id,
      v_conv.id,
      v_liab.id,
      -v_liab.diamonds_amount,
      'Post-settlement reversal for ' || v_conv.public_referral_ref || ': ' || coalesce(p_reason, 'refund'),
      p_actor_user_id,
      jsonb_build_object(
        'deducted_available', v_deduct_available,
        'recovery_shortfall', v_recovery_shortfall
      )
    );

    UPDATE public.affiliate_reward_liabilities
    SET status = 'reversed', reversed_at = now(), reversal_reason = left(coalesce(p_reason, 'refund'), 240), updated_at = now()
    WHERE id = v_liab.id;
  END IF;

  UPDATE public.affiliate_conversions
  SET conversion_status = CASE WHEN p_is_chargeback THEN 'chargeback' ELSE 'refunded' END,
      reward_status = 'reversed',
      disqualification_reason = left(coalesce(p_reason, 'refund_or_chargeback'), 240),
      updated_at = now()
  WHERE id = v_conv.id;

  INSERT INTO public.notifications (user_id, kind, title, body, href)
  VALUES (
    v_conv.creator_user_id,
    'system',
    'Reward reversed (' || v_conv.public_referral_ref || ')',
    'A conversion reward of ' || v_liab.diamonds_amount || ' DOT Diamonds was reversed due to a verified refund/chargeback.',
    '/affiliates'
  );

  RETURN jsonb_build_object(
    'status', 'reversed',
    'conversion_id', v_conv.id,
    'recovery_shortfall', v_recovery_shortfall
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reverse_affiliate_conversion(text, text, boolean, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reverse_affiliate_conversion(text, text, boolean, uuid) TO service_role;

-- 9I. Submit Structured Co-Design Feedback
CREATE OR REPLACE FUNCTION public.submit_affiliate_feedback(
  p_category text,
  p_submission_type text,
  p_impact_level text,
  p_title text,
  p_description text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_ref text;
  v_row public.affiliate_feedback%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  v_ref := 'AF-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4));

  INSERT INTO public.affiliate_feedback (
    reference_number,
    creator_user_id,
    category,
    submission_type,
    impact_level,
    title,
    description,
    status
  )
  VALUES (
    v_ref,
    v_uid,
    p_category,
    p_submission_type,
    coalesce(p_impact_level, 'medium'),
    btrim(p_title),
    btrim(p_description),
    'submitted'
  )
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_affiliate_feedback(text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_affiliate_feedback(text, text, text, text, text) TO authenticated;
