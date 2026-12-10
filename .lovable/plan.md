# Paystack checkout and recurring memberships

## Scope and approval boundary

Complete **web-only** DOT Credits top-ups and Builder Plus/Pro recurring payments, extending existing balance, upgrades and Admin Economy screens without redesigning them. Preserve users, authentication, backend reference, storage, earned-credit features, public homepage and native/domain routing.

**Approval permits code preparation and isolated tests only.** No production deployment, live activation, reconnection, production migration or production data mutation. This Cloud database serves preview and production; migration execution needs separate authorization and an isolated test environment first.

## Verified findings

Read-only repository/database inspection confirms:

- `src/routes/api/webhooks/paystack.ts` verifies raw-body HMAC-SHA512 with deprecated `x-paystack-signature`, then settles from event payload values. Checkout initialization, transaction re-verification and recurring handling are absent.
- `src/lib/payments/paystack.ts` contains browser quotes, public-key-based readiness and localStorage fallback intents. `/balance` creates an intent, not a payment.
- Live `create_dot_topup_intent` ignores client fiat amounts but hardcodes **₦25/DOT / $0.02/DOT**. These are legacy rates, **not approved DC package prices**. Its references contain underscores, unlike the format supported by the integration guide.
- Settlement locks intents, enforces currency/minimum amount and rejects cancelled/failed intents. Exact amount/customer/metadata checks are needed. Reversal clamps balances to zero while recording a full deduction; partial refunds and spent credits require explicit accounting.
- RLS, owner reads and unique intent/ledger/receipt keys exist; authenticated direct inserts/updates to inspected payment/membership tables are disabled.
- Live plan metadata lists **₦3,000 Plus / ₦30,000 Pro**, but live redemption costs are **20 / 200 DOT**, versus **150 / 350** in fallback code. Purchased credits enter the same redeemable wallet: pricing/redemption alignment is a launch blocker.
- `subscribe_with_dots` debits credits, so it cannot activate fiat subscriptions. Local cancellation does not stop Paystack billing.
- Learn synchronization is session-bound and on demand; inspected membership tables have no synchronization trigger. Its legacy fallback can revive access after canonical expiry/suspension.
- Admin Economy exists without a Payments/reconciliation tab. Native detection/builds exist; balance/upgrades lack an explicit native fiat-purchase guard. `src/start.ts` already supplies bearer attachment and CSRF protection; preserve it.
- No accessible Paystack connection exists. The names-only secret listing shows no Paystack API/signing secret. No `.env` or credential values were read; external-hosting credentials remain unverified.

## Build plan

### 1. Trusted, resumable checkout

- Accept only package SKU or membership slug, customer-scoped idempotency key and validated return origin. Derive credits, price, currency, plan and user/customer identity entirely on the server. Approved catalog only; unconfirmed packages remain disabled.
- Authenticate initialization/status/verification/cancellation through existing middleware; use strict bounded schemas and private/no-store responses.
- Reuse `dot_topup_intents`; create separate fiat membership orders. Snapshot trusted terms, add atomic initialization claims, valid immutable references, expiry and stored checkout URL/access code. Reuse checkout on retries; recover ambiguous initialize timeouts by the same reference, not another charge.
- Initialize Paystack server-side via the securely linked connector, which authenticates with the merchant secret key. Never expose credentials. Validate checkout destinations and use existing `/app` URL helpers/allowed origins without altering auth/domain redirects.
- Replace localStorage payment fallbacks with unavailable/pending states; report readiness from the server, not a browser public key. Redirect checkout needs no public key.

### 2. One verified settlement path

Webhook, authenticated return-page verification and admin reconciliation use one server-only verifier. Fetch the transaction and require `success`, exact reference/amount/currency, customer identity, mode and expected order/SKU/plan metadata. Unknown/mismatched records never grant value.

Harden existing top-up settlement to exact matching; store verified transaction ID and actual verification source. Commit deduplication, settlement and audit atomically. Concurrent callback/webhook/recheck yields one credit or paid-period receipt. Preserve legacy references and receipts; do not rewrite old orders. Cancelled/failed intents never credit on replay; late real payments become refund/reconciliation cases.

### 3. Recurring memberships and Learn

- Prepare versioned Paystack plan mappings from active metadata. **Proposed, pending confirmation:** Plus **300,000 kobo/month**, Pro **3,000,000 kobo/month**, NGN. Validate remote amount/currency/monthly interval/mode; create each version once and never silently reprice existing subscribers.
- Initialize with the stored plan code. Recurring support is **Card and Nigerian Direct Debit only**, subject to account availability; other one-time channels do not become recurring. [Paystack subscriptions](https://paystack.com/docs/payments/subscriptions/)
- Add service-only atomic fiat settlement: verified payment → receipt → canonical membership → compatible legacy mirror → Learn synchronization, **without DOT debit**.
- Handle `subscription.create`, `charge.success`, `invoice.payment_failed`, `invoice.update`, `subscription.not_renew`, `subscription.disable`, refund/dispute events. Re-fetch the relevant resources; event bodies/status alone are not proof of paid access. Resolve renewals through saved subscription/customer/plan mappings when initial-order metadata is absent.
- Use verified billing-period dates, not blind 30-day extensions. Failure adds no paid period and preserves the period already paid. Non-renewing cancellation retains access through its paid end; disable/expiry stops future extension. Out-of-order events cannot resurrect expired access or shorten another valid period.
- Cancel Paystack billing before synchronizing local recurring state. Preserve earned-DOT cancellation; guard existing credit upgrade/subscribe paths against overwriting recurring or protected manual grants. Reject overlapping plan switches initially; no invented proration.
- Extract a user-scoped internal Learn synchronization helper; retain the authenticated wrapper and call the helper atomically on settlement/expiry. Canonical rows take precedence even when expired/suspended. Preserve progress, assessments, certificates and independent grants.

### 4. Webhooks, adjustments and admin

- Add canonical `/api/public/paystack-webhook`; retain the old receiver as a same-security compatibility wrapper. Existing generic API rewrites need no redesign.
- Prefer **`Paystack-Signature`** with the provider-issued signing secret: raw bytes, signed timestamp/replay window, documented version/key-ID parsing, timing-safe comparisons and rotation. Official documentation confirms this header and deprecated legacy support. Complete parsing/tolerance must be checked before implementation; direct fetch/browser access was blocked during review. [Current webhook specification](https://paystack.com/docs/v2/developer-tools/integration/webhooks)
- Allow documented legacy HMAC-SHA512 only when modern signature is absent and transitional support is explicitly enabled; never fall back after an invalid modern signature. Legacy has no signed timestamp: persistent deduplication and verified settlement prevent value replay, not a fabricated time check.
- Bound body size; validate events; store minimal sanitized audit data without tokens/authorization details. Acknowledge unknown events safely and retry transient failures without prematurely marking them processed.
- Re-fetch refund/dispute state before economic changes. Separate dispute holds from completed refunds, deduplicate adjustments, track partial refunds and spent-credit shortfalls rather than fictitious deductions. Unresolved policy cases remain held for reconciliation; unverified resolutions never restore value. Preserve unrelated/manual access.
- Add a narrow Payments tab to Admin Economy: bounded pending/failed/paid orders, verification history, refund/dispute state and audited Recheck actions. Use existing server-verified `economy.view` for reads and finance/owner authority for privileged rechecks; no role grants or refund-execution UI.
- Add bounded reconciliation/expiry processing and a secured scheduler endpoint, inactive until separately configured. Expiry must also be enforced on reads so scheduler outages cannot extend access.

### 5. Native guard

Hide/disable fiat checkout and external-browser purchase actions in Android/iOS wrappers/mobile builds; reject known native/mobile origins at initialization. Client platform flags are not an authorization boundary. Preserve native membership visibility and earned-DOT use; do not modify native projects, billing SDKs or deep links.

## Exact proposed files and database changes

**Modify:**
- `src/lib/payments/paystack.ts`
- `src/routes/api/webhooks/paystack.ts`
- `src/routes/_authenticated/balance.tsx`
- `src/routes/_authenticated/upgrades.tsx`
- `src/lib/memberships.ts`
- `src/routes/admin.tsx`
- `docs/PAYMENT_READINESS_CHECKLIST.md`, `AGENTS.md`, `roadmap.md`

**Add:**
- `src/lib/payments/paystack.server.ts` — provider/signature/verification/reconciliation helpers.
- `src/lib/payments/paystack.functions.ts` — authenticated checkout, verify/status/cancel.
- `src/lib/payments/paystack.schemas.ts` — strict schemas/safe DTOs.
- `src/lib/payments/paystack-admin.functions.ts` and `src/components/admin/AdminPaymentsPanel.tsx`.
- `src/routes/api/public/paystack-webhook.ts` and `src/routes/api/public/paystack-reconcile.ts`.
- `src/routes/_authenticated/payments.return.tsx` — authenticated callback/readback, private metadata.
- `docs/payments/paystack-forward-only.sql` — **unapplied proposal**, tested in isolation.
- `src/test/paystack-checkout.test.ts`, `src/test/paystack-webhooks.test.ts`, `src/test/paystack-memberships.pg.test.ts`, `src/test/paystack-web-only.test.tsx`.

**Future migration:** `paystack_checkout_and_recurring_memberships`, currently following `0052`; exact generated filename/metadata/types only after separate database authorization. No historical migration edits/replay.

- New tables: `dot_credit_packages`, `paystack_membership_orders`, server-only `paystack_subscriptions`, `paystack_payment_events`.
- Add checkout/price snapshots to intents, provider-plan metadata to membership plans and fiat/provider fields to receipts. Explicit grants/RLS, indexed ownership/status/date queries and unique payment/period/event keys. Subscription tokens never enter owner-readable data.
- New RPCs: `create_dot_package_topup_intent`, `create_paystack_membership_order`, `claim_paystack_checkout_initialization`, `settle_paystack_membership_order`, `sync_learn_entitlements_for_user`, `apply_paystack_subscription_state`, `apply_paystack_payment_adjustment`, `expire_paystack_memberships`.
- Amend RPCs: `create_dot_topup_intent` (close legacy pricing bypass), `settle_dot_topup_intent`, `reverse_dot_topup_intent`, `sync_my_learn_entitlements`, `subscribe_with_dots`, `upgrade_account_with_dots`, `cancel_my_dot_subscription`. Preserve signatures through wrappers where possible.

## Human decisions and activation blockers

1. **DC pricing:** approved SKUs, quantities, NGN totals/tax treatment; whether DC means existing spendable DOT; purchased-credit redemption rules. Do not silently adopt legacy rates or live 20/200-DOT redemption.
2. **Monthly billing:** confirm Plus **₦3,000** / Pro **₦30,000**, NGN-only initially, tax-inclusive totals and cancellation at paid-period end. Confirm partial-refund/spent-credit policy; no proration/parallel subscriptions by default.
3. **Secure test account:** after approval, create a test-mode [Paystack connection](https://lovable.dev/connectors/paystack/connect?workspace=e6e00b683258b0875be3), then link through the supported flow. Verify currencies, recurring channels and invoice/dispute-read capabilities. The connector guide does not cover every dispute operation: unsupported verification is a blocker, not grounds for bypassing the connector with another credential.
4. **Signing secret:** obtain the provider-issued test secret in Paystack Developers → API configuration; save only through Project Settings → Secrets. Legacy compatibility may require an existing securely supplied merchant secret. Never request values in chat or generate placeholder credentials.
5. **Isolated schema:** local SQL tests are possible without production changes. Real sandbox end-to-end verification needs a separately authorized isolated database/account setup. No migration tool call against the shared backend under this approval.

## Tests and delivery

Run focused Vitest with at most two workers: auth/cross-user denial; price/credit/SKU tampering; wrong currency, under/overpayment and customer/metadata mismatch; hostile return URLs; duplicate/timeout initialization; callback/webhook concurrency; cancelled replay; modern/legacy invalid signatures, rotation/replay; successful top-up; recurring activation/renewal/failure/cancel/disable/refund/dispute; partial/spent-credit holds; expiry/canonical precedence; protected grants; native checkout denial.

Use isolated PostgreSQL tests for RLS/atomic settlement and relevant existing payment/membership/routing regressions; run focused lint and inspect diff/automatic preview diagnostics. Build/typecheck reports must reflect actual platform results. Verify authenticated wallet/receipt readback and membership/Learn access in a sandbox test account when prerequisites exist. Separate mocked/local checks from real provider tests and name unrun checks.

**Deliver code readiness and an unapplied schema proposal separately from account activation.** Return exact files, results and preview; checkout remains closed until approved catalog/account/schema prerequisites are met. No deployment, live activation or production migration.
