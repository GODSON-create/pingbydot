# Paystack integration implementation plan

## Scope and approval

Complete web-only Credits and Plus/Pro recurring checkout in existing screens; preserve users, auth, backend/storage, earned-credit use, homepage and routing.

**Approval authorizes code preparation and isolated tests only.** No deployment, live activation, reconnection, production migration or production data mutation. Preview and production share this Cloud database; applying changes requires separate authorization.

## Verified findings

Read-only code/database inspection confirms: checkout/transaction verification and recurring handling are absent; the webhook trusts signed event amounts; localStorage fallback intents exist. Live pricing is **₦25/DOT / $0.02/DOT**, not approved DC pricing. Live Plus/Pro redemption is **20/200 DOT**, versus fallback **150/350**, while monthly reference prices are **₦3,000/₦30,000**. Purchased credits share the redeemable wallet, creating a pricing blocker.

Existing settlement has locking/idempotency/currency/state safeguards, but accepts minimum rather than exact amounts. Reversal clamps spent balances while recording full deductions. Owner reads/RLS/uniqueness exist; direct authenticated payment writes are blocked. Credit subscriptions debit wallets; local cancellation does not stop Paystack. Learn synchronization is session-bound/on-demand and its legacy fallback can revive expired access. Admin Economy exists without payment reconciliation; balance/upgrades lack explicit native purchase guards. Existing auth/CSRF stays unchanged.

No accessible Paystack connection or listed Paystack API/signing secret exists. No `.env` or credential values were read; external-hosting credentials are unverified.

## Implementation

### 1. Checkout and settlement

- Authenticate checkout/status/verify/cancel server-side. Accept only SKU/plan slug, scoped idempotency key and validated return origin; derive user, customer, credits, currency and total from trusted configuration. Unconfirmed SKUs remain disabled.
- Reuse top-up intents; add fiat membership orders with immutable price snapshots, valid references, initialization locks and saved checkout URLs/access codes. Resume retries and recover timeouts by the same reference; never double-charge.
- Initialize through the secure server-side connector; validate checkout/return URLs using existing `/app` helpers. Remove localStorage payments/public-key readiness; show real pending/unavailable states. Never mutate wallets client-side.
- Webhook, authenticated return page and admin reconciliation share one verifier: re-fetch transaction and require `success`, exact reference/amount/currency/customer/mode and expected order/SKU/plan metadata.
- Harden existing settlement to exact matching. Atomically deduplicate transaction/event IDs, settlement and audit so concurrent callback/webhook/recheck grants once. Preserve legacy references/receipts. Cancelled/failed replay never credits; late real payments require refund/reconciliation.

### 2. Recurring memberships and Learn

- Version remote plan mappings from active metadata. Pending confirmation: **Plus 300,000 kobo/month; Pro 3,000,000 kobo/month; NGN**. Validate remote amount/currency/monthly interval/mode, create versions once and never silently reprice subscribers.
- Initialize with stored plan code. Recurring supports **Card and Nigerian Direct Debit only**, subject to account availability. [Provider documentation](https://paystack.com/docs/payments/subscriptions/)
- Add service-only atomic fiat settlement: verified payment → receipt → canonical membership → legacy compatibility mirror → Learn synchronization, **without DOT debit**.
- Handle `subscription.create`, `charge.success`, `invoice.payment_failed`, `invoice.update`, `subscription.not_renew`, `subscription.disable`, refund/dispute events; re-fetch relevant resources. Resolve renewals through stored subscription/customer/plan mappings even without initial-order metadata.
- Grant only verified paid periods, not status alone or blind 30-day extensions. Failure adds no period and preserves paid access. Non-renewing cancellation retains access until paid end; disable/expiry stops extension. Delayed events cannot resurrect expired access or shorten another valid period.
- Cancel Paystack billing before local synchronization; preserve earned-DOT cancellation. Guard credit upgrade/subscribe paths against overwriting recurring/protected manual grants. Reject overlapping plan switches initially; no invented proration.
- Extract internal user-scoped Learn synchronization, retain authenticated wrapper and call atomically on settlement/expiry. Canonical rows take precedence even when expired/suspended. Preserve independent grants, progress, assessments and certificates.

### 3. Webhook security, adjustments and admin

- Add `/api/public/paystack-webhook`; retain old receiver as a same-security compatibility wrapper. Existing API rewrites need no redesign.
- Prefer **Paystack-Signature** with provider-issued signing secret: raw bytes, signed timestamp/replay window, documented version/key-ID parsing, timing-safe comparisons and rotation. Current official documentation confirms modern/legacy headers; full parsing/tolerance must be rechecked before coding because direct document access was blocked during review. [Current specification](https://paystack.com/docs/v2/developer-tools/integration/webhooks)
- Legacy HMAC-SHA512 is transitional only when modern header is absent and explicitly enabled; never fall back after invalid modern signatures. Legacy has no signed timestamp: persistent deduplication/verified settlement provide replay safety instead.
- Bound/validate bodies; keep sanitized audit records without tokens/unnecessary PII. Acknowledge unknown events safely; retry transient failures without prematurely marking them processed.
- Re-fetch refund/dispute state before adjustments. Separate dispute holds from completed refunds, deduplicate adjustments, record partial refunds/spent-credit shortfalls and preserve unrelated/manual access. Unresolved policy cases remain held for reconciliation; unverified resolutions never restore value.
- Add a Payments tab with paginated orders/history/adjustments and audited Recheck; server-check `economy.view` for reads and finance/owner authority for rechecks. No role grants/refund-execution UI.
- Add bounded reconciliation/expiry processing and a secured scheduler endpoint, inactive until separately configured. Read-time expiry prevents scheduler outages extending access.

### 4. Web-only compliance

Disable fiat purchases/external-browser checkout in native/mobile builds and reject known native origins. Client platform flags are not an authorization boundary. Preserve earned-DOT use/membership visibility; no native billing/deep-link changes.

## Exact proposed changes

**Modify:**
- `src/lib/payments/paystack.ts`
- `src/routes/api/webhooks/paystack.ts`
- `src/routes/_authenticated/balance.tsx`
- `src/routes/_authenticated/upgrades.tsx`
- `src/lib/memberships.ts`
- `src/routes/admin.tsx`
- `docs/PAYMENT_READINESS_CHECKLIST.md`, `AGENTS.md`, `roadmap.md`

**Add:**
- `src/lib/payments/paystack.server.ts` — provider/signature/verification/reconciliation.
- `src/lib/payments/paystack.functions.ts` — authenticated checkout/status/verify/cancel.
- `src/lib/payments/paystack.schemas.ts` — strict schemas/safe DTOs.
- `src/lib/payments/paystack-admin.functions.ts`
- `src/components/admin/AdminPaymentsPanel.tsx`
- `src/routes/api/public/paystack-webhook.ts`
- `src/routes/api/public/paystack-reconcile.ts`
- `src/routes/_authenticated/payments.return.tsx` — authenticated callback/readback, private metadata.
- `docs/payments/paystack-forward-only.sql` — **unapplied proposal**, isolated tests only.
- `src/test/paystack-checkout.test.ts`, `src/test/paystack-webhooks.test.ts`, `src/test/paystack-memberships.pg.test.ts`, `src/test/paystack-web-only.test.tsx`.

**Future migration:** `paystack_checkout_and_recurring_memberships`, following current `0052`; generated filename/metadata/types only after separate database authorization. No historical edits/replay.

- Add `dot_credit_packages`, `paystack_membership_orders`, server-only `paystack_subscriptions`, `paystack_payment_events`; checkout snapshots on intents, remote-plan metadata on plans, fiat/provider fields on receipts.
- Explicit grants/RLS, ownership/status/date indexes and unique payment/period/event keys. Subscription tokens stay outside owner-readable data.
- New RPCs: `create_dot_package_topup_intent`, `create_paystack_membership_order`, `claim_paystack_checkout_initialization`, `settle_paystack_membership_order`, `sync_learn_entitlements_for_user`, `apply_paystack_subscription_state`, `apply_paystack_payment_adjustment`, `expire_paystack_memberships`.
- Amend RPCs: `create_dot_topup_intent` (close legacy pricing bypass), `settle_dot_topup_intent`, `reverse_dot_topup_intent`, `sync_my_learn_entitlements`, `subscribe_with_dots`, `upgrade_account_with_dots`, `cancel_my_dot_subscription`. Preserve signatures through wrappers where possible.

## Human confirmations and activation blockers

1. **DC pricing:** approved SKUs/quantities/NGN totals/taxes; whether DC means existing spendable DOT; purchased-credit membership redemption rules. Legacy rates/live 20/200-DOT redemption are not assumed approved.
2. **Monthly recurring:** confirm **₦3,000 Plus / ₦30,000 Pro**, NGN-only initially, tax-inclusive totals, paid-period-end cancellation and partial-refund/spent-credit policy. No parallel subscriptions/proration by default.
3. **Secure test account:** after approval, create a test-mode [Paystack connection](https://lovable.dev/connectors/paystack/connect?workspace=e6e00b683258b0875be3), then link securely. Verify currency/recurring availability and invoice/dispute-read capability. Unsupported connector operations remain blockers, never reasons to bypass it with another credential.
4. **Signing secret:** obtain from Paystack Developers → API configuration; save only in Project Settings → Secrets. Legacy support may need a securely supplied merchant secret. No chat secrets/placeholders.
5. **Isolation:** real sandbox verification needs a separately authorized isolated database/account. Local tests require no production changes; no shared-backend migration is authorized.

## Validation and delivery

Vitest (two workers maximum) and isolated PostgreSQL tests: auth/tampering; currency/amount/customer/metadata mismatch; duplicate callback/webhook/initialization; cancelled replay; signature invalid/replay/rotation; successful top-up; recurring activation/renewal/failure/cancel/refund/dispute/expiry; protected grants; partial/spent-credit cases; native denial. Run existing payment/membership/routing regressions.

Run focused lint/diff checks and report automatic build/typecheck diagnostics. Verify authenticated wallet/receipt and membership/Learn readback in an isolated sandbox when available; distinguish mocked from provider checks and name unrun tests.

Deliver exact files/results/preview and **code readiness separately from account activation**. Checkout stays closed until approved pricing/account/schema prerequisites are met; no production publication or migration.
