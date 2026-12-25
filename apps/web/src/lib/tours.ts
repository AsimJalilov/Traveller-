import 'server-only';
import {
  cached,
  createTourProvider,
  pickTours,
  type Cache,
  type TourOffer,
  type TourProvider,
} from '@travelapp/core';
import { userMoney } from '@/lib/currency';
import { partnerHref } from '@/lib/search/search';
import { getSearchCache } from '@/lib/search/redis';

const TTL_SECONDS = 6 * 3600;

export interface TourView extends TourOffer {
  /** Converted from the partner's currency (shown with "≈"). */
  approx: boolean;
  /** `/go?k=tour…` link (relative). */
  href: string;
}

export interface TourOffers {
  tours: TourView[];
  isMock: boolean;
}

/** Top 3 tours for a country in the user's currency, or null when the provider fails. */
export async function getTourOffers(
  countryCode: string,
  preferredCurrency: string | null | undefined,
  deps: { provider?: () => TourProvider; cache?: Cache } = {},
): Promise<TourOffers | null> {
  try {
    const provider = (deps.provider ?? (() => createTourProvider()))();
    const cache = 'cache' in deps ? deps.cache : getSearchCache();
    const money = await userMoney(preferredCurrency);
    const offers = await cached(cache, `tours:${provider.name}:${countryCode}`, TTL_SECONDS, () =>
      provider.toursFor({ destinationCode: countryCode, currency: money.currency }),
    );
    return {
      isMock: provider.name === 'mock',
      tours: pickTours(offers).map((o) => {
        const converts = o.currency !== money.currency && money.converts(o.currency);
        return {
          ...o,
          priceCents: converts ? money.show(o.priceCents, o.currency) : o.priceCents,
          currency: converts ? money.currency : o.currency,
          approx: converts,
          href: partnerHref(o.provider, 'tour', countryCode, o.bookingUrl),
        };
      }),
    };
  } catch (error) {
    console.error('[tours]', error instanceof Error ? error.message : error);
    return null;
  }
}
