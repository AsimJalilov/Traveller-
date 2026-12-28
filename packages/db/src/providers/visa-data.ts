import {
  MockVisaDataProvider,
  parseAltEntry,
  SherpaVisaDataProvider,
  type VisaDataProvider,
  type VisaRuleRecord,
} from '@travelapp/core';
import type { PrismaClient } from '../generated/prisma/client';
import { azPassportRules } from '../fixtures/seed-data';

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
  altEntry: true,
  typicalProcessingDays: true,
} as const;

function toRecord<T extends { altEntry: unknown }>(
  row: T,
): Omit<T, 'altEntry'> & { altEntry: ReturnType<typeof parseAltEntry> } {
  return { ...row, altEntry: parseAltEntry(row.altEntry) };
}

/** Default provider: rules curated by admins in our own database. */
export class DbVisaDataProvider implements VisaDataProvider {
  readonly name = 'db';
  constructor(private readonly db: PrismaClient) {}

  async getRulesForPassport(passportCountryCode: string): Promise<VisaRuleRecord[]> {
    const rows = await this.db.visaRule.findMany({ where: { passportCountryCode }, select });
    return rows.map(toRecord);
  }

  async getRule(
    passportCountryCode: string,
    destinationCode: string,
  ): Promise<VisaRuleRecord | null> {
    const row = await this.db.visaRule.findUnique({
      where: { passportCountryCode_destinationCode: { passportCountryCode, destinationCode } },
      select,
    });
    return row ? toRecord(row) : null;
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
      sourceUrl: r.sourceUrl,
      lastVerifiedAt: r.verifiedAt,
      verifiedBy: r.verifiedBy,
      altEntry: r.altEntry,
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
