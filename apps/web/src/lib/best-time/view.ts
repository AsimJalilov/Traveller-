import 'server-only';
import {
  addDays,
  allowedAmounts,
  allowedNumbers,
  fareCalendarPath,
  outlookFacts,
  outlookMonths,
  type AdvisorContext,
  type AdvisorTemplate,
  type BestTimeOutlook,
  type Confidence,
  type MonthOutlook,
  type Season,
  type VisaType,
} from '@travelapp/core';
import {
  amountFrom,
  format,
  formatDate,
  formatMoney,
  holidayRange,
  plural,
  type Locale,
  type Messages,
} from '@travelapp/i18n';

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
/** First letter upper-cased in the locale (Azerbaijani / Turkish "i" → "İ"). */
const cap = (s: string, locale: Locale) =>
  s ? (s[0]?.toLocaleUpperCase(locale) ?? '') + s.slice(1) : s;

/** "Mart 2027" (capitalized; Russian drops the "г."). */
export function monthName(locale: Locale, month: string): string {
  const text = formatDate(locale, day(`${month}-01`), { month: 'long', year: 'numeric' });
  return cap(text.replace(/\s*г\.$/, ''), locale);
}

/** "Yanvar, fevral, dekabr 2027" — the months a season used, one year at the end when shared. */
export function seasonMonthsText(locale: Locale, months: readonly string[]): string {
  if (!months.length) return '';
  const years = new Set(months.map((m) => m.slice(0, 4)));
  if (years.size === 1) {
    const names = months.map((m) => formatDate(locale, day(`${m}-01`), { month: 'long' }));
    return cap(`${names.join(', ')} ${[...years][0]}`, locale);
  }
  return months.map((m) => monthName(locale, m)).join(', ');
}

export interface MonthView {
  month: string;
  label: string;
  rank: number | null;
  confidence: Confidence;
  confidenceWord: string;
  typicalText: string | null;
  fromText: string | null;
  perPersonCents: number | null;
  /** Bar length against the dearest month (0–100). */
  barPercent: number;
  tie: boolean;
  /** "təxminən eyni: Oktyabr 2027" — names the month(s) within 3 %, never a bare label. */
  tieText: string | null;
  visaLate: boolean;
  failed: boolean;
  holidays: { id: string; line: string; href: string }[];
  breakdown: string[];
  pricedDaysText: string;
  a11y: string;
  actions: { calendarHref: string; alertHref: string; tripHref: string } | null;
}

export interface SeasonView {
  season: Season;
  name: string;
  monthsText: string;
  typicalText: string | null;
  rank: number | null;
  rankText: string | null;
  confidence: Confidence;
  confidenceFull: string;
}

export type HeadlineView =
  | {
      kind: 'ok';
      title: string;
      seasonLine: string | null;
      big: string;
      small: string;
      confidence: Confidence;
      confidenceFull: string;
      openText: string;
      openHref: string;
      alertHref: string | null;
    }
  | { kind: 'thin'; title: string; body: string }
  | { kind: 'none'; title: string };

export interface OutlookView {
  title: string;
  subtitle: string;
  destinationName: string;
  currency: string;
  isMock: boolean;
  reason: BestTimeOutlook['reason'];
  headline: HeadlineView;
  included: string;
  notIncluded: string[];
  seasons: SeasonView[];
  months: MonthView[];
  tableCaption: string;
  visa: { type: VisaType; block: string } | null;
  alertHistory: string | null;
  /** Some month has a holiday marker (the holiday chip is hidden otherwise). */
  hasHoliday: boolean;
}

export interface ViewOptions {
  locale: Locale;
  t: Messages;
  destinationName: string;
  /** Display cents → whole provider units (USD) for the alert form's maxPrice. */
  toProviderUnits: (cents: number) => number;
  today: string;
}

export function confidenceFull(t: Messages, c: Confidence): string {
  const b = t.bestTime;
  if (c === 'none') return b.noData;
  if (c === 'low') return b.confidence.fullLow;
  return format(b.confidence.full, { level: b.confidence[c].toLocaleLowerCase() });
}

/** Every text and link of the card, shared by the web page, `/api/v1/best-time` and the app. */
export function outlookView(o: BestTimeOutlook, opts: ViewOptions): OutlookView {
  const { locale, t } = opts;
  const b = t.bestTime;
  const money = (c: number) => formatMoney(locale, c, o.currency);
  const fromText = (c: number) =>
    format(b.month.from, { amount: amountFrom(locale, money(c), o.currency) });
  const name = (m: string) => monthName(locale, m);
  const dateShort = (iso: string) =>
    formatDate(locale, day(iso), { day: 'numeric', month: 'short' });
  const max = Math.max(1, ...o.months.map((m) => m.perPersonCents ?? 0));
  const calendarHref = (month: string) =>
    fareCalendarPath(locale, {
      origin: o.origin,
      destination: o.destination,
      month,
      nights: o.nights,
    });
  const alertHref = (m: MonthOutlook) => {
    if (!m.flight) return null;
    const first = `${m.month}-01`;
    const lastDay = addDays(addDays(first, 32).slice(0, 8) + '01', -1);
    return `/${locale}/alerts?${new URLSearchParams({
      origin: o.origin,
      destination: o.countryCode,
      departFrom: first < opts.today ? opts.today : first,
      departTo: lastDay,
      nights: String(o.nights),
      maxPrice: String(Math.max(10, opts.toProviderUnits(m.flight.minCents))),
    })}#new`;
  };
  const tripHref = (m: MonthOutlook) =>
    m.flight
      ? `/${locale}/trips/new?${new URLSearchParams({
          destination: o.countryCode,
          start: m.flight.cheapestDate,
          end: addDays(m.flight.cheapestDate, o.nights),
          origin: o.origin,
          travelers: String(o.travellers),
          style: o.style,
        })}`
      : null;

  const months: MonthView[] = o.months.map((m) => {
    const label = name(m.month);
    const holidays = m.holidays.map((h) => ({
      id: h.id,
      line: format(b.holidayMarker, {
        name: h.name,
        range: holidayRange(locale, h.start, h.end),
        days: h.days,
      }),
      href: `/${locale}/holidays/${h.id}`,
    }));
    const breakdown: string[] = [];
    if (m.flight)
      breakdown.push(
        format(b.breakdown.flight, {
          amount: money(m.flight.medianCents),
          date: dateShort(m.flight.cheapestDate),
          min: money(m.flight.minCents),
        }),
      );
    if (m.hotel)
      breakdown.push(format(b.breakdown.hotel, { amount: money(m.hotel.perPersonCents) }));
    else if (m.flight) breakdown.push(b.missing.hotel);
    if (m.dailyPerPersonCents !== null)
      breakdown.push(format(b.breakdown.daily, { amount: money(m.dailyPerPersonCents) }));
    else if (m.flight && m.missing.includes('daily')) breakdown.push(b.missing.daily);
    const word = b.confidence[m.confidence];
    const visaLate = m.visaLead?.ok === false;
    const extras = [
      ...m.holidays.map((h) => h.name),
      ...(visaLate ? [b.visaLeadWarn] : []),
      ...(m.tieWith.length ? [`${b.tie}: ${m.tieWith.slice(0, 2).map(name).join(', ')}`] : []),
    ];
    const a11yBase =
      m.perPersonCents === null || m.fromPerPersonCents === null
        ? format(b.a11y.rowNoData, { month: label, state: m.failed ? b.monthFailed : b.noData })
        : format(m.rank === null ? b.a11y.rowNoRank : b.a11y.row, {
            month: label,
            amount: money(m.perPersonCents),
            from: money(m.fromPerPersonCents),
            rank: m.rank ?? '',
            confidence: word.toLocaleLowerCase(),
          });
    return {
      month: m.month,
      label,
      rank: m.rank,
      confidence: m.confidence,
      confidenceWord: word,
      typicalText:
        m.perPersonCents === null
          ? null
          : format(b.month.typical, { amount: money(m.perPersonCents) }),
      fromText: m.fromPerPersonCents === null ? null : fromText(m.fromPerPersonCents),
      perPersonCents: m.perPersonCents,
      barPercent:
        m.perPersonCents === null ? 0 : Math.max(4, Math.round((m.perPersonCents / max) * 100)),
      tie: m.tieWith.length > 0,
      tieText: m.tieWith.length ? `${b.tie}: ${m.tieWith.slice(0, 2).map(name).join(', ')}` : null,
      visaLate,
      failed: m.failed,
      holidays,
      breakdown,
      pricedDaysText: format(b.pricedDays, { count: m.pricedDays, total: m.totalDays }),
      a11y: extras.length ? `${a11yBase}, ${extras.join(', ')}` : a11yBase,
      actions: m.flight
        ? {
            calendarHref: calendarHref(m.month),
            alertHref: alertHref(m) ?? calendarHref(m.month),
            tripHref: tripHref(m) ?? calendarHref(m.month),
          }
        : null,
    };
  });

  const seasons: SeasonView[] = o.seasons.map((s) => ({
    season: s.season,
    name: b.season[s.season],
    monthsText: seasonMonthsText(locale, s.months),
    typicalText:
      s.typicalTotalCents === null
        ? null
        : format(b.month.typical, { amount: money(s.typicalTotalCents) }),
    rank: s.rank,
    rankText: s.rank === null ? null : format(b.rank, { rank: s.rank }),
    confidence: s.confidence,
    confidenceFull: confidenceFull(t, s.confidence),
  }));

  const top = o.winner ? o.months.find((m) => m.month === o.winner?.month) : undefined;
  let headline: HeadlineView;
  if (
    o.reason === 'ok' &&
    o.winner &&
    top &&
    top.perPersonCents !== null &&
    top.fromPerPersonCents !== null
  ) {
    const season = o.winner.season
      ? o.seasons.find((s) => s.season === o.winner?.season)
      : undefined;
    headline = {
      kind: 'ok',
      title: o.winner.tieWith
        ? format(b.headline.tie, { month1: name(top.month), month2: name(o.winner.tieWith) })
        : format(b.headline.ok, { month: name(top.month) }),
      seasonLine: season
        ? format(b.headline.season, {
            season: b.season[season.season],
            months: seasonMonthsText(locale, season.months).toLocaleLowerCase(locale),
          })
        : null,
      big: format(b.perPerson, { amount: money(top.perPersonCents) }),
      small: format(b.month.fromCheapest, {
        amount: amountFrom(locale, money(top.fromPerPersonCents), o.currency),
      }),
      confidence: top.confidence,
      confidenceFull: confidenceFull(t, top.confidence),
      openText: format(b.openMonth, { month: name(top.month) }),
      openHref: calendarHref(top.month),
      alertHref: alertHref(top),
    };
  } else if (o.reason === 'thin_data') {
    headline = { kind: 'thin', title: b.headline.thin, body: b.headline.thinBody };
  } else {
    headline = { kind: 'none', title: b.headline.none };
  }

  const anyDaily = o.months.some((m) => m.dailyCents !== null);
  const lines = [
    b.line.flight,
    ...(o.hotelsIncluded ? [b.line.hotel] : []),
    ...(anyDaily ? [b.line.daily] : []),
  ];
  const notIncluded = [
    ...(o.hotelsIncluded ? [] : [b.missing.hotel]),
    ...(o.months.every((m) => m.missing.includes('daily')) ? [b.missing.daily] : []),
  ];

  return {
    title: format(b.titleFor, { destination: opts.destinationName }),
    subtitle: format(b.subtitle, {
      origin: o.origin,
      airport: o.destination,
      nights: plural(locale, t.calendar.nightsCount, o.nights),
      travellers: plural(locale, t.trips.travelers, o.travellers),
      style: b.style[o.style],
    }),
    destinationName: opts.destinationName,
    currency: o.currency,
    isMock: o.isMock,
    reason: o.reason,
    headline,
    included: format(b.included, { lines: lines.join(', ') }),
    notIncluded,
    seasons,
    months,
    tableCaption: format(b.table.caption, { currency: o.currency }),
    visa:
      o.visa.type === 'visa_required' && o.visa.leadDays !== null
        ? {
            type: o.visa.type,
            block: format(o.visa.basis === 'rule' ? b.visaBlock : b.visaBlockDefault, {
              days: o.visa.leadDays,
            }),
          }
        : null,
    alertHistory:
      o.routeUsualCents === null
        ? null
        : format(b.alertHistory, { amount: money(o.routeUsualCents) }),
    hasHoliday: o.months.some((m) => m.holidays.length > 0),
  };
}

/**
 * Template paragraph and the three suggested answers, from the same outlook — used by the mock
 * model and whenever a model answer cannot be shown. Every number comes from the outlook.
 */
export function advisorTemplate(
  o: BestTimeOutlook,
  view: OutlookView,
  locale: Locale,
  t: Messages,
): AdvisorTemplate {
  const a = t.advisor.template;
  const money = (c: number) => formatMoney(locale, c, o.currency);
  const name = (m: string) => monthName(locale, m);
  const ranked = o.months
    .filter((m) => m.rank !== null && m.perPersonCents !== null)
    .sort((x, y) => (x.rank ?? 0) - (y.rank ?? 0));
  const seasonsRanked = o.seasons
    .filter((s) => s.rank !== null && s.typicalTotalCents !== null)
    .sort((x, y) => (x.rank ?? 0) - (y.rank ?? 0));
  const notes = [
    ...(o.hotelsIncluded ? [] : [a.hotel]),
    ...(o.months.every((m) => m.missing.includes('daily')) ? [a.daily] : []),
    ...(view.visa ? [a.visa] : []),
  ];
  const parts: string[] = [];
  const top = ranked[0];
  if (o.reason === 'ok' && top && o.winner) {
    const tie = o.winner.tieWith;
    parts.push(
      tie
        ? format(a.tie, {
            month1: name(top.month),
            month2: name(tie),
            amount: money(top.perPersonCents ?? 0),
          })
        : format(a.winner, {
            destination: view.destinationName,
            month: name(top.month),
            amount: money(top.perPersonCents ?? 0),
          }),
    );
    const next = ranked
      .slice(1, 3)
      .map((m) => `${name(m.month)} (~${money(m.perPersonCents ?? 0)})`);
    if (next.length) parts.push(format(a.next, { months: next.join(', ') }));
    if (seasonsRanked.length > 1)
      parts.push(
        format(a.seasons, {
          seasons: seasonsRanked.map((s) => t.bestTime.season[s.season]).join(' → '),
        }),
      );
  } else if (o.reason === 'thin_data') {
    parts.push(format(a.thin, { months: ranked.map((m) => name(m.month)).join(', ') }));
  } else {
    parts.push(a.none);
  }
  parts.push(...notes);

  const why = (() => {
    if (o.reason !== 'ok' || !top?.flight) return a.noWinner;
    const second = ranked[1];
    const base = {
      month: name(top.month),
      flight: money(top.flight.medianCents),
      date: formatDate(locale, day(top.flight.cheapestDate), { day: 'numeric', month: 'long' }),
      min: money(top.flight.minCents),
    };
    return second
      ? format(a.why, {
          ...base,
          second: name(second.month),
          secondAmount: money(second.perPersonCents ?? 0),
        })
      : format(a.whyOnly, base);
  })();
  const holiday = (() => {
    const hm = ranked.find((m) => m.holidays.length > 0);
    if (!hm || !top) return a.holidayNone;
    return format(a.holiday, {
      month: name(hm.month),
      holiday: hm.holidays.map((h) => h.name).join(', '),
      amount: money(hm.perPersonCents ?? 0),
      cheapest: name(top.month),
      cheapestAmount: money(top.perPersonCents ?? 0),
    });
  })();
  const season = (() => {
    const best = seasonsRanked[0];
    const last = seasonsRanked[seasonsRanked.length - 1];
    if (o.reason !== 'ok' || !best || !last || best === last) return a.noWinner;
    return format(a.season, {
      season: t.bestTime.season[best.season],
      months: seasonMonthsText(locale, best.months).toLocaleLowerCase(locale),
      amount: money(best.typicalTotalCents ?? 0),
      last: t.bestTime.season[last.season],
      lastAmount: money(last.typicalTotalCents ?? 0),
    });
  })();

  return {
    explain: parts.join(' '),
    suggestions: [
      { id: 'why', question: t.advisor.suggest.why, answer: why },
      { id: 'holiday', question: t.advisor.suggest.holiday, answer: holiday },
      { id: 'season', question: t.advisor.suggest.season, answer: season },
    ],
  };
}

/** What the model receives: facts, allowed numbers, window months and the template. No user data. */
export function advisorContext(
  o: BestTimeOutlook,
  view: OutlookView,
  locale: Locale,
  t: Messages,
): AdvisorContext {
  return {
    locale,
    facts: outlookFacts(o),
    allowed: allowedNumbers(o),
    amounts: allowedAmounts(o),
    months: outlookMonths(o),
    template: advisorTemplate(o, view, locale, t),
  };
}
