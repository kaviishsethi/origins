// The only place that talks to CoinGecko (docs/adr/0001). The key never leaves the server.
// Plan "pro" (Analyst and up) uses pro-api.coingecko.com; "demo" uses the public host with a demo key.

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

// A small in-memory cache so every visitor shares one set of calls. The fetch-and-cache pipeline
// (Roadmap, phase 1) replaces this with a persistent cache.
const cache = new Map<string, { at: number; body: unknown }>();

export async function cgGet<T = unknown>(
  cfg: CoinGeckoConfig,
  path: string,
  params: Record<string, string | number | boolean | undefined> = {},
  ttlMs = 60_000,
): Promise<T> {
  const { url, headers } = buildRequest(cfg, path, params);
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttlMs) return hit.body as T;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`CoinGecko ${res.status} on ${path}: ${(await res.text()).slice(0, 200)}`);
  const body = (await res.json()) as T;
  cache.set(url, { at: Date.now(), body });
  return body;
}
