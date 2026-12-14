import type { VisaType } from './types';

/** One entry rule as an external source reports it. */
export interface SourceRule {
  destinationCode: string;
  type: VisaType;
  maxStayDays: number | null;
  evisaUrl: string | null;
}

/** A public, non-consular data source that is read periodically to keep visa rules current. */
export interface VisaRuleSource {
  readonly name: string;
  /** Page people can open to check the data. */
  sourceUrl(passportCountryCode: string): string | null;
  /** countries: every country we know (ISO alpha-2 + alpha-3), to ask about one by one. */
  fetchRules(passportCountryCode: string, countries: SourceCountry[]): Promise<SourceRule[]>;
}

export interface SourceCountry {
  code: string;
  iso3: string;
}

export class VisaSourceUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VisaSourceUnavailableError';
  }
}

/** Fixed rules, for tests and for running without network access. */
export class MockVisaRuleSource implements VisaRuleSource {
  readonly name = 'mock';
  constructor(
    private readonly rules: SourceRule[],
    private readonly fail = false,
  ) {}
  sourceUrl() {
    return 'https://example.com/visa-source';
  }
  async fetchRules(): Promise<SourceRule[]> {
    if (this.fail) throw new VisaSourceUnavailableError('mock source is down');
    return this.rules.map((r) => ({ ...r }));
  }
}

/** Options the evisas.io Partner API returns for one destination. */
interface EvisasOption {
  type?: string;
  name?: string;
  max_stay?: number | string;
  max_stay_days?: number | string;
  stay?: number | string;
  duration?: number | string;
  apply_url?: string;
  url?: string;
}

/** Maps an evisas.io option label to our visa type; null when unknown. */
export function evisasOptionType(label: string): VisaType | null {
  const l = label.trim().toLowerCase();
  if (/visa[\s-]*free|not required|no visa/.test(l)) return 'visa_free';
  if (/\beta\b|travel authori[sz]ation|e-?ta\b/.test(l)) return 'eta';
  if (/on[\s-]*arrival|\bvoa\b/.test(l)) return 'visa_on_arrival';
  if (/e-?visa|online|electronic visa/.test(l)) return 'evisa';
  if (/embassy|consular|sticker|visa required|regular visa|paper visa/.test(l))
    return 'visa_required';
  return null;
}

/** The easiest option wins: visa-free, then ETA, visa on arrival, eVisa, embassy visa. */
const EASE: VisaType[] = ['visa_free', 'eta', 'visa_on_arrival', 'evisa', 'visa_required'];

function stayOf(o: EvisasOption): number | null {
  for (const v of [o.max_stay_days, o.max_stay, o.stay, o.duration]) {
    if (typeof v === 'number' && Number.isInteger(v) && v > 0) return v;
    if (typeof v === 'string') {
      const n = parseStay(v) ?? (/^\d+$/.test(v.trim()) ? Number(v) : null);
      if (n) return n;
    }
  }
  return null;
}

/** Turns one /v1/visa-options response into a rule; null when nothing usable is listed. */
export function evisasOptionsToRule(destinationCode: string, body: unknown): SourceRule | null {
  const options = (body as { options?: unknown } | null)?.options;
  if (!Array.isArray(options)) return null;
  let best: { type: VisaType; option: EvisasOption } | null = null;
  for (const raw of options) {
    if (!raw || typeof raw !== 'object') continue;
    const option = raw as EvisasOption;
    const type = evisasOptionType(String(option.type ?? option.name ?? ''));
    if (type && (!best || EASE.indexOf(type) < EASE.indexOf(best.type))) best = { type, option };
  }
  if (!best) return null;
  const url = best.option.apply_url ?? best.option.url ?? null;
  return {
    destinationCode,
    type: best.type,
    maxStayDays: best.type === 'visa_required' ? null : stayOf(best.option),
    evisaUrl:
      url && /^https:\/\//.test(url) && best.type !== 'visa_free' && best.type !== 'visa_required'
        ? url
        : null,
  };
}

export interface EvisasConfig {
  /** Partner API base URL from the evisas.io partner documentation (EVISAS_API_URL). */
  baseUrl?: string;
  /** Partner API key (EVISAS_API_KEY). Never logged. */
  apiKey?: string;
  fetchImpl?: typeof fetch;
  /** Pause between requests, to stay well inside the partner rate limit. */
  delayMs?: number;
  now?: () => Date;
}

/**
 * evisas.io Partner API (POST /v1/visa-options), one request per destination.
 * Its website terms forbid crawling, so only the partner API is used, never the web pages.
 */
export class EvisasVisaRuleSource implements VisaRuleSource {
  readonly name = 'evisas';
  private readonly fetchImpl: typeof fetch;
  constructor(private readonly config: EvisasConfig = {}) {
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  sourceUrl(passportCountryCode: string): string {
    return `https://evisas.io/visa-requirements/${passportCountryCode}`;
  }

  async fetchRules(passportCountryCode: string, countries: SourceCountry[]): Promise<SourceRule[]> {
    const destinations = countries.map((c) => c.code);
    const { apiKey, baseUrl } = this.config;
    if (!apiKey || !baseUrl)
      throw new VisaSourceUnavailableError(
        'evisas.io Partner API is not configured (EVISAS_API_URL, EVISAS_API_KEY)',
      );
    const endpoint = `${baseUrl.replace(/\/$/, '')}/v1/visa-options`;
    const travelDate = new Date((this.config.now?.() ?? new Date()).getTime() + 30 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const rules: SourceRule[] = [];
    let failures = 0;
    let lastError = '';
    for (const destination of destinations) {
      if (destination === passportCountryCode) continue;
      try {
        const res = await this.fetchImpl(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'User-Agent': 'TravelApp-visa-refresh/1.0',
          },
          body: JSON.stringify({
            destination,
            nationality: passportCountryCode,
            travel_date: travelDate,
            purpose: 'tourism',
            passengers: 1,
          }),
          signal: AbortSignal.timeout(20_000),
        });
        if (res.status === 401 || res.status === 403)
          throw new VisaSourceUnavailableError(
            `evisas.io rejected the API key (HTTP ${res.status})`,
          );
        if (res.status === 404) continue; // destination not covered
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const rule = evisasOptionsToRule(destination, await res.json());
        if (rule) rules.push(rule);
      } catch (error) {
        if (error instanceof VisaSourceUnavailableError) throw error;
        failures++;
        lastError = (error as Error).message;
      }
      if (this.config.delayMs) await new Promise((r) => setTimeout(r, this.config.delayMs));
    }
    const asked = destinations.filter((d) => d !== passportCountryCode).length;
    if (asked > 0 && failures / asked > 0.4)
      throw new VisaSourceUnavailableError(
        `evisas.io failed for ${failures} of ${asked} destinations (last: ${lastError})`,
      );
    return rules;
  }
}

/** "90 days" → 90, "3 months" → 90, "1 year" → 365; anything else → null. */
export function parseStay(text: string): number | null {
  let m = text.match(/(\d+)\s*days?/i);
  if (m) return Number(m[1]);
  m = text.match(/(\d+)\s*months?/i);
  if (m) return Number(m[1]) * 30;
  m = text.match(/(\d+)\s*years?/i);
  if (m) return Number(m[1]) * 365;
  return null;
}

/** Rules written by an import or this job; anything else was entered by a person. */
export function isAutoManaged(verifiedBy: string): boolean {
  return /^(Import|Auto):/.test(verifiedBy);
}

export interface StoredRule {
  destinationCode: string;
  type: VisaType;
  maxStayDays: number | null;
  evisaUrl: string | null;
  verifiedBy: string;
}

export interface RefreshPlan {
  /** Auto-managed rules whose data changed at the source: applied automatically. */
  updates: { destinationCode: string; before: StoredRule; after: SourceRule }[];
  /** Auto-managed rules the source confirms unchanged: only the verification date moves. */
  confirmed: string[];
  /** Rules a person entered that the source now contradicts: left as they are, sent to review. */
  conflicts: { destinationCode: string; stored: StoredRule; source: SourceRule }[];
  /** Stored rules the source no longer lists: sent to review for manual entry. */
  missing: string[];
  /** Destinations the source lists that we have no rule for. */
  added: SourceRule[];
}

/** The source must list at least this share of known rules, or the whole run is treated as failed. */
export const MIN_SOURCE_COVERAGE = 0.6;

export function sourceLooksBroken(stored: number, source: number): boolean {
  return stored > 0 && source < stored * MIN_SOURCE_COVERAGE;
}

function sameData(a: StoredRule, b: SourceRule) {
  return a.type === b.type && a.maxStayDays === b.maxStayDays;
}

export function planVisaRefresh(stored: StoredRule[], source: SourceRule[]): RefreshPlan {
  const bySource = new Map(source.map((r) => [r.destinationCode, r]));
  const plan: RefreshPlan = { updates: [], confirmed: [], conflicts: [], missing: [], added: [] };
  for (const rule of stored) {
    const s = bySource.get(rule.destinationCode);
    if (!s) {
      plan.missing.push(rule.destinationCode);
      continue;
    }
    if (isAutoManaged(rule.verifiedBy)) {
      if (sameData(rule, s) && (rule.evisaUrl === s.evisaUrl || !s.evisaUrl))
        plan.confirmed.push(rule.destinationCode);
      else plan.updates.push({ destinationCode: rule.destinationCode, before: rule, after: s });
    } else if (!sameData(rule, s)) {
      plan.conflicts.push({ destinationCode: rule.destinationCode, stored: rule, source: s });
    }
  }
  const known = new Set(stored.map((r) => r.destinationCode));
  plan.added = source.filter((r) => !known.has(r.destinationCode));
  return plan;
}
