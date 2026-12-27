import { describe, expect, it } from 'vitest';
import {
  AIRPORT_SEED_VERIFIER,
  CITY_AIRPORTS,
  airportCard,
  airportInputSchema,
  arrivalOptionsOf,
  mainArrivalCity,
  approxPrice,
  buildAirportSnapshot,
  canPublishAirport,
  tripAirports,
  transitLine,
  validateTripAirports,
  type AirportRecord,
} from './guide';
import {
  AIRPORT_SEED,
  AZAL_ROUTE_NOTE,
  EUROPE_LIST_NOTE,
  GUIDE_MAIN_CITY,
  OWNER_AIRPORT_CODES,
} from './seed-data';

const all = (s: string) => ({ az: `${s} az`, en: `${s} en`, ru: `${s} ru`, tr: `${s} tr` });
const hosts = [{ host: 'www.airport.example', sourceKind: 'national_mfa' as const }];

const t0 = () => {
  const t = record().transport[0];
  if (!t) throw new Error('fixture');
  return t;
};
const t1 = () => {
  const t = record().transport[1];
  if (!t) throw new Error('fixture');
  return t;
};

function record(over: Partial<AirportRecord> = {}): AirportRecord {
  return {
    code: 'GYD',
    cityCode: 'BAK',
    countryCode: 'AZ',
    timeZone: 'Asia/Baku',
    name: all('Heydar Aliyev'),
    city: all('Baku'),
    terminals: all('Terminal 1'),
    cityNote: null,
    officialUrl: 'https://www.airport.example/',
    sourceUrl: 'https://www.airport.example/transport',
    routeCheck: null,
    transport: [
      {
        order: 0,
        kind: 'bus',
        title: all('Aeroexpress H1'),
        text: all('Bus stop at arrivals'),
        priceMin: 130,
        priceMax: 130,
        currency: 'AZN',
        durationMin: 35,
        officialUrl: null,
        sourceUrl: 'https://www.airport.example/bus',
      },
      {
        order: 1,
        kind: 'taxi',
        title: all('Taxi'),
        text: all('Official taxi desk'),
        priceMin: 2000,
        priceMax: 3000,
        currency: 'AZN',
        durationMin: 30,
        officialUrl: null,
        sourceUrl: 'https://www.airport.example/taxi',
      },
    ],
    transitRules: [],
    ...over,
  };
}

describe('seed list', () => {
  it('has the 9 owner airports plus AZAL candidates, each code once', () => {
    const codes = AIRPORT_SEED.map((a) => a.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const c of OWNER_AIRPORT_CODES) expect(codes).toContain(c);
    for (const c of ['NAJ', 'GNJ', 'GBB', 'LLK', 'ZTU', 'FZL']) expect(codes).toContain(c);
    expect(
      AIRPORT_SEED.filter((a) => a.group === 'owner')
        .map((a) => a.code)
        .sort(),
    ).toEqual([...OWNER_AIRPORT_CODES].sort());
    for (const a of AIRPORT_SEED) expect(a.azalCandidate).toBe(a.group === 'azal');
    expect(AIRPORT_SEED.filter((a) => a.azalCandidate)).toHaveLength(34);
    expect(AZAL_ROUTE_NOTE).toBe('AZAL route — verify on azal.az');
  });
  it('adds the Europe list: every European country with an airport, ~80–110 new rows', () => {
    const europe = AIRPORT_SEED.filter((a) => a.group === 'europe');
    expect(europe.length).toBeGreaterThanOrEqual(80);
    expect(europe.length).toBeLessThanOrEqual(110);
    expect(EUROPE_LIST_NOTE).toBe('Europe list — guide content pending');
    const countries = new Set(AIRPORT_SEED.map((a) => a.countryCode));
    // EU, EEA, UK, Switzerland, Balkans, Ukraine, Moldova, Belarus (+ Türkiye, Georgia above).
    for (const c of [
      'AL',
      'AT',
      'BA',
      'BE',
      'BG',
      'BY',
      'CH',
      'CY',
      'CZ',
      'DE',
      'DK',
      'EE',
      'ES',
      'FI',
      'FR',
      'GB',
      'GR',
      'HR',
      'HU',
      'IE',
      'IS',
      'IT',
      'LT',
      'LU',
      'LV',
      'MD',
      'ME',
      'MK',
      'MT',
      'NL',
      'NO',
      'PL',
      'PT',
      'RO',
      'RS',
      'SE',
      'SI',
      'SK',
      'UA',
      'XK',
      'TR',
      'GE',
    ])
      expect(countries, c).toContain(c);
    // Main hubs and capitals.
    for (const c of ['MAD', 'AMS', 'FRA', 'MUC', 'ORY', 'LGW', 'STN', 'ATH', 'WAW', 'LIS', 'KBP'])
      expect(europe.map((a) => a.code)).toContain(c);
    for (const a of europe) {
      expect(a.code).toMatch(/^[A-Z]{3}$/);
      expect(a.cityCode).toMatch(/^[A-Z]{3}$/);
      expect(() => new Intl.DateTimeFormat('en', { timeZone: a.timeZone })).not.toThrow();
    }
  });
  it('every European country has a main arrival city that has a seeded airport', () => {
    for (const [country, city] of Object.entries(GUIDE_MAIN_CITY)) {
      expect(CITY_AIRPORTS[city], `${country} → ${city}`).toBeTruthy();
      expect(
        AIRPORT_SEED.some((a) => a.cityCode === city && a.countryCode === country),
        `${country} → ${city}`,
      ).toBe(true);
    }
  });
  it('names every airport in 4 languages and maps BAK and IST', () => {
    for (const a of AIRPORT_SEED)
      for (const l of ['az', 'en', 'ru', 'tr'] as const) {
        expect(a.name[l]).toBeTruthy();
        expect(a.city[l]).toBeTruthy();
      }
    expect(CITY_AIRPORTS.BAK).toEqual(['GYD']);
    expect(CITY_AIRPORTS.IST).toEqual(['IST', 'SAW']);
  });
});

describe('tripAirports', () => {
  it('BAK → GE: GYD departure, TBS arrival', () => {
    expect(
      tripAirports({
        originAirport: 'BAK',
        destinationCode: 'GE',
        arrivalAirport: null,
        transitAirports: [],
      }),
    ).toEqual([
      { code: 'GYD', role: 'departure' },
      { code: 'TBS', role: 'arrival' },
    ]);
  });
  it('TR shows IST and SAW until one is picked', () => {
    const base = { originAirport: 'GYD', destinationCode: 'TR', transitAirports: [] };
    expect(tripAirports({ ...base, arrivalAirport: null }).map((a) => a.code)).toEqual([
      'GYD',
      'IST',
      'SAW',
    ]);
    expect(tripAirports({ ...base, arrivalAirport: 'SAW' }).map((a) => a.code)).toEqual([
      'GYD',
      'SAW',
    ]);
  });
  it('transits in user order between departure and arrival; duplicates removed', () => {
    const r = tripAirports({
      originAirport: 'GYD',
      destinationCode: 'GE',
      arrivalAirport: null,
      transitAirports: ['DOH', 'DXB', 'GYD'],
    });
    expect(r).toEqual([
      { code: 'GYD', role: 'departure' },
      { code: 'DOH', role: 'transit' },
      { code: 'DXB', role: 'transit' },
      { code: 'TBS', role: 'arrival' },
    ]);
  });
  it('a European country without a search city uses the guide main city; any country airport can be picked', () => {
    const base = { originAirport: 'GYD', destinationCode: 'FR', transitAirports: [] };
    expect(tripAirports({ ...base, arrivalAirport: null }).map((a) => a.code)).toEqual([
      'GYD',
      'CDG',
      'ORY',
      'BVA',
    ]);
    expect(tripAirports({ ...base, arrivalAirport: 'NCE' }).map((a) => a.code)).toEqual([
      'GYD',
      'NCE',
    ]);
    // An airport of another country is not an arrival pick: the default arrivals stay.
    expect(tripAirports({ ...base, arrivalAirport: 'MAD' }).map((a) => a.code)).toEqual([
      'GYD',
      'CDG',
      'ORY',
      'BVA',
    ]);
    expect(arrivalOptionsOf('es').slice(0, 1)).toEqual(['MAD']);
    expect(arrivalOptionsOf('ES')).toEqual(expect.arrayContaining(['BCN', 'AGP', 'PMI', 'LPA']));
    expect(arrivalOptionsOf('TR').slice(0, 2)).toEqual(['IST', 'SAW']);
    expect(mainArrivalCity('DE')).toBe('BER');
    expect(mainArrivalCity('CH')).toBe('ZRH');
    expect(mainArrivalCity('XX')).toBeNull();
  });
  it('unknown destination: departure and transits only; unknown origin kept as code', () => {
    expect(
      tripAirports({
        originAirport: 'NAJ',
        destinationCode: 'XX',
        arrivalAirport: null,
        transitAirports: ['IST'],
      }),
    ).toEqual([
      { code: 'NAJ', role: 'departure' },
      { code: 'IST', role: 'transit' },
    ]);
  });
});

describe('validateTripAirports', () => {
  const known = AIRPORT_SEED.map((a) => ({ code: a.code, cityCode: a.cityCode }));
  const base = { originAirport: 'BAK', destinationCode: 'GE' };
  it('accepts 0–2 known transits and an arrival airport of the city', () => {
    expect(
      validateTripAirports({ ...base, arrivalAirport: '', transitAirports: ['doh', 'IST'] }, known),
    ).toEqual({ ok: true, data: { arrivalAirport: null, transitAirports: ['DOH', 'IST'] } });
    expect(
      validateTripAirports(
        { originAirport: 'GYD', destinationCode: 'TR', arrivalAirport: 'SAW', transitAirports: [] },
        known,
      ),
    ).toEqual({ ok: true, data: { arrivalAirport: 'SAW', transitAirports: [] } });
  });
  it.each([[['DOH', 'DXB', 'IST']], [['ZZZ']], [['GYD']], [['TBS']], [['DOH', 'DOH']], ['DOH']])(
    'refuses transits %j',
    (transitAirports) => {
      const r = validateTripAirports({ ...base, arrivalAirport: null, transitAirports }, known);
      expect(r).toEqual({ ok: false, errors: { transitAirports: 'transit_invalid' } });
    },
  );
  it('refuses an arrival airport of another country', () => {
    const r = validateTripAirports({ ...base, arrivalAirport: 'IST', transitAirports: [] }, known);
    expect(r).toEqual({ ok: false, errors: { arrivalAirport: 'arrival_invalid' } });
  });
  it('with country codes, any airport of the destination country is an arrival; not also a change', () => {
    const withCountry = AIRPORT_SEED.map((a) => ({
      code: a.code,
      cityCode: a.cityCode,
      countryCode: a.countryCode,
    }));
    const es = { originAirport: 'BAK', destinationCode: 'ES' };
    expect(
      validateTripAirports({ ...es, arrivalAirport: 'agp', transitAirports: ['MAD'] }, withCountry),
    ).toEqual({ ok: true, data: { arrivalAirport: 'AGP', transitAirports: ['MAD'] } });
    expect(
      validateTripAirports({ ...es, arrivalAirport: 'AGP', transitAirports: ['AGP'] }, withCountry),
    ).toEqual({ ok: false, errors: { transitAirports: 'transit_invalid' } });
    expect(
      validateTripAirports({ ...es, arrivalAirport: 'CDG', transitAirports: [] }, withCountry),
    ).toEqual({ ok: false, errors: { arrivalAirport: 'arrival_invalid' } });
    // Without country codes only the main city counts (older callers).
    expect(
      validateTripAirports({ ...es, arrivalAirport: 'AGP', transitAirports: [] }, known),
    ).toEqual({ ok: false, errors: { arrivalAirport: 'arrival_invalid' } });
  });
});

describe('canPublishAirport', () => {
  it('a complete record has no problems', () => {
    expect(canPublishAirport(record(), hosts)).toEqual([]);
  });
  it('lists a missing language, a row without source, min > max and a missing currency', () => {
    const r = record({
      name: { ...all('x'), ru: '' },
      transport: [
        { ...t0(), sourceUrl: '' },
        { ...t1(), priceMin: 5000, priceMax: 3000 },
        { ...t1(), currency: null },
      ],
    });
    const codes = canPublishAirport(r, hosts).map(
      (p) => `${p.code}:${'field' in p ? p.field : ''}`,
    );
    expect(codes).toEqual(
      expect.arrayContaining([
        'missingLanguage:name',
        'missingSource:transport.0.sourceUrl',
        'priceRange:transport.1',
        'priceCurrency:transport.2',
      ]),
    );
  });
  it('refuses VFS / consulate-type hosts and DRAFT markers', () => {
    const vfs = canPublishAirport(
      record({ sourceUrl: 'https://visa.vfsglobal.com/aze/en/x' }),
      hosts,
    );
    expect(vfs).toContainEqual({ code: 'sourceRefused', field: 'sourceUrl' });
    const consulate = canPublishAirport(
      record({ sourceUrl: 'https://some-consulate.example/transit' }),
      hosts,
    );
    expect(consulate).toContainEqual({ code: 'sourceNotAllowed', field: 'sourceUrl' });
    const draft = canPublishAirport(record({ terminals: all('DRAFT — verify') }), hosts);
    expect(draft).toContainEqual({ code: 'draftMarker', field: 'terminals' });
  });
  it('an unconfirmed AZAL route cannot be published', () => {
    expect(canPublishAirport(record({ routeCheck: 'needed' }), hosts)).toContainEqual({
      code: 'routeCheck',
    });
    expect(canPublishAirport(record({ routeCheck: 'confirmed' }), hosts)).toEqual([]);
  });
  it('optional texts may be empty in all four languages, not in some', () => {
    expect(canPublishAirport(record({ terminals: null }), hosts)).toEqual([]);
    expect(canPublishAirport(record({ terminals: { az: 'T1' } }), hosts)).toHaveLength(3);
  });
});

describe('snapshot', () => {
  it('has no verification fields and only verified transit rules', () => {
    const snap = buildAirportSnapshot(
      record({
        transitRules: [
          {
            passportCountryCode: 'AZ',
            status: 'airside_ok',
            conditions: all('Stay airside up to 24 h'),
            maxHours: 24,
            sourceUrl: 'https://www.airport.example/transit',
            verifiedBy: 'admin@example.com',
          },
          {
            passportCountryCode: 'UZ',
            status: 'airside_ok',
            conditions: all('x'),
            maxHours: null,
            sourceUrl: 'https://www.airport.example/transit',
            verifiedBy: AIRPORT_SEED_VERIFIER,
          },
        ],
      }),
    );
    const json = JSON.stringify(snap);
    for (const k of ['lastVerifiedAt', 'verifiedBy', 'reviewNote', 'adminNote', 'routeCheck'])
      expect(json).not.toContain(k);
    expect(snap.transitRules.map((r) => r.passportCountryCode)).toEqual(['AZ']);
  });
});

describe('transitLine', () => {
  it('is unknown for every input without a verified rule', () => {
    const src = 'https://www.airport.example/transit';
    for (const r of [
      null,
      { status: 'airside_ok', conditions: null, sourceUrl: src, verifiedBy: AIRPORT_SEED_VERIFIER },
      { status: 'airside_ok', conditions: null, sourceUrl: src, verifiedBy: '' },
      { status: 'airside_ok', conditions: null, sourceUrl: src, verifiedBy: null },
      { status: 'airside_ok', conditions: null, sourceUrl: null, verifiedBy: 'admin' },
      { status: 'airside_ok', conditions: null, sourceUrl: 'http://x.example/', verifiedBy: 'a' },
      { status: 'not_required', conditions: null, sourceUrl: src, verifiedBy: 'admin' },
    ])
      expect(transitLine(r, 'az')).toEqual({ kind: 'unknown' });
  });
  it('a verified rule shows its status, conditions and source', () => {
    expect(
      transitLine(
        {
          status: 'airside_ok',
          conditions: all('Airside'),
          maxHours: 24,
          sourceUrl: 'https://www.airport.example/t',
          verifiedBy: 'admin',
        },
        'en',
      ),
    ).toEqual({
      kind: 'airside_ok',
      conditions: 'Airside en',
      maxHours: 24,
      sourceUrl: 'https://www.airport.example/t',
    });
  });
});

describe('approxPrice and cards', () => {
  const rates = { aznPer: { AZN: 1, TRY: 0.04, USD: 1.7 } };
  it('always approximate; ≈ in the user currency only with a rate', () => {
    const row = { priceMin: 5000, priceMax: 8000, currency: 'TRY' };
    expect(approxPrice(row, 'AZN', rates)).toEqual({
      min: 5000,
      max: 8000,
      currency: 'TRY',
      approx: true,
      approxUser: { min: 200, max: 320, currency: 'AZN' },
    });
    expect(approxPrice(row, 'EUR', rates)?.approxUser).toBeUndefined();
    expect(approxPrice(row, 'TRY', rates)?.approxUser).toBeUndefined();
    expect(approxPrice({ priceMin: null, priceMax: null, currency: 'TRY' })).toBeNull();
  });
  it('compact cards keep the cheapest rows first, rows without price last', () => {
    const snap = buildAirportSnapshot(
      record({
        transport: [
          { ...t1(), order: 0 },
          { ...t0(), order: 1, priceMin: null, priceMax: null },
          { ...t0(), order: 2 },
          { ...t0(), order: 3, priceMin: 50, priceMax: 60 },
        ],
      }),
    );
    const card = airportCard(snap, {
      locale: 'az',
      passportCountry: 'AZ',
      role: 'arrival',
      maxTransport: 3,
      formatRange: (a, b, c) => `${a}-${b} ${c}`,
    });
    expect(card.transport.map((t) => t.price?.min ?? null)).toEqual([50, 130, 2000]);
    expect(card.transportTotal).toBe(4);
    expect(card.transit).toEqual({ kind: 'unknown' });
  });
});

describe('airportInputSchema', () => {
  it('stores typed prices in minor units and allows empty sources in drafts', () => {
    const r = airportInputSchema.parse({
      cityCode: 'bak',
      countryCode: 'az',
      timeZone: 'Asia/Baku',
      name: all('x'),
      transport: [
        { kind: 'bus', title: all('t'), priceMin: '1,30', priceMax: '2', currency: 'azn' },
      ],
    });
    expect(r.cityCode).toBe('BAK');
    expect(r.sourceUrl).toBe('');
    expect(r.transport[0]).toMatchObject({ priceMin: 130, priceMax: 200, currency: 'AZN' });
  });
});
