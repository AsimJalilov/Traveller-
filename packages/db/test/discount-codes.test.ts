import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  addDays,
  discountToday,
  validateDiscountCodeInput,
  type DiscountCodeInput,
} from '@travelapp/core';
import { createPrismaClient } from '../src/client';
import * as repo from '../src/repositories/discount-codes';
import { exportUserData } from '../src/repositories/export';

const hasDb = !!process.env.DATABASE_URL;
const today = discountToday();
const tag = Date.now().toString(36);

function input(over: Record<string, unknown> = {}): DiscountCodeInput {
  const r = validateDiscountCodeInput({
    category: 'airline',
    brand: 'AZAL',
    code: `C${tag}${Math.random().toString(36).slice(2, 8)}`,
    validUntil: addDays(today, 30),
    percent: '15',
    conditions: 'Yalnız Bakı–İstanbul uçuşları üçün',
    kind: 'public',
    declarations: ['transferable', 'notPaid', 'free'],
    ...over,
  });
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.data;
}

describe.skipIf(!hasDb)('discount codes (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const ids = { a: '', b: '', c: '', d: '', e: '' };
  const codeIds: string[] = [];

  beforeAll(async () => {
    for (const k of Object.keys(ids) as (keyof typeof ids)[]) {
      const u = await db.user.create({ data: { email: `dc-${k}-${tag}@example.test` } });
      ids[k] = u.id;
      if (k !== 'e')
        await db.verifiedPhone.create({
          data: { userId: u.id, phone: `enc-${k}-${tag}`, phoneHash: `dc-${k}-${tag}` },
        });
    }
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
    await db.$disconnect();
  });

  // Older codes are moved back two days so the 5-a-day limit only applies where tested.
  const backdate = (who: keyof typeof ids) =>
    db.discountCode.updateMany({
      where: { ownerId: ids[who] },
      data: { createdAt: new Date(Date.now() - 2 * 86_400_000) },
    });
  const post = async (who: keyof typeof ids, over: Record<string, unknown> = {}) => {
    if (who !== 'd') await backdate(who);
    const r = await repo.createCode(db, ids[who], input(over), { acceptTerms: true });
    codeIds.push(r.id);
    return r;
  };
  const approve = (id: string) => repo.adminApprove(db, id);

  it('needs a verified phone and the terms (AC 13, 14)', async () => {
    await expect(repo.createCode(db, ids.e, input())).rejects.toMatchObject({
      code: 'phone_required',
    });
    await expect(repo.createCode(db, ids.a, input())).rejects.toMatchObject({
      code: 'terms_required',
    });
  });

  it('first 3 codes wait; the 4th publishes; TLD-like codes wait (AC 23)', async () => {
    const first = await post('a', { category: 'hotel', brand: 'Booking' });
    expect(first.status).toBe('pending');
    const terms = await db.user.findUnique({ where: { id: ids.a } });
    expect(terms?.discountCodeTermsAcceptedAt).not.toBeNull();
    await approve(first.id);
    const second = await post('a', { brand: 'AZAL' });
    const third = await post('a', { brand: 'azal' });
    expect([second.status, third.status]).toEqual(['pending', 'pending']);
    // The 4th publishes at once even while the 2nd and 3rd still wait (counted by posts).
    const fourth = await post('a', { brand: 'AJet', kind: 'single_use' });
    expect(fourth.status).toBe('published');
    await approve(second.id);
    await approve(third.id);
    const tld = await post('a', { category: 'tour', brand: 'Turlar', code: `BAKU${tag}-AZ` });
    expect(tld.status).toBe('pending');
    await approve(tld.id);
    const stored = await db.discountCode.findUnique({ where: { id: first.id } });
    expect(stored?.code.startsWith('v1.')).toBe(true);
    expect(stored?.code).not.toContain(tag.toUpperCase());
  });

  it('duplicate in the same category returns the existing id (AC 22)', async () => {
    const code = `DUP${tag}`;
    const p = await post('b', { code, category: 'bus', brand: 'Bus' });
    await expect(
      repo.createCode(
        db,
        ids.c,
        input({ code: code.toLowerCase(), category: 'bus', brand: 'Other' }),
        {
          acceptTerms: true,
        },
      ),
    ).rejects.toMatchObject({ code: 'duplicate', extra: { id: p.id } });
    // Another category is fine.
    await post('c', { code, category: 'train', brand: 'ADY' });
  });

  it('brand chips group spellings; filter and search use the key (AC 12)', async () => {
    const list = await repo.listCodes(db, { category: 'airline' }, { userId: null });
    const chips = list.brands.filter((b) => ['azal', 'ajet'].includes(b.key));
    expect(chips.find((b) => b.key === 'azal')).toMatchObject({
      label: expect.stringMatching(/^(AZAL|azal)$/),
      count: 2,
    });
    expect(chips.find((b) => b.key === 'ajet')).toMatchObject({ label: 'AJet' });
    const azal = await repo.listCodes(db, { category: 'airline', brand: 'azal' }, { userId: null });
    const mine = azal.items.filter((i) => codeIds.includes(i.id));
    expect(mine.map((i) => i.brand).sort()).toEqual(['AZAL', 'azal']);
    for (const q of ['ajet', 'a-jet', 'AJET'])
      expect(
        (await repo.listCodes(db, { q }, { userId: null })).items.some((i) => i.brand === 'AJet'),
      ).toBe(true);
    expect(
      (await repo.listCodes(db, { q: 'bakı–istanbul' }, { userId: null })).total,
    ).toBeGreaterThan(0);
    // No code text for guests (AC 2).
    expect(list.items.every((i) => i.code === null)).toBe(true);
  });

  it('reveal: once per user, code only for the revealer and poster (AC 25, 28)', async () => {
    const c = await db.discountCode.findFirstOrThrow({ where: { ownerId: ids.a, brand: 'AZAL' } });
    const r = await repo.revealCode(db, c.id, ids.b);
    expect(r.code).toMatch(/^C/);
    await repo.revealCode(db, c.id, ids.b);
    expect(await db.discountCodeReveal.count({ where: { codeId: c.id } })).toBe(1);
    expect((await repo.getCode(db, c.id, { userId: ids.b }))?.code).toBe(r.code);
    expect((await repo.getCode(db, c.id, { userId: ids.c }))?.code).toBeNull();
    expect((await repo.getCode(db, c.id, { userId: ids.a }))?.code).toBe(r.code);
    // Poster cannot give feedback or report (AC 28).
    await expect(repo.setFeedback(db, c.id, ids.a, 'worked')).rejects.toMatchObject({
      code: 'own_code',
    });
    await expect(
      repo.reportCode(db, c.id, ids.a, { reason: 'scam', details: null }),
    ).rejects.toMatchObject({ code: 'own_code' });
  });

  it('feedback only after a reveal; changing it updates the summary (AC 29)', async () => {
    const c = await db.discountCode.findFirstOrThrow({ where: { ownerId: ids.a, brand: 'AZAL' } });
    await expect(repo.setFeedback(db, c.id, ids.c, 'worked')).rejects.toMatchObject({
      code: 'not_revealed',
    });
    await repo.setFeedback(db, c.id, ids.b, 'failed');
    await repo.setFeedback(db, c.id, ids.b, 'worked');
    const d = await repo.getCode(db, c.id, { userId: ids.a });
    expect(d?.summary).toMatchObject({ worked: 1, failed: 0 });
    expect(d?.owner).toMatchObject({ reveals: 1 });
  });

  it('single-use: one concurrent claim wins, the other gets already_claimed (AC 26)', async () => {
    const c = await db.discountCode.findFirstOrThrow({ where: { ownerId: ids.a, brand: 'AJet' } });
    await expect(repo.claimCode(db, c.id, ids.a)).rejects.toMatchObject({ code: 'own_code' });
    const results = await Promise.allSettled([
      repo.claimCode(db, c.id, ids.b),
      repo.claimCode(db, c.id, ids.c),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected');
    expect(rejected && rejected.status === 'rejected' && rejected.reason).toMatchObject({
      code: 'already_claimed',
    });
    const after = await db.discountCode.findUniqueOrThrow({ where: { id: c.id } });
    expect(after.status).toBe('claimed');
    const winner = after.claimedById ?? '';
    expect((await repo.getCode(db, c.id, { userId: winner }))?.code).toBeTruthy();
    const loser = winner === ids.b ? ids.c : ids.b;
    expect(await repo.getCode(db, c.id, { userId: loser })).toBeNull();
    const listed = await repo.listCodes(db, { category: 'airline' }, { userId: null });
    expect(listed.items.some((i) => i.id === c.id)).toBe(false);
    expect(await db.discountCodeNotice.count({ where: { codeId: c.id, kind: 'claimed' } })).toBe(1);
  });

  it('a 4th single-use claim within 7 days returns claim_limit (AC 27)', async () => {
    const singles: string[] = [];
    for (let i = 0; i < 4; i++)
      singles.push(
        (await post('b', { kind: 'single_use', category: 'hotel', brand: `Otel ${i}` })).id,
      );
    for (const id of singles) await approve(id).catch(() => undefined);
    for (const id of singles.slice(0, 3)) await repo.claimCode(db, id, ids.d);
    await expect(repo.claimCode(db, singles[3] ?? '', ids.d)).rejects.toMatchObject({
      code: 'claim_limit',
    });
  });

  it('3 different reporters hide a code (auto); a second report by one user is refused (AC 31)', async () => {
    const c = await db.discountCode.findFirstOrThrow({
      where: { ownerId: ids.a, category: 'hotel' },
    });
    await repo.reportCode(db, c.id, ids.b, { reason: 'takedown', details: null });
    await expect(
      repo.reportCode(db, c.id, ids.b, { reason: 'scam', details: null }),
    ).rejects.toMatchObject({ code: 'already_reported' });
    await repo.reportCode(db, c.id, ids.c, { reason: 'scam', details: null });
    const r = await repo.reportCode(db, c.id, ids.d, { reason: 'link', details: null });
    expect(r.hidden).toBe(true);
    const hidden = await db.discountCode.findUniqueOrThrow({ where: { id: c.id } });
    expect([hidden.status, hidden.statusReason]).toEqual(['hidden', 'auto']);
    const q = await repo.adminQueue(db, 'autoHidden');
    expect(q.some((x) => x.id === c.id && x.openReports === 3)).toBe(true);
    expect(await repo.getCode(db, c.id, { userId: ids.b })).toBeNull();
    expect(await repo.getCode(db, c.id, { userId: ids.a })).not.toBeNull();
    // Admin unhides: back in the list, reports dismissed.
    await repo.adminUnhide(db, c.id);
    expect((await repo.getCode(db, c.id, { userId: ids.b }))?.status).toBe('published');
  });

  it('admin reject / hide queue notices; suspension hides codes and blocks posting (AC 32, 33)', async () => {
    const p = await post('c', { category: 'tour', brand: 'Tur' });
    await repo.adminReject(db, p.id, 'not_transferable');
    expect((await db.discountCode.findUniqueOrThrow({ where: { id: p.id } })).statusReason).toBe(
      'admin:not_transferable',
    );
    const kinds = (await db.discountCodeNotice.findMany({ where: { userId: ids.a } })).map(
      (n) => n.kind,
    );
    expect(kinds).toContain('approved');
    await repo.adminEditBrand(db, p.id, 'Düzgün Tur');
    expect((await db.discountCode.findUniqueOrThrow({ where: { id: p.id } })).brandKey).toBe(
      'duzguntur',
    );
    await expect(repo.adminEditBrand(db, p.id, 'tur.az')).rejects.toMatchObject({
      code: 'invalid',
    });
    await repo.suspendMember(db, ids.c, 'spam');
    await expect(repo.createCode(db, ids.c, input(), { acceptTerms: true })).rejects.toMatchObject({
      code: 'suspended',
    });
    expect(await db.discountCode.count({ where: { ownerId: ids.c, status: 'published' } })).toBe(0);
    await repo.liftSuspension(db, ids.c);
  });

  it('edit: everything before a reveal, only an earlier expiry after (409 locked_after_reveal)', async () => {
    const fresh = await post('a', { category: 'bus', brand: 'Avtobus' });
    await repo.editCode(db, fresh.id, ids.a, {
      brand: 'Avtobus AZ',
      percent: '20',
      conditions: 'Yalnız Bakı–Gəncə reysləri üçün',
      validUntil: addDays(today, 40),
    });
    const revealed = await db.discountCode.findFirstOrThrow({
      where: { ownerId: ids.a, brand: 'AZAL' },
    });
    await expect(
      repo.editCode(db, revealed.id, ids.a, { percent: '50', validUntil: addDays(today, 10) }),
    ).rejects.toMatchObject({ code: 'locked_after_reveal' });
    await repo.editCode(db, revealed.id, ids.a, { validUntil: addDays(today, 10) });
    await repo.withdrawCode(db, fresh.id, ids.a);
    expect((await db.discountCode.findUniqueOrThrow({ where: { id: fresh.id } })).status).toBe(
      'withdrawn',
    );
  });

  it('active limit 20 and 5 a day (AC 24)', async () => {
    for (let i = 0; i < 5; i++) await post('d', { category: 'train', brand: `Qatar ${i}` });
    await expect(repo.createCode(db, ids.d, input(), { acceptTerms: true })).rejects.toMatchObject({
      code: 'daily_limit',
    });
    await db.discountCode.updateMany({
      where: { ownerId: ids.d },
      data: { createdAt: new Date(Date.now() - 2 * 86_400_000) },
    });
    const now = await db.discountCode.count({
      where: { ownerId: ids.d, status: { in: ['pending', 'published'] } },
    });
    for (let i = now; i < 20; i++) {
      await post('d', { category: 'train', brand: `Qatar x${i}` });
      await db.discountCode.updateMany({
        where: { ownerId: ids.d },
        data: { createdAt: new Date(Date.now() - 2 * 86_400_000) },
      });
    }
    await expect(repo.createCode(db, ids.d, input(), { acceptTerms: true })).rejects.toMatchObject({
      code: 'active_limit',
    });
  });

  it('export has the codes decrypted, reveals, claims, feedback and reports (AC 38)', async () => {
    const data = await exportUserData(db, ids.b);
    const dc = data?.discountCodes;
    expect(dc?.codes.length).toBeGreaterThan(0);
    expect(dc?.codes[0]?.code).toMatch(/^[A-Z0-9_-]+$/);
    expect(dc?.reveals.length).toBe(1);
    expect(dc?.feedback.length).toBe(1);
    expect(dc?.reports.length).toBeGreaterThan(0);
    const d = await exportUserData(db, ids.d);
    expect(d?.discountCodes.claims.length).toBe(3);
    expect(d?.discountCodes.claims[0]?.code).toMatch(/^C/);
  });

  it('expiry job, expiring notices and the 180-day purge (AC 35, 40)', async () => {
    const c = await post('b', { category: 'tour', brand: 'Köhnə' });
    await approve(c.id).catch(() => undefined);
    await db.discountCode.update({
      where: { id: c.id },
      data: { validUntil: new Date(`${addDays(today, -1)}T00:00:00Z`) },
    });
    const r = await repo.expireAndMarkStale(db);
    expect(r.expired).toBeGreaterThanOrEqual(1);
    expect((await db.discountCode.findUniqueOrThrow({ where: { id: c.id } })).status).toBe(
      'expired',
    );
    // Expiring in 3 days with a "worked" answer → one notice.
    const soon = await db.discountCode.findFirstOrThrow({
      where: { ownerId: ids.a, brand: 'AZAL' },
    });
    await db.discountCode.update({
      where: { id: soon.id },
      data: { validUntil: new Date(`${addDays(today, 3)}T00:00:00Z`) },
    });
    expect(await repo.queueExpiringNotices(db)).toBeGreaterThanOrEqual(1);
    expect(await repo.queueExpiringNotices(db)).toBe(0);
    await db.discountCode.update({
      where: { id: c.id },
      data: { statusChangedAt: new Date(Date.now() - 181 * 86_400_000) },
    });
    await db.discountCodeReveal.create({ data: { codeId: c.id, userId: ids.c } });
    expect(await repo.purgeEnded(db)).toBeGreaterThanOrEqual(1);
    expect(await db.discountCode.count({ where: { id: c.id } })).toBe(0);
    expect(await db.discountCodeReveal.count({ where: { codeId: c.id } })).toBe(0);
  });

  it('deleting an account removes codes, reveals, feedback, reports; claims become null (AC 39)', async () => {
    const claimed = await db.discountCode.findMany({
      where: { claimedById: ids.d },
      select: { id: true },
    });
    const aCode = await db.discountCode.findFirstOrThrow({
      where: { ownerId: ids.a, brand: 'AZAL' },
    });
    await db.user.delete({ where: { id: ids.b } });
    expect(await db.discountCode.count({ where: { ownerId: ids.b } })).toBe(0);
    expect(await db.discountCodeReveal.count({ where: { userId: ids.b } })).toBe(0);
    expect(await db.discountCodeFeedback.count({ where: { userId: ids.b } })).toBe(0);
    expect(await db.discountCodeReport.count({ where: { reporterId: ids.b } })).toBe(0);
    const d = await repo.getCode(db, aCode.id, { userId: ids.a });
    expect(d?.summary.worked).toBe(0);
    await db.user.delete({ where: { id: ids.d } });
    const after = await db.discountCode.findMany({
      where: { id: { in: claimed.map((c) => c.id) } },
      select: { claimedById: true },
    });
    expect(after.every((c) => c.claimedById === null)).toBe(true);
  });
});
