import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PLAN_MAX_ITEMS_PER_DAY } from '@travelapp/core';
import { createPrismaClient, exportUserData, tripRepo } from '@travelapp/db';

const hasDb = !!process.env.DATABASE_URL;

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({
  NextResponse: class extends Response {
    static override json(body: unknown, init?: { status?: number }) {
      return new this(JSON.stringify(body), { status: init?.status ?? 200 });
    }
  },
}));
vi.mock('@/lib/api', async () => {
  const { getPrisma } = await import('@travelapp/db');
  const { NextResponse } = await import('next/server');
  const json = (data: unknown, init?: { status?: number }) =>
    new NextResponse(JSON.stringify(data), { status: init?.status ?? 200 });
  return {
    apiJson: json,
    apiError: (code: string, status: number) => json({ error: code }, { status }),
    apiLocale: () => 'az',
    apiBody: async (req: Request) => {
      const b = (await req.json().catch(() => null)) as unknown;
      return b && typeof b === 'object' && !Array.isArray(b) ? b : null;
    },
    // Tests send `Bearer <userId>`.
    apiUser: async (req: Request) => {
      const id = req.headers.get('authorization')?.replace('Bearer ', '');
      const user = id ? await getPrisma().user.findUnique({ where: { id } }) : null;
      return user ?? json({ error: 'unauthorized' }, { status: 401 });
    },
  };
});
vi.mock('@/lib/rate-limit', () => ({
  clientIp: async () => '1.2.3.4',
  withinLimit: async () => true,
}));

interface ItemJson {
  id: string;
  day: number | null;
  title: string;
  startTime: string | null;
  mapsUrl: string;
  editedBy: string | null;
  canUp: boolean;
  canDown: boolean;
}
interface PlanJson {
  access: string;
  canEdit: boolean;
  days: { day: number; date: string; title: string; items: ItemJson[]; routeUrl: string | null }[];
  unplanned: ItemJson[];
  count: number;
}

describe.skipIf(!hasDb)('Gün-gün plan API (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const stamp = Date.now();
  const ids: string[] = [];
  let owner = '';
  let member = '';
  let outsider = '';
  let tripId = '';

  beforeAll(async () => {
    const mk = (n: string, displayName?: string) =>
      db.user.create({ data: { email: `dayplan-route-${n}-${stamp}@example.test`, displayName } });
    const [o, m, x] = await Promise.all([mk('o'), mk('m', 'Aysel'), mk('x')]);
    ids.push(o.id, m.id, x.id);
    owner = o.id;
    member = m.id;
    outsider = x.id;
    const trip = await db.trip.create({
      data: {
        userId: owner,
        destinationCode: 'GE',
        originAirport: 'GYD',
        startDate: new Date('2027-01-05T00:00:00Z'),
        endDate: new Date('2027-01-08T00:00:00Z'),
      },
    });
    tripId = trip.id;
    const ledger = await db.expenseLedger.create({
      data: { tripId, ownerId: owner, currency: 'AZN' },
    });
    await db.expenseParticipant.createMany({
      data: [
        { ledgerId: ledger.id, userId: owner, joinedVia: 'owner' },
        { ledgerId: ledger.id, userId: member, joinedVia: 'invite' },
      ],
    });
  });

  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });

  const ctx = () => ({ params: Promise.resolve({ id: tripId }) });
  const itemCtx = (itemId: string) => ({ params: Promise.resolve({ id: tripId, itemId }) });
  const req = (method: string, as: string | null, body?: unknown) =>
    new Request(`https://x.test/api/v1/trips/${tripId}/plan`, {
      method,
      headers: as ? { authorization: `Bearer ${as}` } : {},
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const getPlan = async (as: string | null) => {
    const { GET } = await import('./route');
    return GET(req('GET', as), ctx());
  };
  const plan = async (as = owner) => (await (await getPlan(as)).json()) as PlanJson;
  const add = async (body: unknown, as = owner) => {
    const { POST } = await import('./items/route');
    return POST(req('POST', as, body), ctx());
  };
  const patch = async (itemId: string, body: unknown, as = owner) => {
    const { PATCH } = await import('./items/[itemId]/route');
    return PATCH(req('PATCH', as, body), itemCtx(itemId));
  };
  const del = async (itemId: string, as = owner) => {
    const { DELETE } = await import('./items/[itemId]/route');
    return DELETE(req('DELETE', as), itemCtx(itemId));
  };
  const move = async (itemId: string, body: unknown, as = owner) => {
    const { POST } = await import('./items/[itemId]/move/route');
    return POST(req('POST', as, body), itemCtx(itemId));
  };
  const created = async (body: unknown, as = owner) => {
    const r = await add(body, as);
    expect(r.status).toBe(201);
    return ((await r.json()) as { item: ItemJson }).item;
  };

  it('401 signed out, 404 for outsiders, empty days for the owner', async () => {
    expect((await getPlan(null)).status).toBe(401);
    expect((await getPlan(outsider)).status).toBe(404);
    expect((await add({ title: 'x' }, outsider)).status).toBe(404);
    const p = await plan();
    expect(p.access).toBe('owner');
    expect(p.days.map((d) => [d.day, d.date, d.title])).toEqual([
      [1, '2027-01-05', 'Gün 1'],
      [2, '2027-01-06', 'Gün 2'],
      [3, '2027-01-07', 'Gün 3'],
      [4, '2027-01-08', 'Gün 4'],
    ]);
    expect(p.days.every((d) => d.items.length === 0)).toBe(true);
    expect(p.unplanned).toEqual([]);
    // No connections on this trip → no tranzit lines (owner-only field, always present).
    expect((p as { travelNotes?: unknown }).travelNotes).toEqual({});
  });

  it('validates input', async () => {
    const r = await add({ title: '', startTime: '25:00', category: 'bar', day: 9 });
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({
      error: 'invalid',
      errors: {
        title: 'required',
        startTime: 'time_invalid',
        category: 'category_invalid',
        day: 'day_invalid',
      },
    });
    expect((await add({ title: 'a', startTime: '12:00', endTime: '11:00' })).status).toBe(400);
  });

  it('adds, orders by time, builds map links and stores text encrypted', async () => {
    const narikala = await created({
      title: 'Narikala',
      startTime: '10:00',
      category: 'sight',
      place: 'Narikala Fortress, Tbilisi',
      note: 'Bilet kassada',
      day: 1,
    });
    expect(narikala.mapsUrl).toBe(
      'https://www.google.com/maps/search/?api=1&query=Narikala%20Fortress%2C%20Tbilisi',
    );
    await created({ title: 'Səhər yeməyi', startTime: '08:30', category: 'food', day: 1 });
    const free = await created({ title: 'Gəzinti', day: 1 });
    const p = await plan();
    expect(p.days[0]?.items.map((i) => i.title)).toEqual(['Səhər yeməyi', 'Narikala', 'Gəzinti']);
    expect(p.days[0]?.routeUrl).toMatch(/^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&origin=/);
    expect(p.days[0]?.items[2]?.mapsUrl).toBe(
      'https://www.google.com/maps/search/?api=1&query=G%C9%99zinti%2C%20Georgia',
    );
    const row = await db.tripPlanItem.findUniqueOrThrow({ where: { id: narikala.id } });
    expect(row.title).not.toContain('Narikala');
    expect(row.place).not.toContain('Tbilisi');
    expect(row.note).not.toContain('Bilet');
    // Untimed item moves up past a timed one; two timed items cannot swap.
    expect(free.canUp).toBe(true);
    expect((await move(free.id, { direction: 'up' })).status).toBe(200);
    const after = await plan();
    expect(after.days[0]?.items.map((i) => i.title)).toEqual([
      'Səhər yeməyi',
      'Gəzinti',
      'Narikala',
    ]);
    const breakfast = after.days[0]?.items[0];
    expect(breakfast?.canDown).toBe(true);
  });

  it('moves between days and to Plansız, edits and deletes', async () => {
    const item = await created({ title: 'Mtatsminda', day: 2 });
    expect((await move(item.id, { day: 3 })).status).toBe(200);
    let p = await plan();
    expect(p.days[2]?.items.map((i) => i.title)).toEqual(['Mtatsminda']);
    expect((await move(item.id, { day: null })).status).toBe(200);
    p = await plan();
    expect(p.unplanned.map((i) => i.title)).toEqual(['Mtatsminda']);
    expect((await move(item.id, { day: 7 })).status).toBe(400);
    const r = await patch(item.id, { title: 'Mtatsminda parkı', day: 4, startTime: '15:00' });
    expect(r.status).toBe(200);
    p = await plan();
    expect(p.days[3]?.items[0]).toMatchObject({ title: 'Mtatsminda parkı', startTime: '15:00' });
    expect((await del(item.id)).status).toBe(204);
    expect((await del(item.id)).status).toBe(404);
  });

  it('companions from the shared expense list edit; the owner sees who edited', async () => {
    const p = await plan(member);
    expect(p).toMatchObject({ access: 'member', canEdit: true });
    const it = await created({ title: 'Fabrika', category: 'food', day: 2 }, member);
    const ownerView = await plan();
    const seen = ownerView.days[1]?.items.find((i) => i.id === it.id);
    expect(seen?.editedBy).toBe('Dəyişdi: Aysel');
    expect((await plan(member)).days[1]?.items.find((i) => i.id === it.id)?.editedBy).toBeNull();
    // A removed member without a balance loses access.
    await db.expenseParticipant.updateMany({
      where: { userId: member },
      data: { removedAt: new Date() },
    });
    expect((await getPlan(member)).status).toBe(404);
    expect((await add({ title: 'x' }, member)).status).toBe(404);
    await db.expenseParticipant.updateMany({
      where: { userId: member },
      data: { removedAt: null },
    });
  });

  it('caps a day at 40', async () => {
    const existing = await db.tripPlanItem.count({ where: { tripId, day: 3 } });
    const { createFieldCipher } = await import('@travelapp/core/crypto');
    const cipher = createFieldCipher();
    await db.tripPlanItem.createMany({
      data: Array.from({ length: PLAN_MAX_ITEMS_PER_DAY - existing }, (_, i) => ({
        tripId,
        day: 3,
        position: 100 + i,
        title: cipher.encrypt(`Filler ${i}`),
      })),
    });
    const r = await add({ title: 'One too many', day: 3 });
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ error: 'day_full', limit: PLAN_MAX_ITEMS_PER_DAY });
    await db.tripPlanItem.deleteMany({ where: { tripId, day: 3 } });
  });

  it('a shorter trip moves lost days to Plansız; export has the items', async () => {
    await created({ title: 'Kazbegi', day: 4 });
    const today = '2026-12-31';
    await tripRepo.updateTrip(
      db,
      owner,
      tripId,
      {
        destinationCode: 'GE',
        originAirport: 'GYD',
        startDate: '2027-01-05',
        endDate: '2027-01-06',
        travelers: 1,
        style: 'budget',
        flightUrl: null,
        hotelUrl: null,
        savedPriceCents: null,
        savedHotelCents: null,
        savedCurrency: null,
        notes: null,
      },
      { today, limit: 30 },
    );
    const p = await plan();
    expect(p.days).toHaveLength(2);
    expect(p.unplanned.map((i) => i.title)).toContain('Kazbegi');
    expect(await db.tripPlanItem.count({ where: { tripId, day: { gt: 2 } } })).toBe(0);
    const total = p.count;
    expect(p.days.reduce((n, d) => n + d.items.length, 0) + p.unplanned.length).toBe(total);
    const data = (await exportUserData(db, owner)) as { dayPlanItems: { title: string }[] };
    expect(data.dayPlanItems.map((i) => i.title)).toContain('Kazbegi');
    const mine = (await exportUserData(db, member)) as {
      dayPlanItems: { title: string; addedByYou: boolean }[];
    };
    expect(mine.dayPlanItems).toEqual([
      expect.objectContaining({ title: 'Fabrika', addedByYou: true }),
    ]);
  });

  it('deleting a companion keeps their items without the author link', async () => {
    const before = await db.tripPlanItem.count({ where: { tripId } });
    await db.user.delete({ where: { id: member } });
    expect(await db.tripPlanItem.count({ where: { tripId } })).toBe(before);
    expect(
      await db.tripPlanItem.count({
        where: { tripId, OR: [{ createdById: member }, { updatedById: member }] },
      }),
    ).toBe(0);
    await db.trip.delete({ where: { id: tripId } });
    expect(await db.tripPlanItem.count({ where: { tripId } })).toBe(0);
  });
});
