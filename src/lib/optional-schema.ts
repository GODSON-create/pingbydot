export type OptionalSchemaKey =
  | "rpc:get_public_verification_badges"
  | "table:content_music_attachments"
  | "table:ping_reactions"
  | "table:ping_polls"
  | "table:spotlight_publications"
  | "table:boost_campaigns";

type SchemaStatus = "available" | "unavailable";

interface SchemaCacheEntry {
  status: SchemaStatus;
  expiresAtMs: number;
}

const UNAVAILABLE_TTL_MS = 5 * 60_000;
const AVAILABLE_TTL_MS = 10 * 60_000;

const schemaCache = new Map<OptionalSchemaKey, SchemaCacheEntry>();
const inFlightProbes = new Map<OptionalSchemaKey, Promise<SchemaStatus>>();

let testCacheOverride: boolean | null = null;

function isCacheEnabled(): boolean {
  if (testCacheOverride !== null) return testCacheOverride;
  if (typeof process !== "undefined" && process.env?.["VITEST"]) return false;
  if (import.meta.env?.MODE === "test") return false;
  return true;
}

export function setOptionalSchemaCacheEnabledForTests(enabled: boolean | null): void {
  testCacheOverride = enabled;
}

export function resetOptionalSchemaCache(): void {
  schemaCache.clear();
  inFlightProbes.clear();
}

export function isMissingSchemaError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: unknown; message?: unknown; status?: unknown };
  const code = String(e.code ?? "");
  const msg = String(e.message ?? "").toLowerCase();
  const status = Number(e.status ?? 0);
  return (
    code === "PGRST202" ||
    code === "PGRST205" ||
    code === "42883" ||
    code === "42P01" ||
    status === 404 ||
    msg.includes("does not exist") ||
    msg.includes("could not find") ||
    msg.includes("schema cache")
  );
}

function readCachedStatus(key: OptionalSchemaKey): SchemaStatus | null {
  const entry = schemaCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAtMs) {
    schemaCache.delete(key);
    return null;
  }
  return entry.status;
}

function writeCachedStatus(key: OptionalSchemaKey, status: SchemaStatus): void {
  schemaCache.set(key, {
    status,
    expiresAtMs: Date.now() + (status === "unavailable" ? UNAVAILABLE_TTL_MS : AVAILABLE_TTL_MS),
  });
}

/**
 * Wraps an optional Supabase query with:
 * - Single-flight probe coalescing so 15 concurrent PingCards on Explore do not fire 15 simultaneous
 *   HTTP 404s when an optional migration (0026–0034) is not yet applied on the remote database.
 * - Session-scoped TTL circuit breaker (5 min) once a missing table/RPC (`PGRST202`/`PGRST205`/
 *   `42883`/`42P01`) is observed, degrading cleanly to `fallback()`.
 * - Automatic recovery once the migration is deployed.
 */
export async function withOptionalSchemaFallback<T>(
  key: OptionalSchemaKey,
  run: () => Promise<{ data: T; missing: false } | { missing: true }>,
  fallback: () => T,
): Promise<T> {
  if (!isCacheEnabled()) {
    const out = await run();
    return out.missing ? fallback() : out.data;
  }

  const cached = readCachedStatus(key);
  if (cached === "unavailable") {
    return fallback();
  }

  // Coalesce concurrent cold-start callers so only the first request probes an unverified relation/RPC
  if (cached === null && inFlightProbes.has(key)) {
    const status = await inFlightProbes.get(key)!;
    if (status === "unavailable") {
      return fallback();
    }
    const out = await run();
    if (out.missing) {
      writeCachedStatus(key, "unavailable");
      return fallback();
    }
    return out.data;
  }

  if (cached === null) {
    let resolveProbe!: (status: SchemaStatus) => void;
    const probePromise = new Promise<SchemaStatus>((resolve) => {
      resolveProbe = resolve;
    });
    inFlightProbes.set(key, probePromise);
    try {
      const out = await run();
      if (out.missing) {
        writeCachedStatus(key, "unavailable");
        resolveProbe("unavailable");
        return fallback();
      }
      writeCachedStatus(key, "available");
      resolveProbe("available");
      return out.data;
    } catch (err) {
      if (isMissingSchemaError(err)) {
        writeCachedStatus(key, "unavailable");
        resolveProbe("unavailable");
        return fallback();
      }
      resolveProbe("available");
      throw err;
    } finally {
      if (inFlightProbes.get(key) === probePromise) {
        inFlightProbes.delete(key);
      }
    }
  }

  const out = await run();
  if (out.missing) {
    writeCachedStatus(key, "unavailable");
    return fallback();
  }
  return out.data;
}
