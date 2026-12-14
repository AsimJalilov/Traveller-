import {
  parseStay,
  VisaSourceUnavailableError,
  type SourceCountry,
  type SourceRule,
  type VisaRuleSource,
} from './refresh';
import type { VisaType } from './types';

/** sherpa° Requirements API, Trips v3 (https://docs.joinsherpa.io). */
export const SHERPA_DEFAULT_URL = 'https://requirements-api.joinsherpa.com';

interface JsonApiRef {
  type?: string;
  id?: string;
}
interface Grouping {
  enforcement?: string;
  data?: JsonApiRef[];
}
interface InformationGroup {
  type?: string;
  enforcement?: string;
  groupings?: Grouping[];
}
interface Procedure {
  id?: string;
  type?: string;
  attributes?: {
    category?: string;
    subcategory?: string;
    enforcement?: string;
    documentTypes?: string[];
    travelPurposes?: string[];
    lengthOfStay?: { type?: string; value?: number; text?: string }[];
    sources?: { type?: string; url?: string }[];
  };
}

const EASE: VisaType[] = ['visa_free', 'eta', 'visa_on_arrival', 'evisa', 'visa_required'];

/** One procedure → our visa type; null when it is not about entry permission. */
export function sherpaProcedureType(p: Procedure): VisaType | null {
  const a = p.attributes ?? {};
  const docs = (a.documentTypes ?? []).map((d) => d.toUpperCase());
  if (a.enforcement === 'NOT_REQUIRED' || a.category === 'NO_VISA') return 'visa_free';
  if (docs.some((d) => /^(ETA|ESTA|ETIAS|K_ETA|NZETA|EVW|ETA_)/.test(d))) return 'eta';
  if (docs.includes('E_VISA') || docs.includes('EVISA')) return 'evisa';
  if (docs.includes('VISA') && a.subcategory === 'ON_ARRIVAL') return 'visa_on_arrival';
  if (docs.includes('EMBASSY_VISA') || docs.includes('VISA')) return 'visa_required';
  return null;
}

function stayDays(p: Procedure): number | null {
  for (const s of p.attributes?.lengthOfStay ?? []) {
    if (typeof s.value === 'number' && s.value > 0) {
      if (s.type === 'DAYS') return s.value;
      if (s.type === 'MONTHS') return s.value * 30;
      if (s.type === 'YEARS') return s.value * 365;
    }
    const n = parseStay(s.text ?? '');
    if (n) return n;
  }
  return null;
}

/** Reads the VISA_REQUIREMENTS group of a /v3/trips response (JSON:API, with `included`). */
export function sherpaTripToRule(destinationCode: string, body: unknown): SourceRule | null {
  const root = body as {
    data?: { attributes?: { informationGroups?: InformationGroup[] } };
    included?: Procedure[];
  } | null;
  const group = root?.data?.attributes?.informationGroups?.find(
    (g) => g.type === 'VISA_REQUIREMENTS',
  );
  if (!group) return null;
  const byId = new Map((root?.included ?? []).filter((i) => i.id).map((i) => [i.id, i]));
  const procedures = (group.groupings ?? [])
    .flatMap((g) => g.data ?? [])
    .filter((r) => r.type === 'PROCEDURE' && r.id)
    .map((r) => byId.get(r.id))
    .filter((p): p is Procedure => !!p)
    .filter((p) => {
      const purposes = p.attributes?.travelPurposes;
      return !purposes?.length || purposes.includes('TOURISM');
    });

  let best: { type: VisaType; procedure: Procedure | null } | null = null;
  for (const p of procedures) {
    const type = sherpaProcedureType(p);
    if (type && (!best || EASE.indexOf(type) < EASE.indexOf(best.type)))
      best = { type, procedure: p };
  }
  if (!best && group.enforcement === 'NOT_REQUIRED') best = { type: 'visa_free', procedure: null };
  if (!best) return null;

  // Only an official (government) link is stored, never a reseller link.
  const official =
    best.procedure?.attributes?.sources?.find(
      (s) => s.type === 'GOVERNMENT' && s.url?.startsWith('https://'),
    )?.url ?? null;
  return {
    destinationCode,
    type: best.type,
    maxStayDays: best.type === 'visa_required' || !best.procedure ? null : stayDays(best.procedure),
    evisaUrl: best.type === 'evisa' || best.type === 'eta' ? official : null,
  };
}

export interface SherpaConfig {
  /** x-api-key from sherpa° (SHERPA_API_KEY). Never logged. */
  apiKey?: string;
  /** SHERPA_API_URL; defaults to production. The sandbox is api-sandbox.joinsherpa.com. */
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  delayMs?: number;
  now?: () => Date;
}

/** Asks sherpa° about one trip per destination: passport country → destination, tourism. */
export class SherpaVisaRuleSource implements VisaRuleSource {
  readonly name = 'sherpa';
  private readonly fetchImpl: typeof fetch;
  constructor(private readonly config: SherpaConfig = {}) {
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  sourceUrl(): string {
    return 'https://www.joinsherpa.com';
  }

  async fetchRules(passportCountryCode: string, countries: SourceCountry[]): Promise<SourceRule[]> {
    const { apiKey } = this.config;
    if (!apiKey)
      throw new VisaSourceUnavailableError('sherpa° API is not configured (SHERPA_API_KEY)');
    const passport = countries.find((c) => c.code === passportCountryCode);
    if (!passport) throw new VisaSourceUnavailableError(`unknown passport ${passportCountryCode}`);
    const endpoint = `${(this.config.baseUrl || SHERPA_DEFAULT_URL).replace(/\/$/, '')}/v3/trips?include=procedure`;
    const date = new Date((this.config.now?.() ?? new Date()).getTime() + 30 * 86_400_000)
      .toISOString()
      .slice(0, 10);

    const rules: SourceRule[] = [];
    const targets = countries.filter((c) => c.code !== passportCountryCode);
    let failures = 0;
    let lastError = '';
    for (const destination of targets) {
      try {
        const res = await this.fetchImpl(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/vnd.api+json',
            Accept: 'application/vnd.api+json',
            'x-api-key': apiKey,
          },
          body: JSON.stringify({
            data: {
              type: 'TRIP',
              attributes: {
                locale: 'en-US',
                currency: 'USD',
                traveller: { passports: [passport.iso3], travelPurposes: ['TOURISM'] },
                travelNodes: [
                  {
                    type: 'ORIGIN',
                    locationCode: passport.iso3,
                    departure: { date, time: '10:00', travelMode: 'AIR' },
                  },
                  {
                    type: 'DESTINATION',
                    locationCode: destination.iso3,
                    arrival: { date, time: '18:00', travelMode: 'AIR' },
                  },
                ],
              },
            },
          }),
          signal: AbortSignal.timeout(20_000),
        });
        if (res.status === 401 || res.status === 403)
          throw new VisaSourceUnavailableError(`sherpa° rejected the API key (HTTP ${res.status})`);
        if (res.status === 404 || res.status === 422) continue; // destination not supported
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const rule = sherpaTripToRule(destination.code, await res.json());
        if (rule) rules.push(rule);
      } catch (error) {
        if (error instanceof VisaSourceUnavailableError) throw error;
        failures++;
        lastError = (error as Error).message;
      }
      if (this.config.delayMs) await new Promise((r) => setTimeout(r, this.config.delayMs));
    }
    if (targets.length > 0 && failures / targets.length > 0.4)
      throw new VisaSourceUnavailableError(
        `sherpa° failed for ${failures} of ${targets.length} destinations (last: ${lastError})`,
      );
    return rules;
  }
}
