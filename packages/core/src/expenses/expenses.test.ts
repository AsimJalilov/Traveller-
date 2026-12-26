import { describe, expect, it } from 'vitest';
import { FREE, PREMIUM } from '../billing/plans';
import { MockCurrencyRateProvider } from '../travel/currency';
import {
  SAME_CURRENCY_SOURCE,
  allocateProportional,
  balanceDirection,
  balances,
  canAccessLedger,
  canConfirm,
  canEditExpense,
  canSettle,
  canWrite,
  convertWithRate,
  expenseInputSchema,
  formatInviteCode,
  formatRate,
  inviteInputSchema,
  inviteStatus,
  inviteUsesAllowed,
  ledgerLocked,
  minimalTransfers,
  moneyRisk,
  normalizeInviteCode,
  parseAmountToCents,
  participantLabels,
  participantNameSchema,
  pendingIsStale,
  sharesInTripCurrency,
  splitEqual,
  validateExact,
  type ExpenseActor,
} from './expenses';
import { hashInviteCode, hashInviteToken, isInviteToken, newInviteSecret } from './secret';

/** Small deterministic PRNG so the property tests are repeatable. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe('splitEqual', () => {
  it('gives the remainder cents to the first participants', () => {
    expect(splitEqual(1000, ['a', 'b', 'c'])).toEqual([
      { participantId: 'a', cents: 334 },
      { participantId: 'b', cents: 333 },
      { participantId: 'c', cents: 333 },
    ]);
    expect(splitEqual(1001, ['a', 'b', 'c']).map((s) => s.cents)).toEqual([334, 334, 333]);
    expect(splitEqual(5, ['a'])).toEqual([{ participantId: 'a', cents: 5 }]);
    expect(splitEqual(100, [])).toEqual([]);
  });

  it('always adds up to the total (property)', () => {
    const r = rng(1);
    for (let k = 0; k < 500; k++) {
      const total = 1 + Math.floor(r() * 10_000_000);
      const n = 1 + Math.floor(r() * 12);
      const parts = splitEqual(
        total,
        Array.from({ length: n }, (_, i) => `p${i}`),
      ).map((s) => s.cents);
      expect(sum(parts)).toBe(total);
      expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
    }
  });
});

describe('validateExact and allocateProportional', () => {
  it('refuses exact amounts that do not add up', () => {
    expect(validateExact(1000, [500, 500])).toEqual({ ok: true, remaining: 0 });
    expect(validateExact(1000, [500, 180])).toMatchObject({
      ok: false,
      remaining: 320,
      code: 'split_mismatch',
    });
    expect(validateExact(1000, [600, 500])).toMatchObject({ ok: false, remaining: -100 });
  });

  it('carries exact shares over to a converted total exactly', () => {
    const r = rng(7);
    for (let k = 0; k < 300; k++) {
      const n = 1 + Math.floor(r() * 8);
      const weights = Array.from({ length: n }, () => 1 + Math.floor(r() * 50_000));
      const total = Math.floor(r() * 9_000_000);
      const parts = allocateProportional(total, weights);
      expect(sum(parts)).toBe(total);
      expect(parts.every((p) => p >= 0)).toBe(true);
    }
    expect(allocateProportional(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocateProportional(631, [700, 300])).toEqual([442, 189]);
  });

  it('shares in the trip currency add up to the converted total', () => {
    expect(sharesInTripCurrency(3156, { mode: 'equal', participantIds: ['a', 'b', 'c'] })).toEqual([
      { participantId: 'a', tripAmountCents: 1052 },
      { participantId: 'b', tripAmountCents: 1052 },
      { participantId: 'c', tripAmountCents: 1052 },
    ]);
    const exact = sharesInTripCurrency(3156, {
      mode: 'exact',
      shares: [
        { participantId: 'a', cents: 3000 },
        { participantId: 'b', cents: 2000 },
      ],
    });
    expect(sum(exact.map((s) => s.tripAmountCents))).toBe(3156);
  });
});

describe('parseAmountToCents', () => {
  it('reads typed amounts with comma or dot', () => {
    expect(parseAmountToCents('12,50')).toBe(1250);
    expect(parseAmountToCents('12.5')).toBe(1250);
    expect(parseAmountToCents('1 000')).toBe(100_000);
    expect(parseAmountToCents('0,01')).toBe(1);
    expect(parseAmountToCents(18.4)).toBe(1840);
  });
  it('refuses zero, negatives, three decimals and text', () => {
    for (const v of ['0', '-5', '1.234', 'abc', '', null, undefined, 0, -1, 1.234, '1e5'])
      expect(parseAmountToCents(v)).toBeNull();
  });
});

describe('expenseInputSchema', () => {
  const schema = expenseInputSchema({
    today: '2026-12-26',
    tripStart: '2027-01-10',
    participantIds: ['a', 'b', 'c'],
  });
  const ok = {
    payerId: 'a',
    amount: '30,00',
    currency: 'GEL',
    category: 'food',
    spentOn: '2026-12-26',
    description: '  Nahar  ',
    splitMode: 'equal',
    participantIds: ['a', 'b', 'c'],
  };

  it('parses an equal split', () => {
    const r = schema.parse(ok);
    expect(r).toMatchObject({
      payerId: 'a',
      amountCents: 3000,
      currency: 'GEL',
      category: 'food',
      description: 'Nahar',
      split: { mode: 'equal', participantIds: ['a', 'b', 'c'] },
    });
  });

  it('parses exact amounts and refuses a mismatch with split_mismatch', () => {
    expect(
      schema.parse({ ...ok, splitMode: 'exact', shares: { a: '10', b: '20', c: '' } }).split,
    ).toEqual({
      mode: 'exact',
      shares: [
        { participantId: 'a', cents: 1000 },
        { participantId: 'b', cents: 2000 },
      ],
    });
    const bad = schema.safeParse({ ...ok, splitMode: 'exact', shares: { a: '10', b: '10' } });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues[0]?.message).toBe('split_mismatch');
  });

  it.each([
    [{ amount: '0' }, 'amount_invalid'],
    [{ amount: '100000,01' }, 'amount_too_large'],
    [{ currency: 'RUB' }, 'currency_invalid'],
    [{ category: 'gifts' }, 'category_invalid'],
    [{ spentOn: '2026-12-27' }, 'date_future'],
    [{ spentOn: '2026-12-01' }, 'date_too_early'],
    [{ description: 'x'.repeat(121) }, 'description_too_long'],
    [{ payerId: 'zz' }, 'payer_invalid'],
    [{ participantIds: [] }, 'split_empty'],
    [{ participantIds: ['a', 'zz'] }, 'split_invalid'],
  ])('refuses %o with %s', (patch, code) => {
    const r = schema.safeParse({ ...ok, ...patch });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe(code);
  });

  it('accepts expenses up to 30 days before the trip and lets the payer stay outside the split', () => {
    const s = expenseInputSchema({
      today: '2027-01-15',
      tripStart: '2027-01-10',
      participantIds: ['a', 'b'],
    });
    expect(s.safeParse({ ...ok, spentOn: '2026-12-11', participantIds: ['b'] }).success).toBe(true);
    expect(s.safeParse({ ...ok, spentOn: '2026-12-10' }).success).toBe(false);
  });
});

describe('balances', () => {
  const ids = ['a', 'b', 'c'];
  const expenses = [
    { payerId: 'a', tripAmountCents: 3000 },
    { payerId: 'b', tripAmountCents: 1200 },
  ];
  const shares = [
    ...splitEqual(3000, ids).map((s) => ({
      participantId: s.participantId,
      tripAmountCents: s.cents,
    })),
    ...splitEqual(1200, ['b', 'c']).map((s) => ({
      participantId: s.participantId,
      tripAmountCents: s.cents,
    })),
  ];

  it('adds up to 0 and counts paid and share per person', () => {
    const b = balances(ids, expenses, shares, []);
    expect(sum(b.map((x) => x.balance))).toBe(0);
    expect(b.find((x) => x.participantId === 'a')).toMatchObject({
      paid: 3000,
      share: 1000,
      balance: 2000,
    });
    expect(b.find((x) => x.participantId === 'c')).toMatchObject({ balance: -1600 });
  });

  it('a confirmed full settlement brings both to 0; pending or declined change nothing', () => {
    const base = balances(
      ['a', 'b'],
      [{ payerId: 'a', tripAmountCents: 1000 }],
      [{ participantId: 'b', tripAmountCents: 1000 }],
      [],
    );
    expect(base.map((x) => x.balance)).toEqual([1000, -1000]);
    for (const status of ['pending', 'declined']) {
      const b = balances(
        ['a', 'b'],
        [{ payerId: 'a', tripAmountCents: 1000 }],
        [{ participantId: 'b', tripAmountCents: 1000 }],
        [{ fromId: 'b', toId: 'a', tripAmountCents: 1000, status }],
      );
      expect(b.map((x) => x.balance)).toEqual([1000, -1000]);
    }
    const done = balances(
      ['a', 'b'],
      [{ payerId: 'a', tripAmountCents: 1000 }],
      [{ participantId: 'b', tripAmountCents: 1000 }],
      [{ fromId: 'b', toId: 'a', tripAmountCents: 1000, status: 'confirmed' }],
    );
    expect(done.map((x) => x.balance)).toEqual([0, 0]);
  });

  it('sums to 0 for random ledgers (property)', () => {
    const r = rng(3);
    for (let k = 0; k < 200; k++) {
      const n = 2 + Math.floor(r() * 10);
      const people = Array.from({ length: n }, (_, i) => `p${i}`);
      const ex: { payerId: string; tripAmountCents: number }[] = [];
      const sh: { participantId: string; tripAmountCents: number }[] = [];
      for (let e = 0; e < 1 + Math.floor(r() * 20); e++) {
        const total = 1 + Math.floor(r() * 50_000);
        const payer = people[Math.floor(r() * n)] ?? 'p0';
        const among = people.filter(() => r() > 0.4);
        const split = among.length ? among : [payer];
        ex.push({ payerId: payer, tripAmountCents: total });
        for (const s of splitEqual(total, split))
          sh.push({ participantId: s.participantId, tripAmountCents: s.cents });
      }
      expect(sum(balances(people, ex, sh, []).map((x) => x.balance))).toBe(0);
    }
  });
});

describe('minimalTransfers', () => {
  const bal = (o: Record<string, number>) =>
    Object.entries(o).map(([participantId, balance]) => ({ participantId, balance }));

  it('settles {A:+30, B:+20, C:−30, D:−20} in 2 transfers', () => {
    expect(minimalTransfers(bal({ A: 30, B: 20, C: -30, D: -20 }))).toEqual([
      { fromId: 'C', toId: 'A', amount: 30 },
      { fromId: 'D', toId: 'B', amount: 20 },
    ]);
  });

  it('needs 3 when one person owes everyone', () => {
    const t = minimalTransfers(bal({ A: -60, B: 20, C: 25, D: 15 }));
    expect(t).toHaveLength(3);
    expect(t.every((x) => x.fromId === 'A')).toBe(true);
  });

  it('finds the zero-sum groups greedy matching misses', () => {
    // Greedy pays 7→… first and needs 4; the exact answer is 3 ({+5,−5} and {+7,−4,−3}).
    const t = minimalTransfers(bal({ A: 7, B: 5, C: -5, D: -4, E: -3 }));
    expect(t).toHaveLength(3);
  });

  it('returns nothing when everyone is settled', () => {
    expect(minimalTransfers(bal({ A: 0, B: 0 }))).toEqual([]);
    expect(minimalTransfers([])).toEqual([]);
  });

  it('is never more than n − 1, settles every balance and is deterministic (property)', () => {
    const r = rng(11);
    for (let k = 0; k < 150; k++) {
      const n = 2 + Math.floor(r() * 14); // above 12 uses the greedy fallback
      const vals = Array.from({ length: n - 1 }, () => Math.floor(r() * 20_000) - 10_000);
      vals.push(-sum(vals));
      const input = vals.map((balance, i) => ({ participantId: `p${i}`, balance }));
      const t = minimalTransfers(input);
      const nonZero = vals.filter((v) => v !== 0).length;
      expect(t.length).toBeLessThanOrEqual(Math.max(0, nonZero - 1));
      const left = new Map(input.map((p) => [p.participantId, p.balance]));
      for (const x of t) {
        expect(x.amount).toBeGreaterThan(0);
        left.set(x.fromId, (left.get(x.fromId) ?? 0) + x.amount);
        left.set(x.toId, (left.get(x.toId) ?? 0) - x.amount);
      }
      expect([...left.values()].every((v) => v === 0)).toBe(true);
      expect(minimalTransfers(input)).toEqual(t);
    }
  });

  it('keeps 12 people with tiny groups exact', () => {
    const o: Record<string, number> = {};
    for (let i = 0; i < 6; i++) {
      o[`c${i}`] = 100 + i;
      o[`d${i}`] = -(100 + i);
    }
    expect(minimalTransfers(bal(o))).toHaveLength(6);
  });

  it('names the direction in words', () => {
    expect(balanceDirection(-1)).toBe('owes');
    expect(balanceDirection(5)).toBe('owed');
    expect(balanceDirection(0)).toBe('settled');
  });
});

describe('convertWithRate', () => {
  it('stores the converted amount, the rate, its date and source', async () => {
    const table = await new MockCurrencyRateProvider().rates('2026-12-26');
    const c = convertWithRate(5000, 'GEL', 'AZN', table);
    expect(c).toEqual({
      tripAmountCents: 3156,
      rateMicros: 631_200,
      rateDate: '2026-12-26',
      rateSource: 'mock',
    });
    expect(formatRate(c?.rateMicros ?? 0)).toBe('0.6312');
    const usd = convertWithRate(10_000, 'AZN', 'USD', table);
    expect(usd?.tripAmountCents).toBe(5882);
  });

  it('same currency: rate 1 and source "—"', () => {
    expect(
      convertWithRate(1234, 'AZN', 'AZN', { date: '2026-12-26', source: 'cbar', aznPer: {} }),
    ).toEqual({
      tripAmountCents: 1234,
      rateMicros: 1_000_000,
      rateDate: '2026-12-26',
      rateSource: SAME_CURRENCY_SOURCE,
    });
  });

  it('missing rate: null (never 1:1)', () => {
    expect(
      convertWithRate(1000, 'GEL', 'AZN', { date: 'x', source: 'cbar', aznPer: { USD: 1.7 } }),
    ).toBeNull();
  });
});

describe('access and permissions', () => {
  const facts = {
    isOwner: false,
    participant: { removedAt: null },
    balance: 0,
    planMember: null,
    restricted: false,
  };
  it('canAccessLedger', () => {
    expect(canAccessLedger({ ...facts, isOwner: true, participant: null })).toBe('owner');
    expect(canAccessLedger(facts)).toBe('edit');
    expect(canAccessLedger({ ...facts, participant: null })).toBe('none');
    const removed = { ...facts, participant: { removedAt: new Date() } };
    expect(canAccessLedger({ ...removed, balance: 500 })).toBe('readOnly');
    expect(canAccessLedger(removed)).toBe('none');
    expect(canAccessLedger({ ...facts, planMember: false })).toBe('readOnly');
    expect(canAccessLedger({ ...facts, planMember: true })).toBe('edit');
    expect(canAccessLedger({ ...facts, restricted: true })).toBe('readOnly');
  });

  it('locks 60 days after the trip ends', () => {
    expect(ledgerLocked('2027-01-10', '2027-03-11')).toBe(false);
    expect(ledgerLocked('2027-01-10', '2027-03-12')).toBe(true);
    expect(canWrite('edit', false)).toBe(true);
    expect(canWrite('owner', true)).toBe(false);
    expect(canWrite('readOnly', false)).toBe(false);
  });

  const owner: ExpenseActor = { access: 'owner', userId: 'u-owner', participantId: 'p-owner' };
  const member: ExpenseActor = { access: 'edit', userId: 'u-m', participantId: 'p-m' };
  const reader: ExpenseActor = { access: 'readOnly', userId: 'u-r', participantId: 'p-r' };

  it('canEditExpense: owner any; payer user; creator of a plain-name payer expense', () => {
    const byOther = { payerUserId: 'u-x', payerIsPlainName: false, createdById: 'u-m' };
    expect(canEditExpense(owner, byOther)).toBe(true);
    expect(canEditExpense(member, byOther)).toBe(false);
    expect(canEditExpense(member, { ...byOther, payerUserId: 'u-m' })).toBe(true);
    expect(
      canEditExpense(member, { payerUserId: null, payerIsPlainName: true, createdById: 'u-m' }),
    ).toBe(true);
    expect(
      canEditExpense(member, { payerUserId: null, payerIsPlainName: true, createdById: 'u-x' }),
    ).toBe(false);
    expect(canEditExpense(reader, { ...byOther, payerUserId: 'u-r' })).toBe(false);
  });

  it('canSettle and canConfirm', () => {
    const s = { fromId: 'p-m', toId: 'p-x' };
    expect(canSettle(owner, s)).toBe('confirmed');
    expect(canSettle(member, s)).toBe('pending');
    expect(canSettle(member, { fromId: 'p-x', toId: 'p-m' })).toBe('confirmed');
    expect(canSettle(member, { fromId: 'p-x', toId: 'p-y' })).toBe('none');
    expect(canSettle(reader, { fromId: 'p-r', toId: 'p-x' })).toBe('none');
    expect(canConfirm(owner, { toId: 'p-x' })).toBe(true);
    expect(canConfirm(member, { toId: 'p-m' })).toBe(true);
    expect(canConfirm(member, { toId: 'p-x' })).toBe(false);
    expect(canConfirm(reader, { toId: 'p-r' })).toBe(false);
  });

  it('pending settlements older than 14 days are stale', () => {
    const now = new Date('2027-01-20T00:00:00Z');
    expect(pendingIsStale(new Date('2027-01-05T00:00:00Z'), now)).toBe(true);
    expect(pendingIsStale(new Date('2027-01-10T00:00:00Z'), now)).toBe(false);
  });
});

describe('invites', () => {
  const now = new Date('2027-01-01T00:00:00Z');
  const base = {
    expiresAt: new Date('2027-01-08T00:00:00Z'),
    revokedAt: null,
    uses: 0,
    maxUses: 5,
  };
  it('inviteStatus', () => {
    expect(inviteStatus(base, now)).toBe('ok');
    expect(inviteStatus({ ...base, revokedAt: now }, now)).toBe('revoked');
    expect(inviteStatus({ ...base, expiresAt: now }, now)).toBe('expired');
    expect(inviteStatus({ ...base, uses: 5 }, now)).toBe('usedUp');
  });

  it('secrets: 32-byte token, 8-char Crockford code, only hashes to store', () => {
    const s = newInviteSecret();
    expect(isInviteToken(s.token)).toBe(true);
    expect(Buffer.from(s.token, 'base64url')).toHaveLength(32);
    expect(s.code).toMatch(/^[0-9ABCDEFGHJKMNPQRSTVWXYZ]{8}$/);
    expect(s.tokenHash).toBe(hashInviteToken(s.token));
    expect(s.codeHash).toBe(hashInviteCode(s.code.toLowerCase()));
    expect(s.tokenHash).not.toContain(s.token);
    expect(newInviteSecret().token).not.toBe(s.token);
  });

  it('normalises typed codes', () => {
    expect(normalizeInviteCode('xk4p-9qrt')).toBe('XK4P9QRT');
    expect(normalizeInviteCode(' XK4P 9QRT ')).toBe('XK4P9QRT');
    expect(normalizeInviteCode('oiL0-0000')).toBe('0110' + '0000');
    expect(normalizeInviteCode('XK4P9QR')).toBeNull();
    expect(normalizeInviteCode('XK4P9QRU')).toBeNull();
    expect(hashInviteCode('bad')).toBeNull();
    expect(formatInviteCode('XK4P9QRT')).toBe('XK4P-9QRT');
  });

  it('uses never exceed the free seats or 11', () => {
    expect(inviteUsesAllowed(3)).toBe(3);
    expect(inviteUsesAllowed(20)).toBe(11);
    expect(inviteUsesAllowed(0)).toBe(0);
    expect(inviteInputSchema.parse({})).toEqual({ ttlDays: 7, maxUses: 5, participantId: null });
    expect(inviteInputSchema.safeParse({ ttlDays: 3 }).success).toBe(false);
    expect(inviteInputSchema.safeParse({ maxUses: 12 }).success).toBe(false);
  });
});

describe('names, limits and safety tip', () => {
  it('labels: fallback, deleted, duplicates numbered', () => {
    const labels = participantLabels(
      [
        { id: '1', name: 'Leyla', deleted: false },
        { id: '2', name: null, deleted: false },
        { id: '3', name: 'leyla', deleted: false },
        { id: '4', name: 'Murad', deleted: true },
      ],
      { deleted: 'Silinmiş istifadəçi', fallback: (n) => `Üzv ${n}` },
    );
    expect([...labels.values()]).toEqual(['Leyla', 'Üzv 2', 'leyla (2)', 'Silinmiş istifadəçi']);
  });

  it('participant names are 1–40 characters', () => {
    expect(participantNameSchema.parse('  Leyla   M. ')).toBe('Leyla M.');
    expect(participantNameSchema.safeParse('   ').success).toBe(false);
    expect(participantNameSchema.safeParse('x'.repeat(41)).success).toBe(false);
  });

  it('plan limits: free 6 / 60, Premium 12 / 300', () => {
    expect([FREE.maxExpenseParticipants, FREE.maxExpensesPerLedger]).toEqual([6, 60]);
    expect([PREMIUM.maxExpenseParticipants, PREMIUM.maxExpensesPerLedger]).toEqual([12, 300]);
  });

  it('IBAN or card words show the safety tip', () => {
    expect(moneyRisk('IBAN AZ21...')).toBe(true);
    expect(moneyRisk('kartın nömrəsi')).toBe(true);
    expect(moneyRisk('card number 4111')).toBe(true);
    expect(moneyRisk('Taksi hava limanından')).toBe(false);
    expect(moneyRisk(null)).toBe(false);
  });
});
