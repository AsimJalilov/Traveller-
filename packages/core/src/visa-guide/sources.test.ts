import { describe, expect, it } from 'vitest';
import {
  detectSourceChange,
  extractReadableText,
  govUkContentApiUrl,
  isAllowedGuideSource,
  isBlockedGuideHost,
  normalizeGuideHost,
  parseGuideCheckDays,
  parseRobots,
  robotsAllows,
} from './sources';

const hosts = [{ host: 'www.auswaertiges-amt.de', sourceKind: 'national_mfa' as const }];

describe('isAllowedGuideSource', () => {
  it('accepts the official hosts and allowlisted ministry hosts', () => {
    expect(isAllowedGuideSource('https://www.gov.uk/standard-visitor')).toEqual({
      ok: true,
      kind: 'gov_uk',
    });
    expect(
      isAllowedGuideSource(
        'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visitor.html',
      ),
    ).toEqual({ ok: true, kind: 'us_state_dept' });
    expect(
      isAllowedGuideSource(
        'https://home-affairs.ec.europa.eu/policies/schengen-borders-and-visa/visa-policy_en',
      ),
    ).toEqual({ ok: true, kind: 'eu_commission' });
    expect(
      isAllowedGuideSource(
        'https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02009R0810-20200202',
      ),
    ).toEqual({ ok: true, kind: 'eu_commission' });
    // A lookalike or other europa.eu host is not built in.
    expect(isAllowedGuideSource('https://eur-lex.europa.eu.example.com/x')).toMatchObject({
      ok: false,
    });
    expect(isAllowedGuideSource('https://op.europa.eu/en/x')).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
    expect(isAllowedGuideSource('https://www.auswaertiges-amt.de/en/visa-service', hosts)).toEqual({
      ok: true,
      kind: 'national_mfa',
    });
  });

  it('always rejects VFS, TLScontact, BLS and CEAC, even when allowlisted', () => {
    const evil = [
      { host: 'visa.vfsglobal.com', sourceKind: 'national_mfa' as const },
      { host: 'ceac.state.gov', sourceKind: 'national_mfa' as const },
    ];
    for (const url of [
      'https://visa.vfsglobal.com/aze/en/deu',
      'https://fr.tlscontact.com/az/bak',
      'https://www.blsinternational.com/azerbaijan',
      'https://blsitalyvisa.com/azerbaijan',
      'https://ceac.state.gov/genniv/',
      'https://ais.usvisa-info.com/en-az/niv',
      'https://visas-immigration.service.gov.uk/product/uk-visit-visa',
    ]) {
      expect(isAllowedGuideSource(url, evil)).toEqual({ ok: false, reason: 'blocked' });
    }
  });

  it('rejects booking paths, other hosts, http and lookalikes', () => {
    expect(isAllowedGuideSource('https://www.gov.uk/book-visa-appointment')).toMatchObject({
      ok: false,
    });
    expect(isAllowedGuideSource('https://www.auswaertiges-amt.de/termin/visa', hosts)).toEqual({
      ok: false,
      reason: 'bookingPath',
    });
    expect(isAllowedGuideSource('https://example.com/visa')).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
    expect(isAllowedGuideSource('https://gov.uk.evil.com/visa')).toEqual({
      ok: false,
      reason: 'notAllowed',
    });
    expect(isAllowedGuideSource('http://www.gov.uk/standard-visitor')).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(isAllowedGuideSource('not a url')).toEqual({ ok: false, reason: 'invalid' });
  });

  it('helps the admin allowlist', () => {
    expect(isBlockedGuideHost('vfs.global')).toBe(true);
    expect(isBlockedGuideHost('www.diplomatie.gouv.fr')).toBe(false);
    expect(normalizeGuideHost(' WWW.Diplomatie.gouv.fr ')).toBe('www.diplomatie.gouv.fr');
    expect(normalizeGuideHost('https://x.gov/path')).toBeNull();
    expect(normalizeGuideHost('*.gov.pl')).toBeNull();
  });
});

describe('GOV.UK Content API', () => {
  it('maps a page to its Content API address', () => {
    expect(
      govUkContentApiUrl('https://www.gov.uk/standard-visitor/apply-standard-visitor-visa'),
    ).toBe('https://www.gov.uk/api/content/standard-visitor/apply-standard-visitor-visa');
    expect(govUkContentApiUrl('https://gov.uk/standard-visitor/')).toBe(
      'https://www.gov.uk/api/content/standard-visitor',
    );
  });
});

describe('robots.txt', () => {
  it('uses our own group, else *, longest match wins', () => {
    const txt =
      'User-agent: *\nDisallow: /private\nAllow: /private/visa$\n\nUser-agent: Other\nDisallow: /';
    const rules = parseRobots(txt);
    expect(robotsAllows(rules, '/public')).toBe(true);
    expect(robotsAllows(rules, '/private/x')).toBe(false);
    expect(robotsAllows(rules, '/private/visa')).toBe(true);
    const own = parseRobots(
      'User-agent: TravelApp-guide-check\nDisallow: /\n\nUser-agent: *\nDisallow:',
    );
    expect(robotsAllows(own, '/anything')).toBe(false);
    expect(robotsAllows(parseRobots(''), '/x')).toBe(true);
    expect(robotsAllows(parseRobots('User-agent: *\nDisallow: /*.pdf$'), '/a/b.pdf')).toBe(false);
  });
});

describe('detectSourceChange', () => {
  const prev = { contentHash: 'h1', publicUpdatedAt: '2026-01-01', etag: null, lastModified: null };
  it('baseline, unchanged, changed, failed, blocked', () => {
    expect(detectSourceChange(null, { status: 'ok', contentHash: 'h1' })).toBe('baseline');
    expect(
      detectSourceChange(prev, { status: 'ok', contentHash: 'h1', publicUpdatedAt: '2026-01-01' }),
    ).toBe('unchanged');
    expect(detectSourceChange(prev, { status: 'ok', contentHash: 'h2' })).toBe('changed');
    expect(
      detectSourceChange(prev, { status: 'ok', contentHash: 'h1', publicUpdatedAt: '2026-02-01' }),
    ).toBe('changed');
    expect(detectSourceChange(prev, { status: 'not_modified' })).toBe('unchanged');
    expect(detectSourceChange(prev, { status: 'error', error: 'x' })).toBe('failed');
    expect(detectSourceChange(prev, { status: 'blocked_by_robots' })).toBe('blocked');
  });
});

describe('extractReadableText', () => {
  it('keeps the main text without scripts, menus or footers', () => {
    const html =
      '<html><head><style>p{}</style></head><body><header>Top</header><nav>Menu</nav><main><h1>Visa</h1><!-- x --><script>1</script><p>Fee&nbsp;&#8364;90</p></main><footer>Foot</footer></body></html>';
    expect(extractReadableText(html)).toBe('Visa Fee €90');
  });
});

describe('parseGuideCheckDays', () => {
  it('defaults to 7', () => {
    expect(parseGuideCheckDays(undefined)).toBe(7);
    expect(parseGuideCheckDays('14')).toBe(14);
    expect(parseGuideCheckDays('0')).toBe(7);
  });
});
