import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface PostgresChangeBinding {
  event: "*" | "INSERT" | "UPDATE" | "DELETE";
  schema: string;
  table: string;
  filter?: string;
  callback: (payload: Record<string, unknown>) => void;
}

export interface PostgresSubscriptionHandle {
  channel: ReturnType<typeof supabase.channel> | null;
  unsubscribe: () => void;
}

let channelSequence = 0;

/**
 * Generates a unique monotonic Realtime channel topic for `postgres_changes` subscriptions.
 *
 * Supabase's `RealtimeClient.channel(topic)` reuses any existing channel with the same topic
 * still present in `this.channels` — including channels currently subscribed by another mounted
 * component or awaiting async `removeChannel()` teardown during React Strict Mode / fast route
 * transitions. Calling `.on("postgres_changes", ...)` on a reused subscribed channel throws:
 *   `cannot add postgres_changes callbacks for realtime:<topic> after subscribe().`
 *
 * Because Postgres Changes filters are server-bound by `{ schema, table, filter }` rather than
 * the client topic name, a unique monotonic topic prevents any collision across lifecycles.
 */
export function createUniqueRealtimeTopic(prefix: string): string {
  channelSequence += 1;
  return `${prefix}:s${channelSequence}`;
}

export function safeRemoveChannel(
  channel: ReturnType<typeof supabase.channel> | null | undefined,
): Promise<unknown> {
  if (!channel || typeof supabase?.removeChannel !== "function") {
    return Promise.resolve();
  }
  try {
    return Promise.resolve(supabase.removeChannel(channel)).catch(() => undefined);
  } catch {
    return Promise.resolve();
  }
}

/**
 * Subscribes safely to one or more `postgres_changes` bindings:
 * - Always creates a fresh unique channel topic.
 * - Registers ALL `.on("postgres_changes", ...)` callbacks BEFORE calling `.subscribe()`.
 * - Guards callbacks against firing after unmount.
 * - Triggers `onReconnect` when recovering from `CHANNEL_ERROR`, `TIMED_OUT`, or `CLOSED`.
 * - Degrades gracefully without throwing if Realtime is unavailable or blocked.
 */
export function subscribePostgresChanges(options: {
  topicPrefix: string;
  bindings: PostgresChangeBinding[];
  onReconnect?: () => void;
  onStatusChange?: (status: string) => void;
}): PostgresSubscriptionHandle {
  if (typeof supabase?.channel !== "function" || options.bindings.length === 0) {
    return { channel: null, unsubscribe: () => {} };
  }

  let active = true;
  let tornDown = false;
  let hadDrop = false;
  let channel: ReturnType<typeof supabase.channel> | null = null;

  try {
    const topic = createUniqueRealtimeTopic(options.topicPrefix);
    let builder = supabase.channel(topic);

    for (const binding of options.bindings) {
      const filterConfig: Record<string, string> = {
        event: binding.event,
        schema: binding.schema,
        table: binding.table,
      };
      if (binding.filter) {
        filterConfig["filter"] = binding.filter;
      }
      builder = builder.on("postgres_changes" as any, filterConfig as any, (payload: unknown) => {
        if (!active) return;
        binding.callback((payload ?? {}) as Record<string, unknown>);
      });
    }

    channel = builder;
    builder.subscribe((status: string) => {
      if (!active) return;
      options.onStatusChange?.(status);
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        hadDrop = true;
      } else if (status === "SUBSCRIBED" && hadDrop) {
        hadDrop = false;
        options.onReconnect?.();
      }
    });
  } catch (err) {
    console.warn(`[Realtime] Unavailable for ${options.topicPrefix}; continuing without live updates:`, err);
    if (channel) {
      void safeRemoveChannel(channel);
      channel = null;
    }
    return { channel: null, unsubscribe: () => {} };
  }

  return {
    channel,
    unsubscribe: () => {
      if (tornDown) return;
      tornDown = true;
      active = false;
      const toRemove = channel;
      channel = null;
      void safeRemoveChannel(toRemove);
    },
  };
}

/* -------------------------------------------------------------------------- */
/*          SINGLE-OWNER REF-COUNTED GLOBAL INBOX REALTIME MANAGER            */
/* -------------------------------------------------------------------------- */

interface InboxRealtimeEntry {
  userId: string;
  refCount: number;
  queryClients: Set<QueryClient>;
  handle: PostgresSubscriptionHandle;
}

const activeInboxSubscriptions = new Map<string, InboxRealtimeEntry>();

/**
 * Acquires the single shared Inbox Realtime subscription for `userId`.
 * Guarantees at most ONE active Realtime channel per user even if multiple mounted
 * trees or tests invoke `useInboxRealtime(userId)` concurrently, and cleanly releases
 * the channel when the last consumer unmounts or when auth changes.
 */
export function acquireInboxRealtimeSubscription(
  userId: string,
  queryClient: QueryClient,
): () => void {
  let entry = activeInboxSubscriptions.get(userId);
  if (entry) {
    entry.refCount += 1;
    entry.queryClients.add(queryClient);
  } else {
    const queryClients = new Set<QueryClient>([queryClient]);
    const invalidateAll = () => {
      for (const qc of queryClients) {
        void qc.invalidateQueries({ queryKey: ["user-conversations"] });
      }
    };

    const handle = subscribePostgresChanges({
      topicPrefix: `dm_inbox:${userId}`,
      bindings: [
        {
          event: "INSERT",
          schema: "public",
          table: "private_messages",
          callback: invalidateAll,
        },
        {
          event: "UPDATE",
          schema: "public",
          table: "conversation_members",
          filter: `user_id=eq.${userId}`,
          callback: invalidateAll,
        },
      ],
      onReconnect: invalidateAll,
    });

    entry = {
      userId,
      refCount: 1,
      queryClients,
      handle,
    };
    activeInboxSubscriptions.set(userId, entry);
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    const current = activeInboxSubscriptions.get(userId);
    if (!current || current !== entry) return;
    current.refCount -= 1;
    if (current.refCount <= 0) {
      activeInboxSubscriptions.delete(userId);
      current.queryClients.clear();
      current.handle.unsubscribe();
    }
  };
}

export function getActiveInboxSubscriptionCount(): number {
  return activeInboxSubscriptions.size;
}

/* -------------------------------------------------------------------------- */
/*            REF-COUNTED & TEARDOWN-SAFE SHARED PRESENCE ROOMS               */
/* -------------------------------------------------------------------------- */

export type PresenceStateMap = Record<string, Array<Record<string, unknown>>>;

interface PresenceRoomEntry {
  roomName: string;
  presenceKey: string;
  refCount: number;
  subscribed: boolean;
  channel: ReturnType<typeof supabase.channel> | null;
  listeners: Set<(state: PresenceStateMap) => void>;
  pendingTrack: Record<string, unknown> | null;
  aborted: boolean;
}

const activePresenceRooms = new Map<string, PresenceRoomEntry>();
const pendingPresenceTeardowns = new Map<string, Promise<unknown>>();

export interface SharedPresenceHandle {
  track: (payload: Record<string, unknown>) => Promise<void>;
  untrack: () => Promise<void>;
  release: () => void;
}

/**
 * Safely manages a shared Presence room (`dm-presence:*`, `hub-presence:*`).
 * Because peers must join the exact same room topic to exchange presence, this manager:
 * - Ref-counts active consumers on the room topic so `.on("presence", ...)` is NEVER called twice.
 * - Awaits any in-flight `removeChannel()` teardown on the same room topic before re-creating it,
 *   preventing `cannot add presence callbacks for ... after subscribe()` under React Strict Mode
 *   or rapid conversation/hub switching.
 * - Degrades safely without throwing if Realtime is unavailable.
 */
export function acquireSharedPresenceChannel(options: {
  roomName: string;
  presenceKey: string;
  onSync: (state: PresenceStateMap) => void;
  onSubscribed?: (handle: Pick<SharedPresenceHandle, "track" | "untrack">) => void;
}): SharedPresenceHandle {
  const { roomName, presenceKey, onSync, onSubscribed } = options;

  let entry = activePresenceRooms.get(roomName);
  const readPresenceState = (
    chan: ReturnType<typeof supabase.channel> | null,
  ): PresenceStateMap => {
    if (!chan || typeof (chan as any).presenceState !== "function") return {};
    try {
      return ((chan as any).presenceState() ?? {}) as PresenceStateMap;
    } catch {
      return {};
    }
  };

  const track = async (payload: Record<string, unknown>) => {
    const current = activePresenceRooms.get(roomName);
    if (!current) return;
    current.pendingTrack = payload;
    if (!current.subscribed || !current.channel) return;
    try {
      await current.channel.track(payload);
    } catch {
      // Ignore transient presence tracking failures
    }
  };

  const untrack = async () => {
    const current = activePresenceRooms.get(roomName);
    if (!current) return;
    current.pendingTrack = null;
    if (!current.channel || typeof current.channel.untrack !== "function") return;
    try {
      await current.channel.untrack();
    } catch {
      // Ignore transient untrack failures
    }
  };

  if (entry && entry.presenceKey === presenceKey && !entry.aborted) {
    entry.refCount += 1;
    entry.listeners.add(onSync);
    if (entry.subscribed) {
      onSync(readPresenceState(entry.channel));
      onSubscribed?.({ track, untrack });
    }
  } else {
    const newEntry: PresenceRoomEntry = {
      roomName,
      presenceKey,
      refCount: 1,
      subscribed: false,
      channel: null,
      listeners: new Set([onSync]),
      pendingTrack: null,
      aborted: false,
    };
    activePresenceRooms.set(roomName, newEntry);
    entry = newEntry;

    const startRoom = () => {
      if (newEntry.aborted || activePresenceRooms.get(roomName) !== newEntry) return;
      if (typeof supabase?.channel !== "function") return;

      try {
        const channel = supabase.channel(roomName, {
          config: { presence: { key: presenceKey } },
        });
        newEntry.channel = channel;

        const notify = () => {
          if (newEntry.aborted) return;
          const snapshot = readPresenceState(channel);
          for (const listener of newEntry.listeners) {
            listener(snapshot);
          }
        };

        channel
          .on("presence", { event: "sync" }, notify)
          .on("presence", { event: "join" }, notify)
          .on("presence", { event: "leave" }, notify)
          .subscribe((status: string) => {
            if (newEntry.aborted) return;
            if (status === "SUBSCRIBED") {
              newEntry.subscribed = true;
              notify();
              if (newEntry.pendingTrack) {
                void track(newEntry.pendingTrack);
              }
              onSubscribed?.({ track, untrack });
            } else if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
              newEntry.subscribed = false;
            }
          });
      } catch (err) {
        console.warn(`[Realtime] Presence unavailable for ${roomName}:`, err);
      }
    };

    const existingTeardown = pendingPresenceTeardowns.get(roomName);
    if (existingTeardown) {
      void existingTeardown.finally(() => {
        startRoom();
      });
    } else {
      startRoom();
    }
  }

  let released = false;
  const targetEntry = entry;
  return {
    track,
    untrack,
    release: () => {
      if (released) return;
      released = true;
      targetEntry.listeners.delete(onSync);
      targetEntry.refCount -= 1;
      if (targetEntry.refCount <= 0) {
        targetEntry.aborted = true;
        if (activePresenceRooms.get(roomName) === targetEntry) {
          activePresenceRooms.delete(roomName);
        }
        const chan = targetEntry.channel;
        targetEntry.channel = null;
        if (chan) {
          const teardown = safeRemoveChannel(chan).finally(() => {
            if (pendingPresenceTeardowns.get(roomName) === teardown) {
              pendingPresenceTeardowns.delete(roomName);
            }
          });
          pendingPresenceTeardowns.set(roomName, teardown);
        }
      }
    },
  };
}

/**
 * Releases all managed Inbox & Presence Realtime subscriptions cleanly (called on sign-out or test reset).
 */
export function releaseAllRealtimeSubscriptions(): void {
  for (const entry of activeInboxSubscriptions.values()) {
    entry.queryClients.clear();
    entry.handle.unsubscribe();
  }
  activeInboxSubscriptions.clear();

  for (const [roomName, entry] of activePresenceRooms.entries()) {
    entry.aborted = true;
    entry.listeners.clear();
    const chan = entry.channel;
    entry.channel = null;
    if (chan) {
      const teardown = safeRemoveChannel(chan).finally(() => {
        if (pendingPresenceTeardowns.get(roomName) === teardown) {
          pendingPresenceTeardowns.delete(roomName);
        }
      });
      pendingPresenceTeardowns.set(roomName, teardown);
    }
  }
  activePresenceRooms.clear();
}
