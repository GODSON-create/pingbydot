/**
 * PING Offline Persistence Layer (IndexedDB + Safe LocalStorage Fallback)
 *
 * Provides durable, typed client-side persistence so users can continue browsing
 * cached feeds, Clips, profiles, and editing drafts even without an active
 * internet connection, and sync queued actions once connectivity returns.
 *
 * Security & privacy invariants:
 * - Never stores authentication tokens, passwords, or private encryption keys.
 * - Enforces TTL expiration and bounded entry counts to prevent quota exhaustion.
 * - `clearOfflineUserDataOnLogout()` wipes all user-scoped caches, drafts, and queues
 *   on sign-out so shared devices never leak another user's cached content.
 */

export type OfflineStoreName = "kv_cache" | "drafts" | "mutation_queue";

export interface OfflineEnvelope<T = unknown> {
  key: string;
  value: T;
  updatedAt: number;
  expiresAt: number | null;
  scope?: string | null;
}

export interface OfflineSnapshotMeta<T> {
  data: T;
  updatedAt: number;
  isStale: boolean;
}

const DB_NAME = "ping_offline_db_v1";
const DB_VERSION = 1;
const STORE_NAMES: readonly OfflineStoreName[] = ["kv_cache", "drafts", "mutation_queue"];
const LS_FALLBACK_PREFIX = "ping_idb_fallback_v1:";
const DEFAULT_SNAPSHOT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_FALLBACK_ENTRIES_PER_STORE = 80;

let dbPromise: Promise<IDBDatabase | null> | null = null;
const memoryFallback = new Map<string, string>();

function makeFallbackKey(store: OfflineStoreName, key: string): string {
  return `${LS_FALLBACK_PREFIX}${store}:${key}`;
}

function getFallbackPrefix(store: OfflineStoreName): string {
  return `${LS_FALLBACK_PREFIX}${store}:`;
}

export function isIndexedDbAvailable(): boolean {
  try {
    return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
  } catch {
    return false;
  }
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const name of STORE_NAMES) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, { keyPath: "key" });
          }
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      request.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

function readFallbackRaw(fullKey: string): string | null {
  if (typeof window !== "undefined") {
    try {
      const val = window.localStorage.getItem(fullKey);
      if (val !== null) return val;
    } catch {
      // Fall through to in-memory map
    }
  }
  return memoryFallback.get(fullKey) ?? null;
}

function writeFallbackRaw(store: OfflineStoreName, fullKey: string, serialized: string): void {
  memoryFallback.set(fullKey, serialized);
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(fullKey, serialized);
    pruneFallbackStore(store);
  } catch {
    // Attempt eviction and retry once on quota exceeded
    pruneFallbackStore(store, Math.floor(MAX_FALLBACK_ENTRIES_PER_STORE / 2));
    try {
      window.localStorage.setItem(fullKey, serialized);
    } catch {
      // Keep in-memory copy
    }
  }
}

function removeFallbackRaw(fullKey: string): void {
  memoryFallback.delete(fullKey);
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(fullKey);
  } catch {
    // Ignore
  }
}

function pruneFallbackStore(store: OfflineStoreName, limit = MAX_FALLBACK_ENTRIES_PER_STORE): void {
  if (typeof window === "undefined") return;
  try {
    const prefix = getFallbackPrefix(store);
    const items: Array<{ key: string; updatedAt: number }> = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(prefix)) continue;
      const raw = window.localStorage.getItem(k);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as Partial<OfflineEnvelope>;
        items.push({ key: k, updatedAt: Number(parsed.updatedAt ?? 0) });
      } catch {
        items.push({ key: k, updatedAt: 0 });
      }
    }
    if (items.length <= limit) return;
    items.sort((a, b) => a.updatedAt - b.updatedAt);
    const toRemove = items.slice(0, items.length - limit);
    for (const entry of toRemove) {
      window.localStorage.removeItem(entry.key);
      memoryFallback.delete(entry.key);
    }
  } catch {
    // Ignore
  }
}

export function isEnvelopeExpired(
  envelope: Pick<OfflineEnvelope, "expiresAt">,
  nowMs = Date.now(),
): boolean {
  return envelope.expiresAt !== null && envelope.expiresAt <= nowMs;
}

export async function offlinePut<T>(
  store: OfflineStoreName,
  key: string,
  value: T,
  options?: { ttlMs?: number | null; scope?: string | null },
): Promise<void> {
  const cleanKey = key.trim().slice(0, 180);
  if (!cleanKey) return;

  const now = Date.now();
  const ttlMs = options?.ttlMs;
  const envelope: OfflineEnvelope<T> = {
    key: cleanKey,
    value,
    updatedAt: now,
    expiresAt: typeof ttlMs === "number" && ttlMs > 0 ? now + ttlMs : null,
    scope: options?.scope ?? null,
  };

  const db = await openDatabase();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(store, "readwrite");
        tx.objectStore(store).put(envelope);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write failed"));
      });
      return;
    } catch {
      // Fallback transparently to localStorage / memory
    }
  }

  writeFallbackRaw(store, makeFallbackKey(store, cleanKey), JSON.stringify(envelope));
}

export async function offlineGet<T>(
  store: OfflineStoreName,
  key: string,
  options?: { allowExpired?: boolean },
): Promise<OfflineEnvelope<T> | null> {
  const cleanKey = key.trim().slice(0, 180);
  if (!cleanKey) return null;

  let envelope: OfflineEnvelope<T> | null = null;
  const db = await openDatabase();
  if (db) {
    try {
      envelope = await new Promise<OfflineEnvelope<T> | null>((resolve, reject) => {
        const tx = db.transaction(store, "readonly");
        const req = tx.objectStore(store).get(cleanKey);
        req.onsuccess = () => resolve((req.result as OfflineEnvelope<T> | undefined) ?? null);
        req.onerror = () => reject(req.error ?? new Error("IndexedDB read failed"));
      });
    } catch {
      envelope = null;
    }
  }

  if (!envelope) {
    const raw = readFallbackRaw(makeFallbackKey(store, cleanKey));
    if (raw) {
      try {
        envelope = JSON.parse(raw) as OfflineEnvelope<T>;
      } catch {
        envelope = null;
      }
    }
  }

  if (!envelope) return null;
  if (!options?.allowExpired && isEnvelopeExpired(envelope)) {
    void offlineDelete(store, cleanKey);
    return null;
  }
  return envelope;
}

export async function offlineDelete(store: OfflineStoreName, key: string): Promise<void> {
  const cleanKey = key.trim().slice(0, 180);
  if (!cleanKey) return;

  removeFallbackRaw(makeFallbackKey(store, cleanKey));
  const db = await openDatabase();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(store, "readwrite");
        tx.objectStore(store).delete(cleanKey);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("IndexedDB delete failed"));
      });
    } catch {
      // Best-effort
    }
  }
}

export async function offlineClearStore(store: OfflineStoreName): Promise<void> {
  const prefix = getFallbackPrefix(store);
  for (const key of Array.from(memoryFallback.keys())) {
    if (key.startsWith(prefix)) memoryFallback.delete(key);
  }
  if (typeof window !== "undefined") {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(prefix)) keysToRemove.push(k);
      }
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // Ignore
    }
  }

  const db = await openDatabase();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(store, "readwrite");
        tx.objectStore(store).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("IndexedDB clear failed"));
      });
    } catch {
      // Best-effort
    }
  }
}

/**
 * Saves a read-only feed/Clips/profile snapshot for seamless offline viewing.
 */
export async function saveOfflineSnapshot<T>(
  snapshotKey: string,
  data: T,
  ttlMs = DEFAULT_SNAPSHOT_TTL_MS,
): Promise<void> {
  await offlinePut("kv_cache", snapshotKey, data, { ttlMs, scope: "snapshot" });
}

/**
 * Loads a cached read snapshot. When the device is offline, expired snapshots can still
 * be displayed (marked `isStale: true`) so the user never sees a blank screen.
 */
export async function loadOfflineSnapshot<T>(
  snapshotKey: string,
  options?: { allowStaleWhenOffline?: boolean },
): Promise<OfflineSnapshotMeta<T> | null> {
  const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
  const allowExpired = Boolean(options?.allowStaleWhenOffline && isOffline);
  const env = await offlineGet<T>("kv_cache", snapshotKey, { allowExpired });
  if (!env) return null;
  return {
    data: env.value,
    updatedAt: env.updatedAt,
    isStale: isEnvelopeExpired(env),
  };
}

/**
 * Persists a composer draft (Ping, Clip, Moment, Signal, Hub) in IndexedDB.
 */
export async function saveOfflineDraft<T>(draftKey: string, draft: T): Promise<void> {
  await offlinePut("drafts", draftKey, draft, { ttlMs: 7 * 24 * 60 * 60 * 1000, scope: "draft" });
}

export async function loadOfflineDraft<T>(draftKey: string): Promise<T | null> {
  const env = await offlineGet<T>("drafts", draftKey);
  return env ? env.value : null;
}

export async function deleteOfflineDraft(draftKey: string): Promise<void> {
  await offlineDelete("drafts", draftKey);
}

/**
 * Clears all offline caches, drafts, and queued mutations on logout to protect user privacy
 * on shared browsers/devices.
 */
export async function clearOfflineUserDataOnLogout(): Promise<void> {
  await Promise.all(STORE_NAMES.map((store) => offlineClearStore(store)));
}
