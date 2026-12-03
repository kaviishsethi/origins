import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DiskCache } from '../src/cache.ts';

const TTL = 1_000;

function makeDir(t: { after: (fn: () => void) => void }): string {
  const dir = mkdtempSync(join(tmpdir(), 'origins-cache-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('fresh entries are served from disk', (t) => {
  const dir = makeDir(t);
  let now = 1_000;
  const cache = new DiskCache({ dir, now: () => now });

  cache.set('price', { usd: 1 }, TTL);
  now += 400;

  assert.deepEqual(cache.get<{ usd: number }>('price'), {
    value: { usd: 1 },
    fresh: true,
    ageMs: 400,
  });
});

test('expired entries are stale and getOrFetch refreshes them', async (t) => {
  const dir = makeDir(t);
  let now = 1_000;
  const cache = new DiskCache({ dir, now: () => now });

  cache.set('price', 'old', TTL);
  now += TTL;

  const hit = cache.get<string>('price');
  assert.equal(hit?.fresh, false);
  assert.equal(hit?.ageMs, TTL);

  let calls = 0;
  const value = await cache.getOrFetch('price', TTL, async () => {
    calls += 1;
    return 'new';
  });

  assert.equal(value, 'new');
  assert.equal(calls, 1);
  assert.equal(cache.get('price')?.value, 'new');
});

test('getOrFetch honors the caller TTL over the stored one', async (t) => {
  const dir = makeDir(t);
  let now = 1_000;
  const cache = new DiskCache({ dir, now: () => now });

  cache.set('price', 'old', 60_000);
  now += 1_000;

  let calls = 0;
  const value = await cache.getOrFetch('price', 500, async () => {
    calls += 1;
    return 'new';
  });

  assert.equal(value, 'new');
  assert.equal(calls, 1);
});

test('entries survive a new cache instance on the same directory', (t) => {
  const dir = makeDir(t);
  const now = () => 5_000;

  new DiskCache({ dir, now }).set('world', { sol: 1 }, 10_000);
  const reopened = new DiskCache({ dir, now });

  assert.deepEqual(reopened.get<{ sol: number }>('world')?.value, { sol: 1 });
  assert.equal(reopened.get('world')?.fresh, true);
});

test('concurrent misses share one fetch', async (t) => {
  const dir = makeDir(t);
  const cache = new DiskCache({ dir, now: () => 0 });
  let calls = 0;

  const fetcher = async () => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 25));
    return 'payload';
  };

  const results = await Promise.all(
    Array.from({ length: 5 }, () => cache.getOrFetch('same-key', TTL, fetcher)),
  );

  assert.equal(calls, 1);
  assert.deepEqual(results, ['payload', 'payload', 'payload', 'payload', 'payload']);
});

test('failed refreshes can fall back to the expired entry', async (t) => {
  const dir = makeDir(t);
  let now = 1_000;
  const cache = new DiskCache({ dir, now: () => now });

  cache.set('price', 'cached', TTL);
  now += TTL + 1;

  const value = await cache.getOrFetch(
    'price',
    TTL,
    async () => {
      throw new Error('upstream down');
    },
    { allowStaleOnError: true },
  );
  assert.equal(value, 'cached');

  await assert.rejects(
    cache.getOrFetch('price', TTL, async () => {
      throw new Error('upstream down');
    }),
    /upstream down/,
  );
});

test('the cache prunes the oldest entries beyond its budget', (t) => {
  const dir = makeDir(t);
  let now = 1_000;
  const cache = new DiskCache({ dir, maxEntries: 3, now: () => now });

  for (let i = 0; i < 6; i += 1) {
    cache.set(`k${i}`, i, 60_000);
    now += 1;
  }

  const survivors = [0, 1, 2, 3, 4, 5].filter((i) => cache.get(`k${i}`) !== null);
  assert.deepEqual(survivors, [3, 4, 5]);
  assert.equal(readdirSync(dir).filter((name) => name.endsWith('.json')).length, 3);
});
