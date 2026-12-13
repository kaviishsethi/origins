// Offline tests for the Helius wallet facts and the two Wrapped cards they feed. No key, no network.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aggregateCounterparties, brandOf, parseFundedBy, topCounterpartyAddresses, walletSideSwap, weeklyDates } from '../src/helius.ts';
import { heliusSwapAsTrade } from '../src/wallet.ts';
import type { RawIdentity } from '../src/helius.ts';
import type { RawTransfer } from '../src/wallet.ts';

const SELF = 'Se1f111111111111111111111111111111111111111';
const solClose = (): number => 200;

const transfer = (direction: 'in' | 'out', other: string, o: { usd?: number; sol?: number; date?: string } = {}): RawTransfer => ({
  attributes: {
    direction,
    block_timestamp: `${o.date ?? '2026-06-01'}T12:00:00Z`,
    from_address: direction === 'in' ? other : SELF,
    to_address: direction === 'in' ? SELF : other,
    ...(o.usd !== undefined ? { value_usd: String(o.usd), symbol: 'USDC' } : { symbol: 'SOL', amount: String(o.sol ?? 0) }),
  },
});

test('weekly dates step 7 days and always end on the last day', () => {
  const dates = weeklyDates('2025-12-05', '2026-12-04');
  assert.equal(dates[0], '2025-12-05');
  assert.equal(dates[1], '2025-12-12');
  assert.equal(dates[dates.length - 1], '2026-12-04');
  assert.equal(dates.length, 53);
  assert.equal(new Set(dates).size, dates.length);
});

test('brands merge hot wallets and deposit tags, and drop unknown or malicious entities', () => {
  assert.deepEqual(brandOf({ name: 'Binance Hot Wallet 2', category: 'Centralized Exchange' }), { name: 'Binance', category: 'Centralized Exchange' });
  assert.deepEqual(brandOf({ name: 'Crypto.com Hot Wallet 1', category: 'Centralized Exchange' }), { name: 'Crypto.com', category: 'Centralized Exchange' });
  assert.deepEqual(brandOf({ type: 'unknown', tags: ['Kraken Deposit'] }), { name: 'Kraken', category: 'Centralized Exchange' });
  assert.deepEqual(brandOf({ type: 'unknown', tags: ['Fireblocks Custody'] }), { name: 'Fireblocks', category: 'Custodian' });
  assert.equal(brandOf({ type: 'protocol', name: 'Relay Solver', category: 'Cross-chain Bridge' })?.name, 'Relay');
  assert.equal(brandOf({ type: 'protocol', name: 'Jupiter Aggregator Auth 3', category: 'DeFi' }), null, 'swap plumbing is not a gateway');
  assert.equal(brandOf({ type: 'wallet', name: 'Pump AMM FLUTE-WSOL Market', category: 'Market' }), null);
  assert.equal(brandOf({ type: 'unknown', tags: ['Jup.ag User'] }), null);
  assert.equal(brandOf({ type: 'unknown', tags: [] }), null);
  assert.equal(brandOf({ name: 'Fake Airdrop', category: 'Scammer' }), null);
  assert.equal(brandOf(undefined), null);
});

test('counterparties: brands merged across addresses, SOL priced at the close, dust-size brands dropped', () => {
  const ids = new Map<string, RawIdentity>([
    ['Bin1', { name: 'Binance Hot Wallet 1', category: 'Centralized Exchange' }],
    ['Bin2', { name: 'Binance Hot Wallet 2', category: 'Centralized Exchange' }],
    ['KrkD', { type: 'unknown', tags: ['Kraken Deposit'] }],
    ['Tiny', { name: 'Tiny Bridge', category: 'Cross-chain Bridge' }],
  ]);
  const rows = [
    transfer('in', 'Bin1', { sol: 2 }),
    transfer('in', 'Bin2', { usd: 150 }),
    transfer('out', 'KrkD', { usd: 300 }),
    transfer('out', 'Tiny', { usd: 4 }),
    transfer('out', 'Anon', { usd: 9000 }),
    transfer('in', SELF, { usd: 50 }),
  ];
  assert.deepEqual(aggregateCounterparties(rows, SELF, ids, solClose), [
    { name: 'Binance', category: 'Centralized Exchange', volumeUsd: 550, inUsd: 550, outUsd: 0, transfers: 2 },
    { name: 'Kraken', category: 'Centralized Exchange', volumeUsd: 300, inUsd: 0, outUsd: 300, transfers: 1 },
  ]);
  assert.deepEqual(topCounterpartyAddresses(rows, SELF, solClose, 2), ['Anon', 'Bin1']);
});

test('funded-by is kept only when the funder is a named entity', () => {
  assert.deepEqual(parseFundedBy({ funderName: 'Crypto.com Hot Wallet 1', funderType: 'Centralized Exchange', amount: 4.9995, date: '2022-11-30T19:21:16.000Z' }), {
    name: 'Crypto.com',
    category: 'Centralized Exchange',
    amountSol: 4.9995,
    date: '2022-11-30',
  });
  assert.equal(parseFundedBy({ funderName: null, amount: 1, date: '2024-01-01T00:00:00Z' }), null);
  assert.equal(parseFundedBy(null), null);
});

const W = '11111111111111111111111111111112';
const WSOL = 'So11111111111111111111111111111111111111112';
const MEME = '59YH6xMemeMint1111111111111111111111111111';

test('wallet-side swap: a Pump.fun sell (SOL arrives as a lamport change, fee added back) is a sell for SOL', () => {
  // From a real tx checked on 2026-12-04: tokens out, +0.01297 SOL net of a 0.001005 SOL fee.
  const swap = walletSideSwap({
    signature: 'sig1', timestamp: 1790000000, type: 'SWAP', fee: 1_005_000, feePayer: W,
    accountData: [
      { account: W, nativeBalanceChange: 12_970_284 },
      { account: 'ata', nativeBalanceChange: 0, tokenBalanceChanges: [{ userAccount: W, mint: MEME, rawTokenAmount: { tokenAmount: '-524951027816', decimals: 6 } }] },
    ],
  }, W);
  assert.deepEqual(swap, { signature: 'sig1', timestamp: 1790000000, fromMint: MEME, fromAmount: 524951.027816, toMint: WSOL, toAmount: 0.013975284 });
});

test('wallet-side swap: gasless (relayer pays) still counts; watching, rent-only and failed txs do not', () => {
  const gasless = walletSideSwap({
    signature: 'g', timestamp: 1, type: 'SWAP', fee: 5000, feePayer: 'Relayer',
    accountData: [{ account: 'a', tokenBalanceChanges: [
      { userAccount: W, mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', rawTokenAmount: { tokenAmount: '-25000000', decimals: 6 } },
      { userAccount: W, mint: MEME, rawTokenAmount: { tokenAmount: '9000000', decimals: 6 } },
    ] }],
  }, W);
  assert.equal(gasless?.fromMint, 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');
  assert.equal(gasless?.fromAmount, 25);
  const watched = { signature: 'x', timestamp: 1, type: 'SWAP', accountData: [{ account: W, nativeBalanceChange: 1_000 }] };
  assert.equal(walletSideSwap(watched, W), null, 'someone else swapped and sent a dust ping');
  const rentOnly = { signature: 'r', timestamp: 1, type: 'SWAP', feePayer: W, fee: 5000, accountData: [{ account: W, nativeBalanceChange: -2_044_280 }, { account: 'b', tokenBalanceChanges: [{ userAccount: W, mint: MEME, rawTokenAmount: { tokenAmount: '5', decimals: 0 } }] }] };
  assert.equal(walletSideSwap(rentOnly, W), null, 'opening a token account is not paying for the token');
  assert.equal(walletSideSwap({ signature: 'f', timestamp: 1, type: 'SWAP', transactionError: { InstructionError: [2, 'Custom'] }, accountData: [{ account: W, nativeBalanceChange: -1e9 }] }, W), null, 'a failed swap moved nothing');
  assert.equal(walletSideSwap({ signature: 't', timestamp: 1, type: 'TRANSFER' }, W), null);
});

test('a Helius-only swap becomes a priced trade row with no pool (never votes for Home DEX)', () => {
  const row = heliusSwapAsTrade({ signature: 's', timestamp: Date.parse('2026-06-01T12:00:00Z') / 1000, fromMint: WSOL, fromAmount: 2, toMint: MEME, toAmount: 100 }, W, () => 150);
  assert.equal(row.attributes?.kind, 'buy');
  assert.equal(row.attributes?.volume_in_usd, '300');
  assert.equal(row.attributes?.pool_dex, undefined);
  assert.equal(row.attributes?.tx_hash, 's');
  const tokenForToken = heliusSwapAsTrade({ signature: 't', timestamp: 1780000000, fromMint: MEME, fromAmount: 1, toMint: 'Other', toAmount: 1 }, W, () => 150);
  assert.equal(tokenForToken.attributes?.volume_in_usd, '0');
});

test('gateways value unpriced native SOL and canonical USDC from raw amounts, never a copied ticker', () => {
  const input: RawTransfer[] = [
    { attributes: { direction: 'in', from_address: 'A', token_address: WSOL, amount_raw: '500000000', decimals: 9, block_timestamp: '2026-02-01T00:00:00Z' } },
    { attributes: { direction: 'out', to_address: 'A', token_address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', amount_raw: '12000000', decimals: 6 } },
    { attributes: { direction: 'in', from_address: 'A', token_address: 'fake', symbol: 'SOL', amount: '15000', block_timestamp: '2026-02-01T00:00:00Z' } },
  ];
  const ids = new Map([['A', { name: 'Gateway', type: 'exchange' }]]);
  const [row] = aggregateCounterparties(input, SELF, ids, solClose);
  assert.equal(row?.volumeUsd, 112);
  assert.equal(row?.transfers, 2);
});
