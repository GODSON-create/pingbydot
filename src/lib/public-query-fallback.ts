export type PublicPingsPayload = {
  profile: unknown;
  pings: unknown[];
  connections?: unknown[];
  visibilityRestricted?: boolean;
};

export type PublicHubPayload = {
  hub: unknown;
  feed: unknown[];
};

export type PublicCommentsPayload = {
  rows: unknown[];
  hasMore: boolean;
};

export function isPublicPingsPayload(value: unknown): value is PublicPingsPayload {
  return (
    value !== null &&
    typeof value === "object" &&
    Array.isArray((value as { pings?: unknown }).pings)
  );
}

export function isPublicHubsPayload(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

export function isPublicHubPayload(value: unknown): value is PublicHubPayload {
  return (
    value !== null &&
    typeof value === "object" &&
    "hub" in value &&
    Array.isArray((value as { feed?: unknown }).feed)
  );
}

export function isPublicCommentsPayload(value: unknown): value is PublicCommentsPayload {
  return (
    value !== null && typeof value === "object" && Array.isArray((value as { rows?: unknown }).rows)
  );
}

export const isBrowserRuntime = () => typeof window !== "undefined";

/**
 * Runs an anonymous TanStack Start server function for public reads (preserving SSR
 * behavior), while guaranteeing that malformed/empty/undefined `_serverFn` responses
 * or browser transport failures fall back to the public client query and never return
 * `undefined` to TanStack Query.
 */
export async function withPublicServerFnFallback<T>(options: {
  isNative: boolean;
  isBrowser?: boolean;
  runServerFn: () => Promise<unknown>;
  runClientFallback: () => Promise<T>;
  isValid: (value: unknown) => value is T;
  emptyValue: T;
}): Promise<T> {
  const isBrowser = options.isBrowser ?? isBrowserRuntime();

  if (options.isNative) {
    const nativeResult = await options.runClientFallback();
    return options.isValid(nativeResult) ? nativeResult : options.emptyValue;
  }

  let serverError: unknown = null;
  try {
    const serverResult = await options.runServerFn();
    if (options.isValid(serverResult)) {
      return serverResult;
    }
  } catch (err) {
    serverError = err;
  }

  if (isBrowser) {
    try {
      const fallbackResult = await options.runClientFallback();
      return options.isValid(fallbackResult) ? fallbackResult : options.emptyValue;
    } catch (fallbackErr) {
      throw serverError ?? fallbackErr;
    }
  }

  if (serverError) {
    throw serverError;
  }
  return options.emptyValue;
}
