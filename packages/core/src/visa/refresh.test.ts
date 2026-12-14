import { describe, expect, it } from 'vitest';
import { altConditions, parseAltEntry } from './alt-entry';
import {
  isAutoManaged,
  labelToVisaType,
  MockVisaRuleSource,
  parseStay,
  parseWikipediaVisaTable,
  planVisaRefresh,
  sourceLooksBroken,
  VisaSourceUnavailableError,
  WikipediaVisaRuleSource,
  type StoredRule,
} from './refresh';

const WIKITEXT = `{| class="wikitable"
|-
! Country !! Requirement !! Stay !! Notes
|-
| {{flag|Albania}}
| {{yes|Visa not required}}<ref>{{Timatic|nationality=AZ|destination=AL}}</ref>
| 90 days
|
|-
| {{flag|Angola}}
| {{yes2|eVisa}}<ref>{{Timatic|nationality=AZ|destination=AO}}</ref><ref>{{cite web | url=http://www.smevisa.gov.ao | title=Angola eVisa}}</ref>
| 30 days
|
|-
| {{flag|Montenegro}}
| {{no|Visa required}}<ref>{{cite web | url=https://www.gov.me/x | title=x}}</ref>
|
|
|-
| {{flag|Georgia}}
| {{yes|Visa not required}}<ref>{{Timatic|nationality=AZ|destination=GE}}</ref>
| 1 year
|
|-
| {{flag|Sri Lanka}}
| {{yes|Electronic Travel Authorisation}}<ref>{{Timatic|nationality=AZ|destination=LK}}</ref>
| 30 days
|
|-
| {{flag|Laos}}
| {{Optional|eVisa / Visa on arrival}}<ref>{{Timatic|nationality=AZ|destination=LA}}</ref>
| 30 days
|
|-
| {{flag|Nowhere}}
| {{yes|Something new}}<ref>{{Timatic|nationality=AZ|destination=XX}}</ref>
| 9 days
|
|}`;

describe('parseWikipediaVisaTable', () => {
  const rules = parseWikipediaVisaTable(WIKITEXT);
  const by = Object.fromEntries(rules.map((r) => [r.destinationCode, r]));
  it('reads code, type, stay and e-visa link', () => {
    expect(by.AL).toEqual({
      destinationCode: 'AL',
      type: 'visa_free',
      maxStayDays: 90,
      evisaUrl: null,
    });
    expect(by.AO).toEqual({
      destinationCode: 'AO',
      type: 'evisa',
      maxStayDays: 30,
      evisaUrl: 'https://www.smevisa.gov.ao',
    });
    expect(by.GE?.maxStayDays).toBe(365);
    expect(by.LK?.type).toBe('eta');
    expect(by.LA?.type).toBe('visa_on_arrival');
  });
  it('falls back to the country name when there is no Timatic code', () => {
    expect(by.ME).toMatchObject({ type: 'visa_required', maxStayDays: null });
  });
  it('skips rows with an unknown label', () => {
    expect(by.XX).toBeUndefined();
    expect(rules).toHaveLength(6);
  });
});

describe('labels and stays', () => {
  it.each([
    ['Visa not required', 'visa_free'],
    ['Visa not required (conditional)', 'visa_required'],
    ['Online Visa required', 'evisa'],
    ['Pre-registration required', 'evisa'],
    ['Free visa on arrival', 'visa_on_arrival'],
    ['Entry permit on arrival', 'visa_on_arrival'],
    ['Electronic Border System', 'eta'],
    ['Special permit required', 'visa_required'],
    ['Something else', null],
  ])('%s → %s', (label, type) => expect(labelToVisaType(label)).toBe(type));
  it('parses stays', () => {
    expect(parseStay('90 days')).toBe(90);
    expect(parseStay('3 months')).toBe(90);
    expect(parseStay('')).toBeNull();
  });
});

describe('planVisaRefresh', () => {
  const auto = 'Auto: Wikipedia 2026-12-01';
  const stored: StoredRule[] = [
    { destinationCode: 'AL', type: 'visa_free', maxStayDays: 90, evisaUrl: null, verifiedBy: auto },
    {
      destinationCode: 'TH',
      type: 'evisa',
      maxStayDays: 60,
      evisaUrl: null,
      verifiedBy: 'Import: Wikipedia',
    },
    {
      destinationCode: 'GE',
      type: 'visa_free',
      maxStayDays: 90,
      evisaUrl: null,
      verifiedBy: 'Owner list 2026-12-14',
    },
    {
      destinationCode: 'TR',
      type: 'visa_free',
      maxStayDays: 90,
      evisaUrl: null,
      verifiedBy: 'admin@example.com',
    },
    {
      destinationCode: 'KP',
      type: 'visa_required',
      maxStayDays: null,
      evisaUrl: null,
      verifiedBy: auto,
    },
  ];
  const plan = planVisaRefresh(stored, [
    { destinationCode: 'AL', type: 'visa_free', maxStayDays: 90, evisaUrl: null },
    { destinationCode: 'TH', type: 'visa_on_arrival', maxStayDays: 15, evisaUrl: null },
    { destinationCode: 'GE', type: 'visa_free', maxStayDays: 365, evisaUrl: null },
    { destinationCode: 'TR', type: 'visa_free', maxStayDays: 90, evisaUrl: 'https://x.example' },
    { destinationCode: 'HK', type: 'evisa', maxStayDays: 30, evisaUrl: null },
  ]);
  it('updates auto-managed rules and confirms unchanged ones', () => {
    expect(plan.confirmed).toEqual(['AL']);
    expect(plan.updates.map((u) => [u.destinationCode, u.after.type, u.after.maxStayDays])).toEqual(
      [['TH', 'visa_on_arrival', 15]],
    );
  });
  it('never overwrites a rule a person entered; differences go to review', () => {
    expect(plan.conflicts.map((c) => c.destinationCode)).toEqual(['GE']);
    expect(plan.updates.some((u) => u.destinationCode === 'TR')).toBe(false);
  });
  it('reports rules the source no longer lists and new destinations', () => {
    expect(plan.missing).toEqual(['KP']);
    expect(plan.added.map((a) => a.destinationCode)).toEqual(['HK']);
  });
  it('knows which rules are managed by the job', () => {
    expect(isAutoManaged('Import: Wikipedia (Timatic)')).toBe(true);
    expect(isAutoManaged(auto)).toBe(true);
    expect(isAutoManaged('Owner list 2026-12-14')).toBe(false);
  });
  it('treats a suspiciously small source as broken', () => {
    expect(sourceLooksBroken(190, 20)).toBe(true);
    expect(sourceLooksBroken(190, 185)).toBe(false);
    expect(sourceLooksBroken(0, 0)).toBe(false);
  });
});

describe('sources', () => {
  it('mock source can fail', async () => {
    await expect(new MockVisaRuleSource([], true).fetchRules()).rejects.toBeInstanceOf(
      VisaSourceUnavailableError,
    );
  });
  it('wikipedia source reads the raw page and reports HTTP errors', async () => {
    const calls: string[] = [];
    const ok = new WikipediaVisaRuleSource((async (url: string) => {
      calls.push(String(url));
      return new Response(WIKITEXT, { status: 200 });
    }) as typeof fetch);
    expect(await ok.fetchRules('AZ')).toHaveLength(6);
    expect(calls[0]).toContain('Visa_requirements_for_Azerbaijani_citizens&action=raw');
    expect(ok.sourceUrl('AZ')).toBe(
      'https://en.wikipedia.org/wiki/Visa_requirements_for_Azerbaijani_citizens',
    );
    const bad = new WikipediaVisaRuleSource(
      (async () => new Response('', { status: 503 })) as typeof fetch,
    );
    await expect(bad.fetchRules('AZ')).rejects.toThrow('HTTP 503');
    await expect(ok.fetchRules('ZZ')).rejects.toBeInstanceOf(VisaSourceUnavailableError);
  });
});

describe('alt entry', () => {
  it('parses stored JSON, sorts visas and falls back on language', () => {
    const e = parseAltEntry({
      visas: ['US', 'SCHENGEN'],
      maxStayDays: 30,
      conditions: { az: 'Şərt', en: 'Condition' },
    });
    expect(e?.visas).toEqual(['SCHENGEN', 'US']);
    if (!e) throw new Error('expected an entry');
    expect(altConditions(e, 'ru')).toBe('Condition');
    expect(altConditions(e, 'az')).toBe('Şərt');
    expect(parseAltEntry({ visas: [], maxStayDays: 1, conditions: {} })).toBeNull();
    expect(parseAltEntry(null)).toBeNull();
  });
});
