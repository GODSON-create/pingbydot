# Paystack checkout and recurring memberships

## Scope and safety

Complete web-only DOT Credits top-ups and Builder Plus/Pro recurring payments, extending the existing wallet, membership and Admin Economy screens without redesigning them. Preserve users, email/password and Google auth, production backend reference, storage, earned-credit features, public homepage, native deep links and domain routing. No production deployment, live-mode activation, backend reconnection, production migration or production data mutation is authorized by this plan. Plan approval permits code preparation and isolated tests, not those production actions.

## Verified current state

Repository files and read-only live database queries confirm:

- `src/routes/api/webhooks/paystack.ts` verifies raw-body HMAC-SHA512 using deprecated `x-paystack-signature`, then settles from webhook payload values. It does not re-fetch the transaction, initialize checkout or handle recurring memberships.
- `src/lib/payments/paystack.ts` contains browser quotes, provider status based on a public key, and localStorage fallback intents. The `/balance` screen creates an intent, not a payment.
- Live `create_dot_topup_intent` ignores client fiat amounts but hardcodes **₦25/DOT and $0.02/DOT**; these are legacy values, not approved DC package pricing. Its generated reference contains an underscore, unlike the supported reference format in the integration guide.
- Live settlement locks intents, enforces currency and minimum amount, rejects cancelled/failed intents, and is idempotent for settled intents. Exact amount, customer and metadata verification must be added. The reversal RPC clamps balances to zero and records a full reversal; spent credits and partial refunds need explicit handling.
- Existing wallet and receipt uniqueness safeguards, RLS and owner reads are present. Authenticated direct inserts/updates to intents and membership tables are disabled.
- Live membership metadata contains reference prices **₦3,000 Plus / ₦30,000 Pro**. Live credit redemption prices are **20 / 200 DOT**, while fallback code uses **150 / 350 DOT**. Purchased credits enter the same wallet used by `subscribe_with_dots`; cheaper membership redemption is therefore a launch blocker, not just a display discrepancy.
- `subscribe_with_dots` debits the wallet; it cannot be used for fiat recurring activation. `cancel_my_dot_subscription` changes local access but does not cancel Paystack billing.
- `sync_my_learn_entitlements()` requires the current user's session and performs synchronization on demand. No synchronization trigger exists on the inspected membership tables. Its legacy fallback can revive access after canonical expiry/suspension and must be corrected as part of reliable payment expiry.
- `/admin` already has Economy plans, memberships/grants and boosts, but no payment/reconciliation panel. `src/start.ts` already supplies bearer attachment and server-function CSRF protection; retain it unchanged.
- Native detection and a dedicated mobile build exist. The readiness document requires web-only checkout, but the inspected balance/upgrades files have no explicit native purchase guard.
- No accessible Paystack connector exists. The secure names-only listing contains no Paystack API or webhook signing secret; no credential values or `.env` files were read. External hosting credentials were not inspected.

## Implementation

### 1. Trusted catalog and resumable checkout

- Select packages by SKU only; derive credit quantity, price, currency and availability from an approved server/database catalog. Never accept client `amount`, credits, currency, `user_id` or plan price as authoritative. Ship unapproved packages disabled, with no invented prices.
- Authenticate initialization and status/verify calls with the existing server middleware; obtain customer identity/email from the authenticated account. Use bounded strict schemas and private/no-store responses.
- Reuse `dot_topup_intents` for top-ups. Create separate membership orders only for fiat memberships; snapshot trusted terms on each order. Add customer-scoped idempotency keys, an atomic initialization claim, valid immutable references, expiry and saved `authorization_url`/`access_code`.
- Initialize Paystack server-side through the securely linked connector, which authenticates with the merchant's secret key; never ship that key to the browser. Reuse an existing checkout on retries. Recover ambiguous initialize timeouts by the same reference rather than creating a second charge.
- Validate return origins against the app's allowed hosts and use existing `/app` URL helpers. Validate Paystack checkout destinations before redirecting. Do not alter auth callbacks or domain redirects.
- Replace localStorage payment fallbacks with explicit unavailable/pending states. Remove public-key-based readiness claims: redirect checkout does not require a public key.

### 2. One verified settlement path

- Webhook, authenticated return-page verification and admin reconciliation call one server-only verifier.
- Fetch Paystack's transaction and require `success`, exact reference, integer amount equal to the immutable expected total, currency, customer identity, mode, and expected order/SKU/plan metadata. Unknown or mismatched records never grant value.
- Settle top-ups through the existing RPC, hardened to exact matching; store verified transaction IDs and actual verification source. Preserve existing references/receipts and explicitly handle legacy intents rather than rewriting them.
- Persist event/transaction deduplication and settlement/audit changes atomically. Concurrent webhook + callback + reconciliation must yield one wallet credit or one paid-period receipt.
- A cancelled or failed intent never credits on replay. A late real payment becomes a reconciliation/refund case, not lost money or an automatic new order.

### 3. Monthly memberships and Ping Learn

- Prepare versioned Paystack plan mappings from active membership metadata. Proposed monthly amounts, pending confirmation: **Plus 300,000 kobo; Pro 3,000,000 kobo; NGN**. Validate remote amount, currency, monthly interval and test/live mode; create each version once and do not silently reprice existing subscribers.
- Start subscriptions by passing the stored plan code to transaction initialization. Paystack supports recurring **Card and Nigerian Direct Debit only**; other one-time channels do not become recurring subscriptions. Account availability must be confirmed. [Paystack subscriptions](https://paystack.com/docs/payments/subscriptions/)
- Add a service-role-only atomic fiat membership settlement RPC: verified order/payment → paid-period receipt → canonical `subscription_entitlements` → compatible legacy mirror → Learn synchronization, with **no DOT debit**.
- Process `subscription.create`, `charge.success`, `invoice.payment_failed`, `invoice.update`, `subscription.not_renew`, `subscription.disable`, refunds and disputes. Re-fetch the subscription/invoice/transaction as appropriate; event bodies are hints, not proof of paid access. Resolve renewals by saved subscription/customer/plan mappings even when original order metadata is absent.
- Use verified billing-period dates, not a blind 30-day extension or subscription status alone. Failure adds no new period and does not revoke an already paid period. Non-renewing cancellation keeps access until that period's end; disable/expiry stops future extension. Delayed/out-of-order events cannot shorten valid paid access or resurrect expired access.
- Route cancellation for Paystack-backed memberships through verified Paystack cancellation, then synchronize locally. Keep earned-DOT cancellation unchanged for non-Paystack memberships; guard existing credit subscribe/upgrade paths against overwriting an active recurring or protected manual entitlement.
- Refactor Learn synchronization into a shared internal user-scoped helper plus the existing authenticated wrapper; call it in the same settlement/expiry transaction. Retain progress, assessments and certificates. Canonical membership rows take precedence even when expired/suspended.
- Preserve independent/manual grants on refund, downgrade and expiry. Reject overlapping plan switches initially rather than inventing proration or double-billing rules.

### 4. Webhooks, refunds and reconciliation

- Add canonical `/api/public/paystack-webhook` for external deliveries, retaining the existing receiver as a compatibility wrapper with identical security. Generic API rewrites already exist; no domain/routing redesign is planned.
- Prefer **`Paystack-Signature`** with the provider-issued signing secret: verify raw bytes, timestamp, documented version/key-ID format and timing-safe HMAC comparisons; enforce the documented replay window and support rotation. The current official documentation confirms this header and deprecates `X-Paystack-Signature`. Exact parsing/tolerance will be checked against the complete provider specification before coding; direct document fetch/browser access was blocked during this review. [Current webhook documentation](https://paystack.com/docs/v2/developer-tools/integration/webhooks)
- Legacy raw-body HMAC-SHA512 is a documented transitional option only when the modern signature is absent and legacy support is explicitly enabled. Never fall back after an invalid modern signature. Legacy signatures have no signed timestamp, so replay safety there relies on persistent deduplication and verified settlement—not a fabricated timestamp check.
- Bound body size, validate event schemas and persist minimal sanitized audit records without tokens, authorization details or unnecessary PII. Acknowledge unknown events/references safely; retry transient verification failures without marking them processed prematurely.
- Re-fetch refund/dispute state before economic changes. Separate dispute holds from completed refunds; avoid reversing twice or treating every dispute as a final loss. Track partial refunds and spent-credit shortfalls explicitly rather than logging deductions that did not occur. Unresolved partial/spent-credit cases remain held for reconciliation until their approved policy is defined. Never restore value from an unverified resolution event.
- Add a small Payments tab to Admin Economy: bounded pending/failed/paid orders, verification history, refund/dispute state and audited “Recheck” actions. Existing server-verified `economy.view` controls visibility; privileged rechecks require existing finance/owner authority. No new role grants or refund-execution UI.
- Provide a bounded reconciliation/expiry function; expose any scheduler route with verified scheduler authorization, disabled until separately configured. Expiry must also be enforced on reads, so scheduler outages cannot extend access.

### 5. Web-only controls

- Hide/disable fiat purchase controls in Android/iOS wrappers and mobile builds, including redirects/external-browser purchase actions. Reject known native/mobile origins at initialization; do not treat a client platform flag as a security boundary.
- Preserve membership visibility and existing earned-DOT usage on native. Do not add native billing, deep links or native project changes.

## Exact proposed change set

**Modify:**
- `src/lib/payments/paystack.ts` — remove payment localStorage fallbacks; client-safe catalog/status and checkout hooks.
- `src/routes/api/webhooks/paystack.ts` — compatibility wrapper.
- `src/routes/_authenticated/balance.tsx` — package checkout, resume/status and native purchase gate.
- `src/routes/_authenticated/upgrades.tsx` — recurring checkout/cancellation and native purchase gate.
- `src/lib/memberships.ts` — distinguish fiat recurring from earned-DOT membership actions.
- `src/routes/admin.tsx` — Payments tab only.
- `docs/PAYMENT_READINESS_CHECKLIST.md`, `AGENTS.md`, `roadmap.md` — readiness, architecture and scoped tasks.

**Add:**
- `src/lib/payments/paystack.server.ts` — provider calls, signatures, verification and reconciliation.
- `src/lib/payments/paystack.functions.ts` — authenticated checkout, verify/status and cancellation.
- `src/lib/payments/paystack.schemas.ts` — strict request/provider schemas and safe DTOs.
- `src/lib/payments/paystack-admin.functions.ts` — server-authorized payment listing/rechecks.
- `src/components/admin/AdminPaymentsPanel.tsx`.
- `src/routes/api/public/paystack-webhook.ts`.
- `src/routes/api/public/paystack-reconcile.ts` — secured, inactive until approved scheduler setup.
- `src/routes/_authenticated/payments.return.tsx` — authenticated callback page; reverify on server, then display/read back the result.
- `docs/payments/paystack-forward-only.sql` — **unapplied SQL proposal** used in isolated database tests.
- `src/test/paystack-checkout.test.ts`, `src/test/paystack-webhooks.test.ts`, `src/test/paystack-memberships.pg.test.ts`, `src/test/paystack-web-only.test.tsx`.

**Forward-only schema proposal:** `paystack_checkout_and_recurring_memberships` (next migration currently follows `0052`; generated filename/metadata/types only after separate database authorization). No historical migration edits or replay.
- Add trusted `dot_credit_packages`, `paystack_membership_orders`, server-only `paystack_subscriptions`, and `paystack_payment_events`; add checkout/price snapshot fields to existing intents, provider plan metadata to membership plans, and fiat/provider fields to existing receipts.
- New RPCs: `create_dot_package_topup_intent`, `create_paystack_membership_order`, `claim_paystack_checkout_initialization`, `settle_paystack_membership_order`, `sync_learn_entitlements_for_user`, `apply_paystack_subscription_state`, `apply_paystack_payment_adjustment`, `expire_paystack_memberships`.
- Amend: `create_dot_topup_intent` (close legacy pricing bypass), `settle_dot_topup_intent`, `reverse_dot_topup_intent`, `sync_my_learn_entitlements`, `subscribe_with_dots`, `upgrade_account_with_dots`, `cancel_my_dot_subscription` (protect recurring state). Preserve signatures where possible with wrappers.
- Explicit grants, RLS, owner-scoped reads, service-only provider secrets, indexed ownership/status/date queries and unique payment/period/event keys. No new profile table, auth schema changes or exposed subscription email tokens.

## Human confirmations and activation blockers

1. **Final DC packages:** SKU, credit quantity, NGN total, tax treatment and whether DC means the existing spendable DOT balance. Confirm purchased-credit membership redemption rules; legacy rates and live 20/200-DOT redemption cannot be silently adopted.
2. **Recurring confirmation:** monthly Plus **₦3,000** and Pro **₦30,000**, NGN-only initially, cancellation at paid-period end; confirm tax-inclusive totals and refund/partial-refund/spent-credit policy. No proration or parallel subscriptions by default.
3. **Secure account setup:** after plan approval, create a test-mode [Paystack connection](https://lovable.dev/connectors/paystack/connect?workspace=e6e00b683258b0875be3), then link it through the supported flow. No connection changes occur now. Verify account currency, recurring-channel availability and invoice/dispute read capabilities before promising full lifecycle support. The connector guide does not cover every dispute operation; if required verification is unsupported, report the blocker rather than bypassing it with another credential.
4. **Webhook signing:** obtain the provider-issued test signing secret in Paystack Developers → API configuration; save it only through Project Settings → Secrets. Legacy verification may need an existing securely supplied merchant secret; never request any value in chat. No secret is generated as a placeholder.
5. **Isolated database:** this Cloud backend is shared by preview and production. Test the proposed SQL in PGlite/an explicitly isolated environment; do not call the migration tool against this shared backend under this approval. Real end-to-end sandbox payments require separately authorized isolated schema and test account setup.

## Validation and acceptance

Run focused Vitest tests with at most two workers: auth/cross-user denial; amount/credit/SKU tampering; invalid references and hostile return URLs; duplicate initialization and ambiguous timeout recovery; webhook/callback concurrency; wrong currency, under/overpayment and customer/metadata mismatch; cancelled intent replay; modern/legacy signatures, rotation and replay; one successful top-up; recurring activation/renewal/failure/cancel/disable/refund/dispute; partial/spent-credit holds; expiry and canonical-vs-legacy access; protected grants; native purchase denial.

Use isolated PostgreSQL tests for atomic writes, RLS and concurrent/idempotent settlement. Run relevant existing payment/membership/routing tests and focused lint; inspect diff and preview diagnostics. Build/typecheck results come from the platform's automatic checks, not an unrun claim. Verify the authenticated return flow, wallet/receipt readback, recurring entitlement and Learn access in a test account when sandbox prerequisites exist. Report mocked/local checks separately from real provider tests, and report every unavailable check explicitly.

**Delivery:** reviewed code and unapplied schema proposal, test results and preview, with checkout closed until approved catalog/account/schema prerequisites are satisfied. No deployment, live activation or production migration.
