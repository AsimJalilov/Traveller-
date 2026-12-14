import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  MockVisaRuleSource,
  type NotificationMessage,
  type Notifier,
  type Recipient,
} from '@travelapp/core';
import { createPrismaClient } from '@travelapp/db';
import { parseRefreshDays, runVisaRefreshIfDue } from './visa-refresh';

const hasDb = !!process.env.DATABASE_URL;
const P = 'TM'; // test-owned passport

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

describe('parseRefreshDays', () => {
  it('defaults to 15 and accepts 1–90', () => {
    expect(parseRefreshDays(undefined)).toBe(15);
    expect(parseRefreshDays('7')).toBe(7);
    expect(parseRefreshDays('0')).toBe(15);
    expect(parseRefreshDays('abc')).toBe(15);
  });
});

describe.skipIf(!hasDb)('visa refresh job (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const cleanup = async () => {
    await db.visaReviewItem.deleteMany({ where: { passportCountryCode: P } });
    await db.visaRefreshRun.deleteMany({ where: { passportCountryCode: P } });
    await db.visaRule.deleteMany({ where: { passportCountryCode: P } });
  };
  beforeAll(async () => {
    await cleanup();
    for (const code of ['GE', 'TR', 'AL', 'CN'])
      await db.visaRule.create({
        data: {
          passportCountryCode: P,
          destinationCode: code,
          type: 'visa_free',
          maxStayDays: 30,
          sourceUrl: 'https://example.com',
          lastVerifiedAt: new Date('2026-12-01'),
          verifiedBy: 'Import: test',
        },
      });
  });
  afterAll(async () => {
    await cleanup();
    await db.$disconnect();
  });

  const source = new MockVisaRuleSource(
    ['GE', 'TR', 'AL'].map((c) => ({
      destinationCode: c,
      type: 'visa_free' as const,
      maxStayDays: 30,
      evisaUrl: null,
    })),
  );

  it('runs when due, e-mails the admins once and waits for the next interval', async () => {
    const rec = new Recorder();
    const deps = {
      db,
      source,
      notifiers: [rec],
      siteUrl: 'https://travel.example',
      intervalDays: 15,
      adminEmails: new Set(['owner@example.test']),
      passports: [P],
      now: new Date('2026-12-20T03:00:00Z'),
    };
    const first = await runVisaRefreshIfDue(deps);
    expect(first.runs).toHaveLength(1);
    expect(first.runs[0]).toMatchObject({ status: 'ok', missing: 1, confirmed: 3 });
    const mine = rec.sent.filter((s) => s.to === 'owner@example.test');
    expect(mine).toHaveLength(1);
    expect(mine[0]?.m.url).toBe('https://travel.example/az/admin/visa-review');
    expect(mine[0]?.m.subject).toContain('1');

    // Five days later: not due, nothing new to announce.
    const again = await runVisaRefreshIfDue({ ...deps, now: new Date('2026-12-25T03:00:00Z') });
    expect(again.runs).toHaveLength(0);
    expect(rec.sent.filter((s) => s.to === 'owner@example.test')).toHaveLength(1);

    // Sixteen days later: due again.
    const later = await runVisaRefreshIfDue({ ...deps, now: new Date('2027-01-05T03:00:00Z') });
    expect(later.runs).toHaveLength(1);
  });
});
