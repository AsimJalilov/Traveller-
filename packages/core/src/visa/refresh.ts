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
  fetchRules(passportCountryCode: string): Promise<SourceRule[]>;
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

const WIKIPEDIA_PAGES: Record<string, string> = {
  AZ: 'Visa_requirements_for_Azerbaijani_citizens',
  UZ: 'Visa_requirements_for_Uzbek_citizens',
  KZ: 'Visa_requirements_for_Kazakhstani_citizens',
  KG: 'Visa_requirements_for_Kyrgyzstani_citizens',
  GE: 'Visa_requirements_for_Georgian_citizens',
  TR: 'Visa_requirements_for_Turkish_citizens',
};

/**
 * Reads the "Visa requirements for … citizens" table from Wikipedia (Timatic-based),
 * through its plain wikitext endpoint. This is an encyclopedia page, not a consulate or
 * visa-centre website, and it is read at most a few times a month.
 */
export class WikipediaVisaRuleSource implements VisaRuleSource {
  readonly name = 'wikipedia';
  constructor(
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly base = 'https://en.wikipedia.org',
  ) {}

  sourceUrl(passportCountryCode: string): string | null {
    const page = WIKIPEDIA_PAGES[passportCountryCode];
    return page ? `${this.base}/wiki/${page}` : null;
  }

  async fetchRules(passportCountryCode: string): Promise<SourceRule[]> {
    const page = WIKIPEDIA_PAGES[passportCountryCode];
    if (!page) throw new VisaSourceUnavailableError(`no page for passport ${passportCountryCode}`);
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.base}/w/index.php?title=${page}&action=raw`, {
        headers: { 'User-Agent': 'TravelApp-visa-refresh/1.0' },
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      throw new VisaSourceUnavailableError(`request failed: ${(error as Error).message}`);
    }
    if (!res.ok) throw new VisaSourceUnavailableError(`HTTP ${res.status}`);
    return parseWikipediaVisaTable(await res.text());
  }
}

/** Countries whose row has no Timatic reference to read the code from. */
const NAME_TO_CODE: Record<string, string> = { Montenegro: 'ME' };

/** Maps a requirement label from the table to our visa type; null when unknown. */
export function labelToVisaType(label: string): VisaType | null {
  const l = label.trim().toLowerCase();
  if (l === 'visa not required') return 'visa_free';
  if (/conditional|special permit|^visa required|online visa required/.test(l))
    return /online visa required/.test(l) ? 'evisa' : 'visa_required';
  if (
    /^(electronic travel authori[sz]ation|eta|electronic border system|eta \/ visa on arrival)$/.test(
      l,
    )
  )
    return 'eta';
  if (/on arrival|e-voa/.test(l)) return 'visa_on_arrival';
  if (/evisa|online visa|pre-registration/.test(l)) return 'evisa';
  return null;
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

/** Parses the wikitext table rows ({{flag|X}} | {{yes|label}} | stay | notes). */
export function parseWikipediaVisaTable(wikitext: string): SourceRule[] {
  const rules = new Map<string, SourceRule>();
  for (const block of wikitext.split(/\n\|-/)) {
    const cells = block
      .split('\n')
      .filter((l) => l.startsWith('|') && !l.startsWith('|-') && !l.startsWith('|}'))
      .map((l) => l.slice(1).trim());
    const flagCell = cells.findIndex((c) => /^\{\{flag\|/i.test(c));
    if (flagCell < 0) continue;
    const req = cells[flagCell + 1] ?? '';
    const name = /\{\{flag\|([^}|]+)/i.exec(cells[flagCell] ?? '')?.[1]?.trim() ?? '';
    const code = /destination=([A-Z]{2})/.exec(req)?.[1] ?? NAME_TO_CODE[name];
    const label = /^\{\{\s*[\w/-]+\s*\|\s*([^}|]+)/.exec(req)?.[1];
    if (!code || !label) continue;
    const type = labelToVisaType(label);
    if (!type) continue;
    const url = /url=\s*(https?:\/\/[^\s|}]+)/.exec(req)?.[1] ?? null;
    rules.set(code, {
      destinationCode: code,
      type,
      maxStayDays: type === 'visa_required' ? null : parseStay(cells[flagCell + 2] ?? ''),
      evisaUrl:
        url && type !== 'visa_free' && type !== 'visa_required'
          ? url.replace(/^http:/, 'https:')
          : null,
    });
  }
  return [...rules.values()];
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
