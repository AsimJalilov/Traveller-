import { z } from 'zod';
import { isValidSourceUrl } from '../visa/source';

export const CONTENT_LOCALES = ['az', 'en', 'ru', 'tr'] as const;
export type ContentLocale = (typeof CONTENT_LOCALES)[number];
export type LocalizedText = Partial<Record<ContentLocale, string>>;

export const MAX_CHECKLIST_ITEMS = 40;

/**
 * Text in the reader's language; falls back to English, then Azerbaijani (always filled by admins).
 * Accepts unknown JSON from the DB and ignores anything that isn't a non-empty string.
 */
export function pickLocalized(raw: unknown, locale: string): string | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  for (const l of [locale, 'en', 'az']) {
    const v = obj[l];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return null;
}

const text = (max: number) => z.string().trim().max(max, 'tooLong');

const localized = (max: number) =>
  z
    .preprocess(
      (v) => (v == null ? {} : v),
      z.object({ az: text(max), en: text(max), ru: text(max), tr: text(max) }).partial(),
    )
    .transform((v) => {
      const out: LocalizedText = {};
      for (const l of CONTENT_LOCALES) if (v[l]) out[l] = v[l];
      return out;
    });

/** Azerbaijani text is the required base language; others are optional and fall back. */
const localizedRequired = (max: number) => localized(max).refine((v) => !!v.az, 'azRequired');

const localizedOptional = (max: number) =>
  localized(max).transform((v) => (Object.keys(v).length ? v : null));

export const checklistItemSchema = z.object({
  /** Existing item id: kept on edit so users' ticks survive reordering and rewording. */
  id: z.string().max(40).optional(),
  label: localizedRequired(200),
  description: localizedOptional(600),
  required: z.boolean(),
});

const countryCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, 'country');

const officialUrl = z.string().trim().refine(isValidSourceUrl, 'sourceUrl');

/** Shared lists belong to a group instead of one country (e.g. Schengen documents). */
export const CHECKLIST_GROUPS = ['SCHENGEN'] as const;

/** A destination country code, or a group code (the admin form offers both in one select). */
const destinationOrGroup = z
  .string()
  .trim()
  .toUpperCase()
  .refine(
    (v) => /^[A-Z]{2}$/.test(v) || (CHECKLIST_GROUPS as readonly string[]).includes(v),
    'country',
  );

export const checklistInputSchema = z
  .object({
    passportCountryCode: countryCode,
    destinationCode: destinationOrGroup,
    visaKind: z.enum(['tourist']).default('tourist'),
    intro: localizedOptional(600),
    sourceUrl: officialUrl,
    appointmentUrl: z
      .string()
      .trim()
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .refine((v) => v === null || isValidSourceUrl(v), 'url'),
    appointmentProvider: z
      .string()
      .trim()
      .max(80, 'tooLong')
      .transform((v) => (v === '' ? null : v))
      .nullable(),
    waitlistInfo: localizedOptional(1500),
    lastVerifiedAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'date')
      .transform((v) => new Date(`${v}T00:00:00Z`))
      .refine((d) => !Number.isNaN(d.getTime()), 'date')
      .refine((d) => d.getTime() <= Date.now() + 86_400_000, 'futureDate'),
    verifiedBy: z.string().trim().min(2, 'verifiedBy').max(120),
    items: z
      .array(checklistItemSchema)
      .min(1, 'itemsRequired')
      .max(MAX_CHECKLIST_ITEMS, 'tooManyItems'),
  })
  .refine((v) => v.passportCountryCode !== v.destinationCode, {
    message: 'sameCountry',
    path: ['destinationCode'],
  })
  .transform(({ destinationCode, ...v }) => {
    const group = (CHECKLIST_GROUPS as readonly string[]).includes(destinationCode);
    return {
      ...v,
      destinationCode: group ? null : destinationCode,
      groupCode: group ? destinationCode : null,
    };
  });

export type ChecklistInput = z.output<typeof checklistInputSchema>;
export type ChecklistItemInput = z.output<typeof checklistItemSchema>;

/** Items arrive from the admin form as a JSON string in one hidden field. */
export function parseItemsJson(raw: unknown): unknown {
  if (typeof raw !== 'string') return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export interface ChecklistProgressSummary {
  done: number;
  total: number;
  requiredDone: number;
  requiredTotal: number;
  /** 0–100, rounded down so 100 means truly everything ticked. */
  percent: number;
  /** All required items ticked. */
  ready: boolean;
}

export function summarizeProgress(
  items: { id: string; required: boolean }[],
  checked: Iterable<string>,
): ChecklistProgressSummary {
  const set = new Set(checked);
  let done = 0;
  let requiredDone = 0;
  let requiredTotal = 0;
  for (const it of items) {
    const ok = set.has(it.id);
    if (ok) done++;
    if (it.required) {
      requiredTotal++;
      if (ok) requiredDone++;
    }
  }
  const total = items.length;
  return {
    done,
    total,
    requiredDone,
    requiredTotal,
    percent: total ? Math.floor((done / total) * 100) : 0,
    ready: requiredTotal > 0 && requiredDone === requiredTotal,
  };
}
