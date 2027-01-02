import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  GovUkContentApiFetcher,
  HttpGuideSourceFetcher,
  MockGuideSourceFetcher,
  type NotificationMessage,
  type Notifier,
  type Recipient,
} from '@travelapp/core';
import { createPrismaClient, visaGuideRepo } from '@travelapp/db';
import { runGuideSourceCheck } from './guide-sources';

const hasDb = !!process.env.DATABASE_URL;
const P = 'TM'; // test-owned passport: the seeded AZ guides are never touched
const ADMIN = 'guide-owner@example.test';
const URL_A = 'https://www.gov.uk/test-guide-source-a';
const URL_B = 'https://travel.state.gov/content/travel/en/test-guide-source-b.html';
const URL_VFS = 'https://visa.vfsglobal.com/aze/en/test-guide-source';

class Recorder implements Notifier {
  readonly channel = 'email' as const;
  readonly name = 'recorder';
  sent: { to: string | null; m: NotificationMessage }[] = [];
  canReach(r: Recipient) {
    return !!r.email;
  }
  async send(r: Recipient, m: NotificationMessage) {
    this.sent.push({ to: r.email, m });
  }
}

const ok = (hash: string) => ({
  status: 'ok' as const,
  contentHash: hash,
  excerpt: `text ${hash}`,
});

describe.skipIf(!hasDb)('guide-source-check (integration, mocked fetch)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const ids: Record<string, string> = {};
  const day = (n: number) => new Date(Date.UTC(2027, 0, 1 + n, 8));
  const urls = [URL_A, URL_B, URL_VFS];

  const cleanup = async () => {
    await db.visaGuide.deleteMany({ where: { passportCountryCode: P } });
    await db.guideSourceSnapshot.deleteMany({ where: { url: { in: urls } } });
    await db.guideSourceRun.deleteMany({});
  };

  beforeAll(async () => {
    await cleanup();
    const make = async (
      key: string,
      destinationCode: string,
      sourceUrl: string,
      published: boolean,
    ) => {
      const g = await db.visaGuide.create({
        data: {
          passportCountryCode: P,
          destinationCode,
          sourceUrl,
          lastVerifiedAt: new Date(),
          verifiedBy: 'admin@example.test',
          status: published ? 'published' : 'draft',
          published: published
            ? {
                version: 1,
                intro: { az: 'Köhnə mətn' },
                officialApplyUrl: null,
                feesSourceUrl: null,
                sourceUrl,
                formCode: null,
                steps: [],
                mistakes: [],
                fees: [],
              }
            : undefined,
        },
      });
      ids[key] = g.id;
    };
    await make('a1', 'GB', URL_A, true);
    await make('a2', 'FR', URL_A, false);
    await make('b', 'US', URL_B, true);
    await make('vfs', 'DE', URL_VFS, false);
  });
  beforeEach(async () => {
    await db.guideSourceRun.deleteMany({});
  });
  afterAll(async () => {
    await cleanup();
    await db.$disconnect();
  });

  const deps = (fetcher: MockGuideSourceFetcher, rec: Recorder, now: Date) => ({
    db,
    fetcher,
    notifiers: [rec],
    siteUrl: 'https://travel.example',
    adminEmails: new Set([ADMIN]),
    intervalDays: 7,
    now,
    urls,
    log: () => undefined,
  });
  const reason = async (key: string) =>
    (await db.visaGuide.findUniqueOrThrow({ where: { id: ids[key] ?? '' } })).reviewReason;

  it('baseline, unchanged, changed → flags every record using the URL and notifies once', async () => {
    const rec = new Recorder();
    const fetcher = new MockGuideSourceFetcher({ [URL_A]: ok('a1'), [URL_B]: ok('b1') });

    // First run: baseline only, nothing flagged, no notice. The VFS URL is never requested.
    const first = await runGuideSourceCheck(deps(fetcher, rec, day(0)));
    expect(first).toMatchObject({ ran: true, checked: 2, changed: 0, skipped: 1, flagged: 0 });
    expect(fetcher.calls.sort()).toEqual([URL_A, URL_B].sort());
    expect(rec.sent).toHaveLength(0);

    // Not due again within 7 days.
    const early = await runGuideSourceCheck(deps(fetcher, rec, day(3)));
    expect(early).toMatchObject({ ran: false, reason: 'not_due' });
    expect(fetcher.calls).toHaveLength(2);

    // Unchanged hash: no flag.
    await db.guideSourceRun.deleteMany({});
    const same = await runGuideSourceCheck(deps(fetcher, rec, day(8)));
    expect(same).toMatchObject({ ran: true, changed: 0, flagged: 0 });
    expect(await reason('a1')).toBeNull();

    // Changed hash for URL_A: both records using it are flagged, URL_B's is not.
    fetcher.set(URL_A, ok('a2'));
    await db.guideSourceRun.deleteMany({});
    const changed = await runGuideSourceCheck(deps(fetcher, rec, day(16)));
    expect(changed).toMatchObject({ ran: true, changed: 1, flagged: 2 });
    expect(await reason('a1')).toBe('source_changed');
    expect(await reason('a2')).toBe('source_changed');
    expect(await reason('b')).toBeNull();
    expect(fetcher.calls.filter((u) => u === URL_A)).toHaveLength(3); // one request per run

    const mine = rec.sent.filter((s) => s.to === ADMIN);
    expect(mine).toHaveLength(1);
    expect(mine[0]?.m.url).toBe('https://travel.example/az/admin/visa-guides');

    // Users still see the last published text: nothing was edited or published.
    const a1 = await db.visaGuide.findUniqueOrThrow({ where: { id: ids.a1 ?? '' } });
    expect(a1.published).toMatchObject({ intro: { az: 'Köhnə mətn' } });
    expect(a1.status).toBe('published');
    const snap = await visaGuideRepo.getSnapshot(db, URL_A);
    expect(snap).toMatchObject({
      status: 'changed',
      previousExcerpt: 'text a1',
      excerpt: 'text a2',
    });

    // Flagged records come first in the admin queue.
    const queue = await visaGuideRepo.adminListGuides(db);
    const firstOther = queue.findIndex((g) => g.review !== 'source_changed');
    const idx = queue.findIndex((g) => g.id === ids.a1);
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(firstOther === -1 || idx < firstOther).toBe(true);
  });

  it('marks records source_unreachable after 3 failed runs in a row', async () => {
    const rec = new Recorder();
    const fetcher = new MockGuideSourceFetcher({
      [URL_A]: ok('a2'),
      [URL_B]: { status: 'error', error: 'HTTP 503' },
    });
    for (const [i, n] of [20, 28].entries()) {
      await db.guideSourceRun.deleteMany({});
      const r = await runGuideSourceCheck(deps(fetcher, rec, day(n)));
      expect(r.unreachable).toBe(0);
      expect((await visaGuideRepo.getSnapshot(db, URL_B))?.failCount).toBe(i + 1);
    }
    expect(await reason('b')).toBeNull();
    await db.guideSourceRun.deleteMany({});
    const third = await runGuideSourceCheck(deps(fetcher, rec, day(36)));
    expect(third).toMatchObject({ unreachable: 1 });
    expect(await reason('b')).toBe('source_unreachable');
    expect(rec.sent.filter((s) => s.to === ADMIN)).toHaveLength(1);
  });

  it('runs one at a time', async () => {
    const run = await visaGuideRepo.startSourceRun(db, 7, day(50));
    expect(run).toHaveProperty('id');
    const second = await runGuideSourceCheck(
      deps(new MockGuideSourceFetcher(), new Recorder(), day(50)),
    );
    expect(second).toMatchObject({ ran: false, reason: 'locked' });
  });
});

// ---------- HTTP fetchers with a fake network ----------

interface Call {
  url: string;
  headers: Record<string, string>;
}

function fakeNet(routes: Record<string, () => Response>) {
  const calls: Call[] = [];
  const fetchFn = async (input: string, init?: RequestInit) => {
    calls.push({ url: input, headers: { ...(init?.headers as Record<string, string>) } });
    const route = routes[input];
    return route ? route() : new Response('not found', { status: 404 });
  };
  return { calls, fetchFn };
}

const html = (body: string) =>
  new Response(
    `<html><head><title>x</title><script>var t=${Date.now()}</script></head><body><nav>Menu</nav><main>${body}</main><footer>f</footer></body></html>`,
    { status: 200, headers: { etag: '"v1"', 'content-type': 'text/html' } },
  );

describe('HttpGuideSourceFetcher (fake HTTP)', () => {
  const noWait = { sleep: async () => undefined, hostDelayMs: 0 };

  it('sends the plain User-Agent, one request per page, and hashes the main text only', async () => {
    const net = fakeNet({
      'https://mfa.example.gov/robots.txt': () =>
        new Response('User-agent: *\nDisallow: /private/'),
      'https://mfa.example.gov/visa': () => html('<h1>Visa</h1><p>Fee &amp; time</p>'),
    });
    const f = new HttpGuideSourceFetcher({ fetch: net.fetchFn, ...noWait });
    const a = await f.check('https://mfa.example.gov/visa', null);
    expect(a.status).toBe('ok');
    expect(a.excerpt).toBe('Visa Fee & time');
    const b = await f.check('https://mfa.example.gov/visa', null);
    // Scripts / navigation differ between loads, the main text does not.
    expect(b.contentHash).toBe(a.contentHash);
    const pageCalls = net.calls.filter((c) => c.url.endsWith('/visa'));
    expect(pageCalls).toHaveLength(2); // one per check
    expect(net.calls.filter((c) => c.url.endsWith('/robots.txt'))).toHaveLength(1); // cached
    for (const c of net.calls) {
      expect(c.headers['User-Agent']).toBe('freevisly-guide-check/1.0');
      expect(JSON.stringify(c.headers)).not.toMatch(/@|cookie|authorization/i);
    }
  });

  it('skips pages disallowed by robots.txt without requesting them', async () => {
    const net = fakeNet({
      'https://mfa.example.gov/robots.txt': () =>
        new Response(
          'User-agent: freevisly-guide-check\nDisallow: /consular/\n\nUser-agent: *\nDisallow:',
        ),
      'https://mfa.example.gov/consular/visa': () => html('secret'),
    });
    const f = new HttpGuideSourceFetcher({ fetch: net.fetchFn, ...noWait });
    expect((await f.check('https://mfa.example.gov/consular/visa', null)).status).toBe(
      'blocked_by_robots',
    );
    expect(net.calls.map((c) => c.url)).toEqual(['https://mfa.example.gov/robots.txt']);
  });

  it('uses conditional GET and never requests application systems', async () => {
    const net = fakeNet({
      'https://mfa.example.gov/robots.txt': () => new Response('', { status: 404 }),
      'https://mfa.example.gov/visa': () => new Response(null, { status: 304 }),
    });
    const f = new HttpGuideSourceFetcher({ fetch: net.fetchFn, ...noWait });
    const r = await f.check('https://mfa.example.gov/visa', {
      contentHash: 'abc',
      etag: '"v1"',
      lastModified: 'Mon, 01 Jan 2027 00:00:00 GMT',
      publicUpdatedAt: null,
    });
    expect(r.status).toBe('not_modified');
    const page = net.calls.find((c) => c.url.endsWith('/visa'));
    expect(page?.headers['If-None-Match']).toBe('"v1"');
    expect(page?.headers['If-Modified-Since']).toBe('Mon, 01 Jan 2027 00:00:00 GMT');

    for (const url of [
      'https://visa.vfsglobal.com/aze/en/fra',
      'https://ais.usvisa-info.com/en-az/niv',
      'https://ceac.state.gov/genniv/',
      'https://fr.tlscontact.com/az/BAK/index.php',
      'https://mfa.example.gov/appointment/book',
    ]) {
      expect((await f.check(url, null)).status).toBe('rejected');
    }
    expect(net.calls.some((c) => /vfs|usvisa|ceac|tlscontact|appointment/.test(c.url))).toBe(false);
  });
});

describe('GovUkContentApiFetcher (recorded response)', () => {
  // Shape of a real GOV.UK Content API response (trimmed); values are made up.
  const recorded = (updated: string, body: string) =>
    JSON.stringify({
      base_path: '/standard-visitor',
      title: 'Visit the UK as a Standard Visitor',
      description: 'Apply for a Standard Visitor visa',
      public_updated_at: updated,
      details: { parts: [{ title: 'Overview', slug: 'overview', body: `<p>${body}</p>` }] },
      links: { organisations: [{ title: 'UK Visas and Immigration' }] },
    });

  it('reads the Content API and flags a change in public_updated_at', async () => {
    let updated = '2026-11-01T10:00:00.000+00:00';
    const net = fakeNet({
      'https://www.gov.uk/robots.txt': () => new Response('User-agent: *\nDisallow: /search\n'),
      'https://www.gov.uk/api/content/standard-visitor': () =>
        new Response(recorded(updated, 'Same text'), {
          headers: { 'content-type': 'application/json' },
        }),
    });
    const f = new GovUkContentApiFetcher({
      fetch: net.fetchFn,
      sleep: async () => undefined,
      hostDelayMs: 0,
    });
    const first = await f.check('https://www.gov.uk/standard-visitor', null);
    expect(first).toMatchObject({ status: 'ok', publicUpdatedAt: updated });
    expect(net.calls.map((c) => c.url)).toContain(
      'https://www.gov.uk/api/content/standard-visitor',
    );
    expect(net.calls.some((c) => c.url === 'https://www.gov.uk/standard-visitor')).toBe(false);

    updated = '2026-12-20T09:00:00.000+00:00';
    const second = await f.check('https://www.gov.uk/standard-visitor', {
      contentHash: first.contentHash ?? null,
      publicUpdatedAt: first.publicUpdatedAt ?? null,
      etag: null,
      lastModified: null,
    });
    // Body text is identical: the change is seen through public_updated_at.
    expect(second.contentHash).toBe(first.contentHash);
    const { detectSourceChange } = await import('@travelapp/core');
    expect(
      detectSourceChange(
        {
          contentHash: first.contentHash ?? null,
          publicUpdatedAt: first.publicUpdatedAt ?? null,
          etag: null,
          lastModified: null,
        },
        second,
      ),
    ).toBe('changed');
  });
});

describe.skipIf(!hasDb)('guide-source-check: airport sources (integration, mocked fetch)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const CODE = 'QQA'; // test-owned airport code
  const URL_AP = 'https://www.gov.uk/test-airport-source';
  const day = (n: number) => new Date(Date.UTC(2027, 2, 1 + n, 8));
  const snapshot = { version: 1, code: CODE, name: { az: 'Köhnə ad' } };

  const cleanup = async () => {
    await db.airport.deleteMany({ where: { code: CODE } });
    await db.guideSourceSnapshot.deleteMany({ where: { url: URL_AP } });
    await db.guideSourceRun.deleteMany({});
  };
  beforeAll(async () => {
    await cleanup();
    await db.airport.create({
      data: {
        code: CODE,
        cityCode: CODE,
        countryCode: 'TM',
        name: { az: 'Test', en: 'Test', ru: 'Test', tr: 'Test' },
        timeZone: 'Asia/Baku',
        status: 'published',
        sourceUrl: URL_AP,
        lastVerifiedAt: new Date(),
        verifiedBy: 'admin@example.test',
        published: snapshot,
        publishedAt: new Date(),
      },
    });
  });
  afterAll(async () => {
    await cleanup();
    await db.$disconnect();
  });

  it('a changed airport source flags source_changed and leaves the published snapshot as is', async () => {
    const fetcher = new MockGuideSourceFetcher({ [URL_AP]: ok('x1') });
    const deps = (now: Date) => ({
      db,
      fetcher,
      notifiers: [new Recorder()],
      siteUrl: 'https://travel.example',
      adminEmails: new Set([ADMIN]),
      intervalDays: 7,
      now,
      urls: [URL_AP],
      log: () => undefined,
    });
    const base = await runGuideSourceCheck(deps(day(0)));
    expect(base).toMatchObject({ ran: true, checked: 1, flagged: 0 });

    fetcher.set(URL_AP, ok('x2'));
    await db.guideSourceRun.deleteMany({});
    const changed = await runGuideSourceCheck(deps(day(8)));
    expect(changed).toMatchObject({ ran: true, changed: 1, flagged: 1 });
    const a = await db.airport.findUniqueOrThrow({ where: { code: CODE } });
    expect(a.reviewReason).toBe('source_changed');
    expect(a.status).toBe('published');
    expect(a.published).toEqual(snapshot);
  });
});
