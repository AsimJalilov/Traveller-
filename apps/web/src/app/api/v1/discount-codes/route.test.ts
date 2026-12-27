import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { addDays, discountToday } from '@travelapp/core';
import { createPrismaClient } from '@travelapp/db';

const hasDb = !!process.env.DATABASE_URL;
const limits = vi.hoisted(() => ({ allow: true }));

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
  const userOf = async (req: Request) => {
    const id = req.headers.get('authorization')?.replace('Bearer ', '');
    return id
      ? await getPrisma().user.findUnique({
          where: { id },
          include: { passports: { where: { isPrimary: true }, take: 1 } },
        })
      : null;
  };
  return {
    apiJson: json,
    apiError: (code: string, status: number) => json({ error: code }, { status }),
    apiThrottle: async () => null,
    apiBody: async (req: Request) => {
      const b = (await req.json().catch(() => null)) as unknown;
      return b && typeof b === 'object' && !Array.isArray(b) ? b : null;
    },
    apiOptionalUser: userOf,
    // Tests send `Bearer <userId>`.
    apiUser: async (req: Request) =>
      (await userOf(req)) ?? json({ error: 'unauthorized' }, { status: 401 }),
  };
});
vi.mock('@/lib/rate-limit', () => ({
  clientIp: async () => '1.2.3.4',
  withinLimit: async () => limits.allow,
}));

const list = await import('./route');
const one = await import('./[id]/route');
const reveal = await import('./[id]/reveal/route');
const claim = await import('./[id]/claim/route');
const feedback = await import('./[id]/feedback/route');
const report = await import('./[id]/report/route');
const withdraw = await import('./[id]/withdraw/route');
const mine = await import('./mine/route');
const config = await import('../config/route');

const today = discountToday();

describe.skipIf(!hasDb)('/api/v1/discount-codes', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const tag = Date.now().toString(36);
  const ids = { poster: '', viewer: '', other: '', nophone: '' };
  const req = (user: string | null, method: string, path: string, body?: unknown) =>
    new Request(`https://site.test${path}`, {
      method,
      headers: {
        ...(user ? { authorization: `Bearer ${user}` } : {}),
        'content-type': 'application/json',
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  const p = (id: string) => ({ params: Promise.resolve({ id }) });
  const code = `API${tag}`.toUpperCase();
  const body = (over: Record<string, unknown> = {}) => ({
    category: 'airline',
    brand: 'AZAL',
    code,
    validUntil: addDays(today, 20),
    percent: 15,
    conditions: 'Yalnız Bakı–İstanbul uçuşları üçün',
    kind: 'public',
    declarations: ['transferable', 'notPaid', 'free'],
    acceptTerms: true,
    ...over,
  });
  const publish = (id: string) =>
    db.discountCode.update({
      where: { id },
      data: { status: 'published', publishedAt: new Date() },
    });

  beforeAll(async () => {
    for (const k of Object.keys(ids) as (keyof typeof ids)[]) {
      const u = await db.user.create({ data: { email: `api-dc-${k}-${tag}@example.test` } });
      ids[k] = u.id;
      if (k !== 'nophone')
        await db.verifiedPhone.create({
          data: { userId: u.id, phone: `enc-${k}-${tag}`, phoneHash: `api-dc-${k}-${tag}` },
        });
    }
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
    await db.$disconnect();
  });

  it('config exposes the flag; the flag off answers 404', async () => {
    const c = (await (await config.GET()).json()) as { discountCodesEnabled: boolean };
    expect(c.discountCodesEnabled).toBe(true);
    vi.stubEnv('DISCOUNT_CODES_ENABLED', 'false');
    expect((await list.GET(req(null, 'GET', '/api/v1/discount-codes'))).status).toBe(404);
    vi.unstubAllEnvs();
  });

  it('posting: 401, 403 phone_required / terms_required, 400 noLinks, 201 pending', async () => {
    expect((await list.POST(req(null, 'POST', '/api/v1/discount-codes', body()))).status).toBe(401);
    const np = await list.POST(req(ids.nophone, 'POST', '/api/v1/discount-codes', body()));
    expect(np.status).toBe(403);
    expect(await np.json()).toEqual({ error: 'phone_required' });
    const nt = await list.POST(
      req(ids.poster, 'POST', '/api/v1/discount-codes', body({ acceptTerms: false })),
    );
    expect(await nt.json()).toEqual({ error: 'terms_required' });
    const bad = await list.POST(
      req(
        ids.poster,
        'POST',
        '/api/v1/discount-codes',
        body({ conditions: 'Ətraflı: azal nöqtə az/promo' }),
      ),
    );
    expect(bad.status).toBe(400);
    const badJson = (await bad.json()) as { error: string; errors: Record<string, string> };
    expect(badJson.error).toBe('noLinks');
    expect(badJson.errors.conditions).toBe('noLinks');
    const ok = await list.POST(req(ids.poster, 'POST', '/api/v1/discount-codes', body()));
    expect(ok.status).toBe(201);
    expect(((await ok.json()) as { status: string }).status).toBe('pending');
  });

  it('duplicate → 409 with the id; daily limit → 429', async () => {
    const first = await db.discountCode.findFirstOrThrow({ where: { ownerId: ids.poster } });
    const dup = await list.POST(req(ids.poster, 'POST', '/api/v1/discount-codes', body()));
    expect(dup.status).toBe(409);
    expect(await dup.json()).toEqual({ error: 'duplicate', id: first.id });
    limits.allow = false;
    const lim = await list.POST(
      req(ids.poster, 'POST', '/api/v1/discount-codes', body({ code: `${code}X` })),
    );
    limits.allow = true;
    expect(lim.status).toBe(429);
    expect(((await lim.json()) as { error: string }).error).toBe('rate_limited');
  });

  it('list signed out has no code; reveal needs sign-in; feedback only after reveal', async () => {
    const c = await db.discountCode.findFirstOrThrow({ where: { ownerId: ids.poster } });
    await publish(c.id);
    const r = await list.GET(req(null, 'GET', '/api/v1/discount-codes?category=airline'));
    const j = (await r.json()) as { items: Record<string, unknown>[]; brands: unknown[] };
    const item = j.items.find((i) => i.id === c.id);
    expect(item).toBeDefined();
    expect(item && 'code' in item).toBe(false);
    expect(Array.isArray(j.brands)).toBe(true);
    expect(JSON.stringify(j)).not.toContain(code);

    expect((await reveal.POST(req(null, 'POST', '/x'), p(c.id))).status).toBe(401);
    const early = await feedback.PUT(req(ids.viewer, 'PUT', '/x', { result: 'worked' }), p(c.id));
    expect(early.status).toBe(403);
    limits.allow = false;
    const lim = await reveal.POST(req(ids.viewer, 'POST', '/x'), p(c.id));
    limits.allow = true;
    expect(lim.status).toBe(429);
    expect(JSON.stringify(await lim.json())).not.toContain(code);
    const rv = await reveal.POST(req(ids.viewer, 'POST', '/x'), p(c.id));
    expect(await rv.json()).toEqual({ code });
    expect(
      (await feedback.PUT(req(ids.viewer, 'PUT', '/x', { result: 'worked' }), p(c.id))).status,
    ).toBe(200);
    const d = (await (await one.GET(req(ids.viewer, 'GET', '/x'), p(c.id))).json()) as {
      code: { code?: string; worked: number; feedback: string };
    };
    expect(d.code.code).toBe(code);
    expect(d.code.worked).toBe(1);
    expect(d.code.feedback).toBe('worked');
    const other = (await (await one.GET(req(ids.other, 'GET', '/x'), p(c.id))).json()) as {
      code: { code?: string };
    };
    expect(other.code.code).toBeUndefined();
  });

  it('single-use claim: second claimant 409 already_claimed; claimant keeps it', async () => {
    const r = await list.POST(
      req(
        ids.poster,
        'POST',
        '/api/v1/discount-codes',
        body({ code: `${code}S`, kind: 'single_use' }),
      ),
    );
    const { id } = (await r.json()) as { id: string };
    await publish(id);
    expect((await reveal.POST(req(ids.viewer, 'POST', '/x'), p(id))).status).toBe(409);
    const [a, b] = await Promise.all([
      claim.POST(req(ids.viewer, 'POST', '/x'), p(id)),
      claim.POST(req(ids.other, 'POST', '/x'), p(id)),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const loser = a.status === 409 ? a : b;
    expect(await loser.json()).toEqual({ error: 'already_claimed' });
  });

  it('report (400 noLinks in details, 201, 409 again), mine, withdraw, 404 after', async () => {
    const c = await db.discountCode.findFirstOrThrow({
      where: { ownerId: ids.poster, kind: 'public' },
    });
    const bad = await report.POST(
      req(ids.other, 'POST', '/x', { reason: 'scam', details: 'bax t.me/kanal' }),
      p(c.id),
    );
    expect(bad.status).toBe(400);
    expect(
      (await report.POST(req(ids.other, 'POST', '/x', { reason: 'scam' }), p(c.id))).status,
    ).toBe(201);
    expect(
      (await report.POST(req(ids.other, 'POST', '/x', { reason: 'scam' }), p(c.id))).status,
    ).toBe(409);
    const m = (await (
      await mine.GET(req(ids.poster, 'GET', '/api/v1/discount-codes/mine'))
    ).json()) as {
      items: { id: string; code: string }[];
      poster: { termsAccepted: boolean };
    };
    expect(m.items.some((i) => i.code === code)).toBe(true);
    expect(m.poster.termsAccepted).toBe(true);
    expect((await withdraw.POST(req(ids.other, 'POST', '/x'), p(c.id))).status).toBe(404);
    expect((await withdraw.POST(req(ids.poster, 'POST', '/x'), p(c.id))).status).toBe(200);
    expect((await one.GET(req(ids.viewer, 'GET', '/x'), p(c.id))).status).toBe(404);
    expect((await one.GET(req(ids.poster, 'GET', '/x'), p(c.id))).status).toBe(200);
  });

  it('edit after reveal: only an earlier expiry (409 locked_after_reveal)', async () => {
    const r = await list.POST(
      req(ids.poster, 'POST', '/api/v1/discount-codes', body({ code: `${code}E` })),
    );
    const { id } = (await r.json()) as { id: string };
    await publish(id);
    await reveal.POST(req(ids.viewer, 'POST', '/x'), p(id));
    const later = await one.PATCH(
      req(ids.poster, 'PATCH', '/x', { validUntil: addDays(today, 40) }),
      p(id),
    );
    expect(later.status).toBe(409);
    expect(((await later.json()) as { error: string }).error).toBe('locked_after_reveal');
    const earlier = await one.PATCH(
      req(ids.poster, 'PATCH', '/x', { validUntil: addDays(today, 5) }),
      p(id),
    );
    expect(earlier.status).toBe(200);
  });
});
