/** Partner hosts we may redirect to. Anything else is refused (no open redirect). */
export const AFFILIATE_HOSTS: Readonly<Record<string, readonly string[]>> = {
  travelpayouts: ['www.aviasales.com', 'aviasales.com', 'search.hotellook.com'],
  mock: ['example.com'],
  // Insurance mocks (one per market); real insurers are added here per signed partner.
  'mock-local': ['example.com'],
  'mock-international': ['example.com'],
};

export type AffiliateKind = 'flight' | 'hotel' | 'esim' | 'insurance' | 'tour';
export const AFFILIATE_KINDS: readonly AffiliateKind[] = [
  'flight',
  'hotel',
  'esim',
  'insurance',
  'tour',
];

/** `/go?k=` value → kind (unknown values count as flights, as before). */
export function affiliateKindOf(k: string | null | undefined): AffiliateKind {
  return (AFFILIATE_KINDS as readonly string[]).includes(k ?? '') ? (k as AffiliateKind) : 'flight';
}

/** Returns the partner URL with the affiliate marker, or null if the URL is not allowed. */
export function buildAffiliateUrl(
  provider: string,
  rawUrl: string,
  marker: string | undefined = process.env.TRAVELPAYOUTS_MARKER,
): string | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  const hosts = AFFILIATE_HOSTS[provider];
  if (!hosts || url.protocol !== 'https:' || !hosts.includes(url.hostname)) return null;
  if (url.username || url.password) return null;
  if (provider === 'travelpayouts' && marker) url.searchParams.set('marker', marker);
  return url.toString();
}
