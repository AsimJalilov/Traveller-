import type { Cents } from './money';

/** Currencies a user can pick for showing prices. */
export const DISPLAY_CURRENCIES = ['AZN', 'USD', 'EUR'] as const;
export type DisplayCurrency = (typeof DISPLAY_CURRENCIES)[number];
export const DEFAULT_DISPLAY_CURRENCY: DisplayCurrency = 'AZN';

export function isDisplayCurrency(v: unknown): v is DisplayCurrency {
  return typeof v === 'string' && (DISPLAY_CURRENCIES as readonly string[]).includes(v);
}

/** Value of one unit of each currency in AZN (AZN itself = 1). */
export interface RateTable {
  /** Day the rates are for, YYYY-MM-DD. */
  date: string;
  source: string;
  aznPer: Record<string, number>;
}

export interface CurrencyRateProvider {
  readonly name: string;
  rates(today: string): Promise<RateTable>;
}

/** Converts minor units between currencies through AZN; null if a rate is missing. */
export function convertCents(
  cents: Cents,
  from: string,
  to: string,
  table: Pick<RateTable, 'aznPer'>,
): Cents | null {
  if (from === to) return cents;
  const a = from === 'AZN' ? 1 : table.aznPer[from];
  const b = to === 'AZN' ? 1 : table.aznPer[to];
  if (!a || !b) return null;
  return Math.round((cents * a) / b);
}

/** Fixed rates so the app runs offline (CBAR rates on 24 Dec 2026, rounded). */
export class MockCurrencyRateProvider implements CurrencyRateProvider {
  readonly name = 'mock';
  async rates(today: string): Promise<RateTable> {
    return {
      date: today,
      source: 'mock',
      aznPer: { AZN: 1, USD: 1.7, EUR: 1.82, GEL: 0.6312, TRY: 0.0412 },
    };
  }
}

/** Parses the Central Bank of Azerbaijan daily XML (Valute Code / Nominal / Value). */
export function parseCbarXml(xml: string): Record<string, number> {
  const out: Record<string, number> = { AZN: 1 };
  const re = /<Valute\s+Code="([A-Z]{3})"[^>]*>([\s\S]*?)<\/Valute>/g;
  for (const m of xml.matchAll(re)) {
    const code = m[1] as string;
    const body = m[2] as string;
    const nominal = Number(/<Nominal>\s*([\d.,]+)/.exec(body)?.[1]?.replace(',', '.') ?? '1');
    const value = Number(/<Value>\s*([\d.,]+)/.exec(body)?.[1]?.replace(',', '.'));
    if (Number.isFinite(value) && value > 0 && Number.isFinite(nominal) && nominal > 0)
      out[code] = value / nominal;
  }
  return out;
}

function cbarDay(iso: string) {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

/**
 * Official daily rates from the Central Bank of Azerbaijan (cbar.az). No key needed.
 * Falls back to the previous days (weekends and holidays have no file).
 */
export class CbarCurrencyRateProvider implements CurrencyRateProvider {
  readonly name = 'cbar';
  constructor(
    private readonly opts: {
      baseUrl?: string;
      fetchImpl?: typeof fetch;
      lookbackDays?: number;
    } = {},
  ) {}

  async rates(today: string): Promise<RateTable> {
    const f = this.opts.fetchImpl ?? fetch;
    const base = this.opts.baseUrl ?? 'https://www.cbar.az/currencies';
    const days = this.opts.lookbackDays ?? 5;
    let lastError = 'no data';
    for (let i = 0; i < days; i++) {
      const d = new Date(`${today}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const res = await f(`${base}/${cbarDay(iso)}.xml`, {
        headers: { accept: 'application/xml' },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        lastError = `HTTP ${res.status}`;
        continue;
      }
      const aznPer = parseCbarXml(await res.text());
      if (aznPer.USD && aznPer.EUR) return { date: iso, source: 'cbar', aznPer };
      lastError = 'USD/EUR missing';
    }
    throw new Error(`CBAR rates unavailable (${lastError})`);
  }
}

export function createCurrencyRateProvider(
  env: Record<string, string | undefined>,
): CurrencyRateProvider {
  return env.CURRENCY_RATES === 'cbar'
    ? new CbarCurrencyRateProvider({ baseUrl: env.CBAR_RATES_URL || undefined })
    : new MockCurrencyRateProvider();
}

/** Keeps rates for a few hours; on a failed refresh it keeps the last table, else the mock. */
export class CachedRates {
  private table: RateTable | null = null;
  private fetchedAt = 0;
  constructor(
    private readonly provider: CurrencyRateProvider,
    private readonly ttlMs = 6 * 3_600_000,
    private readonly onError: (e: unknown) => void = () => {},
  ) {}

  async get(now = new Date()): Promise<RateTable> {
    if (this.table && now.getTime() - this.fetchedAt < this.ttlMs) return this.table;
    const today = now.toISOString().slice(0, 10);
    try {
      this.table = await this.provider.rates(today);
      this.fetchedAt = now.getTime();
    } catch (e) {
      this.onError(e);
      this.table ??= await new MockCurrencyRateProvider().rates(today);
      this.fetchedAt = now.getTime() - this.ttlMs + 600_000; // retry in 10 minutes
    }
    return this.table;
  }
}
