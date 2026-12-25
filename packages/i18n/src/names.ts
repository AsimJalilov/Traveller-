import { LANGUAGE_BY_ENGLISH_NAME, NAMES } from './names.generated';

type Locale = keyof typeof NAMES;

/** Country name from the built-in table (works where Intl.DisplayNames is missing, e.g. Hermes). */
export function regionName(locale: Locale, countryCode: string): string {
  const code = countryCode.toUpperCase();
  const known = (NAMES[locale].regions as Record<string, string>)[code];
  if (known) return known;
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? countryCode;
  } catch {
    return countryCode;
  }
}

/**
 * Language name in the UI language. Accepts a code ("ka") or an English name ("Georgian"),
 * as admins type it; anything else is shown as written.
 */
export function languageName(locale: Locale, value: string): string {
  const parts = value.split(/\s*[,/]\s*/).filter(Boolean);
  const names = NAMES[locale].languages as Record<string, string>;
  const out = parts.map((part) => {
    const code = names[part.toLowerCase()]
      ? part.toLowerCase()
      : LANGUAGE_BY_ENGLISH_NAME[part.toLowerCase()];
    const name = code ? names[code] : undefined;
    return name ? name.charAt(0).toLocaleUpperCase(locale) + name.slice(1) : part;
  });
  return out.join(', ');
}
