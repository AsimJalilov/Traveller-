import {
  THIRD_COUNTRY_VISAS,
  sortVisas,
  type AltEntry,
  type ThirdCountryVisa,
} from '../visa/alt-entry';
import { z } from 'zod';
import { VISA_TYPES } from '../visa/types';
import { isValidSourceUrl } from '../visa/source';

/** Comma/space separated list from env → normalized set of emails. */
export function parseAdminEmails(value: string | undefined): Set<string> {
  return new Set(
    (value ?? '')
      .split(/[\s,;]+/)
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.includes('@')),
  );
}

export function isAdminEmail(
  email: string | null | undefined,
  env = process.env.ADMIN_EMAILS,
): boolean {
  return !!email && parseAdminEmails(env).has(email.toLowerCase());
}

const countryCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, 'country');

const sourceUrl = z.string().trim().refine(isValidSourceUrl, 'sourceUrl');

const optionalUrl = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .refine((v) => v === null || isValidSourceUrl(v), 'url');

/** HTML date input (YYYY-MM-DD) → Date at UTC midnight. Not in the future (1 day tolerance for timezones). */
const verifiedDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'date')
  .transform((v) => new Date(`${v}T00:00:00Z`))
  .refine((d) => !Number.isNaN(d.getTime()), 'date')
  .refine((d) => d.getTime() <= Date.now() + 86_400_000, 'futureDate');

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable();

const altVisasText = z
  .string()
  .default('')
  .transform((v) =>
    v
      .split(',')
      .map((x) => x.trim().toUpperCase())
      .filter(Boolean),
  )
  .refine(
    (list) => list.every((x) => (THIRD_COUNTRY_VISAS as readonly string[]).includes(x)),
    'altVisas',
  )
  .transform((list) => sortVisas(list as ThirdCountryVisa[]));

const altText = z.string().trim().max(1000).default('');

export const visaRuleInputSchema = z
  .object({
    passportCountryCode: countryCode,
    destinationCode: countryCode,
    type: z.enum(VISA_TYPES),
    maxStayDays: z
      .string()
      .trim()
      .transform((v) => (v === '' ? null : Number(v)))
      .refine((v) => v === null || (Number.isInteger(v) && v > 0 && v <= 3650), 'maxStayDays'),
    /** Typical processing days from the official page (visa-required lead time); empty = none. */
    typicalProcessingDays: z
      .string()
      .trim()
      .default('')
      .transform((v) => (v === '' ? null : Number(v)))
      .refine(
        (v) => v === null || (Number.isInteger(v) && v >= 1 && v <= 180),
        'typicalProcessingDays',
      ),
    notes: optionalText(2000),
    evisaUrl: optionalUrl,
    sourceUrl,
    lastVerifiedAt: verifiedDate,
    verifiedBy: z.string().trim().min(2, 'verifiedBy').max(120),
    /** Comma-separated THIRD_COUNTRY_VISAS (the form sends one value per ticked box, joined). */
    altVisas: altVisasText,
    altMaxStayDays: z
      .string()
      .trim()
      .default('')
      .transform((v) => (v === '' ? null : Number(v)))
      .refine((v) => v === null || (Number.isInteger(v) && v > 0 && v <= 3650), 'altMaxStayDays'),
    altConditionsAz: altText,
    altConditionsEn: altText,
    altConditionsRu: altText,
    altConditionsTr: altText,
  })
  .refine((v) => v.passportCountryCode !== v.destinationCode, {
    message: 'sameCountry',
    path: ['destinationCode'],
  })
  .refine((v) => v.altVisas.length > 0 || v.altMaxStayDays === null, {
    message: 'altVisas',
    path: ['altVisas'],
  })
  .transform(
    ({
      altVisas,
      altMaxStayDays,
      altConditionsAz,
      altConditionsEn,
      altConditionsRu,
      altConditionsTr,
      ...rule
    }) => {
      const conditions: AltEntry['conditions'] = {};
      if (altConditionsAz) conditions.az = altConditionsAz;
      if (altConditionsEn) conditions.en = altConditionsEn;
      if (altConditionsRu) conditions.ru = altConditionsRu;
      if (altConditionsTr) conditions.tr = altConditionsTr;
      const altEntry: AltEntry | null =
        altVisas.length > 0 ? { visas: altVisas, maxStayDays: altMaxStayDays, conditions } : null;
      return { ...rule, altEntry };
    },
  );

export type VisaRuleInput = z.output<typeof visaRuleInputSchema>;

const tipsText = z
  .string()
  .max(4000)
  .transform((v) =>
    v
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean),
  );

export const countryGuideInputSchema = z.object({
  countryCode,
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, 'currency'),
  avgDailyBudget: z.coerce
    .number()
    .int('avgDailyBudget')
    .min(1, 'avgDailyBudget')
    .max(10_000, 'avgDailyBudget'),
  safety: z.coerce.number().int().min(1, 'safety').max(5, 'safety'),
  language: z.string().trim().min(2, 'language').max(80),
  plugType: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-O](\s*,\s*[A-O])*$/, 'plugType'),
  tipsAz: tipsText,
  tipsEn: tipsText,
  tipsRu: tipsText,
  tipsTr: tipsText,
  sourceUrl,
  lastVerifiedAt: verifiedDate,
  verifiedBy: z.string().trim().min(2, 'verifiedBy').max(120),
});

export type CountryGuideInput = z.output<typeof countryGuideInputSchema>;

export type FieldErrors = Record<string, string>;

/** Parse FormData-like input; on failure return { field: errorCode } for the form to translate. */
export function parseForm<S extends z.ZodType>(
  schema: S,
  raw: Record<string, unknown>,
): { ok: true; data: z.output<S> } | { ok: false; errors: FieldErrors } {
  const result = schema.safeParse(raw);
  if (result.success) return { ok: true, data: result.data };
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const field = String(issue.path[0] ?? '_form');
    errors[field] ??= issue.message && !issue.message.includes(' ') ? issue.message : 'invalid';
  }
  return { ok: false, errors };
}

// ---------- Compensation: airline contacts and claim status ----------

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .refine((v) => v === null || z.email().safeParse(v).success, 'email');

export const airlineContactInputSchema = z
  .object({
    carrier: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{2}$/, 'carrier'),
    name: z.string().trim().min(2, 'name').max(80),
    claimsEmail: optionalEmail,
    claimsUrl: optionalUrl,
    sourceUrl,
    lastVerifiedAt: verifiedDate,
    verifiedBy: z.string().trim().min(2, 'verifiedBy').max(120),
  })
  .refine((v) => v.claimsEmail !== null || v.claimsUrl !== null, {
    message: 'contactRequired',
    path: ['claimsEmail'],
  });

export type AirlineContactInput = z.output<typeof airlineContactInputSchema>;

/** Amount typed by an admin in major units ("400" or "400.50") → minor units. */
const majorAmount = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v.replace(',', '.')))
  .nullable()
  .refine((v) => v === null || /^\d{1,6}(\.\d{1,2})?$/.test(v), 'amount')
  .transform((v) => (v === null ? null : Math.round(Number(v) * 100)))
  .refine((v) => v === null || v > 0, 'amount');

export const claimStatusInputSchema = z
  .object({
    status: z.enum(['airline_replied', 'paid', 'payout_sent', 'rejected', 'escalated']),
    note: optionalText(500),
    airlineRef: optionalText(60),
    received: majorAmount,
  })
  .refine((v) => v.status !== 'paid' || v.received !== null, {
    message: 'amount',
    path: ['received'],
  });

export type ClaimStatusInput = z.output<typeof claimStatusInputSchema>;

// ---------- Visa insurance requirement ----------

const requirementText = z.string().trim().max(400).default('');

/** Admin form for InsuranceRequirement (one per destination). Texts may use `{amount}`. */
export const insuranceRequirementInputSchema = z
  .object({
    destinationCode: countryCode,
    required: z
      .string()
      .optional()
      .transform((v) => v === 'on' || v === 'true' || v === '1'),
    minMedicalCover: z
      .string()
      .trim()
      .regex(/^\d{1,9}$/, 'minMedicalCover')
      .transform(Number)
      .refine((n) => n > 0, 'minMedicalCover'),
    coverCurrency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'currency'),
    /** Comma-separated visa types (the form sends one value per ticked box, joined). */
    appliesTo: z
      .string()
      .default('')
      .transform((v) =>
        v
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
      )
      .refine(
        (list) =>
          list.length > 0 && list.every((x) => (VISA_TYPES as readonly string[]).includes(x)),
        'appliesTo',
      )
      .transform((list) => VISA_TYPES.filter((t) => list.includes(t))),
    textAz: requirementText,
    textEn: requirementText,
    textRu: requirementText,
    textTr: requirementText,
    sourceUrl,
    lastVerifiedAt: verifiedDate,
    verifiedBy: z.string().trim().min(2, 'verifiedBy').max(120),
  })
  .transform(({ textAz, textEn, textRu, textTr, ...rest }) => {
    const text: Partial<Record<'az' | 'en' | 'ru' | 'tr', string>> = {};
    if (textAz) text.az = textAz;
    if (textEn) text.en = textEn;
    if (textRu) text.ru = textRu;
    if (textTr) text.tr = textTr;
    return { ...rest, text };
  });

export type InsuranceRequirementInput = z.output<typeof insuranceRequirementInputSchema>;

// ---------- Passport validity rule ----------

/** Admin form for PassportValidityRule (one per passport country + destination). */
export const passportRuleInputSchema = z.object({
  passportCountryCode: countryCode,
  destinationCode: countryCode,
  basis: z.enum(['arrival', 'departure'], 'basis'),
  extraMonths: z
    .string()
    .trim()
    .regex(/^\d{1,2}$/, 'extraMonths')
    .transform(Number)
    .refine((n) => n >= 0 && n <= 12, 'extraMonths'),
  blankPages: z
    .string()
    .trim()
    .default('')
    .refine((v) => v === '' || /^[0-4]$/.test(v), 'blankPages')
    .transform((v) => (v === '' ? null : Number(v))),
  idCardAccepted: z
    .string()
    .optional()
    .transform((v) => v === 'on' || v === 'true' || v === '1'),
  reviewNote: z
    .string()
    .trim()
    .max(500)
    .default('')
    .transform((v) => (v === '' ? null : v)),
  sourceUrl,
  lastVerifiedAt: verifiedDate,
  verifiedBy: z.string().trim().min(2, 'verifiedBy').max(120),
});

export type PassportRuleInput = z.output<typeof passportRuleInputSchema>;
