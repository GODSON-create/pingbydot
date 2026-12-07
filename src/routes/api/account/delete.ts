import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { resolvePublicSupabaseConfig } from "@/lib/supabase-public-config";

function createAuthenticatedUserClient(token: string) {
  const { url, publishableKey } = resolvePublicSupabaseConfig();
  return createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: { Authorization: `Bearer ${token}` },
      fetch: (input, init) => {
        const headers = new Headers(
          typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
        );
        if (init?.headers) {
          new Headers(init.headers).forEach((value, key) => headers.set(key, value));
        }
        headers.set("apikey", publishableKey);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

/**
 * Authenticated Account Deletion Endpoint (GDPR / Apple 5.1.1(v) / Play Data Safety).
 *
 * Security invariants:
 * - Verifies caller identity strictly via Supabase Auth Bearer JWT (`getUser()`).
 * - Runs `delete_user_account()` as the authenticated caller to enqueue owned Storage/R2
 *   media for physical cleanup and purge roles, admin appointments, API keys, entitlements,
 *   and `public.profiles` (cascading content cleanly including Clips and economic_events anonymization).
 * - Invokes `supabaseAdmin.auth.admin.deleteUser(userId)` to permanently delete `auth.users`
 *   and revoke all refresh tokens/sessions.
 */
export const Route = createFileRoute("/api/account/delete")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authHeader =
          request.headers.get("authorization") ?? request.headers.get("Authorization") ?? "";
        const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
        if (!token) {
          return new Response(
            JSON.stringify({ error: "Authentication required to delete your account." }),
            {
              status: 401,
              headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
            },
          );
        }

        const userSupabase = createAuthenticatedUserClient(token);
        const { data: userData, error: userErr } = await userSupabase.auth.getUser(token);
        const userId = userData?.user?.id;
        if (userErr || !userId) {
          return new Response(
            JSON.stringify({ error: "Invalid or expired session. Please sign in again." }),
            {
              status: 401,
              headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
            },
          );
        }

        // 1. Run DB cleanup RPC as caller (enqueues media cleanup + purges roles/entitlements/profile)
        const { error: rpcErr } = await userSupabase.rpc("delete_user_account");
        if (rpcErr) {
          return new Response(
            JSON.stringify({
              error: rpcErr.message || "Failed to purge account records.",
            }),
            {
              status: 500,
              headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
            },
          );
        }

        // 2. Permanently delete auth.users record & revoke active sessions via service role
        const env = (globalThis as { process?: { env?: Record<string, string | undefined> } })
          .process?.env;
        if (!env?.["SUPABASE_SERVICE_ROLE_KEY"]) {
          return new Response(
            JSON.stringify({
              ok: true,
              profileDeleted: true,
              authUserDeleted: false,
              warning:
                "Profile and data were deleted; server auth credentials removal requires SUPABASE_SERVICE_ROLE_KEY.",
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
            },
          );
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error: authDeleteErr } = await supabaseAdmin.auth.admin.deleteUser(userId);
        if (authDeleteErr) {
          return new Response(
            JSON.stringify({
              error: "Profile deleted, but auth credentials could not be removed. Contact support.",
            }),
            {
              status: 500,
              headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
            },
          );
        }

        return new Response(
          JSON.stringify({
            ok: true,
            profileDeleted: true,
            authUserDeleted: true,
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
          },
        );
      },
    },
  },
});
