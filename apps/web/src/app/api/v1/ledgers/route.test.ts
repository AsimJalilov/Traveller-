import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { addDays } from '@travelapp/core';
import { createPrismaClient } from '@travelapp/db';

const hasDb = !!process.env.DATABASE_URL;

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({
  NextResponse: class extends Response {
    static override json(body: unknown, init?: { status?: number }) {
      return new this(JSON.stringify(body), { status: init?.status ?? 200 });
    }
  },
}));
vi.mock('@/lib/api', async () => {
  const { getPrisma } = await import('@travelapp/db');
  const { NextResponse } = await import('next/server');
  const json = (data: unknown, init?: { status?: number }) =>
    new NextResponse(JSON.stringify(data), { status: init?.status ?? 200 });
  return {
    apiJson: json,
    apiError: (code: string, status: number) => json({ error: code }, { status }),
    apiLocale: () => 'en',
    apiBody: async (req: Request) => (await req.json().catch(() => null)) as unknown,
    // Tests send `Bearer <userId>`.
    apiUser: async (req: Request) => {
      const id = req.headers.get('authorization')?.replace('Bearer ', '');
      const user = id
        ? await getPrisma().user.findUnique({
            where: { id },
            include: { passports: { where: { isPrimary: true }, take: 1 } },
          })
        : null;
      return user ?? json({ error: 'unauthorized' }, { status: 401 });
    },
  };
});
vi.mock('@/lib/rate-limit', () => ({
  clientIp: async () => '1.2.3.4',
  withinLimit: async () => true,
}));
vi.mock('@/lib/seo', () => ({ siteUrl: () => 'https://site.test' }));
vi.mock('@/lib/invite-url', () => ({ inviteBaseUrl: async () => 'https://site.test' }));

const list = await import('./route');
const one = await import('./[id]/route');
const expenses = await import('./[id]/expenses/route');
const expense = await import('./[id]/expenses/[expenseId]/route');
const settlements = await import('./[id]/settlements/route');
const confirm = await import('./[id]/settlements/[settlementId]/confirm/route');
const invites = await import('./[id]/invites/route');
const preview = await import('../expense-invites/preview/route');
const accept = await import('../expense-invites/accept/route');

const today = new Date().toISOString().slice(0, 10);

describe.skipIf(!hasDb)('/api/v1/ledgers', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const tag = Date.now();
  const ids = { owner: '', member: '', outsider: '' };
  let tripId = '';
  let ledgerId = '';
  const req = (user: string | null, method: string, path: string, body?: Record<string, unknown>) =>
    new Request(`https://site.test${path}`, {
      method,
      headers: {
        ...(user ? { authorization: `Bearer ${user}` } : {}),
        'content-type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  const p = <T extends Record<string, string>>(v: T) => ({ params: Promise.resolve(v) });

  beforeAll(async () => {
    for (const [k, name] of [
      ['owner', 'Nigar'],
      ['member', 'Aysel'],
      ['outsider', 'Outsider'],
    ] as const) {
      const u = await db.user.create({
        data: {
          email: `api-ledger-${k}-${tag}@example.test`,
          phone: k === 'member' ? `+99455${String(tag).slice(-7)}` : null,
          displayName: name,
        },
      });
      ids[k] = u.id;
    }
    const trip = await db.trip.create({
      data: {
        userId: ids.owner,
        destinationCode: 'GE',
        originAirport: 'GYD',
        startDate: new Date(`${addDays(today, 2)}T00:00:00Z`),
        endDate: new Date(`${addDays(today, 6)}T00:00:00Z`),
      },
    });
    tripId = trip.id;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
    await db.$disconnect();
  });

  it('401 without a token; 404 for a trip that is not yours', async () => {
    expect((await list.GET(req(null, 'GET', `/api/v1/ledgers?tripId=${tripId}`))).status).toBe(401);
    expect(
      (await list.GET(req(ids.outsider, 'GET', `/api/v1/ledgers?tripId=${tripId}`))).status,
    ).toBe(404);
    const r = await list.GET(req(ids.owner, 'GET', `/api/v1/ledgers?tripId=${tripId}`));
    expect(await r.json()).toEqual({ ledger: null, canStart: true, canJoin: false });
  });

  it('owner starts the split, adds an expense in GEL; invite → preview → accept; both see the same balances', async () => {
    const created = await list.POST(
      req(ids.owner, 'POST', '/api/v1/ledgers', { tripId, currency: 'AZN' }),
    );
    expect(created.status).toBe(201);
    ledgerId = ((await created.json()) as { ledger: { id: string } }).ledger.id;

    const inv = await invites.POST(
      req(ids.owner, 'POST', `/api/v1/ledgers/${ledgerId}/invites`, { ttlDays: 7, maxUses: 5 }),
      p({ id: ledgerId }),
    );
    expect(inv.status).toBe(201);
    const { invite } = (await inv.json()) as {
      invite: { token: string; code: string; url: string };
    };
    expect(invite.url).toBe(`https://site.test/en/expenses/join/${invite.token}`);
    expect(invite.code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}$/);

    const pv = await preview.POST(
      req(ids.member, 'POST', '/api/v1/expense-invites/preview', {
        code: invite.code.toLowerCase(),
      }),
    );
    expect(pv.status).toBe(200);
    const pj = (await pv.json()) as { preview: Record<string, unknown> };
    expect(pj.preview).toMatchObject({ ownerName: 'Nigar', memberCount: 1, myName: 'Aysel' });

    const ac = await accept.POST(
      req(ids.member, 'POST', '/api/v1/expense-invites/accept', { token: invite.token }),
    );
    expect(ac.status).toBe(201);

    const ownerView = (await (
      await one.GET(req(ids.owner, 'GET', `/x`), p({ id: ledgerId }))
    ).json()) as {
      ledger: { participants: { id: string; name: string }[]; me: { participantId: string } };
    };
    const [o, m] = ownerView.ledger.participants;
    const add = await expenses.POST(
      req(ids.owner, 'POST', `/api/v1/ledgers/${ledgerId}/expenses`, {
        payerId: o?.id,
        amount: '50',
        currency: 'GEL',
        category: 'food',
        spentOn: today,
        description: 'Khinkali',
        splitMode: 'equal',
        participantIds: [o?.id, m?.id],
      }),
      p({ id: ledgerId }),
    );
    expect(add.status).toBe(201);
    type L = {
      ledger: {
        transfers: { from: string; to: string; amountCents: number; action: string | null }[];
        balances: { name: string; balanceCents: number }[];
        expenses: { rateLine: string; tripAmountCents: number; id: string }[];
        role: string;
      };
    };
    const a = (await (await one.GET(req(ids.owner, 'GET', '/x'), p({ id: ledgerId }))).json()) as L;
    const bRes = await one.GET(req(ids.member, 'GET', '/x'), p({ id: ledgerId }));
    const raw = await bRes.text();
    const b = JSON.parse(raw) as L;
    expect(a.ledger.expenses[0]?.tripAmountCents).toBe(3156); // 50 GEL × 0.6312 (mock)
    expect(a.ledger.expenses[0]?.rateLine).toContain('1 GEL = 0.6312 AZN');
    expect(a.ledger.expenses[0]?.rateLine).toContain('test rate');
    expect(b.ledger.balances.map((x) => x.balanceCents)).toEqual(
      a.ledger.balances.map((x) => x.balanceCents),
    );
    expect(b.ledger.transfers[0]).toMatchObject({
      amountCents: 1578,
      action: 'iPaid',
      to: 'Nigar',
    });
    expect(b.ledger.role).toBe('edit');
    // Never e-mails, phones or user ids.
    expect(raw).not.toContain('@example.test');
    expect(raw).not.toContain(ids.owner);
    expect(raw).not.toContain(ids.member);
    expect(raw).not.toContain('+99455');

    // Member can't edit the owner's expense (403); outsider can't see the ledger (404).
    const del = await expense.DELETE(
      req(ids.member, 'DELETE', '/x'),
      p({ id: ledgerId, expenseId: a.ledger.expenses[0]?.id ?? '' }),
    );
    expect(del.status).toBe(403);
    expect(((await del.json()) as { error: string }).error).toBe('not_allowed');
    expect((await one.GET(req(ids.outsider, 'GET', '/x'), p({ id: ledgerId }))).status).toBe(404);
    expect(
      (
        await invites.POST(
          req(ids.member, 'POST', '/x', { ttlDays: 7, maxUses: 1 }),
          p({ id: ledgerId }),
        )
      ).status,
    ).toBe(403);
  });

  it('settle: member "Ödədim" is pending until the owner confirms', async () => {
    const v = (await (await one.GET(req(ids.member, 'GET', '/x'), p({ id: ledgerId }))).json()) as {
      ledger: { transfers: { fromId: string; toId: string; amountCents: number }[] };
    };
    const x = v.ledger.transfers[0];
    const s = await settlements.POST(
      req(ids.member, 'POST', '/x', {
        fromId: x?.fromId,
        toId: x?.toId,
        amountCents: x?.amountCents,
      }),
      p({ id: ledgerId }),
    );
    expect(s.status).toBe(201);
    type P = {
      ledger: {
        transfers: {
          action: string | null;
          pending: { id: string; canDecide: boolean } | null;
        }[];
        pending: unknown[];
        allSettled: boolean;
      };
    };
    const sj = (await s.json()) as P;
    // The pending payment replaces "Ödədim" on the transfer row (no second mark).
    expect(sj.ledger.transfers[0]?.pending?.canDecide).toBe(false);
    expect(sj.ledger.transfers[0]?.action).toBeNull();
    expect(sj.ledger.pending).toEqual([]);
    expect(sj.ledger.allSettled).toBe(false);
    const o = (await (await one.GET(req(ids.owner, 'GET', '/x'), p({ id: ledgerId }))).json()) as P;
    expect(o.ledger.transfers[0]?.pending?.canDecide).toBe(true);
    const c = await confirm.POST(
      req(ids.owner, 'POST', '/x'),
      p({ id: ledgerId, settlementId: o.ledger.transfers[0]?.pending?.id ?? '' }),
    );
    expect(((await c.json()) as P).ledger.allSettled).toBe(true);
    const m = (await (
      await one.GET(req(ids.member, 'GET', '/x'), p({ id: ledgerId }))
    ).json()) as P;
    expect(m.ledger.allSettled).toBe(true);
  });

  it('invalid invites are 410 invite_invalid; outsiders cannot write', async () => {
    const r = await preview.POST(req(ids.outsider, 'POST', '/x', { code: 'ZZZZ-ZZZZ' }));
    expect(r.status).toBe(410);
    expect(((await r.json()) as { error: string }).error).toBe('invite_invalid');
    const r2 = await accept.POST(req(ids.outsider, 'POST', '/x', { token: 'x'.repeat(43) }));
    expect(r2.status).toBe(410);
    expect(
      (
        await expenses.POST(
          req(ids.outsider, 'POST', '/x', { amount: '1', currency: 'AZN' }),
          p({ id: ledgerId }),
        )
      ).status,
    ).toBe(404);
  });

  it('?shared=1 lists the joined ledger for the member only', async () => {
    const s = (await (
      await list.GET(req(ids.member, 'GET', '/api/v1/ledgers?shared=1'))
    ).json()) as {
      ledgers: { id: string; owner: string }[];
    };
    expect(s.ledgers.map((l) => l.id)).toContain(ledgerId);
    expect(s.ledgers.find((l) => l.id === ledgerId)?.owner).toBe('Owner: Nigar');
    const o = (await (
      await list.GET(req(ids.owner, 'GET', '/api/v1/ledgers?shared=1'))
    ).json()) as {
      ledgers: { id: string }[];
    };
    expect(o.ledgers.map((l) => l.id)).not.toContain(ledgerId);
  });
});
