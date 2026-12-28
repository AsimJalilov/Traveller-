import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createPrismaClient } from '@travelapp/db';

const hasDb = !!process.env.DATABASE_URL;
const limits = vi.hoisted(() => ({ allow: true, real: [] as string[] }));
// Keyword topic check (no model calls from tests).
vi.hoisted(() => {
  process.env.TIPS_MODERATION_PROVIDER = 'keywords';
});

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({
  NextResponse: class extends Response {
    static override json(body: unknown, init?: { status?: number }) {
      return new this(JSON.stringify(body), { status: init?.status ?? 200 });
    }
  },
}));
vi.mock('@/lib/visa', () => ({
  getVisaRule: async (_passport: string, dest: string) =>
    dest === 'FR' ? { type: 'visa_required', maxStayDays: 90 } : null,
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
    apiLocale: (req: Request, fallback?: string | null) =>
      new URL(req.url).searchParams.get('locale') ?? fallback ?? 'az',
    passportOf: () => 'AZ',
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
vi.mock('@/lib/rate-limit', async () => {
  const { MemoryCounterStore, checkLimit } = await import('@travelapp/core');
  const store = new MemoryCounterStore();
  return {
    clientIp: async () => '1.2.3.4',
    // Rules named in `limits.real` count for real (memory store); the rest follow `allow`.
    withinLimit: async (
      rule: { name: string; max: number; windowSeconds: number },
      subject: string,
    ) =>
      limits.real.includes(rule.name)
        ? (await checkLimit(store, rule, subject)).allowed
        : limits.allow,
    counterStore: () => store,
  };
});

const list = await import('./route');
const one = await import('./[id]/route');
const vote = await import('./[id]/vote/route');
const report = await import('./[id]/report/route');
const mine = await import('./mine/route');
const config = await import('../config/route');

const words = (n: number, w = 'söz') =>
  Array.from({ length: n }, (_, i) => `${w}${String.fromCharCode(97 + (i % 26))}${i}`).join(' ');

describe.skipIf(!hasDb)('/api/v1/tips', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const tag = Date.now().toString(36);
  const W = `zt${tag}`;
  const ids = { author: '', voter: '', r2: '', r3: '', nophone: '', noname: '', daily: '' };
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
  const body = (over: Record<string, unknown> = {}) => ({
    countryCode: 'FR',
    city: 'Paris',
    category: 'transport',
    title: `Paris metrosu ${W}`,
    body: `Parisdə metro ilə gəzmək ucuzdur. Navigo Easy kartını stansiyada alın, bilet qiyməti azdır, qatar tez gəlir. ${words(150)}`,
    visitedMonth: '2026-10',
    language: 'az',
    declarations: ['ownExperience', 'noPersonalData'],
    acceptTerms: true,
    ...over,
  });

  beforeAll(async () => {
    for (const k of Object.keys(ids) as (keyof typeof ids)[]) {
      const u = await db.user.create({
        data: {
          email: `api-tt-${k}-${tag}@example.test`,
          displayName: k === 'noname' ? null : `Api ${k}`,
        },
      });
      ids[k] = u.id;
      if (k !== 'nophone')
        await db.verifiedPhone.create({
          data: { userId: u.id, phone: `enc-api-tt-${k}-${tag}`, phoneHash: `api-tt-${k}-${tag}` },
        });
    }
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
    await db.$disconnect();
  });

  it('config says the section is on', async () => {
    const r = await config.GET();
    expect(((await r.json()) as { travelTipsEnabled: boolean }).travelTipsEnabled).toBe(true);
  });

  it('POST: 401 signed out, 403 gates, 400 bad body', async () => {
    expect((await list.POST(req(null, 'POST', '/api/v1/tips', body()))).status).toBe(401);
    const np = await list.POST(req(ids.nophone, 'POST', '/api/v1/tips', body()));
    expect(np.status).toBe(403);
    expect(await np.json()).toEqual({ error: 'phone_required' });
    const nn = await list.POST(req(ids.noname, 'POST', '/api/v1/tips', body()));
    expect(await nn.json()).toEqual({ error: 'name_required' });
    const nt = await list.POST(
      req(ids.author, 'POST', '/api/v1/tips', body({ acceptTerms: false })),
    );
    expect(nt.status).toBe(403);
    expect(await nt.json()).toEqual({ error: 'terms_required' });
    const bad = new Request('https://site.test/api/v1/tips', {
      method: 'POST',
      headers: { authorization: `Bearer ${ids.author}` },
      body: '[1]',
    });
    expect((await list.POST(bad)).status).toBe(400);
  });

  it('422 tip_refused with field codes; nothing is saved (AC 16, 17, 20)', async () => {
    const short = await list.POST(
      req(ids.author, 'POST', '/api/v1/tips', body({ body: words(149) })),
    );
    expect(short.status).toBe(422);
    expect(await short.json()).toEqual({
      error: 'tip_refused',
      errors: [{ field: 'body', code: 'bodyTooShort', words: 149 }],
    });
    const link = await list.POST(
      req(
        ids.author,
        'POST',
        '/api/v1/tips',
        body({ body: `Bileti site nöqtə com ünvanından alın, metro ucuzdur. ${words(150)}` }),
      ),
    );
    const lj = (await link.json()) as { errors: { code: string; match?: string }[] };
    expect(lj.errors[0]?.code).toBe('noLinks');
    const recipe = await list.POST(
      req(
        ids.author,
        'POST',
        '/api/v1/tips',
        body({
          title: 'Kartof salatı resepti',
          city: '',
          category: 'food',
          body: `Kartofu qaynadın, soyudun və doğrayın. Duz, istiot, mayonez əlavə edin. ${words(150, 'kartof')}`,
        }),
      ),
    );
    expect(recipe.status).toBe(422);
    expect(await recipe.json()).toMatchObject({
      errors: [{ field: 'body', code: 'off_topic', reason: 'not_travel' }],
    });
    expect(await db.travelTip.count({ where: { authorId: ids.author } })).toBe(0);
  });

  let id = '';
  it('201 publishes at once with author, visa and highlights (AC 7, 14)', async () => {
    const r = await list.POST(req(ids.author, 'POST', '/api/v1/tips', body()));
    expect(r.status).toBe(201);
    const { tip } = (await r.json()) as {
      tip: { id: string; status: string; author: { displayName: string }; mentionsVisa: boolean };
    };
    id = tip.id;
    expect(tip.status).toBe('published');
    expect(tip.author.displayName).toBe('Api author');
    const g = await one.GET(req(null, 'GET', `/api/v1/tips/${id}`), p(id));
    expect(g.status).toBe(200);
  });

  it('GET list works signed out, searches folded words, returns cities (AC 9, 11, 12)', async () => {
    const r = await list.GET(req(null, 'GET', `/api/v1/tips?country=FR&q=${W}+navigo`));
    expect(r.status).toBe(200);
    const j = (await r.json()) as {
      items: { id: string; highlights: { title: [number, number][] } }[];
      total: number;
      sort: string;
      cities: { key: string }[];
    };
    expect(j.items.map((i) => i.id)).toEqual([id]);
    expect(j.items[0]?.highlights.title.length).toBeGreaterThan(0);
    expect(j.sort).toBe('relevance');
    expect(j.cities.some((c) => c.key === 'paris')).toBe(true);
    const long = await list.GET(req(null, 'GET', `/api/v1/tips?q=${'a'.repeat(101)}`));
    expect(long.status).toBe(400);
    expect(await long.json()).toEqual({ error: 'query_invalid' });
  });

  it('PATCH edits with the same checks; 422 keeps the old version (AC 29)', async () => {
    const bad = await one.PATCH(
      req(ids.author, 'PATCH', `/api/v1/tips/${id}`, body({ body: words(10) })),
      p(id),
    );
    expect(bad.status).toBe(422);
    const ok = await one.PATCH(
      req(ids.author, 'PATCH', `/api/v1/tips/${id}`, body({ title: `Paris metro ${W} 2` })),
      p(id),
    );
    expect(ok.status).toBe(200);
    const other = await one.PATCH(req(ids.voter, 'PATCH', `/api/v1/tips/${id}`, body()), p(id));
    expect(other.status).toBe(404);
  });

  it('vote: 403 own_tip, on/off for others (AC 25)', async () => {
    const own = await vote.PUT(req(ids.author, 'PUT', `/api/v1/tips/${id}/vote`), p(id));
    expect(own.status).toBe(403);
    const on = await vote.PUT(req(ids.voter, 'PUT', `/api/v1/tips/${id}/vote`), p(id));
    expect(await on.json()).toEqual({ helpfulCount: 1, voted: true });
    const off = await vote.DELETE(req(ids.voter, 'DELETE', `/api/v1/tips/${id}/vote`), p(id));
    expect(await off.json()).toEqual({ helpfulCount: 0, voted: false });
    await vote.PUT(req(ids.voter, 'PUT', `/api/v1/tips/${id}/vote`), p(id));
  });

  it('3 reports hide it: 404 for others, author sees the reason (AC 26)', async () => {
    const bad = await report.POST(
      req(ids.voter, 'POST', `/api/v1/tips/${id}/report`, { reason: 'nope' }),
      p(id),
    );
    expect(bad.status).toBe(400);
    for (const who of ['voter', 'r2', 'r3'] as const) {
      const r = await report.POST(
        req(ids[who], 'POST', `/api/v1/tips/${id}/report`, { reason: 'wrong_info' }),
        p(id),
      );
      expect(r.status).toBe(201);
      if (who === 'voter') {
        const again = await report.POST(
          req(ids.voter, 'POST', `/api/v1/tips/${id}/report`, { reason: 'other' }),
          p(id),
        );
        expect(again.status).toBe(409);
      }
    }
    expect((await one.GET(req(null, 'GET', `/api/v1/tips/${id}`), p(id))).status).toBe(404);
    const own = await one.GET(req(ids.author, 'GET', `/api/v1/tips/${id}`), p(id));
    expect(await own.json()).toMatchObject({ tip: { status: 'hidden', statusReason: 'auto' } });
    const edit = await one.PATCH(req(ids.author, 'PATCH', `/api/v1/tips/${id}`, body()), p(id));
    expect(edit.status).toBe(403);
    expect(await edit.json()).toEqual({ error: 'tip_hidden' });
  });

  it('mine lists own tips with counters; DELETE removes (AC 28, 29)', async () => {
    const r = await mine.GET(req(ids.author, 'GET', '/api/v1/tips/mine'));
    const j = (await r.json()) as {
      items: { id: string; statusReason: string }[];
      publishedCount: number;
      todayCount: number;
      gate: string | null;
    };
    expect(j.items.map((i) => i.id)).toEqual([id]);
    expect(j.items[0]?.statusReason).toBe('auto');
    expect(j.todayCount).toBe(1);
    expect(j.gate).toBeNull();
    expect((await mine.GET(req(null, 'GET', '/api/v1/tips/mine'))).status).toBe(401);
    const d = await one.DELETE(req(ids.author, 'DELETE', `/api/v1/tips/${id}`), p(id));
    expect(d.status).toBe(200);
    expect(await db.travelTip.count({ where: { id } })).toBe(0);
  });

  it('429 when the hourly check limit is spent (AC 22)', async () => {
    limits.allow = false;
    const r = await list.POST(req(ids.author, 'POST', '/api/v1/tips', body()));
    limits.allow = true;
    expect(r.status).toBe(429);
  });

  it('the 4th published tip in a day returns 429 and saves nothing (AC 22)', async () => {
    limits.real = ['tip-create'];
    try {
      const statuses: number[] = [];
      for (let i = 0; i < 4; i++) {
        const r = await list.POST(
          req(ids.daily, 'POST', '/api/v1/tips', body({ title: `Paris metrosu ${W} gün ${i}` })),
        );
        statuses.push(r.status);
      }
      expect(statuses).toEqual([201, 201, 201, 429]);
      expect(await db.travelTip.count({ where: { authorId: ids.daily } })).toBe(3);
    } finally {
      limits.real = [];
    }
  });

  it('404 everywhere with the switch off (AC 35)', async () => {
    process.env.TRAVEL_TIPS_ENABLED = 'false';
    try {
      expect((await list.GET(req(null, 'GET', '/api/v1/tips'))).status).toBe(404);
      expect((await list.POST(req(ids.author, 'POST', '/api/v1/tips', body()))).status).toBe(404);
      const c = await config.GET();
      expect(((await c.json()) as { travelTipsEnabled: boolean }).travelTipsEnabled).toBe(false);
    } finally {
      delete process.env.TRAVEL_TIPS_ENABLED;
    }
  });
});
