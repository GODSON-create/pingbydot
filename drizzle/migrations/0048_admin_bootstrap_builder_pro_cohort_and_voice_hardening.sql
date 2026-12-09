-- ==============================================================================
-- Migration 0048: Primary Admin Bootstrap, Builder Pro Test Cohort Provisioning,
-- Profile Privilege Boundary Guard & Voice-Note Storage MIME Hardening
--
-- Restored from commit 1bc286c ledger (`_journal.json` idx 48), `src/lib/test-cohort.ts`,
-- and `scripts/admin-voice-inbox-moments.test.ts` specifications.
--
-- Forward-only, idempotent SQL migration. Zero placeholder accounts or DOT
-- transactions are fabricated. Only `@iamdumvictor1` receives admin bootstrap;
-- the remaining seven Builder Pro test cohort accounts remain non-admin testers.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. PROFILE PRIVILEGE BOUNDARY TRIGGER
--    Prevents authenticated callers from mutating immutable identity linkage (`id`)
--    or resetting `created_at`, while allowing normal self-profile updates.
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.guard_profiles_privilege_boundaries()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_role text := coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user::text);
BEGIN
  IF v_role = 'service_role' OR current_user = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Profile identity cannot be reassigned' USING ERRCODE = '42501';
  END IF;

  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    NEW.created_at := OLD.created_at;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profiles_privilege_boundaries ON public.profiles;
CREATE TRIGGER trg_guard_profiles_privilege_boundaries
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profiles_privilege_boundaries();

-- ------------------------------------------------------------------------------
-- 2. VOICE-NOTE STORAGE MIME ALLOWLIST HARDENING (DM & HUB ATTACHMENTS)
--    Preserves strict `public = false` isolation while ensuring cross-browser
--    and native mobile voice codecs (`audio/webm`, `audio/mp4`, `audio/ogg`,
--    `audio/aac`, `audio/mpeg`, `audio/wav`, `audio/x-m4a`) are accepted.
-- ------------------------------------------------------------------------------

UPDATE storage.buckets
SET
  public = false,
  allowed_mime_types = (
    SELECT ARRAY(
      SELECT DISTINCT m
      FROM unnest(
        coalesce(storage.buckets.allowed_mime_types, ARRAY[]::text[])
        || ARRAY[
          'audio/webm',
          'audio/mp4',
          'audio/ogg',
          'audio/mpeg',
          'audio/wav',
          'audio/aac',
          'audio/x-m4a',
          'audio/mp3'
        ]::text[]
      ) AS m
      ORDER BY m
    )
  ),
  updated_at = now()
WHERE id IN ('dm-attachments', 'hub-attachments');

-- ------------------------------------------------------------------------------
-- 3. IDEMPOTENT BUILDER PRO TEST COHORT PROVISIONING & PRIMARY ADMIN BOOTSTRAP
--    - Matches existing `public.profiles JOIN auth.users` records ONLY.
--    - Provisions persistent complimentary `pro` membership for all 8 cohort handles.
--    - Grants `platform_owner` + `admin` ONLY to `@iamdumvictor1`.
--    - Never elevates the other 7 cohort accounts to admin roles.
-- ------------------------------------------------------------------------------

DO $$
DECLARE
  v_target record;
  v_uid uuid;
  v_pro_benefits jsonb := '{}'::jsonb;
BEGIN
  IF to_regclass('public.profiles') IS NULL
     OR to_regclass('public.subscription_entitlements') IS NULL THEN
    RETURN;
  END IF;

  IF to_regclass('public.membership_plans') IS NOT NULL THEN
    SELECT coalesce(benefits, '{}'::jsonb)
    INTO v_pro_benefits
    FROM public.membership_plans
    WHERE slug = 'pro'
    LIMIT 1;
    v_pro_benefits := coalesce(v_pro_benefits, '{}'::jsonb);
  END IF;

  FOR v_target IN
    SELECT *
    FROM (
      VALUES
        ('iamdumvictor1',     'Victor Dum',          true),
        ('victech17',         'VICTOR DUM',          false),
        ('arise',             'Arise Founders',      false),
        ('pingbydot',         'Ping',                false),
        ('avantageofficial',  'AVANTAGE OFFICIAL',   false),
        ('godspeaceofficial', 'Dum Gbesibari Peace', false),
        ('hot',               'Taana Dum',           false),
        ('archibonguwem01',   'Life Archibong',      false)
    ) AS cohort(username, display_label, is_primary_admin)
  LOOP
    SELECT p.id
    INTO v_uid
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE lower(p.username) = v_target.username
    LIMIT 1;

    IF v_uid IS NULL THEN
      CONTINUE;
    END IF;

    -- Idempotent Builder Pro entitlement in canonical subscription_entitlements
    INSERT INTO public.subscription_entitlements (
      user_id,
      plan_slug,
      status,
      auto_renew,
      started_at,
      expires_at,
      cancelled_at,
      suspended_reason,
      entitlements,
      updated_at
    )
    VALUES (
      v_uid,
      'pro',
      'active',
      false,
      now(),
      NULL,
      NULL,
      NULL,
      v_pro_benefits,
      now()
    )
    ON CONFLICT (user_id) DO UPDATE SET
      plan_slug = 'pro',
      status = 'active',
      auto_renew = false,
      expires_at = NULL,
      cancelled_at = NULL,
      suspended_reason = NULL,
      entitlements = CASE
        WHEN coalesce(public.subscription_entitlements.entitlements, '{}'::jsonb) = '{}'::jsonb
          THEN EXCLUDED.entitlements
        ELSE public.subscription_entitlements.entitlements
      END,
      updated_at = now();

    -- Mirror into legacy account_subscriptions for backward compatibility
    IF to_regclass('public.account_subscriptions') IS NOT NULL THEN
      INSERT INTO public.account_subscriptions (
        user_id,
        tier,
        status,
        billing_cycle,
        started_at,
        expires_at,
        updated_at
      )
      VALUES (
        v_uid,
        'pro',
        'active',
        'dot_credits',
        now(),
        NULL,
        now()
      )
      ON CONFLICT (user_id) DO UPDATE SET
        tier = 'pro',
        status = 'active',
        expires_at = NULL,
        updated_at = now();
    END IF;

    -- Primary administrator bootstrap STRICTLY limited to @iamdumvictor1
    IF v_target.is_primary_admin THEN
      IF to_regclass('public.user_roles') IS NOT NULL THEN
        INSERT INTO public.user_roles (user_id, role)
        VALUES (v_uid, 'platform_owner')
        ON CONFLICT (user_id, role) DO NOTHING;

        INSERT INTO public.user_roles (user_id, role)
        VALUES (v_uid, 'admin')
        ON CONFLICT (user_id, role) DO NOTHING;
      END IF;

      IF to_regclass('public.admin_appointments') IS NOT NULL THEN
        IF NOT EXISTS (
          SELECT 1
          FROM public.admin_appointments aa
          WHERE aa.user_id = v_uid
            AND aa.role = 'platform_owner'
            AND aa.status = 'active'
        ) THEN
          INSERT INTO public.admin_appointments (
            user_id,
            role,
            status,
            appointed_by,
            appointment_reason
          )
          VALUES (
            v_uid,
            'platform_owner',
            'active',
            NULL,
            'Designated primary Ping Platform Owner administrator bootstrap (@iamdumvictor1, Migration 0048)'
          );
        END IF;
      END IF;
    END IF;
  END LOOP;
END;
$$;
