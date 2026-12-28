import { describe, expect, it } from 'vitest';
import {
  BODY_MAX_WORDS,
  BODY_MIN_WORDS,
  TRAVEL_TIP_CATEGORIES,
  canEditTip,
  canReportTip,
  canVoteTip,
  cityKey,
  countWords,
  effectiveSort,
  excerpt,
  guessTipLanguage,
  highlightRanges,
  isOldVisit,
  mentionsVisa,
  rankTips,
  readingMinutes,
  searchTerms,
  tipScore,
  tipSearchText,
  tipVisibleTo,
  toTsQuery,
  validateTipReport,
  validateTravelTipInput,
} from './tips';
import { TIP_ISTANBUL_RU, TIP_PARIS_AZ, nWords } from './fixtures';

const NOW = new Date('2026-12-28T10:00:00Z');

const valid = (over: Record<string, unknown> = {}) => ({
  countryCode: 'FR',
  city: 'Paris',
  category: 'transport',
  title: 'Navigo Easy kartı alın',
  body: TIP_PARIS_AZ,
  visitedMonth: '2026-11',
  language: 'az',
  declarations: ['ownExperience', 'noPersonalData'],
  ...over,
});

const codes = (r: ReturnType<typeof validateTravelTipInput>) =>
  r.ok ? [] : r.errors.map((e) => `${e.field}:${e.code}`);

describe('countWords', () => {
  it('counts runs of letters and digits; apostrophes and hyphens inside keep one word', () => {
    expect(countWords("o'z Saint-Denis İstanbul'da")).toBe(3);
    expect(countWords('o’z')).toBe(1);
    expect(countWords('Paris — gözəl 😀 şəhərdir … !!!')).toBe(3);
    expect(countWords('Bilet 2,10 € idi')).toBe(4);
    expect(countWords('Москва — столица, ёлка')).toBe(3);
    expect(countWords('Şehir merkezi: güzel.')).toBe(3);
    expect(countWords('')).toBe(0);
    expect(countWords("- ' -- '")).toBe(0);
  });
  it('handles decomposed letters (I + combining dot) as one word', () => {
    expect(countWords('I\u0307stanbul gözəl')).toBe(2);
  });
});

describe('validateTravelTipInput', () => {
  it('accepts a real tip and computes derived fields', () => {
    const r = validateTravelTipInput(valid(), NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.cityKey).toBe('paris');
    expect(r.value.wordCount).toBe(countWords(TIP_PARIS_AZ));
    expect(r.value.searchText).toContain('navigo');
    expect(r.value.mentionsVisa).toBe(false);
  });

  it('refuses missing fields with field errors in form order', () => {
    const r = validateTravelTipInput({}, NOW);
    expect(codes(r)).toEqual([
      'country:countryRequired',
      'category:categoryRequired',
      'title:titleRequired',
      'body:bodyRequired',
      'visitedMonth:visitRequired',
      'language:languageRequired',
      'declarations:declarationsRequired',
    ]);
  });

  it('checks title and city lengths and the city format', () => {
    expect(codes(validateTravelTipInput(valid({ title: 'Abcd' }), NOW))).toEqual([
      'title:titleLength',
    ]);
    expect(codes(validateTravelTipInput(valid({ title: 'a'.repeat(81) }), NOW))).toEqual([
      'title:titleLength',
    ]);
    expect(codes(validateTravelTipInput(valid({ title: 'a'.repeat(80) }), NOW))).toEqual([]);
    expect(codes(validateTravelTipInput(valid({ city: 'P' }), NOW))).toEqual(['city:cityLength']);
    expect(codes(validateTravelTipInput(valid({ city: 'x'.repeat(61) }), NOW))).toEqual([
      'city:cityLength',
    ]);
    expect(codes(validateTravelTipInput(valid({ city: 'Paris #1' }), NOW))).toEqual([
      'city:cityFormat',
    ]);
    expect(codes(validateTravelTipInput(valid({ city: '  Saint-Jean-de-Luz ' }), NOW))).toEqual([]);
    expect(codes(validateTravelTipInput(valid({ city: '' }), NOW))).toEqual([]);
  });

  it(`body: ${BODY_MIN_WORDS - 1} words too short, ${BODY_MIN_WORDS} and ${BODY_MAX_WORDS} pass, ${BODY_MAX_WORDS + 1} too long`, () => {
    const short = validateTravelTipInput(valid({ body: nWords(BODY_MIN_WORDS - 1) }), NOW);
    expect(short.ok ? null : short.errors[0]).toEqual({
      field: 'body',
      code: 'bodyTooShort',
      words: BODY_MIN_WORDS - 1,
    });
    expect(validateTravelTipInput(valid({ body: nWords(BODY_MIN_WORDS) }), NOW).ok).toBe(true);
    expect(validateTravelTipInput(valid({ body: nWords(BODY_MAX_WORDS) }), NOW).ok).toBe(true);
    const long = validateTravelTipInput(valid({ body: nWords(BODY_MAX_WORDS + 1) }), NOW);
    expect(long.ok ? null : long.errors[0]).toEqual({
      field: 'body',
      code: 'bodyTooLong',
      words: BODY_MAX_WORDS + 1,
    });
    expect(codes(validateTravelTipInput(valid({ body: 'a'.repeat(8001) }), NOW))).toEqual([
      'body:bodyTooManyChars',
    ]);
  });

  it('checks the visit month: required, not in the future, at most 36 months back', () => {
    expect(codes(validateTravelTipInput(valid({ visitedMonth: '2027-01' }), NOW))).toEqual([
      'visitedMonth:visitFuture',
    ]);
    expect(codes(validateTravelTipInput(valid({ visitedMonth: '2023-12' }), NOW))).toEqual([]);
    expect(codes(validateTravelTipInput(valid({ visitedMonth: '2023-11' }), NOW))).toEqual([
      'visitedMonth:visitTooOld',
    ]);
    expect(codes(validateTravelTipInput(valid({ visitedMonth: '2026-13' }), NOW))).toEqual([
      'visitedMonth:visitRequired',
    ]);
  });

  it('refuses links in city, title and body with the fragment', () => {
    const body = `${TIP_PARIS_AZ} Ətraflı paris-tips.com saytında.`;
    const r = validateTravelTipInput(valid({ body }), NOW);
    expect(r.ok ? null : r.errors[0]).toMatchObject({ field: 'body', code: 'noLinks' });
    expect(r.ok ? '' : r.errors[0]?.match).toContain('paris-tips.com');
    expect(codes(validateTravelTipInput(valid({ title: 'Bax site nöqtə com' }), NOW))).toEqual([
      'title:noLinks',
    ]);
    expect(codes(validateTravelTipInput(valid({ city: 'paris.com' }), NOW))).toEqual([
      'city:noLinks',
    ]);
    for (const place of ['Louvre', 'Montmartre', 'Gare du Nord'])
      expect(codes(validateTravelTipInput(valid({ city: place }), NOW))).toEqual([]);
  });

  it('refuses contacts, cards, IBANs and passwords; money and sale words are fine', () => {
    const add = (s: string) => validateTravelTipInput(valid({ body: `${TIP_PARIS_AZ} ${s}` }), NOW);
    expect(codes(add('Zəng edin +994 50 123 45 67'))).toEqual(['body:noContact']);
    expect(codes(add('Yazın ali at gmail'))).toEqual(['body:noContact']);
    expect(codes(add('Kart 4111 1111 1111 1111'))).toEqual(['body:noCard']);
    expect(codes(add('IBAN GB82 WEST 1234 5698 7654 32'))).toEqual(['body:noIban']);
    expect(codes(add('Parol: 12345'))).toEqual(['body:noCredentials']);
    expect(codes(add('Nağd 50 lari saxlayın. Bazarda ucuz satılır.'))).toEqual([]);
  });

  it('allows advice that only names a password or PIN, refuses an actual value', () => {
    const add = (s: string) => validateTravelTipInput(valid({ body: `${TIP_PARIS_AZ} ${s}` }), NOW);
    for (const ok of [
      'Kartın pin kodunu heç kimə deməyin.',
      'Oteldə Wi-Fi şifrəsini resepsiyadan soruşun.',
      'Bankomatda PIN yazanda əlinizlə örtün.',
      'Never share your password with strangers.',
      'Пароль от Wi-Fi спросите на ресепшене.',
      'Otel Wi-Fi şifresi odada yazılı olur.',
    ])
      expect(codes(add(ok)), ok).toEqual([]);
    for (const bad of [
      'Wi-Fi şifrəsi: hotel2024',
      'Wi-Fi şifrəsi: qwerty.',
      'pin 4821 idi',
      'password = abcd',
      'пароль abc123',
      'login: ali',
    ])
      expect(codes(add(bad)), bad).toEqual(['body:noCredentials']);
  });

  it('does not require declarations on edit', () => {
    expect(validateTravelTipInput(valid({ declarations: [] }), NOW, { edit: true }).ok).toBe(true);
    expect(codes(validateTravelTipInput(valid({ declarations: ['ownExperience'] }), NOW))).toEqual([
      'declarations:declarationsRequired',
    ]);
  });

  it('marks visa tips by category or visa words', () => {
    const r = validateTravelTipInput(valid({ category: 'visa_border' }), NOW);
    expect(r.ok && r.value.mentionsVisa).toBe(true);
    expect(mentionsVisa('money', 'Gürcüstana vizasız getdik')).toBe(true);
    expect(mentionsVisa('money', 'Pasport nəzarətində növbə uzun idi')).toBe(true);
    expect(mentionsVisa('money', 'На границе проверяют долго')).toBe(true);
    expect(mentionsVisa('money', 'Sınırda bekledik')).toBe(true);
    expect(mentionsVisa('money', 'Metro biletləri ucuzdur')).toBe(false);
    expect(mentionsVisa('money', 'Визит в музей')).toBe(false);
  });
});

describe('report input', () => {
  it('needs a reason and guards details', () => {
    expect(validateTipReport({}).ok).toBe(false);
    expect(validateTipReport({ reason: 'wrong_info' })).toEqual({
      ok: true,
      value: { reason: 'wrong_info', details: null },
    });
    const r = validateTipReport({ reason: 'other', details: 'bax site.com' });
    expect(r.ok ? null : r.errors[0]?.code).toBe('noLinks');
    expect(validateTipReport({ reason: 'other', details: 'x'.repeat(501) }).ok).toBe(false);
  });
});

describe('city keys and search', () => {
  it('folds city names together', () => {
    expect(cityKey('Paris')).toBe(cityKey(' paris '));
    expect(cityKey('Parİs')).toBe('paris');
    expect(cityKey('Saint-Denis')).toBe('saintdenis');
    expect(cityKey('Bakı')).toBe('baki');
  });

  it('builds safe tsquery terms', () => {
    expect(searchTerms('Paris metro')).toEqual(['paris', 'metro']);
    expect(searchTerms('ƏRƏB')).toEqual(['ereb']);
    expect(searchTerms('İstanbul')).toEqual(['istanbul']);
    expect(searchTerms('Москва')).toEqual(['москва']);
    expect(searchTerms("' & :* ! ; DROP TABLE")).toEqual(['drop', 'table']);
    expect(searchTerms('!!! &&&')).toEqual([]);
    expect(searchTerms('a b c d e f g h i j')).toHaveLength(8);
    expect(toTsQuery(['paris', 'metr'])).toBe('paris & metr:*');
    expect(toTsQuery([])).toBeNull();
  });

  it('search text holds folded tokens of title, city and body', () => {
    const s = tipSearchText({ title: 'Ərəb bazarı', city: 'İstanbul', body: "Navigo Easy o'z" });
    expect(s).toBe('ereb bazari istanbul navigo easy o z');
  });

  it('maps folded matches back to the original text', () => {
    const text = 'Ərəb bazarında İstanbul’da metro';
    const r = highlightRanges(text, searchTerms('ereb istanbul metr'));
    expect(r.map(([a, b]) => text.slice(a, b))).toEqual(['Ərəb', 'İstanbul', 'metro']);
    expect(highlightRanges(text, [])).toEqual([]);
  });

  it('excerpts 40 words, around the first match when searching', () => {
    const e = excerpt(TIP_PARIS_AZ);
    expect(countWords(e.text)).toBe(40);
    expect(e.text.endsWith('…')).toBe(true);
    const s = excerpt(TIP_PARIS_AZ, searchTerms('Luvr'));
    expect(s.text.startsWith('…')).toBe(true);
    expect(s.ranges.map(([a, b]) => s.text.slice(a, b))).toEqual(['Luvr']);
    expect(excerpt('Qısa mətn.\n\nİkinci sətir.').text).toBe('Qısa mətn. İkinci sətir.');
  });
});

describe('language guess', () => {
  it('guesses from script and letters', () => {
    expect(guessTipLanguage(TIP_PARIS_AZ)).toBe('az');
    expect(guessTipLanguage(TIP_ISTANBUL_RU)).toBe('ru');
    expect(guessTipLanguage('Take the bus from the airport to the old town, it is cheap.')).toBe(
      'en',
    );
    expect(guessTipLanguage('Havalimanından şehre metroyla gitmek çok kolay ve ucuz oluyor.')).toBe(
      'tr',
    );
    expect(guessTipLanguage('ok')).toBeNull();
  });
});

describe('ranking', () => {
  const tip = (id: string, helpful: number, visited: string, published = '2026-12-01') => ({
    id,
    helpfulCount: helpful,
    visitedMonth: new Date(`${visited}-01T00:00:00Z`),
    publishedAt: new Date(`${published}T00:00:00Z`),
  });

  it('decays helpful votes by visit age (AC 8)', () => {
    const recent = tip('a', 5, '2026-11');
    const old = tip('b', 5, '2024-06');
    expect(rankTips([old, recent], 'helpful', NOW).map((t) => t.id)).toEqual(['a', 'b']);
    expect(tipScore(5, '2026-11', NOW)).toBeCloseTo(5 / (1 + 1 / 12));
    expect(isOldVisit(old.visitedMonth, NOW)).toBe(true);
    expect(isOldVisit(recent.visitedMonth, NOW)).toBe(false);
    expect(isOldVisit(new Date('2024-12-01'), NOW)).toBe(false);
  });

  it('sorts by newest and relevance', () => {
    const a = { ...tip('a', 0, '2026-01', '2026-12-10'), rank: 0.1 };
    const b = { ...tip('b', 9, '2026-01', '2026-12-01'), rank: 0.5 };
    expect(rankTips([b, a], 'new', NOW).map((t) => t.id)).toEqual(['a', 'b']);
    expect(rankTips([a, b], 'relevance', NOW).map((t) => t.id)).toEqual(['b', 'a']);
  });

  it('defaults to relevance only with a query', () => {
    expect(effectiveSort(undefined, true)).toBe('relevance');
    expect(effectiveSort(undefined, false)).toBe('helpful');
    expect(effectiveSort('relevance', false)).toBe('helpful');
    expect(effectiveSort('new', true)).toBe('new');
  });

  it('reading time is words / 200, at least 1 minute', () => {
    expect(readingMinutes(150)).toBe(1);
    expect(readingMinutes(850)).toBe(5);
  });
});

describe('permissions', () => {
  const pub = { authorId: 'a', status: 'published' as const };
  const hid = { authorId: 'a', status: 'hidden' as const };
  it('hidden tips only for author and admins', () => {
    expect(tipVisibleTo(pub, { userId: null })).toBe(true);
    expect(tipVisibleTo(hid, { userId: null })).toBe(false);
    expect(tipVisibleTo(hid, { userId: 'b' })).toBe(false);
    expect(tipVisibleTo(hid, { userId: 'a' })).toBe(true);
    expect(tipVisibleTo(hid, { userId: 'x', isAdmin: true })).toBe(true);
  });
  it('votes and reports: signed in, not own, not suspended', () => {
    expect(canVoteTip(pub, { userId: null })).toEqual({ ok: false, reason: 'unauthorized' });
    expect(canVoteTip(pub, { userId: 'a' })).toEqual({ ok: false, reason: 'own_tip' });
    expect(canVoteTip(pub, { userId: 'b', suspended: true })).toEqual({
      ok: false,
      reason: 'suspended',
    });
    expect(canVoteTip(pub, { userId: 'b' })).toEqual({ ok: true });
    expect(canReportTip(hid, { userId: 'b' })).toEqual({ ok: false, reason: 'not_found' });
  });
  it('edits: author only, published only', () => {
    expect(canEditTip(pub, { userId: 'a' })).toEqual({ ok: true });
    expect(canEditTip(hid, { userId: 'a' })).toEqual({ ok: false, reason: 'tip_hidden' });
    expect(canEditTip(pub, { userId: 'b' })).toEqual({ ok: false, reason: 'not_found' });
  });
  it('category order is fixed', () => {
    expect(TRAVEL_TIP_CATEGORIES[0]).toBe('transport');
    expect(TRAVEL_TIP_CATEGORIES.at(-1)).toBe('other');
  });
});
