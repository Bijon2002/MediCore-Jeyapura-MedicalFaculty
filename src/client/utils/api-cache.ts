/**
 * Lightweight two-tier cache (in-memory + localStorage) to dramatically reduce
 * Supabase PostgREST egress on repeat navigations and page reloads.
 */
interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

export class ApiCache {
  private memory = new Map<string, CacheEntry<unknown>>();
  private prefix: string;
  private ttlMs: number;

  constructor(namespace: string, ttlMs: number) {
    this.prefix = `medcore_cache_${namespace}_`;
    this.ttlMs = ttlMs;
  }

  get<T>(key: string): T | null {
    const now = Date.now();
    const fullKey = this.prefix + key;

    // 1. Fast in-memory check
    const memEntry = this.memory.get(fullKey) as CacheEntry<T> | undefined;
    if (memEntry) {
      if (now - memEntry.timestamp < this.ttlMs) {
        return memEntry.data;
      }
      this.memory.delete(fullKey);
    }

    // 2. Persistent localStorage check (survives page refreshes!)
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(fullKey);
        if (raw) {
          const parsed = JSON.parse(raw) as CacheEntry<T>;
          if (parsed && now - parsed.timestamp < this.ttlMs) {
            this.memory.set(fullKey, parsed);
            return parsed.data;
          }
          window.localStorage.removeItem(fullKey);
        }
      } catch {
        // Ignore storage read errors
      }
    }

    return null;
  }

  set<T>(key: string, data: T): void {
    const fullKey = this.prefix + key;
    const entry: CacheEntry<T> = { data, timestamp: Date.now() };
    this.memory.set(fullKey, entry);

    if (typeof window !== 'undefined') {
      try {
        const serialized = JSON.stringify(entry);
        // Guard against filling localStorage with very large payloads (e.g. legacy base64 rows)
        if (serialized.length < 500_000) {
          window.localStorage.setItem(fullKey, serialized);
        }
      } catch {
        // Storage quota exceeded — keep in-memory cache only
      }
    }
  }

  clear(): void {
    this.memory.clear();
    if (typeof window !== 'undefined') {
      try {
        const keysToRemove: string[] = [];
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (k && k.startsWith(this.prefix)) {
            keysToRemove.push(k);
          }
        }
        keysToRemove.forEach((k) => window.localStorage.removeItem(k));
      } catch {
        // Ignore storage errors
      }
    }
  }
}
