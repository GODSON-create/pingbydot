-- ==============================================================================
-- PING BY DOT — MIGRATION 0053: OWNER-ISOLATED USER PUSH TOKENS & DELIVERY LOGS
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.user_push_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('web', 'android', 'ios')),
  provider text NOT NULL CHECK (provider IN ('webpush', 'fcm', 'apns')),
  token text NOT NULL CHECK (char_length(btrim(token)) BETWEEN 16 AND 4096),
  endpoint text,
  p256dh text,
  auth_secret text,
  device_label text,
  app_version text,
  is_active boolean NOT NULL DEFAULT true,
  failure_count integer NOT NULL DEFAULT 0 CHECK (failure_count >= 0),
  last_error text,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_push_tokens_platform_token_unique UNIQUE (platform, token),
  CONSTRAINT user_push_tokens_provider_match_check CHECK (
    (platform = 'web' AND provider = 'webpush')
    OR (platform = 'android' AND provider = 'fcm')
    OR (platform = 'ios' AND provider IN ('apns', 'fcm'))
  ),
  CONSTRAINT user_push_tokens_webpush_fields_check CHECK (
    provider <> 'webpush'
    OR (
      endpoint IS NOT NULL
      AND endpoint ~* '^https://'
      AND p256dh IS NOT NULL
      AND auth_secret IS NOT NULL
    )
  )
);

CREATE INDEX IF NOT EXISTS user_push_tokens_user_active_idx
  ON public.user_push_tokens (user_id, last_seen_at DESC)
  WHERE is_active = true AND revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS user_push_tokens_platform_active_idx
  ON public.user_push_tokens (platform, provider)
  WHERE is_active = true AND revoked_at IS NULL;

ALTER TABLE public.user_push_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owners read own push tokens" ON public.user_push_tokens;
CREATE POLICY "Owners read own push tokens" ON public.user_push_tokens
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Owners insert own push tokens" ON public.user_push_tokens;
CREATE POLICY "Owners insert own push tokens" ON public.user_push_tokens
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Owners update own push tokens" ON public.user_push_tokens;
CREATE POLICY "Owners update own push tokens" ON public.user_push_tokens
  FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Owners delete own push tokens" ON public.user_push_tokens;
CREATE POLICY "Owners delete own push tokens" ON public.user_push_tokens
  FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()));

REVOKE ALL ON public.user_push_tokens FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_push_tokens TO authenticated;
GRANT ALL ON public.user_push_tokens TO service_role;

-- ------------------------------------------------------------------------------
-- 2. SERVICE-ROLE PUSH DELIVERY AUDIT & DEDUPLICATION LOGS
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.push_delivery_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dedupe_key text NOT NULL UNIQUE,
  notification_id uuid,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token_id uuid REFERENCES public.user_push_tokens(id) ON DELETE SET NULL,
  platform text NOT NULL CHECK (platform IN ('web', 'android', 'ios')),
  provider text NOT NULL CHECK (provider IN ('webpush', 'fcm', 'apns')),
  status text NOT NULL CHECK (
    status IN ('sent', 'failed', 'skipped_unconfigured', 'invalid_token', 'deduplicated')
  ),
  attempts integer NOT NULL DEFAULT 1 CHECK (attempts >= 0),
  error_code text,
  error_message text,
  deep_link text,
  created_at timestamptz NOT NULL DEFAULT now(),
  delivered_at timestamptz
);

CREATE INDEX IF NOT EXISTS push_delivery_logs_user_created_idx
  ON public.push_delivery_logs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS push_delivery_logs_notification_idx
  ON public.push_delivery_logs (notification_id)
  WHERE notification_id IS NOT NULL;

ALTER TABLE public.push_delivery_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.push_delivery_logs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.push_delivery_logs TO service_role;

-- ------------------------------------------------------------------------------
-- 3. SECURE OWNER-SCOPED REGISTRATION & REVOCATION RPCS
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.register_push_token(
  p_token text,
  p_platform text,
  p_provider text DEFAULT NULL,
  p_endpoint text DEFAULT NULL,
  p_p256dh text DEFAULT NULL,
  p_auth_secret text DEFAULT NULL,
  p_device_label text DEFAULT NULL,
  p_app_version text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_token text := btrim(coalesce(p_token, ''));
  v_platform text := lower(btrim(coalesce(p_platform, '')));
  v_provider text := lower(btrim(coalesce(p_provider, '')));
  v_row public.user_push_tokens%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF char_length(v_token) < 16 OR char_length(v_token) > 4096 THEN
    RAISE EXCEPTION 'Push token must be between 16 and 4096 characters' USING ERRCODE = '22023';
  END IF;

  IF v_platform NOT IN ('web', 'android', 'ios') THEN
    RAISE EXCEPTION 'Unsupported push platform: %', v_platform USING ERRCODE = '22023';
  END IF;

  IF v_provider = '' THEN
    v_provider := CASE v_platform
      WHEN 'web' THEN 'webpush'
      WHEN 'ios' THEN 'apns'
      ELSE 'fcm'
    END;
  END IF;

  IF (v_platform = 'web' AND v_provider <> 'webpush')
     OR (v_platform = 'android' AND v_provider <> 'fcm')
     OR (v_platform = 'ios' AND v_provider NOT IN ('apns', 'fcm')) THEN
    RAISE EXCEPTION 'Push provider % does not match platform %', v_provider, v_platform
      USING ERRCODE = '22023';
  END IF;

  IF v_provider = 'webpush' THEN
    IF nullif(btrim(coalesce(p_endpoint, '')), '') IS NULL
       OR nullif(btrim(coalesce(p_p256dh, '')), '') IS NULL
       OR nullif(btrim(coalesce(p_auth_secret, '')), '') IS NULL THEN
      RAISE EXCEPTION 'Web Push subscriptions require endpoint, p256dh, and auth_secret'
        USING ERRCODE = '22023';
    END IF;
    IF p_endpoint !~* '^https://' THEN
      RAISE EXCEPTION 'Web Push endpoint must use HTTPS' USING ERRCODE = '22023';
    END IF;
    IF p_endpoint ~* '^https://[^/]*@'
       OR p_endpoint ~* '^https://(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|\[::1\]|172\.(1[6-9]|2[0-9]|3[01])\.)'
       OR p_endpoint ~* '^https://[^/]+\.(local|internal)(:|/|$)' THEN
      RAISE EXCEPTION 'Web Push endpoint must target a public HTTPS host' USING ERRCODE = '22023';
    END IF;
  END IF;

  INSERT INTO public.user_push_tokens (
    user_id,
    platform,
    provider,
    token,
    endpoint,
    p256dh,
    auth_secret,
    device_label,
    app_version,
    is_active,
    failure_count,
    last_error,
    last_seen_at,
    revoked_at,
    updated_at
  )
  VALUES (
    v_uid,
    v_platform,
    v_provider,
    v_token,
    nullif(btrim(coalesce(p_endpoint, '')), ''),
    nullif(btrim(coalesce(p_p256dh, '')), ''),
    nullif(btrim(coalesce(p_auth_secret, '')), ''),
    left(nullif(btrim(coalesce(p_device_label, '')), ''), 120),
    left(nullif(btrim(coalesce(p_app_version, '')), ''), 40),
    true,
    0,
    NULL,
    now(),
    NULL,
    now()
  )
  ON CONFLICT (platform, token) DO UPDATE
    SET user_id = v_uid,
        provider = EXCLUDED.provider,
        endpoint = EXCLUDED.endpoint,
        p256dh = EXCLUDED.p256dh,
        auth_secret = EXCLUDED.auth_secret,
        device_label = COALESCE(EXCLUDED.device_label, public.user_push_tokens.device_label),
        app_version = COALESCE(EXCLUDED.app_version, public.user_push_tokens.app_version),
        is_active = true,
        failure_count = 0,
        last_error = NULL,
        last_seen_at = now(),
        revoked_at = NULL,
        updated_at = now()
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'user_id', v_row.user_id,
    'platform', v_row.platform,
    'provider', v_row.provider,
    'is_active', v_row.is_active,
    'device_label', v_row.device_label,
    'last_seen_at', v_row.last_seen_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.register_push_token(text, text, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_push_token(text, text, text, text, text, text, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.revoke_push_token(
  p_token text DEFAULT NULL,
  p_token_id uuid DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_revoked integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_token_id IS NOT NULL THEN
    UPDATE public.user_push_tokens
    SET is_active = false,
        revoked_at = now(),
        updated_at = now()
    WHERE id = p_token_id
      AND user_id = v_uid
      AND is_active = true;
    GET DIAGNOSTICS v_revoked = ROW_COUNT;
    RETURN v_revoked;
  END IF;

  IF p_token IS NOT NULL AND btrim(p_token) <> '' THEN
    UPDATE public.user_push_tokens
    SET is_active = false,
        revoked_at = now(),
        updated_at = now()
    WHERE token = btrim(p_token)
      AND user_id = v_uid
      AND is_active = true;
    GET DIAGNOSTICS v_revoked = ROW_COUNT;
    RETURN v_revoked;
  END IF;

  UPDATE public.user_push_tokens
  SET is_active = false,
      revoked_at = now(),
      updated_at = now()
  WHERE user_id = v_uid
    AND is_active = true;
  GET DIAGNOSTICS v_revoked = ROW_COUNT;
  RETURN v_revoked;
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_push_token(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_push_token(text, uuid) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 4. SERVICE-ROLE DELIVERY RESULT & INVALID-TOKEN CLEANUP RPC
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.record_push_delivery_result(
  p_dedupe_key text,
  p_user_id uuid,
  p_token_id uuid,
  p_platform text,
  p_provider text,
  p_status text,
  p_attempts integer DEFAULT 1,
  p_error_code text DEFAULT NULL,
  p_error_message text DEFAULT NULL,
  p_deep_link text DEFAULT NULL,
  p_notification_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_log_id uuid;
  v_token_revoked boolean := false;
  v_failures integer := 0;
BEGIN
  IF p_dedupe_key IS NULL OR btrim(p_dedupe_key) = '' THEN
    RAISE EXCEPTION 'dedupe_key is required' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.push_delivery_logs (
    dedupe_key,
    notification_id,
    user_id,
    token_id,
    platform,
    provider,
    status,
    attempts,
    error_code,
    error_message,
    deep_link,
    delivered_at
  )
  VALUES (
    btrim(p_dedupe_key),
    p_notification_id,
    p_user_id,
    p_token_id,
    lower(btrim(p_platform)),
    lower(btrim(p_provider)),
    lower(btrim(p_status)),
    greatest(0, coalesce(p_attempts, 1)),
    left(nullif(btrim(coalesce(p_error_code, '')), ''), 120),
    left(nullif(btrim(coalesce(p_error_message, '')), ''), 500),
    left(nullif(btrim(coalesce(p_deep_link, '')), ''), 240),
    CASE WHEN lower(btrim(p_status)) = 'sent' THEN now() ELSE NULL END
  )
  ON CONFLICT (dedupe_key) DO UPDATE
    SET status = EXCLUDED.status,
        attempts = greatest(public.push_delivery_logs.attempts, EXCLUDED.attempts),
        error_code = EXCLUDED.error_code,
        error_message = EXCLUDED.error_message,
        delivered_at = COALESCE(EXCLUDED.delivered_at, public.push_delivery_logs.delivered_at)
  RETURNING id INTO v_log_id;

  IF p_token_id IS NOT NULL THEN
    IF lower(btrim(p_status)) = 'sent' THEN
      UPDATE public.user_push_tokens
      SET failure_count = 0,
          last_error = NULL,
          last_seen_at = now(),
          updated_at = now()
      WHERE id = p_token_id;
    ELSIF lower(btrim(p_status)) = 'invalid_token' THEN
      UPDATE public.user_push_tokens
      SET is_active = false,
          revoked_at = now(),
          failure_count = failure_count + 1,
          last_error = left(coalesce(p_error_code, p_error_message, 'invalid_token'), 240),
          updated_at = now()
      WHERE id = p_token_id;
      v_token_revoked := true;
    ELSIF lower(btrim(p_status)) = 'failed' THEN
      UPDATE public.user_push_tokens
      SET failure_count = failure_count + 1,
          last_error = left(coalesce(p_error_code, p_error_message, 'delivery_failed'), 240),
          updated_at = now()
      WHERE id = p_token_id
      RETURNING failure_count INTO v_failures;

      IF coalesce(v_failures, 0) >= 5 THEN
        UPDATE public.user_push_tokens
        SET is_active = false,
            revoked_at = now(),
            updated_at = now()
        WHERE id = p_token_id;
        v_token_revoked := true;
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'log_id', v_log_id,
    'token_revoked', v_token_revoked
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_push_delivery_result(text, uuid, uuid, text, text, text, integer, text, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_push_delivery_result(text, uuid, uuid, text, text, text, integer, text, text, text, uuid) TO service_role;
