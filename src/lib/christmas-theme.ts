export type PrimaryThemeId = "light" | "dark" | "christmas";

/**
 * Single seasonal release switch for Ping Christmas Edition.
 * Set to `false` after the holiday season to cleanly retire the theme
 * without harming Light, Dark, or System Default preferences.
 */
export const CHRISTMAS_THEME_ENABLED = true;

export interface PrimaryThemeCardOption {
  id: PrimaryThemeId;
  name: string;
  tagline: string;
  badge?: string;
  description: string;
  swatches: {
    canvas: string;
    hero: string;
    card: string;
    primary: string;
    accent: string;
    text: string;
    border: string;
  };
}

export const PRIMARY_THEME_CARDS: readonly PrimaryThemeCardOption[] = [
  {
    id: "light",
    name: "Light",
    tagline: "Warm paper & forest ink",
    description: "Crisp daylight reading with Ping's signature warm cream paper and deep forest contrast.",
    swatches: {
      canvas: "#FBF8F1",
      hero: "#EEF4F0",
      card: "#FFFEFA",
      primary: "#173C32",
      accent: "#C7F36B",
      text: "#182822",
      border: "#DCE3D3",
    },
  },
  {
    id: "dark",
    name: "Dark",
    tagline: "Obsidian & electric lime",
    description: "Deep obsidian canvas with graphite cards engineered for late-night conversations.",
    swatches: {
      canvas: "#090B0A",
      hero: "#121714",
      card: "#171B18",
      primary: "#C7F36B",
      accent: "#D8B66A",
      text: "#F4F2E9",
      border: "#262D27",
    },
  },
  {
    id: "christmas",
    name: "Christmas",
    tagline: "Oxblood, snow & gold",
    badge: "Limited Edition",
    description: "Velvet oxblood, snow-white cards, gentle winter snowfall, and warm champagne gold accents.",
    swatches: {
      canvas: "#FBF6F3",
      hero: "#6B0E1A",
      card: "#FFFFFF",
      primary: "#8A1826",
      accent: "#CFA954",
      text: "#2A0B10",
      border: "#E9D9D5",
    },
  },
] as const;

export function getAvailablePrimaryThemes(
  enabled: boolean = CHRISTMAS_THEME_ENABLED,
): readonly PrimaryThemeCardOption[] {
  return enabled
    ? PRIMARY_THEME_CARDS
    : PRIMARY_THEME_CARDS.filter((option) => option.id !== "christmas");
}

/**
 * Resolves a stored theme value against the seasonal kill-switch.
 * When `CHRISTMAS_THEME_ENABLED` is turned off, users previously on `"christmas"`
 * gracefully fall back to `"system"` without breaking Light or Dark preferences.
 */
export function sanitizeSeasonalTheme(
  rawTheme: unknown,
  enabled: boolean = CHRISTMAS_THEME_ENABLED,
): "light" | "dark" | "christmas" | "system" {
  if (rawTheme === "light" || rawTheme === "dark" || rawTheme === "system") {
    return rawTheme;
  }
  if (rawTheme === "christmas") {
    return enabled ? "christmas" : "system";
  }
  return "system";
}

export interface SnowfallEligibilityInput {
  resolvedTheme: "light" | "dark" | "christmas";
  snowfallEnabled: boolean;
  reducedMotion: boolean;
  pathname?: string;
  enabled?: boolean;
}

const SNOWFALL_EXCLUDED_PREFIXES = ["/clips", "/live"] as const;

function normalizePathname(pathname?: string): string {
  if (!pathname) return "/";
  const trimmed = pathname.trim();
  if (!trimmed) return "/";
  if (trimmed === "/app" || trimmed === "/app/") return "/";
  if (trimmed.startsWith("/app/")) return trimmed.slice(4);
  return trimmed;
}

/**
 * Determines whether the lightweight snowfall layer should render.
 * Explicitly disabled on full-screen video/live surfaces so playback and controls remain untouched.
 */
export function shouldRenderSnowfall({
  resolvedTheme,
  snowfallEnabled,
  reducedMotion,
  pathname,
  enabled = CHRISTMAS_THEME_ENABLED,
}: SnowfallEligibilityInput): boolean {
  if (!enabled) return false;
  if (resolvedTheme !== "christmas") return false;
  if (!snowfallEnabled || reducedMotion) return false;

  const normalized = normalizePathname(pathname);
  for (const prefix of SNOWFALL_EXCLUDED_PREFIXES) {
    if (normalized === prefix || normalized.startsWith(`${prefix}/`)) {
      return false;
    }
  }
  return true;
}

/**
 * Returns snowfall intensity tailored by surface:
 * - "featured" on Onboarding, Auth, Home, and Public Website (gentle but atmospheric)
 * - "ambient" on dense app workspaces like Explore, Inbox, Profiles, Settings (extra subtle)
 */
export function getSnowfallDensity(pathname?: string): "featured" | "ambient" {
  const normalized = normalizePathname(pathname);
  if (
    normalized === "/" ||
    normalized === "/welcome" ||
    normalized === "/login" ||
    normalized === "/signup" ||
    normalized === "/forgot-password" ||
    normalized === "/reset-password"
  ) {
    return "featured";
  }
  return "ambient";
}

export interface SnowflakeSpec {
  id: number;
  leftPercent: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
  opacity: number;
  variant: "dot" | "crystal";
}

/**
 * Deterministic, low-count snowflake layout (no Math.random hydration mismatch).
 * Kept intentionally sparse for performance and visual restraint.
 */
export function buildSnowflakes(density: "featured" | "ambient"): readonly SnowflakeSpec[] {
  const count = density === "featured" ? 20 : 12;
  const flakes: SnowflakeSpec[] = [];
  for (let i = 0; i < count; i += 1) {
    // Golden-ratio distribution across viewport width avoids clumping
    const leftPercent = Number((((i * 37 + 11) % 96) + 2).toFixed(1));
    const isCrystal = i % 4 === 0;
    const sizePx = isCrystal ? 9 + (i % 3) * 2 : 3 + (i % 3) * 1.5;
    const durationSec = Number((11 + (i % 6) * 2.4).toFixed(1));
    const delaySec = Number((-((i * 1.9) % durationSec)).toFixed(1));
    const driftPx = (i % 2 === 0 ? 1 : -1) * (12 + (i % 4) * 7);
    const baseOpacity = density === "featured" ? 0.42 : 0.24;
    const opacity = Number((baseOpacity + (i % 3) * 0.1).toFixed(2));

    flakes.push({
      id: i,
      leftPercent,
      sizePx,
      durationSec,
      delaySec,
      driftPx,
      opacity,
      variant: isCrystal ? "crystal" : "dot",
    });
  }
  return flakes;
}
