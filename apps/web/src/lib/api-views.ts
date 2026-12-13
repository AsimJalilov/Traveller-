import 'server-only';
import type { PriceAlert, PriceSnapshot, Reminder } from '@travelapp/db';

const day = (d: Date) => d.toISOString().slice(0, 10);

/** Alert as the mobile app sees it. Prices are integer cents (USD). */
export function alertView(a: PriceAlert) {
  return {
    id: a.id,
    origin: a.origin,
    destination: a.destination,
    countryCode: a.countryCode,
    departFrom: day(a.departFrom),
    departTo: day(a.departTo),
    nights: a.nights,
    maxPriceCents: a.maxPriceCents,
    currency: a.currency,
    dropPercent: a.dropPercent,
    channels: a.channels,
    active: a.active,
    lastCheckedAt: a.lastCheckedAt,
    lastPriceCents: a.lastPriceCents,
    lowestPriceCents: a.lowestPriceCents,
    lastNotifiedAt: a.lastNotifiedAt,
  };
}

export function snapshotView(s: PriceSnapshot) {
  return {
    priceCents: s.priceCents,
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
