import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  addDays,
  holidayTripsCacheKey,
  type Cache,
  type HolidayPeriodInput,
  type HolidayTripsResult,
  type NotificationMessage,
  type Notifier,
  type Recipient,
  type TripOption,
} from '@travelapp/core';
import { createPrismaClient, holidayRepo } from '@travelapp/db';
import { runHolidayReminders } from './holidays';

const hasDb = !!process.env.DATABASE_URL;

class Recorder implements Notifier {
  readonly channel = 'email' as const;
  readonly name = 'recorder';
  sent: { to: string | null; m: NotificationMessage }[] = [];
  canReach(r: Recipient) {
    return !!r.email;
  }
  async send(r: Recipient, m: NotificationMessage) {
    this.sent.push({ to: r.email, m });
  }
}

class MapCache implements Cache {
  constructor(
    private readonly data = new Map<string, unknown>(),
    private readonly fail = false,
  ) {}
  async get<T>(key: string): Promise<T | undefined> {
    if (this.fail) throw new Error('redis down');
    return this.data.get(key) as T | undefined;
  }
  async set(key: string, value: unknown) {
    this.data.set(key, value);
  }
}

/** 10:00 Asia/Baku (06:00 UTC) on a day; `utcHour` 5 = 09:00 Baku. */
const at = (day: string, utcHour = 6) =>
  new Date(`${day}T${String(utcHour).padStart(2, '0')}:00:00Z`);

// TEST DATA: made-up rest days far in the future (2092–2093), not real holidays.
const input = (day: string, kind: HolidayPeriodInput['kind'] = 'novruz'): HolidayPeriodInput => ({
  kind,
  year: Number(day.slice(0, 4)),
  lunar: false,
  nameAz: 'Test bayramı',
  nameEn: 'Test holiday',
  nameRu: 'Тест',
  nameTr: 'Test bayramı',
  holidayDates: [day],
  transferredRestDates: [],
  workingSaturdays: [],
  sourceUrls: ['https://www.gov.uk/test-holiday-source'],
  adminNote: '',
});

const trip = (code: string, type: TripOption['visa']['type'], total: number, days?: number) =>
  ({
    destinationCode: code,
    airport: code,
    visa: {
      type,
      maxStayDays: null,
      lastVerifiedAt: new Date(0),
      sourceUrl: '',
      typicalProcessingDays: days ?? null,
    },
    departDate: '2092-06-18',
    returnDate: '2092-06-18',
    nights: 0,
    flight: {} as TripOption['flight'],
    hotel: {} as TripOption['hotel'],
    flightTotalCents: total,
    hotelTotalCents: 0,
    totalCents: total,
    perPersonCents: total,
    withinBudget: true,
    exceedsMaxStay: false,
  }) as TripOption;

describe.skipIf(!hasDb)('holiday-reminders (integration, fake clock, AC13–15)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const ids: string[] = [];
  const stamp = Date.now();
  let admin = { userId: '', name: 'Test admin' };
  const cleanup = () => db.holidayPeriod.deleteMany({ where: { year: { in: [2092, 2093] } } });

  const user = async (tag: string, kinds: string[] = []) => {
    const u = await db.user.create({
      data: { email: `hol-worker-${tag}-${stamp}@example.test`, locale: 'az' },
    });
    ids.push(u.id);
    await holidayRepo.setReminderPref(db, u.id, { enabled: true, kinds });
    return u;
  };
  const period = async (day: string, publishedAt: Date, kind?: HolidayPeriodInput['kind']) => {
    const r = await holidayRepo.savePeriod(db, input(day, kind), { id: null, verifier: admin });
    if (!r.ok) throw new Error('save failed');
    expect(await holidayRepo.publishPeriod(db, r.id, admin, publishedAt)).toEqual({ ok: true });
    return r.id;
  };
  const run = (rec: Recorder, now: Date, only: string[], cache?: Cache) =>
    runHolidayReminders({
      db,
      notifiers: [rec],
      siteUrl: 'https://travel.example',
      now,
      cache,
      batchSize: 2,
      defaultLeadDays: 60,
      onlyUserIds: new Set(only),
    });

  beforeAll(async () => {
    await cleanup();
    const a = await db.user.create({ data: { email: `hol-admin-${stamp}@example.test` } });
    ids.push(a.id);
    admin = { userId: a.id, name: 'Test admin' };
  });
  afterAll(async () => {
    await cleanup();
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });

  it('off by default: a user without the switch gets nothing', async () => {
    const day = '2092-06-18';
    const id = await period(day, at(addDays(day, -70)));
    const u = await db.user.create({ data: { email: `hol-worker-off-${stamp}@example.test` } });
    ids.push(u.id);
    const rec = new Recorder();
    await run(rec, at(addDays(day, -56)), [u.id]);
    expect(rec.sent).toHaveLength(0);
    await db.holidayPeriod.delete({ where: { id } });
  });

  it('published 10 weeks ahead: one 8-week and one 6-week message at 10:00, never twice (AC13)', async () => {
    const day = '2092-06-18';
    const id = await period(day, at(addDays(day, -70)));
    const u = await user('ten');
    const rec = new Recorder();
    await run(rec, at(addDays(day, -57)), [u.id]);
    expect(rec.sent).toHaveLength(0);
    // 09:00 Baku on the 8-week day: too early.
    await run(rec, at(addDays(day, -56), 5), [u.id]);
    expect(rec.sent).toHaveLength(0);
    await run(rec, at(addDays(day, -56)), [u.id]);
    expect(rec.sent).toHaveLength(1);
    expect(rec.sent[0]?.m.text).toContain('8 həftə');
    expect(rec.sent[0]?.m.url).toBe(`https://travel.example/az/holidays/${id}`);
    await run(rec, at(addDays(day, -56), 9), [u.id]);
    await run(rec, at(addDays(day, -50)), [u.id]);
    expect(rec.sent).toHaveLength(1);
    await run(rec, at(addDays(day, -42)), [u.id]);
    expect(rec.sent).toHaveLength(2);
    expect(rec.sent[1]?.m.text).toContain('6 həftə');
    await run(rec, at(addDays(day, -42), 10), [u.id]);
    await run(rec, at(addDays(day, -30)), [u.id]);
    expect(rec.sent).toHaveLength(2);
    await db.holidayPeriod.delete({ where: { id } });
  });

  it('7 weeks ahead → only the 6-week message; 4 weeks → one late; 2 weeks → none (AC14)', async () => {
    const seven = '2092-06-18';
    const id7 = await period(seven, at(addDays(seven, -49)));
    const u = await user('late');
    const rec = new Recorder();
    for (const d of [-49, -45, -42, -41, -30]) await run(rec, at(addDays(seven, d)), [u.id]);
    expect(rec.sent.map((s) => s.m.text.includes('6 həftə'))).toEqual([true]);
    await db.holidayPeriod.delete({ where: { id: id7 } });

    const four = '2092-09-17';
    const id4 = await period(four, at(addDays(four, -28)));
    const rec4 = new Recorder();
    for (const d of [-28, -27, -22]) await run(rec4, at(addDays(four, d)), [u.id]);
    expect(rec4.sent).toHaveLength(1);
    expect(rec4.sent[0]?.m.text).toContain('Yeni elan olundu');
    await db.holidayPeriod.delete({ where: { id: id4 } });

    const two = '2093-03-18';
    const id2 = await period(two, at(addDays(two, -14)));
    const rec2 = new Recorder();
    for (const d of [-14, -10, -1]) await run(rec2, at(addDays(two, d)), [u.id]);
    expect(rec2.sent).toHaveLength(0);
    await db.holidayPeriod.delete({ where: { id: id2 } });
  });

  it('span edited after a send: one "changed" message, only to users who got one (AC14)', async () => {
    const day = '2092-06-18';
    const id = await period(day, at(addDays(day, -70)));
    const got = await user('changed-got');
    const rec = new Recorder();
    await run(rec, at(addDays(day, -56)), [got.id]);
    expect(rec.sent).toHaveLength(1);
    const late = await user('changed-new');
    // Move the span one day later (the next day becomes a transferred rest day).
    const edit = await holidayRepo.savePeriod(
      db,
      { ...input(day), transferredRestDates: [addDays(day, 1)] },
      { id, verifier: admin, now: at(addDays(day, -55)) },
    );
    expect(edit).toMatchObject({ ok: true, spanChanged: true });
    // Same start: no "changed" (the log's restStart equals the span start). Move the start.
    await holidayRepo.savePeriod(
      db,
      { ...input(addDays(day, 1)) },
      { id, verifier: admin, now: at(addDays(day, -55)) },
    );
    const rec2 = new Recorder();
    await run(rec2, at(addDays(day, -54)), [got.id, late.id]);
    await run(rec2, at(addDays(day, -53)), [got.id, late.id]);
    const changed = rec2.sent.filter((x) => x.m.text.includes('tarixləri dəyişdi'));
    expect(changed).toHaveLength(1);
    expect(changed[0]?.to).toContain('changed-got');
    // The newcomer only gets the normal 8-week message for the new dates.
    expect(rec2.sent.filter((x) => x.to?.includes('changed-new'))).toHaveLength(1);
    await db.holidayPeriod.delete({ where: { id } });
  });

  it('kind filter; cached deals with visa words, lead-failing visa-required left out; no cache → no prices (AC15)', async () => {
    const day = '2092-06-18';
    const id = await period(day, at(addDays(day, -70)), 'novruz');
    const ramazanOnly = await user('ramazan', ['ramazan']);
    const all = await user('all');
    const result: HolidayTripsResult = {
      origin: 'GYD',
      currency: 'AZN',
      restStart: day,
      restEnd: day,
      groups: {
        free: [trip('GE', 'visa_free', 30_000)],
        easy: [trip('EG', 'evisa', 50_000)],
        // 56 days left: 20-day rule → ok; 90-day rule → too late, left out.
        required: [
          trip('GB', 'visa_required', 40_000, 90),
          trip('US', 'visa_required', 45_000, 20),
        ],
      },
      counts: { free: 1, easy: 1, required: 2 },
      checked: 4,
      failed: [],
    };
    const key = holidayTripsCacheKey({
      origin: 'GYD',
      passport: 'AZ',
      currency: 'AZN',
      periodId: id,
      restStart: day,
    });
    const rec = new Recorder();
    await run(
      rec,
      at(addDays(day, -56)),
      [ramazanOnly.id, all.id],
      new MapCache(new Map([[key, result]])),
    );
    expect(rec.sent).toHaveLength(1);
    const text = rec.sent[0]?.m.text ?? '';
    expect(rec.sent[0]?.to).toContain('-all-');
    expect(text).toContain('Vizasız');
    expect(text).toContain('Viza tələb olunur');
    expect(text).not.toMatch(/Böyük Britaniya|Birləşmiş Krallıq/);
    expect(text.match(/-dən/g)).toHaveLength(3);

    // Redis failing: the 6-week message still goes, without prices.
    await run(rec, at(addDays(day, -42)), [all.id], new MapCache(new Map(), true));
    expect(rec.sent).toHaveLength(2);
    expect(rec.sent[1]?.m.text).toContain('6 həftə');
    expect(rec.sent[1]?.m.text).not.toContain('-dən');
    await db.holidayPeriod.delete({ where: { id } });
  });
});
