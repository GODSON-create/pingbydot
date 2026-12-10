# Paystack integration implementation plan

## Scope and approval

Complete web-only Credits and Plus/Pro recurring checkout in existing screens; preserve users, auth, backend/storage, earned-credit use, homepage and routing.

**Approval authorizes code preparation and isolated tests only.** No deployment, live activation, reconnection, production migration or production data mutation. Preview and production share this Cloud database; applying changes requires separate authorization.

## Verified findings

Verified: initialization/verify/recurring are absent; webhook trusts event amounts; localStorage intents exist. Live legacy pricing is **₦25/DOT / $0.02/DOT**. Plus/Pro redemption is **20/200 DOT** (fallback **150/350**), versus monthly references **₦3,000/₦30,000**. The shared wallet creates an unapproved-pricing blocker.

Settlement locks/idempotently checks currency/state but accepts overpayment. Reversal clamps spent balances while logging full deductions. RLS/owner reads/uniqueness exist; direct writes are blocked. Credit subscriptions debit wallets; cancellation is local. Learn sync is session-bound with unsafe legacy expiry fallback. Admin Economy lacks reconciliation; purchase screens lack native guards. Keep auth/CSRF.

No Paystack connection/API/signing secret is available here. No `.env`/credential values read; external-hosting configuration unverified.

## Implementation

### 1. Checkout and settlement

- Authenticate checkout/status/verify/cancel server-side. Accept only SKU/plan slug, scoped idempotency key and validated return origin; derive user, customer, credits, currency and total from trusted configuration. Unconfirmed SKUs remain disabled.
- Reuse top-up intents; add fiat membership orders with immutable price snapshots, valid references, initialization locks and saved checkout URLs/access codes. Resume retries and recover timeouts by the same reference; never double-charge.
- Initialize through the secure server-side connector; validate checkout/return URLs using existing `/app` helpers. Remove localStorage payments/public-key readiness; show real pending/unavailable states. Never mutate wallets client-side.
- Webhook, authenticated return page and admin reconciliation share one verifier: re-fetch transaction and require `success`, exact reference/amount/currency/customer/mode and expected order/SKU/plan metadata.
- Harden existing settlement to exact matching. Atomically deduplicate transaction/event IDs, settlement and audit so concurrent callback/webhook/recheck grants once. Preserve legacy references/receipts. Cancelled/failed replay never credits; late real payments require refund/reconciliation.

### 2. Recurring memberships and Learn

- Version remote plans: proposed **Plus 300,000 / Pro 3,000,000 kobo monthly, NGN**, pending confirmation. Validate terms/mode; create once, never silently reprice.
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
- `src/lib/payments/paystack.server.ts`
- `src/lib/payments/paystack.functions.ts`
- `src/lib/payments/paystack.schemas.ts`
- `src/lib/payments/paystack-admin.functions.ts`
- `src/components/admin/AdminPaymentsPanel.tsx`
- `src/routes/api/public/paystack-webhook.ts`
- `src/routes/api/public/paystack-reconcile.ts`
- `src/routes/_authenticated/payments.return.tsx`
- `docs/payments/paystack-forward-only.sql` — unapplied SQL proposal.
- `src/test/paystack-checkout.test.ts`, `src/test/paystack-webhooks.test.ts`, `src/test/paystack-memberships.pg.test.ts`, `src/test/paystack-web-only.test.tsx`.

**Future migration:** `paystack_checkout_and_recurring_memberships`, after `0052`; generated filename/types/metadata only with separate authorization. No history edits/replay.

- Add `dot_credit_packages`, `paystack_membership_orders`, server-only `paystack_subscriptions`, `paystack_payment_events`; checkout snapshots on intents, remote-plan metadata on plans, fiat/provider fields on receipts.
- Explicit grants/RLS, ownership/status/date indexes and unique payment/period/event keys. Subscription tokens stay outside owner-readable data.
- New RPCs: `create_dot_package_topup_intent`, `create_paystack_membership_order`, `claim_paystack_checkout_initialization`, `settle_paystack_membership_order`, `sync_learn_entitlements_for_user`, `apply_paystack_subscription_state`, `apply_paystack_payment_adjustment`, `expire_paystack_memberships`.
- Amend RPCs: `create_dot_topup_intent` (close legacy pricing bypass), `settle_dot_topup_intent`, `reverse_dot_topup_intent`, `sync_my_learn_entitlements`, `subscribe_with_dots`, `upgrade_account_with_dots`, `cancel_my_dot_subscription`. Preserve signatures through wrappers where possible.

## Human confirmations and activation blockers

1. **DC:** confirm SKUs/quantities/NGN totals/taxes, mapping to spendable DOT and membership redemption rules; legacy rates/20/200-DOT redemption are unapproved.
2. **Recurring:** confirm **₦3,000 Plus / ₦30,000 Pro monthly**, NGN-only, tax totals, paid-end cancellation and partial-refund/spent-credit policy. No proration/parallel plans.
3. **Secure test account:** after approval, create a test-mode [Paystack connection](https://lovable.dev/connectors/paystack/connect?workspace=e6e00b683258b0875be3), then link securely. Verify currency/recurring availability and invoice/dispute-read capability. Unsupported connector operations remain blockers, never reasons to bypass it with another credential.
4. **Signing secret:** obtain from Paystack Developers → API configuration; save only in Project Settings → Secrets. Legacy support may need a securely supplied merchant secret. No chat secrets/placeholders.
5. **Isolation:** real sandbox verification needs a separately authorized isolated database/account. Local tests require no production changes; no shared-backend migration is authorized.

## Validation and delivery

Vitest (two workers maximum) and isolated PostgreSQL tests: auth/tampering; currency/amount/customer/metadata mismatch; duplicate callback/webhook/initialization; cancelled replay; signature invalid/replay/rotation; successful top-up; recurring activation/renewal/failure/cancel/refund/dispute/expiry; protected grants; partial/spent-credit cases; native denial. Run existing payment/membership/routing regressions.

Run focused lint/diff checks and report automatic build/typecheck diagnostics. Verify authenticated wallet/receipt and membership/Learn readback in an isolated sandbox when available; distinguish mocked from provider checks and name unrun tests.

Deliver files/results/preview; distinguish **code readiness from activation**. Checkout stays closed pending prerequisites; nothing published/migrated to production.
