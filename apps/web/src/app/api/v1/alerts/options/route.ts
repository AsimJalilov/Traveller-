import { NextResponse } from 'next/server';
import { DEFAULT_DISPLAY_CURRENCY, DROP_PERCENT_OPTIONS, isDisplayCurrency } from '@travelapp/core';
import { billingRepo, getPrisma } from '@travelapp/db';
import { destinationOptions } from '@/lib/alerts/alerts';
import { apiJson, apiLocale, apiUser } from '@/lib/api';
import { reachableChannels } from '@/lib/notify';

/** What the new-alert form needs: destinations, default origin, channels and the plan limit. */
export async function GET(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const locale = apiLocale(req, user.locale);
  const passport = user.passports[0]?.countryCode ?? 'AZ';
  const [destinations, reach, plan] = await Promise.all([
    destinationOptions(passport, locale),
    reachableChannels(user.id),
    billingRepo.entitlements(getPrisma(), user.id),
  ]);
  return apiJson({
    origin: user.homeAirport ?? 'GYD',
    destinations,
    channels: reach,
    dropPercentOptions: DROP_PERCENT_OPTIONS,
    /** The target price is typed in this currency. */
    currency: isDisplayCurrency(user.currency) ? user.currency : DEFAULT_DISPLAY_CURRENCY,
    maxActiveAlerts: plan.maxActiveAlerts,
  });
}
