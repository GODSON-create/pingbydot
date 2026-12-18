/**
 * Pure domain helpers for Ping's Product Experience Refinement:
 * - Apple OAuth strategy & preflight diagnostics
 * - Distinct Home vs Explore route matching
 * - Authenticated app footer suppression
 * - Inbox -> Hubs -> Moments swipe & stepper progression
 * - Explore visual discovery bento composition (strictly from real items)
 */

export type AppleOAuthStrategy = "lovable_broker" | "supabase_pkce";

export function resolveAppleOAuthStrategy(params: {
  hostname: string;
  isNative: boolean;
}): AppleOAuthStrategy {
  const host = (params.hostname || "").toLowerCase();
  const isLovableHost =
    host.endsWith(".lovable.app") ||
    host.endsWith(".lovable.dev") ||
    host.endsWith(".lovableproject.com");
  if (!params.isNative && isLovableHost) {
    return "lovable_broker";
  }
  return "supabase_pkce";
}

export interface OAuthPreflightResult {
  ready: boolean;
  reason: "ok" | "provider_not_enabled" | "missing_secret" | "invalid_redirect" | "http_error";
  rawMessage: string | null;
}

/**
 * Interprets a `fetch(authorizeUrl, { redirect: "manual" })` preflight result.
 * On cross-origin redirects (the happy path when a provider IS enabled in Supabase),
 * browsers return `type === "opaqueredirect"` and `status === 0`.
 * When disabled or misconfigured, Supabase responds directly with HTTP 400 JSON.
 */
export function parseSupabaseOAuthPreflight(params: {
  status: number;
  type: string;
  bodyText?: string;
}): OAuthPreflightResult {
  if (params.type === "opaqueredirect" || (params.status >= 300 && params.status < 400)) {
    return { ready: true, reason: "ok", rawMessage: null };
  }
  if (params.status === 0) {
    return { ready: true, reason: "ok", rawMessage: null };
  }

  let parsedMsg = (params.bodyText || "").trim();
  if (parsedMsg.startsWith("{")) {
    try {
      const json = JSON.parse(parsedMsg) as { msg?: string; message?: string; error_description?: string };
      parsedMsg = json.msg || json.message || json.error_description || parsedMsg;
    } catch {
      // Keep raw string
    }
  }
  const lower = parsedMsg.toLowerCase();

  if (lower.includes("provider is not enabled") || lower.includes("unsupported provider")) {
    return { ready: false, reason: "provider_not_enabled", rawMessage: parsedMsg };
  }
  if (lower.includes("missing oauth secret") || lower.includes("client_id") || lower.includes("secret")) {
    return { ready: false, reason: "missing_secret", rawMessage: parsedMsg };
  }
  if (lower.includes("redirect") && (lower.includes("not allowed") || lower.includes("invalid"))) {
    return { ready: false, reason: "invalid_redirect", rawMessage: parsedMsg };
  }
  if (params.status >= 400) {
    return { ready: false, reason: "http_error", rawMessage: parsedMsg || `HTTP ${params.status}` };
  }
  return { ready: true, reason: "ok", rawMessage: null };
}

export function isHomeRoutePath(pathname: string): boolean {
  const clean = (pathname || "/").replace(/\/+$/, "") || "/";
  return clean === "/";
}

export function isDedicatedExplorePath(pathname: string): boolean {
  const clean = (pathname || "/").replace(/\/+$/, "") || "/";
  return clean === "/explore" || clean.startsWith("/explore/");
}

export const INBOX_DECK_ORDER = ["chats", "hubs", "moments"] as const;
export type InboxDeckSpace = (typeof INBOX_DECK_ORDER)[number];

export function stepInboxDeck(
  current: string,
  direction: "next" | "prev",
): InboxDeckSpace | null {
  const idx = INBOX_DECK_ORDER.indexOf(current as InboxDeckSpace);
  if (idx === -1) {
    return direction === "prev" ? "moments" : null;
  }
  const nextIdx = direction === "next" ? idx + 1 : idx - 1;
  return INBOX_DECK_ORDER[nextIdx] ?? null;
}

export type ExploreTileSpan = "feature" | "tall" | "wide" | "standard";

export interface ExploreMosaicItem {
  id: string;
  kind: "ping" | "clip" | "hub" | "person";
  span: ExploreTileSpan;
  title: string;
  subtitle: string;
  imageUrl?: string | null;
  meta?: string;
  href: string;
  payloadId: string;
}

/**
 * Interleaves real Pings, Clips, Hubs, and People into a balanced visual discovery mosaic
 * with varied tile proportions. Never fabricates items when inputs are empty.
 */
export function buildExploreMosaic(input: {
  pings: Array<{
    id: string;
    content: string;
    headline?: string | null;
    image_url?: string | null;
    category: string;
    authorLabel: string;
    engagementLabel: string;
  }>;
  clips: Array<{
    id: string;
    caption?: string | null;
    poster_url?: string | null;
    creatorLabel: string;
    viewsCount: number;
  }>;
  hubs: Array<{
    id: string;
    slug: string;
    name: string;
    tagline?: string | null;
    category: string;
    memberCount: number;
  }>;
}): ExploreMosaicItem[] {
  const items: ExploreMosaicItem[] = [];
  const pings = Array.isArray(input?.pings) ? input.pings : [];
  const clips = Array.isArray(input?.clips) ? input.clips : [];
  const hubs = Array.isArray(input?.hubs) ? input.hubs : [];
  const mediaPings = pings.filter((p) => Boolean(p.image_url));
  const textPings = pings.filter((p) => !p.image_url);
  const orderedPings = [...mediaPings, ...textPings];

  const maxSlots = Math.min(18, orderedPings.length + clips.length + Math.min(4, hubs.length));
  let pIdx = 0;
  let cIdx = 0;
  let hIdx = 0;

  for (let slot = 0; slot < maxSlots; slot++) {
    // Sprinkle real Clips into tall slots (slot 2, 7, 12) when clips exist
    if ((slot === 2 || slot === 7 || slot === 12) && cIdx < clips.length) {
      const clip = clips[cIdx++]!;
      items.push({
        id: `clip:${clip.id}`,
        kind: "clip",
        span: "tall",
        title: clip.caption?.trim() || `Clip by ${clip.creatorLabel}`,
        subtitle: clip.creatorLabel,
        imageUrl: clip.poster_url ?? null,
        meta: `${clip.viewsCount.toLocaleString()} views`,
        href: `/clips?clip=${encodeURIComponent(clip.id)}`,
        payloadId: clip.id,
      });
      continue;
    }

    // Sprinkle real Hubs into wide/feature community tiles (slot 4, 10)
    if ((slot === 4 || slot === 10) && hIdx < Math.min(4, hubs.length)) {
      const hub = hubs[hIdx++]!;
      items.push({
        id: `hub:${hub.id}`,
        kind: "hub",
        span: slot === 4 ? "wide" : "standard",
        title: hub.name,
        subtitle: hub.tagline?.trim() || `${hub.category} community`,
        meta: `${hub.memberCount.toLocaleString()} members`,
        href: `/hubs/${encodeURIComponent(hub.slug)}`,
        payloadId: hub.id,
      });
      continue;
    }

    if (pIdx < orderedPings.length) {
      const ping = orderedPings[pIdx++]!;
      const span: ExploreTileSpan =
        slot === 0 && ping.image_url
          ? "feature"
          : slot === 5 && ping.image_url
            ? "wide"
            : "standard";
      items.push({
        id: `ping:${ping.id}`,
        kind: "ping",
        span,
        title: ping.headline?.trim() || ping.content.slice(0, 110),
        subtitle: ping.authorLabel,
        imageUrl: ping.image_url ?? null,
        meta: ping.engagementLabel,
        href: `/p/${encodeURIComponent(ping.id)}`,
        payloadId: ping.id,
      });
      continue;
    }

    if (cIdx < clips.length) {
      const clip = clips[cIdx++]!;
      items.push({
        id: `clip:${clip.id}`,
        kind: "clip",
        span: "tall",
        title: clip.caption?.trim() || `Clip by ${clip.creatorLabel}`,
        subtitle: clip.creatorLabel,
        imageUrl: clip.poster_url ?? null,
        meta: `${clip.viewsCount.toLocaleString()} views`,
        href: `/clips?clip=${encodeURIComponent(clip.id)}`,
        payloadId: clip.id,
      });
      continue;
    }

    if (hIdx < hubs.length) {
      const hub = hubs[hIdx++]!;
      items.push({
        id: `hub:${hub.id}`,
        kind: "hub",
        span: "standard",
        title: hub.name,
        subtitle: hub.tagline?.trim() || `${hub.category} community`,
        meta: `${hub.memberCount.toLocaleString()} members`,
        href: `/hubs/${encodeURIComponent(hub.slug)}`,
        payloadId: hub.id,
      });
    }
  }

  return items;
}

export type ExploreDiscoverySlot<
  TPing extends { id: string; image_url?: string | null },
  TClip extends { id: string },
> =
  | { kind: "ping"; item: TPing; featured: boolean }
  | { kind: "clip"; item: TClip; featured: boolean };

/**
 * Interleaves real Pings (prioritizing visual media Pings first) and Clips into
 * Explore's responsive discovery mosaic without crashing on empty or undefined inputs.
 */
export function buildExploreDiscoverySlots<
  TPing extends { id: string; image_url?: string | null },
  TClip extends { id: string },
>(
  pings: readonly TPing[] | null | undefined,
  clips: readonly TClip[] | null | undefined,
  maxSlots = 24,
): Array<ExploreDiscoverySlot<TPing, TClip>> {
  const safePings = Array.isArray(pings) ? pings : [];
  const safeClips = Array.isArray(clips) ? clips : [];
  const mediaPings = safePings.filter((p) => Boolean(p?.image_url));
  const textPings = safePings.filter((p) => !p?.image_url);
  const orderedPings = [...mediaPings, ...textPings];

  const total = Math.min(maxSlots, orderedPings.length + safeClips.length);
  const slots: Array<ExploreDiscoverySlot<TPing, TClip>> = [];
  let pIdx = 0;
  let cIdx = 0;

  for (let idx = 0; idx < total; idx++) {
    const isClipSlot = idx === 2 || idx === 7 || idx === 12 || idx === 17 || idx === 22;
    if (isClipSlot && cIdx < safeClips.length) {
      slots.push({ kind: "clip", item: safeClips[cIdx++]!, featured: true });
      continue;
    }

    if (pIdx < orderedPings.length) {
      const ping = orderedPings[pIdx++]!;
      const featured = idx === 0 && Boolean(ping.image_url);
      slots.push({ kind: "ping", item: ping, featured });
      continue;
    }

    if (cIdx < safeClips.length) {
      slots.push({ kind: "clip", item: safeClips[cIdx++]!, featured: true });
    }
  }

  return slots;
}

