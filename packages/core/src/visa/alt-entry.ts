import { z } from 'zod';

/**
 * Visas or residence permits of other countries that let a traveller enter a destination
 * that otherwise requires a visa (e.g. Mexico accepts a valid US or Schengen visa).
 */
export const THIRD_COUNTRY_VISAS = [
  'SCHENGEN',
  'US',
  'GB',
  'CA',
  'IE',
  'AU',
  'JP',
  'NZ',
  'KR',
  'SG',
] as const;

export type ThirdCountryVisa = (typeof THIRD_COUNTRY_VISAS)[number];

const conditionsText = z.string().trim().max(1000);

export const altEntrySchema = z.object({
  visas: z.array(z.enum(THIRD_COUNTRY_VISAS)).min(1).max(THIRD_COUNTRY_VISAS.length),
  maxStayDays: z.number().int().positive().max(3650).nullable(),
  /** Conditions per UI language (az, en, ru, tr). Missing languages fall back to en, then az. */
  conditions: z.object({
    az: conditionsText.optional(),
    en: conditionsText.optional(),
    ru: conditionsText.optional(),
    tr: conditionsText.optional(),
  }),
});

export type AltEntry = z.infer<typeof altEntrySchema>;

/** Reads a stored JSON value; anything malformed is treated as "no third-country entry". */
export function parseAltEntry(value: unknown): AltEntry | null {
  if (value === null || value === undefined) return null;
  const parsed = altEntrySchema.safeParse(value);
  if (!parsed.success) return null;
  return { ...parsed.data, visas: sortVisas(parsed.data.visas) };
}

export function sortVisas(visas: readonly ThirdCountryVisa[]): ThirdCountryVisa[] {
  return THIRD_COUNTRY_VISAS.filter((v) => visas.includes(v));
}

/** Conditions in the reader's language, falling back to English, then Azerbaijani. */
export function altConditions(entry: AltEntry, locale: string): string | null {
  const c = entry.conditions as Record<string, string | undefined>;
  return c[locale] || c.en || c.az || null;
}
