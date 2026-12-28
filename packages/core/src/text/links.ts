import { TLDS } from './tlds.generated';

/**
 * Shared "no links in any form" detector for user text (discount codes, slot reports). It
 * normalises the text the way people hide links, then looks for schemes, `www`, `@`, any
 * `label.tld` from the IANA list, shorteners and messengers written without a dot, IP addresses
 * and pointer phrases ("link in bio", "QR kod", "ссылка").
 *
 * Company names pass ("Booking", "AZAL"); only domain-shaped text ("booking.com",
 * "booking nöqtə com") is refused. Dates and decimals with dots ("10.03.2027", "3.5 saat") pass.
 */

const TLD_SET = new Set(TLDS);

/** Zero-width, bidi and other invisible format characters. */
const INVISIBLE =
  /[\u00ad\u061c\u115f\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\uffa0]|\u034f|\u1160|\u17b4|\u17b5|\p{Variation_Selector}/gu;

/** Cyrillic and Greek letters that look like Latin ones. */
const LOOK_ALIKES: Record<string, string> = {
  а: 'a',
  е: 'e',
  ё: 'e',
  к: 'k',
  о: 'o',
  р: 'p',
  с: 'c',
  у: 'y',
  х: 'x',
  і: 'i',
  ї: 'i',
  ј: 'j',
  ѕ: 's',
  һ: 'h',
  ԁ: 'd',
  ԛ: 'q',
  ԝ: 'w',
  α: 'a',
  β: 'b',
  ε: 'e',
  ι: 'i',
  κ: 'k',
  ν: 'v',
  ο: 'o',
  ρ: 'p',
  τ: 't',
  υ: 'u',
  χ: 'x',
};
const LOOK_ALIKE_RE = new RegExp(`[${Object.keys(LOOK_ALIKES).join('')}]`, 'gu');

/** Dot look-alikes (ideographic, one-dot leader, middle dots, bullets). */
const DOTS =
  /[\u3002\uff0e\uff61\u2024\u00b7\u2022\u2027\u2219\u22c5\u30fb\u0701\u0702\ua78f\u2e31\u06d4\ufe52]/gu;

const DOT_WORDS = 'dot|nöqtə|noqte|nöqte|noqtə|точка|nokta|punkt';
const SPELLED_DOT = new RegExp(
  `(?<=[\\p{L}\\p{N}])\\s*(?:[([{]\\s*(?:${DOT_WORDS}|\\.)\\s*[)\\]}]|\\s(?:${DOT_WORDS})\\s)\\s*(?=[\\p{L}\\p{N}])`,
  'giu',
);
const SPELLED_SLASH =
  /(?<=[\p{L}\p{N}])\s*(?:[([{]\s*slash\s*[)\]}]|\sslash\s)\s*(?=[\p{L}\p{N}])/giu;

const SCHEME =
  /(?<![\p{L}\p{N}])(?:https?|ftp|hxxps?|h\*\*ps?|h\.\.ps?)(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])(?:javascript|data|mailto|tel|tg|whatsapp|viber|skype):/iu;
const WWW = /(?<![\p{L}\p{N}])www(?![\p{L}])|:\/\/|@/iu;
const SHORTENER =
  /(?<![\p{L}\p{N}])(?:bit[\s./]*ly|tiny[\s./]*url|goo[\s./]*gl|t[\s./]+me|wa[\s./]+me|cutt[\s./]*ly|rb[\s./]*gy|is[\s./]+gd|qr[\s./]*co)(?![\p{L}\p{N}])/iu;
const IP = /(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])/u;
/** Phrases that point somewhere else ("link in bio", "scan the QR", "DM me"). */
const POINTER =
  /(?<![\p{L}\p{N}])(?:link\p{L}{0,3}|keçid\p{L}{0,4}|ссылк\p{L}*|bağlantı\p{L}*|qr|qr\s*kod\p{L}*|скан\p{L}*|taramak|tarayın|bio|profilimd\p{L}*|dm|yaz\s+mənə)(?![\p{L}\p{N}])/iu;
/**
 * "Keçid" also means a crossing or passage ("sərhəd keçidi" = border crossing, "yeraltı keçid" =
 * underpass): those travel phrases are not pointers.
 */
const CROSSING =
  /(?:sərhəd|serhed|yeraltı|yeralti|yerüstü|piyada|dəmiryol\p{L}*|tranzit|gömrük)\s+keçid\p{L}*|keçid\p{L}*\s+(?:məntəqə\p{L}*|nöqtə\p{L}*|zonas\p{L}*)/giu;
/** Every dot followed by a label: "site.com.tr" yields "com" and "tr". */
const DOT_LABEL = /(?<=[\p{L}\p{N}])\.([\p{L}\p{N}-]+)(?![\p{L}\p{N}-])/gu;

function baseNormalize(text: string): string {
  return (
    text
      .normalize('NFKC')
      .toLowerCase()
      .replace(INVISIBLE, '')
      .replace(DOTS, '.')
      // "site,com" (a comma between letters) is a hidden dot.
      .replace(/(?<=\p{L}),(?=\p{L})/gu, '.')
      .replace(SPELLED_DOT, '.')
      .replace(SPELLED_SLASH, '/')
  );
}

/**
 * The copy that catches spaced-out links: runs of single characters are joined ("s i t e" →
 * "site", "w w w" → "www") and spaces before a dot are removed with those after it
 * ("site . com" → "site.com"). A plain sentence end ("Bakı. In app") keeps its space, so it is
 * not read as a domain.
 */
function collapseSpaces(text: string): string {
  return text
    .replace(/(?<![\p{L}\p{N}])[\p{L}\p{N}](?:\s[\p{L}\p{N}])+(?![\p{L}\p{N}])/gu, (m) =>
      m.replace(/\s/g, ''),
    )
    .replace(/\s+\.\s*/gu, '.');
}

const mapLookAlikes = (text: string) => text.replace(LOOK_ALIKE_RE, (c) => LOOK_ALIKES[c] ?? c);

function variants(text: string): string[] {
  const base = baseNormalize(text);
  const mapped = baseNormalize(mapLookAlikes(base));
  return [...new Set([base, collapseSpaces(base), mapped, collapseSpaces(mapped)])];
}

function findTld(text: string): string | null {
  for (const m of text.matchAll(DOT_LABEL)) {
    const label = m[1] ?? '';
    // "booking.com-da" (an Azerbaijani suffix after a hyphen) is still booking.com.
    if (!TLD_SET.has(label) && !TLD_SET.has(label.split('-')[0] ?? '')) continue;
    const before = text.slice(0, m.index);
    const start = before.search(/[\p{L}\p{N}-]+$/u);
    return text.slice(start < 0 ? m.index : start, m.index + m[0].length);
  }
  return null;
}

export interface LinkCheckOptions {
  /** Pointer phrases ("link", "QR", "DM"). Off for promo codes, where "DM" can be a real code part. */
  pointers?: boolean;
}

/** The part of the text that looks like a link (normalised, lower case), or null. */
export function findLink(text: string, opts: LinkCheckOptions = {}): string | null {
  const pointers = opts.pointers ?? true;
  for (const v of variants(text)) {
    for (const re of [SCHEME, WWW, SHORTENER, IP]) {
      const m = re.exec(v);
      if (m) return m[0].trim();
    }
    if (pointers) {
      const m = POINTER.exec(v.replace(CROSSING, ' '));
      if (m) return m[0].trim();
    }
    const tld = findTld(v);
    if (tld) return tld;
  }
  return null;
}

export function containsLink(text: string, opts?: LinkCheckOptions): boolean {
  return findLink(text, opts) !== null;
}

/** True when the last part of a code (after `-`, `_` or `.`) is a TLD, e.g. `BAKU-AZ`. */
export function endsWithTld(code: string): boolean {
  const m = /[-_.]([a-z0-9]+)$/i.exec(code.trim());
  return !!m?.[1] && TLD_SET.has(m[1].toLowerCase());
}
