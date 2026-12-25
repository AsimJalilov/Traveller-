import { describe, expect, it, vi } from 'vitest';

const created: { kind: string; provider: string; context: unknown }[] = [];
vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({
  NextResponse: class extends Response {
    static override redirect(url: string, status: number) {
      return new Response(null, { status, headers: { Location: url } });
    }
  },
}));
vi.mock('@travelapp/db', () => ({
  getPrisma: () => ({
    affiliateClick: {
      create: async ({ data }: { data: { kind: string; provider: string; context: unknown } }) => {
        created.push(data);
      },
    },
  }),
}));
vi.mock('@/lib/auth/session', () => ({ getCurrentUser: async () => null }));
vi.mock('@/lib/rate-limit', () => ({
  clientIp: async () => '1.2.3.4',
  withinLimit: async () => true,
}));

const { GET } = await import('./route');

const go = (q: Record<string, string>) => {
  const url = new URL(`https://site.test/go?${new URLSearchParams(q)}`);
  return GET({ nextUrl: url } as never);
};

describe('/go affiliate redirect', () => {
  it('logs insurance clicks with provider and market, no personal data (AC12)', async () => {
    created.length = 0;
    const res = await go({
      p: 'mock-local',
      k: 'insurance',
      d: 'DE',
      m: 'local',
      u: 'https://example.com/mock-booking/insurance?country=DE&plan=0',
    });
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toMatch(/^https:\/\/example\.com\//);
    expect(created).toEqual([
      expect.objectContaining({
        kind: 'insurance',
        provider: 'mock-local',
        context: { destination: 'DE', market: 'local' },
      }),
    ]);
  });

  it('logs tour clicks; ignores unknown markets; refuses hosts not allowed for the provider', async () => {
    created.length = 0;
    await go({
      p: 'mock',
      k: 'tour',
      d: 'GE',
      m: 'x',
      u: 'https://example.com/mock-booking/tours',
    });
    expect(created[0]).toMatchObject({ kind: 'tour', context: { destination: 'GE' } });
    const bad = await go({ p: 'mock-local', k: 'insurance', u: 'https://evil.test/x' });
    expect(bad.status).toBe(404);
  });
});
