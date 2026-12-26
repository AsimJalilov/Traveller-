import { z } from 'zod';
import { DEFAULT_DISPLAY_CURRENCY, DISPLAY_CURRENCIES } from '../travel/currency';

/** Passports we plan to support. Visa data currently exists for AZ only. */
export const SUPPORTED_PASSPORTS = ['AZ', 'UZ', 'KZ', 'KG', 'GE', 'TR'] as const;
export type SupportedPassport = (typeof SUPPORTED_PASSPORTS)[number];

export const PROFILE_LOCALES = ['az', 'en', 'ru', 'tr'] as const;

export const iataSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, 'iata');

export const profileInputSchema = z.object({
  passportCountryCode: z.enum(SUPPORTED_PASSPORTS),
  homeAirport: z.union([iataSchema, z.literal('').transform(() => null)]).nullable(),
  locale: z.enum(PROFILE_LOCALES),
  currency: z.enum(DISPLAY_CURRENCIES),
  displayName: z
    .string()
    .trim()
    .max(60)
    .transform((v) => (v === '' ? null : v))
    .nullable(),
});

export type ProfileInput = z.output<typeof profileInputSchema>;

export type ProfileFieldError =
  | 'passportCountryCode'
  | 'homeAirport'
  | 'locale'
  | 'currency'
  | 'displayName'
  | 'passportExpiresOn';

export function parseProfileInput(
  raw: Record<string, unknown>,
): { ok: true; data: ProfileInput } | { ok: false; fields: ProfileFieldError[] } {
  const result = profileInputSchema.safeParse({
    passportCountryCode: raw.passportCountryCode,
    homeAirport: raw.homeAirport ?? '',
    locale: raw.locale,
    currency: raw.currency ?? DEFAULT_DISPLAY_CURRENCY,
    displayName: raw.displayName ?? '',
  });
  if (result.success) return { ok: true, data: result.data };
  const fields = [
    ...new Set(result.error.issues.map((i) => String(i.path[0]) as ProfileFieldError)),
  ];
  return { ok: false, fields };
}

/** The only text a user must type to confirm account deletion. Locale-independent on purpose. */
export const DELETE_CONFIRMATION_WORD = 'DELETE';

export function isDeleteConfirmed(value: unknown): boolean {
  return typeof value === 'string' && value.trim().toUpperCase() === DELETE_CONFIRMATION_WORD;
}

/** Only allow relative, same-site redirect targets after sign-in (prevents open redirects). */
export function safeNextPath(next: string | null | undefined, fallback = '/'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\'))
    return fallback;
  return next;
}
