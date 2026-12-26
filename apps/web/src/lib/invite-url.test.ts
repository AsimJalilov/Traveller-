import { afterEach, describe, expect, it, vi } from 'vitest';

const hdrs = new Map<string, string>();
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  headers: async () => ({ get: (k: string) => hdrs.get(k) ?? null }),
}));

const { inviteBaseUrl } = await import('./invite-url');

describe('inviteBaseUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    hdrs.clear();
  });

  it('production with a site URL: always the site URL, never the Host header', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://travel.az');
    hdrs.set('host', 'localhost:3104');
    expect(await inviteBaseUrl()).toBe('https://travel.az');
  });

  it('no site URL on a local server: the request origin (loopback only)', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    vi.stubEnv('VERCEL', '');
    hdrs.set('host', 'localhost:3104');
    expect(await inviteBaseUrl()).toBe('http://localhost:3104');
    hdrs.set('host', 'evil.example');
    expect(await inviteBaseUrl()).toBe('http://localhost:3000');
  });

  it('next dev uses the request origin even with a site URL', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://travel.az');
    hdrs.set('host', '127.0.0.1:3105');
    expect(await inviteBaseUrl()).toBe('http://127.0.0.1:3105');
  });

  it('on Vercel without a site URL: the Vercel URL', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'app.vercel.app');
    hdrs.set('host', 'localhost:3104');
    expect(await inviteBaseUrl()).toBe('https://app.vercel.app');
  });
});
