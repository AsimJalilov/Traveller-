import { SUPPORTED_PASSPORTS } from '@travelapp/core';
import { LOCALES } from '@travelapp/i18n';
import { apiJson } from '@/lib/api';
import { getAuthMode, getSupabaseEnv } from '@/lib/auth/config';
import { bestTimeEnabled } from '@/lib/best-time/loader';
import { discountCodesEnabled } from '@/lib/discount-codes';
import { travelTipsEnabled } from '@/lib/travel-tips-flag';
import { holidaysEnabled } from '@/lib/holidays';
import { liveRoutesEnabled } from '@/lib/live-routes';
import { travelMapEnabled } from '@/lib/travel-map/flag';
import { transitEnabled } from '@/lib/transit';
import { flightAlertsOn } from '@/lib/flight-alerts';

/** Public settings the app needs before sign-in. The Supabase key here is the public one. */
export async function GET() {
  const mode = getAuthMode();
  const sb = getSupabaseEnv();
  return apiJson({
    apiVersion: 1,
    auth: mode === 'supabase' && sb ? { mode, url: sb.url, publishableKey: sb.key } : { mode },
    locales: LOCALES,
    passports: SUPPORTED_PASSPORTS,
    /** Optional blocks the app shows only when the server turns them on. */
    features: { liveRoutes: liveRoutesEnabled() },
    discountCodesEnabled: discountCodesEnabled(),
    travelTipsEnabled: travelTipsEnabled(),
    holidaysEnabled: holidaysEnabled(),
    bestTimeEnabled: bestTimeEnabled(),
    travelMapEnabled: travelMapEnabled(),
    flightAlertsEnabled: flightAlertsOn(),
    transitCheckEnabled: transitEnabled(),
  });
}
