import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from 'node:fs';
import { writeFile, rename, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { config } from '../config.js';

/**
 * Two-tier TTL cache: in-memory (fast) + optional disk persistence (survives
 * restart). Only entries with a long TTL (>= persist.minTtlSeconds) are written
 * to disk — there's no point persisting 15s live data. Writes are debounced and
 * atomic (temp file + rename), so a crash never corrupts the cache file.
 *
 * Single-flight de-duplication: 50 concurrent callers for the same key issue ONE
 * upstream request and share the promise — critical for a 100-req/day provider.
 */
interface Entry<T> {
  value: T;
  expiresAt: number;
  persist: boolean;
}

interface PersistOptions {
  path: string;
  minTtlSeconds: number;
  flushIntervalMs: number;
}

export class TtlCache {
  private store = new Map<string, Entry<unknown>>();
  private inflight = new Map<string, Promise<unknown>>();
  private persist: PersistOptions | null;
  private dirty = false;
  private flushing = false;

  constructor(persist?: PersistOptions) {
    this.persist = persist ?? null;
    if (this.persist) {
      this.load();
      const timer = setInterval(() => void this.maybeFlush(), this.persist.flushIntervalMs);
      timer.unref(); // never keep the process alive just for the flush loop
    }
  }

  get<T>(key: string): T | undefined {
    const e = this.store.get(key);
    if (!e) return undefined;
    if (e.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return e.value as T;
  }

  set<T>(key: string, value: T, ttlSeconds: number): void {
    const persist = this.persist != null && ttlSeconds >= this.persist.minTtlSeconds;
    this.store.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000, persist });
    if (persist) this.dirty = true;
  }

  /**
   * Return cached value, or run `loader` once (de-duped) and cache its result.
   * Concurrent callers with the same key await the same in-flight promise.
   */
  async wrap<T>(key: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T> {
    const cached = this.get<T>(key);
    if (cached !== undefined) return cached;

    const existing = this.inflight.get(key);
    if (existing) return existing as Promise<T>;

    const p = (async () => {
      try {
        const value = await loader();
        this.set(key, value, ttlSeconds);
        return value;
      } finally {
        this.inflight.delete(key);
      }
    })();

    this.inflight.set(key, p);
    return p;
  }

  clear(): void {
    this.store.clear();
    this.inflight.clear();
  }

  /** Counts for /health: total live entries and how many are disk-persisted. */
  stats(): { entries: number; persisted: number; persistFile: string | null } {
    const now = Date.now();
    let persisted = 0;
    for (const e of this.store.values()) if (e.persist && e.expiresAt > now) persisted++;
    return { entries: this.store.size, persisted, persistFile: this.persist?.path ?? null };
  }

  // ── persistence ───────────────────────────────────────────────────────────
  private load(): void {
    if (!this.persist) return;
    try {
      if (!existsSync(this.persist.path)) return;
      const data = JSON.parse(readFileSync(this.persist.path, 'utf8')) as {
        entries?: Record<string, { v: unknown; e: number }>;
      };
      const now = Date.now();
      for (const [k, e] of Object.entries(data.entries ?? {})) {
        if (e && typeof e.e === 'number' && e.e > now) {
          this.store.set(k, { value: e.v, expiresAt: e.e, persist: true });
        }
      }
    } catch {
      // Corrupt/partial cache file → start fresh, never crash the server.
    }
  }

  private serialize(): string {
    const now = Date.now();
    const entries: Record<string, { v: unknown; e: number }> = {};
    for (const [k, e] of this.store) {
      if (e.persist && e.expiresAt > now) entries[k] = { v: e.value, e: e.expiresAt };
    }
    return JSON.stringify({ version: 1, savedAt: now, entries });
  }

  private async maybeFlush(): Promise<void> {
    if (!this.persist || !this.dirty || this.flushing) return;
    this.flushing = true;
    this.dirty = false;
    const { path } = this.persist;
    try {
      await mkdir(dirname(path), { recursive: true });
      const tmp = `${path}.tmp`;
      await writeFile(tmp, this.serialize(), 'utf8');
      await rename(tmp, path); // atomic on the same filesystem
    } catch {
      this.dirty = true; // retry on the next tick
    } finally {
      this.flushing = false;
    }
  }

  /** Synchronous flush for graceful shutdown (process is about to exit). */
  flushSync(): void {
    if (!this.persist || !this.dirty) return;
    const { path } = this.persist;
    try {
      mkdirSync(dirname(path), { recursive: true });
      const tmp = `${path}.tmp`;
      writeFileSync(tmp, this.serialize(), 'utf8');
      renameSync(tmp, path);
      this.dirty = false;
    } catch {
      // best effort
    }
  }
}

export const cache = new TtlCache(
  config.cache.persist
    ? {
        path: `${config.cache.dir}/http-cache.json`,
        minTtlSeconds: config.cache.persistMinTtl,
        flushIntervalMs: config.cache.flushIntervalMs,
      }
    : undefined,
);
