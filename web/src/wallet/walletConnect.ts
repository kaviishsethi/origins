// Origins walletConnect — Phase 3.
//
// Lightweight read-only Solana wallet connect through injected providers (window.phantom?.solana,
// window.solflare, window.backpack, window.solana). No polyfill packages, and NEVER a signature: we
// only ever read the public key (docs/VISION.md §5 — read only). This is a thin, defensive shim over
// the de-facto injected-provider shape every Solana wallet ships.

export interface SolanaProvider {
  isPhantom?: boolean;
  isConnected?: boolean;
  publicKey?: { toBase58(): string } | null;
  connect(options?: { onlyIfTrusted?: boolean }): Promise<{ publicKey: { toBase58(): string } }>;
  disconnect?(): Promise<void>;
  on?(event: string, listener: (...args: unknown[]) => void): void;
  removeListener?(event: string, listener: (...args: unknown[]) => void): void;
}

export type WalletId = 'phantom' | 'solflare' | 'backpack' | 'injected';

export interface WalletOption {
  id: WalletId;
  name: string;
  provider: SolanaProvider | null;
}

declare global {
  interface Window {
    phantom?: { solana?: SolanaProvider };
    solflare?: SolanaProvider;
    backpack?: SolanaProvider;
    solana?: SolanaProvider;
  }
}

const DESCRIPTORS: ReadonlyArray<{ id: WalletId; name: string }> = [
  { id: 'phantom', name: 'Phantom' },
  { id: 'solflare', name: 'Solflare' },
  { id: 'backpack', name: 'Backpack' },
  { id: 'injected', name: 'Wallet' },
];

function providerFor(id: WalletId): SolanaProvider | null {
  if (typeof window === 'undefined') return null;
  if (id === 'phantom') return window.phantom?.solana ?? null;
  if (id === 'solflare') return window.solflare ?? null;
  if (id === 'backpack') return window.backpack ?? null;
  return window.solana ?? null;
}

/** The installed wallets, in a stable order. */
export function getWalletOptions(): WalletOption[] {
  return DESCRIPTORS.map((d) => ({ id: d.id, name: d.name, provider: providerFor(d.id) }));
}

function readKey(provider: { publicKey?: { toBase58(): string } | null } | null): string {
  if (!provider) return '';
  const key = provider.publicKey;
  if (key && typeof key.toBase58 === 'function') {
    try {
      return key.toBase58();
    } catch {
      /* ignore */
    }
  }
  return '';
}

/** Already-connected public key (base58), if any, without prompting. */
export function readConnectedAddress(): string | null {
  for (const { provider } of getWalletOptions()) {
    const address = readKey(provider);
    if (address) return address;
  }
  return null;
}

/** Connect read-only and return the base58 address. */
export async function connectWallet(id: WalletId): Promise<string> {
  const provider = providerFor(id);
  if (!provider) {
    throw new Error('No wallet found. Install Phantom, Solflare or Backpack, then try again.');
  }
  const connected = await provider.connect();
  const address = readKey(provider) || (connected?.publicKey && readKey({ publicKey: connected.publicKey }));
  if (!address) throw new Error('Could not read your public key.');
  return address;
}

export async function disconnectWallet(id: WalletId): Promise<void> {
  const provider = providerFor(id);
  try {
    await provider?.disconnect?.();
  } catch {
    /* ignore */
  }
}

const ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** A plausible base58 Solana address (32–44 characters). The server re-checks it. */
export function isSolanaAddress(value: string): boolean {
  return ADDRESS_RE.test(value);
}

/** The wallet address a shared link named: `?wallet=<address>`, only when it is a valid address. */
export function readWalletFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const value = new URLSearchParams(window.location.search).get('wallet')?.trim() ?? '';
  return isSolanaAddress(value) ? value : null;
}

/** Keep `?wallet=` in the address bar in step with the walk, without adding history entries. */
export function writeWalletToUrl(address: string | null): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (address) url.searchParams.set('wallet', address);
  else url.searchParams.delete('wallet');
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}
