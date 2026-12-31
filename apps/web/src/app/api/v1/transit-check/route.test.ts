import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPrismaClient } from '@travelapp/db';

const hasDb = !!process.env.DATABASE_URL;
const limit = vi.hoisted(() => ({ ok: true }));

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({
  NextResponse: class extends Response {
    static override json(body: unknown, init?: { status?: number }) {
      return new this(JSON.stringify(body), { status: init?.status ?? 200 });
    }
  },
}));
vi.mock('@/lib/search/redis', () => ({ getSearchCache: () => null, getRedis: () => null }));
vi.mock('@/lib/rate-limit', () => ({
  clientIp: async () => '1.2.3.4',
  withinLimit: async () => limit.ok,
}));
vi.mock('@/lib/api', async () => {
  const { NextResponse } = await import('next/server');
  const json = (data: unknown, init?: { status?: number }) =>
    new NextResponse(JSON.stringify(data), { status: init?.status ?? 200 });
  return {
    apiJson: json,
    apiError: (code: string, status: number) => json({ error: code }, { status }),
    apiLocale: () => 'en',
    apiThrottle: async () => null,
    apiOptionalUser: async () => null,
    apiBody: async (req: Request) => {
      const b = (await req.json().catch(() => null)) as unknown;
      return b && typeof b === 'object' && !Array.isArray(b) ? b : null;
    },
  };
});

const post = async (body: unknown) => {
  const { POST } = await import('./route');
  const res = await POST(
    new Request('http://x/api/v1/transit-check', { method: 'POST', body: JSON.stringify(body) }),
  );
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};

// ZW is not a launch passport: no seed drafts exist for it, so only the rules below apply.
const P = 'ZW';
const base = (via: string, extra: Record<string, unknown> = {}) => ({
  passport: P,
  from: 'GYD',
  to: 'JFK',
  via: [{ airport: via, layover: 'lt6', leaves: false }],
  heldVisas: [],
  heldResidence: [],
  travelDate: '2027-03-01',
  ...extra,
});

describe.skipIf(!hasDb)('POST /api/v1/transit-check (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const cleanup = () => db.transitRule.deleteMany({ where: { passportCountryCode: P } });
  const rule = (countryCode: string, type: 'airside_ok' | 'airside_visa_required', extra = {}) =>
    db.transitRule.create({
      data: {
        passportCountryCode: P,
        placeKind: 'country',
        countryCode,
        scenario: 'airside',
        type,
        sourceUrl: 'https://www.gov.uk/transit-visa',
        lastVerifiedAt: new Date(),
        verifiedBy: 'transit-route-test',
        ...extra,
      },
    });

  beforeAll(async () => {
    await cleanup();
    await rule('GB', 'airside_visa_required', { exemptVisas: ['US'] });
    await rule('TR', 'airside_ok');
    // A hidden draft never decides anything.
    await rule('QA', 'airside_ok', { verifiedBy: 'draft:Admin' });
  });
  beforeEach(() => {
    limit.ok = true;
    delete process.env.TRANSIT_CHECK_ENABLED;
  });
  afterAll(async () => {
    await cleanup();
    await db.$disconnect();
    delete process.env.TRANSIT_CHECK_ENABLED;
  });

  it('visa needed at a published "airside visa required" rule, with its official source', async () => {
    const r = await post(base('LHR'));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ passport: P, verdict: 'visa_required', needsAck: true });
    const rows = r.body.rows as { airport: string; verdict: string; sourceUrl: string }[];
    expect(rows[0]).toMatchObject({ airport: 'LHR', verdict: 'visa_required' });
    expect(rows[0]?.sourceUrl).toBe('https://www.gov.uk/transit-visa');
  });

  it('a held exempting visa turns it into ok; an unanswered question asks', async () => {
    expect((await post(base('LHR', { heldVisas: ['US'] }))).body.verdict).toBe('ok');
    const ask = await post(base('LHR', { heldVisas: null, heldResidence: null }));
    expect(ask.body.askHeld).toBe(true);
  });

  it('ok only from a published rule; drafts and missing rules are unknown (never green)', async () => {
    expect((await post(base('IST'))).body.verdict).toBe('ok');
    expect((await post(base('DOH'))).body.verdict).toBe('unknown');
    expect((await post(base('NRT', { to: 'SYD' }))).body.verdict).toBe('unknown');
  });

  it('leaving the airport is a landside check: no landside rule → unknown', async () => {
    const r = await post(base('IST', { via: [{ airport: 'IST', layover: 'lt6', leaves: true }] }));
    expect(r.body.verdict).toBe('unknown');
  });

  it('400 with a field → code map for bad input', async () => {
    const r = await post({ passport: 'zz9', from: 'XXX', to: '', via: [{ airport: 'QQQ' }] });
    expect(r.status).toBe(400);
    expect(r.body.error).toBe('invalid');
    expect(r.body.errors).toMatchObject({
      passport: 'passport',
      from: 'from',
      to: 'to',
      'via.0': 'via',
    });
    const none = await post(base('LHR', { via: [] }));
    expect(none.body.errors).toMatchObject({ via: 'no_connections' });
    const held = await post(base('LHR', { heldVisas: ['MARS'] }));
    expect(held.body.errors).toMatchObject({ held: 'held' });
  });

  it('429 over the limit, 404 when switched off', async () => {
    limit.ok = false;
    expect((await post(base('LHR'))).status).toBe(429);
    limit.ok = true;
    process.env.TRANSIT_CHECK_ENABLED = 'false';
    expect((await post(base('LHR'))).status).toBe(404);
  });
});
