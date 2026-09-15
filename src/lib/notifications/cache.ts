type CacheEntry<T> = { value: T; expiresAt: number };

const store = new Map<string, CacheEntry<unknown>>();
const DEFAULT_TTL_MS = 45_000;

export function getCachedNotificationPayload<T>(key: string): T | null {
  const hit = store.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    store.delete(key);
    return null;
  }
  return hit.value as T;
}

export function setCachedNotificationPayload<T>(
  key: string,
  value: T,
  ttlMs = DEFAULT_TTL_MS
) {
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
}

export function invalidateNotificationCache(prefix?: string) {
  if (!prefix) {
    store.clear();
    return;
  }
  Array.from(store.keys()).forEach((key) => {
    if (key.startsWith(prefix)) store.delete(key);
  });
}
