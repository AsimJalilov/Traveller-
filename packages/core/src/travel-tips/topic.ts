import {
  validateTravelTipInput,
  tipTokens,
  foldToken,
  type TipFieldError,
  type TopicReason,
  type TravelTipCategory,
  type TravelTipInput,
  type TravelTipLanguage,
} from './tips';

/**
 * Topic check: is a tip about travel? `TopicModerationProvider` is the adapter; Claude decides
 * when a key is set (see `./claude.ts`), the keyword classifier below is the mock and the
 * fallback. Only the tip text, city, country name, category and language are passed in.
 */

export interface TopicCheckInput {
  title: string;
  body: string;
  city: string | null;
  countryName: string;
  category: TravelTipCategory;
  language: TravelTipLanguage;
  /**
   * Country names in 4 languages, airport cities, the typed city: a travel signal for the
   * keyword classifier only (never sent to a model).
   */
  placeNames?: readonly string[];
}

export interface TopicVerdict {
  travelRelated: boolean;
  reason: TopicReason;
  source: 'claude' | 'keywords';
}

export interface TopicModerationProvider {
  readonly name: 'claude' | 'keywords';
  check(input: TopicCheckInput): Promise<TopicVerdict>;
}

export const TOPIC_REASONS = [
  'travel',
  'not_travel',
  'advertising',
  'politics',
  'spam',
  'gibberish',
] as const;

/** Distinct travel terms needed without a place mention. */
export const TOPIC_MIN_TERMS = 4;
/** Distinct travel terms needed with a mention of the chosen country or city. */
export const TOPIC_MIN_TERMS_WITH_PLACE = 2;
/** One word over this share of all words → spam. */
export const SPAM_WORD_SHARE = 0.3;
/** The same sentence this many times → spam. */
export const SPAM_SENTENCE_REPEATS = 3;
/** Capital letters over this share of all letters → spam. */
export const SPAM_CAPS_SHARE = 0.4;
/** Fewer words made of letters than this share → gibberish. */
export const GIBBERISH_LETTER_WORDS = 0.5;
/** Strong advertising phrases needed (weak ones count half). */
export const AD_MIN_SCORE = 1;
/** Political words needed (one word alone is not a campaign). */
export const POLITICS_MIN_HITS = 2;

// Vocabulary, folded at load time. "word*" matches as a prefix (inflections: metroda, метро),
// a plain word must match a token exactly. Multi-word entries match consecutive tokens.
const TRAVEL_RAW: Record<TravelTipLanguage, string> = {
  az: `hava limanı*, aeroport*, metro*, avtobus*, qatar*, taksi*, bilet*, otel*, mehmanxana*, hostel*, muzey*, restoran*, kafe*, qiymət*, pul, pulu, pula, pulsuz, nağd*, kart*, valyuta*, mübadilə*, sərhəd*, viza*, pasport*, sim, internet*, küçə*, şəhər*, səfər*, turist*, gəzmək, gəzin*, gəzdik*, gəzinti*, stansiya*, dayanacaq*, xəritə*, bazar*, menyu*, bron*, otaq*, manat*, dollar*, avro*, lari*, lirə*, ekskursiya*, baqaj*, çamadan*, uçuş*, təyyarə*, reys*, terminal*, meydan*, sahil*, çimərlik*, tramvay*, bərə*, qatarla, sərnişin*, yerli*, bələdçi*, giriş*, bahşiş*, apartament*, kirayə*, piyada*, mənzərə*`,
  en: `airport*, metro*, subway*, underground, bus, buses, train*, taxi*, uber, ticket*, hotel*, hostel*, museum*, restaurant*, cafe*, café*, price*, cash, card*, currency, exchange*, border*, visa*, passport*, sim, esim, wifi, street*, city, trip*, tourist*, tour, tours, station*, map, maps, market*, booking*, room*, luggage, baggage, flight*, terminal*, beach*, tram*, ferry, ferries, walk*, neighbourhood*, neighborhood*, sightseeing, local*, guide*, entry, tipping, queue*, fare*, apartment*, rent*, downtown, old town`,
  ru: `аэропорт*, метро, автобус*, поезд*, электрич*, такси, билет*, отел*, гостиниц*, хостел*, музе*, ресторан*, кафе, цен*, деньг*, налич*, карт*, валют*, обмен*, границ*, виз*, паспорт*, сим, интернет*, улиц*, город*, поездк*, путешеств*, турист*, экскурси*, станци*, рынок, рынк*, бронир*, номер*, багаж*, рейс*, вокзал*, трамва*, пляж*, достопримечат*, набережн*, гулять, погулять, прогул*, местн*, чаев*, квартир*, аренд*, площад*, центр*`,
  tr: `havalimanı*, havaalanı*, metro*, otobüs*, tren*, taksi*, bilet*, otel*, pansiyon*, hostel*, müze*, restoran*, lokanta*, kafe*, fiyat*, para, parayı, parası, parayla, nakit*, kart*, döviz*, sınır*, vize*, pasaport*, sim, internet*, sokak*, sokağ*, şehir*, şehri*, seyahat*, gezi*, gezmek, turist*, istasyon*, durak*, harita*, pazar*, çarşı*, rezervasyon*, oda, odası, bagaj*, uçuş*, uçak*, terminal*, plaj*, tramvay*, vapur*, feribot*, yerel*, rehber*, giriş*, bahşiş*, kiralık*, meydan*, sahil*`,
};

/** Tokens that start like a travel stem but are not ("kartof" = potato, "parlament"). */
const NOT_TRAVEL_PREFIXES = ['kartof', 'kartop', 'cardamom', 'cartoon', 'картоф', 'pazartes'].map(
  foldToken,
);

// Strong ads: one is enough. Weak: two are needed.
const AD_STRONG_RAW = [
  'satıram',
  'satiram',
  'satıyorum',
  'sifariş verin',
  'sifariş edin',
  'sipariş verin',
  'endirimlə alın',
  'endirimle alin',
  'whatsapp a yazın',
  'whatsappa yazın',
  'whatsapp yazın',
  'whatsapp dan yazın',
  'whatsapp nömrə*',
  'telegram kanal*',
  'telegram kanalımıza',
  'dm yazın',
  'direktə yazın',
  'pulsuz qazan*',
  'kursa yazıl*',
  'buy now',
  'order now',
  'call us',
  'dm me',
  'contact us',
  'for sale',
  'promo code',
  'продаю',
  'продам',
  'закажите',
  'пишите в директ',
  'пишите в whatsapp',
  'пишите в ватсап',
  'sipariş için',
  'dm atın',
  'satılıktır',
];
const AD_WEAK_RAW = [
  'kazino*',
  'casino*',
  'казино',
  'mərc',
  'mərclər',
  'betting',
  'ставки',
  'bahis*',
  'kredit ver*',
  'kredit al*',
  'kreditlə',
  'loan*',
  'кредит',
  'qazanc*',
  'earn money',
  'заработ*',
];
const POLITICS_RAW = [
  'seçki*',
  'seçici*',
  'partiya*',
  'deputat*',
  'namizəd*',
  'səs verin',
  'election*',
  'vote for',
  'candidate*',
  'parliament*',
  'campaign*',
  'выборы',
  'выборах',
  'выборов',
  'seçim kampanya*',
  'депутат*',
  'партия',
  'партии',
  'голосуйте',
  'кандидат*',
  'oy verin',
  'milletvekili*',
  'propaganda*',
  'пропаганд*',
];

interface Entry {
  tokens: string[];
  prefix: boolean;
}

const entry = (raw: string): Entry => {
  const prefix = raw.endsWith('*');
  return { tokens: tipTokens(prefix ? raw.slice(0, -1) : raw), prefix };
};
const entries = (list: readonly string[]) => list.map(entry).filter((e) => e.tokens.length > 0);
const split = (s: string) => s.split(/\s+/u).filter(Boolean);

const travelEntries = (raw: string) => entries(raw.split(',').map((w) => w.trim()));

const TRAVEL: Entry[] = Object.values(TRAVEL_RAW).flatMap(travelEntries);
const AD_STRONG = entries(AD_STRONG_RAW);
const AD_WEAK = entries(AD_WEAK_RAW);
const POLITICS = entries(POLITICS_RAW);

function matchAt(tokens: readonly string[], i: number, e: Entry): boolean {
  for (let k = 0; k < e.tokens.length; k++) {
    const t = tokens[i + k];
    const want = e.tokens[k] ?? '';
    if (t === undefined) return false;
    const last = k === e.tokens.length - 1;
    if (last && e.prefix) {
      if (!t.startsWith(want)) return false;
    } else if (t !== want) return false;
  }
  return true;
}

/** Number of matches of the entries (each entry counted once when `distinct`). */
function hits(tokens: readonly string[], list: readonly Entry[], distinct: boolean): number {
  let n = 0;
  // The same word in several language lists ("metro") is one term.
  const seen = new Set<string>();
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i] ?? '';
    if (NOT_TRAVEL_PREFIXES.some((p) => t.startsWith(p))) continue;
    for (const e of list) {
      const key = e.tokens.join(' ');
      if ((distinct && seen.has(key)) || !matchAt(tokens, i, e)) continue;
      seen.add(key);
      n++;
      // One position counts once, even when several entries match it.
      if (!distinct) break;
    }
  }
  return n;
}

function mentionsPlace(tokens: readonly string[], places: readonly string[]): boolean {
  const joined = ` ${tokens.join(' ')} `;
  return places.some((p) => {
    const t = tipTokens(p);
    if (!t.length || t.join('').length < 3) return false;
    // Prefix on the last word: "Parisdə", "Парижа" → paris, парижа.
    return joined.includes(` ${t.join(' ')}`);
  });
}

function sentences(text: string): string[] {
  return text
    .split(/[.!?…\n]+/u)
    .map((s) => tipTokens(s).join(' '))
    .filter((s) => s.split(' ').length >= 3);
}

/** Pure keyword classifier (deterministic; the mock and the fallback). */
export function classifyTopic(input: TopicCheckInput): TopicReason {
  const text = `${input.title}\n${input.city ?? ''}\n${input.body}`;
  const raw = split(input.body);
  const letterWords = raw.filter((w) => {
    const letters = (w.match(/\p{L}/gu) ?? []).length;
    return letters > 0 && letters / [...w].length >= 0.5;
  }).length;
  if (!raw.length || letterWords / raw.length < GIBBERISH_LETTER_WORDS) return 'gibberish';

  const tokens = tipTokens(text);
  const bodyTokens = tipTokens(input.body);
  const counts = new Map<string, number>();
  for (const t of bodyTokens) counts.set(t, (counts.get(t) ?? 0) + 1);
  const top = Math.max(0, ...counts.values());
  if (bodyTokens.length >= 20 && top / bodyTokens.length > SPAM_WORD_SHARE) return 'spam';
  const sc = new Map<string, number>();
  for (const s of sentences(input.body)) sc.set(s, (sc.get(s) ?? 0) + 1);
  if (Math.max(0, ...sc.values()) >= SPAM_SENTENCE_REPEATS) return 'spam';
  const letters = input.body.match(/\p{L}/gu) ?? [];
  const caps = letters.filter((c) => c !== c.toLowerCase()).length;
  if (letters.length >= 50 && caps / letters.length > SPAM_CAPS_SHARE) return 'spam';

  const ad = hits(tokens, AD_STRONG, false) + hits(tokens, AD_WEAK, false) / 2;
  if (ad >= AD_MIN_SCORE) return 'advertising';
  if (hits(tokens, POLITICS, false) >= POLITICS_MIN_HITS) return 'politics';

  const terms = hits(tokens, TRAVEL, true);
  const places = [input.countryName, input.city ?? '', ...(input.placeNames ?? [])].filter(Boolean);
  if (terms >= TOPIC_MIN_TERMS) return 'travel';
  if (terms >= TOPIC_MIN_TERMS_WITH_PLACE && mentionsPlace(tokens, places)) return 'travel';
  return 'not_travel';
}

export class KeywordTopicModerator implements TopicModerationProvider {
  readonly name = 'keywords' as const;
  check(input: TopicCheckInput): Promise<TopicVerdict> {
    const reason = classifyTopic(input);
    return Promise.resolve({ travelRelated: reason === 'travel', reason, source: 'keywords' });
  }
}

export class TopicModerationUnavailableError extends Error {}

/**
 * Wraps a model moderator: a timeout, the app-wide daily cap (`takeCap` → false when over) and
 * any error or invalid output fall back to the keyword classifier, silently for the user.
 */
export class FallbackTopicModerator implements TopicModerationProvider {
  readonly name: 'claude' | 'keywords';
  constructor(
    private readonly primary: TopicModerationProvider,
    private readonly opts: {
      timeoutMs: number;
      takeCap?: () => Promise<boolean>;
      fallback?: TopicModerationProvider;
      onError?: (e: unknown) => void;
    },
  ) {
    this.name = primary.name;
  }

  async check(input: TopicCheckInput): Promise<TopicVerdict> {
    const fallback = this.opts.fallback ?? new KeywordTopicModerator();
    let allowed = true;
    try {
      allowed = this.opts.takeCap ? await this.opts.takeCap() : true;
    } catch {
      allowed = true;
    }
    if (!allowed) return fallback.check(input);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        this.primary.check(input),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new TopicModerationUnavailableError('timeout')),
            this.opts.timeoutMs,
          );
        }),
      ]);
    } catch (e) {
      this.opts.onError?.(e);
      return fallback.check(input);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}

export interface CheckTipDeps {
  moderator: TopicModerationProvider;
  countryName: string;
  placeNames?: readonly string[];
  now?: Date;
}

export type CheckTipResult =
  | { ok: true; value: TravelTipInput; topicCheckedBy: 'claude' | 'keywords' }
  | { ok: false; errors: TipFieldError[]; topicCheckedBy?: 'claude' | 'keywords' };

/**
 * Validation → text guards → topic check, in that order. The model is asked only when
 * everything else passed, so text that is refused anyway never reaches it.
 */
export async function checkTravelTip(
  raw: Record<string, unknown>,
  deps: CheckTipDeps,
  opts: { edit?: boolean } = {},
): Promise<CheckTipResult> {
  const v = validateTravelTipInput(raw, deps.now ?? new Date(), opts);
  if (!v.ok) return v;
  const verdict = await deps.moderator.check({
    title: v.value.title,
    body: v.value.body,
    city: v.value.city,
    countryName: deps.countryName,
    category: v.value.category,
    language: v.value.language,
    placeNames: deps.placeNames,
  });
  if (!verdict.travelRelated || verdict.reason !== 'travel')
    return {
      ok: false,
      topicCheckedBy: verdict.source,
      errors: [
        {
          field: 'body',
          code: 'off_topic',
          reason: verdict.reason === 'travel' ? 'not_travel' : verdict.reason,
        },
      ],
    };
  return { ok: true, value: v.value, topicCheckedBy: verdict.source };
}
