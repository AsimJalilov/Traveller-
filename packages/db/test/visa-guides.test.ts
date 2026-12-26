import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { guideInputSchema, formGuideInputSchema } from '@travelapp/core';
import { SCHENGEN_STATES } from '../src/fixtures/insurance-requirements';
import { createPrismaClient } from '../src/client';
import * as guides from '../src/repositories/visa-guides';
import * as apps from '../src/repositories/visa-applications';
import { exportUserData } from '../src/repositories/export';
import { SCHENGEN_GROUP, guideSkeletons } from '../src/fixtures/visa-guides';
import { seedVisaGuides } from '../prisma/seed-visa-guides';

const hasDb = !!process.env.DATABASE_URL;
const P = 'KG'; // test-owned passport; the seeded AZ records are never changed here
const all = (s: string) => ({ az: `${s} az`, en: `${s} en`, ru: `${s} ru`, tr: `${s} tr` });

describe('visa guide fixtures', () => {
  it('lists exactly the 29 Schengen states as group members', () => {
    expect([...SCHENGEN_GROUP.members].sort()).toEqual(
      'AT BE BG CH CZ DE DK EE ES FI FR GR HR HU IS IT LI LT LU LV MT NL NO PL PT RO SE SI SK'.split(
        ' ',
      ),
    );
    expect(SCHENGEN_STATES).toHaveLength(29);
    // Shared Schengen + 29 states + US + GB, all drafts.
    expect(guideSkeletons).toHaveLength(32);
  });
});

describe.skipIf(!hasDb)('visa guides (integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  let sharedId = '';
  let frId = '';
  let usId = '';
  let formId = '';
  let userId = '';

  const cleanup = async () => {
    await db.visaGuide.deleteMany({ where: { passportCountryCode: P } });
    await db.visaFormGuide.deleteMany({ where: { code: 'test_form' } });
  };

  beforeAll(async () => {
    await seedVisaGuides(db, { ...process.env, GUIDE_DEV_SAMPLE: '0' });
    await cleanup();
    const form = await db.visaFormGuide.create({
      data: {
        code: 'test_form',
        name: all('Form'),
        sourceUrl: 'https://www.gov.uk/standard-visitor',
        lastVerifiedAt: new Date('2026-12-01'),
        verifiedBy: 'seed-draft',
      },
    });
    formId = form.id;
    const make = (target: { groupCode: string } | { destinationCode: string }) =>
      db.visaGuide.create({
        data: {
          passportCountryCode: P,
          visaKind: 'tourist',
          ...target,
          sourceUrl:
            'https://home-affairs.ec.europa.eu/policies/schengen-borders-and-visa/visa-policy_en',
          lastVerifiedAt: new Date('2026-12-01'),
          verifiedBy: 'seed-draft',
          intro: { az: 'DRAFT — verify: intro' },
        },
      });
    sharedId = (await make({ groupCode: 'SCHENGEN' })).id;
    frId = (await make({ destinationCode: 'FR' })).id;
    usId = (await make({ destinationCode: 'US' })).id;
    userId = (await db.user.create({ data: { email: `vg-${Date.now()}@example.test` } })).id;
  });
  afterAll(async () => {
    await cleanup();
    await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
  });

  it('seeds the SCHENGEN group with the 29 codes and every AZ guide as an unpublished draft', async () => {
    const members = await guides.groupMembers(db, 'SCHENGEN');
    expect(members).toEqual([...SCHENGEN_STATES].sort());
    const az = await db.visaGuide.findMany({ where: { passportCountryCode: 'AZ' } });
    expect(az.length).toBe(32);
    // Untouched skeletons carry the official-source drafts; nothing is published.
    for (const g of az) {
      expect(['seed-draft', 'draft:agent']).toContain(g.verifiedBy);
      expect(g.status).toBe('draft');
      expect(g.published).toBeNull();
    }
    const forms = await db.visaFormGuide.findMany({
      where: { code: { in: ['schengen_c', 'us_ds160', 'uk_visitor'] } },
    });
    expect(forms.map((f) => f.code).sort()).toEqual(['schengen_c', 'uk_visitor', 'us_ds160']);
    expect(
      forms.every(
        (f) =>
          f.status === 'draft' &&
          f.published === null &&
          ['seed-draft', 'draft:agent'].includes(f.verifiedBy),
      ),
    ).toBe(true);
    // Without GUIDE_DEV_SAMPLE nothing seeded is visible.
    expect(await guides.publishedGuide(db, 'AZ', 'FR')).toBeNull();
  });

  const input = (text: string) =>
    guideInputSchema.parse({
      intro: all(text),
      officialApplyUrl: 'https://www.diplomatie.gouv.fr/en/coming-to-france/',
      feesSourceUrl: '',
      sourceUrl:
        'https://home-affairs.ec.europa.eu/policies/schengen-borders-and-visa/visa-policy_en',
      formCode: null,
      steps: [{ title: all(`${text} step`), text: all('text') }],
      mistakes: [{ wrong: all('w'), right: all('r') }],
      fees: [{ category: all('Adult'), amount: 90, currency: 'EUR', processingText: all('15') }],
    });
  const admin = { verifiedBy: 'admin@example.test', confirmed: true };

  it('never shows drafts; publishing needs all four languages', async () => {
    expect(await guides.publishedGuide(db, P, 'US')).toBeNull();
    await guides.saveGuideDraft(db, usId, { ...input('v1'), intro: { ...all('v1'), ru: '' } });
    const refused = await guides.publishGuide(db, usId, admin);
    expect(refused).toEqual({
      ok: false,
      problems: [{ code: 'missingLanguage', field: 'intro', locale: 'ru' }],
    });
    expect(await guides.publishedGuide(db, P, 'US')).toBeNull();
    expect((await guides.publishGuide(db, usId, { ...admin, confirmed: false })).ok).toBe(false);

    await guides.saveGuideDraft(db, usId, input('v1'));
    expect(await guides.publishGuide(db, usId, admin)).toEqual({ ok: true });
    const pub = await guides.publishedGuide(db, P, 'US');
    expect(pub?.country?.intro).toEqual(all('v1'));
    expect(pub?.shared).toBeNull();
    expect(pub?.groupCode).toBeNull();
    const row = await db.visaGuide.findUniqueOrThrow({ where: { id: usId } });
    expect(row).toMatchObject({
      status: 'published',
      verifiedBy: 'admin@example.test',
      reviewReason: null,
    });
  });

  it('keeps showing the last published text after a source change and an unverified edit', async () => {
    await db.visaGuide.update({ where: { id: usId }, data: { reviewReason: 'source_changed' } });
    await guides.saveGuideDraft(db, usId, input('v2'));
    expect((await db.visaGuide.findUniqueOrThrow({ where: { id: usId } })).status).toBe('draft');
    expect((await guides.publishedGuide(db, P, 'US'))?.country?.intro).toEqual(all('v1'));

    expect(await guides.publishGuide(db, usId, admin)).toEqual({ ok: true });
    expect((await guides.publishedGuide(db, P, 'US'))?.country?.intro).toEqual(all('v2'));
    expect((await db.visaGuide.findUniqueOrThrow({ where: { id: usId } })).reviewReason).toBeNull();
  });

  it('shows every Schengen state the shared guide only, never its country record', async () => {
    // A published per-country record alone shows nothing: it is an admin-only extra.
    await guides.saveGuideDraft(db, frId, input('fr'));
    expect((await guides.publishGuide(db, frId, admin)).ok).toBe(true);
    expect(await guides.publishedGuide(db, P, 'FR')).toBeNull(); // shared still a draft
    expect((await guides.publishedGuideDestinations(db, P)).has('FR')).toBe(false);

    await guides.saveGuideDraft(db, sharedId, {
      ...input('shared'),
      formCode: 'test_form' as never,
    });
    expect((await guides.publishGuide(db, sharedId, admin)).ok).toBe(true);
    const fr = await guides.publishedGuide(db, P, 'FR');
    expect(fr?.groupCode).toBe('SCHENGEN');
    expect(fr?.shared?.intro).toEqual(all('shared'));
    expect(fr?.country).toBeNull();
    expect(fr?.form).toBeNull(); // form guide not published
    expect((await guides.publishedGuideDestinations(db, P)).has('FR')).toBe(true);
    // The admin list keeps the country record, outside the review queue.
    const listed = await guides.adminListGuides(db);
    const frRow = listed.find((r) => r.id === frId);
    expect(frRow?.optional).toBe(true);
    expect(frRow?.review).toBeNull();
    expect(listed.find((r) => r.id === sharedId)?.optional).toBe(false);
  });

  it('publishes a form guide only with valid sample values', async () => {
    const form = (sample: string) =>
      formGuideInputSchema.parse({
        name: all('Form'),
        intro: {},
        officialFormUrl: '',
        sourceUrl: 'https://www.gov.uk/standard-visitor',
        fields: [
          {
            section: all('Personal'),
            fieldRef: '1',
            officialLabel: 'Surname',
            meaning: all('m'),
            whatToWrite: all('w'),
            sampleValue: sample,
            tip: {},
          },
        ],
      });
    await guides.saveFormDraft(db, formId, form('C12345678'));
    const r = await guides.publishForm(db, formId, admin);
    expect(r.ok).toBe(false);
    await guides.saveFormDraft(db, formId, form('NÜMUNƏOVA'));
    expect(await guides.publishForm(db, formId, admin)).toEqual({ ok: true });
  });

  it('tracks at most 10 active applications and stores only steps and dates', async () => {
    const codes = ['AT', 'BE', 'BG', 'CH', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI'];
    for (const c of codes)
      await apps.createApplication(db, userId, 'AZ', { destinationCode: c, visaKind: 'tourist' });
    // Same destination again: the existing one comes back, nothing new.
    expect(
      (
        await apps.createApplication(db, userId, 'AZ', {
          destinationCode: 'AT',
          visaKind: 'tourist',
        })
      ).existing,
    ).toBe(true);
    await expect(
      apps.createApplication(db, userId, 'AZ', { destinationCode: 'FR', visaKind: 'tourist' }),
    ).rejects.toBeInstanceOf(apps.ApplicationLimitError);

    const first = (await apps.listApplications(db, userId))[0];
    if (!first) throw new Error('missing');
    await apps.updateApplication(db, userId, first.id, {
      documentsReady: true,
      appointmentBooked: true,
      appointmentDate: '2027-03-01',
      decision: 'approved',
    });
    // A decided application frees a place.
    const { application } = await apps.createApplication(db, userId, 'AZ', {
      destinationCode: 'FR',
      visaKind: 'tourist',
    });
    const row = await db.visaApplication.findUniqueOrThrow({ where: { id: application.id } });
    expect(Object.keys(row).sort()).toEqual(
      [
        'appliedAt',
        'appointmentBookedAt',
        'appointmentDate',
        'createdAt',
        'decision',
        'decisionAt',
        'destinationCode',
        'documentsReadyAt',
        'id',
        'passportCountryCode',
        'remindAppointment',
        'tripId',
        'updatedAt',
        'userId',
        'visaKind',
      ].sort(),
    );
    // Re-opening the decided one would exceed the limit again.
    await expect(
      apps.updateApplication(db, userId, first.id, { decision: 'pending' }),
    ).rejects.toBeInstanceOf(apps.ApplicationLimitError);
    // Another user cannot see or change it.
    const other = await db.user.create({ data: { email: `vg-o-${Date.now()}@example.test` } });
    expect(await apps.updateApplication(db, other.id, first.id, { applied: true })).toBeNull();
    expect(await apps.deleteApplication(db, other.id, first.id)).toBe(false);
    await db.user.delete({ where: { id: other.id } });
  });

  it('exports applications and deletes them with the account', async () => {
    const data = await exportUserData(db, userId);
    expect(data?.visaApplications).toHaveLength(11);
    const decided = data?.visaApplications.find((a) => a.decision === 'approved');
    expect(decided?.appointmentDate).toBe('2027-03-01');
    expect(JSON.stringify(data?.visaApplications)).not.toContain(userId);
    await db.user.delete({ where: { id: userId } });
    expect(await db.visaApplication.count({ where: { userId } })).toBe(0);
  });
});
