import 'server-only';
import { bestTimeEnabled } from '@/lib/best-time/loader';
import { discountCodesEnabled } from '@/lib/discount-codes';
import { holidaysEnabled } from '@/lib/holidays';
import { travelTipsEnabled } from '@/lib/travel-tips-flag';
import type { NavFlags } from '@/lib/nav';
import { transitEnabled } from '@/lib/transit';

/** Feature kill switches the navigation, hub and footer respect. */
export function navFlags(): NavFlags {
  return {
    holidays: holidaysEnabled(),
    discountCodes: discountCodesEnabled(),
    tips: travelTipsEnabled(),
    bestTime: bestTimeEnabled(),
    transit: transitEnabled(),
  };
}
