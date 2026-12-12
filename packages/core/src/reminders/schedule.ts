import { z } from 'zod';

export const MAX_REMINDERS = 10;

/** Time zones offered in the form (our markets + common destinations). */
export const REMINDER_TIMEZONES = [
  'Asia/Baku',
  'Asia/Tashkent',
  'Asia/Almaty',
  'Asia/Bishkek',
  'Asia/Tbilisi',
  'Europe/Istanbul',
  'Europe/Moscow',
  'Europe/Berlin',
  'Europe/Rome',
  'Europe/London',
  'UTC',
] as const;

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Offset (ms) of `timeZone` from UTC at the instant `date`. */
function tzOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/**
 * The UTC instant of a wall-clock time in `timeZone`. Two passes handle DST changes; a time that
 * doesn't exist (spring-forward gap) resolves to the instant just after the gap.
 */
export function zonedTimeToUtc(
  y: number,
  month: number,
  d: number,
  h: number,
  min: number,
  timeZone: string,
): Date {
  const guess = Date.UTC(y, month - 1, d, h, min);
  const first = guess - tzOffsetMs(new Date(guess), timeZone);
  const second = guess - tzOffsetMs(new Date(first), timeZone);
  return new Date(second);
}

/** Calendar date (y, m, d) and weekday of an instant in `timeZone`. */
function localDate(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  return { y: Number(get('year')), m: Number(get('month')), d: Number(get('day')), wd };
}

/** Next time strictly after `after` that falls on one of `daysOfWeek` at `timeOfDay` in `timeZone`. */
export function nextReminderRun(
  daysOfWeek: readonly number[],
  timeOfDay: string,
  timeZone: string,
  after: Date,
): Date | null {
  const m = HHMM.exec(timeOfDay);
  if (!m || daysOfWeek.length === 0) return null;
  const [h, min] = [Number(m[1]), Number(m[2])];
  const start = localDate(after, timeZone);
  // Walk calendar days in the target zone (8 covers "same weekday next week").
  for (let i = 0; i <= 8; i++) {
    const day = new Date(Date.UTC(start.y, start.m - 1, start.d + i));
    const wd = day.getUTCDay();
    if (!daysOfWeek.includes(wd)) continue;
    const at = zonedTimeToUtc(
      day.getUTCFullYear(),
      day.getUTCMonth() + 1,
      day.getUTCDate(),
      h,
      min,
      timeZone,
    );
    if (at.getTime() > after.getTime()) return at;
  }
  return null;
}

const channel = z.enum(['telegram', 'push', 'email']);

export const reminderInputSchema = z.object({
  passportCountryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'country'),
  destinationCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'destination'),
  daysOfWeek: z
    .array(z.coerce.number().int().min(0).max(6))
    .min(1, 'days')
    .transform((d) => [...new Set(d)].sort((a, b) => a - b)),
  timeOfDay: z.string().regex(HHMM, 'time'),
  timezone: z.enum(REMINDER_TIMEZONES, { message: 'timezone' }),
  channels: z.array(channel).min(1, 'channels'),
});

export type ReminderInput = z.output<typeof reminderInputSchema>;
