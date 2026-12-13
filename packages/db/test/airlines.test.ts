import { afterAll, describe, expect, it } from 'vitest';
import { createPrismaClient } from '../src/client';
import * as airlines from '../src/repositories/airlines';

const hasDb = !!process.env.DATABASE_URL;
const CODE = 'Z7'; // test-owned code, not a real airline

describe.skipIf(!hasDb)('airline contacts (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  afterAll(async () => {
    await airlines.deleteAirlineContact(db, CODE);
    await db.$disconnect();
  });

  it('upserts, re-verifies and deletes', async () => {
    const input = {
      carrier: CODE,
      name: 'Test Air',
      claimsEmail: 'claims@airline.test',
      claimsUrl: null,
      sourceUrl: 'https://airline.test/contact',
      lastVerifiedAt: new Date('2026-01-01'),
      verifiedBy: 'tester',
    };
    await airlines.upsertAirlineContact(db, input);
    await airlines.upsertAirlineContact(db, { ...input, name: 'Test Air 2' });
    expect((await airlines.getAirlineContact(db, 'z7'))?.name).toBe('Test Air 2');
    const stats = await airlines.airlineStats(db, new Date('2026-12-01'));
    expect(stats.staleContacts).toBeGreaterThanOrEqual(1);
    const now = new Date('2026-12-01T00:00:00Z');
    await airlines.markAirlineContactVerified(db, CODE, 'admin', now);
    expect((await airlines.getAirlineContact(db, CODE))?.lastVerifiedAt.toISOString()).toBe(
      now.toISOString(),
    );
    await airlines.deleteAirlineContact(db, CODE);
    expect(await airlines.getAirlineContact(db, CODE)).toBeNull();
  });
});
