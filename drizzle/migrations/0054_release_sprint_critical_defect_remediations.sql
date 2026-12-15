-- ==============================================================================
-- PING BY DOT — MIGRATION 0054: RELEASE SPRINT CRITICAL DEFECT REMEDIATIONS
-- ==============================================================================
-- 1. Moments expiry RLS hardening & atomic delete_moment RPC
-- 2. Learn assessment server-only grading RPC & client score bypass revocation
-- 3. Paystack webhook idempotency ledger, DOT USD parity floor & purchased/earned buckets
-- 4. Chat pagination indexes, deleted-message content scrub & preview refresh RPC
-- 5. Private storage enforcement (`private-clips`) for restricted Clips
-- ==============================================================================

-- ==============================================================================
-- 1. MOMENTS EXPIRY RLS & ATOMIC DELETE RPC
-- ==============================================================================

DROP POLICY IF EXISTS "Public moments viewable by anyone" ON public.moments;
DROP POLICY IF EXISTS "Restricted moments viewable by authorized users" ON public.moments;
DROP POLICY IF EXISTS "Moments viewable by authorized audience" ON public.moments;

CREATE POLICY "Moments viewable by authorized audience" ON public.moments
  FOR SELECT TO anon, authenticated
  USING (
    deleted_at IS NULL
    AND (
      author_id = (select auth.uid())
      OR (
        expires_at > now()
        AND NOT EXISTS (
          SELECT 1 FROM public.user_blocks ub
          WHERE (ub.blocker_id = author_id AND ub.blocked_id = (select auth.uid()))
             OR (ub.blocker_id = (select auth.uid()) AND ub.blocked_id = author_id)
        )
        AND (
          audience = 'public'
          OR (
            audience = 'followers'
            AND (select auth.uid()) IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.follows f
              WHERE f.follower_id = (select auth.uid())
                AND f.following_id = author_id
            )
          )
          OR (
            audience = 'close_circle'
            AND (select auth.uid()) IS NOT NULL
            AND public.is_close_circle_member(author_id, (select auth.uid()))
          )
          OR (
            audience = 'hub'
            AND hub_id IS NOT NULL
            AND (select auth.uid()) IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.hub_members hm
              WHERE hm.hub_id = moments.hub_id
                AND hm.user_id = (select auth.uid())
                AND hm.status = 'active'
            )
          )
        )
      )
    )
  );

DROP POLICY IF EXISTS "Authors update own moments" ON public.moments;
CREATE POLICY "Authors update own moments" ON public.moments
  FOR UPDATE TO authenticated
  USING (author_id = (select auth.uid()))
  WITH CHECK (author_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.delete_moment(p_moment_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_moment public.moments%ROWTYPE;
  v_is_admin boolean := false;
  v_media_url text;
  v_key text;
  v_bucket text;
  v_marker text;
  v_idx integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_moment
  FROM public.moments
  WHERE id = p_moment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Moment not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_moment.author_id <> v_uid THEN
    IF to_regprocedure('public.is_ping_admin()') IS NOT NULL THEN
      v_is_admin := public.is_ping_admin();
    END IF;
    IF NOT v_is_admin THEN
      RAISE EXCEPTION 'Only the Moment author can delete this Moment' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF v_moment.deleted_at IS NULL THEN
    UPDATE public.moments
    SET deleted_at = now()
    WHERE id = p_moment_id;
  END IF;

  IF to_regclass('public.highlight_items') IS NOT NULL THEN
    DELETE FROM public.highlight_items WHERE moment_id = p_moment_id;
  END IF;

  v_media_url := v_moment.media_url;
  IF to_regclass('public.media_deletion_queue') IS NOT NULL
     AND v_media_url IS NOT NULL
     AND btrim(v_media_url) <> '' THEN
    v_bucket := NULL;
    v_key := NULL;

    IF v_media_url LIKE 'storage://private-moments/%' THEN
      v_bucket := 'private-moments';
      v_key := substr(v_media_url, length('storage://private-moments/') + 1);
    ELSE
      v_marker := '/storage/v1/object/public/media/';
      v_idx := strpos(v_media_url, v_marker);
      IF v_idx > 0 THEN
        v_bucket := 'media';
        v_key := split_part(substr(v_media_url, v_idx + length(v_marker)), '?', 1);
      END IF;
    END IF;

    IF v_bucket IS NOT NULL
       AND v_key IS NOT NULL
       AND v_key <> ''
       AND position('..' IN v_key) = 0
       AND v_key LIKE v_moment.author_id::text || '/%' THEN
      INSERT INTO public.media_deletion_queue (provider, bucket, object_key, source_type, source_id, owner_id)
      VALUES ('supabase_storage', v_bucket, v_key, 'moment_deleted', p_moment_id, v_moment.author_id)
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'deleted', true,
    'id', p_moment_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.delete_moment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_moment(uuid) TO authenticated, service_role;

-- ==============================================================================
-- 2. LEARN ASSESSMENT SERVER-SIDE GRADING LOCKDOWN
-- ==============================================================================

DO $$
BEGIN
  IF to_regprocedure('public.submit_learn_assessment(text,integer)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.submit_learn_assessment(text, integer) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.submit_learn_assessment(text, integer) TO service_role;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.submit_learn_assessment_for_user(
  p_user_id uuid,
  p_course_slug text,
  p_score integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_course public.learn_courses%ROWTYPE;
  v_ent public.course_entitlements%ROWTYPE;
  v_prog public.learn_course_progress%ROWTYPE;
  v_passed boolean := false;
  v_cert_code text;
  v_grant_dot integer := 0;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Target user_id is required' USING ERRCODE = '22023';
  END IF;
  IF p_score IS NULL OR p_score < 0 OR p_score > 100 THEN
    RAISE EXCEPTION 'Assessment score must be between 0 and 100' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_course
  FROM public.learn_courses
  WHERE slug = btrim(coalesce(p_course_slug, ''))
    AND is_published = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Course not found: %', p_course_slug USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_ent
  FROM public.course_entitlements
  WHERE user_id = p_user_id
    AND course_slug = v_course.slug
    AND access_status IN ('active', 'completed_retained')
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active course entitlement required before assessment' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_prog
  FROM public.learn_course_progress
  WHERE user_id = p_user_id
    AND course_slug = v_course.slug
  FOR UPDATE;

  IF NOT FOUND
     OR coalesce(array_length(v_prog.completed_lesson_ids, 1), 0) < v_course.total_lessons
     OR (SELECT count(*) FROM jsonb_object_keys(coalesce(v_prog.submitted_exercises, '{}'::jsonb))) < v_course.total_exercises
  THEN
    RAISE EXCEPTION 'Complete all required lessons (%) and practical exercises (%) before submitting the assessment',
      v_course.total_lessons, v_course.total_exercises
      USING ERRCODE = '42501';
  END IF;

  v_passed := p_score >= coalesce(v_course.min_assessment_score, 70);
  v_cert_code := v_prog.certificate_code;
  IF v_passed AND v_cert_code IS NULL THEN
    v_cert_code := 'PING-LEARN-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  END IF;

  UPDATE public.learn_course_progress
  SET assessment_score = greatest(coalesce(assessment_score, 0), p_score),
      assessment_attempts = coalesce(assessment_attempts, 0) + 1,
      assessment_passed = assessment_passed OR v_passed,
      completed_at = CASE WHEN v_passed AND completed_at IS NULL THEN now() ELSE completed_at END,
      certificate_code = coalesce(certificate_code, v_cert_code),
      updated_at = now()
  WHERE id = v_prog.id
  RETURNING * INTO v_prog;

  IF v_passed THEN
    v_grant_dot := greatest(0, v_ent.approved_grant_dot - v_ent.released_grant_dot);
    IF v_grant_dot > 0 THEN
      INSERT INTO public.dot_wallets (user_id, balance, earned_balance, purchased_balance, lifetime_earned)
      VALUES (p_user_id, v_grant_dot, v_grant_dot, 0, v_grant_dot)
      ON CONFLICT (user_id) DO UPDATE
      SET earned_balance = public.dot_wallets.earned_balance + v_grant_dot,
          balance = public.dot_wallets.purchased_balance + public.dot_wallets.earned_balance + v_grant_dot,
          lifetime_earned = public.dot_wallets.lifetime_earned + v_grant_dot,
          updated_at = now();

      INSERT INTO public.dot_transactions (
        user_id, amount, tx_type, source, reference_id, description, credit_bucket
      )
      VALUES (
        p_user_id,
        v_grant_dot,
        'bonus',
        'learn_milestone_grant',
        'learn_cert:' || v_course.slug,
        'Ping Learn milestone educational credit for completing ' || v_course.title,
        'earned'
      )
      ON CONFLICT DO NOTHING;

      UPDATE public.course_entitlements
      SET access_status = 'completed_retained',
          released_grant_dot = approved_grant_dot,
          updated_at = now()
      WHERE id = v_ent.id;
    ELSE
      UPDATE public.course_entitlements
      SET access_status = 'completed_retained',
          updated_at = now()
      WHERE id = v_ent.id;
    END IF;

    INSERT INTO public.learn_audit_logs (actor_id, target_user_id, action, course_slug, details)
    VALUES (
      p_user_id,
      p_user_id,
      'course_completed_certified',
      v_course.slug,
      jsonb_build_object(
        'score', v_prog.assessment_score,
        'certificate_code', v_prog.certificate_code,
        'grant_dot_released', v_grant_dot,
        'graded_server_side', true
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'passed', v_passed,
    'progress', to_jsonb(v_prog),
    'grant_dot_released', v_grant_dot
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_learn_assessment_for_user(uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_learn_assessment_for_user(uuid, text, integer) TO service_role;

-- ==============================================================================
-- 3. PAYSTACK WEBHOOK IDEMPOTENCY, DOT PRICING PARITY & BUCKET SEPARATION
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.paystack_webhook_events (
  event_key text PRIMARY KEY,
  event_type text NOT NULL,
  provider_event_id text,
  provider_reference text,
  payload_sha256 text NOT NULL,
  status text NOT NULL DEFAULT 'processing' CHECK (
    status IN ('processing', 'processed', 'ignored', 'failed')
  ),
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  error_message text
);

CREATE INDEX IF NOT EXISTS paystack_webhook_events_reference_idx
  ON public.paystack_webhook_events (provider_reference, received_at DESC)
  WHERE provider_reference IS NOT NULL;

ALTER TABLE public.paystack_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.paystack_webhook_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.paystack_webhook_events TO service_role;

ALTER TABLE public.dot_wallets
  ADD COLUMN IF NOT EXISTS purchased_balance integer NOT NULL DEFAULT 0 CHECK (purchased_balance >= 0),
  ADD COLUMN IF NOT EXISTS earned_balance integer NOT NULL DEFAULT 0 CHECK (earned_balance >= 0),
  ADD COLUMN IF NOT EXISTS lifetime_purchased integer NOT NULL DEFAULT 0 CHECK (lifetime_purchased >= 0);

ALTER TABLE public.dot_transactions
  ADD COLUMN IF NOT EXISTS credit_bucket text NOT NULL DEFAULT 'earned'
    CHECK (credit_bucket IN ('purchased', 'earned'));

UPDATE public.dot_transactions
SET credit_bucket = 'purchased'
WHERE source IN ('paystack_topup', 'paystack_reversal')
  AND credit_bucket <> 'purchased';

WITH purchased_totals AS (
  SELECT
    user_id,
    greatest(0, coalesce(sum(amount) FILTER (WHERE credit_bucket = 'purchased'), 0))::integer AS net_purchased,
    greatest(0, coalesce(sum(amount) FILTER (WHERE credit_bucket = 'purchased' AND amount > 0), 0))::integer AS gross_purchased
  FROM public.dot_transactions
  GROUP BY user_id
)
UPDATE public.dot_wallets w
SET purchased_balance = least(w.balance, coalesce(pt.net_purchased, 0)),
    earned_balance = greatest(0, w.balance - least(w.balance, coalesce(pt.net_purchased, 0))),
    lifetime_purchased = greatest(w.lifetime_purchased, coalesce(pt.gross_purchased, 0))
FROM purchased_totals pt
WHERE pt.user_id = w.user_id
  AND (w.purchased_balance + w.earned_balance) <> w.balance;

UPDATE public.dot_wallets
SET earned_balance = balance,
    purchased_balance = 0
WHERE (purchased_balance + earned_balance) <> balance;

CREATE OR REPLACE FUNCTION public.sync_dot_wallet_buckets()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_delta integer;
  v_debit integer;
  v_from_earned integer;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.purchased_balance = 0 AND NEW.earned_balance = 0 AND NEW.balance > 0 THEN
      NEW.earned_balance := NEW.balance;
    ELSE
      NEW.balance := greatest(0, NEW.purchased_balance + NEW.earned_balance);
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.purchased_balance IS DISTINCT FROM OLD.purchased_balance
     OR NEW.earned_balance IS DISTINCT FROM OLD.earned_balance THEN
    NEW.purchased_balance := greatest(0, NEW.purchased_balance);
    NEW.earned_balance := greatest(0, NEW.earned_balance);
    NEW.balance := NEW.purchased_balance + NEW.earned_balance;
    RETURN NEW;
  END IF;

  v_delta := NEW.balance - OLD.balance;
  IF v_delta > 0 THEN
    NEW.earned_balance := OLD.earned_balance + v_delta;
    NEW.purchased_balance := OLD.purchased_balance;
  ELSIF v_delta < 0 THEN
    v_debit := -v_delta;
    v_from_earned := least(OLD.earned_balance, v_debit);
    NEW.earned_balance := OLD.earned_balance - v_from_earned;
    NEW.purchased_balance := greatest(0, OLD.purchased_balance - (v_debit - v_from_earned));
    NEW.balance := NEW.purchased_balance + NEW.earned_balance;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_dot_wallets_sync_buckets ON public.dot_wallets;
CREATE TRIGGER trg_dot_wallets_sync_buckets
  BEFORE INSERT OR UPDATE ON public.dot_wallets
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_dot_wallet_buckets();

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
  v_currency text := upper(trim(coalesce(p_currency, 'NGN')));
  v_unit_minor integer;
  v_server_total_minor integer;
  v_pending_count integer;
  v_ref text;
  v_row public.dot_topup_intents%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_dot_amount IS NULL OR p_dot_amount < 10 OR p_dot_amount > 100000 THEN
    RAISE EXCEPTION 'DOT top-up amount must be between 10 and 100,000' USING ERRCODE = '22023';
  END IF;

  IF p_rail IS NULL OR p_rail NOT IN ('paystack') THEN
    RAISE EXCEPTION 'Unsupported or inactive payment rail: %', coalesce(p_rail, 'null') USING ERRCODE = '22023';
  END IF;

  IF v_currency = 'NGN' THEN
    v_unit_minor := 2500;
  ELSIF v_currency = 'USD' THEN
    v_unit_minor := 3;
  ELSE
    RAISE EXCEPTION 'Unsupported currency: %', v_currency USING ERRCODE = '22023';
  END IF;

  v_server_total_minor := p_dot_amount * v_unit_minor;

  SELECT count(*) INTO v_pending_count
  FROM public.dot_topup_intents
  WHERE user_id = v_uid
    AND status IN ('pending', 'awaiting_verification')
    AND created_at >= now() - interval '24 hours';

  IF v_pending_count >= 5 THEN
    RAISE EXCEPTION 'Maximum 5 pending DOT top-up intents per 24 hours' USING ERRCODE = '42501';
  END IF;

  v_ref := 'PINGDOT_' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 14));

  INSERT INTO public.dot_topup_intents (
    user_id,
    rail,
    dot_amount,
    fiat_currency,
    fiat_amount_minor,
    provider_reference,
    receipt_number,
    status,
    metadata
  )
  VALUES (
    v_uid,
    p_rail,
    p_dot_amount,
    v_currency,
    v_server_total_minor,
    v_ref,
    'RCPT-' || right(v_ref, 10),
    'pending',
    jsonb_build_object(
      'unit_price_minor', v_unit_minor,
      'client_fiat_ignored', p_fiat_amount_minor IS DISTINCT FROM v_server_total_minor,
      'pricing_version', '2026-usd-parity-v2'
    )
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

  IF v_intent.status = 'settled' THEN
    RETURN jsonb_build_object(
      'status', 'already_settled',
      'intent_id', v_intent.id,
      'dot_amount', v_intent.dot_amount,
      'credit_bucket', 'purchased'
    );
  END IF;

  IF v_intent.status NOT IN ('pending', 'awaiting_verification') THEN
    RAISE EXCEPTION 'DOT top-up intent % is in non-settleable status %', v_intent.id, v_intent.status;
  END IF;

  IF v_intent.fiat_amount_minor IS NULL OR v_intent.fiat_amount_minor <= 0 THEN
    RAISE EXCEPTION 'DOT top-up intent % is missing authoritative server fiat amount', v_intent.id;
  END IF;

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

  INSERT INTO public.dot_wallets (
    user_id, balance, purchased_balance, earned_balance, lifetime_earned, lifetime_purchased
  )
  VALUES (
    v_intent.user_id, v_intent.dot_amount, v_intent.dot_amount, 0, 0, v_intent.dot_amount
  )
  ON CONFLICT (user_id) DO UPDATE
    SET purchased_balance = public.dot_wallets.purchased_balance + v_intent.dot_amount,
        balance = public.dot_wallets.purchased_balance + v_intent.dot_amount + public.dot_wallets.earned_balance,
        lifetime_purchased = public.dot_wallets.lifetime_purchased + v_intent.dot_amount,
        updated_at = now();

  INSERT INTO public.dot_transactions (
    user_id, amount, tx_type, source, reference_id, description, credit_bucket
  )
  VALUES (
    v_intent.user_id,
    v_intent.dot_amount,
    'earn',
    'paystack_topup',
    p_provider_reference,
    'Purchased ' || v_intent.dot_amount || ' DOT credits (' || v_currency || ')',
    'purchased'
  );

  UPDATE public.dot_topup_intents
  SET status = 'settled',
      verified_by_webhook = true,
      metadata = metadata || jsonb_build_object(
        'provider_event_id', p_provider_event_id,
        'verified_amount_minor', p_verified_amount_minor,
        'settled_at', now()
      ),
      updated_at = now()
  WHERE id = v_intent.id;

  RETURN jsonb_build_object(
    'status', 'settled',
    'intent_id', v_intent.id,
    'dot_amount', v_intent.dot_amount,
    'credit_bucket', 'purchased'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.settle_dot_topup_intent(text, text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_dot_topup_intent(text, text, integer, text) TO service_role;

CREATE OR REPLACE FUNCTION public.reverse_dot_topup_intent(
  p_provider_reference text,
  p_reason text DEFAULT 'refund_or_chargeback'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_intent public.dot_topup_intents%ROWTYPE;
  v_wallet public.dot_wallets%ROWTYPE;
  v_debit_purchased integer := 0;
  v_debit_earned integer := 0;
  v_remaining integer := 0;
BEGIN
  SELECT * INTO v_intent
  FROM public.dot_topup_intents
  WHERE provider_reference = p_provider_reference
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'DOT top-up intent not found for reference %', p_provider_reference;
  END IF;

  IF v_intent.refunded_at IS NOT NULL THEN
    RETURN jsonb_build_object(
      'status', 'already_reversed',
      'intent_id', v_intent.id
    );
  END IF;

  IF v_intent.status <> 'settled' THEN
    UPDATE public.dot_topup_intents
    SET status = 'cancelled',
        reversal_reason = left(coalesce(p_reason, 'cancelled'), 240),
        updated_at = now()
    WHERE id = v_intent.id;
    RETURN jsonb_build_object(
      'status', 'cancelled_unsettled',
      'intent_id', v_intent.id
    );
  END IF;

  SELECT * INTO v_wallet
  FROM public.dot_wallets
  WHERE user_id = v_intent.user_id
  FOR UPDATE;

  IF FOUND THEN
    v_debit_purchased := least(v_wallet.purchased_balance, v_intent.dot_amount);
    v_remaining := v_intent.dot_amount - v_debit_purchased;
    v_debit_earned := least(v_wallet.earned_balance, v_remaining);

    UPDATE public.dot_wallets
    SET purchased_balance = greatest(0, purchased_balance - v_debit_purchased),
        earned_balance = greatest(0, earned_balance - v_debit_earned),
        balance = greatest(0, purchased_balance - v_debit_purchased) + greatest(0, earned_balance - v_debit_earned),
        updated_at = now()
    WHERE user_id = v_intent.user_id;

    INSERT INTO public.dot_transactions (
      user_id, amount, tx_type, source, reference_id, description, credit_bucket
    )
    VALUES (
      v_intent.user_id,
      - (v_debit_purchased + v_debit_earned),
      'spend',
      'paystack_reversal',
      p_provider_reference,
      'Reversed DOT top-up (' || left(coalesce(p_reason, 'refund'), 100) || ')',
      'purchased'
    );
  END IF;

  UPDATE public.dot_topup_intents
  SET status = 'cancelled',
      refunded_at = now(),
      reversal_reason = left(coalesce(p_reason, 'refund_or_chargeback'), 240),
      updated_at = now()
  WHERE id = v_intent.id;

  RETURN jsonb_build_object(
    'status', 'reversed',
    'intent_id', v_intent.id,
    'debited_purchased', v_debit_purchased,
    'debited_earned', v_debit_earned
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reverse_dot_topup_intent(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reverse_dot_topup_intent(text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.get_my_dot_summary()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_wallet public.dot_wallets%ROWTYPE;
  v_txs jsonb;
  v_upgrades jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.dot_wallets (user_id, balance, purchased_balance, earned_balance, lifetime_earned, lifetime_spent, lifetime_purchased)
  VALUES (v_uid, 0, 0, 0, 0, 0, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO v_wallet FROM public.dot_wallets WHERE user_id = v_uid;

  SELECT coalesce(jsonb_agg(t ORDER BY t.created_at DESC), '[]'::jsonb)
  INTO v_txs
  FROM (
    SELECT id, amount, tx_type, source, reference_id, description, credit_bucket, created_at
    FROM public.dot_transactions
    WHERE user_id = v_uid
    ORDER BY created_at DESC
    LIMIT 40
  ) t;

  SELECT coalesce(jsonb_agg(u ORDER BY u.created_at DESC), '[]'::jsonb)
  INTO v_upgrades
  FROM (
    SELECT id, upgrade_key, status, dot_cost, expires_at, created_at
    FROM public.user_upgrades
    WHERE user_id = v_uid
      AND status = 'active'
      AND (expires_at IS NULL OR expires_at > now())
    ORDER BY created_at DESC
  ) u;

  RETURN jsonb_build_object(
    'wallet', jsonb_build_object(
      'balance', v_wallet.balance,
      'purchased_balance', v_wallet.purchased_balance,
      'earned_balance', v_wallet.earned_balance,
      'lifetime_earned', v_wallet.lifetime_earned,
      'lifetime_spent', v_wallet.lifetime_spent,
      'lifetime_purchased', v_wallet.lifetime_purchased,
      'updated_at', v_wallet.updated_at
    ),
    'transactions', v_txs,
    'active_upgrades', v_upgrades
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_dot_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_dot_summary() TO authenticated, service_role;

-- ==============================================================================
-- 4. CHAT PAGINATION INDEXES, READ-RECEIPT EFFICIENCY & DELETED-MESSAGE PRIVACY
-- ==============================================================================

CREATE INDEX IF NOT EXISTS private_messages_conv_visible_created_idx
  ON public.private_messages (conversation_id, created_at DESC, id DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS private_messages_unread_lookup_idx
  ON public.private_messages (conversation_id, created_at DESC, sender_id)
  WHERE deleted_at IS NULL;

CREATE OR REPLACE FUNCTION public.scrub_deleted_private_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
    NEW.content := '';
    NEW.media_url := NULL;
    NEW.media_type := NULL;
    NEW.reply_to_id := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_private_messages_scrub_deleted ON public.private_messages;
CREATE TRIGGER trg_private_messages_scrub_deleted
  BEFORE UPDATE OF deleted_at ON public.private_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.scrub_deleted_private_message();

CREATE OR REPLACE FUNCTION public.refresh_conversation_preview_on_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_latest record;
  v_preview text;
BEGIN
  IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
    SELECT content, media_type, created_at
    INTO v_latest
    FROM public.private_messages
    WHERE conversation_id = NEW.conversation_id
      AND deleted_at IS NULL
    ORDER BY created_at DESC
    LIMIT 1;

    IF FOUND THEN
      IF nullif(btrim(coalesce(v_latest.content, '')), '') IS NOT NULL THEN
        v_preview := left(btrim(v_latest.content), 140);
      ELSIF v_latest.media_type = 'audio' THEN
        v_preview := 'Voice note';
      ELSIF v_latest.media_type = 'image' THEN
        v_preview := 'Photo';
      ELSIF v_latest.media_type = 'video' THEN
        v_preview := 'Video';
      ELSIF v_latest.media_type IS NOT NULL THEN
        v_preview := 'Attachment';
      ELSE
        v_preview := '';
      END IF;

      UPDATE public.conversations
      SET last_message_preview = v_preview,
          last_message_at = v_latest.created_at
      WHERE id = NEW.conversation_id;
    ELSE
      UPDATE public.conversations
      SET last_message_preview = 'Message deleted'
      WHERE id = NEW.conversation_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_private_messages_refresh_preview_on_delete ON public.private_messages;
CREATE TRIGGER trg_private_messages_refresh_preview_on_delete
  AFTER UPDATE OF deleted_at ON public.private_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.refresh_conversation_preview_on_delete();

CREATE OR REPLACE FUNCTION public.delete_private_message(p_message_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_msg public.private_messages%ROWTYPE;
  v_key text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_msg
  FROM public.private_messages
  WHERE id = p_message_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Message not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_msg.sender_id <> v_uid THEN
    RAISE EXCEPTION 'You can only delete your own messages' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.conversation_members cm
    WHERE cm.conversation_id = v_msg.conversation_id
      AND cm.user_id = v_uid
  ) THEN
    RAISE EXCEPTION 'Not a member of this conversation' USING ERRCODE = '42501';
  END IF;

  IF to_regclass('public.media_deletion_queue') IS NOT NULL
     AND v_msg.media_url IS NOT NULL
     AND btrim(v_msg.media_url) <> '' THEN
    v_key := NULL;
    IF v_msg.media_url LIKE 'storage://dm-attachments/%' THEN
      v_key := substr(v_msg.media_url, length('storage://dm-attachments/') + 1);
    ELSIF v_msg.media_url !~* '^(https?:|r2://|storage://)' AND strpos(v_msg.media_url, '/') > 0 THEN
      v_key := v_msg.media_url;
    END IF;

    IF v_key IS NOT NULL AND position('..' IN v_key) = 0 THEN
      INSERT INTO public.media_deletion_queue (provider, bucket, object_key, source_type, source_id, owner_id)
      VALUES ('supabase_storage', 'dm-attachments', v_key, 'private_message_deleted', p_message_id, v_msg.sender_id)
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  IF v_msg.deleted_at IS NULL THEN
    UPDATE public.private_messages
    SET deleted_at = now()
    WHERE id = p_message_id;
  END IF;

  RETURN jsonb_build_object(
    'deleted', true,
    'id', p_message_id,
    'conversation_id', v_msg.conversation_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.delete_private_message(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_private_message(uuid) TO authenticated, service_role;

-- ==============================================================================
-- 5. PRIVATE STORAGE ENFORCEMENT FOR RESTRICTED CLIPS (`private-clips`)
-- ==============================================================================

INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'private-clips',
  'private-clips',
  false,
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
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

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
  IF p_object_name IS NULL OR btrim(p_object_name) = '' OR position('..' IN p_object_name) > 0 THEN
    RETURN false;
  END IF;

  IF to_regprocedure('public.is_storage_object_pending_deletion(text,text)') IS NOT NULL THEN
    IF public.is_storage_object_pending_deletion('private-clips', p_object_name)
       OR public.is_storage_object_pending_deletion('clips', p_object_name) THEN
      RETURN false;
    END IF;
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
    c.video_url = 'storage://private-clips/' || p_object_name
    OR c.poster_url = 'storage://private-clips/' || p_object_name
    OR c.video_url = 'storage://clips/' || p_object_name
    OR c.poster_url = 'storage://clips/' || p_object_name
    OR c.video_url LIKE '%/storage/v1/object/public/clips/' || p_object_name
    OR c.poster_url LIKE '%/storage/v1/object/public/clips/' || p_object_name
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

DROP POLICY IF EXISTS "Private clips authorized audience read" ON storage.objects;
CREATE POLICY "Private clips authorized audience read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'private-clips'
    AND public.can_access_clip_storage_object(name)
  );

DROP POLICY IF EXISTS "Private clips owners upload own videos" ON storage.objects;
CREATE POLICY "Private clips owners upload own videos" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'private-clips'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "Private clips owners update own videos" ON storage.objects;
CREATE POLICY "Private clips owners update own videos" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'private-clips'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'private-clips'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "Private clips owners delete own videos" ON storage.objects;
CREATE POLICY "Private clips owners delete own videos" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'private-clips'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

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

    IF v_url LIKE 'storage://private-clips/%' THEN
      v_bucket := 'private-clips';
      v_key := substr(v_url, length('storage://private-clips/') + 1);
    ELSIF v_url LIKE 'storage://clips/%' THEN
      v_bucket := 'clips';
      v_key := substr(v_url, length('storage://clips/') + 1);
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
        owner_id
      )
      VALUES (
        'supabase_storage',
        v_bucket,
        v_key,
        'staging_orphan',
        OLD.id,
        OLD.creator_id
      )
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;

  RETURN OLD;
END;
$$;
