# Paystack checkout and recurring memberships

## Scope and approval boundary

Complete **web-only** Credits top-ups and Builder Plus/Pro recurring payments within the existing balance, upgrades and Admin Economy screens. Preserve users, authentication, backend reference, storage, earned-credit features, public homepage and native/domain routing.

**Approval permits code preparation and isolated tests only:** no production deployment, live activation, reconnection, production migration or production data mutation. Preview and production share this Cloud database; migrations require separate authorization.

## Verified findings

Repository and read-only live database inspection confirm:

- The existing webhook verifies raw-body legacy HMAC-SHA512, then settles from event payload values. Initialization, transaction re-verification and recurring processing are absent. `/balance` creates an intent, not checkout; the payment helper contains localStorage fallback intents and public-key-based readiness.
- Live intent creation computes **₦25/DOT / $0.02/DOT**. These are legacy rates, **not approved DC package pricing**. Its references contain underscores, unlike the format supported by the integration guide.
- Settlement locks intents, enforces currency/minimum amount and rejects cancelled/failed intents. Exact amount/customer/metadata validation is needed. Reversal clamps balances to zero while recording a full deduction; partial refunds and spent credits require explicit accounting.
- RLS, owner reads and unique intent/ledger/receipt keys exist; authenticated direct inserts/updates to inspected payment/membership tables are disabled.
- Live metadata lists **₦3,000 Plus / ₦30,000 Pro**, but live redemption costs are **20 / 200 DOT**, versus **150 / 350** in fallback code. Purchased credits enter the same redeemable wallet: pricing/redemption alignment is a launch blocker.
- Credit subscription RPCs debit the wallet; local cancellation does not stop Paystack billing. Learn synchronization requires a user session and runs on demand, without a membership synchronization trigger. Its legacy fallback can revive access after canonical expiry/suspension.
- Admin Economy exists without payment reconciliation. Native detection/builds exist, but balance/upgrades lack explicit native fiat-purchase guards. Existing bearer attachment and CSRF protection in `src/start.ts` stay unchanged.
- No accessible Paystack connection exists; the secure names-only listing shows no Paystack API/signing secret. No `.env` or credential values were read; external-hosting credentials remain unverified.

## Implementation

### 1. Trusted, resumable checkout

Accept only SKU/plan slug, customer-scoped idempotency key and validated return origin. Authenticate server-side; derive credits, amount, currency, plan and customer identity from approved configuration and the account—not browser input. Unconfirmed packages stay disabled.

Reuse `dot_topup_intents`; add separate fiat membership orders. Snapshot terms, atomically claim initialization, generate valid immutable references and store checkout URL/access code/expiry. Reuse checkout on retries; recover ambiguous initialize timeouts by the same reference, not another charge.

Initialize Paystack server-side through the securely linked connector, which authenticates with the merchant secret key. Validate checkout destinations and allowed return origins using existing `/app` helpers. Replace localStorage payment fallbacks and public-key readiness with real unavailable/pending/server-readiness states. No client wallet mutation or auth/domain redirect changes.

### 2. One verified settlement path

Webhook, authenticated return-page verification and admin rechecks share a server-only verifier. Fetch Paystack's transaction and require `success`, exact reference/amount/currency, customer, mode and expected order/SKU/plan metadata. Unknown/mismatched payments never grant value.

Harden existing settlement to exact matching; persist verified transaction IDs and actual verification source. Commit deduplication, settlement and audit atomically: callback + webhook + recheck yields one credit/paid-period receipt. Preserve legacy references/receipts. Cancelled/failed intents never credit on replay; late real payments become refund/reconciliation cases.

### 3. Monthly memberships and Learn

Prepare versioned remote plan mappings from active metadata. **Pending human confirmation:** Plus **300,000 kobo/month**, Pro **3,000,000 kobo/month**, NGN. Validate remote price/currency/interval/mode, create each version once and never silently reprice subscribers. Recurring supports **Card and Nigerian Direct Debit only**, subject to account availability. [Paystack subscriptions](https://paystack.com/docs/payments/subscriptions/)

Initialize with the stored plan code. Add service-only atomic fiat settlement: verified payment → receipt → canonical membership → compatible legacy mirror → Learn synchronization, **without DOT debit**.

Handle `subscription.create`, `charge.success`, `invoice.payment_failed`, `invoice.update`, `subscription.not_renew`, `subscription.disable`, refund/dispute events. Re-fetch relevant resources; status/event bodies alone do not prove paid access. Resolve renewals through saved subscription/customer/plan mappings even without initial-order metadata.

Use verified billing-period dates, not blind 30-day extensions. Failure adds no paid period and preserves the period paid. Non-renewing cancellation retains access through that end date; disable/expiry stops future extension. Out-of-order events cannot resurrect expired access or shorten another valid period.

Cancel Paystack billing before local synchronization; preserve earned-DOT cancellation. Guard credit upgrade/subscribe paths against overwriting recurring/protected manual grants. Reject overlapping plan switches initially; no invented proration.

Extract an internal user-scoped Learn synchronization helper, retaining the authenticated wrapper. Call it atomically on settlement/expiry; canonical rows take precedence even when expired/suspended. Preserve independent grants, progress, assessments and certificates.

### 4. Webhooks, adjustments and admin

Add `/api/public/paystack-webhook`; retain the old receiver as a same-security compatibility wrapper. Existing generic API rewrites require no redesign.

Prefer **`Paystack-Signature`** with the provider-issued signing secret: raw bytes, signed timestamp/replay window, documented version/key-ID parsing, timing-safe comparison and rotation. Official documentation confirms the modern header and deprecated legacy support. Complete parsing/tolerance must be checked before implementation; direct fetch/browser access was blocked during review. [Current specification](https://paystack.com/docs/v2/developer-tools/integration/webhooks)

Legacy raw-body HMAC-SHA512 is transitional only when modern signature is absent and legacy support explicitly enabled; never fall back after an invalid modern signature. Legacy has no signed timestamp: replay protection relies on persistent deduplication/verified settlement, not a fabricated time check.

Bound/validate requests and store sanitized audit records without tokens or unnecessary PII. Acknowledge unknown events safely; retry transient failures without prematurely marking them processed.

Re-fetch refund/dispute state before adjustments. Separate dispute holds from completed refunds, deduplicate adjustments and track partial refunds/spent-credit shortfalls rather than fictitious deductions. Unresolved policy cases remain held for reconciliation; unverified resolutions never restore value. Preserve unrelated/manual access.

Add a narrow Payments tab to Admin Economy: bounded orders, verification history, refund/dispute state and audited Recheck actions. Use existing server-verified `economy.view` for reads and finance/owner authority for privileged rechecks; no role grants or refund-execution UI. Add bounded reconciliation/expiry processing and a secured scheduler endpoint, inactive until separately configured. Read-time expiry prevents scheduler outages extending access.

### 5. Web-only guard

Disable fiat checkout/external-browser purchase actions in Android/iOS wrappers and mobile builds; reject known native/mobile origins at initialization. Client platform flags are not an authorization boundary. Preserve native membership visibility and earned-DOT use; no native project/billing/deep-link changes.

## Exact proposed change set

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
- `docs/payments/paystack-forward-only.sql` — **unapplied SQL proposal**, tested in isolation.
- `src/test/paystack-checkout.test.ts`, `src/test/paystack-webhooks.test.ts`, `src/test/paystack-memberships.pg.test.ts`, `src/test/paystack-web-only.test.tsx`.

**Future migration:** `paystack_checkout_and_recurring_memberships`, currently following `0052`; exact generated filename/metadata/types only after separate database authorization. No historical migration edits/replay.

- New tables: `dot_credit_packages`, `paystack_membership_orders`, server-only `paystack_subscriptions`, `paystack_payment_events`.
- Add checkout/price snapshots to intents, provider-plan metadata to membership plans and fiat/provider fields to receipts. Explicit grants/RLS, ownership/status/date indexes and unique payment/period/event keys. Subscription tokens never enter owner-readable data.
- New RPCs: `create_dot_package_topup_intent`, `create_paystack_membership_order`, `claim_paystack_checkout_initialization`, `settle_paystack_membership_order`, `sync_learn_entitlements_for_user`, `apply_paystack_subscription_state`, `apply_paystack_payment_adjustment`, `expire_paystack_memberships`.
- Amend RPCs: `create_dot_topup_intent` (close legacy pricing bypass), `settle_dot_topup_intent`, `reverse_dot_topup_intent`, `sync_my_learn_entitlements`, `subscribe_with_dots`, `upgrade_account_with_dots`, `cancel_my_dot_subscription`. Preserve signatures through wrappers where possible.

## Human decisions and activation blockers

1. **DC packages:** approved SKUs/quantities/NGN totals/taxes; whether DC means existing spendable DOT; purchased-credit membership redemption rules. Neither legacy pricing nor live 20/200-DOT redemption is assumed approved.
2. **Recurring:** confirm Plus **₦3,000** / Pro **₦30,000 monthly**, NGN-only initially, tax-inclusive totals, cancellation at paid-period end and partial-refund/spent-credit policy. No parallel subscriptions/proration by default.
3. **Secure test account:** after approval, create a test-mode [Paystack connection](https://lovable.dev/connectors/paystack/connect?workspace=e6e00b683258b0875be3), then link through the supported flow. Verify currencies, recurring channels and invoice/dispute-read capabilities. The connector guide does not cover every dispute operation: unsupported verification remains a blocker, never a credential workaround.
4. **Signing secret:** obtain the provider-issued test secret in Paystack Developers → API configuration; save only through Project Settings → Secrets. Legacy compatibility may require a securely supplied merchant secret. Never request values in chat or generate placeholders.
5. **Isolated schema:** local SQL tests require no production changes. Real sandbox end-to-end verification needs a separately authorized isolated database/account setup. No migration tool call against the shared backend under this approval.

## Validation and delivery

Focused Vitest (maximum two workers) and isolated PostgreSQL tests: auth/cross-user denial; price/credit/SKU tampering; wrong currency, under/overpayment/customer/metadata; hostile return URLs; duplicate/timeout initialization; callback/webhook concurrency; cancelled replay; modern/legacy invalid signatures, rotation/replay; successful top-up; recurring activation/renewal/failure/cancel/disable/refund/dispute; partial/spent-credit holds; expiry/canonical precedence; protected grants; native checkout denial.

Run relevant existing payment/membership/routing regressions and focused lint; inspect diff/automatic preview diagnostics. Report actual platform build/typecheck results, never unrun checks. Verify authenticated wallet/receipt readback and membership/Learn access in an isolated sandbox when available; distinguish mocked/local tests from real provider tests and name blockers.

**Deliver code readiness and unapplied SQL separately from account activation:** exact files/results/preview, checkout closed until approved catalog/account/schema prerequisites are met. Nothing published or migrated to production.
