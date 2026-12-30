import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isEncrypted } from '@travelapp/core/crypto';
import { createPrismaClient } from '../src/client';
import { exportUserData } from '../src/repositories/export';
import * as repo from '../src/repositories/travel-map';

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)('travel map repository', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const users: string[] = [];
  let a = '';
  let b = '';
  beforeAll(async () => {
    for (const tag of ['a', 'b']) {
      const u = await db.user.create({
        data: {
          email: `map-repo-${tag}-${Date.now()}@example.test`,
          displayName: tag === 'a' ? 'Aysel' : null,
          passports: { create: { countryCode: 'AZ', isPrimary: true } },
        },
      });
      users.push(u.id);
    }
    [a = '', b = ''] = users;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  });
  const home = { homeCode: 'AZ', source: 'manual' as const };

  it('stores codes and days encrypted, one row per user and country', async () => {
    await repo.saveBatch(
      db,
      a,
      { add: [{ code: 'GE' }, { code: 'TR', days: 10 }], remove: [] },
      home,
    );
    await repo.saveBatch(
      db,
      a,
      { add: [{ code: 'GE' }, { code: 'AE', days: 5 }], remove: [] },
      home,
    );
    const rows = await db.visitedCountry.findMany({ where: { userId: a } });
    expect(rows).toHaveLength(3);
    for (const r of rows) {
      expect(isEncrypted(r.countryCode)).toBe(true);
      expect(r.countryKey).not.toMatch(/^(GE|TR|AE)$/);
      if (r.days !== null) expect(isEncrypted(r.days)).toBe(true);
    }
    expect(JSON.stringify(rows)).not.toMatch(/"(GE|TR|AE)"/);
    const list = await repo.listVisited(db, a);
    expect(list.map((v) => [v.code, v.days])).toEqual([
      ['AE', 5],
      ['GE', null],
      ['TR', 10],
    ]);
    // The same country for another user is a different blind index.
    expect(repo.countryKey(a, 'GE')).not.toBe(repo.countryKey(b, 'GE'));
    expect(await repo.countVisited(db, a, 'AZ')).toBe(3);
  });

  it('refuses unknown codes, the home country and bad days before writing', async () => {
    const before = await db.visitedCountry.count({ where: { userId: a } });
    for (const [input, code] of [
      [{ add: [{ code: 'RS' }, { code: 'ZZ' }], remove: [] }, 'country_unknown'],
      [{ add: [{ code: 'AZ' }], remove: [] }, 'home_country'],
      [{ add: [{ code: 'RS', days: 0 }], remove: [] }, 'days_invalid'],
      [{ add: [{ code: 'RS', days: 3651 }], remove: [] }, 'days_invalid'],
      [{ add: [{ code: 'RS', days: 2.5 }], remove: [] }, 'days_invalid'],
    ] as const)
      await expect(repo.saveBatch(db, a, input, home)).rejects.toMatchObject({ code });
    expect(await db.visitedCountry.count({ where: { userId: a } })).toBe(before);
  });

  it('sets / clears days, removes one, batch remove', async () => {
    expect(await repo.setDays(db, a, 'GE', 7)).toBe(true);
    expect((await repo.isVisited(db, a, 'GE'))?.days).toBe(7);
    expect(await repo.setDays(db, a, 'GE', null)).toBe(true);
    expect((await repo.isVisited(db, a, 'GE'))?.days).toBeNull();
    expect(await repo.setDays(db, a, 'RS', 3)).toBe(false);
    await expect(repo.setDays(db, a, 'GE', 4000)).rejects.toMatchObject({ code: 'days_invalid' });
    expect(await repo.removeCountry(db, a, 'AE')).toBe(true);
    const r = await repo.saveBatch(db, a, { add: [], remove: ['TR'] }, home);
    expect(r).toEqual({ added: 0, removed: 1 });
    expect((await repo.listVisited(db, a)).map((v) => v.code)).toEqual(['GE']);
  });

  it('trip answers: consent only, add / dismiss / extend once', async () => {
    const trip = (dest: string, start: string, end: string) =>
      db.trip.create({
        data: {
          userId: a,
          destinationCode: dest,
          originAirport: 'GYD',
          startDate: new Date(`${start}T00:00:00Z`),
          endDate: new Date(`${end}T00:00:00Z`),
        },
      });
    const before = await db.visitedCountry.count({ where: { userId: a } });
    const serbia = await trip('RS', '2026-03-01', '2026-03-07');
    const georgia = await trip('GE', '2026-04-01', '2026-04-03');
    const future = await trip('TR', '2099-01-01', '2099-01-05');
    const egypt = await trip('EG', '2026-05-01', '2026-05-02');
    // Creating trips marks nothing.
    expect(await db.visitedCountry.count({ where: { userId: a } })).toBe(before);
    const open = await repo.unansweredTrips(db, a, '2026-12-31');
    expect(open.map((t) => t.destinationCode).sort()).toEqual(['EG', 'GE', 'RS']);

    const opts = { homeCode: 'AZ', today: '2026-12-31' };
    await expect(repo.answerTrip(db, a, future.id, 'add', opts)).rejects.toMatchObject({
      code: 'trip_not_ended',
    });
    await expect(repo.answerTrip(db, b, serbia.id, 'add', opts)).rejects.toMatchObject({
      code: 'not_found',
    });
    expect(await repo.answerTrip(db, a, serbia.id, 'add', opts)).toEqual({
      status: 'added',
      code: 'RS',
      days: 7,
    });
    expect((await repo.isVisited(db, a, 'RS'))?.source).toBe('trip');
    await expect(repo.answerTrip(db, a, serbia.id, 'add', opts)).rejects.toMatchObject({
      code: 'already_answered',
    });
    await expect(repo.answerTrip(db, a, serbia.id, 'extend', opts)).rejects.toMatchObject({
      code: 'already_answered',
    });
    // Georgia is already marked (no days): days are not changed; +3 only when tapped.
    expect(await repo.answerTrip(db, a, georgia.id, 'add', opts)).toEqual({
      status: 'already_marked',
      code: 'GE',
      extendBy: 3,
    });
    expect((await repo.isVisited(db, a, 'GE'))?.days).toBeNull();
    expect(await repo.answerTrip(db, a, georgia.id, 'extend', opts)).toMatchObject({ days: 3 });
    await expect(repo.answerTrip(db, a, georgia.id, 'extend', opts)).rejects.toMatchObject({
      code: 'already_answered',
    });
    expect(await repo.answerTrip(db, a, egypt.id, 'dismiss', opts)).toEqual({
      status: 'dismissed',
    });
    expect(await repo.unansweredTrips(db, a, '2026-12-31')).toEqual([]);
    // Unmarking does not re-open answered trips; deleting a trip leaves the map alone.
    await repo.removeCountry(db, a, 'RS');
    expect(await repo.unansweredTrips(db, a, '2026-12-31')).toEqual([]);
    await db.trip.delete({ where: { id: georgia.id } });
    expect((await repo.isVisited(db, a, 'GE'))?.days).toBe(3);
  });

  it('visibility: private by default, public link once, new link, owner lookup', async () => {
    expect(await repo.getSettings(db, a)).toMatchObject({ visibility: 'private', publicId: null });
    expect(await repo.replacePublicId(db, a)).toBeNull();
    const pub = await repo.updateSettings(db, a, { visibility: 'public' });
    expect(pub.publicId).toMatch(/^[A-Za-z0-9_-]{22}$/);
    const id = pub.publicId ?? '';
    expect(await repo.findPublicMap(db, id)).toMatchObject({ userId: a, passportCode: 'AZ' });
    await repo.updateSettings(db, a, { visibility: 'private' });
    expect(await repo.findPublicMap(db, id)).toBeNull();
    const again = await repo.updateSettings(db, a, {
      visibility: 'public',
      options: { days: false, visaFree: true, names: true, name: false },
    });
    expect(again.publicId).toBe(id);
    expect((await repo.findPublicMap(db, id))?.options.names).toBe(true);
    const fresh = await repo.replacePublicId(db, a);
    expect(fresh?.publicId).not.toBe(id);
    expect(await repo.findPublicMap(db, id)).toBeNull();
    expect(await repo.findPublicMap(db, fresh?.publicId ?? '')).not.toBeNull();
    expect(await repo.findPublicMap(db, 'x')).toBeNull();
  });

  it('export lists the decrypted rows and settings; deletion removes both', async () => {
    const data = await exportUserData(db, a);
    expect(data?.visitedCountries.map((v) => v.code)).toEqual(['GE']);
    expect(data?.travelMapSettings?.visibility).toBe('public');
    expect(data?.travelMapSettings?.publicPath).toMatch(/^\/map\//);
    const id = (await repo.getSettings(db, a)).publicId ?? '';
    await db.user.delete({ where: { id: a } });
    expect(await db.visitedCountry.count({ where: { userId: a } })).toBe(0);
    expect(await db.travelMapSettings.count({ where: { userId: a } })).toBe(0);
    expect(await repo.findPublicMap(db, id)).toBeNull();
  });
});
