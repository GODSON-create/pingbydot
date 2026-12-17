import { createFileRoute } from "@tanstack/react-router";
import { verifyWebhookSignature } from "@/lib/payments/paystack.server";

const MAX_WEBHOOK_BODY_BYTES = 256 * 1024; // 256 KB ceiling

/**
 * Signed Paystack Webhook Receiver (Phase 4.9 + Release Sprint Hardening).
 *
 * Security invariants:
 * - Rejects oversized payloads (> 256 KB) before JSON parsing.
 * - Verifies HMAC-SHA512 signature with rotated secrets (`PAYSTACK_WEBHOOK_SECRET_CURRENT`
 *   / `PAYSTACK_WEBHOOK_SECRET_PREVIOUS`) and legacy fallback (`PAYSTACK_SECRET_KEY`).
 * - Validates positive integer minor amount and 3-letter ISO currency on settlement.
 * - Deduplicates provider event IDs in `paystack_webhook_events` (with safe fallback if table
 *   is not yet migrated) and never credits DOT client-side.
 * - Uses server-side `SUPABASE_SERVICE_ROLE_KEY` ONLY to execute idempotent
 *   `settle_dot_topup_intent` / `reverse_dot_topup_intent` RPCs.
 * - Returns HTTP 503 if server payment secrets are not configured.
 */
export const Route = createFileRoute("/api/webhooks/paystack")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        const env = (globalThis as { process?: { env?: Record<string, string | undefined> } })
          .process?.env;
        const paystackSecret = env?.["PAYSTACK_SECRET_KEY"];
        const currentSecret = env?.["PAYSTACK_WEBHOOK_SECRET_CURRENT"];
        const previousSecret = env?.["PAYSTACK_WEBHOOK_SECRET_PREVIOUS"];
        const supabaseUrl = env?.["VITE_SUPABASE_URL"] ?? env?.["SUPABASE_URL"];
        const serviceRoleKey = env?.["SUPABASE_SERVICE_ROLE_KEY"];

        if ((!paystackSecret && !currentSecret) || !supabaseUrl || !serviceRoleKey) {
          return new Response(
            JSON.stringify({
              error: "Payment webhook not activated — server credentials not configured.",
            }),
            { status: 503, headers: { "Content-Type": "application/json" } },
          );
        }

        const contentLengthHeader = request.headers.get("content-length");
        if (contentLengthHeader) {
          const declaredBytes = Number(contentLengthHeader);
          if (Number.isFinite(declaredBytes) && declaredBytes > MAX_WEBHOOK_BODY_BYTES) {
            return new Response(JSON.stringify({ error: "Payload too large" }), {
              status: 413,
              headers: { "Content-Type": "application/json" },
            });
          }
        }

        const rawBody = await request.text();
        const rawBytes = new TextEncoder().encode(rawBody);
        if (rawBytes.byteLength > MAX_WEBHOOK_BODY_BYTES) {
          return new Response(JSON.stringify({ error: "Payload too large" }), {
            status: 413,
            headers: { "Content-Type": "application/json" },
          });
        }

        const valid = await verifyWebhookSignature(rawBytes, request.headers, {
          ...(currentSecret ? { current: currentSecret } : {}),
          ...(previousSecret ? { previous: previousSecret } : {}),
          ...(paystackSecret ? { legacy: paystackSecret } : {}),
          allowLegacy: true,
        });
        if (!valid) {
          return new Response(JSON.stringify({ error: "Invalid webhook signature" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }

        let payload: {
          event?: string;
          data?: {
            id?: string | number;
            reference?: string;
            transaction_reference?: string;
            transaction?: {
              reference?: string;
            };
            amount?: number;
            currency?: string;
            reason?: string;
          };
        };
        try {
          payload = JSON.parse(rawBody);
        } catch {
          return new Response(JSON.stringify({ error: "Malformed JSON payload" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }

        const eventName = typeof payload.event === "string" ? payload.event.trim() : "";
        const ref =
          eventName === "refund.processed"
            ? (payload.data?.transaction_reference ??
              payload.data?.transaction?.reference ??
              payload.data?.reference)
            : eventName === "charge.dispute.create"
              ? (payload.data?.transaction?.reference ??
                payload.data?.transaction_reference ??
                payload.data?.reference)
              : payload.data?.reference;

        if (!ref || typeof ref !== "string" || !ref.trim()) {
          return new Response(JSON.stringify({ ok: true, ignored: "missing_reference" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }

        const normalizedRef = ref.trim();
        const providerEventId = `${eventName}:${String(payload.data?.id ?? normalizedRef)}`;
        const digestBuffer = await crypto.subtle.digest("SHA-256", rawBytes);
        const payloadSha256 = Array.from(new Uint8Array(digestBuffer))
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const adminClient = supabaseAdmin as any;

        // Idempotency guard via paystack_webhook_events (safe fallback if migration not yet applied)
        let eventRecorded = false;
        try {
          const { error: idempErr } = await adminClient.from("paystack_webhook_events").insert({
            event_key: providerEventId,
            event_type: eventName || "unknown",
            provider_event_id: String(payload.data?.id ?? normalizedRef),
            provider_reference: normalizedRef,
            payload_sha256: payloadSha256,
            status: "processing",
          });
          if (idempErr) {
            if (idempErr.code === "23505") {
              return new Response(JSON.stringify({ ok: true, deduplicated: true }), {
                status: 200,
                headers: { "Content-Type": "application/json" },
              });
            }
            // Ignore missing-table errors on environments that haven't applied 0054 yet
          } else {
            eventRecorded = true;
          }
        } catch {
          // Non-fatal if table is absent
        }

        const markEventStatus = async (status: "processed" | "ignored") => {
          if (!eventRecorded) return;
          try {
            await adminClient
              .from("paystack_webhook_events")
              .update({ status, processed_at: new Date().toISOString() })
              .eq("event_key", providerEventId);
          } catch {
            // Non-fatal audit update
          }
        };

        const releaseEventLockOnError = async () => {
          if (!eventRecorded) return;
          try {
            await adminClient
              .from("paystack_webhook_events")
              .delete()
              .eq("event_key", providerEventId);
          } catch {
            // Best-effort rollback so Paystack can retry transient failures
          }
        };

        if (eventName === "charge.success") {
          const rawAmount = payload.data?.amount;
          const amountMinor =
            typeof rawAmount === "number" && Number.isInteger(rawAmount) && rawAmount > 0
              ? rawAmount
              : null;
          const rawCurrency =
            typeof payload.data?.currency === "string"
              ? payload.data.currency.trim().toUpperCase()
              : "";
          const validCurrency = /^[A-Z]{3}$/.test(rawCurrency) ? rawCurrency : null;

          if (!amountMinor || !validCurrency) {
            await releaseEventLockOnError();
            return new Response(
              JSON.stringify({ error: "Invalid settlement amount or currency" }),
              {
                status: 400,
                headers: { "Content-Type": "application/json" },
              },
            );
          }

          const { data, error } = await adminClient.rpc("settle_dot_topup_intent", {
            p_provider_reference: normalizedRef,
            p_provider_event_id: String(payload.data?.id ?? normalizedRef),
            p_verified_amount_minor: amountMinor,
            p_currency: validCurrency,
          });
          if (error) {
            if (/not found/i.test(String(error.message ?? ""))) {
              await markEventStatus("ignored");
              return new Response(JSON.stringify({ ok: true, ignored: "unknown_reference" }), {
                status: 200,
                headers: { "Content-Type": "application/json" },
              });
            }
            await releaseEventLockOnError();
            return new Response(JSON.stringify({ error: "Settlement failed" }), {
              status: 500,
              headers: { "Content-Type": "application/json" },
            });
          }
          await markEventStatus("processed");
          return new Response(JSON.stringify({ ok: true, settlement: data }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }

        if (eventName === "refund.processed" || eventName === "charge.dispute.create") {
          const { data, error } = await adminClient.rpc("reverse_dot_topup_intent", {
            p_provider_reference: normalizedRef,
            p_reason: payload.data?.reason ?? eventName,
          });
          // Best-effort affiliate conversion reversal (non-blocking if migration 0055 is pending)
          try {
            await adminClient.rpc("reverse_affiliate_conversion", {
              p_payment_reference: normalizedRef,
              p_reason: payload.data?.reason ?? eventName,
              p_is_chargeback: eventName === "charge.dispute.create",
              p_actor_user_id: null,
            });
          } catch {
            // Non-fatal if affiliate schema is not yet migrated in target environment
          }
          if (error) {
            if (/not found/i.test(String(error.message ?? ""))) {
              await markEventStatus("ignored");
              return new Response(JSON.stringify({ ok: true, ignored: "unknown_reference" }), {
                status: 200,
                headers: { "Content-Type": "application/json" },
              });
            }
            await releaseEventLockOnError();
            return new Response(JSON.stringify({ error: "Reversal failed" }), {
              status: 500,
              headers: { "Content-Type": "application/json" },
            });
          }
          await markEventStatus("processed");
          return new Response(JSON.stringify({ ok: true, reversal: data }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }

        await markEventStatus("ignored");
        return new Response(JSON.stringify({ ok: true, ignored: eventName }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
