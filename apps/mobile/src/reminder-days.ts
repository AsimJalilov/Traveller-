import type { Messages } from './i18n-core';

/** Monday-first order, as people read a week here. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export function daysLabel(t: Messages, days: readonly number[]): string {
  const set = new Set(days);
  if (set.size === 7) return t.reminders.everyDay;
  if (set.size === 5 && [1, 2, 3, 4, 5].every((d) => set.has(d))) return t.reminders.weekdays;
  const short: readonly string[] = t.reminders.dayShort;
  return WEEK_ORDER.filter((d) => set.has(d))
    .map((d) => short[d] ?? String(d))
    .join(', ');
}

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const isTime = (v: string) => HHMM.test(v);
