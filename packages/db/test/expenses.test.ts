import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MockCurrencyRateProvider, addDays, convertWithRate } from '@travelapp/core';
import { createPrismaClient } from '../src/client';
import { exportUserData } from '../src/repositories/export';
import * as repo from '../src/repositories/expenses';
import { ExpenseError, type ConvertFn } from '../src/repositories/expenses';

const hasDb = !!process.env.DATABASE_URL;
const today = new Date().toISOString().slice(0, 10);
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

const convert: ConvertFn = async (amount, currency, to, date) =>
  convertWithRate(amount, currency, to, await new MockCurrencyRateProvider().rates(date));
const noRates: ConvertFn = async () => null;

const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (e) {
    if (e instanceof ExpenseError) return e.code;
    throw e;
  }
};

describe.skipIf(!hasDb)('expense ledger repository (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const users: string[] = [];
  const mk = async (tag: string, displayName: string | null = tag) => {
    const u = await db.user.create({
      data: {
        email: `exp-${tag}-${Date.now()}-${Math.random()}@example.test`,
        phone: `+99450${Math.floor(Math.random() * 1e7)}`,
        displayName,
      },
    });
    users.push(u.id);
    return u.id;
  };
  const mkTrip = (userId: string) =>
    db.trip.create({
      data: {
        userId,
        destinationCode: 'GE',
        originAirport: 'GYD',
        startDate: day(addDays(today, 5)),
        endDate: day(addDays(today, 9)),
      },
    });
  let owner = '';
  let aysel = '';
  let murad = '';
  let outsider = '';
  let tripId = '';
  let ledgerId = '';
  beforeAll(async () => {
    owner = await mk('Nigar');
    aysel = await mk('Aysel');
    murad = await mk('Murad');
    outsider = await mk('Outsider');
    tripId = (await mkTrip(owner)).id;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  });

  const ownerPid = async () => {
    const ctx = await repo.getLedger(db, ledgerId, owner);
    return ctx?.me?.id ?? '';
  };

  it('only the trip owner creates the ledger; others get null; the same one is returned again', async () => {
    expect(await repo.createLedger(db, aysel, { tripId }, 'AZN')).toBeNull();
    ledgerId = (await repo.createLedger(db, owner, { tripId }, 'AZN')) ?? '';
    expect(ledgerId).not.toBe('');
    expect(await repo.createLedger(db, owner, { tripId }, 'USD')).toBe(ledgerId);
    const ctx = await repo.getLedger(db, ledgerId, owner);
    expect(ctx?.access).toBe('owner');
    expect(ctx?.participants).toHaveLength(1);
    expect(await repo.getLedger(db, ledgerId, outsider)).toBeNull();
  });

  it('adds plain names (encrypted) and an expense in GEL with the stored rate', async () => {
    const leyla = await repo.addNameParticipant(db, ledgerId, owner, 'Leyla');
    expect(leyla.ok).toBe(true);
    const raw = await db.expenseParticipant.findFirst({ where: { ledgerId, joinedVia: 'name' } });
    expect(raw?.name).toMatch(/^v1\./);
    expect(raw?.name).not.toContain('Leyla');
    const me = await ownerPid();
    const lid = leyla.ok ? leyla.id : '';
    const r = await repo.addExpense(
      db,
      ledgerId,
      owner,
      {
        payerId: me,
        amount: '50',
        currency: 'GEL',
        category: 'food',
        spentOn: today,
        description: 'Xinkali IBAN yox',
        splitMode: 'equal',
        participantIds: [me, lid],
      },
      { convert },
    );
    expect(r.ok).toBe(true);
    const e = await db.expense.findFirstOrThrow({ where: { ledgerId } });
    expect(e).toMatchObject({
      amountCents: 5000,
      currency: 'GEL',
      tripAmountCents: 3156,
      rateMicros: 631_200,
      rateSource: 'mock',
    });
    expect(e.rateDate.toISOString().slice(0, 10)).toBe(today);
    expect(e.description).toMatch(/^v1\./);
    const ctx = await repo.getLedger(db, ledgerId, owner);
    expect(ctx?.expenses[0]?.description).toBe('Xinkali IBAN yox');
    expect(ctx?.balances.reduce((a, b) => a + b.balance, 0)).toBe(0);
    expect(ctx?.transfers).toEqual([{ fromId: lid, toId: me, amount: 1578 }]);
  });

  it('refuses a currency change after the first expense, and an expense without a rate', async () => {
    expect(await code(repo.setLedgerCurrency(db, ledgerId, owner, 'USD'))).toBe('currency_locked');
    const me = await ownerPid();
    expect(
      await code(
        repo.addExpense(
          db,
          ledgerId,
          owner,
          { payerId: me, amount: '5', currency: 'TRY', participantIds: [me], spentOn: today },
          { convert: noRates },
        ),
      ),
    ).toBe('rate_error');
    const bad = await repo.addExpense(
      db,
      ledgerId,
      owner,
      {
        payerId: me,
        amount: '10',
        currency: 'AZN',
        spentOn: today,
        splitMode: 'exact',
        shares: { [me]: '3' },
      },
      { convert },
    );
    expect(bad).toEqual({ ok: false, errors: { shares: 'split_mismatch' } });
  });

  let inviteToken = '';
  let inviteCode = '';
  it('invites: hashes only, sign-in user preview, join, same balances for both', async () => {
    const created = await repo.createInvite(db, ledgerId, owner, { ttlDays: 7, maxUses: 3 });
    if (!created.ok) throw new Error('invite not created');
    inviteToken = created.invite.token;
    inviteCode = created.invite.code;
    const row = await db.expenseInvite.findUniqueOrThrow({ where: { id: created.invite.id } });
    expect(row.tokenHash).not.toContain(inviteToken);
    expect(JSON.stringify(row)).not.toContain(inviteCode);
    // Members cannot create invites.
    expect(await code(repo.createInvite(db, ledgerId, aysel, {}))).toBe('not_found');

    const preview = await repo.previewInvite(db, aysel, { token: inviteToken });
    expect(preview).toMatchObject({
      ledgerId,
      alreadyMember: false,
      ownerName: 'Nigar',
      memberCount: 2,
      linkName: null,
      myName: 'Aysel',
    });
    expect(JSON.stringify(preview)).not.toMatch(/@example\.test|\+99450/);
    expect(await repo.acceptInvite(db, aysel, { token: inviteToken })).toEqual({
      ledgerId,
      joined: true,
    });
    // Already a member: straight to the ledger, uses not counted again.
    expect(await repo.acceptInvite(db, aysel, { token: inviteToken })).toEqual({
      ledgerId,
      joined: false,
    });
    expect((await db.expenseInvite.findUniqueOrThrow({ where: { id: row.id } })).uses).toBe(1);
    // The code joins the same way.
    expect(
      (
        await repo.acceptInvite(db, murad, {
          code: inviteCode.toLowerCase().replace(/^(.{4})/, '$1-'),
        })
      ).joined,
    ).toBe(true);
    const a = await repo.getLedger(db, ledgerId, aysel);
    const o = await repo.getLedger(db, ledgerId, owner);
    expect(a?.access).toBe('edit');
    expect(a?.balances).toEqual(o?.balances);
    expect(a?.transfers).toEqual(o?.transfers);
  });

  it('every invalid invite gives the same invite_invalid; suspended users cannot accept', async () => {
    for (const secret of [{ token: 'x'.repeat(43) }, { code: 'ZZZZ-ZZZZ' }, { code: 'nope' }])
      expect(await code(repo.previewInvite(db, outsider, secret))).toBe('invite_invalid');
    const exp = await repo.createInvite(db, ledgerId, owner, { ttlDays: 1, maxUses: 1 });
    const rev = await repo.createInvite(db, ledgerId, owner, { ttlDays: 1, maxUses: 1 });
    if (!exp.ok || !rev.ok) throw new Error('invites');
    await db.expenseInvite.update({
      where: { id: exp.invite.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await repo.revokeInvite(db, ledgerId, rev.invite.id, owner);
    expect(await code(repo.previewInvite(db, outsider, { token: exp.invite.token }))).toBe(
      'invite_invalid',
    );
    expect(await code(repo.acceptInvite(db, outsider, { token: rev.invite.token }))).toBe(
      'invite_invalid',
    );
    // Used up.
    const one = await repo.createInvite(db, ledgerId, owner, { ttlDays: 1, maxUses: 1 });
    if (!one.ok) throw new Error('invite');
    const extra = await mk('Extra');
    await repo.acceptInvite(db, extra, { token: one.invite.token });
    expect(await code(repo.previewInvite(db, outsider, { token: one.invite.token }))).toBe(
      'invite_invalid',
    );
    await repo.removeParticipant(
      db,
      ledgerId,
      (await repo.getLedger(db, ledgerId, extra))?.me?.id ?? '',
      owner,
    );
    // Blocked by the owner, and suspended.
    await db.memberBlock.create({ data: { blockerId: owner, blockedId: outsider } });
    expect(await code(repo.previewInvite(db, outsider, { token: inviteToken }))).toBe(
      'invite_invalid',
    );
    await db.memberBlock.deleteMany({ where: { blockerId: owner } });
    await db.buddySuspension.create({ data: { userId: outsider, reason: 'test' } });
    expect(await code(repo.acceptInvite(db, outsider, { token: inviteToken }))).toBe(
      'invite_invalid',
    );
    await db.buddySuspension.delete({ where: { userId: outsider } });
  });

  it('a name invite turns "Leyla" into the user: history stays, the plain name is erased', async () => {
    const ctx = await repo.getLedger(db, ledgerId, owner);
    const leyla = ctx?.participants.find((p) => p.kind === 'name');
    if (!leyla) throw new Error('no Leyla');
    const before = ctx?.balances.find((b) => b.participantId === leyla.id)?.balance;
    const inv = await repo.createInvite(db, ledgerId, owner, {
      participantId: leyla.id,
      maxUses: 5,
    });
    if (!inv.ok) throw new Error('invite');
    expect(inv.invite.maxUses).toBe(1);
    const leylaUser = await mk('LeylaUser', null);
    expect(await code(repo.acceptInvite(db, leylaUser, { token: inv.invite.token }))).toBe(
      'name_required',
    );
    const p = await repo.previewInvite(db, leylaUser, { token: inv.invite.token });
    expect(p.linkName).toBe('Leyla');
    expect(p.myName).toBeNull();
    await repo.acceptInvite(db, leylaUser, { token: inv.invite.token, displayName: 'Leyla M' });
    const row = await db.expenseParticipant.findUniqueOrThrow({ where: { id: leyla.id } });
    expect(row).toMatchObject({ userId: leylaUser, name: null });
    const after = await repo.getLedger(db, ledgerId, leylaUser);
    expect(after?.me?.id).toBe(leyla.id);
    expect(after?.balances.find((b) => b.participantId === leyla.id)?.balance).toBe(before);
    expect(await code(repo.acceptInvite(db, outsider, { token: inv.invite.token }))).toBe(
      'invite_invalid',
    );
  });

  it('permissions: payer user or owner edits; others not_allowed; outsiders not_found', async () => {
    const ctx = await repo.getLedger(db, ledgerId, aysel);
    const me = ctx?.me?.id ?? '';
    const all = ctx?.participants.filter((p) => !p.removed).map((p) => p.id) ?? [];
    const r = await repo.addExpense(
      db,
      ledgerId,
      aysel,
      { payerId: me, amount: '30', currency: 'AZN', spentOn: today, participantIds: all },
      { convert },
    );
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    const edit = {
      payerId: me,
      amount: '36',
      currency: 'AZN',
      spentOn: today,
      participantIds: all,
    };
    expect(await code(repo.updateExpense(db, ledgerId, r.id, murad, edit, { convert }))).toBe(
      'not_allowed',
    );
    expect(await code(repo.deleteExpense(db, ledgerId, r.id, murad))).toBe('not_allowed');
    expect(await code(repo.updateExpense(db, ledgerId, r.id, outsider, edit, { convert }))).toBe(
      'not_found',
    );
    expect((await repo.updateExpense(db, ledgerId, r.id, aysel, edit, { convert })).ok).toBe(true);
    expect((await repo.updateExpense(db, ledgerId, r.id, owner, edit, { convert })).ok).toBe(true);
    const shares = await db.expenseShare.findMany({ where: { expenseId: r.id } });
    expect(shares.reduce((a, s) => a + s.tripAmountCents, 0)).toBe(3600);
    // Members don't manage participants.
    expect(await code(repo.addNameParticipant(db, ledgerId, aysel, 'Zaur'))).toBe('not_allowed');
    // Notices: the people in the split (not the author), no description.
    const notices = await db.expenseNotice.findMany({ where: { ledgerId, kind: 'added' } });
    const muradPid = (await repo.getLedger(db, ledgerId, murad))?.me?.id;
    expect(notices.some((n) => n.participantId === muradPid)).toBe(true);
    expect(notices.some((n) => n.participantId === me && n.actorUserId === aysel)).toBe(false);
  });

  it('settle-up: payer → pending (no change), receiver confirms; decline; undo by receiver or owner', async () => {
    const a = await repo.getLedger(db, ledgerId, aysel);
    const m = await repo.getLedger(db, ledgerId, murad);
    const ayselPid = a?.me?.id ?? '';
    const muradPid = m?.me?.id ?? '';
    const before = a?.balances;
    const s = await repo.createSettlement(db, ledgerId, murad, {
      fromId: muradPid,
      toId: ayselPid,
      amount: '12',
    });
    expect(s.status).toBe('pending');
    expect((await repo.getLedger(db, ledgerId, aysel))?.balances).toEqual(before);
    const ask = await db.expenseNotice.findFirst({
      where: { ledgerId, kind: 'confirmAsk', participantId: ayselPid },
    });
    expect(ask?.amountCents).toBe(1200);
    // Someone else cannot confirm; the receiver can.
    expect(await code(repo.decideSettlement(db, ledgerId, s.id, murad, 'confirm'))).toBe(
      'not_allowed',
    );
    expect(await repo.decideSettlement(db, ledgerId, s.id, aysel, 'confirm')).toBe('confirmed');
    const after = await repo.getLedger(db, ledgerId, aysel);
    expect(after?.balances.find((b) => b.participantId === muradPid)?.sent).toBe(1200);
    expect(
      await db.expenseNotice.count({
        where: { ledgerId, kind: 'confirmed', participantId: muradPid },
      }),
    ).toBe(1);
    expect(await code(repo.undoSettlement(db, ledgerId, s.id, murad))).toBe('not_allowed');
    await repo.undoSettlement(db, ledgerId, s.id, aysel);
    expect((await repo.getLedger(db, ledgerId, aysel))?.balances).toEqual(before);

    const d = await repo.createSettlement(db, ledgerId, murad, {
      fromId: muradPid,
      toId: ayselPid,
      amountCents: 500,
    });
    expect(await repo.decideSettlement(db, ledgerId, d.id, aysel, 'decline')).toBe('declined');
    expect((await repo.getLedger(db, ledgerId, aysel))?.balances).toEqual(before);
    // The receiver marking it is confirmed at once; a third person cannot mark it.
    const r = await repo.createSettlement(db, ledgerId, aysel, {
      fromId: muradPid,
      toId: ayselPid,
      amountCents: 100,
    });
    expect(r.status).toBe('confirmed');
    await repo.undoSettlement(db, ledgerId, r.id, owner);
    const ownerP = await ownerPid();
    expect(
      await code(
        repo.createSettlement(db, ledgerId, murad, { fromId: ownerP, toId: ayselPid, amount: '1' }),
      ),
    ).toBe('not_allowed');
    // Owner confirms for a plain-name receiver.
    const plain = await repo.addNameParticipant(db, ledgerId, owner, 'Kamran');
    if (!plain.ok) throw new Error('name');
    const p = await repo.createSettlement(db, ledgerId, murad, {
      fromId: muradPid,
      toId: plain.id,
      amount: '1',
    });
    expect(p.status).toBe('pending');
    expect(
      await db.expenseNotice.count({
        where: { ledgerId, kind: 'confirmAsk', participantId: ownerP },
      }),
    ).toBe(1);
    expect(await repo.decideSettlement(db, ledgerId, p.id, owner, 'confirm')).toBe('confirmed');
    await repo.undoSettlement(db, ledgerId, p.id, owner);
    // Without any history left, removing deletes the participant.
    await repo.removeParticipant(db, ledgerId, plain.id, owner);
    expect(await db.expenseParticipant.findUnique({ where: { id: plain.id } })).toBeNull();
  });

  it('leaving needs a balance of 0; removed members keep read-only access while they owe', async () => {
    expect(await code(repo.leaveLedger(db, ledgerId, murad))).toBe('balance_not_zero');
    const m = await repo.getLedger(db, ledgerId, murad);
    await repo.removeParticipant(db, ledgerId, m?.me?.id ?? '', owner);
    const ro = await repo.getLedger(db, ledgerId, murad);
    expect(ro?.access).toBe('readOnly');
    expect(ro?.writable).toBe(false);
    expect(
      await code(
        repo.addExpense(
          db,
          ledgerId,
          murad,
          { payerId: ro?.me?.id, amount: '1', currency: 'AZN', spentOn: today },
          { convert },
        ),
      ),
    ).toBe('read_only');
    expect(await code(repo.createInvite(db, ledgerId, murad, {}))).toBe('read_only');
  });

  it('member views carry no e-mail, phone or other user ids', async () => {
    const ctx = await repo.getLedger(db, ledgerId, aysel);
    const shared = await repo.sharedLedgers(db, aysel);
    expect(shared.map((s) => s.id)).toContain(ledgerId);
    const json = JSON.stringify(ctx?.participants.map(({ userId: _u, ...p }) => p));
    expect(json).not.toMatch(/@example\.test|\+99450/);
    for (const u of [owner, murad]) expect(json).not.toContain(u);
  });

  it('limits come from the owner plan: the 7th participant and the 61st expense are refused', async () => {
    const t = await mkTrip(owner);
    const lid = (await repo.createLedger(db, owner, { tripId: t.id }, 'AZN')) ?? '';
    for (let i = 0; i < 5; i++) await repo.addNameParticipant(db, lid, owner, `N${i}`);
    expect(await code(repo.addNameParticipant(db, lid, owner, 'N6'))).toBe('participant_limit');
    expect(await code(repo.createInvite(db, lid, owner, { maxUses: 1 }))).toBe('participant_limit');
    const ctx = await repo.getLedger(db, lid, owner);
    const me = ctx?.me?.id ?? '';
    const rate = await new MockCurrencyRateProvider().rates(today);
    await db.expense.createMany({
      data: Array.from({ length: 60 }, () => ({
        ledgerId: lid,
        payerId: me,
        amountCents: 100,
        currency: 'AZN',
        rateMicros: 1_000_000,
        rateDate: day(rate.date),
        rateSource: '—',
        tripAmountCents: 100,
        category: 'other',
        spentOn: day(today),
        splitMode: 'equal',
      })),
    });
    try {
      await repo.addExpense(
        db,
        lid,
        owner,
        { payerId: me, amount: '1', currency: 'AZN', spentOn: today, participantIds: [me] },
        { convert },
      );
      throw new Error('should refuse');
    } catch (e) {
      expect(e).toBeInstanceOf(ExpenseError);
      expect((e as ExpenseError).code).toBe('expense_limit');
      expect((e as ExpenseError).extra).toEqual({ limit: 60, premium: false });
    }
    // Premium: 12 people / 300 expenses.
    await db.subscription.create({
      data: {
        userId: owner,
        provider: 'mock',
        externalId: `exp-test-${Date.now()}`,
        period: 'monthly',
        status: 'active',
        currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000),
      },
    });
    expect((await repo.addNameParticipant(db, lid, owner, 'N6')).ok).toBe(true);
    expect(
      (
        await repo.addExpense(
          db,
          lid,
          owner,
          { payerId: me, amount: '1', currency: 'AZN', spentOn: today, participantIds: [me] },
          { convert },
        )
      ).ok,
    ).toBe(true);
    const full = await repo.getLedger(db, lid, owner);
    if (!full) throw new Error('ledger');
    expect(await repo.ledgerUsage(db, full)).toMatchObject({
      maxParticipants: 12,
      maxExpenses: 300,
    });
    await db.subscription.delete({ where: { userId: owner } });
  });

  it('buddy plan: accepted members join; pending / declined / others cannot see it', async () => {
    const planOwner = await mk('Planner');
    const acc = await mk('Accepted');
    const pend = await mk('Pending');
    const plan = await db.tripPlan.create({
      data: {
        ownerId: planOwner,
        destinationCode: 'TR',
        startDate: day(addDays(today, 3)),
        endDate: day(addDays(today, 6)),
        spots: 3,
        description: 'test',
      },
    });
    await db.joinRequest.createMany({
      data: [
        { planId: plan.id, requesterId: acc, message: 'hi', status: 'accepted' },
        { planId: plan.id, requesterId: pend, message: 'hi', status: 'pending' },
      ],
    });
    expect(await code(repo.joinPlanLedger(db, plan.id, acc))).toBe('not_found'); // no ledger yet
    expect(await repo.createLedger(db, acc, { planId: plan.id }, 'TRY')).toBeNull();
    const lid = (await repo.createLedger(db, planOwner, { planId: plan.id }, 'TRY')) ?? '';
    expect(await code(repo.joinPlanLedger(db, plan.id, pend))).toBe('not_found');
    expect(await repo.joinPlanLedger(db, plan.id, acc)).toBe(lid);
    const ctx = await repo.getLedger(db, lid, acc);
    expect(ctx?.access).toBe('edit');
    expect(
      (
        await repo.addExpense(
          db,
          lid,
          acc,
          {
            payerId: ctx?.me?.id,
            amount: '300',
            currency: 'TRY',
            spentOn: today,
            participantIds: ctx?.participants.map((p) => p.id),
          },
          { convert },
        )
      ).ok,
    ).toBe(true);
    expect(await repo.getLedger(db, lid, pend)).toBeNull();
    expect(await repo.getLedger(db, lid, outsider)).toBeNull();
    // Leaving the plan: read-only, debts stay visible.
    await db.joinRequest.updateMany({
      where: { planId: plan.id, requesterId: acc },
      data: { status: 'cancelled' },
    });
    expect((await repo.getLedger(db, lid, acc))?.access).toBe('readOnly');
    // Deleting the plan removes its ledger and invites.
    await repo.createInvite(db, lid, planOwner, {});
    await db.tripPlan.delete({ where: { id: plan.id } });
    expect(await db.expenseLedger.count({ where: { id: lid } })).toBe(0);
    expect(await db.expenseInvite.count({ where: { ledgerId: lid } })).toBe(0);
  });

  it('export: own ledgers and joined ones, without plain names of others or tokens', async () => {
    await repo.addNameParticipant(db, ledgerId, owner, 'Kamran');
    const mine = await exportUserData(db, owner);
    const theirs = await exportUserData(db, aysel);
    const o = mine?.expenseLedgers.find((l) => l.id === ledgerId);
    const a = theirs?.expenseLedgers.find((l) => l.id === ledgerId);
    expect(o?.role).toBe('owner');
    expect(o?.participants.some((p) => p.name === 'Kamran')).toBe(true);
    expect(o?.expenses.some((e) => e.description === 'Xinkali IBAN yox')).toBe(true);
    expect(o?.invitesCreated.length).toBeGreaterThan(0);
    expect(JSON.stringify(mine)).not.toContain(inviteToken);
    expect(a?.role).toBe('member');
    expect(a?.participants.some((p) => p.name === 'Kamran')).toBe(false);
    expect(a?.expenses.some((e) => e.description === 'Xinkali IBAN yox')).toBe(false);
    expect(a?.invitesCreated).toEqual([]);
    expect(a?.expenses.every((e) => e.rateSource && e.tripAmountCents > 0)).toBe(true);
  });

  it('deletion: a member becomes "Silinmiş istifadəçi" without descriptions; the owner takes the ledger along', async () => {
    const ctx = await repo.getLedger(db, ledgerId, aysel);
    const ayselPid = ctx?.me?.id ?? '';
    await db.expense.updateMany({
      where: { ledgerId, createdById: aysel },
      data: { description: 'secret' },
    });
    await db.$transaction([
      ...repo.forgetUserInLedgers(db, aysel),
      db.user.delete({ where: { id: aysel } }),
    ]);
    const row = await db.expenseParticipant.findUniqueOrThrow({ where: { id: ayselPid } });
    expect(row).toMatchObject({ userId: null, deletedUser: true });
    const view = await repo.getLedger(db, ledgerId, owner);
    const p = view?.participants.find((x) => x.id === ayselPid);
    expect(p?.deleted).toBe(true);
    expect(view?.expenses.filter((e) => e.payerId === ayselPid).length).toBeGreaterThan(0);
    expect(view?.expenses.every((e) => e.description !== 'secret')).toBe(true);
    expect(view?.balances.reduce((s, b) => s + b.balance, 0)).toBe(0);

    await db.$transaction([
      ...repo.forgetUserInLedgers(db, owner),
      db.user.delete({ where: { id: owner } }),
    ]);
    expect(await db.expenseLedger.count({ where: { id: ledgerId } })).toBe(0);
    expect(await db.expenseInvite.count({ where: { ledgerId } })).toBe(0);
  });
});
