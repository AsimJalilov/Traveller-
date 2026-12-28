import { describe, expect, it } from 'vitest';
import {
  allowedNumbers,
  bestTimePath,
  buildOutlook,
  numbersIn,
  outlookFacts,
  parseBestTimeQuery,
  routeUsualCents,
  seasonOf,
  type BestTimeInput,
  type MonthInput,
} from './best-time';
import { bestTimeWindow, fareCalendarMonthRange } from './fare-calendar';
import { addDays } from './money';

const TODAY = '2026-12-28';
const WINDOW = bestTimeWindow(TODAY);

/** `days` priced days from the 1st, every price `cents` (+ `step` per day). */
function month(m: string, days: number, cents: number, opts: Partial<MonthInput> = {}): MonthInput {
  const fares = Array.from({ length: days }, (_, i) => ({
    date: addDays(`${m}-01`, i),
    cents: cents + i * 0,
  }));
  return {
    month: m,
    failed: false,
    fares,
    hotel: { totalCents: 10_000, tier: 'cheapest' },
    ...opts,
  };
}

function input(over: Partial<BestTimeInput> = {}, months?: MonthInput[]): BestTimeInput {
  return {
    query: {
      origin: 'GYD',
      destination: 'TBS',
      countryCode: 'GE',
      nights: 7,
      travellers: 1,
      style: 'budget',
    },
    currency: 'AZN',
    isMock: false,
    hotelsIncluded: true,
    months: months ?? WINDOW.map((m, i) => month(m, 20, 30_000 + i * 2_000)),
    dailyCents: 16_000,
    holidays: [],
    visa: { type: 'visa_free', typicalProcessingDays: null },
    routeUsualCents: null,
    destinationName: 'Georgia',
    ...over,
  };
}

describe('best-time window', () => {
  it('skips the current month with < 10 days left: Jan–Dec 2027 on 28 Dec 2026', () => {
    expect(WINDOW).toHaveLength(12);
    expect(WINDOW[0]).toBe('2027-01');
    expect(WINDOW[11]).toBe('2027-12');
    // The fare calendar reaches the last window month (actions open it).
    expect(fareCalendarMonthRange(TODAY).last).toBe('2027-12');
  });
  it('keeps the current month with ≥ 10 days left', () => {
    expect(bestTimeWindow('2027-03-05')[0]).toBe('2027-03');
    expect(bestTimeWindow('2027-03-05')[11]).toBe('2028-02');
  });
});

describe('parseBestTimeQuery', () => {
  it('accepts an airport or a country and applies defaults', () => {
    const a = parseBestTimeQuery({ to: 'tbs' });
    expect(a).toEqual({
      ok: true,
      query: {
        origin: 'GYD',
        destination: 'TBS',
        countryCode: 'GE',
        nights: 7,
        travellers: 1,
        style: 'budget',
      },
    });
    const b = parseBestTimeQuery({
      to: 'GE',
      from: 'nax',
      nights: '10',
      travellers: '3',
      style: 'comfort',
    });
    expect(b.ok && b.query).toMatchObject({
      origin: 'NAX',
      destination: 'TBS',
      nights: 10,
      travellers: 3,
      style: 'comfort',
    });
  });
  it('rejects bad values with a field code', () => {
    expect(parseBestTimeQuery({ to: 'TBS', nights: '6' })).toMatchObject({
      ok: false,
      field: 'nights',
    });
    expect(parseBestTimeQuery({ to: 'TBS', travellers: '7' })).toMatchObject({
      ok: false,
      field: 'travellers',
    });
    expect(parseBestTimeQuery({ to: 'TBS', style: 'lux' })).toMatchObject({
      ok: false,
      field: 'style',
    });
    expect(parseBestTimeQuery({ to: 'XYZ' })).toMatchObject({
      ok: false,
      code: 'destination_invalid',
    });
    expect(parseBestTimeQuery({ to: 'TBS', from: 'TBS' })).toMatchObject({
      ok: false,
      code: 'same_route',
    });
  });
  it('a country without an airport is `no_airport`', () => {
    expect(parseBestTimeQuery({ to: 'AQ' })).toEqual({
      ok: false,
      field: 'to',
      code: 'no_airport',
      countryCode: 'AQ',
    });
  });
  it('builds the page path', () => {
    expect(bestTimePath('az', { destination: 'TBS', origin: 'GYD' })).toBe(
      '/az/best-time?to=TBS&from=GYD&nights=7&travellers=1&style=budget',
    );
  });
});

describe('buildOutlook', () => {
  it('ranks months by typical total per person, cheapest first', () => {
    const months = WINDOW.map((m, i) => month(m, 20, 50_000 - i * 1_000 * (i % 2 ? 3 : 1)));
    const o = buildOutlook(input({}, months), TODAY);
    const ranked = o.months
      .filter((m) => m.rank !== null)
      .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
    for (let i = 1; i < ranked.length; i++)
      expect(ranked[i]?.perPersonCents ?? 0).toBeGreaterThanOrEqual(
        ranked[i - 1]?.perPersonCents ?? 0,
      );
    // Month list stays in calendar order.
    expect(o.months.map((m) => m.month)).toEqual(WINDOW);
  });

  it('uses the median day for the typical total and the cheapest day for "from"', () => {
    const fares = [100, 200, 300, 400].map((c, i) => ({
      date: `2027-01-0${i + 1}`,
      cents: c * 100,
    }));
    const months = [
      {
        month: '2027-01',
        failed: false,
        fares,
        hotel: { totalCents: 5_000, tier: 'cheapest' as const },
      },
    ];
    const o = buildOutlook(input({ dailyCents: 2_000 }, months), TODAY);
    const m = o.months[0];
    expect(m?.flight).toEqual({
      minCents: 10_000,
      medianCents: 25_000,
      cheapestDate: '2027-01-01',
    });
    expect(m?.perPersonCents).toBe(25_000 + 5_000 + 2_000);
    expect(m?.fromPerPersonCents).toBe(10_000 + 5_000 + 2_000);
  });

  it('groups winter as Jan, Feb, Dec 2027 and ranks seasons by the median of their months', () => {
    const o = buildOutlook(input(), TODAY);
    const winter = o.seasons.find((s) => s.season === 'winter');
    expect(winter?.months).toEqual(['2027-01', '2027-02', '2027-12']);
    expect(seasonOf('2027-12')).toBe('winter');
    // Prices rise through the year: Jan 30k, Feb 32k, Dec 52k → median 32k (+ hotel + daily).
    expect(winter?.typicalTotalCents).toBe(32_000 + 10_000 + 16_000);
    expect(o.seasons.map((s) => s.rank)).toEqual([1, 2, 3, 4]);
  });

  it('reports totals within 3 % as a tie', () => {
    const months = WINDOW.map((m, i) =>
      month(m, 20, i === 0 ? 40_000 : i === 1 ? 41_000 : 80_000 + i * 1_000),
    );
    const o = buildOutlook(input({ dailyCents: null, hotelsIncluded: false }, months), TODAY);
    expect(o.months[0]?.tieWith).toEqual(['2027-02']);
    expect(o.months[1]?.tieWith).toEqual(['2027-01']);
    expect(o.winner).toMatchObject({ month: '2027-01', tieWith: '2027-02' });
  });

  it('gives the same result on every run', () => {
    const a = buildOutlook(input(), TODAY);
    const b = buildOutlook(input(), TODAY);
    expect(b).toEqual(a);
    expect(b.dataVersion).toBe(a.dataVersion);
    expect(buildOutlook(input({ dailyCents: 1 }), TODAY).dataVersion).not.toBe(a.dataVersion);
  });

  it('confidence: good ≥ 15 days + hotel, medium 6–14 or no hotel, low 1–5, none 0', () => {
    const months = [
      month('2027-01', 20, 30_000),
      month('2027-02', 10, 30_000),
      month('2027-03', 20, 30_000, { hotel: null }),
      month('2027-04', 3, 30_000),
      month('2027-05', 0, 30_000),
    ];
    const o = buildOutlook(input({}, months), TODAY);
    expect(o.months.map((m) => m.confidence)).toEqual(['good', 'medium', 'medium', 'low', 'none']);
    const none = o.months[4];
    expect(none?.rank).toBeNull();
    expect(none?.perPersonCents).toBeNull();
  });

  it('mock providers cap confidence at medium', () => {
    const o = buildOutlook(input({ isMock: true }), TODAY);
    expect(o.months.every((m) => m.confidence === 'medium')).toBe(true);
    expect(o.seasons.every((s) => s.confidence !== 'good')).toBe(true);
  });

  it('thin data: the cheapest ranked month is only "low" → no winner', () => {
    const months = [
      month('2027-01', 3, 20_000),
      month('2027-02', 10, 60_000),
      month('2027-03', 0, 1),
    ];
    const o = buildOutlook(input({}, months), TODAY);
    expect(o.reason).toBe('thin_data');
    expect(o.winner).toBeNull();
  });

  it('no data at all → no_data; every month failed → allFailed', () => {
    const empty = buildOutlook(
      input(
        {},
        WINDOW.map((m) => month(m, 0, 1)),
      ),
      TODAY,
    );
    expect(empty.reason).toBe('no_data');
    expect(empty.allFailed).toBe(false);
    const failed = buildOutlook(
      input(
        {},
        WINDOW.map((m) => ({ ...month(m, 0, 1), failed: true })),
      ),
      TODAY,
    );
    expect(failed.allFailed).toBe(true);
    expect(failed.months.every((m) => m.missing.includes('flight'))).toBe(true);
  });

  it('missing hotel and no guide: lines left out, never zero', () => {
    const o = buildOutlook(input({ hotelsIncluded: false, dailyCents: null }), TODAY);
    const m = o.months[0];
    expect(m?.hotel).toBeNull();
    expect(m?.dailyCents).toBeNull();
    expect(m?.missing).toEqual(['hotel', 'daily']);
    expect(m?.perPersonCents).toBe(30_000);
    expect(o.months.every((x) => x.confidence !== 'good')).toBe(true);
    const facts = outlookFacts(o);
    expect(facts).not.toMatch(/daily costs \d/);
    expect(facts).toContain('Daily costs are NOT included');
    expect(facts).toContain('Hotel is NOT included');
  });

  it('visa-required: months starting within the lead time are marked and ranked last', () => {
    const months = WINDOW.map((m, i) => month(m, 20, 60_000 - i * 1_000));
    const rule = buildOutlook(
      input({ visa: { type: 'visa_required', typicalProcessingDays: 45 } }, months),
      TODAY,
    );
    // 1 Jan is 4 days away, 1 Feb 35: both < 45. 1 Mar is 63 days away.
    const late = rule.months.filter((m) => m.visaLead?.ok === false).map((m) => m.month);
    expect(late).toEqual(['2027-01', '2027-02']);
    const ranks = Object.fromEntries(rule.months.map((m) => [m.month, m.rank]));
    expect(ranks['2027-01']).toBe(12);
    expect(ranks['2027-02']).toBe(11);
    expect(ranks['2027-12']).toBe(1);
    expect(rule.visa).toEqual({ type: 'visa_required', leadDays: 45, basis: 'rule' });

    const def = buildOutlook(
      input({ visa: { type: 'visa_required', typicalProcessingDays: null } }, months),
      TODAY,
    );
    expect(def.months.filter((m) => m.visaLead?.ok === false).map((m) => m.month)).toEqual([
      '2027-01',
      '2027-02',
    ]);
    expect(def.visa).toEqual({ type: 'visa_required', leadDays: 60, basis: 'default' });
    const free = buildOutlook(input(), TODAY);
    expect(free.months.every((m) => m.visaLead === null)).toBe(true);
  });

  it('marks months with a published rest span', () => {
    const o = buildOutlook(
      input({
        holidays: [
          {
            id: 'h1',
            kind: 'novruz',
            name: 'Novruz',
            factsName: 'Novruz',
            restStart: '2027-03-20',
            restEnd: '2027-03-24',
            days: 5,
          },
        ],
      }),
      TODAY,
    );
    expect(o.months.find((m) => m.month === '2027-03')?.holidays).toEqual([
      {
        id: 'h1',
        kind: 'novruz',
        name: 'Novruz',
        factsName: 'Novruz',
        start: '2027-03-20',
        end: '2027-03-24',
        days: 5,
      },
    ]);
    expect(o.months.filter((m) => m.holidays.length)).toHaveLength(1);
  });

  it('ignores past days in the current month', () => {
    const fares = [
      { date: '2027-03-01', cents: 1_000 },
      { date: '2027-03-20', cents: 50_000 },
    ];
    const o = buildOutlook(
      input({}, [{ month: '2027-03', failed: false, fares, hotel: null }]),
      '2027-03-05',
    );
    expect(o.months[0]?.pricedDays).toBe(1);
    expect(o.months[0]?.flight?.minCents).toBe(50_000);
  });
});

describe('grounding', () => {
  it('allowed numbers are exactly the numbers in the facts', () => {
    const o = buildOutlook(input(), TODAY);
    const allowed = allowedNumbers(o);
    expect(allowed.has('2027')).toBe(true);
    expect(allowed.has('460')).toBe(true); // Jan typical 300 + hotel 100 + daily 160
    expect(allowed.has('99999')).toBe(false);
  });
  it('numbersIn strips thousands separators', () => {
    expect(numbersIn('~1 420 ₼ və 1,420 və 1.420 — 3 gün')).toEqual(['1420', '1420', '1420', '3']);
  });
  it('route usual price needs 20 checks from 5 dates', () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({
      priceCents: 10_000 + i * 100,
      departDate: `2027-01-0${(i % 5) + 1}`,
    }));
    expect(routeUsualCents(rows)).toBe(10_950);
    expect(routeUsualCents(rows.slice(1))).toBeNull();
    expect(routeUsualCents(rows.map((r) => ({ ...r, departDate: '2027-01-01' })))).toBeNull();
  });
});
