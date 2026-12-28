import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { searchTerms, validateTravelTipInput, type TravelTipInput } from '@travelapp/core';
import { createPrismaClient } from '../src/client';
import * as repo from '../src/repositories/travel-tips';
import { exportUserData } from '../src/repositories/export';

const hasDb = !!process.env.DATABASE_URL;
const tag = Date.now().toString(36);
// A word only these tests use, so search results are not mixed with other data.
const W = `zq${tag}`;

const filler = (n: number) =>
  Array.from({ length: n }, (_, i) => `söz${String.fromCharCode(97 + (i % 26))}${i}`).join(' ');

function input(over: Record<string, unknown> = {}, extra = ''): TravelTipInput {
  const r = validateTravelTipInput({
    countryCode: 'FR',
    city: 'Paris',
    category: 'transport',
    title: `Metro ${W}`,
    body: `${extra} Navigo Easy kartı alın, metro ucuzdur. ${filler(160)}`,
    visitedMonth: '2026-10',
    language: 'az',
    declarations: ['ownExperience', 'noPersonalData'],
    ...over,
  });
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.value;
}

describe.skipIf(!hasDb)('travel tips (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const ids = { a: '', b: '', c: '', d: '', e: '', f: '' };
  const k = { topicCheckedBy: 'keywords' as const, acceptTerms: true };

  beforeAll(async () => {
    for (const key of Object.keys(ids) as (keyof typeof ids)[]) {
      const u = await db.user.create({
        data: {
          email: `tt-${key}-${tag}@example.test`,
          displayName: key === 'f' ? null : `User ${key.toUpperCase()}`,
        },
      });
      ids[key] = u.id;
      if (key !== 'e')
        await db.verifiedPhone.create({
          data: { userId: u.id, phone: `enc-tt-${key}-${tag}`, phoneHash: `tt-${key}-${tag}` },
        });
    }
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
    await db.$disconnect();
  });

  const list = (q: Partial<repo.TipListQuery> = {}, viewer: repo.TipViewer = { userId: null }) =>
    repo.listTips(db, { country: 'FR', sort: 'helpful', terms: [W], ...q }, viewer);

  it('gates: phone, display name, terms (AC 13, 24)', async () => {
    await expect(repo.createTip(db, ids.e, input(), k)).rejects.toMatchObject({
      code: 'phone_required',
    });
    await expect(repo.createTip(db, ids.f, input(), k)).rejects.toMatchObject({
      code: 'name_required',
    });
    await expect(
      repo.createTip(db, ids.a, input(), { topicCheckedBy: 'keywords' }),
    ).rejects.toMatchObject({ code: 'terms_required' });
  });

  let paris1 = '';
  let paris2 = '';
  let nice = '';
  it('publishes at once and groups cities by key (AC 7, 19)', async () => {
    paris1 = (await repo.createTip(db, ids.a, input(), k)).id;
    paris2 = (
      await repo.createTip(
        db,
        ids.a,
        input(
          { city: 'paris', category: 'scams', visitedMonth: '2024-06' },
          'İstanbul Ərəb Москва',
        ),
        k,
      )
    ).id;
    nice = (await repo.createTip(db, ids.b, input({ city: 'Nice', category: 'visa_border' }), k))
      .id;
    const t = await repo.getTip(db, paris1, { userId: null });
    expect(t?.status).toBe('published');
    expect(t?.author).toMatchObject({ displayName: 'User A', phoneVerified: true, tipCount: 2 });
    expect(t?.statusReason).toBeNull();
    const chips = (await repo.cityChips(db, 'FR', 0)).filter((c) =>
      ['paris', 'nice'].includes(c.key),
    );
    const paris = chips.find((c) => c.key === 'paris');
    expect(paris?.count).toBeGreaterThanOrEqual(2);
    const r = await list({ cityKey: 'paris' });
    expect(r.items.map((i) => i.id).sort()).toEqual([paris1, paris2].sort());
    const n = await list({ cityKey: 'nice' });
    expect(n.items.map((i) => i.id)).toEqual([nice]);
    expect(n.items[0]?.mentionsVisa).toBe(true);
  });

  it('full-text search: folded, prefix, AND, filters, odd input (AC 12)', async () => {
    const find = async (q: string, extra: Partial<repo.TipListQuery> = {}) =>
      (await list({ terms: [W, ...searchTerms(q)], sort: 'relevance', ...extra })).items
        .map((i) => i.id)
        .sort();
    expect(await find('navigo')).toEqual([paris1, paris2, nice].sort());
    expect(await find('metr')).toEqual([paris1, paris2, nice].sort());
    expect(await find('ereb')).toEqual([paris2]);
    expect(await find('ƏRƏB')).toEqual([paris2]);
    expect(await find('istanbul')).toEqual([paris2]);
    expect(await find('москва')).toEqual([paris2]);
    expect(await find('nice metro')).toEqual([nice]);
    expect(await find('navigo', { category: 'scams' })).toEqual([paris2]);
    expect(await find('navigo', { language: 'ru' })).toEqual([]);
    expect(await find("' & :* ! ; DROP TABLE x --")).toEqual([]);
  });

  it('votes: one per member, take back, not on own tip (AC 25)', async () => {
    await expect(repo.setVote(db, paris1, ids.a, true)).rejects.toMatchObject({ code: 'own_tip' });
    expect(await repo.setVote(db, paris1, ids.b, true)).toEqual({ helpfulCount: 1, voted: true });
    expect(await repo.setVote(db, paris1, ids.b, true)).toEqual({ helpfulCount: 1, voted: true });
    expect((await repo.setVote(db, paris1, ids.c, true)).helpfulCount).toBe(2);
    expect((await repo.setVote(db, paris1, ids.c, false)).helpfulCount).toBe(1);
    const t = await repo.getTip(db, paris1, { userId: ids.b });
    expect(t?.viewerVoted).toBe(true);
  });

  it('ranks by helpful votes with visit decay (AC 8)', async () => {
    for (const who of ['c', 'd'] as const) await repo.setVote(db, paris2, ids[who], true);
    await repo.setVote(db, paris2, ids.b, true);
    for (const who of ['c', 'd', 'a'] as const) await repo.setVote(db, nice, ids[who], true);
    // paris2 (3 votes, 30 months ago) ranks below nice (3 votes, 2 months ago).
    const r = await list();
    const order = r.items.map((i) => i.id);
    expect(order.indexOf(nice)).toBeLessThan(order.indexOf(paris2));
  });

  it('edit re-checks, keeps votes and updates search (AC 29)', async () => {
    await repo.editTip(db, paris1, ids.a, input({ title: `Taksi ${W} yeniləndi` }, 'Bolt'), k);
    const t = await repo.getTip(db, paris1, { userId: null });
    expect(t?.editedAt).not.toBeNull();
    expect(t?.helpfulCount).toBe(1);
    expect((await list({ terms: [W, 'bolt'] })).items.map((i) => i.id)).toEqual([paris1]);
    await expect(repo.editTip(db, paris1, ids.b, input(), k)).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('reports: one per member; 3 hide the tip at once (AC 26)', async () => {
    await expect(
      repo.reportTip(db, nice, ids.b, { reason: 'wrong_info', details: null }),
    ).rejects.toMatchObject({ code: 'own_tip' });
    await repo.reportTip(db, nice, ids.a, { reason: 'wrong_info', details: null });
    await expect(
      repo.reportTip(db, nice, ids.a, { reason: 'other', details: null }),
    ).rejects.toMatchObject({ code: 'already_reported' });
    expect(
      (await repo.reportTip(db, nice, ids.c, { reason: 'dangerous', details: null })).hidden,
    ).toBe(false);
    expect((await repo.adminQueue(db, 'reported', { q: W })).map((x) => x.id)).toContain(nice);
    expect((await repo.reportTip(db, nice, ids.d, { reason: 'link', details: 'x' })).hidden).toBe(
      true,
    );
    expect((await list()).items.map((i) => i.id)).not.toContain(nice);
    expect(await repo.getTip(db, nice, { userId: null })).toBeNull();
    expect(await repo.getTip(db, nice, { userId: ids.c })).toBeNull();
    const own = await repo.getTip(db, nice, { userId: ids.b });
    expect(own).toMatchObject({ status: 'hidden', statusReason: 'auto' });
    expect(await repo.getTip(db, nice, { userId: 'x', isAdmin: true })).not.toBeNull();
    const hiddenQ = await repo.adminQueue(db, 'hidden', { q: W });
    expect(hiddenQ[0]?.id).toBe(nice);
    const notices = await db.travelTipNotice.findMany({ where: { tipId: nice } });
    expect(notices.map((n) => n.kind)).toEqual(['hidden_auto']);
    await expect(repo.editTip(db, nice, ids.b, input(), k)).rejects.toMatchObject({
      code: 'tip_hidden',
    });
  });

  it('admin: dismiss restores, hide, unhide, fix, suspend / lift (AC 27)', async () => {
    await repo.adminDismiss(db, nice, 'ok');
    expect((await repo.getTip(db, nice, { userId: null }))?.status).toBe('published');
    await repo.adminHide(db, nice, 'dangerous', null);
    expect(await repo.getTip(db, nice, { userId: null })).toBeNull();
    await repo.adminUnhide(db, nice);
    expect((await repo.getTip(db, nice, { userId: null }))?.status).toBe('published');
    await repo.adminFix(db, nice, { category: 'transport', city: 'Lyon', cityKey: 'lyon' });
    expect((await list({ terms: [W, 'lyon'] })).items.map((i) => i.id)).toEqual([nice]);
    const kinds = (await db.travelTipNotice.findMany({ where: { tipId: nice } })).map(
      (n) => n.kind,
    );
    expect(kinds).toEqual(['hidden_auto', 'restored', 'hidden_admin', 'restored']);

    await repo.suspendMember(db, ids.b, 'spam');
    expect(await repo.getTip(db, nice, { userId: null })).toBeNull();
    await expect(repo.setVote(db, paris1, ids.b, false)).rejects.toMatchObject({
      code: 'suspended',
    });
    await expect(repo.createTip(db, ids.b, input(), k)).rejects.toMatchObject({
      code: 'suspended',
    });
    await repo.liftSuspension(db, ids.b);
    expect((await repo.getTip(db, nice, { userId: null }))?.status).toBe('published');
  });

  it('display name changes show on all tips (AC 30)', async () => {
    await db.user.update({ where: { id: ids.a }, data: { displayName: 'Aysel' } });
    const r = await list({ cityKey: 'paris' });
    expect(r.items.every((i) => i.author.displayName === 'Aysel')).toBe(true);
  });

  it('purges hidden tips 180 days after the status change (AC 32)', async () => {
    const t = (await repo.createTip(db, ids.c, input({ title: `Old ${W} hidden` }), k)).id;
    await db.travelTip.update({
      where: { id: t },
      data: { status: 'hidden', statusChangedAt: new Date(Date.now() - 181 * 86_400_000) },
    });
    expect(await repo.purgeHidden(db)).toBeGreaterThanOrEqual(1);
    expect(await db.travelTip.findUnique({ where: { id: t } })).toBeNull();
  });

  it('published limit 50 → published_limit (AC 22)', async () => {
    const status = await repo.authorStatus(db, ids.d);
    expect(repo.postingGate({ ...status, termsAccepted: true, publishedCount: 50 })).toBe(
      'published_limit',
    );
    expect(repo.postingGate({ ...status, termsAccepted: true, publishedCount: 49 })).toBeNull();
  });

  it('export holds tips, votes and reports; deletion lowers helpful counts (AC 31)', async () => {
    const data = await exportUserData(db, ids.c);
    const tt = (
      data as unknown as { travelTips: Awaited<ReturnType<typeof repo.exportTravelTips>> }
    ).travelTips;
    expect(tt.votes.length).toBeGreaterThanOrEqual(2);
    expect(tt.reports.length).toBe(1);
    const before = (await repo.getTip(db, paris2, { userId: null }))?.helpfulCount ?? 0;
    await db.$transaction([
      repo.forgetUserVotes(db, ids.c),
      db.user.delete({ where: { id: ids.c } }),
    ]);
    const after = (await repo.getTip(db, paris2, { userId: null }))?.helpfulCount ?? 0;
    expect(after).toBe(before - 1);
    expect(await db.travelTipReport.count({ where: { reporterId: ids.c } })).toBe(0);
  });

  it('author deletes a tip with its votes and reports (AC 29)', async () => {
    await repo.deleteTip(db, paris1, ids.a);
    expect(await db.travelTipVote.count({ where: { tipId: paris1 } })).toBe(0);
    expect(await repo.getTip(db, paris1, { userId: ids.a })).toBeNull();
  });
});
