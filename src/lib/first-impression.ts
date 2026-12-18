export interface FirstImpressionSlide {
  id: "community" | "connections" | "welcome";
  stepNumber: number;
  eyebrow: string;
  title: string;
  description: string;
  ctaLabel: string;
}

export const FIRST_IMPRESSION_SLIDES: readonly FirstImpressionSlide[] = [
  {
    id: "community",
    stepNumber: 1,
    eyebrow: "FIND YOUR COMMUNITY",
    title: "Find Your People.",
    description:
      "Discover communities, meet builders and connect with people who share your interests.",
    ctaLabel: "Continue",
  },
  {
    id: "connections",
    stepNumber: 2,
    eyebrow: "BUILD CONNECTIONS",
    title: "Conversations That Move You.",
    description:
      "Connect, exchange ideas and build meaningful relationships with people across your network.",
    ctaLabel: "Continue",
  },
  {
    id: "welcome",
    stepNumber: 3,
    eyebrow: "YOUR NEXT CHAPTER STARTS HERE",
    title: "Welcome to Ping.",
    description:
      "Your people, your ideas, your opportunities. Everything starts with a connection.",
    ctaLabel: "Get Started",
  },
] as const;

export const REMEMBER_ME_STORAGE_KEY = "ping_remember_me_pref_v1";

const FIRST_IMPRESSION_STANDALONE_ROUTES = new Set([
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/welcome",
]);

/**
 * Normalizes a pathname by stripping a leading `/app` base prefix and trailing slash.
 */
export function normalizeFirstImpressionPath(pathname: string): string {
  const trimmed = (pathname || "/").trim();
  const strippedBase =
    trimmed === "/app" ? "/" : trimmed.startsWith("/app/") ? trimmed.slice(4) : trimmed;
  if (strippedBase.length > 1 && strippedBase.endsWith("/")) {
    return strippedBase.slice(0, -1);
  }
  return strippedBase || "/";
}

/**
 * Determines whether the first-time mobile/web onboarding experience should be shown
 * on the app entry route (`/` / `/app`).
 * Returning authenticated sessions and visitors who already completed/skipped onboarding
 * must never be interrupted.
 */
export function shouldShowFirstImpressionOnboarding(params: {
  ready: boolean;
  isAuthenticated: boolean;
  hasSeenWelcome: boolean;
}): boolean {
  if (!params.ready) return false;
  if (params.isAuthenticated) return false;
  return !params.hasSeenWelcome;
}

/**
 * Hides the standard app header and desktop sidebar on dedicated first-impression routes
 * (auth screens, /welcome, and first-time unauthenticated / entry) so mobile onboarding
 * and desktop split-screen authentication render cleanly edge-to-edge.
 */
export function shouldHideAppChromeForFirstImpression(params: {
  pathname: string;
  isAuthenticated: boolean;
  hasSeenWelcome: boolean;
}): boolean {
  const normalized = normalizeFirstImpressionPath(params.pathname);
  if (FIRST_IMPRESSION_STANDALONE_ROUTES.has(normalized)) {
    return true;
  }
  if (normalized === "/" && !params.isAuthenticated && !params.hasSeenWelcome) {
    return true;
  }
  return false;
}

/**
 * Pure step transition helper for the 3-screen onboarding carousel.
 */
export function stepOnboardingSlide(
  current: number,
  action: "next" | "prev" | "first" | "last",
  total = FIRST_IMPRESSION_SLIDES.length,
): number {
  const safeTotal = Math.max(1, total);
  const clamped = Math.min(Math.max(0, Math.trunc(current)), safeTotal - 1);
  switch (action) {
    case "next":
      return Math.min(clamped + 1, safeTotal - 1);
    case "prev":
      return Math.max(clamped - 1, 0);
    case "first":
      return 0;
    case "last":
      return safeTotal - 1;
  }
}

/**
 * Resolves horizontal swipe gesture direction while ignoring vertical scroll motions.
 */
export function resolveSwipeDirection(
  deltaX: number,
  deltaY: number,
  threshold = 44,
): "next" | "prev" | null {
  if (Math.abs(deltaX) < threshold) return null;
  if (Math.abs(deltaY) > Math.abs(deltaX)) return null;
  return deltaX < 0 ? "next" : "prev";
}

/**
 * Formats Apple OAuth errors honestly — clearly surfacing missing provider configuration
 * instead of masking or simulating sign-in.
 */
export function formatAppleAuthError(error: unknown): string {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error !== null && "message" in error
        ? String((error as { message?: unknown }).message ?? "")
        : String(error ?? "");

  if (/unsupported provider|provider is not enabled|missing oauth|apple.*disabled/i.test(message)) {
    return "Apple sign-in is not yet enabled on this Ping environment. Please continue with Google or email for now.";
  }
  if (/cancel|access_denied/i.test(message)) {
    return "Apple sign-in was cancelled.";
  }
  return message.trim() || "Couldn't start Apple sign-in. Try Google or email instead.";
}

export function readRememberMePreference(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(REMEMBER_ME_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== "0";
  } catch {
    return true;
  }
}

export function writeRememberMePreference(remember: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(REMEMBER_ME_STORAGE_KEY, remember ? "1" : "0");
  } catch {
    // Ignore storage quota/privacy-mode errors
  }
}
