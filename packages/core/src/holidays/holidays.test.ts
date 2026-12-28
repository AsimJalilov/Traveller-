import { describe, expect, it } from 'vitest';
import { MockVisaDataProvider, type VisaRuleRecord } from '../providers/visa-data';
import type { FlightProvider, HotelProvider } from '../travel/providers';
import {
  VISA_LEAD_DAYS_DEFAULT,
  HolidaySpanError,
  dateFitsYear,
  dueHolidayReminder,
  holidayDealStatus,
  parseVisaLeadDays,
  pickHolidayTrips,
  restSpan,
  searchFilterForChip,
  searchHolidayTrips,
  upcomingHolidays,
  validateHolidayPeriod,
  visaGroupOf,
  visaLeadCheck,
  type HolidayPeriodDraft,
  type HolidayReminderLogRow,
} from './holidays';

// TEST DATA ONLY: made-up dates, not real holidays. 2030-03-07 is a Thursday.
const THU = '2030-03-07';
const FRI = '2030-03-08';
const SAT = '2030-03-09';
const SUN = '2030-03-10';
const MON = '2030-03-11';
const TUE = '2030-03-12';

describe('restSpan (AC1)', () => {
  it('extends a Thu–Fri holiday over the weekend: Thu → Sun, 4 days', () => {
    const s = restSpan({
      holidayDates: [THU, FRI],
      transferredRestDates: [],
      workingSaturdays: [],
    });
    expect(s.start).toBe(THU);
    expect(s.end).toBe(SUN);
    expect(s.days.map((d) => d.type)).toEqual(['holiday', 'holiday', 'weekend', 'weekend']);
  });

  it('a transferred Monday makes it Thu → Mon', () => {
    const s = restSpan({
      holidayDates: [THU, FRI],
      transferredRestDates: [MON],
      workingSaturdays: [],
    });
    expect([s.start, s.end, s.days.length]).toEqual([THU, MON, 5]);
    expect(s.days[4]).toEqual({ date: MON, type: 'transferred' });
  });

  it('a working Saturday stops the extension', () => {
    const s = restSpan({
      holidayDates: [THU, FRI],
      transferredRestDates: [],
      workingSaturdays: [SAT],
    });
    expect([s.start, s.end]).toEqual([THU, FRI]);
  });

  it('extends backwards over a joining weekend (holiday on Monday)', () => {
    const s = restSpan({ holidayDates: [MON], transferredRestDates: [], workingSaturdays: [] });
    expect([s.start, s.end, s.days.length]).toEqual([SAT, MON, 3]);
  });

  it('non-contiguous input gives span_gap with the first working day', () => {
    expect(() =>
      restSpan({ holidayDates: [THU, TUE], transferredRestDates: [], workingSaturdays: [] }),
    ).toThrow(HolidaySpanError);
    try {
      restSpan({ holidayDates: [THU, TUE], transferredRestDates: [], workingSaturdays: [] });
    } catch (e) {
      expect((e as HolidaySpanError).code).toBe('span_gap');
      expect((e as HolidaySpanError).date).toBe(FRI);
    }
  });

  it('a working Saturday inside the run is a gap', () => {
    expect(() =>
      restSpan({ holidayDates: [FRI, SUN], transferredRestDates: [], workingSaturdays: [SAT] }),
    ).toThrow('span_gap');
  });

  it('rejects empty and over-14-day spans', () => {
    expect(() =>
      restSpan({ holidayDates: [], transferredRestDates: [], workingSaturdays: [] }),
    ).toThrow('span_empty');
    const days = Array.from({ length: 15 }, (_, i) => `2030-04-${String(i + 1).padStart(2, '0')}`);
    expect(() =>
      restSpan({ holidayDates: days, transferredRestDates: [], workingSaturdays: [] }),
    ).toThrow('span_too_long');
  });
});

const hosts = [{ host: 'www.example.gov.az', sourceKind: 'national_mfa' as const }];
const draft = (over: Partial<HolidayPeriodDraft> = {}): HolidayPeriodDraft => ({
  countryCode: 'AZ',
  year: 2030,
  names: { az: 'Test', en: 'Test', ru: 'Тест', tr: 'Test' },
  holidayDates: [THU, FRI],
  transferredRestDates: [],
  workingSaturdays: [],
  sourceUrls: ['https://www.example.gov.az/decision'],
  ...over,
});
const codes = (p: HolidayPeriodDraft, published = []) =>
  validateHolidayPeriod(p, hosts, published).map((i) => i.code);

describe('validateHolidayPeriod (AC2)', () => {
  it('accepts a valid period', () => expect(codes(draft())).toEqual([]));
  it('rejects a missing language name', () => {
    const issues = validateHolidayPeriod(
      draft({ names: { az: 'A', en: '', ru: 'R', tr: ' ' } }),
      hosts,
    );
    expect(issues[0]).toEqual({ code: 'names_missing', locales: ['en', 'tr'] });
  });
  it('rejects no source', () => expect(codes(draft({ sourceUrls: [] }))).toEqual(['no_source']));
  it('rejects a non-allowlisted or non-https host', () => {
    expect(codes(draft({ sourceUrls: ['https://news.example.com/x'] }))).toEqual([
      'source_not_allowed',
    ]);
    expect(codes(draft({ sourceUrls: ['http://www.example.gov.az/decision'] }))).toEqual([
      'source_not_allowed',
    ]);
  });
  it('rejects dates outside the year (a New Year run may start on 31 December)', () => {
    expect(codes(draft({ year: 2031 }))).toEqual(['dates_wrong_year']);
    expect(dateFitsYear('2029-12-31', 2030)).toBe(true);
    expect(dateFitsYear('2031-01-02', 2030)).toBe(true);
    expect(dateFitsYear('2029-06-01', 2030)).toBe(false);
  });
  it('rejects a span over 14 days and a gap', () => {
    const days = Array.from({ length: 15 }, (_, i) => `2030-04-${String(i + 1).padStart(2, '0')}`);
    expect(codes(draft({ holidayDates: days }))).toEqual(['span_too_long']);
    expect(validateHolidayPeriod(draft({ holidayDates: [THU, TUE] }), hosts)).toEqual([
      { code: 'span_gap', date: FRI },
    ]);
  });
  it('rejects an overlap with another published period of the same country', () => {
    const other = { id: 'p2', countryCode: 'AZ', restStart: SUN, restEnd: MON };
    expect(validateHolidayPeriod(draft(), hosts, [other]).map((i) => i.code)).toEqual(['overlap']);
    expect(validateHolidayPeriod(draft({ id: 'p2' }), hosts, [other])).toEqual([]);
    expect(validateHolidayPeriod(draft(), hosts, [{ ...other, countryCode: 'UZ' }])).toEqual([]);
  });
});

describe('lists and eligibility', () => {
  const p = (restStart: string, restEnd: string, status = 'published') => ({
    restStart,
    restEnd,
    status,
  });
  it('upcomingHolidays: published, not over, sorted, within 12 months', () => {
    const list = upcomingHolidays(
      [
        p('2030-05-01', '2030-05-03'),
        p('2030-03-07', '2030-03-10'),
        p('2030-02-01', '2030-02-02'),
        p('2030-04-01', '2030-04-03', 'draft'),
        p('2031-06-01', '2031-06-03'),
      ],
      '2030-03-08',
    );
    expect(list.map((x) => x.restStart)).toEqual(['2030-03-07', '2030-05-01']);
  });
  it('holidayDealStatus (AC8)', () => {
    const today = '2030-01-10';
    expect(holidayDealStatus({ restStart: '2030-03-07', restEnd: '2030-03-10' }, today)).toBe('ok');
    expect(holidayDealStatus({ restStart: '2030-03-09', restEnd: '2030-03-10' }, today)).toBe(
      'short',
    );
    expect(holidayDealStatus({ restStart: '2031-01-01', restEnd: '2031-01-04' }, today)).toBe(
      'beyond',
    );
    expect(holidayDealStatus({ restStart: '2030-01-09', restEnd: '2030-01-12' }, today)).toBe(
      'ongoing',
    );
    expect(holidayDealStatus({ restStart: '2030-01-01', restEnd: '2030-01-02' }, today)).toBe(
      'past',
    );
  });
});

describe('visaLeadCheck (AC6a)', () => {
  const today = '2030-01-01';
  it('rule basis: 20 processing days, 30 days away → ok; 15 days away → tight', () => {
    expect(visaLeadCheck('visa_required', 20, '2030-01-31', today, 45)).toEqual({
      ok: true,
      daysLeft: 30,
      basis: 'rule',
      typicalProcessingDays: 20,
    });
    expect(visaLeadCheck('visa_required', 20, '2030-01-16', today, 45)?.ok).toBe(false);
  });
  it('default basis uses the 60-day buffer and carries no processing figure', () => {
    const lead = visaLeadCheck('visa_required', null, '2030-01-31', today, VISA_LEAD_DAYS_DEFAULT);
    expect(lead).toEqual({
      ok: false,
      daysLeft: 30,
      basis: 'default',
      typicalProcessingDays: null,
    });
    // 59 days left: still tight with the 60-day buffer; 60 days left: OK.
    expect(visaLeadCheck('visa_required', null, '2030-03-01', today)?.ok).toBe(false);
    expect(visaLeadCheck('visa_required', null, '2030-03-02', today)?.ok).toBe(true);
  });
  it('only visa-required trips get a check', () => {
    expect(visaLeadCheck('evisa', 20, '2030-01-31', today)).toBeNull();
    expect(visaLeadCheck('visa_free', null, '2030-01-31', today)).toBeNull();
  });
  it('VISA_LEAD_DAYS_DEFAULT parsing', () => {
    expect(VISA_LEAD_DAYS_DEFAULT).toBe(60);
    expect(parseVisaLeadDays(undefined)).toBe(60);
    expect(parseVisaLeadDays('45')).toBe(45);
    expect(parseVisaLeadDays('0')).toBe(60);
    expect(parseVisaLeadDays('abc')).toBe(60);
  });
});

const rule = (
  destinationCode: string,
  type: VisaRuleRecord['type'],
  extra: Partial<VisaRuleRecord> = {},
): VisaRuleRecord => ({
  passportCountryCode: 'AZ',
  destinationCode,
  type,
  maxStayDays: 90,
  notes: null,
  evisaUrl: null,
  altEntry: null,
  sourceUrl: 'https://example.com',
  lastVerifiedAt: new Date('2029-12-01'),
  verifiedBy: 'test',
  ...extra,
});

// Price per destination airport (USD cents).
const PRICES: Record<string, number> = {
  TBS: 10_000,
  IST: 12_000,
  DXB: 30_000,
  MLE: 25_000,
  DOH: 20_000,
  CMB: 22_000,
  LHR: 40_000,
  CDG: 35_000,
  JFK: 90_000,
  FCO: 33_000,
  BKK: 50_000,
};
function flights(): FlightProvider & { calls: { departDate: string; returnDate: string }[] } {
  const calls: { departDate: string; returnDate: string }[] = [];
  return {
    name: 'fixed',
    calls,
    cheapestByDay: async () => [],
    async cheapestRoundTrip(q) {
      calls.push({ departDate: q.departDate, returnDate: q.returnDate });
      const price = PRICES[q.destination];
      if (price === undefined) return null;
      return {
        provider: 'fixed',
        origin: q.origin,
        destination: q.destination,
        departDate: q.departDate,
        returnDate: q.returnDate,
        pricePerPersonCents: price,
        currency: q.currency,
        transfers: 0,
        airline: 'J2',
        bookingUrl: 'https://partner.example/f',
      };
    },
  };
}

const hotels: HotelProvider = {
  name: 'fixed',
  async stays(q) {
    const h = await hotels.cheapestStay(q);
    return h ? [h] : [];
  },
  async cheapestStay(q) {
    return {
      provider: 'fixed',
      name: 'Hotel',
      stars: 2,
      totalCents: 5_000,
      currency: q.currency,
      bookingUrl: 'https://partner.example/h',
    };
  },
};

const airports = {
  GE: 'TBS',
  TR: 'IST',
  AE: 'DXB',
  MV: 'MLE',
  QA: 'DOH',
  LK: 'CMB',
  GB: 'LHR',
  FR: 'CDG',
  US: 'JFK',
  IT: 'FCO',
  TH: 'BKK',
};

describe('searchHolidayTrips + pickHolidayTrips (AC6)', () => {
  const visa = new MockVisaDataProvider([
    rule('GE', 'visa_free'),
    rule('TR', 'visa_free'),
    rule('TH', 'visa_free', { maxStayDays: 2 }), // dropped: 4-day stay
    rule('AE', 'visa_on_arrival'),
    rule('MV', 'visa_on_arrival'),
    rule('QA', 'evisa'),
    rule('LK', 'eta'),
    rule('GB', 'visa_required', { typicalProcessingDays: 30 }),
    rule('FR', 'visa_required', { typicalProcessingDays: 90 }),
    rule('US', 'visa_required'),
    rule('IT', 'visa_required', { typicalProcessingDays: 10 }),
  ]);
  const period = { restStart: THU, restEnd: SUN };

  it('groups every visa type, departs restStart and returns restEnd', async () => {
    const f = flights();
    const r = await searchHolidayTrips(
      'AZ',
      { origin: 'GYD', period },
      { visa, flights: f, hotels, airports },
    );
    expect(f.calls.every((c) => c.departDate === THU && c.returnDate === SUN)).toBe(true);
    expect(r.groups.free.map((o) => o.destinationCode)).toEqual(['GE', 'TR']);
    expect(r.counts).toEqual({ free: 2, easy: 4, required: 4 });
    expect(r.groups.easy.every((o) => visaGroupOf(o.visa.type) === 'easy')).toBe(true);

    const today = '2030-02-20'; // 15 days before THU
    const all = pickHolidayTrips(r, 'all', { today, defaultLeadDays: VISA_LEAD_DAYS_DEFAULT });
    expect(all).toHaveLength(6);
    const free = pickHolidayTrips(r, 'free', { today });
    expect(free.every((o) => o.visa.type === 'visa_free')).toBe(true);
    const easy = pickHolidayTrips(r, 'easy', { today });
    expect(easy).toHaveLength(3);
    expect(easy.every((o) => ['visa_on_arrival', 'evisa', 'eta'].includes(o.visa.type))).toBe(true);
    const required = pickHolidayTrips(r, 'required', {
      today,
      defaultLeadDays: VISA_LEAD_DAYS_DEFAULT,
    });
    expect(required).toHaveLength(3);
    expect(required.every((o) => o.visa.type === 'visa_required')).toBe(true);
    // IT (10 days, ok) first; then tight ones by total: FR (350 $), GB (400 $ total).
    expect(required[0]?.destinationCode).toBe('IT');
    expect(required[0]?.lead?.ok).toBe(true);
    expect(required.slice(1).every((o) => o.lead?.ok === false)).toBe(true);
    // Totals ascending among "time ok" cards.
    const totals = all.filter((o) => o.lead?.ok !== false).map((o) => o.totalCents);
    expect([...totals].sort((a, b) => a - b)).toEqual(totals);
  });

  it('maps chips to the budget-search filter for "See more"', () => {
    expect(searchFilterForChip('free')).toBe('visa_free');
    expect(searchFilterForChip('easy')).toBe('easy');
    expect(searchFilterForChip('required')).toBe('all');
    expect(searchFilterForChip('all')).toBe('all');
  });
});

describe('dueHolidayReminder (AC13–14)', () => {
  const restStart = '2030-06-20';
  const at = (day: string, hour = 10) =>
    new Date(`${day}T${String(hour - 4).padStart(2, '0')}:00:00Z`); // Baku = UTC+4
  const days = (n: number) => {
    const d = new Date(`${restStart}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
  };
  const period = (publishedDaysBefore: number, spanChangedAt: Date | null = null) => ({
    restStart,
    restEnd: '2030-06-23',
    publishedAt: at(days(publishedDaysBefore), 12),
    spanChangedAt,
  });
  const run = (p: ReturnType<typeof period>, fromDaysBefore: number) => {
    const log: HolidayReminderLogRow[] = [];
    const sent: { step: string; day: string }[] = [];
    for (let d = fromDaysBefore; d >= 0; d--)
      for (const h of [9, 10, 11]) {
        const now = at(days(d), h);
        const step = dueHolidayReminder(p, log, now);
        if (step) {
          log.push({ step, restStart: p.restStart, sentAt: now });
          sent.push({ step, day: days(d) });
        }
      }
    return sent;
  };

  it('published 10 weeks ahead: one 8-week and one 6-week message, at 10:00, nothing more', () => {
    const sent = run(period(70), 70);
    expect(sent).toEqual([
      { step: '8', day: days(56) },
      { step: '6', day: days(42) },
    ]);
    expect(dueHolidayReminder(period(70), [], at(days(56), 9))).toBeNull();
  });
  it('published 7 weeks ahead: only the 6-week message', () => {
    expect(run(period(49), 49).map((s) => s.step)).toEqual(['6']);
  });
  it('published 4 weeks ahead: one late message', () => {
    expect(run(period(28), 28)).toEqual([{ step: 'late', day: days(28) }]);
  });
  it('published 2 weeks ahead: none', () => expect(run(period(14), 14)).toEqual([]));
  it('span edited after a send: one changed message, only for users who got one', () => {
    const changedAt = at(days(50), 12);
    const p = { ...period(70, changedAt), restStart };
    const oldLog = [{ step: '8', restStart: '2030-06-27', sentAt: at(days(56)) }];
    expect(dueHolidayReminder(p, oldLog, at(days(50), 13))).toBe('changed');
    expect(
      dueHolidayReminder(
        p,
        [...oldLog, { step: 'changed', restStart, sentAt: at(days(50)) }],
        at(days(49)),
      ),
    ).toBeNull();
    // Nobody messaged yet → no "changed" (the normal 8-week step instead).
    expect(dueHolidayReminder(p, [], at(days(50), 13))).toBe('8');
  });
  it('drafts (never published) get nothing', () => {
    expect(dueHolidayReminder({ ...period(70), publishedAt: null }, [], at(days(56)))).toBeNull();
  });
});
