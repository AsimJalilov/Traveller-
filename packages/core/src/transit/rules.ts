import { z } from 'zod';
import { CONTENT_LOCALES, pickLocalized, type LocalizedText } from '../checklist/checklist';
import { THIRD_COUNTRY_VISAS, type ThirdCountryVisa } from '../visa/alt-entry';
import { isAllowedGuideSource, type GuideSourceHostEntry } from '../visa-guide/sources';
import {
  TRANSIT_AREAS,
  TRANSIT_CONDITION_FLAGS,
  TRANSIT_PLACE_KINDS,
  TRANSIT_RESIDENCE_CODES,
  TRANSIT_RULE_TYPES,
  TRANSIT_SCENARIOS,
  type HeldVisas,
  type PublicTransitRule,
  type TransitConditions,
  type TransitPlaceKind,
  type TransitResidenceCode,
  type TransitRuleScenario,
  type TransitRuleType,
} from './types';

/** `verifiedBy` of seeded rows: never shown until an admin verifies and publishes. */
export const TRANSIT_SEED_VERIFIER = 'seed-draft';
export const TRANSIT_TEXT_MAX = 600;
export const TRANSIT_NOTE_MAX = 500;
export const TRANSIT_MAX_HOURS = 720;

/** A draft marker: the seed verifier or any "draft:*" name. */
export function isTransitDraftMarker(verifiedBy: string | null | undefined): boolean {
  const v = (verifiedBy ?? '').trim();
  return !v || v === TRANSIT_SEED_VERIFIER || v.toLowerCase().startsWith('draft:');
}

/** Wikipedia is never a source for transit rules (any subdomain). */
export function isWikipediaUrl(url: string): boolean {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return h === 'wikipedia.org' || h.endsWith('.wikipedia.org');
  } catch {
    return false;
  }
}

/** Source check for transit rules: the guide allowlist, never Wikipedia. */
export function transitSourceCheck(
  url: string,
  hosts: readonly GuideSourceHostEntry[] = [],
):
  | { ok: true }
  | { ok: false; reason: 'invalid' | 'blocked' | 'bookingPath' | 'notAllowed' | 'wikipedia' } {
  if (isWikipediaUrl(url)) return { ok: false, reason: 'wikipedia' };
  const r = isAllowedGuideSource(url, hosts);
  return r.ok ? { ok: true } : { ok: false, reason: r.reason };
}

/** DB row shape the helpers read (JSON fields unknown). */
export interface TransitRuleRecord {
  passportCountryCode: string;
  placeKind: TransitPlaceKind;
  areaCode: string | null;
  countryCode: string | null;
  airportCode: string | null;
  scenario: TransitRuleScenario;
  type: TransitRuleType | null;
  maxHours: number | null;
  conditions: unknown;
  conditionsText: unknown;
  exemptVisas: string[];
  exemptResidence: string[];
  exemptionText: unknown;
  etaName: string | null;
  applyUrl: string | null;
  validFrom: Date | string | null;
  validUntil: Date | string | null;
  sourceUrl: string;
  verifiedBy: string;
}

const day = (d: Date | string | null) =>
  d === null ? null : typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10);

const locText = (raw: unknown): LocalizedText | null => {
  if (!raw || typeof raw !== 'object') return null;
  const out: LocalizedText = {};
  for (const l of CONTENT_LOCALES) {
    const v = (raw as Record<string, unknown>)[l];
    if (typeof v === 'string' && v.trim()) out[l] = v.trim();
  }
  return Object.keys(out).length ? out : null;
};

export function parseTransitConditions(raw: unknown): TransitConditions {
  const out: TransitConditions = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const k of TRANSIT_CONDITION_FLAGS)
    if ((raw as Record<string, unknown>)[k] === true) out[k] = true;
  return out;
}

/** True when users may see the rule: verified by an admin, typed, with an allowed https source. */
export function isPublishedTransitRule(
  r: Pick<TransitRuleRecord, 'type' | 'sourceUrl' | 'verifiedBy'>,
): boolean {
  return (
    !!r.type &&
    !isTransitDraftMarker(r.verifiedBy) &&
    !!r.sourceUrl &&
    r.sourceUrl.startsWith('https://') &&
    !isWikipediaUrl(r.sourceUrl)
  );
}

/** The user-facing shape of a published rule, or null for drafts. */
export function toPublicTransitRule(r: TransitRuleRecord): PublicTransitRule | null {
  if (!isPublishedTransitRule(r) || !r.type) return null;
  return {
    passportCountryCode: r.passportCountryCode,
    placeKind: r.placeKind,
    areaCode: r.areaCode,
    countryCode: r.countryCode,
    airportCode: r.airportCode,
    scenario: r.scenario,
    type: r.type,
    maxHours: r.maxHours,
    conditions: parseTransitConditions(r.conditions),
    conditionsText: locText(r.conditionsText),
    exemptVisas: [...r.exemptVisas],
    exemptResidence: [...r.exemptResidence],
    exemptionText: locText(r.exemptionText),
    etaName: r.etaName,
    applyUrl: r.applyUrl,
    validFrom: day(r.validFrom),
    validUntil: day(r.validUntil),
    sourceUrl: r.sourceUrl,
  };
}

/** Rule texts in the reader's language (fallback en → az). */
export function transitRuleTexts(r: PublicTransitRule, locale: string) {
  return {
    conditions: pickLocalized(r.conditionsText, locale),
    exemption: pickLocalized(r.exemptionText, locale),
  };
}

// ---------- Admin input ----------

const code2 = z
  .string()
  .trim()
  .toUpperCase()
  .refine((v) => /^[A-Z]{2}$/.test(v), 'country');
const optCode = (re: RegExp, err: string) =>
  z
    .string()
    .trim()
    .toUpperCase()
    .nullish()
    .transform((v) => v || null)
    .refine((v) => v === null || re.test(v), err);
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, 'tooLong')
    .nullish()
    .transform((v) => v || null);
const locField = z.string().trim().max(TRANSIT_TEXT_MAX, 'tooLong').default('');
const localizedOpt = z.preprocess(
  (v) => (v == null || typeof v !== 'object' ? {} : v),
  z.object({ az: locField, en: locField, ru: locField, tr: locField }),
);
const optDay = z
  .string()
  .trim()
  .nullish()
  .transform((v) => v || null)
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), 'date');
const optUrl = z
  .string()
  .trim()
  .nullish()
  .transform((v) => v || null)
  .refine((v) => v === null || v.startsWith('https://'), 'url');

/** What the admin editor saves (a draft may leave type and source empty). */
export const transitRuleInputSchema = z
  .object({
    passportCountryCode: code2,
    placeKind: z.enum(TRANSIT_PLACE_KINDS, { error: 'placeKind' }),
    areaCode: z
      .string()
      .trim()
      .toUpperCase()
      .nullish()
      .transform((v) => v || null)
      .refine((v) => v === null || (TRANSIT_AREAS as readonly string[]).includes(v), 'areaCode'),
    countryCode: optCode(/^[A-Z]{2}$/, 'countryCode'),
    airportCode: optCode(/^[A-Z]{3}$/, 'airportCode'),
    scenario: z.enum(TRANSIT_SCENARIOS, { error: 'scenario' }),
    type: z
      .enum(TRANSIT_RULE_TYPES, { error: 'type' })
      .nullish()
      .or(z.literal('').transform(() => null))
      .transform((v) => v ?? null),
    maxHours: z.preprocess(
      (v) => (v === '' || v == null ? null : Number(v)),
      z.number().int('maxHours').min(1, 'maxHours').max(TRANSIT_MAX_HOURS, 'maxHours').nullable(),
    ),
    conditions: z
      .object({
        sameTerminalOnly: z.boolean().optional(),
        onwardTicketRequired: z.boolean().optional(),
        sameDayOnly: z.boolean().optional(),
        noAirportChange: z.boolean().optional(),
      })
      .default({}),
    conditionsText: localizedOpt,
    exemptVisas: z.array(z.enum(THIRD_COUNTRY_VISAS)).max(THIRD_COUNTRY_VISAS.length).default([]),
    exemptResidence: z
      .array(z.enum(TRANSIT_RESIDENCE_CODES))
      .max(TRANSIT_RESIDENCE_CODES.length)
      .default([]),
    exemptionText: localizedOpt,
    etaName: optText(40),
    applyUrl: optUrl,
    validFrom: optDay,
    validUntil: optDay,
    sourceUrl: z
      .string()
      .trim()
      .max(500, 'tooLong')
      .default('')
      .refine((v) => v === '' || v.startsWith('https://'), 'sourceUrl'),
    adminNote: optText(TRANSIT_NOTE_MAX),
  })
  .superRefine((v, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (v.placeKind === 'area' && (!v.areaCode || v.countryCode || v.airportCode))
      issue('areaCode', 'place');
    if (v.placeKind === 'country' && (!v.countryCode || v.areaCode || v.airportCode))
      issue('countryCode', 'place');
    if (v.placeKind === 'airport' && (!v.airportCode || !v.countryCode || v.areaCode))
      issue('airportCode', 'place');
    if (v.type) {
      const airsideType = v.type === 'airside_ok' || v.type === 'airside_visa_required';
      if (airsideType && v.scenario !== 'airside') issue('type', 'scenarioMismatch');
      if (
        (v.type === 'landside_visa_required' || v.type === 'visa_free_transit_hours') &&
        v.scenario === 'airside'
      )
        issue('type', 'scenarioMismatch');
      if (v.type === 'visa_free_transit_hours' && v.maxHours === null)
        issue('maxHours', 'required');
    }
    if (v.validFrom && v.validUntil && v.validFrom > v.validUntil) issue('validUntil', 'dateOrder');
    if (v.sourceUrl && isWikipediaUrl(v.sourceUrl)) issue('sourceUrl', 'wikipedia');
  });
export type TransitRuleInput = z.output<typeof transitRuleInputSchema>;

export type TransitPublishProblem =
  | { code: 'missingType' }
  | { code: 'missingSource' }
  | { code: 'sourceRefused'; reason: string }
  | { code: 'applyUrlRefused' }
  | { code: 'missingLanguage'; field: 'conditionsText' | 'exemptionText'; locale: string }
  | { code: 'maxHoursRequired' };

/** Why a rule cannot be published yet (empty = it may be). */
export function canPublishTransitRule(
  r: Pick<
    TransitRuleRecord,
    'type' | 'sourceUrl' | 'conditionsText' | 'exemptionText' | 'applyUrl' | 'maxHours'
  >,
  hosts: readonly GuideSourceHostEntry[] = [],
): TransitPublishProblem[] {
  const out: TransitPublishProblem[] = [];
  if (!r.type) out.push({ code: 'missingType' });
  if (!r.sourceUrl) out.push({ code: 'missingSource' });
  else {
    const s = transitSourceCheck(r.sourceUrl, hosts);
    if (!s.ok) out.push({ code: 'sourceRefused', reason: s.reason });
  }
  if (r.applyUrl && !transitSourceCheck(r.applyUrl, hosts).ok)
    out.push({ code: 'applyUrlRefused' });
  if (r.type === 'visa_free_transit_hours' && r.maxHours === null)
    out.push({ code: 'maxHoursRequired' });
  for (const field of ['conditionsText', 'exemptionText'] as const) {
    const t = locText(r[field]);
    if (!t) continue;
    for (const l of CONTENT_LOCALES)
      if (!t[l]) out.push({ code: 'missingLanguage', field, locale: l });
  }
  return out;
}

/** Overlapping validity of two rules with the same key (null = open). */
export function transitValidityOverlaps(
  a: { validFrom: string | null; validUntil: string | null },
  b: { validFrom: string | null; validUntil: string | null },
): boolean {
  const aFrom = a.validFrom ?? '0000-01-01';
  const aTo = a.validUntil ?? '9999-12-31';
  const bFrom = b.validFrom ?? '0000-01-01';
  const bTo = b.validUntil ?? '9999-12-31';
  return aFrom <= bTo && bFrom <= aTo;
}

// ---------- Held visas (per trip, encrypted) ----------

export const heldVisasInputSchema = z.object({
  visas: z.array(z.enum(THIRD_COUNTRY_VISAS)).max(THIRD_COUNTRY_VISAS.length).default([]),
  residence: z
    .array(z.enum(TRANSIT_RESIDENCE_CODES))
    .max(TRANSIT_RESIDENCE_CODES.length)
    .default([]),
  none: z.boolean().default(false),
});

/** Validated held visas (unique, list order), or null when invalid. "none" clears the lists. */
export function parseHeldVisasInput(raw: unknown): HeldVisas | null {
  const r = heldVisasInputSchema.safeParse(raw);
  if (!r.success) return null;
  if (r.data.none) return { visas: [], residence: [], none: true };
  return {
    visas: THIRD_COUNTRY_VISAS.filter((v) => r.data.visas.includes(v)),
    residence: TRANSIT_RESIDENCE_CODES.filter((v) => r.data.residence.includes(v)),
    none: false,
  };
}

/** Stored JSON (before encryption): { v, r, none? }. */
export function serializeHeldVisas(h: HeldVisas): string {
  return JSON.stringify(h.none ? { v: [], r: [], none: true } : { v: h.visas, r: h.residence });
}

/** Reads the decrypted JSON; anything malformed is "not asked" (null). */
export function deserializeHeldVisas(json: string | null): HeldVisas | null {
  if (!json) return null;
  try {
    const o = JSON.parse(json) as { v?: unknown; r?: unknown; none?: unknown };
    return parseHeldVisasInput({ visas: o.v ?? [], residence: o.r ?? [], none: o.none === true });
  } catch {
    return null;
  }
}

export const isThirdCountryVisa = (v: string): v is ThirdCountryVisa =>
  (THIRD_COUNTRY_VISAS as readonly string[]).includes(v);
export const isResidenceCode = (v: string): v is TransitResidenceCode =>
  (TRANSIT_RESIDENCE_CODES as readonly string[]).includes(v);

/** Kill switch: on unless TRANSIT_CHECK_ENABLED=false (no badges, rows, reminders; checker 404). */
export function transitCheckEnabled(env: Record<string, string | undefined> = process.env) {
  return env.TRANSIT_CHECK_ENABLED !== 'false';
}
