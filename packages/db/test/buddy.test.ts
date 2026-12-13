import { afterAll, describe, expect, it } from 'vitest';
import { createPrismaClient } from '../src/client';
import * as buddy from '../src/repositories/buddy';

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)('buddy verification (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const ids: string[] = [];
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });
  const phone = `+99450${String(Date.now()).slice(-7)}`;

  it('verifies phone once per account and records KYC outcomes', async () => {
    const [a, b] = await Promise.all(
      ['a', 'b'].map((x) =>
        db.user.create({ data: { email: `buddy-${x}-${Date.now()}@example.test` } }),
      ),
    );
    if (!a || !b) throw new Error('users');
    ids.push(a.id, b.id);

    expect(await buddy.trustFacts(db, a.id)).toMatchObject({
      emailVerified: true,
      phoneVerified: false,
      identity: 'none',
    });
    await buddy.setVerifiedPhone(db, a.id, phone);
    const raw = await db.verifiedPhone.findUniqueOrThrow({ where: { userId: a.id } });
    expect(raw.phone).not.toContain(phone.slice(1));
    expect((await buddy.trustFacts(db, a.id)).phone).toBe(phone);
    await expect(buddy.setVerifiedPhone(db, b.id, phone)).rejects.toBeInstanceOf(
      buddy.PhoneTakenError,
    );
    await buddy.setVerifiedPhone(db, a.id, phone); // same account again is fine

    const sid = `test-${Date.now()}`;
    expect(await buddy.startIdentity(db, a.id, 'mock', sid)).toBe(true);
    expect(await buddy.applyIdentityDecision(db, 'unknown', 'approved', true)).toBeNull();
    expect(await buddy.applyIdentityDecision(db, sid, 'declined', null)).toBe(a.id);
    expect((await buddy.trustFacts(db, a.id)).identity).toBe('declined');

    const sid2 = `${sid}-2`;
    expect(await buddy.startIdentity(db, a.id, 'mock', sid2)).toBe(true);
    await buddy.applyIdentityDecision(db, sid2, 'approved', true);
    // A late "expired" event does not undo the approval, and a new session is not started.
    await buddy.applyIdentityDecision(db, sid2, 'expired', null);
    expect(await buddy.startIdentity(db, a.id, 'mock', `${sid}-3`)).toBe(false);
    expect(await buddy.trustFacts(db, a.id)).toMatchObject({
      phoneVerified: true,
      identity: 'approved',
      over18: true,
    });
  });
});
