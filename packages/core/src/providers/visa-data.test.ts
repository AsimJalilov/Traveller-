import { describe, expect, it } from 'vitest';
import { ProviderNotConfiguredError } from './errors';
import { MockVisaDataProvider, SherpaVisaDataProvider, type VisaRuleRecord } from './visa-data';
import { visaDataProviderContract } from './visa-data.contract';

const rule = (dest: string, type: VisaRuleRecord['type']): VisaRuleRecord => ({
  passportCountryCode: 'AZ',
  destinationCode: dest,
  type,
  maxStayDays: 30,
  notes: null,
  evisaUrl: null,
  altEntry: null,
  sourceUrl: 'https://mfa.gov.az',
  lastVerifiedAt: new Date('2026-12-01'),
  verifiedBy: 'test',
});

visaDataProviderContract(
  'mock',
  () => new MockVisaDataProvider([rule('GE', 'visa_free'), rule('EG', 'evisa')]),
);

describe('MockVisaDataProvider', () => {
  it('does not leak internal state to callers', async () => {
    const p = new MockVisaDataProvider([rule('GE', 'visa_free')]);
    const [r] = await p.getRulesForPassport('AZ');
    if (r) r.type = 'visa_required';
    expect((await p.getRule('AZ', 'GE'))?.type).toBe('visa_free');
  });
});

describe('SherpaVisaDataProvider', () => {
  it('refuses to start without an API key', () => {
    expect(() => new SherpaVisaDataProvider('')).toThrow(ProviderNotConfiguredError);
  });
  it('is a stub until implemented', async () => {
    await expect(new SherpaVisaDataProvider('key').getRule('AZ', 'GE')).rejects.toThrow(
      /not implemented/,
    );
  });
});
