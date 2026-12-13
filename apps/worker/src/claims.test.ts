import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NotificationMessage, Notifier, Recipient } from '@travelapp/core';
import {
  ConsoleClaimMailer,
  type ClaimEmail,
  type ClaimMailer,
} from '@travelapp/core/compensation';
import { claimRepo, createPrismaClient } from '@travelapp/db';
import { runClaimNotifications, runClaimSubmissions } from './claims';

const hasDb = !!process.env.DATABASE_URL;
// Test-owned carrier codes (not real airlines).
const OK = 'Z9';
const NONE = 'Z8';

class Recorder implements Notifier {
  readonly channel = 'email' as const;
  readonly name = 'recorder';
  sent: { to: string | null; m: NotificationMessage }[] = [];
  canReach(r: Recipient) {
    return !!r.email;
  }
  async send(r: Recipient, m: NotificationMessage) {
    this.sent.push({ to: r.email, m });
  }
}

class FailingMailer implements ClaimMailer {
  readonly name = 'failing';
  async send(_m: ClaimEmail): Promise<string> {
    throw new Error('smtp down');
  }
}

describe.skipIf(!hasDb)('claim worker jobs (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const now = new Date('2026-12-10T12:00:00Z');
  let userId = '';
  const ids: Record<string, string> = {};

  const claim = async (carrier: string, flightNumber: string) => {
    const { id } = await claimRepo.createClaim(db, userId, {
      regime: 'EU261',
      flightNumber,
      flightDate: new Date('2026-11-02'),
      fromIata: 'IST',
      toIata: 'FRA',
      carrier,
      disruption: 'delay',
      reason: 'technical',
      delayMinutes: 240,
      noticeDays: null,
      distanceKm: 1870,
      amountClaimed: 400,
      feePercent: 25,
      currency: 'EUR',
      passengerName: 'Test Passenger',
      bookingRef: 'ABC123',
      payoutIban: null,
      letter: `Dear Sir or Madam, flight ${flightNumber}.`,
      letterProvider: 'template',
    });
    await claimRepo.signClaim(db, userId, id, {
      name: 'Test Passenger',
      signedAt: new Date('2026-12-01T10:00:00Z'),
      hash: 'f'.repeat(64),
    });
    return id;
  };

  beforeAll(async () => {
    const u = await db.user.create({
      data: { email: `worker-claims-${Date.now()}@example.test`, locale: 'en' },
    });
    userId = u.id;
    await db.airlineContact.deleteMany({ where: { carrier: { in: [OK, NONE] } } });
    await db.airlineContact.create({
      data: {
        carrier: OK,
        name: 'Test Air',
        claimsEmail: 'claims@airline.test',
        sourceUrl: 'https://airline.test/contact',
        lastVerifiedAt: new Date('2026-12-01'),
        verifiedBy: 'test',
      },
    });
    ids.ok = await claim(OK, 'Z9100');
    ids.none = await claim(NONE, 'Z8100');
    // Earlier events (draft/signed) are the passenger's own; mark them so only new ones count.
    await db.claimEvent.updateMany({ where: { claim: { userId } }, data: { notifiedAt: now } });
  });

  afterAll(async () => {
    await db.user.deleteMany({ where: { id: userId } });
    await db.airlineContact.deleteMany({ where: { carrier: { in: [OK, NONE] } } });
    await db.$disconnect();
  });

  it('retries later when sending fails', async () => {
    const logs: string[] = [];
    const deps = {
      db,
      mailer: new FailingMailer(),
      notifiers: [],
      siteUrl: 'https://app.test',
      replyTo: null,
      now,
      log: (l: string) => logs.push(l),
    };
    const s = await runClaimSubmissions(deps);
    expect(s.failed).toBeGreaterThanOrEqual(1);
    expect((await db.claim.findUniqueOrThrow({ where: { id: ids.ok } })).status).toBe('signed');
    expect(logs.join()).toContain('will retry');
    expect(logs.join()).not.toContain('Test Passenger');
  });

  it('sends to the verified address once and waits where there is none', async () => {
    const mailer = new ConsoleClaimMailer(() => undefined);
    const deps = {
      db,
      mailer,
      notifiers: [],
      siteUrl: 'https://app.test',
      replyTo: 'claims@app.test',
      now,
    };
    // Other test suites share the database: look only at this suite's claims.
    const mine = (m: ConsoleClaimMailer) => m.sent.filter((e) => e.text.includes('Z9100'));
    await runClaimSubmissions(deps);
    expect(mine(mailer)).toHaveLength(1);
    expect(mine(mailer)[0]?.to).toBe('claims@airline.test');
    expect(mine(mailer)[0]?.text).toContain('Signed by: Test Passenger');
    const sent = await db.claim.findUniqueOrThrow({ where: { id: ids.ok } });
    expect(sent).toMatchObject({
      status: 'submitted',
      submittedTo: 'claims@airline.test',
      submissionId: 'console-claim-' + ids.ok,
    });
    expect((await db.claim.findUniqueOrThrow({ where: { id: ids.none } })).status).toBe(
      'needs_contact',
    );

    // Second run: nothing is sent again, needs_contact is not re-announced.
    await runClaimSubmissions(deps);
    expect(mine(mailer)).toHaveLength(1);
    expect(
      await db.claimEvent.count({ where: { claimId: ids.none, status: 'needs_contact' } }),
    ).toBe(1);
  });

  it('stale contacts are not used', async () => {
    await db.airlineContact.create({
      data: {
        carrier: NONE,
        name: 'Old Air',
        claimsEmail: 'old@airline.test',
        sourceUrl: 'https://airline.test/x',
        lastVerifiedAt: new Date('2026-09-01'),
        verifiedBy: 'test',
      },
    });
    const mailer = new ConsoleClaimMailer(() => undefined);
    await runClaimSubmissions({
      db,
      mailer,
      notifiers: [],
      siteUrl: 'https://app.test',
      replyTo: null,
      now,
    });
    expect(mailer.sent).toHaveLength(0);
  });

  it('notifies the passenger about new steps once', async () => {
    const rec = new Recorder();
    const deps = {
      db,
      mailer: new ConsoleClaimMailer(() => undefined),
      notifiers: [rec],
      siteUrl: 'https://app.test',
      replyTo: null,
      now,
    };
    await runClaimNotifications(deps);
    const mine = () => rec.sent.filter((x) => /Z9100|Z8100/.test(x.m.subject));
    expect(mine()).toHaveLength(2); // submitted + needs_contact
    const subjects = mine()
      .map((x) => x.m.subject)
      .join(' | ');
    expect(subjects).toContain('Z9100');
    expect(subjects).toContain('Sent to the airline');
    expect(rec.sent.find((x) => x.m.subject.includes('Z9100'))?.m.url).toBe(
      `https://app.test/en/compensation/claims/${ids.ok}`,
    );
    await runClaimNotifications(deps);
    expect(mine()).toHaveLength(2);
  });
});
