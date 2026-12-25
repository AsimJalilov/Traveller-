import { ProviderNotConfiguredError, ProviderNotImplementedError } from '../providers/errors';
import type { Cents } from './money';
import { MOCK_BOOKING_HOST, stableUnit } from './providers';

export interface TourQuery {
  destinationCode: string;
  /** Preferred price currency (a hint). */
  currency: string;
}

/** A tour or excursion from an international partner. Title is partner text (not translated). */
export interface TourOffer {
  id: string;
  provider: string;
  title: string;
  durationHours: number | null;
  /** 0–5, null when the partner gives none. */
  rating: number | null;
  reviewCount: number | null;
  priceCents: Cents;
  currency: string;
  /** Partner deep link without the affiliate marker. */
  bookingUrl: string;
}

export interface TourProvider {
  readonly name: string;
  toursFor(q: TourQuery): Promise<TourOffer[]>;
}

const MOCK_TOURS = [
  { title: 'Old town walking tour (test)', hours: 3, usd: 18, rated: true },
  { title: 'Local food tasting evening (test)', hours: 4, usd: 45, rated: true },
  { title: 'Full-day trip to the mountains with lunch (test)', hours: 10, usd: 79, rated: true },
  { title: 'Museum entry with a guide (test)', hours: 2, usd: 25, rated: false },
  { title: 'Sunset boat trip (test)', hours: 2.5, usd: 35, rated: true },
] as const;

/** Deterministic fake tours so the app runs without partner keys. */
export class MockTourProvider implements TourProvider {
  readonly name = 'mock';

  async toursFor(q: TourQuery): Promise<TourOffer[]> {
    const cc = q.destinationCode.toUpperCase();
    if (!/^[A-Z]{2}$/.test(cc)) return [];
    return MOCK_TOURS.map((t, i) => {
      const u = stableUnit(`tour-${cc}-${i}`);
      return {
        id: `mock-${cc}-${i}`,
        provider: this.name,
        title: t.title,
        durationHours: t.hours,
        rating: t.rated ? Math.round((3.9 + u * 1.1) * 10) / 10 : null,
        reviewCount: t.rated ? 20 + Math.round(u * 900) : null,
        priceCents: Math.round(t.usd * (0.8 + u * 0.5) * 100),
        currency: 'USD',
        bookingUrl: `${MOCK_BOOKING_HOST}/tours?country=${cc}&tour=${i}`,
      };
    });
  }
}

/** Travelpayouts tours partner: waiting for the partner program choice. */
export class TravelpayoutsTourProvider implements TourProvider {
  readonly name = 'travelpayouts';
  constructor(token: string | undefined) {
    if (!token)
      throw new ProviderNotConfiguredError('TravelpayoutsTourProvider', 'TRAVELPAYOUTS_TOKEN');
  }
  async toursFor(): Promise<TourOffer[]> {
    throw new ProviderNotImplementedError('TravelpayoutsTourProvider', 'toursFor');
  }
}

export function createTourProvider(
  env: Record<string, string | undefined> = process.env,
): TourProvider {
  const name = env.TOURS_PROVIDER || 'mock';
  switch (name) {
    case 'mock':
      return new MockTourProvider();
    case 'travelpayouts':
      return new TravelpayoutsTourProvider(env.TRAVELPAYOUTS_TOKEN);
    default:
      throw new Error(`Unknown TOURS_PROVIDER "${name}" (expected mock | travelpayouts)`);
  }
}

/** Top tours: rating desc (unrated last), then reviews desc, then price asc. */
export function pickTours(offers: readonly TourOffer[], limit = 3): TourOffer[] {
  return offers
    .filter((o) => o.priceCents > 0 && o.title.trim() !== '' && o.bookingUrl)
    .sort(
      (a, b) =>
        (b.rating ?? -1) - (a.rating ?? -1) ||
        (b.reviewCount ?? -1) - (a.reviewCount ?? -1) ||
        a.priceCents - b.priceCents ||
        a.id.localeCompare(b.id),
    )
    .slice(0, limit);
}
