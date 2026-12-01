import test from "node:test";
import assert from "node:assert/strict";
import {
  isPublicCommentsPayload,
  isPublicHubPayload,
  isPublicHubsPayload,
  isPublicPingsPayload,
  withPublicServerFnFallback,
  type PublicPingsPayload,
} from "./public-query-fallback";

test("payload validators reject undefined, null, HTML strings, and malformed objects", () => {
  assert.equal(isPublicPingsPayload(undefined), false);
  assert.equal(isPublicPingsPayload(null), false);
  assert.equal(isPublicPingsPayload("<!doctype html><html></html>"), false);
  assert.equal(isPublicPingsPayload({ profile: null }), false);
  assert.equal(isPublicPingsPayload({ profile: null, pings: [] }), true);

  assert.equal(isPublicHubsPayload(undefined), false);
  assert.equal(isPublicHubsPayload("<html>403</html>"), false);
  assert.equal(isPublicHubsPayload([]), true);

  assert.equal(isPublicHubPayload(undefined), false);
  assert.equal(isPublicHubPayload(null), false);
  assert.equal(isPublicHubPayload({ hub: null }), false);
  assert.equal(isPublicHubPayload({ hub: null, feed: [] }), true);

  assert.equal(isPublicCommentsPayload(undefined), false);
  assert.equal(isPublicCommentsPayload({}), false);
  assert.equal(isPublicCommentsPayload({ rows: [], hasMore: false }), true);
});

test("withPublicServerFnFallback uses serverFn result directly when valid", async () => {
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

  assert.equal(fallbackCalled, false);
  assert.deepEqual(result, { profile: null, pings: [{ id: "p-1" }] });
});

test("withPublicServerFnFallback falls back on browser when serverFn returns undefined or HTML", async () => {
  for (const malformed of [undefined, null, "<html>502</html>", { unexpected: true }]) {
    const result = await withPublicServerFnFallback<PublicPingsPayload>({
      isNative: false,
      isBrowser: true,
      runServerFn: async () => malformed,
      runClientFallback: async () => ({ profile: null, pings: [{ id: "fallback-1" }] }),
      isValid: isPublicPingsPayload,
      emptyValue: { profile: null, pings: [] },
    });

    assert.deepEqual(result, { profile: null, pings: [{ id: "fallback-1" }] });
  }
});

test("withPublicServerFnFallback falls back on browser when serverFn throws transport error", async () => {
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

  assert.deepEqual(result, { profile: null, pings: [{ id: "fallback-403" }] });
});

test("withPublicServerFnFallback returns emptyValue on SSR when serverFn returns undefined and preserves SSR throws", async () => {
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
  assert.deepEqual(ssrEmpty, { profile: null, pings: [] });

  await assert.rejects(
    () =>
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
    /SSR DB failure/,
  );
});
