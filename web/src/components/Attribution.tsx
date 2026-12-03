import '../styles/attribution.css';

// CoinGecko's Attribution Guide: an approved line ("Data provided by CoinGecko"), linked to the API page.
export const COINGECKO_ATTRIBUTION_TEXT = 'Data provided by CoinGecko';
export const COINGECKO_ATTRIBUTION_URL = 'https://www.coingecko.com/en/api?utm_source=origins&utm_medium=referral';

type Variant = 'compact' | 'pill' | 'footer';

/**
 * The one linked CoinGecko credit. It inherits its wrapper's font and colour, so it drops into any
 * existing attribution slot without moving the layout; a green dot is the only accent (no logo).
 */
export function Attribution({ variant = 'compact' }: { variant?: Variant }) {
  return (
    <a
      className={`cg-attribution cg-attribution--${variant}`}
      href={COINGECKO_ATTRIBUTION_URL}
      target="_blank"
      rel="noopener noreferrer"
      // Clicks inside the HUD must never reach the stage's tap-to-advance handlers.
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span className="cg-attribution-dot" aria-hidden />
      {COINGECKO_ATTRIBUTION_TEXT}
    </a>
  );
}
