import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({
  NextResponse: class extends Response {
    static override json(body: unknown, init?: { status?: number }) {
      return new this(JSON.stringify(body), { status: init?.status ?? 200 });
    }
  },
}));

describe('GET /api/v1/config features', () => {
  it('live routes are off by default (free: no paid Routes API)', async () => {
    vi.resetModules();
    delete process.env.TRANSIT_ROUTES_PROVIDER;
    const route = await import('./route');
    const body = (await (await route.GET()).json()) as { features: { liveRoutes: boolean } };
    expect(body.features.liveRoutes).toBe(false);
  });

  it('on only when explicitly enabled', async () => {
    vi.resetModules();
    process.env.TRANSIT_ROUTES_PROVIDER = 'mock';
    const route = await import('./route');
    const body = (await (await route.GET()).json()) as { features: { liveRoutes: boolean } };
    expect(body.features.liveRoutes).toBe(true);
    delete process.env.TRANSIT_ROUTES_PROVIDER;
  });
});
