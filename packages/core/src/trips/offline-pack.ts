import { z } from 'zod';
import { summarizeProgress } from '../checklist/checklist';
import { countdown, tripLength } from './trips';
import type { RateTable } from '../travel/currency';
import type { VisaType } from '../visa/types';

/**
 * Offline trip pack: one read-only JSON document the phone keeps (encrypted) so a trip opens
 * without internet. Built on request in the UI language; the server stores nothing.
 * It never holds visa verification dates, offers, buy advice, bookings or expense rows.
 */
export const OFFLINE_PACK_VERSION = 1;
/** Hard cap on the serialized pack (UTF-8 bytes); larger packs are refused, never trimmed. */
export const OFFLINE_PACK_MAX_BYTES = 65_536;
/** The device shows "may be out of date" after this many hours. */
export const OFFLINE_PACK_STALE_HOURS = 72;
/** Packs are removed from the device this many days after the trip's last day. */
export const OFFLINE_PACK_KEEP_DAYS = 7;

const url = z.string().regex(/^https?:\/\/\S+$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const direction = z.enum(['owes', 'owed', 'settled']);

export const offlinePackSchema = z
  .object({
    version: z.literal(OFFLINE_PACK_VERSION),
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
        display: z
          .object({ range: z.string(), nights: z.string(), travelers: z.string() })
          .strict(),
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
  })
  .strict();

export type OfflinePack = z.infer<typeof offlinePackSchema>;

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

  const pack: OfflinePack = {
    version: OFFLINE_PACK_VERSION,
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
  const bytes = packBytes(pack);
  if (bytes > OFFLINE_PACK_MAX_BYTES) throw new OfflinePackError('pack_too_large', bytes);
  return offlinePackSchema.parse(pack);
}
