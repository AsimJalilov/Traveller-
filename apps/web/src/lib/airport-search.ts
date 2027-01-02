import 'server-only';
import { airportLabel, searchAirports, type AirportGroup } from '@travelapp/core/airport-search';
import { LOCALES, regionName, type Locale } from '@travelapp/i18n';

/** Country names in every UI language, so "Gürcüstan" / "Грузия" find Georgia's airports. */
const countryNames = (cc: string) => LOCALES.map((l) => regionName(l, cc));

export function findAirports(query: string, locale: Locale, limit = 8): AirportGroup[] {
  return searchAirports(query, { locale, countryNames, limit }).map((g) => ({
    ...g,
    countryName: regionName(locale, g.country),
  }));
}

/** "Bakı · GYD" style label for a stored code; the code itself when unknown. */
export function airportFieldLabel(code: string, locale: Locale): string {
  const a = code ? airportLabel(code, locale) : null;
  return a ? `${a.city} (${a.iata})` : code;
}

/**
 * A typed origin: an IATA code stays as it is; a city or airport name ("Bakı", "Istanbul")
 * becomes the best matching airport code, so the form still works without the picker.
 */
export function resolveAirportInput(value: string, locale: Locale): string {
  const v = value.trim();
  if (/^[A-Za-z]{3}$/.test(v)) return v.toUpperCase();
  return (
    searchAirports(v, { locale, countryNames, limit: 1 })[0]?.airports[0]?.iata ?? v.toUpperCase()
  );
}
