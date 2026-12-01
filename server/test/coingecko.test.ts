import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildRequest, configFromEnv } from '../src/coingecko.ts';

test('pro plan uses the pro host and pro key header', () => {
  const { url, headers } = buildRequest({ apiKey: 'k', plan: 'pro' }, '/simple/price', { ids: 'solana', x: undefined });
  assert.equal(url, 'https://pro-api.coingecko.com/api/v3/simple/price?ids=solana');
  assert.equal(headers['x-cg-pro-api-key'], 'k');
});

test('demo plan uses the public host and demo key header', () => {
  const { url, headers } = buildRequest({ apiKey: 'k', plan: 'demo' }, '/onchain/networks/solana/new_pools');
  assert.equal(url, 'https://api.coingecko.com/api/v3/onchain/networks/solana/new_pools');
  assert.equal(headers['x-cg-demo-api-key'], 'k');
});

test('no key sends no key header', () => {
  const { headers } = buildRequest({ apiKey: undefined, plan: 'pro' }, '/ping');
  assert.deepEqual(Object.keys(headers), ['accept']);
});

test('plan defaults to pro', () => {
  assert.equal(configFromEnv({}).plan, 'pro');
  assert.equal(configFromEnv({ COINGECKO_PLAN: 'demo' }).plan, 'demo');
});
