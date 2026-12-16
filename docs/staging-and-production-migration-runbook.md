# Ping by DOT — Staging & Production Migration Execution Runbook (`0053` & `0054`)

> **Hard Safety Rules**
> - Never run `scripts/migrate-remote.mjs` against staging (it hardcodes the production project ref `exlttyafomvqfwgzzjrm`).
> - Always use a **direct PostgreSQL connection on port `5432`** (never the shared transaction pooler on port `6543`).
> - Validate staging end-to-end before touching production.

---

## Part A — Staging Execution & Recovery Procedure

### Required Staging Credentials (server/operator shell only — never commit)
- `STAGING_SUPABASE_PROJECT_REF` (must NOT equal `exlttyafomvqfwgzzjrm`)
- `STAGING_DB_MIGRATION_URL` (direct PostgreSQL `:5432` URL for the staging project)
- Staging app runtime secrets: `SUPABASE_SERVICE_ROLE_KEY`, `PAYSTACK_SECRET_KEY` (test mode `sk_test_...`), `PAYSTACK_WEBHOOK_SECRET_CURRENT`, `PUSH_DISPATCH_SECRET`, and optional VAPID/FCM/APNs test credentials.

### 1. Pre-Flight Read-Only Audit (Safe Before Authorization)
```bash
npm run db:staging:preflight
```
Confirm:
- `drizzle.__drizzle_migrations` ledger is at `0052` (with `0053_user_push_tokens` and `0054_release_sprint_critical_defect_remediations` pending).
- `wallets.negative_balance_count === 0`.
- Record current `wallet_count`, `total_balance`, `subscription_entitlements_count`, `dot_topup_intents`, `moments`, and `storage.buckets` counts.

### 2. Pre-Migration Snapshot (Mandatory Before Apply)
```bash
pg_dump --format=custom --no-owner --no-privileges \
  "$STAGING_DB_MIGRATION_URL" \
  -f "staging-${STAGING_SUPABASE_PROJECT_REF}-pre-0053-$(date -u +%Y%m%dT%H%M%SZ).dump"
```
Also note the Supabase PITR timestamp / dashboard backup ID before proceeding.

### 3. Authorized Staging Migration Apply (`0053` → `0054`)
```bash
npm run db:staging:apply -- --confirm-staging="$STAGING_SUPABASE_PROJECT_REF"
```
Applies `0053_user_push_tokens.sql` then `0054_release_sprint_critical_defect_remediations.sql` in strict order inside per-migration transactions, inserts SHA-256 ledger rows into `drizzle.__drizzle_migrations`, and verifies RLS, policies, triggers, RPC grants, and 100% wallet balance conservation (`purchased_balance + earned_balance = balance`).

### 4. Live Staging Acceptance Verification (Rollback-Isolated)
```bash
npm run db:staging:verify
```
Verifies DOT Wallet parity/conservation/refunds/auth, Moments expiry/close-circle/deletion/RLS, Learn server-only grading & duplicate-grant protection, and Private Clips bucket privacy & deletion revocation inside a single rolled-back transaction on the real staging database.

Follow with live Paystack test-mode webhook checks against staging (`POST https://<staging-host>/app/api/webhooks/paystack`):
1. Invalid `x-paystack-signature` → `401`.
2. Valid signed `charge.success` for a real staging top-up intent → `200`, credits `purchased_balance` once.
3. Exact replay of the same signed event → `200 { ok: true, deduplicated: true }`, wallet unchanged.
4. Signed `charge.success` with altered amount or currency → `400` / rejected, wallet unchanged.
5. Signed `refund.processed` for the settled reference → `200`, reverses `purchased_balance` cleanly.

### 5. Staging Rollback & Recovery
- **Full state restore (preferred)**: Restore the pre-migration `pg_dump` file or Supabase PITR bookmark taken in Step 2.
- **Targeted forward rollback**: Remove `0053`/`0054` artifacts (`DROP TRIGGER IF EXISTS trg_sync_dot_wallet_buckets ON public.dot_wallets;`, drop `paystack_webhook_events`, `push_delivery_logs`, `user_push_tokens`) — `dot_wallets.balance` and all pre-existing user records remain intact because `0053`/`0054` are additive and preserve original balances.

---

## Part B — Separate Production Execution Plan (Do NOT Execute Until Staging Passes)

### 1. Pre-Production Backup & Freeze Window
- Verify Supabase PITR is active and trigger an on-demand backup + `pg_dump --format=custom` snapshot of production (`exlttyafomvqfwgzzjrm`) via direct `:5432`.
- Confirm zero `dot_wallets` rows have `balance < 0` and record baseline `SUM(balance)`.

### 2. Required Production Environment Variables (Server-Only; Never `VITE_*`)
- **Supabase**: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- **Paystack (Live)**: `PAYSTACK_SECRET_KEY` (`sk_live_...`), `PAYSTACK_WEBHOOK_SECRET_CURRENT` (and `PAYSTACK_WEBHOOK_SECRET_PREVIOUS` during key rotation)
- **Push Dispatch**: `PUSH_DISPATCH_SECRET` (dedicated random 32+ byte secret; never reuse service-role key), plus provider credentials (`VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`/`VAPID_SUBJECT`, `FCM_*`, `APNS_*`) when enabling background push.
- **Client Public Vars**: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SITE_ORIGIN=https://justping.cv`, `VITE_WEB_PUSH_PUBLIC_KEY` (when Web Push enabled).

### 3. Production Migration Order
1. Apply `0053_user_push_tokens.sql` on direct `:5432`.
2. Apply `0054_release_sprint_critical_defect_remediations.sql` on direct `:5432`.
3. Verify ledger entries (`0053`, `0054`), `SELECT count(*) FROM public.dot_wallets WHERE purchased_balance + earned_balance <> balance` = `0`, and `SUM(balance)` matches pre-migration baseline.

### 4. Production Paystack Webhook Configuration
- Endpoint URL: `https://justping.cv/app/api/webhooks/paystack`
- Enabled events: `charge.success`, `refund.processed`, `charge.dispute.create`
- Confirm `PAYSTACK_WEBHOOK_SECRET_CURRENT` matches Paystack Dashboard live signing secret; monitor HTTP 200/401/500 metrics after deployment.

### 5. Post-Migration Production Smoke Tests
- `GET https://justping.cv/app/api/push/dispatch` returns expected readiness status (`200` if configured, `503` if intentionally unconfigured) with security headers.
- Authenticated check on `/app/explore`, `/app/inbox` (`Chats` → `Hubs` → `Moments`), Floating Ping contextual activation after Inbox chat engagement + center-X dismissal, wallet balance display, Moment creation/view, and private Clip signed playback.
- Confirm zero unauthorized access to `paystack_webhook_events`, `push_delivery_logs`, or `submit_learn_assessment`.

### 6. Production Rollback & Recovery Procedure
1. Immediately pause Paystack webhook retries / maintenance banner if data integrity anomaly appears.
2. Redeploy previous application release commit (`376e892e` or prior production tag).
3. If database rollback is required, restore production from the pre-migration PITR timestamp or custom `pg_dump` snapshot taken in Step 1, then replay any legitimate post-snapshot Paystack `charge.success` events from Paystack Dashboard (protected by idempotency).
