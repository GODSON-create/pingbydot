import test from "node:test";
import assert from "node:assert/strict";
import {
  buildExploreMosaic,
  isDedicatedExplorePath,
  isHomeRoutePath,
  parseSupabaseOAuthPreflight,
  resolveAppleOAuthStrategy,
  stepInboxDeck,
} from "./product-refinement";

test("resolveAppleOAuthStrategy picks lovable broker on Lovable web hosts and supabase PKCE elsewhere", () => {
  assert.equal(
    resolveAppleOAuthStrategy({ hostname: "ping.lovable.app", isNative: false }),
    "lovable_broker",
  );
  assert.equal(
    resolveAppleOAuthStrategy({ hostname: "ping.lovable.app", isNative: true }),
    "supabase_pkce",
  );
  assert.equal(
    resolveAppleOAuthStrategy({ hostname: "justping.cv", isNative: false }),
    "supabase_pkce",
  );
  assert.equal(
    resolveAppleOAuthStrategy({ hostname: "localhost", isNative: false }),
    "supabase_pkce",
  );
});

test("parseSupabaseOAuthPreflight distinguishes enabled redirect from disabled provider 400 JSON", () => {
  const enabled = parseSupabaseOAuthPreflight({ status: 0, type: "opaqueredirect" });
  assert.equal(enabled.ready, true);
  assert.equal(enabled.reason, "ok");

  const disabled = parseSupabaseOAuthPreflight({
    status: 400,
    type: "cors",
    bodyText: JSON.stringify({
      code: 400,
      error_code: "validation_failed",
      msg: "Unsupported provider: provider is not enabled",
    }),
  });
  assert.equal(disabled.ready, false);
  assert.equal(disabled.reason, "provider_not_enabled");
  assert.match(disabled.rawMessage ?? "", /not enabled/i);

  const missingSecret = parseSupabaseOAuthPreflight({
    status: 400,
    type: "cors",
    bodyText: JSON.stringify({ msg: "missing OAuth secret for apple" }),
  });
  assert.equal(missingSecret.ready, false);
  assert.equal(missingSecret.reason, "missing_secret");
});

test("Home and Explore paths are distinct routes", () => {
  assert.equal(isHomeRoutePath("/"), true);
  assert.equal(isHomeRoutePath("/explore"), false);
  assert.equal(isDedicatedExplorePath("/explore"), true);
  assert.equal(isDedicatedExplorePath("/"), false);
});

test("stepInboxDeck advances Chats -> Hubs -> Moments and returns smoothly", () => {
  assert.equal(stepInboxDeck("chats", "next"), "hubs");
  assert.equal(stepInboxDeck("hubs", "next"), "moments");
  assert.equal(stepInboxDeck("moments", "next"), null);
  assert.equal(stepInboxDeck("moments", "prev"), "hubs");
  assert.equal(stepInboxDeck("hubs", "prev"), "chats");
  assert.equal(stepInboxDeck("chats", "prev"), null);
  assert.equal(stepInboxDeck("signals", "prev"), "moments");
});

test("buildExploreMosaic composes real items without fabricating empty tiles", () => {
  assert.deepEqual(buildExploreMosaic({ pings: [], clips: [], hubs: [] }), []);

  const mosaic = buildExploreMosaic({
    pings: [
      {
        id: "p1",
        content: "Launching v2",
        headline: "v2 Launch",
        image_url: "https://example.com/a.jpg",
        category: "launch",
        authorLabel: "@amara",
        engagementLabel: "12 likes",
      },
      {
        id: "p2",
        content: "Need a designer",
        image_url: null,
        category: "need",
        authorLabel: "@tunde",
        engagementLabel: "4 replies",
      },
    ],
    clips: [
      {
        id: "c1",
        caption: "Behind the build",
        poster_url: "https://example.com/p.jpg",
        creatorLabel: "@ada",
        viewsCount: 92,
      },
    ],
    hubs: [
      {
        id: "h1",
        slug: "builders-hub",
        name: "Builders Hub",
        tagline: "Daily shipping circle",
        category: "builders",
        memberCount: 140,
      },
    ],
  });

  assert.equal(mosaic.length, 4);
  assert.equal(mosaic[0]?.kind, "ping");
  assert.equal(mosaic[0]?.span, "feature");
  assert.equal(mosaic[2]?.kind, "clip");
  assert.equal(mosaic[2]?.span, "tall");
  assert.equal(mosaic[3]?.kind, "hub");
});

test("buildExploreDiscoverySlots interleaves real Pings and Clips without crashing on empty inputs", async () => {
  const { buildExploreDiscoverySlots } = await import("./product-refinement");
  assert.deepEqual(buildExploreDiscoverySlots([], [], 24), []);
  const slots = buildExploreDiscoverySlots(
    [
      { id: "p1", image_url: null },
      { id: "p2", image_url: "https://example.com/photo.jpg" },
      { id: "p3", image_url: null },
    ],
    [{ id: "c1" }],
    24,
  );
  assert.equal(slots.length, 4);
  assert.equal(slots[0]?.kind, "ping");
  assert.equal(slots[0]?.item.id, "p2");
  assert.equal(slots[0]?.featured, true);
  assert.equal(slots[2]?.kind, "clip");
  assert.equal(slots[2]?.item.id, "c1");
  assert.equal(slots[2]?.featured, true);
});

