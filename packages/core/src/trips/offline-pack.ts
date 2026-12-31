import { z } from 'zod';
import { summarizeProgress } from '../checklist/checklist';
import { countdown, tripLength } from './trips';
import {
  AIRPORT_ROLES,
  AIRPORT_TRANSIT_STATUSES,
  AIRPORT_TRANSPORT_KINDS,
  MAX_TRIP_AIRPORTS,
  PACK_TRANSPORT_ROWS,
  clampCard,
  type AirportCardView,
} from '../airports/guide';
import type { RateTable } from '../travel/currency';
import { PLAN_CATEGORIES } from './day-plan';
import type { VisaType } from '../visa/types';

/**
 * Offline trip pack: one read-only JSON document the phone keeps (encrypted) so a trip opens
 * without internet. Built on request in the UI language; the server stores nothing.
 * It never holds visa verification dates, offers, buy advice, bookings or expense rows.
 */
export const OFFLINE_PACK_VERSION = 3;
/**
 * Versions the server can build: v1 for installed apps that do not ask for `?version=2`,
 * v2 adds airport cards, v3 adds the day-by-day plan (Gün-gün plan).
 */
export const OFFLINE_PACK_VERSIONS = [1, 2, 3] as const;
export type OfflinePackVersion = (typeof OFFLINE_PACK_VERSIONS)[number];
/**
 * Hard cap on the serialized pack (UTF-8 bytes). In v2 airport cards are dropped first
 * (`airportsOmitted`); a pack still over the cap is refused, never trimmed further.
 */
export const OFFLINE_PACK_MAX_BYTES = 65_536;
/** The device shows "may be out of date" after this many hours. */
export const OFFLINE_PACK_STALE_HOURS = 72;
/** Packs are removed from the device this many days after the trip's last day. */
export const OFFLINE_PACK_KEEP_DAYS = 7;

const url = z.string().regex(/^https?:\/\/\S+$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const direction = z.enum(['owes', 'owed', 'settled']);

const packAirportSchema = z
  .object({
    code: z.string().regex(/^[A-Z]{3}$/),
    role: z.enum(AIRPORT_ROLES).nullable(),
    name: z.string(),
    city: z.string().nullable(),
    countryCode: z.string().length(2),
    terminals: z.string().nullable(),
    cityNote: z.string().nullable(),
    officialUrl: url.nullable(),
    transport: z
      .array(
        z
          .object({
            kind: z.enum(AIRPORT_TRANSPORT_KINDS),
            title: z.string(),
            text: z.string().nullable(),
            price: z
              .object({
                min: z.number().int(),
                max: z.number().int(),
                currency: z.string(),
                approx: z.literal(true),
                approxUser: z
                  .object({ min: z.number().int(), max: z.number().int(), currency: z.string() })
                  .strict()
                  .optional(),
                text: z.string(),
                userText: z.string().nullable(),
              })
              .strict()
              .nullable(),
            durationMin: z.number().int().nullable(),
            officialUrl: url.nullable(),
            sourceUrl: url,
          })
          .strict(),
      )
      .max(PACK_TRANSPORT_ROWS),
    transportTotal: z.number().int().min(0),
    transit: z.union([
      z.object({ kind: z.literal('unknown') }).strict(),
      z
        .object({
          kind: z.enum(AIRPORT_TRANSIT_STATUSES),
          conditions: z.string().nullable(),
          maxHours: z.number().int().nullable(),
          sourceUrl: url.nullable(),
        })
        .strict(),
    ]),
  })
  .strict();

const packPlanItemSchema = z
  .object({
    id: z.string().max(64),
    startTime: z
      .string()
      .regex(/^\d{2}:\d{2}$/)
      .nullable(),
    endTime: z
      .string()
      .regex(/^\d{2}:\d{2}$/)
      .nullable(),
    category: z.enum(PLAN_CATEGORIES),
    categoryText: z.string(),
    title: z.string(),
    place: z.string().nullable(),
    note: z.string().nullable(),
    /** Google Maps search link (opens only online). */
    mapsUrl: url,
  })
  .strict();

/** Gün-gün plan in a v3 pack: read-only days with texts in the pack's language. */
const packPlanSchema = z
  .object({
    days: z.array(
      z
        .object({
          day: z.number().int().min(1),
          date: day,
          title: z.string(),
          dateText: z.string(),
          routeUrl: url.nullable(),
          items: z.array(packPlanItemSchema),
        })
        .strict(),
    ),
    unplanned: z.array(packPlanItemSchema),
    /** Notes were left out to stay under 64 KB. */
    notesOmitted: z.boolean(),
    /** Items left out (from the last day back) to stay under 64 KB. */
    itemsOmitted: z.number().int().min(0),
  })
  .strict();
export type OfflinePackPlan = z.infer<typeof packPlanSchema>;

const packBaseSchema = z.object({
  tripId: z.string().min(1).max(64),
  /** SHA-256 of the user id (hex): ties the device copy to one account, no raw id. */
  userKey: z.string().regex(/^[0-9a-f]{64}$/),
  /** When the server built this pack (ISO). "Son yenilənmə" on the device. */
  generatedAt: z.string().datetime(),
  locale: z.enum(['az', 'en', 'ru', 'tr']),
  trip: z
    .object({
      destinationCode: z.string().length(2),
      name: z.string(),
      flag: z.string(),
      originAirport: z.string(),
      startDate: day,
      endDate: day,
      nights: z.number().int().min(0),
      days: z.number().int().min(1),
      travelers: z.number().int().min(1),
      /** Texts in the pack's language (dates as stored; the countdown is computed on the device). */
      display: z.object({ range: z.string(), nights: z.string(), travelers: z.string() }).strict(),
    })
    .strict(),
  flightHotel: z
    .object({
      savedFlightText: z.string().nullable(),
      savedHotelText: z.string().nullable(),
      flightBought: z.boolean(),
      hotelBooked: z.boolean(),
      /** Absolute `/go` partner links; they open only online. */
      flightUrl: url.nullable(),
      hotelUrl: url.nullable(),
    })
    .strict(),
  visa: z
    .object({
      type: z.enum(['visa_free', 'visa_on_arrival', 'evisa', 'eta', 'visa_required']).nullable(),
      visaFree: z.boolean(),
      maxStayDays: z.number().int().positive().nullable(),
      maxStayText: z.string().nullable(),
      notes: z.string().nullable(),
      altEntry: z
        .object({
          visas: z.array(z.string()),
          maxStayText: z.string().nullable(),
          conditions: z.string().nullable(),
        })
        .strict()
        .nullable(),
      checklist: z
        .object({
          items: z.array(
            z
              .object({
                id: z.string().max(64),
                label: z.string(),
                description: z.string().nullable(),
                required: z.boolean(),
                checked: z.boolean(),
              })
              .strict(),
          ),
          progress: z
            .object({
              done: z.number().int(),
              total: z.number().int(),
              requiredDone: z.number().int(),
              requiredTotal: z.number().int(),
              ready: z.boolean(),
            })
            .strict(),
        })
        .strict()
        .nullable(),
    })
    .strict(),
  links: z.array(
    z
      .object({
        kind: z.enum(['visaSource', 'evisa', 'checklistSource', 'appointment']),
        url,
        provider: z.string().nullable(),
      })
      .strict(),
  ),
  country: z
    .object({
      currency: z.string(),
      currencyName: z.string().nullable(),
      rate: z
        .object({
          from: z.string(),
          to: z.string(),
          micros: z.number().int().positive(),
          /** Formatted number in the pack's language ("0,6312"). */
          value: z.string(),
          date: day,
          source: z.string(),
        })
        .strict()
        .nullable(),
      plugType: z.string(),
      language: z.string(),
      tips: z.array(z.string()),
    })
    .strict()
    .nullable(),
  budget: z
    .object({ totalCents: z.number().int(), currency: z.string(), total: z.string() })
    .strict()
    .nullable(),
  expenses: z
    .object({
      currency: z.string(),
      totalCents: z.number().int(),
      /** "Cəmi: 412,60 AZN · 9 xərc" in the pack's language. */
      total: z.string(),
      count: z.number().int().min(0),
      summary: z.string(),
      me: z
        .object({ balanceCents: z.number().int(), balance: z.string(), direction })
        .strict()
        .nullable(),
      transfers: z.array(
        z
          .object({
            from: z.string(),
            to: z.string(),
            amountCents: z.number().int(),
            amount: z.string(),
          })
          .strict(),
      ),
      balances: z.array(
        z
          .object({
            name: z.string(),
            isMe: z.boolean(),
            balanceCents: z.number().int(),
            balance: z.string(),
            direction,
            word: z.string(),
          })
          .strict(),
      ),
    })
    .strict()
    .nullable(),
  notes: z.string().nullable(),
});

/** Version 1 (installed apps): no airport cards. */
export const offlinePackV1Schema = packBaseSchema.extend({ version: z.literal(1) }).strict();
/** Version 2: v1 + the trip's published airport cards (pack locale only, ≤ 5). */
export const offlinePackSchema = packBaseSchema
  .extend({
    version: z.literal(2),
    airports: z.array(packAirportSchema).max(MAX_TRIP_AIRPORTS),
    /** Some airport cards did not fit in 64 KB and were left out. */
    airportsOmitted: z.boolean(),
  })
  .strict();

/** Version 3: v2 + the day-by-day plan. */
export const offlinePackV3Schema = offlinePackSchema
  .extend({ version: z.literal(3), plan: packPlanSchema })
  .strict();

export type OfflinePackV1 = z.infer<typeof offlinePackV1Schema>;
export type OfflinePackV2 = z.infer<typeof offlinePackSchema>;
export type OfflinePackV3 = z.infer<typeof offlinePackV3Schema>;
export type OfflinePack = OfflinePackV1 | OfflinePackV2 | OfflinePackV3;

/** Rate line in a pack: 1 `from` in `to`, with source and date; null when not meaningful. */
export function packRate(
  from: string,
  to: string,
  table: Pick<RateTable, 'aznPer' | 'date' | 'source'> | null,
): { from: string; to: string; micros: number; date: string; source: string } | null {
  if (!table || from === to) return null;
  const a = from === 'AZN' ? 1 : table.aznPer[from];
  const b = to === 'AZN' ? 1 : table.aznPer[to];
  if (!a || !b) return null;
  const micros = Math.round((a / b) * 1_000_000);
  return micros > 0 ? { from, to, micros, date: table.date, source: table.source } : null;
}

/** Everything the builder needs, already loaded and in the UI language (no I/O here). */
export interface OfflinePackInput {
  /** 1 (default, what installed apps get), 2 (with airport cards) or 3 (+ day plan). */
  version?: OfflinePackVersion;
  /** The day plan (v3 only), texts already in the pack language; notes / items are trimmed here. */
  plan?: Omit<OfflinePackPlan, 'notesOmitted' | 'itemsOmitted'>;
  /** Published airport cards in journey order (v2 only; extra ones are dropped). */
  airports?: AirportCardView[];
  userKey: string;
  locale: OfflinePack['locale'];
  now: Date;
  trip: {
    id: string;
    destinationCode: string;
    name: string;
    flag: string;
    originAirport: string;
    startDate: string;
    endDate: string;
    travelers: number;
    flightBought: boolean;
    hotelBooked: boolean;
    savedFlightText: string | null;
    savedHotelText: string | null;
    flightUrl: string | null;
    hotelUrl: string | null;
    notes: string | null;
  };
  display: { range: string; nights: string; travelers: string };
  visa: {
    type: VisaType;
    maxStayDays: number | null;
    maxStayText: string | null;
    notes: string | null;
    sourceUrl: string | null;
    evisaUrl: string | null;
    altEntry: { visas: string[]; maxStayText: string | null; conditions: string | null } | null;
  } | null;
  checklist: {
    items: { id: string; label: string; description: string | null; required: boolean }[];
    checked: readonly string[];
    sourceUrl: string | null;
    appointmentUrl: string | null;
    appointmentProvider: string | null;
  } | null;
  guide: {
    currency: string;
    currencyName: string | null;
    plugType: string;
    language: string;
    tips: string[];
  } | null;
  userCurrency: string;
  rates: Pick<RateTable, 'aznPer' | 'date' | 'source'> | null;
  formatRate: (micros: number) => string;
  budget: { totalCents: number; currency: string; total: string } | null;
  /** The ledger view the user may see (extra fields are dropped here); null without access. */
  ledger: {
    currency: string;
    totalCents: number;
    total: string;
    count: number;
    summary: string;
    me: { balanceCents: number; balance: string; direction: 'owes' | 'owed' | 'settled' } | null;
    transfers: { from: string; to: string; amountCents: number; amount: string }[];
    balances: {
      name: string;
      isMe: boolean;
      balanceCents: number;
      balance: string;
      direction: 'owes' | 'owed' | 'settled';
      word: string;
    }[];
  } | null;
}

export class OfflinePackError extends Error {
  constructor(
    readonly code: 'pack_too_large' | 'trip_ended',
    readonly bytes?: number,
  ) {
    super(code);
    this.name = 'OfflinePackError';
  }
}

/** UTF-8 size of the serialized pack. */
export function packBytes(pack: unknown): number {
  return new TextEncoder().encode(JSON.stringify(pack)).length;
}

const today = (now: Date) => now.toISOString().slice(0, 10);

const isHttpUrl = (u: string) => /^https?:\/\/\S+$/.test(u);

function progressOf(items: { id: string; required: boolean }[], checked: Set<string>) {
  const p = summarizeProgress(items, checked);
  return {
    done: p.done,
    total: p.total,
    requiredDone: p.requiredDone,
    requiredTotal: p.requiredTotal,
    ready: p.ready,
  };
}

/**
 * Builds the pack from loaded data. Copies only the fields listed in `offlinePackSchema`
 * (anything else in the input is dropped), refuses ended trips and packs over 64 KB.
 */
export function buildOfflinePack(input: OfflinePackInput & { version: 3 }): OfflinePackV3;
export function buildOfflinePack(input: OfflinePackInput & { version: 2 }): OfflinePackV2;
export function buildOfflinePack(input: OfflinePackInput): OfflinePack;
export function buildOfflinePack(input: OfflinePackInput): OfflinePack {
  const t = input.trip;
  if (countdown(t.startDate, t.endDate, today(input.now)).kind === 'ended')
    throw new OfflinePackError('trip_ended');
  const { nights, days } = tripLength(t.startDate, t.endDate);
  const c = input.checklist;
  const checked = new Set(c?.checked ?? []);
  const links: OfflinePack['links'] = [];
  const add = (
    kind: OfflinePack['links'][number]['kind'],
    u: string | null,
    provider = null as string | null,
  ) => {
    if (u && isHttpUrl(u) && !links.some((x) => x.url === u))
      links.push({ kind, url: u, provider });
  };
  add('visaSource', input.visa?.sourceUrl ?? null);
  add('evisa', input.visa?.evisaUrl ?? null);
  add('checklistSource', c?.sourceUrl ?? null);
  add('appointment', c?.appointmentUrl ?? null, c?.appointmentProvider ?? null);

  const g = input.guide;
  const rate = g ? packRate(g.currency, input.userCurrency, input.rates) : null;
  const l = input.ledger;

  const base: Omit<OfflinePackV1, 'version'> = {
    tripId: t.id,
    userKey: input.userKey,
    generatedAt: input.now.toISOString(),
    locale: input.locale,
    trip: {
      destinationCode: t.destinationCode,
      name: t.name,
      flag: t.flag,
      originAirport: t.originAirport,
      startDate: t.startDate,
      endDate: t.endDate,
      nights,
      days,
      travelers: t.travelers,
      display: {
        range: input.display.range,
        nights: input.display.nights,
        travelers: input.display.travelers,
      },
    },
    flightHotel: {
      savedFlightText: t.savedFlightText,
      savedHotelText: t.savedHotelText,
      flightBought: t.flightBought,
      hotelBooked: t.hotelBooked,
      flightUrl: t.flightUrl && isHttpUrl(t.flightUrl) ? t.flightUrl : null,
      hotelUrl: t.hotelUrl && isHttpUrl(t.hotelUrl) ? t.hotelUrl : null,
    },
    visa: {
      type: input.visa?.type ?? null,
      visaFree: input.visa?.type === 'visa_free',
      maxStayDays: input.visa?.maxStayDays ?? null,
      maxStayText: input.visa?.maxStayText ?? null,
      notes: input.visa?.notes ?? null,
      altEntry: input.visa?.altEntry
        ? {
            visas: [...input.visa.altEntry.visas],
            maxStayText: input.visa.altEntry.maxStayText,
            conditions: input.visa.altEntry.conditions,
          }
        : null,
      checklist: c
        ? {
            items: c.items.map((i) => ({
              id: i.id,
              label: i.label,
              description: i.description,
              required: i.required,
              checked: checked.has(i.id),
            })),
            progress: progressOf(c.items, checked),
          }
        : null,
    },
    links,
    country: g
      ? {
          currency: g.currency,
          currencyName: g.currencyName,
          rate: rate ? { ...rate, value: input.formatRate(rate.micros) } : null,
          plugType: g.plugType,
          language: g.language,
          tips: [...g.tips],
        }
      : null,
    budget: input.budget
      ? {
          totalCents: input.budget.totalCents,
          currency: input.budget.currency,
          total: input.budget.total,
        }
      : null,
    expenses: l
      ? {
          currency: l.currency,
          totalCents: l.totalCents,
          total: l.total,
          count: l.count,
          summary: l.summary,
          me: l.me
            ? { balanceCents: l.me.balanceCents, balance: l.me.balance, direction: l.me.direction }
            : null,
          transfers: l.transfers.map((x) => ({
            from: x.from,
            to: x.to,
            amountCents: x.amountCents,
            amount: x.amount,
          })),
          balances: l.balances.map((b) => ({
            name: b.name,
            isMe: b.isMe,
            balanceCents: b.balanceCents,
            balance: b.balance,
            direction: b.direction,
            word: b.word,
          })),
        }
      : null,
    notes: t.notes && t.notes.trim() ? t.notes : null,
  };
  if ((input.version ?? 1) === 1) {
    const pack: OfflinePackV1 = { version: 1, ...base };
    const bytes = packBytes(pack);
    if (bytes > OFFLINE_PACK_MAX_BYTES) throw new OfflinePackError('pack_too_large', bytes);
    return offlinePackV1Schema.parse(pack);
  }
  const cards = (input.airports ?? []).slice(0, MAX_TRIP_AIRPORTS).map(clampCard);
  const kept = new Set(cards.map((_, i) => i));
  const make = (): OfflinePackV2 => ({
    version: 2,
    ...base,
    airports: cards.filter((_, i) => kept.has(i)),
    airportsOmitted: kept.size < (input.airports ?? []).length,
  });
  let pack = make();
  for (const i of airportDropOrder(cards)) {
    if (packBytes(pack) <= OFFLINE_PACK_MAX_BYTES) break;
    kept.delete(i);
    pack = make();
  }
  if (input.version === 3) return finishV3(pack, input.plan ?? { days: [], unplanned: [] });
  const bytes = packBytes(pack);
  if (bytes > OFFLINE_PACK_MAX_BYTES) throw new OfflinePackError('pack_too_large', bytes);
  return offlinePackSchema.parse(pack);
}

/**
 * v3: adds the plan to a v2 pack (airport cards already trimmed). Still over 64 KB: item notes
 * go first, then items from the last day back (Plansız first); a pack is never refused for the
 * plan alone.
 */
function finishV3(
  v2: OfflinePackV2,
  plan: Omit<OfflinePackPlan, 'notesOmitted' | 'itemsOmitted'>,
): OfflinePackV3 {
  const copyItem = (i: OfflinePackPlan['unplanned'][number], withNote: boolean) => ({
    id: i.id,
    startTime: i.startTime,
    endTime: i.endTime,
    category: i.category,
    categoryText: i.categoryText,
    title: i.title,
    place: i.place,
    note: withNote ? i.note : null,
    mapsUrl: i.mapsUrl,
  });
  const total = plan.days.reduce((n, d) => n + d.items.length, 0) + plan.unplanned.length;
  const make = (withNotes: boolean, keep: number): OfflinePackV3 => {
    let left = keep;
    const take = <T>(list: readonly T[]) => {
      const n = Math.max(0, Math.min(list.length, left));
      left -= n;
      return list.slice(0, n);
    };
    const days = plan.days.map((d) => ({
      day: d.day,
      date: d.date,
      title: d.title,
      dateText: d.dateText,
      routeUrl: d.routeUrl,
      items: take(d.items).map((i) => copyItem(i, withNotes)),
    }));
    const unplanned = take(plan.unplanned).map((i) => copyItem(i, withNotes));
    const hadNotes = [...plan.days.flatMap((d) => d.items), ...plan.unplanned].some((i) => i.note);
    return {
      ...v2,
      version: 3,
      plan: {
        days,
        unplanned,
        notesOmitted: !withNotes && hadNotes,
        itemsOmitted: total - Math.min(total, keep),
      },
    };
  };
  let pack = make(true, total);
  if (packBytes(pack) > OFFLINE_PACK_MAX_BYTES) pack = make(false, total);
  let keep = total;
  while (packBytes(pack) > OFFLINE_PACK_MAX_BYTES && keep > 0) {
    keep = Math.max(0, keep - 10);
    pack = make(false, keep);
  }
  const bytes = packBytes(pack);
  if (bytes > OFFLINE_PACK_MAX_BYTES) throw new OfflinePackError('pack_too_large', bytes);
  return offlinePackV3Schema.parse(pack);
}

/**
 * Indexes of airport cards in the order they leave a pack that is too large (owner answer 1):
 * the second arrival airport, the departure, the first arrival, then the transits (the later
 * transit first) — transit cards matter most, so they go last.
 */
export function airportDropOrder(cards: readonly Pick<AirportCardView, 'role'>[]): number[] {
  const of = (role: string) => cards.flatMap((c, i) => (c.role === role ? [i] : []));
  const arrivals = of('arrival');
  return [
    ...arrivals.slice(1).reverse(),
    ...of('departure'),
    ...arrivals.slice(0, 1),
    ...of('transit').reverse(),
    ...cards.flatMap((c, i) => (c.role === null ? [i] : [])),
  ];
}
