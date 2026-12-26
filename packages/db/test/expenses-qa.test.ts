import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  EXPENSE_CURRENCIES,
  MockCurrencyRateProvider,
  addDays,
  convertWithRate,
} from '@travelapp/core';
import { createPrismaClient } from '../src/client';
import * as repo from '../src/repositories/expenses';
import { ExpenseError, type ConvertFn } from '../src/repositories/expenses';

// QA edge cases for the expense split (integration, real database).
const hasDb = !!process.env.DATABASE_URL;
const today = new Date().toISOString().slice(0, 10);
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const convert: ConvertFn = async (amount, currency, to, date) =>
  convertWithRate(amount, currency, to, await new MockCurrencyRateProvider().rates(date));
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (e) {
    if (e instanceof ExpenseError) return e.code;
    throw e;
  }
};

describe.skipIf(!hasDb)('expense split — QA edge cases (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const users: string[] = [];
  const mk = async (tag: string, displayName: string | null = tag) => {
    const u = await db.user.create({
      data: { email: `expqa-${tag}-${Date.now()}-${Math.random()}@example.test`, displayName },
    });
    users.push(u.id);
    return u.id;
  };
  const mkTrip = async (userId: string) =>
    (
      await db.trip.create({
        data: {
          userId,
          destinationCode: 'GE',
          originAirport: 'GYD',
          startDate: day(addDays(today, 3)),
          endDate: day(addDays(today, 7)),
        },
      })
    ).id;
  let owner = '';
  let member = '';
  let other = '';
  beforeAll(async () => {
    owner = await mk('Nigar');
    member = await mk('Aysel');
    other = await mk('Kamran');
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  });

  const joinWithInvite = async (ledgerId: string, userId: string, maxUses = 1) => {
    const inv = await repo.createInvite(db, ledgerId, owner, { maxUses });
    if (!inv.ok) throw new Error('invite');
    return repo.acceptInvite(db, userId, { token: inv.invite.token });
  };

  it('start needs the owner name: no profile name and none typed → name_required; typed name is saved', async () => {
    const nameless = await mk('nameless', null);
    const t = await mkTrip(nameless);
    expect(await code(repo.createLedger(db, nameless, { tripId: t }, 'AZN'))).toBe('name_required');
    expect(await code(repo.createLedger(db, nameless, { tripId: t }, 'AZN', 'x'.repeat(41)))).toBe(
      'name_required',
    );
    const id = await repo.createLedger(db, nameless, { tripId: t }, 'AZN', '  Rauf  ');
    expect(id).toBeTruthy();
    const ctx = await repo.getLedger(db, id ?? '', nameless);
    expect(ctx?.participants[0]?.name).toBe('Rauf');
    expect((await db.user.findUniqueOrThrow({ where: { id: nameless } })).displayName).toBe('Rauf');
  });

  it('rounding: a 3-way split of 10.00 sums exactly, balances sum to 0, in every trip currency', async () => {
    for (const cur of EXPENSE_CURRENCIES) {
      const t = await mkTrip(owner);
      const id = (await repo.createLedger(db, owner, { tripId: t }, cur)) ?? '';
      const leyla = await repo.addNameParticipant(db, id, owner, 'Leyla');
      const murad = await repo.addNameParticipant(db, id, owner, 'Murad');
      const ctx0 = await repo.getLedger(db, id, owner);
      const ids = (ctx0?.participants ?? []).map((p) => p.id);
      expect(ids).toHaveLength(3);
      // 10.00 in the trip currency and 10.00 in each other currency (converted at the mock rate).
      for (const c of EXPENSE_CURRENCIES) {
        const r = await repo.addExpense(
          db,
          id,
          owner,
          {
            payerId: ids[0],
            amount: '10',
            currency: c,
            spentOn: today,
            splitMode: 'equal',
            participantIds: ids,
          },
          { convert },
        );
        expect(r.ok, `${c} on a ${cur} ledger`).toBe(true);
      }
      const ctx = await repo.getLedger(db, id, owner);
      for (const e of ctx?.expenses ?? [])
        expect(e.shares.reduce((a, s) => a + s.tripAmountCents, 0)).toBe(e.tripAmountCents);
      const same = ctx?.expenses.find((e) => e.currency === cur);
      expect(same?.shares.map((s) => s.tripAmountCents).sort()).toEqual([333, 333, 334]);
      expect(ctx?.balances.reduce((a, b) => a + b.balance, 0)).toBe(0);
      // Settling every suggested transfer brings everyone to exactly 0.
      for (const x of ctx?.transfers ?? [])
        await repo.createSettlement(db, id, owner, { ...x, amountCents: x.amount });
      const done = await repo.getLedger(db, id, owner);
      expect(done?.balances.every((b) => b.balance === 0)).toBe(true);
      expect(done?.transfers).toEqual([]);
      expect(leyla.ok && murad.ok).toBe(true);
    }
  });

  it('mixed currencies on one ledger; the currency locks after the first expense', async () => {
    const t = await mkTrip(owner);
    const id = (await repo.createLedger(db, owner, { tripId: t }, 'AZN')) ?? '';
    await repo.setLedgerCurrency(db, id, owner, 'EUR');
    const me = (await repo.getLedger(db, id, owner))?.me?.id ?? '';
    for (const [c, a] of [
      ['EUR', '10'],
      ['TRY', '100'],
      ['USD', '5.55'],
    ] as const)
      await repo.addExpense(
        db,
        id,
        owner,
        { payerId: me, amount: a, currency: c, spentOn: today, participantIds: [me] },
        { convert },
      );
    const ctx = await repo.getLedger(db, id, owner);
    expect(ctx?.currency).toBe('EUR');
    expect(ctx?.expenses.map((e) => e.currency).sort()).toEqual(['EUR', 'TRY', 'USD']);
    // TRY → EUR through AZN: 100 × 0.0412 / 1.82 ≈ 2.26 EUR.
    expect(ctx?.expenses.find((e) => e.currency === 'TRY')?.tripAmountCents).toBe(226);
    expect(await code(repo.setLedgerCurrency(db, id, owner, 'AZN'))).toBe('currency_locked');
  });

  it('a plain-name friend can be the payer; a member edits only what they created for them', async () => {
    const t = await mkTrip(owner);
    const id = (await repo.createLedger(db, owner, { tripId: t }, 'AZN')) ?? '';
    await joinWithInvite(id, member);
    const leyla = await repo.addNameParticipant(db, id, owner, 'Leyla');
    const lid = leyla.ok ? leyla.id : '';
    const ctx = await repo.getLedger(db, id, member);
    const all = (ctx?.participants ?? []).map((p) => p.id);
    const mine = await repo.addExpense(
      db,
      id,
      member,
      { payerId: lid, amount: '30', currency: 'AZN', spentOn: today, participantIds: all },
      { convert },
    );
    expect(mine.ok).toBe(true);
    const byOwner = await repo.addExpense(
      db,
      id,
      owner,
      { payerId: lid, amount: '9', currency: 'AZN', spentOn: today, participantIds: all },
      { convert },
    );
    const after = await repo.getLedger(db, id, member);
    expect(after?.balances.find((b) => b.participantId === lid)?.balance).toBe(3900 - 1300);
    expect(await code(repo.deleteExpense(db, id, byOwner.ok ? byOwner.id : '', member))).toBe(
      'not_allowed',
    );
    expect(await code(repo.deleteExpense(db, id, mine.ok ? mine.id : '', member))).toBe('ok');
  });

  it('a single-use name invite cannot be reused by someone else; the joiner keeps it as already-member', async () => {
    const t = await mkTrip(owner);
    const id = (await repo.createLedger(db, owner, { tripId: t }, 'AZN')) ?? '';
    const murad = await repo.addNameParticipant(db, id, owner, 'Murad');
    const inv = await repo.createInvite(db, id, owner, {
      participantId: murad.ok ? murad.id : '',
      maxUses: 5,
    });
    if (!inv.ok) throw new Error('invite');
    expect(inv.invite.maxUses).toBe(1);
    expect((await repo.acceptInvite(db, member, { token: inv.invite.token })).joined).toBe(true);
    // The same person again: straight in, nothing used.
    expect((await repo.acceptInvite(db, member, { token: inv.invite.token })).joined).toBe(false);
    // Anyone else with the same token or code: invite_invalid.
    expect(await code(repo.acceptInvite(db, other, { token: inv.invite.token }))).toBe(
      'invite_invalid',
    );
    expect(await code(repo.previewInvite(db, other, { code: inv.invite.code }))).toBe(
      'invite_invalid',
    );
    const ctx = await repo.getLedger(db, id, member);
    expect(ctx?.me?.id).toBe(murad.ok ? murad.id : 'x');
    expect(ctx?.me?.name).toBe('Aysel');
  });

  it('a removed member with a balance keeps read-only access; with 0 they lose it', async () => {
    const t = await mkTrip(owner);
    const id = (await repo.createLedger(db, owner, { tripId: t }, 'AZN')) ?? '';
    await joinWithInvite(id, member);
    await joinWithInvite(id, other);
    const ctx = await repo.getLedger(db, id, owner);
    const pid = (u: string) => ctx?.participants.find((p) => p.userId === u)?.id ?? '';
    await repo.addExpense(
      db,
      id,
      owner,
      {
        payerId: pid(owner),
        amount: '20',
        currency: 'AZN',
        spentOn: today,
        participantIds: [pid(owner), pid(member)],
      },
      { convert },
    );
    expect(await code(repo.leaveLedger(db, id, member))).toBe('balance_not_zero');
    await repo.removeParticipant(db, id, pid(member), owner);
    await repo.removeParticipant(db, id, pid(other), owner);
    const ro = await repo.getLedger(db, id, member);
    expect(ro?.access).toBe('readOnly');
    expect(ro?.writable).toBe(false);
    expect(await repo.getLedger(db, id, other)).toBeNull();
  });
});
