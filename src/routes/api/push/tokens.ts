import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { isSafeWebPushEndpoint } from "@/lib/push-dispatch.server";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

const registerSchema = z.object({
  token: z.string().trim().min(16).max(4096),
  platform: z.enum(["web", "android", "ios"]),
  provider: z.enum(["webpush", "fcm", "apns"]).optional(),
  endpoint: z.string().trim().url().max(2048).optional().nullable(),
  p256dh: z.string().trim().max(512).optional().nullable(),
  authSecret: z.string().trim().max(512).optional().nullable(),
  deviceLabel: z.string().trim().max(120).optional().nullable(),
  appVersion: z.string().trim().max(40).optional().nullable(),
});

const revokeSchema = z.object({
  token: z.string().trim().min(16).max(4096).optional(),
  tokenId: z.string().uuid().optional(),
});

async function getCallerSupabase(request: Request) {
  const authHeader = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const accessToken = match?.[1]?.trim();
  if (!accessToken) return null;

  const env = (typeof process !== "undefined" ? process.env : {}) as Record<
    string,
    string | undefined
  >;
  const url = env["VITE_SUPABASE_URL"] ?? env["SUPABASE_URL"];
  const anonKey =
    env["VITE_SUPABASE_PUBLISHABLE_KEY"] ??
    env["VITE_SUPABASE_ANON_KEY"] ??
    env["SUPABASE_ANON_KEY"];
  if (!url || !anonKey) return null;

  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
  const { data, error } = await client.auth.getUser(accessToken);
  if (error || !data.user) return null;
  return { client, userId: data.user.id };
}

export const Route = createFileRoute("/api/push/tokens")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ request }) => {
        const caller = await getCallerSupabase(request);
        if (!caller) return json({ error: "Authentication required" }, 401);

        const { data, error } = await (caller.client as any)
          .from("user_push_tokens")
          .select("id, platform, provider, device_label, app_version, is_active, last_seen_at, revoked_at")
          .eq("user_id", caller.userId)
          .order("last_seen_at", { ascending: false })
          .limit(20);

        if (error) return json({ error: "Could not load push tokens" }, 500);
        return json({ tokens: data ?? [] }, 200);
      },

      POST: async ({ request }) => {
        const caller = await getCallerSupabase(request);
        if (!caller) return json({ error: "Authentication required" }, 401);

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return json({ error: "Invalid JSON body" }, 400);
        }

        const parsed = registerSchema.safeParse(body);
        if (!parsed.success) {
          return json({ error: "Invalid push token payload" }, 400);
        }

        const input = parsed.data;
        if (
          (input.platform === "web" || input.provider === "webpush") &&
          !isSafeWebPushEndpoint(input.endpoint)
        ) {
          return json({ error: "Web Push endpoint must be a valid public HTTPS URL" }, 400);
        }

        const { data, error } = await (caller.client as any).rpc("register_push_token", {
          p_token: input.token,
          p_platform: input.platform,
          p_provider: input.provider ?? null,
          p_endpoint: input.endpoint ?? null,
          p_p256dh: input.p256dh ?? null,
          p_auth_secret: input.authSecret ?? null,
          p_device_label: input.deviceLabel ?? null,
          p_app_version: input.appVersion ?? null,
        });

        if (error) return json({ error: error.message || "Could not register push token" }, 400);
        return json({ ok: true, token: data }, 200);
      },

      DELETE: async ({ request }) => {
        const caller = await getCallerSupabase(request);
        if (!caller) return json({ error: "Authentication required" }, 401);

        let body: unknown = {};
        try {
          const text = await request.text();
          if (text.trim()) body = JSON.parse(text);
        } catch {
          return json({ error: "Invalid JSON body" }, 400);
        }

        const parsed = revokeSchema.safeParse(body);
        if (!parsed.success) {
          return json({ error: "Invalid revoke payload" }, 400);
        }

        const { data, error } = await (caller.client as any).rpc("revoke_push_token", {
          p_token: parsed.data.token ?? null,
          p_token_id: parsed.data.tokenId ?? null,
        });

        if (error) return json({ error: error.message || "Could not revoke push token" }, 400);
        return json({ ok: true, revokedCount: Number(data ?? 0) }, 200);
      },
    },
  },
});
