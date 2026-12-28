/**
 * Official sources of the visa application guide and the watcher that notices when they change.
 *
 * Only official information pages on an allowlist are ever read: GOV.UK (through its Content
 * API), travel.state.gov, the European Commission's home-affairs pages, EUR-Lex and foreign-ministry hosts
 * an admin added. VFS Global, TLScontact, BLS, CEAC and other application / appointment systems
 * are always refused, whatever the allowlist says. The watcher respects robots.txt, sends one
 * request per page per run with a plain User-Agent (no personal data), and never publishes or
 * edits anything: a change only flags the records that use the page for an admin.
 */

export type GuideSourceKind =
  | 'gov_uk'
  | 'us_state_dept'
  | 'eu_commission'
  | 'national_mfa'
  /** Azerbaijani government hosts (holiday calendar: president.az, *.gov.az). */
  | 'national_gov';

export interface GuideSourceHostEntry {
  host: string;
  sourceKind: GuideSourceKind;
}

export const GUIDE_SOURCE_USER_AGENT = 'TravelApp-guide-check/1.0';

/** Built-in official hosts (exact names). */
export const BUILTIN_GUIDE_HOSTS: readonly GuideSourceHostEntry[] = [
  { host: 'www.gov.uk', sourceKind: 'gov_uk' },
  { host: 'gov.uk', sourceKind: 'gov_uk' },
  { host: 'travel.state.gov', sourceKind: 'us_state_dept' },
  { host: 'home-affairs.ec.europa.eu', sourceKind: 'eu_commission' },
  // EUR-Lex, the EU's official law portal (e.g. the Visa Code and its Annex I form).
  { host: 'eur-lex.europa.eu', sourceKind: 'eu_commission' },
];

/** Hosts that may carry the `eu_commission` kind (an admin entry cannot claim it). */
const EU_HOSTS = new Set(['home-affairs.ec.europa.eu', 'eur-lex.europa.eu']);

/**
 * Application, appointment and booking systems: never fetched, never allowlisted.
 * Matched as the host itself or any subdomain of it.
 */
export const BLOCKED_GUIDE_HOSTS = [
  'vfsglobal.com',
  'vfsglobal.cn',
  'vfs-global.com',
  'tlscontact.com',
  'blsinternational.com',
  'blsspainvisa.com',
  'blsitalyvisa.com',
  'blsportugal.com',
  'ceac.state.gov',
  'usvisa-info.com',
  'ustraveldocs.com',
  'visas-immigration.service.gov.uk',
  'france-visas.gouv.fr',
  'videx.diplo.de',
  'service2.diplo.de',
] as const;

// Any host label starting with vfs / tlscontact / bls (e.g. blsitalyvisa.com, vfs.global).
const BLOCKED_LABEL = /(^|\.)(vfs|tlscontact|tls-contact|bls)[a-z0-9-]*\./i;
// Booking / application / account paths are refused even on an allowed host.
const BOOKING_PATH =
  /(^|\/)(appointments?|booking|book|schedule|scheduling|termin[a-z]*|rdv|rendez-vous|login|log-in|sign-?in|account|apply-online|online-application|application-form-online|ceac)(\/|$|[-_.?#])/i;

export type GuideSourceCheck =
  | { ok: true; kind: GuideSourceKind }
  | { ok: false; reason: 'invalid' | 'blocked' | 'bookingPath' | 'notAllowed' };

/** Host is an application / appointment system (never allowed, never added to the allowlist). */
export function isBlockedGuideHost(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, '');
  return (
    BLOCKED_GUIDE_HOSTS.some((d) => h === d || h.endsWith(`.${d}`)) || BLOCKED_LABEL.test(`${h}.`)
  );
}

/** A plain host name an admin may add (no scheme, path, port or wildcard). */
export function normalizeGuideHost(raw: string): string | null {
  const h = raw.trim().toLowerCase().replace(/\.$/, '');
  if (!/^(?=.{4,200}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(h)) return null;
  return h;
}

export function isAllowedGuideSource(
  url: string,
  hosts: readonly GuideSourceHostEntry[] = [],
): GuideSourceCheck {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) {
    return { ok: false, reason: 'invalid' };
  }
  const host = u.hostname.toLowerCase();
  if (isBlockedGuideHost(host)) return { ok: false, reason: 'blocked' };
  if (BOOKING_PATH.test(u.pathname)) return { ok: false, reason: 'bookingPath' };
  const entry =
    BUILTIN_GUIDE_HOSTS.find((h) => h.host === host) ??
    hosts.find((h) => h.host.toLowerCase() === host);
  if (!entry) return { ok: false, reason: 'notAllowed' };
  if (entry.sourceKind === 'eu_commission' && !EU_HOSTS.has(host)) {
    return { ok: false, reason: 'notAllowed' };
  }
  return { ok: true, kind: entry.sourceKind };
}

/** Refused whatever the allowlist says: not https, an application system or a booking path. */
export function isRefusedGuideSource(url: string): boolean {
  const r = isAllowedGuideSource(url, [{ host: hostOf(url), sourceKind: 'national_mfa' }]);
  return !r.ok;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}

export function isGovUkUrl(url: string): boolean {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return h === 'www.gov.uk' || h === 'gov.uk';
  } catch {
    return false;
  }
}

/** GOV.UK Content API address of a gov.uk page (https://www.gov.uk/api/content/<path>). */
export function govUkContentApiUrl(url: string): string {
  const u = new URL(url);
  const path = u.pathname.replace(/\/+$/, '') || '/';
  return `https://www.gov.uk/api/content${path === '/' ? '' : path}`;
}

// ---------- Fetch results and change detection ----------

export type GuideSourceStatus = 'ok' | 'not_modified' | 'blocked_by_robots' | 'rejected' | 'error';

export interface GuideSourceResult {
  status: GuideSourceStatus;
  contentHash?: string;
  /** GOV.UK Content API `public_updated_at`. */
  publicUpdatedAt?: string | null;
  etag?: string | null;
  lastModified?: string | null;
  /** Start of the readable text (for the admin's old/new comparison). */
  excerpt?: string;
  error?: string;
}

export interface GuideSourcePrevious {
  contentHash: string | null;
  publicUpdatedAt: string | null;
  etag: string | null;
  lastModified: string | null;
}

export interface GuideSourceFetcher {
  readonly name: string;
  check(url: string, previous: GuideSourcePrevious | null): Promise<GuideSourceResult>;
}

export type SourceChange = 'baseline' | 'unchanged' | 'changed' | 'failed' | 'blocked';

/** Compares a new fetch with the stored snapshot. The first successful fetch is the baseline. */
export function detectSourceChange(
  previous: GuideSourcePrevious | null,
  next: GuideSourceResult,
): SourceChange {
  if (next.status === 'not_modified') return previous?.contentHash ? 'unchanged' : 'baseline';
  if (next.status === 'blocked_by_robots' || next.status === 'rejected') return 'blocked';
  if (next.status === 'error') return 'failed';
  if (!previous?.contentHash) return 'baseline';
  if (
    previous.publicUpdatedAt &&
    next.publicUpdatedAt &&
    previous.publicUpdatedAt !== next.publicUpdatedAt
  ) {
    return 'changed';
  }
  return previous.contentHash !== next.contentHash ? 'changed' : 'unchanged';
}

/** Fetch errors in a row after which records get `source_unreachable`. */
export const GUIDE_SOURCE_MAX_FAILURES = 3;

export function parseGuideCheckDays(value: string | undefined): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 60 ? n : 7;
}

// ---------- Text extraction and hashing ----------

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1));
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/**
 * Readable main text of an HTML page, normalised so layout changes (menus, scripts, spacing)
 * do not count as a change: <main> or <article> when present, without scripts, navigation,
 * headers, footers and forms.
 */
export function extractReadableText(html: string): string {
  let s = html.replace(/<!--[\s\S]*?-->/g, ' ');
  s = s.replace(/<(script|style|noscript|svg|template|head)\b[\s\S]*?<\/\1\s*>/gi, ' ');
  const main =
    /<main\b[^>]*>([\s\S]*?)<\/main\s*>/i.exec(s) ??
    /<article\b[^>]*>([\s\S]*?)<\/article\s*>/i.exec(s);
  if (main?.[1]) s = main[1];
  s = s.replace(/<(nav|header|footer|form|aside)\b[\s\S]*?<\/\1\s*>/gi, ' ');
  s = s.replace(/<[^>]+>/g, ' ');
  return decodeEntities(s).replace(/\s+/g, ' ').trim();
}

/** Strips HTML from Content API strings (GOV.UK `details.body` is HTML). */
function collectStrings(value: unknown, out: string[], depth = 0): void {
  if (depth > 6 || out.length > 2000) return;
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const v of value) collectStrings(v, out, depth + 1);
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (k === 'links' || k === 'change_history' || k === 'updated_at') continue;
      collectStrings(v, out, depth + 1);
    }
  }
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const EXCERPT = 600;
const excerptOf = (text: string) => (text.length > EXCERPT ? `${text.slice(0, EXCERPT)}…` : text);

// ---------- robots.txt ----------

interface RobotsRule {
  allow: boolean;
  path: string;
}

/** Rules that apply to our agent (its own group, else `*`). Empty = everything allowed. */
export function parseRobots(txt: string, agent = GUIDE_SOURCE_USER_AGENT): RobotsRule[] {
  const me = agent.toLowerCase().split('/')[0] ?? '';
  const groups: { agents: string[]; rules: RobotsRule[] }[] = [];
  let current: { agents: string[]; rules: RobotsRule[] } | null = null;
  let lastWasAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const key = (m[1] ?? '').toLowerCase();
    const value = (m[2] ?? '').trim();
    if (key === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (key === 'disallow' && value) current.rules.push({ allow: false, path: value });
    if (key === 'allow' && value) current.rules.push({ allow: true, path: value });
  }
  const own = groups.filter((g) => g.agents.some((a) => a !== '*' && me.startsWith(a)));
  const chosen = own.length ? own : groups.filter((g) => g.agents.includes('*'));
  return chosen.flatMap((g) => g.rules);
}

function ruleMatches(rulePath: string, path: string): boolean {
  const anchored = rulePath.endsWith('$');
  const body = anchored ? rulePath.slice(0, -1) : rulePath;
  const re = new RegExp(
    `^${body
      .split('*')
      .map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
      .join('.*')}${anchored ? '$' : ''}`,
  );
  return re.test(path);
}

/** Longest matching rule wins; on a tie Allow wins (RFC 9309). */
export function robotsAllows(rules: readonly RobotsRule[], pathAndQuery: string): boolean {
  let best: RobotsRule | null = null;
  for (const r of rules) {
    if (!ruleMatches(r.path, pathAndQuery)) continue;
    if (
      !best ||
      r.path.length > best.path.length ||
      (r.path.length === best.path.length && r.allow)
    ) {
      best = r;
    }
  }
  return best ? best.allow : true;
}

// ---------- Fetchers ----------

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export interface HttpFetcherOptions {
  fetch?: FetchFn;
  userAgent?: string;
  /** Pause between requests to the same host (default 3 s). */
  hostDelayMs?: number;
  /** robots.txt cache per host (default 24 h). */
  robotsTtlMs?: number;
  timeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

/** Shared politeness: robots.txt cache, per-host spacing, User-Agent, timeouts. */
class PoliteClient {
  private readonly robots = new Map<string, { rules: RobotsRule[]; at: number }>();
  private readonly lastHit = new Map<string, number>();
  readonly fetchFn: FetchFn;
  readonly userAgent: string;
  private readonly hostDelayMs: number;
  private readonly robotsTtlMs: number;
  private readonly timeoutMs: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;

  constructor(o: HttpFetcherOptions = {}) {
    this.fetchFn = o.fetch ?? ((input, init) => fetch(input, init));
    this.userAgent = o.userAgent ?? GUIDE_SOURCE_USER_AGENT;
    this.hostDelayMs = o.hostDelayMs ?? 3000;
    this.robotsTtlMs = o.robotsTtlMs ?? 24 * 3_600_000;
    this.timeoutMs = o.timeoutMs ?? 20_000;
    this.sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.now = o.now ?? (() => Date.now());
  }

  async get(url: string, headers: Record<string, string> = {}): Promise<Response> {
    const host = new URL(url).host;
    const last = this.lastHit.get(host);
    if (last !== undefined) {
      const wait = last + this.hostDelayMs - this.now();
      if (wait > 0) await this.sleep(wait);
    }
    this.lastHit.set(host, this.now());
    return this.fetchFn(url, {
      method: 'GET',
      redirect: 'manual',
      headers: { 'User-Agent': this.userAgent, ...headers },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
  }

  /** Whether robots.txt lets us read the page; robots.txt itself is cached per host. */
  async allowed(url: string): Promise<boolean> {
    const u = new URL(url);
    const cached = this.robots.get(u.origin);
    let rules = cached && this.now() - cached.at < this.robotsTtlMs ? cached.rules : null;
    if (!rules) {
      const res = await this.get(`${u.origin}/robots.txt`, { Accept: 'text/plain' });
      if (res.status >= 500) throw new Error(`robots.txt HTTP ${res.status}`);
      // A missing robots.txt (4xx) allows everything.
      rules = res.ok ? parseRobots(await res.text(), this.userAgent) : [];
      this.robots.set(u.origin, { rules, at: this.now() });
    }
    return robotsAllows(rules, `${u.pathname}${u.search}`);
  }
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 280);

function conditionalHeaders(previous: GuideSourcePrevious | null): Record<string, string> {
  const h: Record<string, string> = {};
  if (previous?.contentHash && previous.etag) h['If-None-Match'] = previous.etag;
  if (previous?.contentHash && previous.lastModified)
    h['If-Modified-Since'] = previous.lastModified;
  return h;
}

function httpFailure(res: Response): GuideSourceResult {
  if (res.status >= 300 && res.status < 400) {
    return {
      status: 'error',
      error: `redirect ${res.status} → ${res.headers.get('location') ?? '?'}`,
    };
  }
  return { status: 'error', error: `HTTP ${res.status}` };
}

/** Official HTML pages: one conditional GET, readable text extracted, normalised and hashed. */
export class HttpGuideSourceFetcher implements GuideSourceFetcher {
  readonly name: string = 'http';
  protected readonly client: PoliteClient;

  constructor(options: HttpFetcherOptions = {}) {
    this.client = new PoliteClient(options);
  }

  async check(url: string, previous: GuideSourcePrevious | null): Promise<GuideSourceResult> {
    if (isRefusedGuideSource(url)) {
      return { status: 'rejected', error: 'not an official information page' };
    }
    try {
      if (!(await this.client.allowed(url))) return { status: 'blocked_by_robots' };
      const res = await this.client.get(url, {
        Accept: 'text/html,application/xhtml+xml',
        ...conditionalHeaders(previous),
      });
      if (res.status === 304) return { status: 'not_modified' };
      if (!res.ok) return httpFailure(res);
      const text = extractReadableText(await res.text());
      if (!text) return { status: 'error', error: 'empty page' };
      return {
        status: 'ok',
        contentHash: await sha256Hex(text),
        etag: res.headers.get('etag'),
        lastModified: res.headers.get('last-modified'),
        excerpt: excerptOf(text),
      };
    } catch (e) {
      return { status: 'error', error: errorText(e) };
    }
  }
}

/**
 * gov.uk pages through the GOV.UK Content API (`/api/content/<path>`): `public_updated_at`
 * plus a hash of the page text. Either one changing counts as a change.
 */
export class GovUkContentApiFetcher implements GuideSourceFetcher {
  readonly name = 'govuk-content-api';
  private readonly client: PoliteClient;

  constructor(options: HttpFetcherOptions = {}) {
    this.client = new PoliteClient(options);
  }

  async check(url: string, previous: GuideSourcePrevious | null): Promise<GuideSourceResult> {
    if (!isGovUkUrl(url) || !isAllowedGuideSource(url).ok) {
      return { status: 'rejected', error: 'not a gov.uk information page' };
    }
    const api = govUkContentApiUrl(url);
    try {
      if (!(await this.client.allowed(api))) return { status: 'blocked_by_robots' };
      const res = await this.client.get(api, {
        Accept: 'application/json',
        ...conditionalHeaders(previous),
      });
      if (res.status === 304) return { status: 'not_modified' };
      if (!res.ok) return httpFailure(res);
      const body = (await res.json()) as {
        title?: unknown;
        description?: unknown;
        public_updated_at?: unknown;
        details?: unknown;
      };
      const parts: string[] = [];
      collectStrings([body.title, body.description, body.details], parts);
      const text = parts
        .map((p) => extractReadableText(p))
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      return {
        status: 'ok',
        contentHash: await sha256Hex(text),
        publicUpdatedAt: typeof body.public_updated_at === 'string' ? body.public_updated_at : null,
        etag: res.headers.get('etag'),
        lastModified: res.headers.get('last-modified'),
        excerpt: excerptOf(text),
      };
    } catch (e) {
      return { status: 'error', error: errorText(e) };
    }
  }
}

/** gov.uk → Content API, everything else → HTML page. */
export class OfficialGuideSourceFetcher implements GuideSourceFetcher {
  readonly name = 'official';
  private readonly govuk: GovUkContentApiFetcher;
  private readonly http: HttpGuideSourceFetcher;

  constructor(options: HttpFetcherOptions = {}) {
    this.govuk = new GovUkContentApiFetcher(options);
    this.http = new HttpGuideSourceFetcher(options);
  }

  check(url: string, previous: GuideSourcePrevious | null) {
    return isGovUkUrl(url) ? this.govuk.check(url, previous) : this.http.check(url, previous);
  }
}

/** Fixed answers per URL (tests and local runs without network). Records every call. */
export class MockGuideSourceFetcher implements GuideSourceFetcher {
  readonly name = 'mock';
  readonly calls: string[] = [];

  constructor(
    private readonly answers: Record<string, GuideSourceResult | (() => GuideSourceResult)> = {},
  ) {}

  set(url: string, answer: GuideSourceResult) {
    this.answers[url] = answer;
  }

  async check(url: string): Promise<GuideSourceResult> {
    this.calls.push(url);
    const a = this.answers[url];
    if (!a) return { status: 'ok', contentHash: await sha256Hex(`mock:${url}`), excerpt: 'mock' };
    return typeof a === 'function' ? a() : a;
  }
}

/** GUIDE_SOURCE_FETCHER=mock keeps the job offline (local dev); default reads official pages. */
export function createGuideSourceFetcher(
  env: Record<string, string | undefined> = {},
): GuideSourceFetcher {
  return env.GUIDE_SOURCE_FETCHER === 'mock'
    ? new MockGuideSourceFetcher()
    : new OfficialGuideSourceFetcher();
}
