import { describe, expect, it } from 'vitest';
import type { VisaDataProvider } from './visa-data';

/**
 * Shared behaviour every VisaDataProvider must satisfy.
 * `fixture` must contain the AZ→GE visa_free rule and nothing for passport "ZZ".
 */
export function visaDataProviderContract(
  label: string,
  make: () => VisaDataProvider | Promise<VisaDataProvider>,
) {
  describe(`VisaDataProvider contract: ${label}`, () => {
    it('returns only rules for the requested passport', async () => {
      const p = await make();
      const rules = await p.getRulesForPassport('AZ');
      expect(rules.length).toBeGreaterThan(0);
      expect(rules.every((r) => r.passportCountryCode === 'AZ')).toBe(true);
    });

    it('returns provenance on every record', async () => {
      const p = await make();
      for (const r of await p.getRulesForPassport('AZ')) {
        expect(r.sourceUrl).toMatch(/^https:\/\//);
        expect(r.lastVerifiedAt).toBeInstanceOf(Date);
        expect(r.verifiedBy.length).toBeGreaterThan(0);
      }
    });

    it('finds a single rule and returns null when missing', async () => {
      const p = await make();
      expect((await p.getRule('AZ', 'GE'))?.type).toBe('visa_free');
      expect(await p.getRule('ZZ', 'GE')).toBeNull();
      expect(await p.getRulesForPassport('ZZ')).toEqual([]);
    });
  });
}
