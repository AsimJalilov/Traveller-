import { afterAll, describe, expect, it } from 'vitest';
import { visaDataProviderContract } from '@travelapp/core/testing';
import { createPrismaClient } from '../src/client';
import {
  DbVisaDataProvider,
  createSeedMockVisaDataProvider,
  createVisaDataProvider,
} from '../src/providers/visa-data';

visaDataProviderContract('seed mock', () => createSeedMockVisaDataProvider());

const hasDb = !!process.env.DATABASE_URL;
const db = hasDb ? createPrismaClient() : null;
afterAll(() => db?.$disconnect());

// Integration: same contract against the seeded database.
if (db) visaDataProviderContract('database', () => new DbVisaDataProvider(db));

describe('createVisaDataProvider', () => {
  const noDb = () => {
    throw new Error('db should not be touched');
  };
  it('selects the mock without touching the database', () => {
    expect(createVisaDataProvider(noDb, 'mock').name).toBe('mock');
  });
  it('rejects unknown names and unconfigured sherpa', () => {
    expect(() => createVisaDataProvider(noDb, 'nope')).toThrow(/Unknown/);
    const key = process.env.SHERPA_API_KEY;
    delete process.env.SHERPA_API_KEY;
    expect(() => createVisaDataProvider(noDb, 'sherpa')).toThrow(/SHERPA_API_KEY/);
    if (key) process.env.SHERPA_API_KEY = key;
  });
});
