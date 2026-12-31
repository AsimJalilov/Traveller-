import { addDays } from '../travel/money';
import { TRIP_PRICE_DAYS } from './trips';

/**
 * Trip reminders (Səfərlərim). Days are counted in one time zone (Asia/Baku, UTC+4, no DST), so
 * "7 days before" means the same calendar day for every user, and nothing is sent before 09:00.
 */
export const TRIP_REMINDER_TIME_ZONE = 'Asia/Baku';
export const TRIP_REMINDER_HOUR = 9;

export type TripReminderKind = 'departure' | 'checklist' | 'hotel' | 'price' | 'transit';

/**
 * Steps (days before departure) per kind. A step is sent on its day, or later if the worker
 * missed that day, until the next step's window starts (`latest` = fewest days left still sent).
 */
export const TRIP_REMINDER_STEPS: Record<
  Exclude<TripReminderKind, 'price' | 'transit'>,
  readonly { step: number; latest: number }[]
> = {
  departure: [
    { step: 7, latest: 2 },
    { step: 1, latest: 1 },
  ],
  checklist: [
    { step: 14, latest: 4 },
    { step: 3, latest: 1 },
  ],
  hotel: [{ step: 14, latest: 1 }],
};

/** Calendar day (YYYY-MM-DD) of `at` in `timeZone`. */
export function localDay(at: Date, timeZone = TRIP_REMINDER_TIME_ZONE): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}

/** Hour (0–23) of `at` in `timeZone`. */
export function localHour(at: Date, timeZone = TRIP_REMINDER_TIME_ZONE): number {
  const h = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' })
    .formatToParts(at)
    .find((p) => p.type === 'hour')?.value;
  return Number(h ?? 0) % 24;
}

/** Whole days from `from` to `to` (YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export interface TripReminderState {
  /** YYYY-MM-DD */
  startDate: string;
  /** Day the trip was saved (reminder time zone): steps that had already passed are not sent. */
  createdDay: string;
  remindDeparture: boolean;
  remindChecklist: boolean;
  remindHotel: boolean;
  hotelBooked: boolean;
}

export interface ChecklistState {
  /** The destination has a checklist for the user's passport. */
  hasChecklist: boolean;
  /** Required items not ticked yet. */
  missingRequired: number;
}

export interface DueTripReminder {
  kind: Exclude<TripReminderKind, 'price' | 'transit'>;
  step: string;
  daysLeft: number;
}

/** Log key of a reminder step, as in `TripReminderLog` (kind + step). */
export const reminderKey = (kind: TripReminderKind, step: string) => `${kind}:${step}`;

/**
 * Departure, checklist and hotel reminders due today (pure). Nothing for trips that start
 * today or earlier; `alreadySent` holds `reminderKey`s from the log.
 */
export function dueTripReminders(
  trip: TripReminderState,
  today: string,
  checklist: ChecklistState,
  alreadySent: ReadonlySet<string>,
): DueTripReminder[] {
  const daysLeft = daysBetween(today, trip.startDate);
  if (daysLeft < 1) return [];
  const enabled: Record<DueTripReminder['kind'], boolean> = {
    departure: trip.remindDeparture,
    checklist: trip.remindChecklist && checklist.hasChecklist && checklist.missingRequired > 0,
    hotel: trip.remindHotel && !trip.hotelBooked,
  };
  const due: DueTripReminder[] = [];
  for (const kind of ['departure', 'checklist', 'hotel'] as const) {
    if (!enabled[kind]) continue;
    for (const { step, latest } of TRIP_REMINDER_STEPS[kind]) {
      if (daysLeft > step || daysLeft < latest) continue;
      // A trip saved on or after the step's day does not get that step.
      if (trip.createdDay >= addDays(trip.startDate, -step)) continue;
      const key = String(step);
      if (!alreadySent.has(reminderKey(kind, key))) due.push({ kind, step: key, daysLeft });
    }
  }
  return due;
}

export interface PriceUpdateState {
  startDate: string;
  createdDay: string;
  remindPrice: boolean;
  flightBought: boolean;
  /** 3 or 4 (other values fall back to 3). */
  priceEveryDays: number;
  /** Day of the last price update sent (step of the latest `price` log entry), if any. */
  lastSentDay: string | null;
}

/**
 * Day of the next price update: N days after the last one, or N days after the trip was saved.
 * The step is that day's date, so a second run on the same day finds it in the log.
 */
export function nextPriceUpdateDay(
  s: Pick<PriceUpdateState, 'createdDay' | 'priceEveryDays' | 'lastSentDay'>,
) {
  const every = (TRIP_PRICE_DAYS as readonly number[]).includes(s.priceEveryDays)
    ? s.priceEveryDays
    : TRIP_PRICE_DAYS[0];
  return addDays(s.lastSentDay ?? s.createdDay, every);
}

/** The step (today's date) when a price update is due today, else null. */
export function duePriceUpdate(s: PriceUpdateState, today: string): string | null {
  if (!s.remindPrice || s.flightBought) return null;
  if (daysBetween(today, s.startDate) < 1) return null;
  if (s.lastSentDay !== null && s.lastSentDay >= today) return null;
  return today >= nextPriceUpdateDay(s) ? today : null;
}

export type PriceDirection = 'first' | 'up' | 'down' | 'same';

/** Move since the previous update (`previousCents` null = first update: current price only). */
export function priceMove(previousCents: number | null, currentCents: number) {
  if (previousCents === null || previousCents <= 0)
    return { direction: 'first' as PriceDirection, diffCents: 0, percent: 0 };
  const diffCents = currentCents - previousCents;
  const exact = (Math.abs(diffCents) / previousCents) * 100;
  // A real move never shows as 0 %.
  const percent = diffCents === 0 ? 0 : Math.max(1, Math.round(exact));
  const direction: PriceDirection = diffCents > 0 ? 'up' : diffCents < 0 ? 'down' : 'same';
  return { direction, diffCents, percent };
}

/** Tranzit reminder: once, 14 days before departure (sent until the day before). */
export const TRANSIT_REMINDER_STEP = { step: 14, latest: 1 } as const;

/**
 * Whether the transit reminder step is due today (pure). It follows the trip's departure
 * reminder switch; the worker then sends it only when a connection needs a visa / ETA.
 */
export function dueTransitReminder(
  trip: Pick<TripReminderState, 'startDate' | 'createdDay' | 'remindDeparture'>,
  today: string,
  alreadySent: ReadonlySet<string>,
): { step: string; daysLeft: number } | null {
  if (!trip.remindDeparture) return null;
  const daysLeft = daysBetween(today, trip.startDate);
  const { step, latest } = TRANSIT_REMINDER_STEP;
  if (daysLeft > step || daysLeft < latest) return null;
  if (trip.createdDay >= addDays(trip.startDate, -step)) return null;
  return alreadySent.has(reminderKey('transit', String(step)))
    ? null
    : { step: String(step), daysLeft };
}
