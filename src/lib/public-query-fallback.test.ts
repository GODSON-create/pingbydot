import { describe, expect, it } from "vitest";
import {
  isPublicCommentsPayload,
  isPublicHubPayload,
  isPublicHubsPayload,
  isPublicPingsPayload,
  withPublicServerFnFallback,
  type PublicPingsPayload,
} from "./public-query-fallback";

describe("public-query-fallback", () => {
  it("payload validators reject undefined, null, HTML strings, and malformed objects", () => {
    expect(isPublicPingsPayload(undefined)).toBe(false);
    expect(isPublicPingsPayload(null)).toBe(false);
    expect(isPublicPingsPayload("<!doctype html><html></html>")).toBe(false);
    expect(isPublicPingsPayload({ profile: null })).toBe(false);
    expect(isPublicPingsPayload({ profile: null, pings: [] })).toBe(true);

    expect(isPublicHubsPayload(undefined)).toBe(false);
    expect(isPublicHubsPayload("<html>403</html>")).toBe(false);
    expect(isPublicHubsPayload([])).toBe(true);

    expect(isPublicHubPayload(undefined)).toBe(false);
    expect(isPublicHubPayload(null)).toBe(false);
    expect(isPublicHubPayload({ hub: null })).toBe(false);
    expect(isPublicHubPayload({ hub: null, feed: [] })).toBe(true);

    expect(isPublicCommentsPayload(undefined)).toBe(false);
    expect(isPublicCommentsPayload({})).toBe(false);
    expect(isPublicCommentsPayload({ rows: [], hasMore: false })).toBe(true);
  });

  it("withPublicServerFnFallback uses serverFn result directly when valid", async () => {
    let fallbackCalled = false;
    const result = await withPublicServerFnFallback<PublicPingsPayload>({
      isNative: false,
      isBrowser: true,
      runServerFn: async () => ({ profile: null, pings: [{ id: "p-1" }] }),
      runClientFallback: async () => {
        fallbackCalled = true;
        return { profile: null, pings: [] };
      },
      isValid: isPublicPingsPayload,
      emptyValue: { profile: null, pings: [] },
    });

    expect(fallbackCalled).toBe(false);
    expect(result).toEqual({ profile: null, pings: [{ id: "p-1" }] });
  });

  it("withPublicServerFnFallback falls back on browser when serverFn returns undefined or HTML", async () => {
    for (const malformed of [undefined, null, "<html>502</html>", { unexpected: true }]) {
      const result = await withPublicServerFnFallback<PublicPingsPayload>({
        isNative: false,
        isBrowser: true,
        runServerFn: async () => malformed,
        runClientFallback: async () => ({ profile: null, pings: [{ id: "fallback-1" }] }),
        isValid: isPublicPingsPayload,
        emptyValue: { profile: null, pings: [] },
      });

      expect(result).toEqual({ profile: null, pings: [{ id: "fallback-1" }] });
    }
  });

  it("withPublicServerFnFallback falls back on browser when serverFn throws transport error", async () => {
    const result = await withPublicServerFnFallback<PublicPingsPayload>({
      isNative: false,
      isBrowser: true,
      runServerFn: async () => {
        throw new Error("HTTP 403 Forbidden");
      },
      runClientFallback: async () => ({ profile: null, pings: [{ id: "fallback-403" }] }),
      isValid: isPublicPingsPayload,
      emptyValue: { profile: null, pings: [] },
    });

    expect(result).toEqual({ profile: null, pings: [{ id: "fallback-403" }] });
  });

  it("withPublicServerFnFallback returns emptyValue on SSR when serverFn returns undefined and preserves SSR throws", async () => {
    const ssrEmpty = await withPublicServerFnFallback<PublicPingsPayload>({
      isNative: false,
      isBrowser: false,
      runServerFn: async () => undefined,
      runClientFallback: async () => {
        throw new Error("should not call browser fallback during SSR");
      },
      isValid: isPublicPingsPayload,
      emptyValue: { profile: null, pings: [] },
    });
    expect(ssrEmpty).toEqual({ profile: null, pings: [] });

    await expect(
      withPublicServerFnFallback<PublicPingsPayload>({
        isNative: false,
        isBrowser: false,
        runServerFn: async () => {
          throw new Error("SSR DB failure");
        },
        runClientFallback: async () => ({ profile: null, pings: [] }),
        isValid: isPublicPingsPayload,
        emptyValue: { profile: null, pings: [] },
      }),
    ).rejects.toThrow(/SSR DB failure/);
  });
});
