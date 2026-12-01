import type { User } from "@supabase/supabase-js";
import type { Profile } from "./pings";

export interface FirebaseUserLike {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  metadata?: {
    creationTime?: string;
    lastSignInTime?: string;
  };
}

export interface FirebaseProfileFields {
  uid: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_url: string;
  country: string;
  interests: string[];
  participation_pathways: string[];
  onboarding_completed_at: string;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function isValidFirebaseUid(uid: string): boolean {
  return VALID_ID_RE.test(uid);
}

/**
 * Derives a valid Ping username (`^[a-z0-9_]{3,24}$`) from a Google/Firebase identity.
 */
export function deriveFirebaseUsername(input: {
  uid: string;
  email?: string | null;
  displayName?: string | null;
}): string {
  const emailLocal = (input.email ?? "").split("@")[0] ?? "";
  const fromEmail = emailLocal.toLowerCase().replace(/[^a-z0-9_]/g, "");
  const fromName = (input.displayName ?? "").toLowerCase().replace(/[^a-z0-9_]/g, "");
  const base = fromEmail.length >= 3 ? fromEmail : fromName.length >= 3 ? fromName : "";

  if (base.length >= 3) {
    return base.slice(0, 24);
  }
  const cleanUid = input.uid
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 10);
  return `ping_${cleanUid || "member"}`.slice(0, 24);
}

/**
 * Allows only verified HTTPS avatar URLs (<= 1024 chars), blocking javascript:, data:, or HTTP.
 */
export function sanitizeFirebaseAvatarUrl(url?: string | null): string {
  if (typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 1024) return "";
  return /^https:\/\/.+/i.test(trimmed) ? trimmed : "";
}

/**
 * Sanitizes and clamps a string list to obey Firestore blueprint bounds.
 */
export function sanitizeBoundedStringList(
  values: unknown,
  maxItems: number,
  maxItemLength = 64,
): string[] {
  if (!Array.isArray(values)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of values) {
    if (typeof item !== "string") continue;
    const clean = item.trim().slice(0, maxItemLength);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

/**
 * Guarantees every outgoing Firestore profile payload conforms strictly to `firebase-blueprint.json`
 * and `firestore.rules` (key lengths, regex patterns, bounded arrays, safe HTTPS avatar URL).
 */
export function buildFirebaseProfileFields(
  user: Pick<FirebaseUserLike, "uid" | "email" | "displayName" | "photoURL">,
  overrides?: Partial<Omit<FirebaseProfileFields, "uid">>,
): FirebaseProfileFields {
  const rawUsername = (overrides?.username ?? deriveFirebaseUsername(user))
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "");
  const username =
    rawUsername.length >= 3 ? rawUsername.slice(0, 24) : deriveFirebaseUsername(user);

  const rawName = (overrides?.display_name ?? user.displayName ?? username).trim();
  const display_name = (rawName || username).slice(0, 60);

  const bio = typeof overrides?.bio === "string" ? overrides.bio.trim().slice(0, 280) : "";
  const country =
    typeof overrides?.country === "string" ? overrides.country.trim().slice(0, 80) : "";
  const avatar_url = sanitizeFirebaseAvatarUrl(
    overrides?.avatar_url !== undefined ? overrides.avatar_url : user.photoURL,
  );
  const interests = sanitizeBoundedStringList(overrides?.interests, 12, 64);
  const participation_pathways = sanitizeBoundedStringList(
    overrides?.participation_pathways,
    8,
    64,
  );
  const onboarding_completed_at =
    typeof overrides?.onboarding_completed_at === "string"
      ? overrides.onboarding_completed_at.trim().slice(0, 64)
      : "";

  return {
    uid: user.uid,
    username,
    display_name,
    bio,
    avatar_url,
    country,
    interests,
    participation_pathways,
    onboarding_completed_at,
  };
}

/**
 * Converts Firestore profile fields into Ping's `Profile` domain model.
 */
export function mapFirebaseProfileToPingProfile(
  fields: FirebaseProfileFields,
  createdAtIso?: string,
): Profile {
  return {
    id: fields.uid,
    username: fields.username,
    display_name: fields.display_name,
    bio: fields.bio,
    avatar_url: fields.avatar_url || null,
    created_at: createdAtIso || new Date().toISOString(),
    country: fields.country || null,
    interests: fields.interests,
    participation_pathways: fields.participation_pathways,
    onboarding_completed_at: fields.onboarding_completed_at || null,
  };
}

/**
 * Adapts a verified Firebase Google user into the `User` shape consumed by Ping's UI and hooks.
 */
export function mapFirebaseUserToAuthUser(fbUser: FirebaseUserLike): User {
  const avatarUrl = sanitizeFirebaseAvatarUrl(fbUser.photoURL);
  const displayName = (fbUser.displayName ?? "").trim() || deriveFirebaseUsername(fbUser);
  const createdAt = fbUser.metadata?.creationTime
    ? new Date(fbUser.metadata.creationTime).toISOString()
    : new Date().toISOString();

  return {
    id: fbUser.uid,
    app_metadata: {
      provider: "google",
      providers: ["google"],
      auth_source: "firebase",
    },
    user_metadata: {
      full_name: displayName,
      display_name: displayName,
      name: displayName,
      email: fbUser.email ?? undefined,
      email_verified: fbUser.emailVerified,
      avatar_url: avatarUrl || undefined,
      picture: avatarUrl || undefined,
    },
    aud: "authenticated",
    confirmation_sent_at: undefined,
    recovery_sent_at: undefined,
    email_change_sent_at: undefined,
    new_email: undefined,
    new_phone: undefined,
    invited_at: undefined,
    action_link: undefined,
    email: fbUser.email ?? undefined,
    phone: "",
    created_at: createdAt,
    confirmed_at: fbUser.emailVerified ? createdAt : undefined,
    email_confirmed_at: fbUser.emailVerified ? createdAt : undefined,
    phone_confirmed_at: undefined,
    last_sign_in_at: fbUser.metadata?.lastSignInTime
      ? new Date(fbUser.metadata.lastSignInTime).toISOString()
      : createdAt,
    role: "authenticated",
    updated_at: createdAt,
    identities: [],
    is_anonymous: false,
  } as unknown as User;
}

export function isFirebaseAuthUser(user: User | null | undefined): boolean {
  return Boolean(user && user.app_metadata?.["auth_source"] === "firebase");
}

/**
 * Formats Firebase Auth Google popup errors into clear, actionable user messages.
 */
export function formatGoogleAuthError(error: unknown): {
  message: string;
  isCancelled: boolean;
} {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code ?? "")
      : "";
  const rawMessage = error instanceof Error ? error.message : String(error ?? "");

  if (
    code === "auth/popup-closed-by-user" ||
    code === "auth/cancelled-popup-request" ||
    code === "auth/user-cancelled"
  ) {
    return {
      message: "Google sign-in was cancelled.",
      isCancelled: true,
    };
  }

  if (code === "auth/popup-blocked") {
    return {
      message:
        "Your browser blocked the Google sign-in popup. Allow popups for this site and try again.",
      isCancelled: false,
    };
  }

  if (code === "auth/unauthorized-domain") {
    return {
      message:
        "This domain is not yet authorized for Google sign-in. Open the app from its authorized URL or sign in with email.",
      isCancelled: false,
    };
  }

  if (code === "auth/network-request-failed") {
    return {
      message: "Network issue while connecting to Google. Check your connection and try again.",
      isCancelled: false,
    };
  }

  if (code === "auth/account-exists-with-different-credential") {
    return {
      message: "An account with this email already exists with a different sign-in method.",
      isCancelled: false,
    };
  }

  if (code === "auth/operation-not-allowed") {
    return {
      message: "Google sign-in is not enabled on this project yet. Try email & password instead.",
      isCancelled: false,
    };
  }

  return {
    message:
      rawMessage && !rawMessage.includes("Firebase:")
        ? rawMessage
        : "Couldn't complete Google sign-in. Please try again.",
    isCancelled: false,
  };
}

export type GoogleAuthStrategy = "lovable_broker" | "supabase_oauth" | "firebase_popup";

export const SUPABASE_GOOGLE_OAUTH_SETUP_GUIDANCE =
  "Google sign-in is temporarily unavailable because the Google OAuth Client ID and Client Secret are not yet saved in Supabase Authentication → Providers → Google. Sign in with your email & password in the meantime.";

/**
 * Detects canonical production Ping domains where Supabase Auth is unconditionally
 * the sole web identity & session provider.
 */
export function isProductionWebDomain(hostname: string | null | undefined): boolean {
  const host = (hostname || "").trim().toLowerCase();
  if (!host) return false;
  return /(?:^|\.)justping\.cv$/i.test(host);
}

/**
 * Firebase Web Auth is strictly opt-in for isolated non-production preview/dev hosts
 * (`VITE_ENABLE_FIREBASE_PREVIEW_AUTH=true`). It is unconditionally disabled on
 * production domains (`justping.cv`, `www.justping.cv`) and default web deployments
 * so Firebase can never create a competing production web identity or session.
 */
export function isFirebaseWebPreviewAuthAllowed(
  hostname?: string | null,
  env?: Record<string, unknown>,
): boolean {
  const resolvedHost =
    (hostname ?? (typeof window !== "undefined" ? window.location.hostname : ""))
      .trim()
      .toLowerCase();
  if (isProductionWebDomain(resolvedHost)) {
    return false;
  }
  const sourceEnv =
    env ??
    (typeof import.meta !== "undefined" && import.meta.env
      ? (import.meta.env as Record<string, unknown>)
      : undefined);
  const rawFlag = sourceEnv?.["VITE_ENABLE_FIREBASE_PREVIEW_AUTH"];
  if (String(rawFlag ?? "").toLowerCase() !== "true") {
    return false;
  }
  return (
    resolvedHost === "localhost" ||
    resolvedHost === "127.0.0.1" ||
    /(?:^|\.)(?:run\.app|web\.app|firebaseapp\.com|aistudio\.google\.com|googleusercontent\.com)$/i.test(
      resolvedHost,
    )
  );
}

/**
 * Detects the canonical Supabase Auth missing Google OAuth provider configuration error.
 */
export function isSupabaseMissingOAuthSecretError(message: string | null | undefined): boolean {
  if (!message) return false;
  return /missing oauth secret|unsupported provider|provider is not enabled/i.test(message);
}

/**
 * Determines the authoritative Google OAuth sign-in strategy for the current host/runtime:
 * - Native Capacitor (Android/iOS `app.lovable.pingbydot`): always uses Supabase OAuth PKCE
 *   returning via `pingbydot://login` so users receive a real Supabase RLS JWT.
 * - Lovable hosted preview/published domains (`*.lovable.app`, `*.lovable.dev`, `*.lovableproject.com`):
 *   uses the Lovable OAuth broker when active (which immediately establishes a Supabase session).
 * - Production custom domains (`justping.cv`, `www.justping.cv`) and all standard web hosts:
 *   always use authoritative Supabase OAuth PKCE returning via `/app/login`.
 * - Firebase popup is NEVER used on production web or by default; only when explicitly
 *   opted-in on a non-production preview host (`allowFirebasePreviewAuth: true`).
 */
export function resolveGoogleAuthStrategy(input: {
  hostname: string;
  isNative: boolean;
  isFirebaseConfigured: boolean;
  canUseLovableBroker: boolean;
  forceSupabaseOAuth?: boolean;
  allowFirebasePreviewAuth?: boolean;
}): GoogleAuthStrategy {
  if (input.isNative) {
    return "supabase_oauth";
  }
  if (input.canUseLovableBroker) {
    return "lovable_broker";
  }
  const host = (input.hostname || "").trim().toLowerCase();
  if (input.forceSupabaseOAuth || isProductionWebDomain(host)) {
    return "supabase_oauth";
  }
  if (input.allowFirebasePreviewAuth === true && input.isFirebaseConfigured) {
    return "firebase_popup";
  }
  return "supabase_oauth";
}
