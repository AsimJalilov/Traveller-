import 'server-only';
import type { PriceAlert, PriceSnapshot, Reminder } from '@travelapp/db';
import { priceTrend, type VisaType } from '@travelapp/core';
import type { Locale } from '@travelapp/i18n';
import { buyAdviceJson, type AdviceResult } from '@/lib/buy-advice';
import type { UserMoney } from '@/lib/currency';

const day = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Alert as the mobile app sees it. Prices are integer cents in `currency`, which is the
 * user's display currency (converted from the stored USD at today's rate).
 */
type RecentCheck = Pick<PriceSnapshot, 'priceCents' | 'departDate'>;

/**
 * With `recent` (latest checks, newest first, as listAlerts returns them) the view adds the
 * price trend ("usually ~X", ±%), the cheapest departure day, and the destination's visa type.
 */
export function alertView(
  a: PriceAlert & { snapshots?: RecentCheck[] },
  m: UserMoney,
  dest: { visa: VisaType; name: string } | null = null,
  advice: { locale: Locale; result: AdviceResult } | null = null,
) {
  const conv = (c: number | null) => (c === null ? null : m.show(c, a.currency));
  const recent = a.snapshots;
  const trend = recent ? priceTrend([...recent].reverse().map((s) => s.priceCents)) : null;
  const latest = recent?.find((s) => s.priceCents !== null);
  return {
    id: a.id,
    origin: a.origin,
    destination: a.destination,
    countryCode: a.countryCode,
    departFrom: day(a.departFrom),
    departTo: day(a.departTo),
    nights: a.nights,
    maxPriceCents: conv(a.maxPriceCents) ?? a.maxPriceCents,
    currency: m.converts(a.currency) ? m.currency : a.currency,
    dropPercent: a.dropPercent,
    notifyRise: a.notifyRise,
    channels: a.channels,
    active: a.active,
    lastCheckedAt: a.lastCheckedAt,
    lastPriceCents: conv(a.lastPriceCents),
    lowestPriceCents: conv(a.lowestPriceCents),
    lastNotifiedAt: a.lastNotifiedAt,
    trend: trend
      ? {
          typicalCents: conv(trend.typicalCents) ?? trend.typicalCents,
          percent: trend.percent,
          direction: trend.direction,
        }
      : null,
    cheapestDepartDate: latest?.departDate ? day(latest.departDate) : null,
    visaType: dest?.visa ?? null,
    destinationName: dest?.name ?? null,
    notifyBuyAdvice: a.notifyBuyAdvice,
    // "When to buy" (same window as the web cards and the worker); null = nothing to show.
    buyAdvice: advice ? buyAdviceJson(advice.locale, advice.result) : null,
    buyAdviceError: advice?.result === 'error',
  };
}

export function snapshotView(s: PriceSnapshot, m: UserMoney) {
  return {
    priceCents: s.priceCents === null ? null : m.show(s.priceCents, s.currency),
    capturedAt: s.capturedAt,
    departDate: s.departDate ? day(s.departDate) : null,
    returnDate: s.returnDate ? day(s.returnDate) : null,
  };
}

export function reminderView(r: Reminder) {
  return {
    id: r.id,
    destinationCode: r.destinationCode,
    daysOfWeek: r.daysOfWeek,
    timeOfDay: r.timeOfDay,
    timezone: r.timezone,
    channels: r.channels,
    active: r.active,
    nextRunAt: r.nextRunAt,
    lastSentAt: r.lastSentAt,
  };
}
