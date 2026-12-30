import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { addDays } from '@travelapp/core';
import { createPrismaClient } from '@travelapp/db';

const hasDb = !!process.env.DATABASE_URL;
let allowCard = true;

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({
  NextResponse: class extends Response {
    static override json(body: unknown, init?: { status?: number }) {
      return new this(JSON.stringify(body), { status: init?.status ?? 200 });
    }
  },
}));
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }));
vi.mock('@/lib/api', async () => {
  const { getPrisma } = await import('@travelapp/db');
  const { NextResponse } = await import('next/server');
  const json = (data: unknown, init?: { status?: number }) =>
    new NextResponse(JSON.stringify(data), { status: init?.status ?? 200 });
  // Tests send `Bearer <userId>`.
  const apiUser = async (req: Request) => {
    const id = req.headers.get('authorization')?.replace('Bearer ', '');
    const user = id
      ? await getPrisma().user.findUnique({
          where: { id },
          include: { passports: { where: { isPrimary: true }, take: 1 } },
        })
      : null;
    return user ?? json({ error: 'unauthorized' }, { status: 401 });
  };
  return {
    apiJson: json,
    apiError: (code: string, status: number) => json({ error: code }, { status }),
    apiLocale: () => 'az',
    apiBody: async (req: Request) => {
      const b = (await req.json().catch(() => null)) as unknown;
      return b && typeof b === 'object' && !Array.isArray(b) ? b : null;
    },
    apiUser,
    apiUserOrSession: apiUser,
  };
});
vi.mock('@/lib/rate-limit', () => ({
  clientIp: async () => '1.2.3.4',
  withinLimit: async (rule: { name: string }) => rule.name !== 'map-card' || allowCard,
}));
vi.mock('@/lib/seo', () => ({ siteUrl: () => 'https://site.test' }));

const root = await import('./route');
const countries = await import('./countries/route');
const one = await import('./countries/[code]/route');
const settings = await import('./settings/route');
const newLink = await import('./settings/new-link/route');
const card = await import('./card.png/route');
const trip = await import('../trips/[id]/travel-map/route');
const config = await import('../config/route');
const publicCard = await import('../../../map/[publicId]/card.png/route');

const today = new Date().toISOString().slice(0, 10);

describe.skipIf(!hasDb)('/api/v1/travel-map', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const users: string[] = [];
  let a = '';
  let b = '';
  let pastTrip = '';
  let futureTrip = '';
  beforeAll(async () => {
    for (const tag of ['a', 'b']) {
      const u = await db.user.create({
        data: {
          email: `map-api-${tag}-${Date.now()}@example.test`,
          homeAirport: 'GYD',
          displayName: tag === 'a' ? 'Aysel' : null,
          passports: { create: { countryCode: 'AZ', isPrimary: true } },
        },
      });
      users.push(u.id);
    }
    [a = '', b = ''] = users;
    const mk = (start: string, end: string) =>
      db.trip.create({
        data: {
          userId: a,
          destinationCode: 'GE',
          originAirport: 'GYD',
          startDate: new Date(`${start}T00:00:00Z`),
          endDate: new Date(`${end}T00:00:00Z`),
        },
      });
    pastTrip = (await mk(addDays(today, -10), addDays(today, -6))).id;
    futureTrip = (await mk(addDays(today, 10), addDays(today, 12))).id;
  });
  afterAll(async () => {
    delete process.env.TRAVEL_MAP_ENABLED;
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  });

  const req = (path: string, user: string | null, init: RequestInit = {}) =>
    new Request(`https://site.test/api/v1${path}`, {
      ...init,
      headers: { ...(user ? { authorization: `Bearer ${user}` } : {}) },
    });
  const put = (user: string | null, body: unknown) =>
    countries.PUT(
      req('/travel-map/countries', user, { method: 'PUT', body: JSON.stringify(body) }),
    );
  const code = (c: string) => ({ params: Promise.resolve({ code: c }) }) as never;
  const id = (v: string) => ({ params: Promise.resolve({ id: v }) }) as never;
  const get = async (user: string) =>
    (await (await root.GET(req('/travel-map', user))).json()) as {
      visited: { code: string; days: number | null; source: string }[];
      stats: {
        countries: number;
        days: number;
        visaFree: { seen: number; total: number } | null;
      };
      suggestions: { tripId: string; kind: string }[];
      settings: { visibility: string; publicUrl: string | null; hasLink: boolean };
    };

  it('401 without a token on every route', async () => {
    expect((await root.GET(req('/travel-map', null))).status).toBe(401);
    expect((await put(null, { add: [] })).status).toBe(401);
    expect((await card.GET(req('/travel-map/card.png', null))).status).toBe(401);
  });

  it('marks countries in one batch, refuses bad input without writing', async () => {
    expect((await put(a, { add: [{ code: 'AZ' }] })).status).toBe(400); // home country
    expect(await (await put(a, { add: [{ code: 'QQ' }] })).json()).toEqual({
      error: 'country_unknown',
    });
    expect((await put(a, { add: [{ code: 'TR', days: 0 }] })).status).toBe(400);
    expect((await get(a)).stats.countries).toBe(0);

    const r = await put(a, { add: [{ code: 'GE' }, { code: 'TR', days: 7 }, { code: 'AE' }] });
    expect(r.status).toBe(200);
    const m = await get(a);
    expect(m.stats).toMatchObject({ countries: 3, days: 7 });
    expect(m.stats.visaFree?.seen).toBeGreaterThanOrEqual(2); // GE + TR visa-free for AZ
    // Another user sees nothing of it.
    expect((await get(b)).stats.countries).toBe(0);
    // Stored encrypted.
    const rows = await db.visitedCountry.findMany({ where: { userId: a } });
    expect(rows.every((x) => x.countryCode.startsWith('v1.') && !x.countryKey.includes('GE'))).toBe(
      true,
    );
  });

  it('sets days, removes one country (404 when not marked)', async () => {
    const patch = (c: string, body: unknown) =>
      one.PATCH(
        req(`/travel-map/countries/${c}`, a, { method: 'PATCH', body: JSON.stringify(body) }),
        code(c),
      );
    expect((await patch('GE', { days: 4 })).status).toBe(200);
    expect((await patch('GE', { days: 99999 })).status).toBe(400);
    expect((await patch('FR', { days: 3 })).status).toBe(404);
    expect((await one.DELETE(req('/travel-map/countries/AE', a), code('AE'))).status).toBe(200);
    expect((await one.DELETE(req('/travel-map/countries/AE', a), code('AE'))).status).toBe(404);
    expect((await get(a)).stats).toMatchObject({ countries: 2, days: 11 });
  });

  it('answers an ended trip only on request; 404 for others, 409 for future / twice', async () => {
    const answer = (user: string, tripId: string, body: unknown) =>
      trip.POST(
        req(`/trips/${tripId}/travel-map`, user, { method: 'POST', body: JSON.stringify(body) }),
        id(tripId),
      );
    // GE is already marked: the past trip is offered as "+N days".
    const m = await get(a);
    expect(m.suggestions).toEqual([expect.objectContaining({ tripId: pastTrip, kind: 'extend' })]);
    expect((await answer(b, pastTrip, { answer: 'add' })).status).toBe(404);
    expect((await answer(a, futureTrip, { answer: 'add' })).status).toBe(409);
    expect((await answer(a, pastTrip, { answer: 'maybe' })).status).toBe(400);
    const ext = await answer(a, pastTrip, { answer: 'extend' });
    expect(ext.status).toBe(200);
    expect((await get(a)).stats.days).toBe(11 + 5);
    expect((await answer(a, pastTrip, { answer: 'extend' })).status).toBe(409);
    expect((await get(a)).suggestions).toEqual([]);
  });

  it('visibility: link only when public, same 404 for private / replaced links', async () => {
    const patch = (body: unknown) =>
      settings.PATCH(
        req('/travel-map/settings', a, { method: 'PATCH', body: JSON.stringify(body) }),
      );
    expect(
      (await newLink.POST(req('/travel-map/settings/new-link', a, { method: 'POST' }))).status,
    ).toBe(409);
    expect((await patch({ options: { logo: false } })).status).toBe(400);
    const pub = (await (await patch({ visibility: 'public', options: { name: true } })).json()) as {
      publicUrl: string;
    };
    expect(pub.publicUrl).toMatch(/^https:\/\/site\.test\/az\/map\/[A-Za-z0-9_-]{22}$/);
    const first = pub.publicUrl.split('/').pop() ?? '';
    const pc = (pid: string) =>
      publicCard.GET(new Request(`https://site.test/map/${pid}/card.png`), {
        params: Promise.resolve({ publicId: pid }),
      } as never);
    const ok = await pc(first);
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-type')).toBe('image/png');

    const replaced = (await (
      await newLink.POST(req('/travel-map/settings/new-link', a, { method: 'POST' }))
    ).json()) as { publicUrl: string };
    expect(replaced.publicUrl).not.toBe(pub.publicUrl);
    const old = await pc(first);
    const unknown = await pc('A'.repeat(22));
    const second = replaced.publicUrl.split('/').pop() ?? '';
    await patch({ visibility: 'private' });
    const priv = await pc(second);
    for (const r of [old, unknown, priv]) {
      expect(r.status).toBe(404);
      expect(await r.text()).toBe('Not Found');
    }
    // Switching back keeps the same (second) link.
    const again = (await (await patch({ visibility: 'public' })).json()) as { publicUrl: string };
    expect(again.publicUrl).toBe(replaced.publicUrl);
  });

  it('card PNG in both sizes, never cached; 429 over the limit', async () => {
    const png = async (q: string) => {
      const r = await card.GET(req(`/travel-map/card.png?${q}`, a));
      return { r, bytes: new Uint8Array(await r.arrayBuffer()) };
    };
    const size = (b: Uint8Array) => {
      const v = new DataView(b.buffer, b.byteOffset);
      return [v.getUint32(16), v.getUint32(20)];
    };
    const story = await png('format=story&names=1');
    expect(story.r.status).toBe(200);
    expect(story.r.headers.get('cache-control')).toContain('no-store');
    expect(size(story.bytes)).toEqual([1080, 1920]);
    const square = await png('format=square');
    expect(size(square.bytes)).toEqual([1080, 1080]);
    allowCard = false;
    expect((await card.GET(req('/travel-map/card.png', a))).status).toBe(429);
    allowCard = true;
  }, 30_000);

  it('clear all, kill switch hides everything and config reports it', async () => {
    expect((await root.DELETE(req('/travel-map', a, { method: 'DELETE' }))).status).toBe(200);
    expect((await get(a)).stats.countries).toBe(0);
    const cfg = async () =>
      (
        (await (await config.GET()).json()) as {
          travelMapEnabled: boolean;
        }
      ).travelMapEnabled;
    expect(await cfg()).toBe(true);
    process.env.TRAVEL_MAP_ENABLED = 'false';
    expect(await cfg()).toBe(false);
    expect((await root.GET(req('/travel-map', a))).status).toBe(404);
    expect((await put(a, { add: [{ code: 'GE' }] })).status).toBe(404);
    delete process.env.TRAVEL_MAP_ENABLED;
  });
});
