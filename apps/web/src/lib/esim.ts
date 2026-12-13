import 'server-only';
import { cached, createEsimProvider, pickEsimPlans, type RankedEsimPlan } from '@travelapp/core';
import { getSearchCache } from '@/lib/search/redis';

const TTL_SECONDS = 6 * 3600;

/** Ranked eSIM plans for a country, or null when the provider fails (never breaks the page). */
export async function getEsimOffers(
  countryCode: string,
  tripDays?: number,
): Promise<{ plans: RankedEsimPlan[]; isMock: boolean } | null> {
  try {
    const provider = createEsimProvider();
    const plans = await cached(
      getSearchCache(),
      `esim:${provider.name}:${countryCode}`,
      TTL_SECONDS,
      () => provider.plansFor(countryCode),
    );
    return { plans: pickEsimPlans(plans, tripDays), isMock: provider.name === 'mock' };
  } catch (error) {
    console.error('[esim]', error instanceof Error ? error.message : error);
    return null;
  }
}
