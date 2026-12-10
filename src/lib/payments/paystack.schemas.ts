import { z } from "zod";
import { SITE_ORIGIN, PUBLIC_WEB_APP_BASE_PATH } from "@/lib/site";

export const paymentReference = z.string().min(6).max(120).regex(/^[A-Za-z0-9.=-]+$/);
export const checkoutSchema = z.object({
  kind: z.enum(["credits", "membership"]),
  sku: z.string().min(1).max(64).regex(/^[a-z0-9-]+$/),
  idempotencyKey: z.string().min(16).max(100).regex(/^[A-Za-z0-9-]+$/),
  origin: z.string().url().max(250),
}).strict();
export const verifySchema = z.object({ reference: paymentReference }).strict();
export const cancelSchema = z.object({ reason: z.string().max(200).default("") }).strict();
export const orderSchema = z.object({
  id: z.string().uuid(), user_id: z.string().uuid(), provider_reference: z.string().max(120),
  fiat_amount_minor: z.number().int().positive(), fiat_currency: z.literal("NGN"),
  status: z.enum(["pending", "awaiting_verification", "settled", "failed", "cancelled"]),
  sku: z.string(), customer_email: z.string().email(), provider_mode: z.literal("test"),
  authorization_url: z.string().nullable().default(null), access_code: z.string().nullable().default(null),
  plan_slug: z.enum(["plus", "pro"]).optional(), provider_plan_code: z.string().nullable().optional(),
  expires_at: z.string(),
}).passthrough();
export type PaymentOrder = z.infer<typeof orderSchema>;
export type CheckoutInput = z.infer<typeof checkoutSchema>;
export const transactionSchema = z.object({
  id: z.union([z.number().int().positive(), z.string().min(1)]), reference: z.string(),
  status: z.string(), amount: z.number().int().nonnegative(), currency: z.string(),
  domain: z.enum(["test", "live"]), paid_at: z.string().nullable(),
  customer: z.object({ email: z.string().email(), customer_code: z.string().min(1) }),
  metadata: z.unknown(), plan_object: z.object({ plan_code: z.string() }).nullish(),
}).passthrough();
export type VerifiedTransaction = z.infer<typeof transactionSchema>;
export const subscriptionSchema = z.object({
  subscription_code: z.string().min(1), status: z.string(), next_payment_date: z.string().nullable(),
  customer: z.object({ email: z.string().email(), customer_code: z.string() }),
  plan: z.object({ plan_code: z.string(), amount: z.number().int().positive(), currency: z.string(), interval: z.literal("monthly") }),
  email_token: z.string().optional(),
}).passthrough();
export type ProviderSubscription = z.infer<typeof subscriptionSchema>;
export const eventSchema = z.object({ event: z.string().min(1).max(100), data: z.record(z.unknown()) });
export function canUseWebCheckout(native: boolean, mobileOrigin: boolean): boolean { return !native && !mobileOrigin; }
export function safeCheckoutOrigin(origin: string, projectId = ""): string {
  const u = new URL(origin);
  const site = new URL(SITE_ORIGIN);
  const own = u.origin === site.origin || u.hostname === "justping.lovable.app" ||
    (projectId !== "" && new RegExp(`^id-preview(?:-[a-z0-9]+)?--${projectId.replace(/[^a-z0-9-]/g, "")}\\.lovable\\.app$`).test(u.hostname));
  if (u.username || u.password || u.pathname !== "/" || u.search || u.hash || !own || u.protocol !== "https:") throw new Error("Checkout is available on the Ping website only.");
  return u.origin;
}
export function callbackUrl(origin: string, projectId = ""): string {
  return `${safeCheckoutOrigin(origin, projectId)}${PUBLIC_WEB_APP_BASE_PATH}/payments/return`;
}
export function safeAuthorizationUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.hostname !== "checkout.paystack.com" || url.username || url.password) throw new Error("Invalid payment destination.");
  return url.href;
}
export function assertMatchingTransaction(order: PaymentOrder, tx: VerifiedTransaction): void {
  const meta = z.object({ order_id: z.string(), sku: z.string(), kind: z.string() }).safeParse(tx.metadata);
  if (tx.status !== "success" || tx.reference !== order.provider_reference || tx.amount !== order.fiat_amount_minor ||
      tx.currency !== order.fiat_currency || tx.domain !== order.provider_mode ||
      tx.customer.email.toLowerCase() !== order.customer_email.toLowerCase() || !meta.success ||
      meta.data.order_id !== order.id || meta.data.sku !== order.sku || meta.data.kind !== (order.plan_slug ? "membership" : "credits") ||
      (order.provider_plan_code && tx.plan_object?.plan_code !== order.provider_plan_code)) throw new Error("Payment does not match its order.");
  if (order.status === "cancelled" || order.status === "failed") throw new Error("Payment order is closed; reconciliation is required.");
}
export function verifiedPeriodEnd(tx: VerifiedTransaction, sub: ProviderSubscription, now = Date.now()): string {
  const start = Date.parse(tx.paid_at ?? ""); const end = Date.parse(sub.next_payment_date ?? "");
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || end - start > 35 * 86400000 || start > now + 300000) throw new Error("The paid billing period could not be verified.");
  return new Date(end).toISOString();
}
