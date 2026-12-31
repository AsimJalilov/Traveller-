import {
  CHANNEL_PRIORITY,
  compensationOffer,
  compensationPath,
  dispatchNotification,
  displayFlightNumber,
  eventKey,
  flightDisplayState,
  flightEvents,
  nextFlightCheck,
  retryAfterError,
  type Cache,
  type LiveFlightStatus,
  type Notifier,
  type RateLimiter,
} from '@travelapp/core';
import type { BookingChangeProvider, OfferSlice } from '@travelapp/core/booking';
import type { FlightStatusProvider } from '@travelapp/core/compensation';
import { flightRepo, notificationRepo, type FlightRecord, type PrismaClient } from '@travelapp/db';
import {
  DEFAULT_LOCALE,
  buildBookingChangeMessage,
  buildFlightMessage,
  isLocale,
  type Locale,
} from '@travelapp/i18n';

/** Provider calls per UTC day, shared by every worker (Redis INCR with a 2-day expiry). */
export interface DailyCounter {
  incr(key: string): Promise<number>;
}

export class RedisDailyCounter implements DailyCounter {
  constructor(
    private readonly redis: {
      incr(key: string): Promise<number>;
      expire(key: string, seconds: number): Promise<unknown>;
    },
  ) {}
  async incr(key: string) {
    const n = await this.redis.incr(`travelapp:${key}`);
    if (n === 1) await this.redis.expire(`travelapp:${key}`, 2 * 86_400);
    return n;
  }
}

export class MemoryDailyCounter implements DailyCounter {
  private readonly counts = new Map<string, number>();
  async incr(key: string) {
    const n = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, n);
    return n;
  }
}

/** Statuses are shared between users on the same flight for 10 minutes. */
export const FLIGHT_STATUS_CACHE_SECONDS = 600;

export interface FlightStatusDeps {
  db: PrismaClient;
  notifiers: readonly Notifier[];
  siteUrl: string;
  provider: FlightStatusProvider;
  cache?: Cache;
  counter: DailyCounter;
  dailyCap: number;
  limiter?: RateLimiter;
  now?: Date;
  take?: number;
  /** Tests: only these users are looked at. */
  onlyUserIds?: string[];
}

const tomorrowUtc = (now: Date) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 5));

function flightUrl(siteUrl: string, locale: Locale, f: FlightRecord) {
  if (f.tripId) return `${siteUrl}/${locale}/trips/${f.tripId}#flight-status`;
  if (f.bookingId) return `${siteUrl}/${locale}/bookings/${f.bookingId}#flight-status`;
  return `${siteUrl}/${locale}/trips`;
}

/**
 * flight-status (every 5 min): due flights only (nextCheckAt), one provider call per flight +
 * date per 10 min (Redis), at most FLIGHT_STATUS_DAILY_CAP calls per UTC day. Each notice is
 * claimed once in FlightAlertLog (hash of the value) before it is sent. Flight numbers and dates
 * are never logged.
 */
export async function runFlightStatusChecks(deps: FlightStatusDeps) {
  const now = deps.now ?? new Date();
  const summary = {
    due: 0,
    calls: 0,
    cached: 0,
    capped: 0,
    errors: 0,
    notices: 0,
    sent: 0,
    finished: 0,
  };
  const flights = await flightRepo.dueFlights(deps.db, now, deps.take ?? 100, deps.onlyUserIds);
  const day = now.toISOString().slice(0, 10);
  for (const f of flights) {
    summary.due++;
    const key = `flight-status:v1:${deps.provider.name}:${f.flightNumber}:${f.date}`;
    let status: LiveFlightStatus | null | undefined;
    try {
      const hit = deps.cache
        ? await deps.cache.get<{ v: LiveFlightStatus | null }>(key).catch(() => undefined)
        : undefined;
      if (hit) {
        status = hit.v;
        summary.cached++;
      } else {
        if ((await deps.counter.incr(`flight-status-calls:${day}`)) > deps.dailyCap) {
          summary.capped++;
          await flightRepo.rescheduleFlight(deps.db, f.id, tomorrowUtc(now), f.failures, now);
          continue;
        }
        summary.calls++;
        const call = () => deps.provider.getLiveStatus(f.flightNumber, f.date);
        status = await (deps.limiter ? deps.limiter.run(call) : call());
        await deps.cache
          ?.set(key, { v: status }, FLIGHT_STATUS_CACHE_SECONDS)
          .catch(() => undefined);
      }
    } catch (e) {
      summary.errors++;
      console.warn('[flight-status] provider error:', e instanceof Error ? e.name : 'error');
      const stop = nextFlightCheck({ date: f.date, status: f.status }, now) === null;
      await flightRepo.rescheduleFlight(
        deps.db,
        f.id,
        stop ? null : retryAfterError(now),
        f.failures + 1,
        now,
      );
      if (stop) summary.finished++;
      continue;
    }

    // Not found now: keep what we had (if anything) and follow its cadence.
    const next = status ?? f.status;
    const { events, notifiedDelay } = status
      ? flightEvents(f.status, status, f.delayThreshold, f.notifiedDelay)
      : { events: [], notifiedDelay: f.notifiedDelay };
    const nextCheck = nextFlightCheck({ date: f.date, status: next }, now);
    await flightRepo.saveFlightCheck(deps.db, f.id, {
      state: next ? flightDisplayState(next, f.delayThreshold) : 'unknown',
      data: { status: next, notifiedDelay },
      checkedAt: now,
      nextCheckAt: nextCheck,
      done: nextCheck === null,
      failures: 0,
      now,
    });
    if (nextCheck === null) summary.finished++;
    if (!events.length || !status) continue;

    const target = await notificationRepo.recipientFor(deps.db, f.userId);
    const locale = target && isLocale(target.locale) ? target.locale : DEFAULT_LOCALE;
    const offer = compensationOffer(status);
    for (const event of events) {
      const value = eventKey(event);
      if (!(await flightRepo.claimFlightAlert(deps.db, f.id, event.kind, value))) continue;
      summary.notices++;
      if (!target) continue;
      const withOffer =
        offer && (event.kind === 'cancelled' || event.kind === 'delay')
          ? `${deps.siteUrl}${compensationPath(locale, offer)}`
          : null;
      try {
        const result = await dispatchNotification(
          CHANNEL_PRIORITY,
          target.recipient,
          buildFlightMessage(locale, {
            event,
            flight: displayFlightNumber(f.flightNumber),
            from: status.departure.airport,
            to: status.arrival.airport,
            date: f.date,
            url: flightUrl(deps.siteUrl, locale, f),
            compensationUrl: withOffer,
            mock: status.provider === 'mock',
          }),
          deps.notifiers,
        );
        if (result.sent) {
          summary.sent++;
          await flightRepo.markFlightAlertDelivered(deps.db, f.id, event.kind, value);
        }
      } catch (e) {
        console.warn('[flight-status] notify failed:', e instanceof Error ? e.name : 'error');
      }
    }
  }
  return summary;
}

export interface BookingChangeDeps {
  db: PrismaClient;
  provider: BookingChangeProvider;
  now?: Date;
  everyHours: number;
  take?: number;
  onlyUserIds?: string[];
}

/**
 * booking-changes (hourly): the polling fallback for the Duffel webhook. Upcoming bookings of the
 * configured provider are re-read every BOOKING_CHANGE_POLL_HOURS; changes are stored once.
 */
export async function runBookingChangePoll(deps: BookingChangeDeps) {
  const now = deps.now ?? new Date();
  const summary = { checked: 0, created: 0, resolved: 0, failed: 0 };
  const rows = await flightRepo.bookingsForChangePoll(
    deps.db,
    now,
    deps.everyHours,
    deps.take ?? 50,
    deps.onlyUserIds,
  );
  for (const b of rows) {
    if (b.provider !== deps.provider.name) {
      await flightRepo.markChangesChecked(deps.db, b.id, now);
      continue;
    }
    summary.checked++;
    try {
      const changes = await deps.provider.listChanges(b.orderId, {
        itinerary: b.itinerary as unknown as OfferSlice[],
      });
      for (const c of changes) {
        if (c.orderId !== b.orderId) continue;
        const r = await flightRepo.upsertBookingChange(deps.db, b.id, c, 'poll');
        if (r.created) summary.created++;
        if (r.resolved) summary.resolved++;
      }
      await flightRepo.markChangesChecked(deps.db, b.id, now);
    } catch (e) {
      summary.failed++;
      console.warn('[booking-changes] read failed:', e instanceof Error ? e.message : 'error');
    }
  }
  return summary;
}

/** Announces new and newly resolved booking changes once each (claimed before sending). */
export async function runBookingChangeNotices(deps: {
  db: PrismaClient;
  notifiers: readonly Notifier[];
  siteUrl: string;
  now?: Date;
  onlyUserIds?: string[];
}) {
  const now = deps.now ?? new Date();
  const summary = { notified: 0, undelivered: 0 };
  const pending = await flightRepo.pendingChangeNotices(deps.db, 50, deps.onlyUserIds);
  for (const p of pending) {
    if (!(await flightRepo.claimChangeNotice(deps.db, p.change.id, p.resolvedNotice, now)))
      continue;
    const target = await notificationRepo.recipientFor(deps.db, p.booking.userId);
    if (!target) {
      summary.undelivered++;
      continue;
    }
    const locale = isLocale(target.locale) ? target.locale : DEFAULT_LOCALE;
    const seg = p.change.added[0]?.segments[0];
    const msg = buildBookingChangeMessage(locale, {
      kind: p.resolvedNotice ? 'resolved' : p.change.kind,
      action: p.change.actionTaken,
      route: `${p.booking.origin} → ${p.booking.destination}`,
      bookingRef: p.booking.bookingRef,
      newFlight: seg
        ? {
            flight: displayFlightNumber(seg.flightNumber),
            day: seg.departAt.slice(0, 10),
            time: seg.departAt.slice(11, 16),
          }
        : null,
      url: `${deps.siteUrl}/${locale}/bookings/${p.booking.id}#changes`,
    });
    const r = await dispatchNotification(CHANNEL_PRIORITY, target.recipient, msg, deps.notifiers);
    if (r.sent) summary.notified++;
    else summary.undelivered++;
  }
  return summary;
}
