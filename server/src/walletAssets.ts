import { SOL_ADDRESS, NATIVE_SOL_ADDRESS } from '../../shared/solanaAddress.ts';

export const STABLE_MINTS = new Set(['EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCecxQwNYb']);

export interface RawTransfer {
  id?: string;
  attributes?: {
    block_timestamp?: string;
    direction?: string;
    token_address?: string;
    amount?: string | null;
    amount_raw?: string;
    decimals?: number;
    name?: string;
    symbol?: string;
    from_address?: string;
    to_address?: string;
    tx_hash?: string;
    value_usd?: string | null;
    price_usd?: string;
  };
}

/** A ticker can identify SOL only when the provider gave no mint. */
export function isSolLike(symbol: string | undefined, address: string | undefined): boolean {
  if (address) return address === SOL_ADDRESS || address === NATIVE_SOL_ADDRESS;
  return /^(w?sol)$/i.test(symbol ?? '');
}

export function transferAmount(transfer: RawTransfer): number {
  const a = transfer.attributes;
  if (a?.amount != null && a.amount !== '') return Number(a.amount);
  if (!a?.amount_raw || a.decimals == null || !Number.isInteger(a.decimals) || a.decimals < 0) return NaN;
  return Number(a.amount_raw) / 10 ** a.decimals;
}

/** Prefer the provider's USD value. Only canonical USDC/USDT are estimated at par. */
export function transferUsd(transfer: RawTransfer, solClose?: (date: string) => number | undefined): number {
  const a = transfer.attributes;
  const value = Number(a?.value_usd);
  if (a?.value_usd != null && a.value_usd !== '' && Number.isFinite(value)) return Math.max(0, value);
  const amount = transferAmount(transfer);
  if (!a || !Number.isFinite(amount) || amount <= 0) return 0;
  if (a.token_address && STABLE_MINTS.has(a.token_address)) return amount;
  const date = a.block_timestamp?.slice(0, 10);
  const close = date && isSolLike(a.symbol, a.token_address) ? solClose?.(date) : undefined;
  return close && close > 0 ? amount * close : 0;
}
