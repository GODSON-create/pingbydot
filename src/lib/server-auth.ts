import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export interface VerifiedCaller {
  client: SupabaseClient;
  userId: string;
}

/**
 * Cryptographically verifies a Bearer JWT via Supabase Auth `auth.getUser(token)`.
 * Never decodes unverified JWTs, never logs tokens, and never trusts client-supplied user IDs.
 */
export async function verifyCallerAuth(request: Request): Promise<VerifiedCaller | null> {
  const authHeader = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const accessToken = match?.[1]?.trim();
  if (!accessToken || accessToken.length < 20) return null;

  const env = (typeof process !== "undefined" ? process.env : {}) as Record<
    string,
    string | undefined
  >;
  const url = env["SUPABASE_URL"] ?? env["VITE_SUPABASE_URL"];
  const anonKey =
    env["SUPABASE_PUBLISHABLE_KEY"] ??
    env["VITE_SUPABASE_PUBLISHABLE_KEY"] ??
    env["SUPABASE_ANON_KEY"] ??
    env["VITE_SUPABASE_ANON_KEY"];
  if (!url || !anonKey) return null;

  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });

  try {
    const { data, error } = await client.auth.getUser(accessToken);
    if (error || !data?.user?.id) return null;
    return { client, userId: data.user.id };
  } catch {
    return null;
  }
}
