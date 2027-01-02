import { AIRPORT_SEED } from './seed-data';
import { AIRPORT_SEARCH_RAW } from './search-data';

/**
 * Airport search by city, airport name, IATA code or country ("Bakı", "Casablanca",
 * "istanbul", "Стамбул", "Almaniya", "SAW"). Results are grouped by city so a city with several
 * airports (İstanbul: IST + SAW, Moskva: SVO + VKO + DME) lets the user pick one.
 *
 * Server-side only (the index is ~230 KB): the web API and the app call /api/v1/airports/search.
 */

export type SearchLocale = 'az' | 'en' | 'ru' | 'tr';
const LOCALES: readonly SearchLocale[] = ['az', 'en', 'ru', 'tr'];
const LOCALE_INDEX: Record<SearchLocale, number> = { az: 0, en: 1, ru: 2, tr: 3 };

export interface AirportHit {
  iata: string;
  /** Airport name in the UI language where we have one, else the English name. */
  name: string;
  city: string;
  country: string;
}

export interface AirportGroup {
  city: string;
  country: string;
  airports: AirportHit[];
}

/** Fold for matching: lower case, no accents, ə → e, ı → i (Bakı = Baki, İstanbul = istanbul). */
export function foldSearch(value: string): string {
  return value
    .toLocaleLowerCase('en')
    .replace(/ə/g, 'e')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[’'`.]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * City names in az / en / ru / tr for popular cities outside the airport guide seed, keyed by
 * the English city name as OurAirports writes it. The guide seed (136 airports) covers the rest.
 */
const EXTRA_CITY_NAMES: Record<string, readonly [string, string, string, string]> = {
  Casablanca: ['Kasablanka', 'Casablanca', 'Касабланка', 'Kazablanka'],
  Marrakech: ['Mərakeş', 'Marrakech', 'Марракеш', 'Marakeş'],
  Cairo: ['Qahirə', 'Cairo', 'Каир', 'Kahire'],
  Hurghada: ['Hurqada', 'Hurghada', 'Хургада', 'Hurgada'],
  'Sharm el-Sheikh': ['Şarm-əl-Şeyx', 'Sharm el-Sheikh', 'Шарм-эль-Шейх', 'Şarm El-Şeyh'],
  Doha: ['Doha', 'Doha', 'Доха', 'Doha'],
  Riyadh: ['Ər-Riyad', 'Riyadh', 'Эр-Рияд', 'Riyad'],
  Medina: ['Mədinə', 'Medina', 'Медина', 'Medine'],
  Amman: ['Əmman', 'Amman', 'Амман', 'Amman'],
  Beirut: ['Beyrut', 'Beirut', 'Бейрут', 'Beyrut'],
  Tehran: ['Tehran', 'Tehran', 'Тегеран', 'Tahran'],
  Tabriz: ['Təbriz', 'Tabriz', 'Тебриз', 'Tebriz'],
  Mashhad: ['Məşhəd', 'Mashhad', 'Мешхед', 'Meşhed'],
  Samarkand: ['Səmərqənd', 'Samarkand', 'Самарканд', 'Semerkant'],
  Bukhara: ['Buxara', 'Bukhara', 'Бухара', 'Buhara'],
  Dushanbe: ['Düşənbə', 'Dushanbe', 'Душанбе', 'Duşanbe'],
  Ashgabat: ['Aşqabad', 'Ashgabat', 'Ашхабад', 'Aşkabat'],
  Yerevan: ['İrəvan', 'Yerevan', 'Ереван', 'Erivan'],
  Aktau: ['Aktau', 'Aktau', 'Актау', 'Aktav'],
  Sochi: ['Soçi', 'Sochi', 'Сочи', 'Soçi'],
  Kazan: ['Kazan', 'Kazan', 'Казань', 'Kazan'],
  'Mineralnyye Vody': [
    'Mineralnıye Vodı',
    'Mineralnye Vody',
    'Минеральные Воды',
    'Mineralnıye Vodı',
  ],
  Bangkok: ['Banqkok', 'Bangkok', 'Бангкок', 'Bangkok'],
  Phuket: ['Puket', 'Phuket', 'Пхукет', 'Phuket'],
  'Kuala Lumpur': ['Kuala-Lumpur', 'Kuala Lumpur', 'Куала-Лумпур', 'Kuala Lumpur'],
  Denpasar: ['Bali (Denpasar)', 'Bali (Denpasar)', 'Бали (Денпасар)', 'Bali (Denpasar)'],
  Colombo: ['Kolombo', 'Colombo', 'Коломбо', 'Kolombo'],
  Malé: ['Male', 'Malé', 'Мале', 'Male'],
  Seoul: ['Seul', 'Seoul', 'Сеул', 'Seul'],
  Tokyo: ['Tokio', 'Tokyo', 'Токио', 'Tokyo'],
  Shanghai: ['Şanxay', 'Shanghai', 'Шанхай', 'Şanghay'],
  Mumbai: ['Mumbay', 'Mumbai', 'Мумбаи', 'Mumbai'],
  'New York': ['Nyu-York', 'New York', 'Нью-Йорк', 'New York'],
  Toronto: ['Toronto', 'Toronto', 'Торонто', 'Toronto'],
  Bodrum: ['Bodrum', 'Bodrum', 'Бодрум', 'Bodrum'],
  Dalaman: ['Dalaman', 'Dalaman', 'Даламан', 'Dalaman'],
  Trabzon: ['Trabzon', 'Trabzon', 'Трабзон', 'Trabzon'],
  Kayseri: ['Qeysəri', 'Kayseri', 'Кайсери', 'Kayseri'],
  Iğdır: ['İğdır', 'Iğdır', 'Игдыр', 'Iğdır'],
  Kars: ['Qars', 'Kars', 'Карс', 'Kars'],
  Erzurum: ['Ərzurum', 'Erzurum', 'Эрзурум', 'Erzurum'],
  Gaziantep: ['Qaziantep', 'Gaziantep', 'Газиантеп', 'Gaziantep'],
};

interface Entry {
  iata: string;
  size: number;
  country: string;
  /** Display city per locale. */
  city: readonly [string, string, string, string];
  /** Display airport name per locale. */
  name: readonly [string, string, string, string];
  /** Folded city names (all languages and comma parts). */
  cityKeys: string[];
  nameKeys: string[];
  aliasKeys: string[];
}

const SIZE_RANK: Record<string, number> = { L: 3, M: 2, S: 1 };
let cache: Entry[] | null = null;

/** Main city of an OurAirports municipality: "Pendik, Istanbul" → Istanbul, "Dubai(Jebel Ali)" → Dubai. */
function cityParts(municipality: string): { main: string; parts: string[] } {
  const noParen = municipality.replace(/\(([^)]*)\)/g, ', $1');
  const parts = noParen
    .split(/[,/]/)
    .map((p) => p.trim())
    .filter(Boolean);
  const main = municipality.includes(',')
    ? (parts[parts.length - 1] ?? municipality)
    : (parts[0] ?? municipality);
  return { main, parts };
}

function load(): Entry[] {
  if (cache) return cache;
  const seedByCode = new Map(AIRPORT_SEED.map((s) => [s.code, s]));
  // Localized city names by (folded English city, country), from the guide seed.
  const cityNames = new Map<string, readonly [string, string, string, string]>();
  for (const s of AIRPORT_SEED)
    cityNames.set(`${foldSearch(s.city.en)}|${s.countryCode}`, [
      s.city.az,
      s.city.en,
      s.city.ru,
      s.city.tr,
    ]);
  for (const [en, l4] of Object.entries(EXTRA_CITY_NAMES)) cityNames.set(`${foldSearch(en)}|*`, l4);

  cache = AIRPORT_SEARCH_RAW.split('\n').map((row) => {
    const [iata = '', size = 'S', country = '', municipality = '', name = '', aliases = ''] =
      row.split('|');
    const seed = seedByCode.get(iata);
    const { main, parts } = cityParts(municipality || name);
    const l4City: readonly [string, string, string, string] = seed
      ? [seed.city.az, seed.city.en, seed.city.ru, seed.city.tr]
      : (cityNames.get(`${foldSearch(main)}|${country}`) ??
        cityNames.get(`${foldSearch(main)}|*`) ?? [main, main, main, main]);
    const l4Name: readonly [string, string, string, string] = seed
      ? [seed.name.az, name || seed.name.en, seed.name.ru, seed.name.tr]
      : [name, name, name, name];
    const aliasList = aliases ? aliases.split(';') : [];
    return {
      iata,
      size: SIZE_RANK[size] ?? 1,
      country,
      city: l4City,
      name: l4Name,
      cityKeys: [...new Set([...l4City, ...parts].map(foldSearch).filter(Boolean))],
      nameKeys: [...new Set([...l4Name].map(foldSearch).filter(Boolean))],
      aliasKeys: aliasList.map(foldSearch).filter(Boolean),
    };
  });
  return cache;
}

const wordPrefix = (key: string, q: string) => key.startsWith(q) || key.includes(` ${q}`);

function score(e: Entry, q: string, qIata: string | null, countryHit: boolean): number {
  let s = 0;
  if (qIata && e.iata === qIata) s = 100;
  else if (e.cityKeys.includes(q)) s = 90;
  else if (e.cityKeys.some((k) => k.startsWith(q))) s = 70;
  else if (e.cityKeys.some((k) => wordPrefix(k, q))) s = 60;
  else if (e.aliasKeys.some((k) => wordPrefix(k, q))) s = 50;
  else if (q.length >= 3 && e.nameKeys.some((k) => wordPrefix(k, q))) s = 45;
  else if (countryHit) s = 30;
  return s ? s + e.size : 0;
}

export interface AirportSearchOptions {
  locale: SearchLocale;
  /** Country names in every UI language for a code (from @travelapp/i18n), for "Gürcüstan". */
  countryNames?: (countryCode: string) => readonly string[];
  /** Most city groups to return (default 8). */
  limit?: number;
}

export function searchAirports(query: string, opts: AirportSearchOptions): AirportGroup[] {
  const q = foldSearch(query).slice(0, 60);
  if (q.length < 2) return [];
  const qIata = /^[a-z]{3}$/.test(q) ? q.toUpperCase() : null;
  const li = LOCALE_INDEX[opts.locale] ?? 0;
  const entries = load();

  // Countries whose name starts with the query (3+ letters), in any UI language.
  const countryHits = new Set<string>();
  if (opts.countryNames && q.length >= 3) {
    for (const cc of new Set(entries.map((e) => e.country)))
      if (opts.countryNames(cc).some((n) => wordPrefix(foldSearch(n), q))) countryHits.add(cc);
  }

  const scored = entries
    .map((e) => ({ e, s: score(e, q, qIata, countryHits.has(e.country)) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || b.e.size - a.e.size || a.e.iata.localeCompare(b.e.iata));

  // Group by city: the best airport of a group places the group.
  const groups = new Map<string, { best: number; group: AirportGroup }>();
  for (const { e, s } of scored) {
    const city = e.city[li] ?? e.city[1];
    const key = `${foldSearch(e.city[1])}|${e.country}`;
    let g = groups.get(key);
    if (!g) {
      // A country match lists its big airports only.
      if (s < 40 && e.size < 2) continue;
      g = { best: s, group: { city, country: e.country, airports: [] } };
      groups.set(key, g);
    }
    if (g.group.airports.length < 6)
      g.group.airports.push({
        iata: e.iata,
        name: e.name[li] ?? e.name[1],
        city,
        country: e.country,
      });
  }

  // Other airports of a matched city (Pendik, Istanbul → SAW next to IST) even when only one
  // matched the query, so the user always sees the choice.
  const out = [...groups.values()]
    .sort((a, b) => b.best - a.best)
    .slice(0, opts.limit ?? 8)
    .map((g) => g.group);
  const byCode = new Map(entries.map((e) => [e.iata, e]));
  const sizeOf = (code: string) => byCode.get(code)?.size ?? 0;
  for (const g of out) {
    const first = byCode.get(g.airports[0]?.iata ?? '');
    const key = first ? foldSearch(first.city[1]) : '';
    for (const e of entries) {
      if (!key || g.airports.length >= 6) break;
      if (e.country !== g.country || g.airports.some((a) => a.iata === e.iata)) continue;
      if (e.size < 2 || foldSearch(e.city[1]) !== key) continue;
      g.airports.push({
        iata: e.iata,
        name: e.name[li] ?? e.name[1],
        city: g.city,
        country: e.country,
      });
    }
    g.airports.sort((a, b) => {
      if (qIata && (a.iata === qIata) !== (b.iata === qIata)) return a.iata === qIata ? -1 : 1;
      return sizeOf(b.iata) - sizeOf(a.iata) || a.iata.localeCompare(b.iata);
    });
  }
  return out;
}

/** One airport by code, with display names (for showing "Bakı (GYD)" in a field). */
export function airportLabel(iata: string, locale: SearchLocale): AirportHit | null {
  const e = load().find((x) => x.iata === iata.trim().toUpperCase());
  if (!e) return null;
  const li = LOCALE_INDEX[locale] ?? 0;
  return {
    iata: e.iata,
    name: e.name[li] ?? e.name[1],
    city: e.city[li] ?? e.city[1],
    country: e.country,
  };
}

export { LOCALES as AIRPORT_SEARCH_LOCALES };
