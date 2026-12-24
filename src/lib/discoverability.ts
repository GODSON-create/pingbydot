import { SITE_ORIGIN } from "./site";

export interface DiscoverablePingCandidate {
  id: string;
  content: string;
  authorUsername?: string | null;
  authorDisplayName?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  visibility?: "public" | "private" | "hub_only" | "followers_only" | null;
  isDraft?: boolean | null;
  deletedAt?: string | null;
  hiddenAt?: string | null;
  suspended?: boolean | null;
}

export interface DiscoverableProfileCandidate {
  username: string;
  displayName?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
  updatedAt?: string | null;
  isPrivate?: boolean | null;
  deletedAt?: string | null;
  suspended?: boolean | null;
}

export interface DiscoverableClipCandidate {
  id: string;
  title: string;
  description?: string | null;
  thumbnailUrl?: string | null;
  contentUrl?: string | null;
  durationSeconds?: number | null;
  transcript?: string | null;
  uploadDate: string;
  visibility?: "public" | "private" | "restricted" | null;
  deletedAt?: string | null;
  hiddenAt?: string | null;
}

/**
 * Strict server-side visibility gates for Universal External Discoverability.
 * Private, restricted, draft, deleted, hidden, or suspended items are NEVER discoverable.
 */
export function isPubliclyDiscoverablePing(ping: DiscoverablePingCandidate): boolean {
  if (!ping.id || ping.isDraft || ping.deletedAt || ping.hiddenAt || ping.suspended) return false;
  return !ping.visibility || ping.visibility === "public";
}

export function isPubliclyDiscoverableProfile(profile: DiscoverableProfileCandidate): boolean {
  if (!profile.username || profile.isPrivate || profile.deletedAt || profile.suspended)
    return false;
  return true;
}

export function isPubliclyDiscoverableClip(clip: DiscoverableClipCandidate): boolean {
  if (!clip.id || clip.deletedAt || clip.hiddenAt) return false;
  return !clip.visibility || clip.visibility === "public";
}

export function robotsHeaderForVisibility(isPublic: boolean): Record<string, string> {
  return isPublic
    ? { "X-Robots-Tag": "index, follow" }
    : {
        "X-Robots-Tag": "noindex, nofollow, noarchive",
        "Cache-Control": "private, no-store",
      };
}

export function buildPingJsonLd(
  ping: DiscoverablePingCandidate,
  origin: string = SITE_ORIGIN,
): Record<string, unknown> | null {
  if (!isPubliclyDiscoverablePing(ping)) return null;
  const url = new URL(`/p/${encodeURIComponent(ping.id)}`, origin).href;
  return {
    "@context": "https://schema.org",
    "@type": "SocialMediaPosting",
    url,
    headline: ping.content.slice(0, 110),
    articleBody: ping.content,
    datePublished: ping.createdAt,
    ...(ping.updatedAt ? { dateModified: ping.updatedAt } : {}),
    ...(ping.authorUsername
      ? {
          author: {
            "@type": "Person",
            name: ping.authorDisplayName || `@${ping.authorUsername}`,
            url: new URL(`/@${encodeURIComponent(ping.authorUsername)}`, origin).href,
          },
        }
      : {}),
  };
}

export function buildProfileJsonLd(
  profile: DiscoverableProfileCandidate,
  origin: string = SITE_ORIGIN,
): Record<string, unknown> | null {
  if (!isPubliclyDiscoverableProfile(profile)) return null;
  const url = new URL(`/@${encodeURIComponent(profile.username)}`, origin).href;
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url,
    mainEntity: {
      "@type": "Person",
      name: profile.displayName || profile.username,
      alternateName: `@${profile.username}`,
      ...(profile.bio ? { description: profile.bio } : {}),
      ...(profile.avatarUrl ? { image: profile.avatarUrl } : {}),
    },
  };
}

export function buildClipVideoObjectJsonLd(
  clip: DiscoverableClipCandidate,
  origin: string = SITE_ORIGIN,
): Record<string, unknown> | null {
  if (!isPubliclyDiscoverableClip(clip)) return null;
  const url = new URL(`/clips?clip=${encodeURIComponent(clip.id)}`, origin).href;
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: clip.title,
    description: clip.description || clip.title,
    uploadDate: clip.uploadDate,
    url,
    ...(clip.thumbnailUrl ? { thumbnailUrl: clip.thumbnailUrl } : {}),
    ...(clip.contentUrl ? { contentUrl: clip.contentUrl } : {}),
    ...(typeof clip.durationSeconds === "number" && clip.durationSeconds > 0
      ? { duration: `PT${Math.round(clip.durationSeconds)}S` }
      : {}),
    ...(clip.transcript ? { transcript: clip.transcript } : {}),
  };
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function buildSitemapIndexXml(
  sitemapPaths: readonly { path: string; lastmod?: string }[],
  origin: string = SITE_ORIGIN,
): string {
  const entries = sitemapPaths
    .map((item) => {
      const loc = new URL(item.path, origin).href;
      const lastmod = item.lastmod ? `<lastmod>${escapeXml(item.lastmod)}</lastmod>` : "";
      return `  <sitemap><loc>${escapeXml(loc)}</loc>${lastmod}</sitemap>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</sitemapindex>\n`;
}

export function buildVideoSitemapXml(
  clips: readonly DiscoverableClipCandidate[],
  origin: string = SITE_ORIGIN,
): string {
  const publicClips = clips.filter(isPubliclyDiscoverableClip);
  const urls = publicClips
    .map((clip) => {
      const loc = new URL(`/clips?clip=${encodeURIComponent(clip.id)}`, origin).href;
      const thumb = clip.thumbnailUrl
        ? `<video:thumbnail_loc>${escapeXml(clip.thumbnailUrl)}</video:thumbnail_loc>`
        : "";
      return [
        "  <url>",
        `    <loc>${escapeXml(loc)}</loc>`,
        "    <video:video>",
        `      ${thumb}`,
        `      <video:title>${escapeXml(clip.title)}</video:title>`,
        `      <video:description>${escapeXml(clip.description || clip.title)}</video:description>`,
        `      <video:publication_date>${escapeXml(clip.uploadDate)}</video:publication_date>`,
        "    </video:video>",
        "  </url>",
      ].join("\n");
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n${urls}\n</urlset>\n`;
}
