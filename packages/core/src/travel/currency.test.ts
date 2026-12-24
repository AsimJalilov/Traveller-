import { describe, expect, it, vi } from 'vitest';
import {
  CachedRates,
  CbarCurrencyRateProvider,
  MockCurrencyRateProvider,
  convertCents,
  createCurrencyRateProvider,
  isDisplayCurrency,
  parseCbarXml,
} from './currency';

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<ValCurs Date="24.12.2026" Name="AZN">
 <ValType Type="Xarici valyutalar">
  <Valute Code="USD"><Nominal>1</Nominal><Name>1 ABŞ dolları</Name><Value>1.7</Value></Valute>
  <Valute Code="EUR"><Nominal>1</Nominal><Name>1 Avro</Name><Value>1.8512</Value></Valute>
  <Valute Code="JPY"><Nominal>100</Nominal><Name>100 Yapon yeni</Name><Value>1.1</Value></Valute>
  <Valute Code="XXX"><Nominal>1</Nominal><Value>bad</Value></Valute>
 </ValType>
</ValCurs>`;

const table = { aznPer: { AZN: 1, USD: 1.7, EUR: 1.85 } };

describe('convertCents', () => {
  it('converts through AZN', () => {
    expect(convertCents(10_000, 'USD', 'AZN', table)).toBe(17_000);
    expect(convertCents(17_000, 'AZN', 'USD', table)).toBe(10_000);
    expect(convertCents(18_500, 'EUR', 'USD', table)).toBe(20_132);
    expect(convertCents(500, 'USD', 'USD', table)).toBe(500);
    expect(convertCents(500, 'USD', 'GBP', table)).toBeNull();
  });

  it('knows the display currencies', () => {
    expect(isDisplayCurrency('AZN')).toBe(true);
    expect(isDisplayCurrency('GBP')).toBe(false);
  });
});

describe('CBAR rates', () => {
  it('parses the daily XML with nominals', () => {
    const r = parseCbarXml(XML);
    expect(Object.keys(r).sort()).toEqual(['AZN', 'EUR', 'JPY', 'USD']);
    expect(r).toMatchObject({ AZN: 1, USD: 1.7, EUR: 1.8512 });
    expect(r.JPY).toBeCloseTo(0.011, 6);
  });

  it('walks back to the last published day', async () => {
    const urls: string[] = [];
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      urls.push(String(url));
      return urls.length < 3
        ? new Response('not found', { status: 404 })
        : new Response(XML, { status: 200 });
    }) as unknown as typeof fetch;
    const p = new CbarCurrencyRateProvider({ fetchImpl });
    const r = await p.rates('2026-12-27');
    expect(urls[0]).toBe('https://www.cbar.az/currencies/27.12.2026.xml');
    expect(r).toMatchObject({ date: '2026-12-25', source: 'cbar' });
    expect(r.aznPer.EUR).toBe(1.8512);
  });

  it('fails after the lookback window', async () => {
    const fetchImpl = (async () => new Response('', { status: 500 })) as unknown as typeof fetch;
    await expect(
      new CbarCurrencyRateProvider({ fetchImpl, lookbackDays: 2 }).rates('2026-12-24'),
    ).rejects.toThrow(/HTTP 500/);
  });

  it('is picked by CURRENCY_RATES=cbar, mock otherwise', () => {
    expect(createCurrencyRateProvider({ CURRENCY_RATES: 'cbar' }).name).toBe('cbar');
    expect(createCurrencyRateProvider({}).name).toBe('mock');
  });
});

describe('CachedRates', () => {
  it('caches and falls back to the mock when the source is down', async () => {
    const bad = { name: 'x', rates: vi.fn(async () => Promise.reject(new Error('down'))) };
    const errors: unknown[] = [];
    const c = new CachedRates(bad, 60_000, (e) => errors.push(e));
    const now = new Date('2026-12-24T10:00:00Z');
    expect((await c.get(now)).source).toBe('mock');
    await c.get(now);
    expect(bad.rates).toHaveBeenCalledTimes(1);
    expect(errors).toHaveLength(1);

    const good = new MockCurrencyRateProvider();
    const spy = vi.spyOn(good, 'rates');
    const c2 = new CachedRates(good, 60_000);
    await c2.get(now);
    await c2.get(new Date(now.getTime() + 30_000));
    expect(spy).toHaveBeenCalledTimes(1);
    await c2.get(new Date(now.getTime() + 61_000));
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
