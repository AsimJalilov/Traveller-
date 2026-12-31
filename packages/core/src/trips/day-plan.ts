import { z } from 'zod';
import { addDays } from '../travel/money';
import { tripLength } from './trips';

/**
 * Gün-gün plan (spec docs/specs/2026-12-31-day-plan.md): days derived from the trip dates,
 * items with optional local times, a "Plansız" bucket, time-aware ordering, caps and Google Maps
 * links (public URL schemes only — nothing is fetched).
 */
export const PLAN_CATEGORIES = ['sight', 'food', 'transport', 'stay', 'other'] as const;
export type PlanCategory = (typeof PLAN_CATEGORIES)[number];

/** Caps that protect the database (free and Premium alike). */
export const PLAN_MAX_ITEMS_PER_DAY = 40;
export const PLAN_MAX_ITEMS_PER_TRIP = 300;
export const PLAN_TITLE_MAX = 80;
export const PLAN_PLACE_MAX = 160;
export const PLAN_NOTE_MAX = 500;
/** Google Maps URLs accept at most 9 waypoints; origin + 8 waypoints + destination. */
export const PLAN_ROUTE_MAX_STOPS = 10;

export type PlanFieldError =
  | 'required'
  | 'too_long'
  | 'time_invalid'
  | 'end_before_start'
  | 'end_without_start'
  | 'category_invalid'
  | 'day_invalid';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const chars = (s: string) => [...s].length;

/** Optional trimmed text: empty → null; longer than `max` characters → `too_long`. */
const optText = (max: number) =>
  z
    .string({ error: 'too_long' })
    .nullish()
    .transform((v) => (typeof v === 'string' ? v.trim() : ''))
    .refine((v) => chars(v) <= max, 'too_long')
    .transform((v) => (v === '' ? null : v));

/** "9:05" → "09:05"; empty → null; anything else that is not HH:MM → `time_invalid`. */
const optTime = z
  .string({ error: 'time_invalid' })
  .nullish()
  .transform((v) => {
    const s = typeof v === 'string' ? v.trim() : '';
    return /^\d:\d\d$/.test(s) ? `0${s}` : s;
  })
  .refine((v) => v === '' || TIME.test(v), 'time_invalid')
  .transform((v) => (v === '' ? null : v));

/** Day number 1…days, or null (Plansız). Accepts "", "none", "3" and 3. */
const daySchema = (days: number) =>
  z
    .union([z.number(), z.string(), z.null()], { error: 'day_invalid' })
    .optional()
    .transform((v) => (v === undefined || v === null || v === '' || v === 'none' ? null : v))
    .transform((v) => (v === null ? null : Number(v)))
    .refine((v) => v === null || (Number.isInteger(v) && v >= 1 && v <= days), 'day_invalid');

/** Fields of a plan item (create and full edit). `days` is the trip's current day count. */
export function planItemInputSchema(days: number) {
  return z
    .object({
      title: z
        .string({ error: 'required' })
        .transform((v) => v.trim())
        .refine((v) => v.length > 0, 'required')
        .refine((v) => chars(v) <= PLAN_TITLE_MAX, 'too_long'),
      startTime: optTime,
      endTime: optTime,
      category: z
        .union([z.enum(PLAN_CATEGORIES), z.literal(''), z.null()], { error: 'category_invalid' })
        .optional()
        .transform((v): PlanCategory => (v ? v : 'sight')),
      place: optText(PLAN_PLACE_MAX),
      note: optText(PLAN_NOTE_MAX),
      day: daySchema(days),
    })
    .superRefine((v, ctx) => {
      if (v.endTime && !v.startTime)
        ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'end_without_start' });
      else if (v.endTime && v.startTime && v.endTime <= v.startTime)
        ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'end_before_start' });
    });
}
export type PlanItemInput = z.output<ReturnType<typeof planItemInputSchema>>;

export type ParsedPlanItem =
  | { ok: true; data: PlanItemInput }
  | { ok: false; errors: Partial<Record<keyof PlanItemInput, PlanFieldError>> };

/** Validates raw input; errors are one code per field (the first issue). */
export function parsePlanItem(raw: unknown, days: number): ParsedPlanItem {
  const r = planItemInputSchema(days).safeParse(raw ?? {});
  if (r.success) return { ok: true, data: r.data };
  const errors: Partial<Record<keyof PlanItemInput, PlanFieldError>> = {};
  for (const issue of r.error.issues) {
    const key = String(issue.path[0] ?? 'title') as keyof PlanItemInput;
    if (errors[key]) continue;
    const code = issue.message as PlanFieldError;
    const fallback: PlanFieldError =
      key === 'category'
        ? 'category_invalid'
        : key === 'day'
          ? 'day_invalid'
          : key === 'startTime' || key === 'endTime'
            ? 'time_invalid'
            : key === 'title'
              ? 'required'
              : 'too_long';
    errors[key] = (
      [
        'required',
        'too_long',
        'time_invalid',
        'end_before_start',
        'end_without_start',
        'category_invalid',
        'day_invalid',
      ] as const
    ).includes(code)
      ? code
      : fallback;
  }
  return { ok: false, errors };
}

/** Move body: one step within the day, or to another day (null = Plansız). */
export const planMoveSchema = (days: number) =>
  z.union([
    z.object({ direction: z.enum(['up', 'down']) }).strict(),
    z
      .object({
        day: z
          .union([z.number().int().min(1).max(days), z.null()])
          .or(z.literal('none').transform(() => null)),
      })
      .strict(),
  ]);
export type PlanMove = { direction: 'up' | 'down' } | { day: number | null };

// ---------- days ----------

export interface PlanDay {
  /** 1-based day number. */
  day: number;
  /** Calendar date "YYYY-MM-DD" (trip start + day − 1). */
  date: string;
}

/** Day 1 … Day N for the trip dates (end date inclusive). */
export function planDays(startDate: string, endDate: string): PlanDay[] {
  const { days } = tripLength(startDate, endDate);
  return Array.from({ length: days }, (_, i) => ({ day: i + 1, date: addDays(startDate, i) }));
}

/** Whether a stored day number still exists for a trip of `days` days. */
export const dayInRange = (day: number | null, days: number) =>
  day !== null && Number.isInteger(day) && day >= 1 && day <= days;

// ---------- ordering ----------

export interface OrderableItem {
  id: string;
  position: number;
  startTime: string | null;
  createdAt?: Date | string;
}

const byManual = <T extends OrderableItem>(a: T, b: T) =>
  a.position - b.position ||
  String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')) ||
  a.id.localeCompare(b.id);

/**
 * Display order of one day: manual order, except that the slots held by timed items are filled
 * with those items sorted by start time (ties keep manual order). Untimed items keep their place.
 */
export function orderDay<T extends OrderableItem>(items: readonly T[]): T[] {
  return applyTimeRule([...items].sort(byManual));
}

/** Same time rule on an already-manual sequence. */
function applyTimeRule<T extends OrderableItem>(manual: T[]): T[] {
  const timed = manual
    .map((it, i) => ({ it, i }))
    .filter((x) => x.it.startTime !== null)
    .sort((a, b) => (a.it.startTime ?? '').localeCompare(b.it.startTime ?? '') || a.i - b.i)
    .map((x) => x.it);
  let next = 0;
  return manual.map((it) => (it.startTime !== null ? (timed[next++] ?? it) : it));
}

/**
 * One manual step up or down within a day. Returns the new display order (positions to save
 * are the indexes), or null when the step would change nothing after the time rule.
 */
export function moveWithinDay<T extends OrderableItem>(
  items: readonly T[],
  id: string,
  direction: 'up' | 'down',
): T[] | null {
  const current = orderDay(items);
  const at = current.findIndex((x) => x.id === id);
  if (at < 0) return null;
  const to = direction === 'up' ? at - 1 : at + 1;
  if (to < 0 || to >= current.length) return null;
  const swapped = [...current];
  const a = swapped[at];
  const b = swapped[to];
  if (!a || !b) return null;
  swapped[at] = b;
  swapped[to] = a;
  const result = applyTimeRule(swapped);
  return result.every((x, i) => x.id === current[i]?.id) ? null : result;
}

/** Whether up / down would change the order (for disabling the buttons). */
export function moveOptions(items: readonly OrderableItem[], id: string) {
  return {
    up: moveWithinDay(items, id, 'up') !== null,
    down: moveWithinDay(items, id, 'down') !== null,
  };
}

// ---------- grouping ----------

export interface GroupablePlanItem extends OrderableItem {
  day: number | null;
}

export interface PlanGroups<T> {
  days: (PlanDay & { items: T[] })[];
  unplanned: T[];
}

/** Items by day (display order) plus Plansız: no day or a day the trip no longer has. */
export function groupPlan<T extends GroupablePlanItem>(
  items: readonly T[],
  startDate: string,
  endDate: string,
): PlanGroups<T> {
  const days = planDays(startDate, endDate);
  const n = days.length;
  return {
    days: days.map((d) => ({ ...d, items: orderDay(items.filter((i) => i.day === d.day)) })),
    unplanned: orderDay(items.filter((i) => !dayInRange(i.day, n))),
  };
}

export type PlanCapError = 'day_full' | 'trip_full';

/** Whether one more item may go to `day` (null = Plansız). Counts exclude the moving item. */
export function planCapError(
  items: readonly Pick<GroupablePlanItem, 'id' | 'day'>[],
  day: number | null,
  days: number,
  movingId?: string,
): PlanCapError | null {
  const others = items.filter((i) => i.id !== movingId);
  if (!movingId && others.length >= PLAN_MAX_ITEMS_PER_TRIP) return 'trip_full';
  const target = day !== null && dayInRange(day, days) ? day : null;
  const inBucket = others.filter((i) =>
    target === null ? !dayInRange(i.day, days) : i.day === target,
  ).length;
  return inBucket >= PLAN_MAX_ITEMS_PER_DAY ? 'day_full' : null;
}

// ---------- Google Maps links ----------

const MAPS = 'https://www.google.com/maps';

/** What a place is searched as: the place text, else "<title>, <area>". */
export function placeQuery(item: { title: string; place: string | null }, area: string | null) {
  const place = item.place?.trim();
  if (place) return place;
  const title = item.title.trim();
  return area ? `${title}, ${area}` : title;
}

/** "Xəritədə aç": Google Maps search URL (no key, nothing fetched). */
export function placeMapsUrl(item: { title: string; place: string | null }, area: string | null) {
  return `${MAPS}/search/?api=1&query=${encodeURIComponent(placeQuery(item, area))}`;
}

/**
 * "Günün marşrutu": Google Maps directions through the day's items in order, at most
 * `PLAN_ROUTE_MAX_STOPS` stops. Null below two items. `truncated` when places were left out.
 */
export function dayRouteUrl(
  items: readonly { title: string; place: string | null }[],
  area: string | null,
): { url: string; stops: number; truncated: boolean } | null {
  if (items.length < 2) return null;
  const stops = items.slice(0, PLAN_ROUTE_MAX_STOPS).map((i) => placeQuery(i, area));
  const origin = stops[0];
  const destination = stops[stops.length - 1];
  if (origin === undefined || destination === undefined) return null;
  const waypoints = stops.slice(1, -1);
  const q = [
    `origin=${encodeURIComponent(origin)}`,
    `destination=${encodeURIComponent(destination)}`,
    ...(waypoints.length ? [`waypoints=${waypoints.map(encodeURIComponent).join('%7C')}`] : []),
  ];
  return {
    url: `${MAPS}/dir/?api=1&${q.join('&')}`,
    stops: stops.length,
    truncated: items.length > PLAN_ROUTE_MAX_STOPS,
  };
}
