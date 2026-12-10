import { z } from "zod";
import { assertMatchingTransaction, callbackUrl, eventSchema, orderSchema, safeAuthorizationUrl, subscriptionSchema, transactionSchema, verifiedPeriodEnd, type CheckoutInput, type PaymentOrder } from "./paystack.schemas";

type Result = { data: unknown; error: { message: string } | null };
export interface PaymentQuery extends PromiseLike<Result> {
  select(columns?: string): PaymentQuery; eq(key: string, value: unknown): PaymentQuery;
  in(key: string, values: unknown[]): PaymentQuery; order(key: string, options?: { ascending: boolean }): PaymentQuery;
  range(start: number, end: number): PaymentQuery; limit(count: number): PaymentQuery;
  maybeSingle(): PaymentQuery;
}
export interface PaymentDatabase { from(table: string): PaymentQuery; rpc(name: string, args?: Record<string, unknown>): PromiseLike<Result>; }
export type PaystackProvider = (path: string, body?: Record<string, unknown>) => Promise<unknown>;
export function paymentDb(db: unknown): PaymentDatabase { return db as PaymentDatabase; }
export async function rpc(db: PaymentDatabase, name: string, args: Record<string, unknown> = {}): Promise<unknown> {
  const result = await db.rpc(name, args); if (result.error) throw new Error(result.error.message); return result.data;
}
export async function paystack(path: string, body?: Record<string, unknown>): Promise<unknown> {
  const key = process.env["PAYSTACK_CONNECTION_KEY"]; const auth = process.env["LOVABLE_API_KEY"];
  if (!key || !auth) throw new Error("Paystack test connection is unavailable.");
  const response = await fetch(`https://connector-gateway.lovable.dev/paystack/${path}`, {
    method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${auth}`, "X-Connection-Api-Key": key, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) { const text = await response.text(); console.error("Paystack request failed", response.status, text.slice(0, 500)); throw new Error(`Payment provider request failed (${response.status}).`); }
  const payload = z.object({ status: z.boolean(), message: z.string().optional(), data: z.unknown() }).parse(await response.json());
  if (!payload.status) throw new Error("Payment provider rejected the request."); return payload.data;
}
export async function getPaymentReadiness(db: PaymentDatabase) {
  const result = await db.from("dot_credit_packages").select("sku,credits,amount_minor,currency").eq("is_active", true).order("amount_minor", { ascending: true }).limit(20);
  const plans = await db.from("membership_plans").select("slug,name,paystack_amount_minor,paystack_plan_code").eq("paystack_checkout_enabled", true).limit(2);
  const schemaReady = !result.error && !plans.error;
  return { mode: "test" as const, schemaReady, connected: Boolean(process.env["PAYSTACK_CONNECTION_KEY"]),
    enabled: schemaReady && process.env["PAYSTACK_CHECKOUT_ENABLED"] === "test" && Boolean(process.env["PAYSTACK_WEBHOOK_SIGNING_SECRET"]),
    packages: result.error ? [] : z.array(z.object({ sku: z.string(), credits: z.number(), amount_minor: z.number(), currency: z.literal("NGN") })).parse(result.data ?? []),
    plans: plans.error ? [] : z.array(z.object({ slug: z.enum(["plus", "pro"]), name: z.string(), paystack_amount_minor: z.number().positive(), paystack_plan_code: z.string() })).parse(plans.data ?? []),
    message: schemaReady ? "Test checkout requires approved pricing and webhook activation." : "Checkout is unavailable until the isolated payment setup is approved.",
  };
}
export async function loadPaymentOrder(db: PaymentDatabase, reference: string): Promise<PaymentOrder | null> {
  for (const table of ["dot_topup_intents", "paystack_membership_orders"]) {
    const result = await db.from(table).select("*").eq("provider_reference", reference).maybeSingle();
    if (result.error) throw new Error("Payment records are unavailable.");
    if (result.data) return orderSchema.parse(result.data);
  }
  return null;
}
export async function initializeCheckout(userDb: PaymentDatabase, adminDb: PaymentDatabase, input: CheckoutInput, email: string, provider: PaystackProvider = paystack, projectId = "") {
  const returnUrl = callbackUrl(input.origin, projectId);
  const readiness = await getPaymentReadiness(userDb);
  if (!readiness.enabled) throw new Error(readiness.message);
  const order = orderSchema.parse(await rpc(userDb, input.kind === "credits" ? "create_dot_package_topup_intent" : "create_paystack_membership_order", { p_sku: input.sku, p_idempotency_key: input.idempotencyKey, p_customer_email: email }));
  if (order.status !== "pending" && order.status !== "awaiting_verification") throw new Error("This order is closed.");
  if (order.authorization_url) return { authorizationUrl: safeAuthorizationUrl(order.authorization_url), reference: order.provider_reference };
  if (Date.parse(order.expires_at) <= Date.now()) throw new Error("Checkout has expired.");
  const claimed = await rpc(adminDb, "claim_paystack_checkout_initialization", { p_reference: order.provider_reference });
  if (claimed !== true) throw new Error("Checkout is being prepared. Recheck this payment before retrying.");
  // A saved reference is immutable. Timeout/duplicate-reference recovery goes through verification, never another reference.
  const data = z.object({ authorization_url: z.string(), access_code: z.string(), reference: z.string() }).parse(await provider("transaction/initialize", {
    email: order.customer_email, amount: order.fiat_amount_minor, currency: order.fiat_currency, reference: order.provider_reference,
    callback_url: returnUrl, metadata: { order_id: order.id, sku: order.sku, kind: input.kind },
    ...(order.provider_plan_code ? { plan: order.provider_plan_code, channels: ["card", "direct_debit"] } : {}),
  }));
  if (data.reference !== order.provider_reference) throw new Error("Unexpected checkout reference.");
  const url = safeAuthorizationUrl(data.authorization_url);
  await rpc(adminDb, "save_paystack_checkout", { p_reference: data.reference, p_url: url, p_access_code: data.access_code });
  return { authorizationUrl: url, reference: data.reference };
}
export async function verifyAndSettle(db: PaymentDatabase, reference: string, provider: PaystackProvider = paystack) {
  const order = await loadPaymentOrder(db, reference);
  if (!order) return { status: "unknown" as const };
  const tx = transactionSchema.parse(await provider(`transaction/verify/${encodeURIComponent(reference)}`));
  if (tx.status !== "success") return { status: "pending" as const };
  assertMatchingTransaction(order, tx);
  if (order.plan_slug) {
    const record = await db.from("paystack_subscriptions").select("subscription_code").eq("user_id", order.user_id).eq("plan_code", order.provider_plan_code).maybeSingle();
    const parsed = z.object({ subscription_code: z.string() }).safeParse(record.data);
    if (!parsed.success) return { status: "awaiting_subscription" as const };
    const sub = subscriptionSchema.parse(await provider(`subscription/${encodeURIComponent(parsed.data.subscription_code)}`));
    if (sub.customer.email.toLowerCase() !== order.customer_email.toLowerCase() || sub.customer.customer_code !== tx.customer.customer_code || sub.plan.plan_code !== order.provider_plan_code || sub.plan.amount !== order.fiat_amount_minor || sub.plan.currency !== order.fiat_currency) throw new Error("Subscription does not match payment.");
    const end = verifiedPeriodEnd(tx, sub);
    await rpc(db, "settle_paystack_membership_order", { p_reference: reference, p_transaction_id: String(tx.id), p_period_start: tx.paid_at, p_period_end: end, p_subscription_code: sub.subscription_code });
  } else {
    await rpc(db, "settle_verified_dot_payment", { p_reference: reference, p_transaction_id: String(tx.id), p_amount: tx.amount, p_currency: tx.currency });
  }
  return { status: "settled" as const };
}
async function hmac(raw: Uint8Array, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, Uint8Array.from(raw));
  return Array.from(new Uint8Array(sig), b => b.toString(16).padStart(2, "0")).join("");
}
function timingEqual(a: string, b: string): boolean { if (a.length !== b.length) return false; let diff = 0; for (let i=0;i<a.length;i++) diff |= a.charCodeAt(i)^b.charCodeAt(i); return diff === 0; }
export async function verifyWebhookSignature(raw: Uint8Array, headers: Headers, secrets: { current?: string; previous?: string; legacy?: string; allowLegacy?: boolean }, now = Date.now()): Promise<boolean> {
  const modern = headers.get("Paystack-Signature")?.trim();
  if (modern) {
    if (modern.length > 4096) return false;
    const parts = modern.split(",").map(p=>p.trim()); const timestamps = parts.filter(p=>p.startsWith("t="));
    const ts = timestamps[0]?.slice(2) ?? "";
    if (timestamps.length !== 1 || !/^\d{10}$/.test(ts) || Math.abs(now / 1000 - Number(ts)) > 300) return false;
    const signatures = parts.filter(p=>p.startsWith("v1=")).map(p=>p.slice(3)).filter(s=>/^whk_[A-Za-z0-9]+:[a-f0-9]{128}$/.test(s)).map(s=>s.slice(s.indexOf(":")+1));
    if (!signatures.length) return false;
    const prefix = new TextEncoder().encode(`${ts}.`); const message = new Uint8Array(prefix.length+raw.length); message.set(prefix);message.set(raw,prefix.length);
    let matched = false;
    for (const secret of [secrets.current, secrets.previous]) { if (!secret) continue; const hash = await hmac(message,secret); for(const sig of signatures) matched = timingEqual(hash,sig) || matched; }
    return matched;
  }
  const legacy = headers.get("x-paystack-signature")?.trim().toLowerCase();
  return Boolean(secrets.allowLegacy && secrets.legacy && legacy && /^[a-f0-9]{128}$/.test(legacy) && timingEqual(await hmac(raw,secrets.legacy),legacy));
}
export async function handlePaystackWebhook(request: Request): Promise<Response> {
  const secret = process.env["PAYSTACK_WEBHOOK_SIGNING_SECRET"];
  const legacy = process.env["PAYSTACK_SECRET_KEY"]; const allowLegacy = process.env["PAYSTACK_ALLOW_LEGACY_WEBHOOK"] === "true";
  if ((!secret && !(legacy && allowLegacy)) || !process.env["PAYSTACK_CONNECTION_KEY"]) return Response.json({ error: "Payment webhook is not activated." }, { status: 503 });
  if (Number(request.headers.get("content-length") ?? 0) > 262144) return new Response("Payload too large",{status:413});
  const reader = request.body?.getReader(); const chunks: Uint8Array[] = []; let length = 0;
  if (!reader) return new Response("Missing body",{status:400});
  for (;;) { const chunk=await reader.read(); if(chunk.done)break; length+=chunk.value.length; if(length>262144){await reader.cancel();return new Response("Payload too large",{status:413});}chunks.push(chunk.value); }
  const raw = new Uint8Array(length);let offset=0;for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.length;}
  const previous = process.env["PAYSTACK_WEBHOOK_PREVIOUS_SIGNING_SECRET"];
  if (!await verifyWebhookSignature(raw, request.headers, { ...(secret?{current:secret}:{}), ...(previous?{previous}:{}), ...(legacy?{legacy}:{}), allowLegacy })) return new Response("Invalid signature",{status:401});
  let parsed;try{parsed=eventSchema.safeParse(JSON.parse(new TextDecoder().decode(raw)));}catch{return new Response("Invalid JSON",{status:400});}
  if(!parsed.success)return new Response("Invalid event",{status:400});
  try {
    const {supabaseAdmin}=await import("@/integrations/supabase/client.server"); const db=paymentDb(supabaseAdmin);
    await processPaymentEvent(db, parsed.data, paystack);
    return Response.json({ok:true});
  }catch(error){console.error("Payment event requires retry", error instanceof Error ? error.message : "unavailable");return Response.json({error:"Verification unavailable; retry required."},{status:503});}
}
export async function processPaymentEvent(db: PaymentDatabase, payload: z.infer<typeof eventSchema>, provider: PaystackProvider) {
  const data = payload.data;
  if (payload.event === "charge.success") {
    if (typeof data["reference"] !== "string") return;
    await verifyAndSettle(db, data["reference"], provider); return;
  }
  if (["subscription.create","subscription.not_renew","subscription.disable","invoice.payment_failed","invoice.update"].includes(payload.event)) {
    const nested = z.object({subscription_code:z.string()}).safeParse(data["subscription"]);
    const code = typeof data["subscription_code"] === "string" ? data["subscription_code"] : nested.success ? nested.data.subscription_code : null;
    if (!code) return;
    const sub=subscriptionSchema.parse(await provider(`subscription/${encodeURIComponent(code)}`));
    await rpc(db,"apply_paystack_subscription_state",{p_code:sub.subscription_code,p_customer_code:sub.customer.customer_code,p_email:sub.customer.email,p_plan_code:sub.plan.plan_code,p_status:sub.status,p_email_token:sub.email_token ?? null});
    // Invoice bodies never grant access. Renewals are discovered through verified subscription transactions in reconciliation.
    const orders=await db.from("paystack_membership_orders").select("provider_reference").eq("provider_plan_code",sub.plan.plan_code).eq("customer_email",sub.customer.email).in("status",["pending","awaiting_verification"]).limit(5);
    const refs=z.array(z.object({provider_reference:z.string()})).parse(orders.data??[]);
    for(const order of refs)await verifyAndSettle(db,order.provider_reference,provider);
    return;
  }
  if(payload.event.startsWith("refund.")||payload.event.startsWith("charge.dispute.")) {
    const tx=z.object({reference:z.string()}).safeParse(data["transaction"]);
    const reference=typeof data["transaction_reference"]==="string"?data["transaction_reference"]:tx.success?tx.data.reference:null;
    if(!reference || !await loadPaymentOrder(db,reference))return;
    if(payload.event.startsWith("charge.dispute.")) {
      await rpc(db,"apply_paystack_payment_adjustment",{p_reference:reference,p_key:`${payload.event}:${String(data["id"])}`,p_kind:"dispute_hold",p_amount:0,p_reason:"Dispute API is unsupported by the connector; verified reconciliation required."});return;
    }
    if(typeof data["id"]!=="number"&&typeof data["id"]!=="string")return;
    const refund=z.object({id:z.union([z.string(),z.number()]),status:z.string(),amount:z.number().int().positive(),currency:z.string(),transaction:z.object({reference:z.string()})}).parse(await provider(`refund/${encodeURIComponent(String(data["id"]))}`));
    if(refund.transaction.reference!==reference || refund.status!=="processed")return;
    const order=await loadPaymentOrder(db,reference);if(!order||refund.currency!==order.fiat_currency||refund.amount>order.fiat_amount_minor)throw new Error("Refund mismatch.");
    await rpc(db,"apply_paystack_payment_adjustment",{p_reference:reference,p_key:`refund:${refund.id}`,p_kind:"refund",p_amount:refund.amount,p_reason:"Verified processed refund"});
  }
}
