import { afterAll, describe, expect, it } from 'vitest';
import { createPrismaClient } from '../src/client';
import * as claims from '../src/repositories/claims';

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)('claims repository (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const ids: string[] = [];
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });

  const base = (): claims.NewClaim => ({
    regime: 'EU261',
    flightNumber: 'LH600',
    flightDate: new Date('2026-11-02'),
    fromIata: 'FRA',
    toIata: 'GYD',
    carrier: 'LH',
    disruption: 'delay',
    reason: 'technical',
    delayMinutes: 215,
    noticeDays: null,
    distanceKm: 3194,
    amountClaimed: 400,
    currency: 'EUR',
    passengerName: 'Aysel Mammadova',
    bookingRef: 'X7K2PL',
    payoutIban: 'DE89370400440532013000',
    letter: 'Dear Sir or Madam',
    letterProvider: 'template',
  });

  it('encrypts personal fields, scopes reads to the owner, signs once and withdraws', async () => {
    const [a, b] = await Promise.all(
      ['a', 'b'].map((x) =>
        db.user.create({ data: { email: `claim-${x}-${Date.now()}@example.test` } }),
      ),
    );
    if (!a || !b) throw new Error('users');
    ids.push(a.id, b.id);

    const { id } = await claims.createClaim(db, a.id, base());
    const raw = await db.claim.findUniqueOrThrow({ where: { id } });
    expect(raw.passengerName).not.toContain('Aysel');
    expect(raw.bookingRef).not.toContain('X7K2PL');
    expect(raw.payoutIban).not.toContain('DE89');

    const mine = await claims.getClaim(db, a.id, id);
    expect(mine?.passengerName).toBe('Aysel Mammadova');
    expect(mine?.payoutIban).toBe('DE89370400440532013000');
    expect(mine?.events.map((e) => e.status)).toEqual(['draft']);
    expect(await claims.getClaim(db, b.id, id)).toBeNull();

    // Re-submitting the same flight while still a draft updates the draft.
    expect((await claims.createClaim(db, a.id, { ...base(), bookingRef: 'NEW123' })).id).toBe(id);

    const sig = { name: 'Aysel Mammadova', signedAt: new Date(), hash: 'f'.repeat(64) };
    expect(await claims.signClaim(db, b.id, id, sig)).toBe(false);
    expect(await claims.signClaim(db, a.id, id, sig)).toBe(true);
    expect(await claims.signClaim(db, a.id, id, sig)).toBe(false);
    const signed = await claims.getClaim(db, a.id, id);
    expect(signed?.status).toBe('signed');
    expect(signed?.signatureName).toBe('Aysel Mammadova');
    expect(signed?.bookingRef).toBe('NEW123');

    // A signed claim for the same flight is not duplicated.
    expect((await claims.createClaim(db, a.id, base())).duplicate).toBe(true);

    expect(await claims.withdrawClaim(db, b.id, id)).toBe(false);
    expect(await claims.withdrawClaim(db, a.id, id)).toBe(true);
    expect((await claims.listClaims(db, a.id))[0]?.status).toBe('withdrawn');
  });
});
