import {
  MockVisaDataProvider,
  SherpaVisaDataProvider,
  type VisaDataProvider,
  type VisaRuleRecord,
} from '@travelapp/core';
import type { PrismaClient } from '../generated/prisma/client';
import {
  RULE_SOURCE_URL,
  RULE_VERIFIED_AT,
  RULE_VERIFIED_BY,
  azPassportRules,
} from '../fixtures/seed-data';

const select = {
  passportCountryCode: true,
  destinationCode: true,
  type: true,
  maxStayDays: true,
  notes: true,
  evisaUrl: true,
  sourceUrl: true,
  lastVerifiedAt: true,
  verifiedBy: true,
} as const;

/** Default provider: rules curated by admins in our own database. */
export class DbVisaDataProvider implements VisaDataProvider {
  readonly name = 'db';
  constructor(private readonly db: PrismaClient) {}

  getRulesForPassport(passportCountryCode: string): Promise<VisaRuleRecord[]> {
    return this.db.visaRule.findMany({ where: { passportCountryCode }, select });
  }

  getRule(passportCountryCode: string, destinationCode: string): Promise<VisaRuleRecord | null> {
    return this.db.visaRule.findUnique({
      where: { passportCountryCode_destinationCode: { passportCountryCode, destinationCode } },
      select,
    });
  }
}

/** Mock provider backed by the seed fixtures — runs with no database at all. */
export function createSeedMockVisaDataProvider(): MockVisaDataProvider {
  return new MockVisaDataProvider(
    azPassportRules.map((r) => ({
      passportCountryCode: 'AZ',
      destinationCode: r.destination,
      type: r.type,
      maxStayDays: r.maxStayDays,
      notes: null,
      evisaUrl: r.evisaUrl,
      sourceUrl: RULE_SOURCE_URL,
      lastVerifiedAt: RULE_VERIFIED_AT,
      verifiedBy: RULE_VERIFIED_BY,
    })),
  );
}

export type VisaDataProviderName = 'db' | 'mock' | 'sherpa';

/** VISA_DATA_PROVIDER=db (default) | mock | sherpa */
export function createVisaDataProvider(
  getDb: () => PrismaClient,
  name: string | undefined = process.env.VISA_DATA_PROVIDER,
): VisaDataProvider {
  switch (name ?? 'db') {
    case 'db':
      return new DbVisaDataProvider(getDb());
    case 'mock':
      return createSeedMockVisaDataProvider();
    case 'sherpa':
      return new SherpaVisaDataProvider();
    default:
      throw new Error(`Unknown VISA_DATA_PROVIDER: ${name}`);
  }
}
