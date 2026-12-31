import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createPrismaClient } from '@travelapp/db';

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
    apiBody: async (req: Request) => (await req.json().catch(() => null)) as unknown,
    passportOf: () => 'AZ',
    // Tests send `Bearer <userId>`.
    apiUser: async (req: Request) => {
      const id = req.headers.get('authorization')?.replace('Bearer ', '');
      const user = id
        ? await getPrisma().user.findUnique({
            where: { id },
            include: { passports: { where: { isPrimary: true }, take: 1 } },
          })
        : null;
      return user ?? json({ error: 'unauthorized' }, { status: 401 });
    },
  };
});
vi.mock('@/lib/search/redis', () => ({ getSearchCache: () => undefined, getRedis: () => null }));
vi.mock('@/lib/visa', () => ({ getDestinations: async () => [] }));
vi.mock('@/lib/currency', () => ({
  userMoney: async () => ({
    currency: 'AZN',
    converts: () => true,
    show: (c: number) => Math.round(c * 1.7),
    toStored: (n: number) => Math.round(n * 100),
  }),
}));

describe.skipIf(!hasDb)('/api/v1/alerts "when to buy" (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const users: string[] = [];
  let alertId = '';
  let owner = '';
  let other = '';

  beforeAll(async () => {
    const stamp = Date.now();
    const u = await db.user.create({ data: { email: `api-bt-${stamp}@example.test` } });
    const o = await db.user.create({ data: { email: `api-bt-other-${stamp}@example.test` } });
    users.push(u.id, o.id);
    owner = u.id;
    other = o.id;
    const depart = new Date(Date.now() + 60 * 86_400_000);
    const a = await db.priceAlert.create({
      data: {
        userId: u.id,
        origin: 'GYD',
        destination: 'TBS',
        countryCode: 'GE',
        departFrom: depart,
        departTo: depart,
        nights: 5,
        maxPriceCents: 100,
        channels: ['email'],
      },
    });
    alertId = a.id;
    const now = Date.now();
    await db.priceSnapshot.createMany({
      data: [10_000, 10_000, 10_000, 10_000, 10_000, 11_500].map((p, i) => ({
        alertId: a.id,
        priceCents: p,
        currency: 'USD',
        provider: 'mock',
        departDate: depart,
        capturedAt: new Date(now - (5 - i) * 12 * 3_600_000),
      })),
    });
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  });

  const req = (user: string, method = 'GET', body?: unknown) =>
    new Request('https://site.test/api/v1/alerts', {
      method,
      headers: { authorization: `Bearer ${user}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const ctx = () => ({ params: Promise.resolve({ id: alertId }) });

  it('list and detail show the same advice, with texts', async () => {
    const { GET: list } = await import('../route');
    const { GET: one } = await import('./route');
    const l = (await (await list(req(owner))).json()) as {
      items: { id: string; buyAdvice: { state: string } | null }[];
    };
    const d = (await (await one(req(owner), ctx() as never)).json()) as {
      notifyBuyAdvice: boolean;
      buyAdvice: {
        state: string;
        reasons: { code: string; params: Record<string, number> }[];
        points: number;
        percentVsUsual: number;
        display: { label: string; reasons: string[]; disclaimer: string };
      };
    };
    expect(d.buyAdvice.state).toBe('wait');
    expect(d.buyAdvice.reasons[0]).toEqual({ code: 'aboveUsual', params: { pct: 15 } });
    expect(d.buyAdvice.points).toBe(6);
    expect(d.buyAdvice.display.label).toBe('Gözlə');
    expect(d.buyAdvice.display.reasons[0]).toBe('Qiymət adi səviyyədən 15% yuxarıdır.');
    expect(d.buyAdvice.display.disclaimer).toContain('zəmanət deyil');
    expect(d.notifyBuyAdvice).toBe(false);
    expect(l.items.find((x) => x.id === alertId)?.buyAdvice?.state).toBe(d.buyAdvice.state);
  });

  it('free user turns the switch on (200, no premium_required); other users get 404', async () => {
    const { PATCH } = await import('./route');
    const r = await PATCH(req(owner, 'PATCH', { notifyBuyAdvice: true }), ctx() as never);
    expect(r.status).toBe(200);
    const body = (await r.json()) as {
      notifyBuyAdvice: boolean;
      buyAdvice: unknown;
      hasChannel?: boolean;
    };
    expect(body.notifyBuyAdvice).toBe(true);
    // The app replaces its copy with this answer: the no-channel notice needs the flag too.
    expect(typeof body.hasChannel).toBe('boolean');
    expect(body.buyAdvice).not.toBeNull();
    expect(
      (await PATCH(req(owner, 'PATCH', { notifyBuyAdvice: 'yes' }), ctx() as never)).status,
    ).toBe(400);
    expect(
      (await PATCH(req(other, 'PATCH', { notifyBuyAdvice: true }), ctx() as never)).status,
    ).toBe(404);
    const row = await db.priceAlert.findUniqueOrThrow({ where: { id: alertId } });
    expect(row.notifyBuyAdvice).toBe(true);
  });
});
