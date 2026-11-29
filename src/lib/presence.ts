import { useEffect, useState, useCallback, useRef } from "react";
import { useAuth } from "@/lib/auth";
import { useUserPrivacy } from "@/lib/privacy";
import {
  acquireSharedPresenceChannel,
  type PresenceStateMap,
  type SharedPresenceHandle,
} from "@/lib/realtime";

export interface ActivePresenceMember {
  user_id: string;
  username?: string;
  display_name?: string;
  avatar_url?: string | null;
  active_at: number;
}

export function useHubPresence(hubId: string | undefined) {
  const { user } = useAuth();
  const { preferences } = useUserPrivacy(user?.id);
  const [activeMembers, setActiveMembers] = useState<Record<string, ActivePresenceMember>>({});
  const handleRef = useRef<SharedPresenceHandle | null>(null);

  const canBroadcastPresence = Boolean(user && preferences.active_presence_enabled);

  const updatePresenceState = useCallback((state: PresenceStateMap) => {
    const active: Record<string, ActivePresenceMember> = {};
    for (const key of Object.keys(state)) {
      const presences = state[key];
      if (presences && presences.length > 0) {
        const latest = presences[presences.length - 1];
        if (latest && typeof latest["user_id"] === "string") {
          active[latest["user_id"]] = latest as unknown as ActivePresenceMember;
        }
      }
    }
    setActiveMembers(active);
  }, []);

  useEffect(() => {
    const userId = user?.id;
    if (!hubId || !userId) {
      setActiveMembers({});
      return;
    }

    const trackPresence = async (room: Pick<SharedPresenceHandle, "track">) => {
      if (canBroadcastPresence && document.visibilityState === "visible") {
        await room.track({
          user_id: userId,
          active_at: Date.now(),
        });
      }
    };

    const handle = acquireSharedPresenceChannel({
      roomName: `hub-presence:${hubId}`,
      presenceKey: userId,
      onSync: updatePresenceState,
      onSubscribed: (room) => {
        void trackPresence(room);
      },
    });
    handleRef.current = handle;

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void trackPresence(handle);
      } else {
        void handle.untrack();
      }
    };

    const handleWindowBlur = () => {
      void handle.untrack();
    };

    const handleWindowFocus = () => {
      void trackPresence(handle);
    };

    const handleBeforeUnload = () => {
      void handle.untrack();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("focus", handleWindowFocus);
    window.addEventListener("beforeunload", handleBeforeUnload);

    // Heartbeat every 25 seconds
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void trackPresence(handle);
      }
    }, 25000);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("focus", handleWindowFocus);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      handleRef.current = null;
      // Releases shared room and tears down via supabase.removeChannel when refCount reaches 0
      handle.release();
    };
  }, [hubId, user?.id, canBroadcastPresence, updatePresenceState]);

  const isUserActivelyReading = useCallback(
    (userId: string) => {
      return Boolean(activeMembers[userId]);
    },
    [activeMembers],
  );

  return {
    activeMembers,
    activeCount: Object.keys(activeMembers).length,
    isUserActivelyReading,
  };
}
