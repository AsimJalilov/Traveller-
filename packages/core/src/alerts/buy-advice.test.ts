import { describe, expect, it } from 'vitest';
import {
  ADVICE_WINDOW,
  adviceDepartDate,
  adviceForAlert,
  adviceWindow,
  buyAdvice,
  routeLateRise,
  shouldNotifyBuyAdvice,
  type AdviceCheck,
  type RouteSnapshot,
} from './buy-advice';

const NOW = new Date('2026-12-26T12:00:00Z');
const TODAY = '2026-12-26';
const addDays = (iso: string, n: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Prices oldest first, one check every `hours` ending at NOW. */
function checks(prices: (number | null)[], hours = 12, departDate: string | null = null) {
  return prices.map((p, i): AdviceCheck => ({
    priceCents: p,
    capturedAt: new Date(NOW.getTime() - (prices.length - 1 - i) * hours * 3_600_000),
    departDate,
  }));
}

const advise = (
  prices: (number | null)[],
  days: number,
  opts: { route?: number; hours?: number } = {},
) =>
  buyAdvice({
    checks: checks(prices, opts.hours),
    departDate: addDays(TODAY, days),
    today: TODAY,
    routeLateRise: opts.route ? { percent: opts.route } : null,
  });

describe('buyAdvice — not enough data', () => {
  it('4 prices → unknown with fewChecks 4', () => {
    const a = advise([100, 100, 100, 100], 40);
    expect(a?.state).toBe('unknown');
    expect(a?.reasons).toEqual([{ code: 'fewChecks', params: { n: 4, days: 1 } }]);
    expect(a?.percentVsUsual).toBeNull();
    expect(a?.points).toBe(4);
  });

  it('5 prices within 30 h → unknown (span under 48 h)', () => {
    const a = advise([100, 100, 100, 100, 100], 40, { hours: 7.5 });
    expect(a?.state).toBe('unknown');
    expect(a?.reasons[0]).toEqual({ code: 'fewChecks', params: { n: 5, days: 1 } });
  });

  it('3 checks with 6 h checks: about 2 days to wait', () => {
    expect(advise([100, 100, 100], 40, { hours: 6 })?.reasons[0]).toEqual({
      code: 'fewChecks',
      params: { n: 3, days: 2 },
    });
  });

  it('all checks without a price → unknown / noPrices', () => {
    const a = advise([null, null, null], 40);
    expect(a?.state).toBe('unknown');
    expect(a?.reasons).toEqual([{ code: 'noPrices', params: {} }]);
    expect(a?.points).toBe(0);
  });

  it('null prices are ignored when counting', () => {
    expect(advise([100, null, 100, null, 100, 100], 40)?.state).toBe('unknown');
  });

  it('departure in the past → no advice', () => {
    expect(advise([100, 100, 100, 100, 100, 100], -1)).toBeNull();
  });

  it('departure today still gives advice', () => {
    expect(advise([100, 100, 100, 100, 100, 100], 0)?.daysToDeparture).toBe(0);
  });
});

describe('buyAdvice — buy', () => {
  it('latest 12 % below the median → buy / belowUsual 12', () => {
    const a = advise([100, 100, 100, 100, 100, 88], 40);
    expect(a?.state).toBe('buy');
    expect(a?.reasons[0]).toEqual({ code: 'belowUsual', params: { pct: 12 } });
    expect(a?.percentVsUsual).toBe(-12);
    expect(a?.reasons.length).toBeLessThanOrEqual(3);
  });

  it('new lowest with pct −4 → buy / lowestSeen', () => {
    const a = advise([100, 98, 100, 102, 100, 96], 40);
    expect(a?.state).toBe('buy');
    expect(a?.reasons[0]).toEqual({ code: 'lowestSeen', params: { n: 6 } });
  });

  it('pct −4 but not the lowest, 40 days out, flat → normal', () => {
    const a = advise([100, 95, 100, 100, 100, 96], 40);
    expect(a?.state).toBe('normal');
    expect(a?.reasons[0]).toEqual({ code: 'nearUsual', params: { pct: 4, dir: 'below' } });
  });

  it('10 days out, pct +3 → buy / nearDeparture 10', () => {
    const a = advise([100, 100, 100, 100, 100, 103], 10);
    expect(a?.state).toBe('buy');
    expect(a?.reasons[0]).toEqual({ code: 'nearDeparture', params: { days: 10 } });
  });

  it('10 days out, pct +8, no route rule → normal', () => {
    const a = advise([100, 100, 100, 100, 100, 108], 10);
    expect(a?.state).toBe('normal');
    expect(a?.reasons.some((r) => r.code === 'routeRises')).toBe(false);
  });

  it('route rule supported, 18 days out, pct +8 → buy / routeRises', () => {
    const a = advise([100, 100, 100, 100, 100, 108], 18, { route: 15 });
    expect(a?.state).toBe('buy');
    expect(a?.reasons[0]).toEqual({ code: 'routeRises', params: { percent: 15 } });
  });

  it('route rule only within 21 days and up to +10 %', () => {
    expect(advise([100, 100, 100, 100, 100, 108], 25, { route: 15 })?.state).toBe('normal');
    expect(advise([100, 100, 100, 100, 100, 112], 18, { route: 15 })?.state).toBe('normal');
  });
});

describe('buyAdvice — wait and usual price', () => {
  it('40 days out, pct +15 → wait / aboveUsual 15 + daysLeft 40', () => {
    const a = advise([100, 100, 100, 100, 100, 115], 40);
    expect(a?.state).toBe('wait');
    expect(a?.reasons[0]).toEqual({ code: 'aboveUsual', params: { pct: 15 } });
    expect(a?.reasons[1]).toEqual({ code: 'daysLeft', params: { days: 40 } });
  });

  it('40 days out, last 3 falling → wait / falling', () => {
    // Earlier median 110, latest 104 (−5 %), last 3 (106,105,104) vs 3 before (115,114,116).
    const a = advise([100, 110, 110, 115, 114, 116, 106, 105, 104], 40);
    expect(a?.state).toBe('wait');
    expect(a?.reasons[0]).toEqual({ code: 'falling', params: {} });
    expect(a?.reasons[1]).toEqual({ code: 'daysLeft', params: { days: 40 } });
  });

  it('pct +15 but only 20 days out → not wait', () => {
    expect(advise([100, 100, 100, 100, 100, 115], 20)?.state).toBe('normal');
  });

  it('flat mock prices → normal, 0 %', () => {
    const a = advise([100, 100, 100, 100, 100, 100], 40);
    expect(a?.state).toBe('normal');
    expect(a?.reasons[0]).toEqual({ code: 'nearUsual', params: { pct: 0, dir: 'same' } });
    expect(a?.percentVsUsual).toBe(0);
  });

  it('normal with rising prices adds the rising fact', () => {
    const a = advise([100, 100, 100, 98, 97, 99, 103, 104, 105], 40);
    expect(a?.state).toBe('normal');
    expect(a?.reasons.map((r) => r.code)).toEqual(['nearUsual', 'rising', 'daysLeft']);
  });

  it('never more than 3 reasons and no duplicates', () => {
    const a = advise([120, 118, 125, 124, 126, 110, 105, 100, 90], 40, { route: 20 });
    expect(a?.reasons.length).toBeLessThanOrEqual(3);
    expect(new Set(a?.reasons.map((r) => r.code)).size).toBe(a?.reasons.length);
  });

  it('routeRises never appears without the route rule', () => {
    for (const days of [5, 15, 20, 40])
      for (const last of [80, 95, 100, 105, 115]) {
        const a = advise([100, 100, 100, 100, 100, last], days);
        expect(a?.reasons.some((r) => r.code === 'routeRises')).toBe(false);
      }
  });
});

describe('advice window and departure', () => {
  const snap = (daysAgo: number, price: number | null, currency = 'USD') => ({
    priceCents: price,
    currency,
    capturedAt: new Date(NOW.getTime() - daysAgo * 86_400_000),
    departDate: new Date('2027-02-10T00:00:00Z'),
  });

  it('keeps the alert-currency checks among the newest 30 within 30 days, oldest first', () => {
    const many = Array.from({ length: 40 }, (_, i) => snap(i * 0.5, 100 + i));
    const w = adviceWindow([...many, snap(31, 1), snap(1, 5, 'EUR')], 'USD', NOW);
    // The EUR check is one of the newest 30, so 29 USD checks remain.
    expect(w).toHaveLength(ADVICE_WINDOW.checks - 1);
    expect(w.at(-1)?.priceCents).toBe(100);
    expect(w.some((c) => c.priceCents === 1 || c.priceCents === 5)).toBe(false);
    expect(w[0]?.capturedAt.getTime()).toBeLessThan(w[1]?.capturedAt.getTime() ?? 0);
  });

  it('departure from the latest priced check, else the window start', () => {
    const c = checks([100, null], 12, '2027-01-05');
    expect(adviceDepartDate(c, '2027-01-01', '2027-01-10', TODAY)).toBe('2027-01-05');
    expect(adviceDepartDate([], '2027-01-01', '2027-01-10', TODAY)).toBe('2027-01-01');
    expect(adviceDepartDate([], '2026-12-20', '2027-01-10', TODAY)).toBe(TODAY);
  });

  it('adviceForAlert gives the same result from any input order', () => {
    const snaps = [100, 100, 100, 100, 100, 88].map((p, i) => snap(5 - i, p));
    const input = {
      currency: 'USD',
      departFrom: '2027-02-01',
      departTo: '2027-02-15',
      now: NOW,
      today: TODAY,
      routeLateRise: null,
    };
    const a = adviceForAlert({ ...input, snapshots: snaps });
    const b = adviceForAlert({ ...input, snapshots: [...snaps].reverse() });
    expect(a).toEqual(b);
    expect(a?.state).toBe('buy');
    expect(a?.daysToDeparture).toBe(46);
  });
});

describe('routeLateRise', () => {
  /** `count` checks spread over `dates` departure dates, `lead` days before departure. */
  function bucket(count: number, dates: number, lead: number, price: number): RouteSnapshot[] {
    return Array.from({ length: count }, (_, i) => {
      const depart = addDays('2027-03-01', i % dates);
      return {
        priceCents: price,
        departDate: depart,
        capturedAt: new Date(Date.parse(`${addDays(depart, -lead)}T10:00:00Z`)),
      };
    });
  }

  it('19 late checks → null', () => {
    expect(routeLateRise([...bucket(19, 5, 7, 115), ...bucket(20, 5, 45, 100)])).toBeNull();
  });

  it('20 + 20 checks from 5 + 5 dates, late median 15 % higher → { percent: 15 }', () => {
    expect(routeLateRise([...bucket(20, 5, 7, 115), ...bucket(20, 5, 45, 100)])).toEqual({
      percent: 15,
    });
  });

  it('8 % higher → null', () => {
    expect(routeLateRise([...bucket(20, 5, 7, 108), ...bucket(20, 5, 45, 100)])).toBeNull();
  });

  it('too few departure dates → null', () => {
    expect(routeLateRise([...bucket(20, 4, 7, 130), ...bucket(20, 5, 45, 100)])).toBeNull();
  });

  it('checks 15–29 and over 90 days out are ignored', () => {
    expect(
      routeLateRise([
        ...bucket(20, 5, 20, 130),
        ...bucket(20, 5, 120, 100),
        ...bucket(20, 5, 45, 100),
      ]),
    ).toBeNull();
  });
});

describe('shouldNotifyBuyAdvice', () => {
  const on = { notifyBuyAdvice: true, buyAdviceNotifiedAt: null };
  it('only when it turns to buy, the switch is on and nothing was sent yet', () => {
    expect(shouldNotifyBuyAdvice('normal', 'buy', on)).toBe(true);
    expect(shouldNotifyBuyAdvice(null, 'buy', on)).toBe(true);
    expect(shouldNotifyBuyAdvice('buy', 'buy', on)).toBe(false);
    expect(shouldNotifyBuyAdvice('normal', 'wait', on)).toBe(false);
    expect(shouldNotifyBuyAdvice('normal', 'buy', { ...on, notifyBuyAdvice: false })).toBe(false);
    expect(shouldNotifyBuyAdvice('wait', 'buy', { ...on, buyAdviceNotifiedAt: NOW })).toBe(false);
    expect(shouldNotifyBuyAdvice('normal', null, on)).toBe(false);
  });
});

describe('buyAdvice — edge cases (QA)', () => {
  it('exactly −10 % → buy; −9 % (not the lowest) → normal', () => {
    expect(advise([100, 100, 100, 100, 100, 90], 40)?.reasons[0]).toEqual({
      code: 'belowUsual',
      params: { pct: 10 },
    });
    expect(advise([100, 100, 89, 100, 100, 91], 40)?.state).toBe('normal');
  });

  it('exactly +10 % with 40 days → wait; +9 % → normal', () => {
    expect(advise([100, 100, 100, 100, 100, 110], 40)?.reasons[0]).toEqual({
      code: 'aboveUsual',
      params: { pct: 10 },
    });
    expect(advise([100, 100, 100, 100, 100, 109], 40)?.state).toBe('normal');
  });

  it('5 checks over 47.5 h → unknown; over 48 h → advice', () => {
    expect(advise([100, 100, 100, 100, 100], 40, { hours: 47.5 / 4 })?.state).toBe('unknown');
    expect(advise([100, 100, 100, 100, 100], 40, { hours: 12 })?.state).toBe('normal');
  });

  it('trip departing in 10 days with few checks every 4 days: no "look again" hint', () => {
    const a = buyAdvice({
      checks: checks([100, 100], 96),
      departDate: addDays(TODAY, 10),
      today: TODAY,
      routeLateRise: null,
      checkHours: 96,
    });
    expect(a?.reasons[0]).toEqual({ code: 'fewChecks', params: { n: 2, days: 0 } });
  });

  it('trip departing in 10 days at the usual price → buy / nearDeparture', () => {
    expect(advise([100, 100, 100, 100, 100, 100], 10)?.reasons[0]).toEqual({
      code: 'nearDeparture',
      params: { days: 10 },
    });
  });

  it('an older check whose cheapest day passed does not hide the advice while the window is open', () => {
    const c = checks([100], 12, '2026-12-24');
    expect(adviceDepartDate(c, '2026-12-20', '2027-01-10', TODAY)).toBe(TODAY);
    // Window closed: the past date stays, and no advice is shown.
    expect(adviceDepartDate(c, '2026-12-20', '2026-12-25', TODAY)).toBe('2026-12-24');
  });

  it('window: the newest 30 checks first, then the currency (30 vs 120 loaded rows agree)', () => {
    const snap = (i: number, currency: string) => ({
      priceCents: 100 + i,
      currency,
      capturedAt: new Date(NOW.getTime() - i * 3_600_000),
      departDate: null,
    });
    const all = Array.from({ length: 60 }, (_, i) => snap(i, i % 10 === 0 ? 'EUR' : 'USD'));
    const newest30 = all.slice(0, 30);
    expect(adviceWindow(all, 'USD', NOW)).toEqual(adviceWindow(newest30, 'USD', NOW));
    expect(adviceWindow(all, 'USD', NOW)).toHaveLength(27);
  });
});
