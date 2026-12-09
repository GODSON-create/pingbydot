# Ping by DOT — Payment Readiness & Founding 10K Setup Review

**Branch:** `release/ping-foundation-readiness`  
**Status:** **NOT LIVE (Payments Intentionally Disabled — Zero Live Transactions Executed)**  
**Scope:** Engineering readiness review of payment infrastructure, security hardening completed in `0050` + server routes, Founding 10K checkout architecture gaps, app-store compliance rules, and merchant onboarding prerequisites.

---

## 1. Current Provider & Payment Surface Inventory

| Provider / Rail | Current Codebase Status | Authoritative Files | Ready for Live Traffic? |
|---|---|---|---|
| **Paystack (Webhook Receiver)** | **Hardened receiver implemented; secrets not active in prod** | `src/routes/api/webhooks/paystack.ts`, `src/lib/payments/paystack.ts`, `src/lib/server-routing.ts`, `drizzle/migrations/0050_*.sql` | **No** — requires live secrets, server-side checkout initialization, and `/transaction/verify/:reference` callback verification |
| **Paystack (Checkout Initiation & Verify)** | **NOT IMPLEMENTED** — `/balance` creates a pending `dot_topup_intents` record only; zero calls to `api.paystack.co/transaction/initialize` or `/transaction/verify/:reference` | `src/routes/_authenticated/balance.tsx`, `src/lib/payments/paystack.ts` | **No** — must be built before activating live checkout |
| **Flutterwave / Fincra / Stripe** | **NOT INTEGRATED** — zero SDKs, zero API routes, zero webhook handlers (`'flutterwave'` appears only in `verified_economic_outcomes` provider CHECK constraint in `0025`) | `drizzle/migrations/0025_*.sql` | **No** |
| **Cryptocurrency Rail** | **Intentionally Inactive & Blocked** — disabled in `getCryptoRailStatus()` (`active: false`) and rejected in `create_dot_topup_intent` (`0050`) | `src/lib/payments/paystack.ts:86-93`, `0050` | **No (Explicitly Blocked)** |
| **Apple In-App Purchase / Google Play Billing** | **NOT INTEGRATED** — zero native IAP SDKs or receipt validators | N/A | **No — web-only checkout required until native IAP is built** |

---

## 2. Security & Integrity Hardening Completed in This Release (`0050` + Server)

The following P0 payment integrity vulnerabilities identified in the comprehensive audit have been fixed in source and verified against real PostgreSQL 17 (PGlite):

1. **Direct Client Table Manipulation Blocked (Audit C-1):**
   - Revoked direct `INSERT` on `public.dot_topup_intents` from `authenticated` (`DROP POLICY` + `REVOKE INSERT`). Clients must create intents exclusively through `create_dot_topup_intent`.
2. **Server-Computed Pricing & Currency Enforcement (Audit C-1):**
   - `create_dot_topup_intent` (`0050`) ignores client-supplied fiat amounts and computes `fiat_amount_minor` strictly server-side (`NGN: dot_amount * 2500` kobo, `USD: dot_amount * 2` cents), enforces integer limits (`10..100,000` DOT), and rejects `'crypto_pending'`.
3. **Strict Settlement Guards & Replay Prevention (Audit C-1):**
   - `settle_dot_topup_intent` (`0050`) enforces `FOR UPDATE` locking, requires exact currency equality (`upper(p_currency) = upper(v_intent.fiat_currency)`), requires `p_verified_amount_minor >= v_intent.fiat_amount_minor` (never skipping `NULL`), short-circuits idempotently ONLY when already `'settled'`, and **rejects settling `'cancelled'` or `'failed'` intents** (closing post-cancel replay minting).
4. **Paystack Webhook Signature, Supabase Key & Refund/Dispute Fixes:**
   - Constant-time HMAC-SHA512 verification (`verifyPaystackSignature` in `src/lib/payments/paystack.ts:117-145`) over raw request body.
   - Internal redirect-free rewrite `/api/webhooks/paystack` -> `/app/api/webhooks/paystack` (`src/lib/server-routing.ts:151-154`).
   - Switched webhook handler to `supabaseAdmin` (`src/integrations/supabase/client.server.ts`) for `sb_secret_*` key compatibility.
   - Fixed Paystack payload reference extraction for `refund.processed` (`data.transaction_reference`) and `charge.dispute.create` (`data.transaction.reference`), and returns HTTP `200` (`ignored: "unknown_reference"`) on unrecognized references so Paystack does not retry indefinitely.
5. **Fail-Closed Without Credentials:**
   - When `PAYSTACK_SECRET_KEY`, `SUPABASE_URL`, or `SUPABASE_SERVICE_ROLE_KEY` is missing, `/api/webhooks/paystack` returns HTTP `503` without mutating state.

---

## 3. Remaining Engineering Work Required Before First Real Payment

### A. Paystack End-to-End Checkout & Verification (Required for ANY Live Payment)

1. **Server-Side Checkout Initialization (`POST /api/payments/.../initialize`):**
   - Authenticate caller server-side via verified Supabase session JWT.
   - Look up product/SKU price **strictly server-side** (never trust client-supplied amount or currency).
   - Call `POST https://api.paystack.co/transaction/initialize` using `PAYSTACK_SECRET_KEY`, storing the server-generated unique `provider_reference` and returning `authorization_url` / `access_code` to the client.
2. **Server-Side Transaction Verification Callback (`GET /api/payments/.../verify?reference=...`):**
   - Verify the returned reference directly against `GET https://api.paystack.co/transaction/verify/:reference` server-side so users are never stranded when webhooks arrive late.
   - Route both webhook (`charge.success`) and verify-callback through the **same idempotent PostgreSQL settlement RPC** (`FOR UPDATE` + unique `provider_reference`).
3. **Reconciliation Cron & Admin Payment Dashboard:**
   - Add a scheduled reconciliation job (`CRON_SECRET` authenticated) to check `pending` / `awaiting_verification` orders older than 15 minutes against Paystack's verify API and expire abandoned checkouts.
   - Add an Admin Economy / Payments panel in `/admin` displaying orders, intents, webhook events, refunds/disputes, and reconciliation controls.
4. **DOT-to-Membership Arbitrage Alignment (Before Opening Live DOT Top-Ups):**
   - Currently `350 DOT` at `₦25/DOT` (`$0.02/DOT`) equals `₦8,750` (`$7.00`), whereas Builder Pro's advertised reference price is `₦30,000` (`$20.00`) — a `3.4x` (`2.86x`) arbitrage gap.
   - **Rule:** Either align DOT unit pricing / plan DOT prices BEFORE enabling fiat DOT top-ups, OR sell fiat Builder Plus / Builder Pro / Founding 10K passes directly via dedicated fiat SKU orders separate from earned non-cash DOT credits.

### B. Founding 10K Pass Architecture (₦30,000 NGN / $20 USD One-Time, Builder Pro Through 2027-12-31)

Before onboarding Cohort 1 (500 paid Founding 10K members):

1. **Database Schema & Atomic Seat Controls:**
   - `founding_cohorts`: 20 cohorts (`cohort_number 1..20`, `capacity = 500`, `reserved_count`, `paid_count`, `CHECK (reserved_count + paid_count <= capacity)`), global cap `10,000`, `FOR UPDATE` seat reservation with TTL (e.g., 30 minutes) before opening Paystack checkout so slot #500 can never be double-sold.
   - `founding_applications`: `UNIQUE(user_id)`, status FSM (`submitted -> under_review -> approved | rejected | waitlisted`), admin review queue; checkout endpoint requires `status = 'approved'`.
   - `payment_orders`: server-computed immutable SKU amounts (`3000000` kobo NGN / `2000` cents USD), partial unique index `UNIQUE (application_id) WHERE status IN ('pending', 'paid')` (prevents double-click / multi-tab double charging by reusing active checkout URL).
   - `founding_passes`: `UNIQUE(user_id)`, `valid_until = '2027-12-31T23:59:59Z'`, `auto_renew = false`, `entitlement_source = 'founding_10k_pass'`.
2. **Entitlement Integration & Protection:**
   - Extend `subscription_entitlements` (currently `0033` caps `duration_days <= 365`) so `founding_10k_pass` carries fixed `expires_at = '2027-12-31T23:59:59Z'` without auto-renewal.
   - Protect `founding_10k_pass` rows inside `subscribe_with_dots` so spending DOT credits **never overwrites** a `2027-12-31` expiry down to 30 days.
   - Atomically activate Builder Pro entitlement + Ping Learn full library + private Cohort Hub membership inside the single settlement transaction.
3. **Expiry & Refund/Dispute Revocation:**
   - Add automated expiry sweep (`expires_at <= now()`) and verify Ping Learn RPCs (`0034`) enforce `expires_at > now()`.
   - On `refund.processed` or `charge.dispute.create`, atomically revoke the `founding_passes` entitlement, downgrade `subscription_entitlements` (unless another paid plan is active), revoke Learn access, remove from private Cohort Hub, and log to an immutable audit table.

---

## 4. Platform & App Store Compliance Rules (Web vs Native)

| Distribution Channel | Rule for Digital Memberships / DOT Credits / Founding 10K Pass |
|---|---|
| **Web (`https://www.justping.cv/app`)** | Paystack checkout is permitted directly on web with clear pricing, non-recurring terms, refund policy, and server-verified receipts. |
| **Android Sideload QA APK (`app.lovable.pingbydot`)** | Keep payments **disabled** during QA cycle (`paystackWebhookReady: false`). |
| **Google Play Store & Apple App Store** | **DO NOT open Paystack checkout inside a Play Store or App Store binary for digital entitlements** (violates Google Play Payments Policy & Apple App Store Guideline 3.1.1). Either keep Founding 10K & fiat upgrades strictly **web-only** outside the native purchase flow, or integrate **Google Play Billing** and **Apple In-App Purchase (StoreKit 2)** with server-side receipt verification before selling digital goods in-app. |

---

## 5. Merchant Account & Production Activation Checklist (Human Operator)

Do **not** enable live payments until every box below is complete:

- [ ] **Paystack Business Account (Live):** Registered Nigerian business entity, KYC/KYB approved, NGN payout bank account verified.
- [ ] **Paystack USD Enablement Decision:** Confirm Paystack international card & USD settlement approval (domiciliary bank account) — OR explicitly launch Cohort 1 as **NGN-only (`₦30,000`)** until USD settlement is approved.
- [ ] **Production Environment Variables (Vercel — Server-Only, Never Committed to Git):**
  - `PAYSTACK_SECRET_KEY` (`sk_test_...` for staging verification first; `sk_live_...` ONLY after sandbox E2E sign-off)
  - `SUPABASE_SERVICE_ROLE_KEY` (verified compatible with `supabaseAdmin`)
  - `CRON_SECRET` (random >= 32-byte secret for retention & reconciliation crons)
  - `VITE_PAYSTACK_PUBLIC_KEY` (optional — only needed if using Paystack Inline JS; not required for server-redirect `authorization_url`)
- [ ] **Paystack Webhook Endpoint Configured:**
  - Webhook URL: `https://www.justping.cv/app/api/webhooks/paystack`
  - Subscribed events: `charge.success`, `refund.processed`, `charge.dispute.create`, `charge.dispute.resolve`
- [ ] **Staging Sandbox E2E Verification (Test Cards Only):**
  - Successful NGN checkout -> webhook + verify callback idempotency (confirm 1 credit/pass only, never 2).
  - Duplicate webhook replay -> HTTP `200`, zero duplicate credit/entitlement.
  - Cancelled/abandoned checkout replay -> rejected cleanly.
  - Wrong-currency / underpaid payload simulation -> rejected cleanly.
  - Sandbox refund & dispute simulation -> entitlement/credit reversed cleanly and audit trail written.
- [ ] **Database Migrations Applied in Staging Then Production:** Migrations `0048`, `0049`, `0050`, plus Founding 10K migration verified against staging before production rollout.
- [ ] **Legal & Policy Pages Updated:** Refund/dispute policy, non-recurring Founding 10K pass terms (`2027-12-31`), unified support email (`support@justping.cv`), and accessible public website at `https://justping.cv`.
