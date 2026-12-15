import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  constantTimeEqual,
  dispatchPushToUserTokens,
  getPushProviderReadiness,
  type StoredPushTokenRecord,
} from "@/lib/push-dispatch.server";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

const dispatchBodySchema = z.object({
  userId: z.string().uuid(),
  notificationId: z.string().uuid().optional().nullable(),
  eventKey: z.string().trim().min(1).max(160),
  kind: z.enum([
    "reply",
    "comment",
    "mention",
    "like",
    "reaction",
    "follow",
    "message",
    "hub_activity",
    "opportunity",
    "event",
    "system",
  ]),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().max(260).default(""),
  deepLink: z.string().trim().max(240).optional().nullable(),
  data: z.record(z.string(), z.string()).optional(),
});

export const Route = createFileRoute("/api/push/dispatch")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () => {
        const readiness = getPushProviderReadiness();
        return json(
          {
            status: readiness.operational ? "ready" : "unconfigured",
            ...readiness,
          },
          readiness.operational ? 200 : 503,
        );
      },

      POST: async ({ request }) => {
        const env = (typeof process !== "undefined" ? process.env : {}) as Record<
          string,
          string | undefined
        >;
        const dispatchSecret = env["PUSH_DISPATCH_SECRET"]?.trim();
        const serviceRoleKey = env["SUPABASE_SERVICE_ROLE_KEY"]?.trim();
        const supabaseUrl = env["VITE_SUPABASE_URL"] ?? env["SUPABASE_URL"];

        if (!dispatchSecret || !serviceRoleKey || !supabaseUrl) {
          return json(
            {
              error: "Push dispatch not configured on this server.",
              readiness: getPushProviderReadiness(env),
            },
            503,
          );
        }

        const headerSecret = request.headers.get("x-push-dispatch-secret")?.trim() ?? "";
        if (!headerSecret || !constantTimeEqual(headerSecret, dispatchSecret)) {
          return json({ error: "Unauthorized" }, 401);
        }

        let raw: unknown;
        try {
          raw = await request.json();
        } catch {
          return json({ error: "Invalid JSON body" }, 400);
        }

        const parsed = dispatchBodySchema.safeParse(raw);
        if (!parsed.success) {
          return json({ error: "Invalid push dispatch payload" }, 400);
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const admin = supabaseAdmin as any;

        const [tokensRes, prefsRes] = await Promise.all([
          admin
            .from("user_push_tokens")
            .select("id, user_id, platform, provider, token, endpoint, p256dh, auth_secret, is_active")
            .eq("user_id", parsed.data.userId)
            .eq("is_active", true)
            .is("revoked_at", null),
          admin
            .from("user_privacy_preferences")
            .select("notification_preferences")
            .eq("user_id", parsed.data.userId)
            .maybeSingle(),
        ]);

        if (tokensRes.error) {
          return json({ error: "Could not load recipient push tokens" }, 500);
        }

        const summary = await dispatchPushToUserTokens(
          {
            userId: parsed.data.userId,
            notificationId: parsed.data.notificationId ?? null,
            eventKey: parsed.data.eventKey,
            kind: parsed.data.kind,
            title: parsed.data.title,
            body: parsed.data.body,
            deepLink: parsed.data.deepLink ?? "/inbox",
            ...(parsed.data.data ? { data: parsed.data.data } : {}),
          },
          (tokensRes.data ?? []) as StoredPushTokenRecord[],
          (prefsRes.data?.notification_preferences ?? null) as Record<string, boolean> | null,
          {
            env,
            hasSentDedupeKey: async (dedupeKey) => {
              const { data } = await admin
                .from("push_delivery_logs")
                .select("id")
                .eq("dedupe_key", dedupeKey)
                .eq("status", "sent")
                .maybeSingle();
              return Boolean(data);
            },
            recordResult: async (entry) => {
              const { data } = await admin.rpc("record_push_delivery_result", {
                p_dedupe_key: entry.dedupeKey,
                p_user_id: entry.userId,
                p_token_id: entry.tokenId,
                p_platform: entry.platform,
                p_provider: entry.provider,
                p_status: entry.status,
                p_attempts: entry.attempts,
                p_error_code: entry.errorCode ?? null,
                p_error_message: entry.errorMessage ?? null,
                p_deep_link: entry.deepLink,
                p_notification_id: entry.notificationId ?? null,
              });
              return { tokenRevoked: Boolean((data as { token_revoked?: boolean } | null)?.token_revoked) };
            },
          },
        );

        return json(summary, summary.operational ? 200 : 503);
      },
    },
  },
});
