import 'server-only';
import { flagEmoji } from '@travelapp/core';
import { adminRepo, getPrisma } from '@travelapp/db';
import { regionName, type Locale } from '@travelapp/i18n';

export async function countryOptions(locale: Locale) {
  const countries = await adminRepo.listCountries(getPrisma());
  return countries
    .map((c) => ({ code: c.code, name: regionName(locale, c.code), flag: flagEmoji(c.code) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
}

export const todayIso = () => new Date().toISOString().slice(0, 10);
export const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/** DB localized JSON → a full { az, en, ru, tr } record of strings for form inputs. */
export function toL10n(raw: unknown): Record<Locale, string> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const s = (k: string) => (typeof o[k] === 'string' ? (o[k] as string) : '');
  return { az: s('az'), en: s('en'), ru: s('ru'), tr: s('tr') };
}
