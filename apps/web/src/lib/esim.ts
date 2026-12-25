import 'server-only';
import { cached, createEsimProvider, pickEsimPlans, type RankedEsimPlan } from '@travelapp/core';
import { userMoney } from '@/lib/currency';
import { getSearchCache } from '@/lib/search/redis';

const TTL_SECONDS = 6 * 3600;

/**
 * Ranked eSIM plans for a country, prices in the user's currency (like insurance and tours),
 * or null when the provider fails (never breaks the page).
 */
export async function getEsimOffers(
  countryCode: string,
  tripDays?: number,
  preferredCurrency?: string | null,
): Promise<{ plans: RankedEsimPlan[]; isMock: boolean } | null> {
  try {
    const provider = createEsimProvider();
    const [plans, money] = await Promise.all([
      cached(getSearchCache(), `esim:${provider.name}:${countryCode}`, TTL_SECONDS, () =>
        provider.plansFor(countryCode),
      ),
      userMoney(preferredCurrency),
    ]);
    return {
      plans: pickEsimPlans(plans, tripDays).map((p) =>
        p.currency !== money.currency && money.converts(p.currency)
          ? { ...p, priceCents: money.show(p.priceCents, p.currency), currency: money.currency }
          : p,
      ),
      isMock: provider.name === 'mock',
    };
  } catch (error) {
    console.error('[esim]', error instanceof Error ? error.message : error);
    return null;
  }
}
