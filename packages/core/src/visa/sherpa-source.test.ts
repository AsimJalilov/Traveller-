import { describe, expect, it } from 'vitest';
import { VisaSourceUnavailableError } from './refresh';
import { SherpaVisaRuleSource, sherpaProcedureType, sherpaTripToRule } from './sherpa-source';
import { createVisaRuleSource } from './source-factory';

/** Shaped like the documented /v3/trips?include=procedure response (JSON:API). */
function trip(
  procedures: Record<string, unknown>[],
  groupEnforcement = 'MANDATORY',
): Record<string, unknown> {
  return {
    data: {
      attributes: {
        informationGroups: [
          { type: 'TRAVEL_RESTRICTIONS', groupings: [] },
          {
            type: 'VISA_REQUIREMENTS',
            enforcement: groupEnforcement,
            groupings: [
              {
                name: 'Destination',
                data: procedures.map((p) => ({ type: 'PROCEDURE', id: p.id })),
              },
            ],
          },
        ],
      },
    },
    included: procedures.map((p) => ({ type: 'PROCEDURE', ...p })),
  };
}

const proc = (id: string, attributes: Record<string, unknown>) => ({ id, attributes });

describe('sherpa procedure mapping', () => {
  it.each([
    [{ enforcement: 'NOT_REQUIRED', documentTypes: ['VISA'] }, 'visa_free'],
    [{ category: 'NO_VISA' }, 'visa_free'],
    [{ enforcement: 'MANDATORY', documentTypes: ['ESTA'] }, 'eta'],
    [{ enforcement: 'MANDATORY', documentTypes: ['ETA'] }, 'eta'],
    [{ enforcement: 'MANDATORY', documentTypes: ['E_VISA'] }, 'evisa'],
    [
      { enforcement: 'MANDATORY', documentTypes: ['VISA'], subcategory: 'ON_ARRIVAL' },
      'visa_on_arrival',
    ],
    [{ enforcement: 'MANDATORY', documentTypes: ['EMBASSY_VISA'] }, 'visa_required'],
    [{ enforcement: 'MANDATORY', documentTypes: ['VISA'] }, 'visa_required'],
    [{ enforcement: 'MANDATORY', documentTypes: ['PASSPORT'] }, null],
  ])('%j → %s', (attributes, type) =>
    expect(sherpaProcedureType({ attributes } as never)).toBe(type),
  );
});

describe('sherpaTripToRule', () => {
  it('reads a visa-free trip with its stay', () => {
    const body = trip(
      [
        proc('a', {
          enforcement: 'NOT_REQUIRED',
          documentTypes: ['VISA'],
          travelPurposes: ['TOURISM', 'BUSINESS'],
          lengthOfStay: [{ type: 'DAYS', value: 90, text: '90 days' }],
        }),
      ],
      'NOT_REQUIRED',
    );
    expect(sherpaTripToRule('GE', body)).toEqual({
      destinationCode: 'GE',
      type: 'visa_free',
      maxStayDays: 90,
      evisaUrl: null,
    });
  });

  it('picks the easiest tourism option and keeps only an official link', () => {
    const body = trip([
      proc('transit', {
        enforcement: 'MANDATORY',
        documentTypes: ['ETA'],
        travelPurposes: ['TRANSIT'],
      }),
      proc('embassy', { enforcement: 'MANDATORY', documentTypes: ['EMBASSY_VISA'] }),
      proc('evisa', {
        enforcement: 'MANDATORY',
        documentTypes: ['E_VISA'],
        travelPurposes: ['TOURISM'],
        lengthOfStay: [{ type: 'MONTHS', value: 2 }],
        sources: [
          { type: 'GOVERNMENT', url: 'https://evisa.gov.example' },
          { type: 'OTHER', url: 'https://reseller.example' },
        ],
      }),
    ]);
    expect(sherpaTripToRule('XX', body)).toEqual({
      destinationCode: 'XX',
      type: 'evisa',
      maxStayDays: 60,
      evisaUrl: 'https://evisa.gov.example',
    });
  });

  it('returns null when the response has no visa information', () => {
    expect(sherpaTripToRule('XX', { data: { attributes: { informationGroups: [] } } })).toBeNull();
    expect(sherpaTripToRule('XX', null)).toBeNull();
  });
});

describe('SherpaVisaRuleSource', () => {
  const countries = [
    { code: 'AZ', iso3: 'AZE' },
    { code: 'GE', iso3: 'GEO' },
    { code: 'GB', iso3: 'GBR' },
    { code: 'ZZ', iso3: 'ZZZ' },
  ];

  it('needs an API key', async () => {
    await expect(new SherpaVisaRuleSource().fetchRules('AZ', countries)).rejects.toThrow(
      /SHERPA_API_KEY/,
    );
  });

  it('sends one documented v3 trip per destination with the x-api-key header', async () => {
    const calls: { url: string; key: string | null; body: Record<string, unknown> }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as {
        data: { attributes: { travelNodes: { locationCode: string }[] } };
      };
      calls.push({ url, key: new Headers(init.headers).get('x-api-key'), body });
      const dest = body.data.attributes.travelNodes[1]?.locationCode;
      if (dest === 'ZZZ') return new Response('', { status: 422 });
      return Response.json(
        dest === 'GEO'
          ? trip(
              [proc('g', { enforcement: 'NOT_REQUIRED', documentTypes: ['VISA'] })],
              'NOT_REQUIRED',
            )
          : trip([proc('u', { enforcement: 'MANDATORY', documentTypes: ['EMBASSY_VISA'] })]),
      );
    }) as unknown as typeof fetch;
    const source = new SherpaVisaRuleSource({
      apiKey: 'test-key',
      baseUrl: 'https://api-sandbox.joinsherpa.com/',
      fetchImpl,
      now: () => new Date('2026-12-14T00:00:00Z'),
    });
    const rules = await source.fetchRules('AZ', countries);
    expect(rules.map((r) => [r.destinationCode, r.type])).toEqual([
      ['GE', 'visa_free'],
      ['GB', 'visa_required'],
    ]);
    expect(calls).toHaveLength(3); // passport country skipped
    expect(calls[0]?.url).toBe('https://api-sandbox.joinsherpa.com/v3/trips?include=procedure');
    expect(calls[0]?.key).toBe('test-key');
    expect(calls[0]?.body).toMatchObject({
      data: {
        type: 'TRIP',
        attributes: {
          traveller: { passports: ['AZE'], travelPurposes: ['TOURISM'] },
          travelNodes: [
            { type: 'ORIGIN', locationCode: 'AZE', departure: { date: '2027-01-13' } },
            { type: 'DESTINATION', locationCode: 'GEO', arrival: { date: '2027-01-13' } },
          ],
        },
      },
    });
  });

  it('stops on a rejected key and when most requests fail', async () => {
    const denied = new SherpaVisaRuleSource({
      apiKey: 'bad',
      fetchImpl: (async () => new Response('', { status: 403 })) as unknown as typeof fetch,
    });
    await expect(denied.fetchRules('AZ', countries)).rejects.toThrow(/rejected the API key/);
    const down = new SherpaVisaRuleSource({
      apiKey: 'k',
      fetchImpl: (async () => new Response('', { status: 500 })) as unknown as typeof fetch,
    });
    await expect(down.fetchRules('AZ', countries)).rejects.toBeInstanceOf(
      VisaSourceUnavailableError,
    );
  });
});

describe('createVisaRuleSource', () => {
  it('defaults to sherpa and can switch to evisas', () => {
    expect(createVisaRuleSource({}).name).toBe('sherpa');
    expect(createVisaRuleSource({ VISA_REFRESH_SOURCE: 'evisas' }).name).toBe('evisas');
    expect(() => createVisaRuleSource({ VISA_REFRESH_SOURCE: 'wikipedia' })).toThrow(/Unknown/);
  });
});
