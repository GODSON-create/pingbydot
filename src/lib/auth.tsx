import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";
import type { User as FirebaseUser } from "firebase/auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import type { Profile } from "@/lib/pings";
import { needsOnboarding } from "@/lib/pathways";
import { ensureClientProfileRow } from "@/lib/ensure-profile";
import { loadOrCreateFirebaseUserProfile, subscribeFirebaseAuth } from "@/lib/firebase";
import {
  buildFirebaseProfileFields,
  isFirebaseAuthUser,
  isFirebaseWebPreviewAuthAllowed,
  mapFirebaseProfileToPingProfile,
  mapFirebaseUserToAuthUser,
} from "@/lib/google-oauth-helpers";
import { sanitizeErrorMessage } from "@/lib/error-diagnostics";
import { captureLandingAttribution, recordFirstMeaningfulSessionOnce } from "@/lib/economic-events";
import { clearSessionRestoredFlag, trackSessionRestoredOnce } from "@/lib/telemetry";
import { clearPwaCachesOnLogout, isRunningStandalonePwa } from "@/lib/pwa";
import { clearPushNotificationsOnSignOut } from "@/lib/push-notifications";
import { clearOfflineQueue } from "@/lib/offline-queue";
import { clearOfflineUserDataOnLogout } from "@/lib/offline-store";
import { releaseAllRealtimeSubscriptions } from "@/lib/realtime";
import { clearPrivateDmSignedUrlCache } from "@/lib/storage";

const AUTH_LOGOUT_SYNC_KEY = "ping_auth_logout_sync_v1";

let intentionalSignOut = false;

export function markIntentionalSignOut(): void {
  intentionalSignOut = true;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(AUTH_LOGOUT_SYNC_KEY, String(Date.now()));
    } catch {
      // Ignore storage write failures in restricted browsing contexts
    }
  }
}

type AuthCtx = {
  user: User | null;
  ready: boolean;
  profile: Profile | null;
  profileLoading: boolean;
  profileError: string | null;
  sessionExpired: boolean;
  clearSessionExpired: () => void;
  refreshProfile: () => void;
};
const Ctx = createContext<AuthCtx>({
  user: null,
  ready: false,
  profile: null,
  profileLoading: false,
  profileError: null,
  sessionExpired: false,
  clearSessionExpired: () => {},
  refreshProfile: () => {},
});

function isTransientAuthNetworkError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return true;
  }
  if (!err || typeof err !== "object") return false;
  const status = (err as { status?: unknown }).status;
  if (typeof status === "number" && (status === 400 || status === 401 || status === 403)) {
    return false;
  }
  const code = String((err as { code?: unknown }).code ?? "").toLowerCase();
  if (
    code.includes("invalid_grant") ||
    code.includes("refresh_token_not_found") ||
    code.includes("session_not_found") ||
    code.includes("bad_jwt")
  ) {
    return false;
  }
  const msg = String((err as { message?: unknown }).message ?? "").toLowerCase();
  return (
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("network request failed") ||
    msg.includes("load failed") ||
    msg.includes("timeout") ||
    msg.includes("abort") ||
    msg.includes("offline")
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const allowFirebasePreviewAuth =
    typeof window !== "undefined" && isFirebaseWebPreviewAuthAllowed(window.location.hostname);
  const [supabaseUser, setSupabaseUser] = useState<User | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [supabaseReady, setSupabaseReady] = useState(false);
  const [firebaseReady, setFirebaseReady] = useState(!allowFirebasePreviewAuth);
  const [sessionExpired, setSessionExpired] = useState(false);
  const wasSignedInRef = useRef(false);
  const activeSupabaseUserIdRef = useRef<string | null>(null);
  const prevFirebaseUidRef = useRef<string | null>(null);
  const qc = useQueryClient();
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;

  useEffect(() => {
    let active = true;
    captureLandingAttribution();

    const cleanupLocalUserState = () => {
      clearSessionRestoredFlag();
      clearPrivateDmSignedUrlCache();
      clearOfflineQueue();
      releaseAllRealtimeSubscriptions();
      void clearOfflineUserDataOnLogout();
      void clearPwaCachesOnLogout();
      void clearPushNotificationsOnSignOut();
      qc.removeQueries({ queryKey: ["my-profile"] });
      qc.removeQueries({ queryKey: ["user-entitlements"] });
    };

    const resolveValidSession = async (opts: { markExpiredOnInvalid: boolean }) => {
      try {
        const { data: s, error } = await supabase.auth.getSession();
        if (!active) return;
        if (error) {
          if (opts.markExpiredOnInvalid) setSessionExpired(true);
          await supabase.auth.signOut({ scope: "local" }).catch(() => {});
          if (active) {
            activeSupabaseUserIdRef.current = null;
            setSupabaseUser(null);
            setSupabaseReady(true);
          }
          return;
        }

        const session = s.session;
        if (session?.expires_at && session.expires_at * 1000 <= Date.now()) {
          // Offline cold-open survival: if the device is offline, preserve the cached
          // local session instead of signing the user out and wiping offline snapshots/drafts.
          if (typeof navigator !== "undefined" && navigator.onLine === false && session.user) {
            wasSignedInRef.current = true;
            activeSupabaseUserIdRef.current = session.user.id;
            setSupabaseUser(session.user);
            setSupabaseReady(true);
            return;
          }

          // Attempt token refresh first if a refresh token exists before declaring expiry
          if (
            session.refresh_token &&
            typeof supabase.auth.refreshSession === "function"
          ) {
            const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
            if (!active) return;
            if (!refreshErr && refreshed?.session?.user) {
              wasSignedInRef.current = true;
              activeSupabaseUserIdRef.current = refreshed.session.user.id;
              setSessionExpired(false);
              setSupabaseUser(refreshed.session.user);
              setSupabaseReady(true);
              return;
            }
            if (refreshErr && isTransientAuthNetworkError(refreshErr) && session.user) {
              wasSignedInRef.current = true;
              activeSupabaseUserIdRef.current = session.user.id;
              setSupabaseUser(session.user);
              setSupabaseReady(true);
              return;
            }
          }

          const { data: userData, error: userErr } = await supabase.auth.getUser();
          if (!active) return;
          if (userErr && isTransientAuthNetworkError(userErr) && session.user) {
            wasSignedInRef.current = true;
            activeSupabaseUserIdRef.current = session.user.id;
            setSupabaseUser(session.user);
            setSupabaseReady(true);
            return;
          }
          if (userErr || !userData.user) {
            if (opts.markExpiredOnInvalid) setSessionExpired(true);
            await supabase.auth.signOut({ scope: "local" }).catch(() => {});
            if (active) {
              activeSupabaseUserIdRef.current = null;
              setSupabaseUser(null);
              setSupabaseReady(true);
            }
            return;
          }
          wasSignedInRef.current = true;
          activeSupabaseUserIdRef.current = userData.user.id;
          setSupabaseUser(userData.user);
          setSupabaseReady(true);
          return;
        }

        const restoredUser = session?.user ?? null;
        const prevUserId = activeSupabaseUserIdRef.current;
        if (restoredUser) {
          wasSignedInRef.current = true;
        }
        activeSupabaseUserIdRef.current = restoredUser?.id ?? null;
        setSupabaseUser(restoredUser);
        setSupabaseReady(true);

        if (prevUserId !== (restoredUser?.id ?? null)) {
          if (!restoredUser) {
            cleanupLocalUserState();
          }
          routerRef.current.invalidate();
          if (restoredUser) {
            qc.invalidateQueries();
          }
        }
      } catch {
        if (active) {
          setSupabaseReady(true);
        }
      }
    };

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      const nextUser = session?.user ?? null;
      activeSupabaseUserIdRef.current = nextUser?.id ?? null;
      setSupabaseUser(nextUser);
      setSupabaseReady(true);

      if (nextUser) {
        wasSignedInRef.current = true;
        setSessionExpired(false);
        intentionalSignOut = false;
      }

      if (event === "SIGNED_OUT") {
        cleanupLocalUserState();
        if (wasSignedInRef.current && !intentionalSignOut && !prevFirebaseUidRef.current) {
          setSessionExpired(true);
        }
        if (!prevFirebaseUidRef.current) {
          wasSignedInRef.current = false;
          intentionalSignOut = false;
        }
      }

      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        routerRef.current.invalidate();
        if (event !== "SIGNED_OUT") qc.invalidateQueries();
      }
    });

    // Multi-tab session synchronization: mirror sign-outs and sign-ins across open tabs
    const handleStorageSync = (e: StorageEvent) => {
      if (!active) return;
      if (e.key === AUTH_LOGOUT_SYNC_KEY) {
        intentionalSignOut = true;
        wasSignedInRef.current = false;
        activeSupabaseUserIdRef.current = null;
        setSessionExpired(false);
        setSupabaseUser(null);
        cleanupLocalUserState();
        routerRef.current.invalidate();
        return;
      }
      if (e.key && /^sb-.+-auth-token$/i.test(e.key)) {
        if (!e.newValue) {
          const hadUser = Boolean(activeSupabaseUserIdRef.current);
          activeSupabaseUserIdRef.current = null;
          setSupabaseUser(null);
          cleanupLocalUserState();
          if (hadUser && !intentionalSignOut) {
            setSessionExpired(true);
          }
          wasSignedInRef.current = false;
          intentionalSignOut = false;
          routerRef.current.invalidate();
        } else {
          void resolveValidSession({ markExpiredOnInvalid: false });
        }
      }
    };

    // Re-check session validity when user returns to a backgrounded tab
    const handleVisibilityChange = () => {
      if (!active || document.visibilityState !== "visible") return;
      if (!activeSupabaseUserIdRef.current) return;
      void resolveValidSession({ markExpiredOnInvalid: true });
    };

    if (typeof window !== "undefined") {
      window.addEventListener("storage", handleStorageSync);
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }

    // Firebase preview auth is strictly opt-in on non-production preview hosts only.
    // On production web (www.justping.cv) and standard deployments, Supabase is the sole auth provider.
    const unsubscribeFirebase = allowFirebasePreviewAuth
      ? subscribeFirebaseAuth((nextFbUser) => {
          if (!active) return;
          const prevUid = prevFirebaseUidRef.current;
          const nextUid = nextFbUser?.uid ?? null;
          prevFirebaseUidRef.current = nextUid;
          setFirebaseUser(nextFbUser);
          setFirebaseReady(true);

          if (nextFbUser) {
            wasSignedInRef.current = true;
            setSessionExpired(false);
            intentionalSignOut = false;
            if (prevUid !== nextUid) {
              routerRef.current.invalidate();
              qc.invalidateQueries({ queryKey: ["my-profile"] });
            }
          } else if (prevUid && !nextUid) {
            clearSessionRestoredFlag();
            clearOfflineQueue();
            void clearOfflineUserDataOnLogout();
            void clearPushNotificationsOnSignOut();
            qc.removeQueries({ queryKey: ["my-profile"] });
            routerRef.current.invalidate();
          }
        })
      : () => {};

    void resolveValidSession({ markExpiredOnInvalid: true });
    return () => {
      active = false;
      data.subscription.unsubscribe();
      unsubscribeFirebase();
      if (typeof window !== "undefined") {
        window.removeEventListener("storage", handleStorageSync);
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
    };
  }, [qc, allowFirebasePreviewAuth]);

  const user = useMemo<User | null>(() => {
    if (supabaseUser) return supabaseUser;
    if (allowFirebasePreviewAuth && firebaseUser) return mapFirebaseUserToAuthUser(firebaseUser);
    return null;
  }, [supabaseUser, firebaseUser, allowFirebasePreviewAuth]);

  const ready = supabaseReady && firebaseReady;

  const profileQ = useQuery({
    queryKey: ["my-profile", user?.id, isFirebaseAuthUser(user) ? "firebase" : "supabase"],
    enabled: !!user,
    retry: 1,
    queryFn: async () => {
      if (!user) return null;
      if (allowFirebasePreviewAuth && isFirebaseAuthUser(user) && firebaseUser) {
        try {
          return await loadOrCreateFirebaseUserProfile(firebaseUser);
        } catch {
          return mapFirebaseProfileToPingProfile(buildFirebaseProfileFields(firebaseUser));
        }
      }

      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();
      if (error) throw error;
      if (data) return data as Profile;

      // Recover cleanly if a newly created OAuth/email user has not synced public.profiles yet
      return await ensureClientProfileRow(user);
    },
  });

  useEffect(() => {
    if (ready && user && !profileQ.isLoading && profileQ.data && !needsOnboarding(profileQ.data)) {
      trackSessionRestoredOnce(false);
      recordFirstMeaningfulSessionOnce(user.id);
    }
  }, [ready, user, profileQ.isLoading, profileQ.data]);

  // Lightweight authenticated presence heartbeat for reliable Admin online-now & DAU/WAU/MAU telemetry
  useEffect(() => {
    if (!ready || !user || isFirebaseAuthUser(user) || typeof window === "undefined") return;
    const surface = isRunningStandalonePwa() ? "pwa" : "web";
    const beat = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void Promise.resolve(
        (supabase as any).rpc("record_presence_heartbeat", { p_surface: surface }),
      ).catch(() => {});
    };
    beat();
    const timer = window.setInterval(beat, 120_000);
    return () => window.clearInterval(timer);
  }, [ready, user]);

  const profileError =
    Boolean(user) && profileQ.isError ? sanitizeErrorMessage(profileQ.error) : null;

  return (
    <Ctx.Provider
      value={{
        user,
        ready,
        profile: profileQ.data ?? null,
        profileLoading: Boolean(user) && profileQ.isLoading,
        profileError,
        sessionExpired,
        clearSessionExpired: () => setSessionExpired(false),
        refreshProfile: () => profileQ.refetch(),
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);
