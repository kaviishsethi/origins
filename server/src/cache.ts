// The one cache every visitor shares (docs/adr/0001): the server owns the CoinGecko calls, so the
// cheapest place to dedupe them is a small persistent JSON cache on the server's own disk.
//
// Keys are hashed with SHA-256 so a URL can never escape the cache directory. Each file records its
// own TTL and a bounded entry budget keeps the directory tiny on a laptop. All state lives under
// server/data/cache/ (the repository ignores data/).

import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_DIR = fileURLToPath(new URL('../data/cache', import.meta.url));
const DEFAULT_MAX_ENTRIES = 2400;

export interface CacheEntry<T> {
  key: string;
  cachedAt: number;
  ttlMs: number;
  value: T;
}

export interface CacheHit<T> {
  value: T;
  /** True when the entry is still inside its TTL. */
  fresh: boolean;
  ageMs: number;
}

export interface GetOrFetchOptions {
  /** Serve an expired entry when the upstream request fails, instead of throwing. */
  allowStaleOnError?: boolean;
}

export interface DiskCacheOptions {
  /** Cache directory. Defaults to server/data/cache; tests pass an isolated temp dir. */
  dir?: string;
  /** Maximum number of `.json` files kept on disk. Oldest entries are pruned first. */
  maxEntries?: number;
  /** Injectable clock, for deterministic TTL tests. */
  now?: () => number;
}

export class DiskCache {
  readonly dir: string;
  readonly maxEntries: number;

  private readonly now: () => number;
  /** One promise per key, so parallel visitors share a single upstream call. */
  private readonly inFlight = new Map<string, Promise<unknown>>();
  /**
   * File name → cachedAt, so pruning a full cache parses each file at most once per process instead of
   * every file on every write. Files written by another instance are read the first time they are seen.
   */
  private readonly ages = new Map<string, number>();

  constructor(options: DiskCacheOptions = {}) {
    this.dir = resolve(options.dir ?? DEFAULT_DIR);
    this.maxEntries = Math.max(1, Math.floor(options.maxEntries ?? DEFAULT_MAX_ENTRIES));
    this.now = options.now ?? Date.now;
    mkdirSync(this.dir, { recursive: true });
  }

  /**
   * Read an entry. Expired entries are still returned (`fresh: false`) so callers can choose to
   * serve them when the upstream is down. Returns null when the key is absent or unreadable.
   */
  get<T>(key: string): CacheHit<T> | null {
    const path = this.pathFor(key);
    let raw: string;
    try {
      raw = readFileSync(path, 'utf8');
    } catch {
      return null;
    }

    let entry: CacheEntry<T>;
    try {
      entry = JSON.parse(raw) as CacheEntry<T>;
    } catch {
      this.remove(path);
      return null;
    }

    if (
      !entry ||
      entry.key !== key ||
      typeof entry.cachedAt !== 'number' ||
      typeof entry.ttlMs !== 'number'
    ) {
      this.remove(path);
      return null;
    }

    const ageMs = Math.max(0, this.now() - entry.cachedAt);
    return { value: entry.value, fresh: ageMs < entry.ttlMs, ageMs };
  }

  /** Write an entry atomically (temp file + rename), then prune if the budget is exceeded. */
  set<T>(key: string, value: T, ttlMs: number): void {
    mkdirSync(this.dir, { recursive: true });
    const path = this.pathFor(key);
    const entry: CacheEntry<T> = {
      key,
      cachedAt: this.now(),
      ttlMs: Math.max(0, ttlMs),
      value,
    };
    const tmp = `${path}.${process.pid}.${randomUUID()}.tmp`;
    try {
      writeFileSync(tmp, JSON.stringify(entry));
      renameSync(tmp, path);
    } catch (err) {
      this.remove(tmp);
      throw err;
    }
    this.ages.set(basename(path), entry.cachedAt);
    this.prune();
  }

  /**
   * Read-through cache with in-flight coalescing: concurrent callers for the same key await one
   * fetcher. On failure, `allowStaleOnError` can fall back to the expired entry (if any).
   */
  async getOrFetch<T>(
    key: string,
    ttlMs: number,
    fetcher: () => Promise<T>,
    options: GetOrFetchOptions = {},
  ): Promise<T> {
    const stale = this.get<T>(key);
    // Honor the caller's TTL, not only the one stored with the entry: a request that needs a
    // shorter freshness window must not be served a still-"fresh" older entry.
    if (stale && stale.ageMs < ttlMs) return stale.value;

    const existing = this.inFlight.get(key) as Promise<T> | undefined;
    if (existing) return existing;

    const run = this.fetchAndStore(key, ttlMs, fetcher, stale, options);
    const tracked = run.finally(() => {
      if (this.inFlight.get(key) === tracked) this.inFlight.delete(key);
    });
    this.inFlight.set(key, tracked);
    return tracked;
  }

  private async fetchAndStore<T>(
    key: string,
    ttlMs: number,
    fetcher: () => Promise<T>,
    stale: CacheHit<T> | null,
    options: GetOrFetchOptions,
  ): Promise<T> {
    try {
      const value = await fetcher();
      this.set(key, value, ttlMs);
      return value;
    } catch (err) {
      if (options.allowStaleOnError) {
        // Another caller may have written a value while we were waiting upstream.
        const fallback = stale ?? this.get<T>(key);
        if (fallback) return fallback.value;
      }
      throw err;
    }
  }

  /** Remove the oldest entries until at most `maxEntries` files remain. */
  private prune(): void {
    let names: string[];
    try {
      names = readdirSync(this.dir).filter((name) => name.endsWith('.json'));
    } catch {
      return;
    }
    if (names.length <= this.maxEntries) return;

    const present = new Set(names);
    for (const name of this.ages.keys()) if (!present.has(name)) this.ages.delete(name);
    const ranked = names.map((name) => {
      const path = join(this.dir, name);
      let cachedAt = this.ages.get(name);
      if (cachedAt === undefined) {
        cachedAt = 0;
        try {
          const entry = JSON.parse(readFileSync(path, 'utf8')) as CacheEntry<unknown>;
          if (typeof entry.cachedAt === 'number') cachedAt = entry.cachedAt;
        } catch {
          // A corrupt file is the oldest thing we can delete.
        }
        this.ages.set(name, cachedAt);
      }
      return { name, path, cachedAt };
    });
    ranked.sort((a, b) => a.cachedAt - b.cachedAt);

    let excess = names.length - this.maxEntries;
    for (const { name, path } of ranked) {
      if (excess <= 0) break;
      this.remove(path);
      this.ages.delete(name);
      excess--;
    }
  }

  private pathFor(key: string): string {
    const hash = createHash('sha256').update(key).digest('hex');
    return join(this.dir, `${hash}.json`);
  }

  private remove(path: string): void {
    try {
      rmSync(path, { force: true });
    } catch {
      // The cache is best-effort; a failed delete must never break a request.
    }
  }
}
