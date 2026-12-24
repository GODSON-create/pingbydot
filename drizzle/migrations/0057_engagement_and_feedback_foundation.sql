-- 0057_engagement_and_feedback_foundation.sql
-- Narrowly scoped, hardened migration for Ping Intelligent Engagement Engine & Private Feedback Intelligence.
-- Target: Ping staging project (xyytlamiqsyrbvrjsloz) only when explicitly approved.
-- Does NOT modify wallet, affiliate, Diamond, Paystack (0055), or Live V1 (0056) tables.

CREATE TABLE IF NOT EXISTS public.engagement_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_engagement_events_user_type
  ON public.engagement_events (user_id, event_type, occurred_at DESC);

ALTER TABLE public.engagement_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.engagement_events FROM anon;
REVOKE ALL ON public.engagement_events FROM authenticated;
GRANT SELECT, INSERT ON public.engagement_events TO authenticated;

DROP POLICY IF EXISTS engagement_events_owner_insert ON public.engagement_events;
CREATE POLICY engagement_events_owner_insert
  ON public.engagement_events
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS engagement_events_owner_select ON public.engagement_events;
CREATE POLICY engagement_events_owner_select
  ON public.engagement_events
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.user_communication_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  engagement_opt_out boolean NOT NULL DEFAULT false,
  disabled_channels text[] NOT NULL DEFAULT '{}',
  disabled_categories text[] NOT NULL DEFAULT '{}',
  quiet_hours_start smallint CHECK (quiet_hours_start BETWEEN 0 AND 23),
  quiet_hours_end smallint CHECK (quiet_hours_end BETWEEN 0 AND 23),
  max_optional_messages_per_day smallint NOT NULL DEFAULT 3 CHECK (max_optional_messages_per_day BETWEEN 0 AND 20),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_communication_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_communication_preferences FROM anon;
REVOKE ALL ON public.user_communication_preferences FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON public.user_communication_preferences TO authenticated;

DROP POLICY IF EXISTS comm_prefs_owner_all ON public.user_communication_preferences;
CREATE POLICY comm_prefs_owner_all
  ON public.user_communication_preferences
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.engagement_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rule_id text NOT NULL,
  channel text NOT NULL,
  category text NOT NULL,
  status text NOT NULL CHECK (status IN ('queued', 'delivered', 'suppressed', 'failed')),
  suppression_reason text,
  attempt_count smallint NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, rule_id)
);

CREATE INDEX IF NOT EXISTS idx_engagement_deliveries_user_recent
  ON public.engagement_deliveries (user_id, created_at DESC);

ALTER TABLE public.engagement_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.engagement_deliveries FROM anon;
REVOKE ALL ON public.engagement_deliveries FROM authenticated;
GRANT SELECT ON public.engagement_deliveries TO authenticated;

DROP POLICY IF EXISTS engagement_deliveries_owner_select ON public.engagement_deliveries;
CREATE POLICY engagement_deliveries_owner_select
  ON public.engagement_deliveries
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.user_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  context text NOT NULL,
  category text NOT NULL,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text CHECK (char_length(comment) <= 1000),
  product_area text NOT NULL,
  visibility text NOT NULL DEFAULT 'private_admin_only' CHECK (visibility = 'private_admin_only'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_feedback_user_context
  ON public.user_feedback (user_id, context, created_at DESC);

ALTER TABLE public.user_feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_feedback FROM anon;
REVOKE ALL ON public.user_feedback FROM authenticated;
GRANT SELECT, INSERT ON public.user_feedback TO authenticated;

-- Users may submit and read only their own feedback; admin review requires service_role.
DROP POLICY IF EXISTS user_feedback_owner_insert ON public.user_feedback;
CREATE POLICY user_feedback_owner_insert
  ON public.user_feedback
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS user_feedback_owner_select ON public.user_feedback;
CREATE POLICY user_feedback_owner_select
  ON public.user_feedback
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);
