// The only place that talks to CoinGecko (docs/adr/0001). The key never leaves the server.
// Plan "pro" (Analyst and up) uses pro-api.coingecko.com; "demo" uses the public host with a demo key.

import { DiskCache } from './cache.ts';

export type Plan = 'pro' | 'demo';

export interface CoinGeckoConfig {
  apiKey: string | undefined;
  plan: Plan;
}

export function configFromEnv(env: NodeJS.ProcessEnv = process.env): CoinGeckoConfig {
  const plan = env.COINGECKO_PLAN === 'demo' ? 'demo' : 'pro';
  return { apiKey: env.COINGECKO_API_KEY || undefined, plan };
}

export function baseUrl(plan: Plan): string {
  return plan === 'pro' ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
}

export function keyHeader(plan: Plan): string {
  return plan === 'pro' ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key';
}

export function buildRequest(
  cfg: CoinGeckoConfig,
  path: string,
  params: Record<string, string | number | boolean | undefined> = {},
): { url: string; headers: Record<string, string> } {
  if (!path.startsWith('/')) throw new Error(`CoinGecko path must start with "/": ${path}`);
  const url = new URL(baseUrl(cfg.plan) + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));
  const headers: Record<string, string> = { accept: 'application/json' };
  if (cfg.apiKey) headers[keyHeader(cfg.plan)] = cfg.apiKey;
  return { url: url.toString(), headers };
}

export class CoinGeckoError extends Error {
  readonly status: number;
  readonly path: string;
  readonly body?: string;
  readonly retryAfterMs?: number;

  constructor(
    message: string,
    details: { status: number; path: string; body?: string; retryAfterMs?: number },
  ) {
    super(message);
    this.name = 'CoinGeckoError';
    this.status = details.status;
    this.path = details.path;
    this.body = details.body;
    this.retryAfterMs = details.retryAfterMs;
  }

  get retryable(): boolean {
    return this.status === 429 || this.status >= 500;
  }
}

// A small queue keeps a burst of visitors inside the Analyst plan's 500 req/min: upstream calls are
// latency-bound (0.2–10 s each), so 10 in flight is still far under the rate limit; 429s retry.
const MAX_CONCURRENT = 10;
const MAX_RETRIES = 2;
const RETRY_BASE_MS = 250;
const MAX_RETRY_WAIT_MS = 10_000;

class RequestQueue {
  private free: number;
  private readonly waiting: Array<() => void> = [];

  constructor(size: number) {
    this.free = size;
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    await this.acquire();
    try {
      return await task();
    } finally {
      this.release();
    }
  }

  private async acquire(): Promise<void> {
    if (this.free > 0) {
      this.free--;
      return;
    }
    // The releasing task hands its slot directly to this waiter; no extra accounting needed.
    await new Promise<void>((resolve) => this.waiting.push(resolve));
  }

  private release(): void {
    const next = this.waiting.shift();
    if (next) next();
    else this.free++;
  }
}

const queue = new RequestQueue(MAX_CONCURRENT);

// Lazy so importing buildRequest in offline tests never touches the disk.
let sharedCache: DiskCache | undefined;
function cache(): DiskCache {
  sharedCache ??= new DiskCache();
  return sharedCache;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function retryAfterMs(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, MAX_RETRY_WAIT_MS);
  const at = Date.parse(header);
  if (Number.isFinite(at)) return Math.min(Math.max(0, at - Date.now()), MAX_RETRY_WAIT_MS);
  return undefined;
}

function retryDelayMs(error: unknown, attempt: number): number {
  if (error instanceof CoinGeckoError && error.retryAfterMs !== undefined) return error.retryAfterMs;
  return RETRY_BASE_MS * 2 ** attempt;
}

/** One polite fetch: retry 429/5xx (and network errors) twice with exponential backoff. */
async function fetchJson(
  url: string,
  headers: Record<string, string>,
  path: string,
): Promise<unknown> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0) await sleep(retryDelayMs(lastError, attempt - 1));

    try {
      // A hung connection would hold a queue slot forever; it is retried like any network error.
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) {
        const body = (await res.text()).slice(0, 300);
        const error = new CoinGeckoError(
          `CoinGecko ${res.status} on ${path}${body ? `: ${body}` : ''}`,
          { status: res.status, path, body, retryAfterMs: retryAfterMs(res.headers.get('retry-after')) },
        );
        if (!error.retryable || attempt === MAX_RETRIES) throw error;
        lastError = error;
        continue;
      }
      return (await res.json()) as unknown;
    } catch (err) {
      if (err instanceof CoinGeckoError) throw err;
      lastError = err;
      if (attempt === MAX_RETRIES) throw err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`CoinGecko request failed on ${path}`);
}

/**
 * GET a CoinGecko path, deduped through the shared disk cache. Successful bodies stay fresh for
 * `ttlMs`; an expired body is still served if the upstream is transiently unavailable.
 */
export async function cgGet<T = unknown>(
  cfg: CoinGeckoConfig,
  path: string,
  params: Record<string, string | number | boolean | undefined> = {},
  ttlMs = 60_000,
): Promise<T> {
  const { url, headers } = buildRequest(cfg, path, params);
  return cache().getOrFetch<T>(
    `GET ${url}`,
    ttlMs,
    async () => (await queue.run(() => fetchJson(url, headers, path))) as T,
    { allowStaleOnError: true },
  );
}

/** Like cgGet, but a 404 (unknown token, pool or wallet) is a normal "nothing here" answer. */
export async function cgGetOptional<T = unknown>(
  cfg: CoinGeckoConfig,
  path: string,
  params: Record<string, string | number | boolean | undefined> = {},
  ttlMs = 60_000,
): Promise<T | null> {
  try {
    return await cgGet<T>(cfg, path, params, ttlMs);
  } catch (err) {
    if (err instanceof CoinGeckoError && err.status === 404) return null;
    throw err;
  }
}

/**
 * GET without the disk cache, still through the polite queue. For large bodies (a coin's whole market
 * chart) that the caller reduces to a small derived value and caches itself.
 */
export async function cgGetUncached<T = unknown>(
  cfg: CoinGeckoConfig,
  path: string,
  params: Record<string, string | number | boolean | undefined> = {},
): Promise<T> {
  const { url, headers } = buildRequest(cfg, path, params);
  return (await queue.run(() => fetchJson(url, headers, path))) as T;
}
