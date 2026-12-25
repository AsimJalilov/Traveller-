import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { guideInputSchema } from '@travelapp/core';
import { createPrismaClient, visaGuideRepo } from '@travelapp/db';

const hasDb = !!process.env.DATABASE_URL;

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
    apiLocale: () => 'en',
    apiThrottle: async () => null,
    apiBody: async (req: Request) => (await req.json().catch(() => null)) as unknown,
    apiOptionalUser: userOf,
    passportOf: (_u: unknown, req: Request) =>
      new URL(req.url).searchParams.get('passport')?.toUpperCase() ?? 'AZ',
    // Tests send `Bearer <userId>`.
    apiUser: async (req: Request) =>
      (await userOf(req)) ?? json({ error: 'unauthorized' }, { status: 401 }),
  };
});
vi.mock('@/lib/rate-limit', () => ({
  clientIp: async () => '1.2.3.4',
  withinLimit: async () => true,
}));

const list = await import('./route');
const one = await import('./[id]/route');
const guide = await import('../visa/[slug]/guide/route');

const P = 'KG'; // test-owned passport (the seeded AZ guides are never changed)
const all = (s: string) => ({ az: `${s} az`, en: `${s} en`, ru: `${s} ru`, tr: `${s} tr` });

describe.skipIf(!hasDb)('/api/v1/visa-applications and /visa/[slug]/guide', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  let a = '';
  let b = '';
  let usGuide = '';
  beforeAll(async () => {
    await db.visaGuide.deleteMany({ where: { passportCountryCode: P } });
    a = (await db.user.create({ data: { email: `va-a-${Date.now()}@example.test` } })).id;
    b = (await db.user.create({ data: { email: `va-b-${Date.now()}@example.test` } })).id;
    usGuide = (
      await db.visaGuide.create({
        data: {
          passportCountryCode: P,
          destinationCode: 'US',
          sourceUrl:
            'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visitor.html',
          lastVerifiedAt: new Date(),
          verifiedBy: 'seed-draft',
          intro: { en: 'DRAFT — verify: intro' },
        },
      })
    ).id;
  });
  afterAll(async () => {
    await db.visaGuide.deleteMany({ where: { passportCountryCode: P } });
    await db.user.deleteMany({ where: { id: { in: [a, b] } } });
    await db.$disconnect();
  });

  const req = (path: string, user: string | null, init: RequestInit = {}) =>
    new Request(`https://site.test/api/v1${path}`, {
      ...init,
      headers: { ...(user ? { authorization: `Bearer ${user}` } : {}) },
    });
  const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) }) as never;

  it('returns published guide snapshots only', async () => {
    const get = async () =>
      (await (
        await guide.GET(
          req(`/visa/united-states/guide?passport=${P}`, null),
          ctx({ slug: 'united-states' }),
        )
      ).json()) as {
        guide: { intro: string; steps: { title: string }[] } | null;
        preparing: boolean;
      };
    const draft = await get();
    expect(draft.guide).toBeNull();
    expect(draft.preparing).toBe(true);
    expect(JSON.stringify(draft)).not.toContain('DRAFT');

    const input = (v: string) =>
      guideInputSchema.parse({
        intro: all(v),
        officialApplyUrl: '',
        feesSourceUrl: '',
        sourceUrl: 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visitor.html',
        formCode: null,
        steps: [{ title: all(`${v} step`), text: all('t') }],
        mistakes: [],
        fees: [],
      });
    await visaGuideRepo.saveGuideDraft(db, usGuide, input('v1'));
    await visaGuideRepo.publishGuide(db, usGuide, {
      verifiedBy: 'admin@example.test',
      confirmed: true,
    });
    await visaGuideRepo.saveGuideDraft(db, usGuide, input('v2 unverified'));
    const pub = await get();
    expect(pub.guide?.intro).toBe('v1 en');
    expect(pub.guide?.steps.map((s) => s.title)).toEqual(['v1 step en']);
    expect(JSON.stringify(pub)).not.toContain('unverified');

    const bad = await guide.GET(
      req('/visa/united-states/guide?kind=student', null),
      ctx({ slug: 'united-states' }),
    );
    expect(bad.status).toBe(400);
  });

  it('401 without a token', async () => {
    expect((await list.GET(req('/visa-applications', null))).status).toBe(401);
  });

  it("creates, updates steps, refuses extra fields, hides others' and deletes", async () => {
    const created = await list.POST(
      req('/visa-applications', a, {
        method: 'POST',
        body: JSON.stringify({ destinationCode: 'FR' }),
      }),
    );
    expect(created.status).toBe(201);
    const app = (await created.json()) as {
      id: string;
      position: { next: string; number: number };
    };
    expect(app.position).toMatchObject({ next: 'documents', number: 1 });

    const again = await list.POST(
      req('/visa-applications', a, {
        method: 'POST',
        body: JSON.stringify({ destinationCode: 'FR' }),
      }),
    );
    expect(again.status).toBe(200);

    const patch = (user: string, body: unknown) =>
      one.PATCH(
        req(`/visa-applications/${app.id}`, user, { method: 'PATCH', body: JSON.stringify(body) }),
        ctx({ id: app.id }),
      );
    const updated = await patch(a, {
      documentsReady: true,
      appointmentBooked: true,
      appointmentDate: '2027-02-10',
    });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({
      appointmentDate: '2027-02-10',
      position: { next: 'applied', number: 3 },
    });
    expect((await patch(a, { referenceNumber: 'AAA123' })).status).toBe(400);
    expect((await patch(a, { appointmentDate: '2027-02-10T10:00' })).status).toBe(400);
    expect((await patch(b, { applied: true })).status).toBe(404);

    const listed = (await (await list.GET(req('/visa-applications', a))).json()) as {
      items: unknown[];
      active: number;
      maxActive: number;
    };
    expect(listed).toMatchObject({ active: 1, maxActive: 10 });
    expect((await (await list.GET(req('/visa-applications', b))).json()).items).toEqual([]);

    expect(
      (await one.DELETE(req(`/visa-applications/${app.id}`, b), ctx({ id: app.id }))).status,
    ).toBe(404);
    expect(
      (await one.DELETE(req(`/visa-applications/${app.id}`, a), ctx({ id: app.id }))).status,
    ).toBe(204);
  });

  it('403 application_limit on the 11th active application, for every plan', async () => {
    const codes = ['AT', 'BE', 'BG', 'CH', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI'];
    for (const c of codes) {
      const r = await list.POST(
        req('/visa-applications', b, {
          method: 'POST',
          body: JSON.stringify({ destinationCode: c }),
        }),
      );
      expect(r.status).toBe(201);
    }
    const eleventh = await list.POST(
      req('/visa-applications', b, {
        method: 'POST',
        body: JSON.stringify({ destinationCode: 'FR' }),
      }),
    );
    expect(eleventh.status).toBe(403);
    expect(await eleventh.json()).toEqual({ error: 'application_limit', limit: 10 });
  });
});
