import type { AltEntry } from '../visa/alt-entry';
import type { VisaType } from '../visa/types';
import { ProviderNotConfiguredError, ProviderNotImplementedError } from './errors';

export interface VisaRuleRecord {
  passportCountryCode: string;
  destinationCode: string;
  type: VisaType;
  maxStayDays: number | null;
  notes: string | null;
  evisaUrl: string | null;
  sourceUrl: string;
  lastVerifiedAt: Date;
  verifiedBy: string;
  /** Entry with a valid visa of another country (e.g. US/Schengen), when the destination allows it. */
  altEntry: AltEntry | null;
  /** Typical processing days from the official page (admin-entered; visa-required lead time). */
  typicalProcessingDays?: number | null;
}

/** Source of visa rules. The app never talks to a concrete data source directly. */
export interface VisaDataProvider {
  readonly name: string;
  /** All known rules for a passport, any order. */
  getRulesForPassport(passportCountryCode: string): Promise<VisaRuleRecord[]>;
  getRule(passportCountryCode: string, destinationCode: string): Promise<VisaRuleRecord | null>;
}

/** In-memory provider for tests and running without a database. */
export class MockVisaDataProvider implements VisaDataProvider {
  readonly name = 'mock';
  private readonly records: VisaRuleRecord[];

  constructor(records: VisaRuleRecord[]) {
    this.records = records.map((r) => ({ ...r }));
  }

  async getRulesForPassport(passportCountryCode: string) {
    return this.records
      .filter((r) => r.passportCountryCode === passportCountryCode)
      .map((r) => ({ ...r }));
  }

  async getRule(passportCountryCode: string, destinationCode: string) {
    const hit = this.records.find(
      (r) => r.passportCountryCode === passportCountryCode && r.destinationCode === destinationCode,
    );
    return hit ? { ...hit } : null;
  }
}

/**
 * Sherpa (joinsherpa.com) requirements API — stub until an API key is provided.
 * Data from it must still be stored with sourceUrl / lastVerifiedAt / verifiedBy before showing to users.
 */
export class SherpaVisaDataProvider implements VisaDataProvider {
  readonly name = 'sherpa';

  constructor(private readonly apiKey: string | undefined = process.env.SHERPA_API_KEY) {
    if (!this.apiKey)
      throw new ProviderNotConfiguredError('SherpaVisaDataProvider', 'SHERPA_API_KEY');
  }

  async getRulesForPassport(_passportCountryCode: string): Promise<VisaRuleRecord[]> {
    throw new ProviderNotImplementedError('SherpaVisaDataProvider', 'getRulesForPassport');
  }

  async getRule(
    _passportCountryCode: string,
    _destinationCode: string,
  ): Promise<VisaRuleRecord | null> {
    throw new ProviderNotImplementedError('SherpaVisaDataProvider', 'getRule');
  }
}
