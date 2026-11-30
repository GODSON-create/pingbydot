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
  mapFirebaseProfileToPingProfile,
  mapFirebaseUserToAuthUser,
} from "@/lib/google-oauth-helpers";
import { captureLandingAttribution, recordFirstMeaningfulSessionOnce } from "@/lib/economic-events";
import { clearSessionRestoredFlag, trackSessionRestoredOnce } from "@/lib/telemetry";
import { clearPwaCachesOnLogout, isRunningStandalonePwa } from "@/lib/pwa";
import { clearPushNotificationsOnSignOut } from "@/lib/push-notifications";
import { clearOfflineQueue } from "@/lib/offline-queue";
import { clearOfflineUserDataOnLogout } from "@/lib/offline-store";
import { releaseAllRealtimeSubscriptions } from "@/lib/realtime";
import { clearPrivateDmSignedUrlCache } from "@/lib/storage";

let intentionalSignOut = false;

export function markIntentionalSignOut(): void {
  intentionalSignOut = true;
}

type AuthCtx = {
  user: User | null;
  ready: boolean;
  profile: Profile | null;
  profileLoading: boolean;
  sessionExpired: boolean;
  clearSessionExpired: () => void;
  refreshProfile: () => void;
};
const Ctx = createContext<AuthCtx>({
  user: null,
  ready: false,
  profile: null,
  profileLoading: false,
  sessionExpired: false,
  clearSessionExpired: () => {},
  refreshProfile: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [supabaseUser, setSupabaseUser] = useState<User | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [supabaseReady, setSupabaseReady] = useState(false);
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const wasSignedInRef = useRef(false);
  const prevFirebaseUidRef = useRef<string | null>(null);
  const qc = useQueryClient();
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;

  useEffect(() => {
    let active = true;
    captureLandingAttribution();

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      const nextUser = session?.user ?? null;
      setSupabaseUser(nextUser);
      setSupabaseReady(true);

      if (nextUser) {
        wasSignedInRef.current = true;
        setSessionExpired(false);
        intentionalSignOut = false;
      }

      if (event === "SIGNED_OUT") {
        clearSessionRestoredFlag();
        clearPrivateDmSignedUrlCache();
        clearOfflineQueue();
        releaseAllRealtimeSubscriptions();
        void clearOfflineUserDataOnLogout();
        void clearPwaCachesOnLogout();
        void clearPushNotificationsOnSignOut();
        qc.removeQueries({ queryKey: ["my-profile"] });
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

    const restoreSession = async () => {
      try {
        const { data: s, error } = await supabase.auth.getSession();
        if (!active) return;
        if (error) {
          setSessionExpired(true);
          await supabase.auth.signOut({ scope: "local" }).catch(() => {});
          if (active) {
            setSupabaseUser(null);
            setSupabaseReady(true);
          }
          return;
        }

        const session = s.session;
        if (session?.expires_at && session.expires_at * 1000 <= Date.now()) {
          const { data: userData, error: userErr } = await supabase.auth.getUser();
          if (!active) return;
          if (userErr || !userData.user) {
            setSessionExpired(true);
            await supabase.auth.signOut({ scope: "local" }).catch(() => {});
            if (active) {
              setSupabaseUser(null);
              setSupabaseReady(true);
            }
            return;
          }
          wasSignedInRef.current = true;
          setSupabaseUser(userData.user);
          setSupabaseReady(true);
          return;
        }

        const restoredUser = session?.user ?? null;
        if (restoredUser) {
          wasSignedInRef.current = true;
        }
        setSupabaseUser(restoredUser);
        setSupabaseReady(true);
      } catch {
        if (active) {
          setSupabaseUser(null);
          setSupabaseReady(true);
        }
      }
    };

    const unsubscribeFirebase = subscribeFirebaseAuth((nextFbUser) => {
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
    });

    void restoreSession();
    return () => {
      active = false;
      data.subscription.unsubscribe();
      unsubscribeFirebase();
    };
  }, [qc]);

  const user = useMemo<User | null>(() => {
    if (supabaseUser) return supabaseUser;
    if (firebaseUser) return mapFirebaseUserToAuthUser(firebaseUser);
    return null;
  }, [supabaseUser, firebaseUser]);

  const ready = supabaseReady && firebaseReady;

  const profileQ = useQuery({
    queryKey: ["my-profile", user?.id, isFirebaseAuthUser(user) ? "firebase" : "supabase"],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return null;
      if (isFirebaseAuthUser(user) && firebaseUser) {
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

  return (
    <Ctx.Provider
      value={{
        user,
        ready,
        profile: profileQ.data ?? null,
        profileLoading: Boolean(user) && profileQ.isLoading,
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
