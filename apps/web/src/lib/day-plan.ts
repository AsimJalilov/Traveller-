import 'server-only';
import {
  PLAN_CATEGORIES,
  PLAN_MAX_ITEMS_PER_DAY,
  PLAN_MAX_ITEMS_PER_TRIP,
  dayRouteUrl,
  flagEmoji,
  groupPlan,
  isoDay,
  moveOptions,
  parsePlanItem,
  placeMapsUrl,
  planDays,
  planMoveSchema,
  type OfflinePackPlan,
  type PlanCategory,
} from '@travelapp/core';
import { PlanError, dayPlanRepo, expenseRepo, getPrisma, type PlanItemRecord } from '@travelapp/db';
import {
  format,
  getMessages,
  holidayDayLong,
  plural,
  regionName,
  type Locale,
} from '@travelapp/i18n';
import { tripRange } from '@/components/trips/trip-ui';

/** Gün-gün plan (spec docs/specs/2026-12-31-day-plan.md): access, views and writes (web + API). */

export interface PlanTrip {
  id: string;
  destinationCode: string;
  startDate: string;
  endDate: string;
  /** Number of plan days (trip days, end inclusive). */
  days: number;
}

export interface PlanAccess {
  trip: PlanTrip;
  /** Trip owner, or a companion from the trip's shared expense list. */
  role: 'owner' | 'member';
  canEdit: boolean;
}

/**
 * Who may see / edit a trip's plan: the trip owner (edit), and app users in the trip's shared
 * expense list — `edit` access edits, `readOnly` access views. Everyone else: null (404).
 */
export async function planAccess(userId: string, tripId: string): Promise<PlanAccess | null> {
  const db = getPrisma();
  const t = await db.trip.findUnique({
    where: { id: tripId },
    select: { id: true, userId: true, destinationCode: true, startDate: true, endDate: true },
  });
  if (!t) return null;
  const trip: PlanTrip = {
    id: t.id,
    destinationCode: t.destinationCode,
    startDate: isoDay(t.startDate),
    endDate: isoDay(t.endDate),
    days: planDays(isoDay(t.startDate), isoDay(t.endDate)).length,
  };
  if (t.userId === userId) return { trip, role: 'owner', canEdit: true };
  const ledger = await expenseRepo.getLedgerFor(db, { tripId }, userId).catch(() => null);
  if (!ledger || ledger.access === 'owner') return null;
  return { trip, role: 'member', canEdit: ledger.access === 'edit' };
}

export interface PlanItemView {
  id: string;
  day: number | null;
  startTime: string | null;
  endTime: string | null;
  /** "10:00–12:00", "10:00" or null. */
  timeText: string | null;
  category: PlanCategory;
  categoryText: string;
  title: string;
  place: string | null;
  note: string | null;
  mapsUrl: string;
  /** "Dəyişdi: Aysel" when the last editor is not the viewer; else null. */
  editedBy: string | null;
  canUp: boolean;
  canDown: boolean;
}

export interface PlanDayView {
  day: number;
  date: string;
  title: string;
  dateText: string;
  items: PlanItemView[];
  routeUrl: string | null;
  /** "Marşrutda ilk 10 yer" when the day has more places than a route link takes. */
  routeNote: string | null;
  full: boolean;
  fullText: string | null;
}

export interface PlanView {
  tripId: string;
  access: 'owner' | 'member';
  canEdit: boolean;
  trip: { destinationCode: string; name: string; flag: string; range: string };
  days: PlanDayView[];
  unplanned: PlanItemView[];
  count: number;
  tripFull: boolean;
  limits: { perDay: number; perTrip: number };
  categories: { value: PlanCategory; label: string }[];
  /** Day picker options: "1" … "N" and "none" (Plansız). */
  dayOptions: { value: string; label: string }[];
}

/** Map searches add the country name in English (what Google Maps resolves most reliably). */
const mapArea = (code: string) => regionName('en', code);

const timeText = (s: string | null, e: string | null) => (s ? (e ? `${s}–${e}` : s) : null);

function itemView(
  i: PlanItemRecord,
  locale: Locale,
  viewerId: string,
  area: string,
  siblings: PlanItemRecord[],
  canEdit: boolean,
): PlanItemView {
  const t = getMessages(locale).dayPlan;
  const moves = canEdit ? moveOptions(siblings, i.id) : { up: false, down: false };
  return {
    id: i.id,
    day: i.day,
    startTime: i.startTime,
    endTime: i.endTime,
    timeText: timeText(i.startTime, i.endTime),
    category: i.category,
    categoryText: t.category[i.category] ?? t.category.other,
    title: i.title,
    place: i.place,
    note: i.note,
    mapsUrl: placeMapsUrl(i, area),
    editedBy:
      i.updatedById && i.updatedById !== viewerId
        ? format(t.editedBy, { name: i.updatedByName ?? t.companion })
        : null,
    canUp: moves.up,
    canDown: moves.down,
  };
}

export const dayTitle = (locale: Locale, n: number) =>
  format(getMessages(locale).dayPlan.dayTitle, { n });

/** The plan as the viewer sees it (texts in `locale`). */
export async function loadPlanView(
  access: PlanAccess,
  viewerId: string,
  locale: Locale,
): Promise<PlanView> {
  const t = getMessages(locale).dayPlan;
  const { trip } = access;
  const items = await dayPlanRepo.listItems(getPrisma(), trip.id);
  const g = groupPlan(items, trip.startDate, trip.endDate);
  const area = mapArea(trip.destinationCode);
  const tripFull = items.length >= PLAN_MAX_ITEMS_PER_TRIP;
  const days: PlanDayView[] = g.days.map((d) => {
    const route = dayRouteUrl(d.items, area);
    const full = d.items.length >= PLAN_MAX_ITEMS_PER_DAY;
    return {
      day: d.day,
      date: d.date,
      title: dayTitle(locale, d.day),
      dateText: holidayDayLong(locale, d.date),
      items: d.items.map((i) => itemView(i, locale, viewerId, area, d.items, access.canEdit)),
      routeUrl: route?.url ?? null,
      routeNote: route?.truncated ? format(t.routeTruncated, { count: route.stops }) : null,
      full,
      fullText: full
        ? format(t.dayFull, { count: d.items.length, limit: PLAN_MAX_ITEMS_PER_DAY })
        : null,
    };
  });
  return {
    tripId: trip.id,
    access: access.role,
    canEdit: access.canEdit,
    trip: {
      destinationCode: trip.destinationCode,
      name: regionName(locale, trip.destinationCode),
      flag: flagEmoji(trip.destinationCode),
      range: tripRange(locale, trip.startDate, trip.endDate),
    },
    days,
    unplanned: g.unplanned.map((i) =>
      itemView(i, locale, viewerId, area, g.unplanned, access.canEdit),
    ),
    count: items.length,
    tripFull,
    limits: { perDay: PLAN_MAX_ITEMS_PER_DAY, perTrip: PLAN_MAX_ITEMS_PER_TRIP },
    categories: PLAN_CATEGORIES.map((c) => ({ value: c, label: t.category[c] })),
    dayOptions: [
      ...days.map((d) => ({ value: String(d.day), label: `${d.title} · ${d.dateText}` })),
      { value: 'none', label: t.unplanned },
    ],
  };
}

/** Trip page / app row: "5 yer · 4 gün" or "Planı qur". */
export async function planRowText(tripId: string, days: number, locale: Locale) {
  const t = getMessages(locale).dayPlan;
  const count = await dayPlanRepo.countItems(getPrisma(), tripId);
  return {
    count,
    text: count ? plural(locale, t.rowCount, count, { days }) : t.rowStart,
  };
}

/** The plan for the offline pack (v3): same texts, read-only, no editor names. */
export async function planForPack(
  trip: { id: string; destinationCode: string; startDate: string; endDate: string },
  locale: Locale,
): Promise<Omit<OfflinePackPlan, 'notesOmitted' | 'itemsOmitted'>> {
  const t = getMessages(locale).dayPlan;
  const items = await dayPlanRepo.listItems(getPrisma(), trip.id);
  const g = groupPlan(items, trip.startDate, trip.endDate);
  const area = mapArea(trip.destinationCode);
  const item = (i: PlanItemRecord) => ({
    id: i.id,
    startTime: i.startTime,
    endTime: i.endTime,
    category: i.category,
    categoryText: t.category[i.category] ?? t.category.other,
    title: i.title,
    place: i.place,
    note: i.note,
    mapsUrl: placeMapsUrl(i, area),
  });
  return {
    days: g.days.map((d) => ({
      day: d.day,
      date: d.date,
      title: dayTitle(locale, d.day),
      dateText: holidayDayLong(locale, d.date),
      routeUrl: dayRouteUrl(d.items, area)?.url ?? null,
      items: d.items.map(item),
    })),
    unplanned: g.unplanned.map(item),
  };
}

/** JSON for `/api/v1` (the app shows these texts as they are). */
export const planJson = (v: PlanView) => v;

export type PlanWriteResult =
  | { ok: true; item?: PlanItemView }
  | {
      ok: false;
      status: number;
      error: string;
      errors?: Record<string, string>;
      limit?: number;
    };

function writeError(e: unknown): PlanWriteResult {
  if (e instanceof PlanError) {
    if (e.code === 'not_found') return { ok: false, status: 404, error: 'not_found' };
    return { ok: false, status: 409, error: e.code, limit: e.limit };
  }
  throw e;
}

async function writable(
  userId: string,
  tripId: string,
): Promise<PlanAccess | Extract<PlanWriteResult, { ok: false }>> {
  const access = await planAccess(userId, tripId);
  if (!access) return { ok: false, status: 404, error: 'not_found' };
  if (!access.canEdit) return { ok: false, status: 403, error: 'read_only' };
  return access;
}

const isFail = (v: unknown): v is Extract<PlanWriteResult, { ok: false }> =>
  typeof v === 'object' && v !== null && 'ok' in v && v.ok === false;

async function viewOf(access: PlanAccess, userId: string, id: string, locale: Locale) {
  const v = await loadPlanView(access, userId, locale);
  return [...v.days.flatMap((d) => d.items), ...v.unplanned].find((i) => i.id === id);
}

export async function addPlanItem(
  userId: string,
  tripId: string,
  raw: unknown,
  locale: Locale,
): Promise<PlanWriteResult> {
  const access = await writable(userId, tripId);
  if (isFail(access)) return access;
  const parsed = parsePlanItem(raw, access.trip.days);
  if (!parsed.ok) return { ok: false, status: 400, error: 'invalid', errors: parsed.errors };
  try {
    const r = await dayPlanRepo.createItem(
      getPrisma(),
      userId,
      tripId,
      parsed.data,
      access.trip.days,
    );
    return { ok: true, item: await viewOf(access, userId, r.id, locale) };
  } catch (e) {
    return writeError(e);
  }
}

export async function updatePlanItem(
  userId: string,
  tripId: string,
  itemId: string,
  raw: unknown,
  locale: Locale,
): Promise<PlanWriteResult> {
  const access = await writable(userId, tripId);
  if (isFail(access)) return access;
  const parsed = parsePlanItem(raw, access.trip.days);
  if (!parsed.ok) return { ok: false, status: 400, error: 'invalid', errors: parsed.errors };
  try {
    const r = await dayPlanRepo.updateItem(
      getPrisma(),
      userId,
      tripId,
      itemId,
      parsed.data,
      access.trip.days,
    );
    if (!r) return { ok: false, status: 404, error: 'not_found' };
    return { ok: true, item: await viewOf(access, userId, r.id, locale) };
  } catch (e) {
    return writeError(e);
  }
}

export async function movePlanItem(
  userId: string,
  tripId: string,
  itemId: string,
  raw: unknown,
): Promise<PlanWriteResult> {
  const access = await writable(userId, tripId);
  if (isFail(access)) return access;
  const parsed = planMoveSchema(access.trip.days).safeParse(raw ?? {});
  if (!parsed.success) return { ok: false, status: 400, error: 'invalid' };
  try {
    const found = await dayPlanRepo.moveItem(
      getPrisma(),
      userId,
      tripId,
      itemId,
      parsed.data,
      access.trip.days,
    );
    return found ? { ok: true } : { ok: false, status: 404, error: 'not_found' };
  } catch (e) {
    return writeError(e);
  }
}

export async function deletePlanItem(
  userId: string,
  tripId: string,
  itemId: string,
): Promise<PlanWriteResult> {
  const access = await writable(userId, tripId);
  if (isFail(access)) return access;
  return (await dayPlanRepo.deleteItem(getPrisma(), tripId, itemId))
    ? { ok: true }
    : { ok: false, status: 404, error: 'not_found' };
}
