import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  BUILTIN_GUIDE_HOSTS,
  CONTENT_LOCALES,
  canPublish,
  formGuideInputSchema,
  formPublishInput,
  guideInputSchema,
  guidePublishInput,
  isAllowedGuideSource,
  isBlockedGuideHost,
  validateSampleValue,
} from '@travelapp/core';
import { createPrismaClient } from '../src/client';
import * as guides from '../src/repositories/visa-guides';
import {
  GUIDE_DRAFT_VERIFIER,
  NATIONAL_INFO_PAGES,
  NATIONAL_SOURCE_HOSTS,
  formDrafts,
  guideDrafts,
  legacyCountryGuide,
  OWNER_VERIFIER,
  type DraftGuide,
} from '../src/fixtures/visa-guide-drafts';
import { SCHENGEN_STATES } from '../src/fixtures/insurance-requirements';
import { guideSkeletons, skeletonGuideRows } from '../src/fixtures/visa-guides';
import { SEED_HOST_ADDER, seedGuideDrafts } from '../prisma/seed-visa-guide-drafts';

const READ_HOSTS = [
  'www.gov.uk',
  'travel.state.gov',
  'home-affairs.ec.europa.eu',
  'eur-lex.europa.eu',
  ...NATIONAL_SOURCE_HOSTS,
];
/** Built-in hosts plus the national hosts the seed adds to the admin allowlist. */
const SEEDED_HOSTS = [
  ...BUILTIN_GUIDE_HOSTS,
  ...NATIONAL_SOURCE_HOSTS.map((host) => ({ host, sourceKind: 'national_mfa' as const })),
];
const isDraftMarked = (v: unknown) =>
  CONTENT_LOCALES.some((l) => /\bDRAFT\b/.test(String((v as Record<string, string>)[l] ?? '')));

const guideOf = (code: string) =>
  guideDrafts.find((g) => 'destinationCode' in g.target && g.target.destinationCode === code);
const shared = guideDrafts.find((g) => 'groupCode' in g.target) as DraftGuide;

const asInput = (g: DraftGuide) =>
  guideInputSchema.parse({
    ...g,
    steps: g.steps,
    fees: g.fees.map((f) => ({
      ...f,
      amount: f.amountCents === null ? null : f.amountCents / 100,
    })),
  });

describe('visa guide drafts (fixtures)', () => {
  it('covers the shared Schengen guide, the 29 states, US and GB, and the three forms', () => {
    expect(guideDrafts).toHaveLength(32);
    for (const sk of guideSkeletons) {
      expect(guideDrafts.some((g) => JSON.stringify(g.target) === JSON.stringify(sk.target))).toBe(
        true,
      );
    }
    expect(formDrafts.map((f) => f.code).sort()).toEqual(['schengen_c', 'uk_visitor', 'us_ds160']);
    expect(Object.keys(NATIONAL_INFO_PAGES).sort()).toEqual([...SCHENGEN_STATES].sort());
  });

  it('fit the admin editor schemas and fill all four languages', () => {
    for (const g of guideDrafts) {
      const parsed = asInput(g);
      const check = canPublish(
        guidePublishInput(
          { ...parsed, steps: parsed.steps, fees: g.fees },
          { verifiedBy: 'admin@example.test', confirmed: true, hosts: [] },
        ),
      );
      expect(check.filter((p) => p.code === 'missingLanguage')).toEqual([]);
    }
    for (const f of formDrafts) expect(() => formGuideInputSchema.parse(f)).not.toThrow();
  });

  it('take every item from an official page only, never an application system', () => {
    const urls = [
      ...guideDrafts.flatMap((g) => [
        g.sourceUrl,
        g.feesSourceUrl,
        g.officialApplyUrl,
        ...g.steps.flatMap((s) => [s.sourceUrl, s.officialUrl]),
        ...g.mistakes.map((m) => m.sourceUrl),
        ...g.fees.map((f) => f.sourceUrl),
        ...g.documents.map((d) => d.sourceUrl),
      ]),
      ...formDrafts.flatMap((f) => [
        f.sourceUrl,
        f.officialFormUrl,
        ...f.fields.map((x) => x.sourceUrl),
      ]),
    ].filter((u): u is string => !!u);
    for (const u of urls) {
      const host = new URL(u).hostname;
      expect(READ_HOSTS).toContain(host);
      expect(isBlockedGuideHost(host)).toBe(false);
      // Every source host is built in or added to the allowlist by the seed.
      expect(isAllowedGuideSource(u, SEEDED_HOSTS).ok).toBe(true);
    }
  });

  it('drafts per-country records from national pages, never naming an unread Baku office', () => {
    for (const code of SCHENGEN_STATES) {
      const g = guideOf(code);
      expect(g).toBeDefined();
      if (!g) continue;
      // Where Azerbaijani residents apply is never guessed.
      expect(g.steps.some((s) => isDraftMarked(s.text) && /Azerbaijan/.test(s.text.en))).toBe(true);
      expect(g.sourceUrl).not.toContain('france-visas');
    }
    for (const code of ['EE', 'SI']) {
      expect(guideOf(code)?.fees[0]).toMatchObject({ amountCents: 3500, currency: 'EUR' });
      expect(new URL(guideOf(code)?.sourceUrl ?? '').hostname).not.toBe(
        'home-affairs.ec.europa.eu',
      );
    }
    expect(guideOf('EE')?.documents[0]?.label.en).toContain('70 euros');
    expect(guideOf('FI')?.documents[0]?.label.en).toContain('50 euros');
    expect(isDraftMarked(guideOf('FR')?.intro)).toBe(true);
    expect(guideOf('FR')?.intro.en).toContain('French embassy in Baku');
    for (const h of NATIONAL_SOURCE_HOSTS) expect(isBlockedGuideHost(h)).toBe(false);
  });

  it('uses only fictional sample values', () => {
    for (const f of formDrafts) {
      for (const x of f.fields) expect(validateSampleValue(x.sampleValue)).toBeNull();
    }
  });

  it('drafts UK and Schengen content without placeholders and keeps official fees', () => {
    for (const g of [guideOf('GB'), shared]) {
      expect(g).toBeDefined();
      if (!g) continue;
      const texts = [
        g.intro,
        ...g.steps.flatMap((s) => [s.title, s.text]),
        ...g.mistakes.flatMap((m) => [m.wrong, m.right]),
        ...g.fees.flatMap((f) => [f.category, f.processingText]),
        ...g.documents.flatMap((d) => [d.label, d.description ?? { az: '' }]),
      ];
      expect(texts.some(isDraftMarked)).toBe(false);
    }
    expect(guideOf('GB')?.fees[0]).toMatchObject({ amountCents: 13500, currency: 'GBP' });
    expect(shared.fees[0]).toMatchObject({ amountCents: 3500, currency: 'EUR' });
    expect(shared.documents.some((d) => d.label.en.includes('30,000') && d.required)).toBe(true);
    const schengen = formDrafts.find((f) => f.code === 'schengen_c');
    const refs = new Set(schengen?.fields.map((x) => x.fieldRef.replace('*', '')));
    for (let n = 1; n <= 32; n++) expect(refs.has(String(n))).toBe(true);
  });

  it('makes the UK and shared Schengen guides and forms ready to publish (admin verifier only)', () => {
    const opts = { verifiedBy: 'admin@example.test', confirmed: true, hosts: SEEDED_HOSTS };
    for (const g of [guideOf('GB'), shared]) {
      const parsed = asInput(g as DraftGuide);
      expect(
        canPublish(guidePublishInput({ ...parsed, fees: (g as DraftGuide).fees }, opts)),
      ).toEqual([]);
    }
    for (const code of ['uk_visitor', 'schengen_c']) {
      const f = formDrafts.find((x) => x.code === code);
      const parsed = formGuideInputSchema.parse({
        ...f,
        name: { az: 'Forma', en: 'Form', ru: 'Анкета', tr: 'Form' },
      });
      expect(canPublish(formPublishInput({ ...parsed, code }, opts))).toEqual([]);
    }
  });

  it('keeps official requirements and the owner’s practical tips apart', () => {
    for (const g of [guideOf('GB'), shared]) {
      const docs = (g as DraftGuide).documents;
      const practical = docs.filter((d) => d.kind === 'practical');
      expect(practical.length).toBeGreaterThan(0);
      // Advice from the owner never claims an official source.
      for (const d of practical) {
        expect(d.sourceUrl).toBeNull();
        expect(d.verifiedBy).toBe(OWNER_VERIFIER);
      }
      for (const d of docs.filter((x) => x.kind !== 'practical')) expect(d.sourceUrl).toBeTruthy();
    }
    expect(shared.documents.find((d) => d.label.en.includes('5,000'))?.kind).toBe('practical');
    const fin = formDrafts.find((f) => f.code === 'schengen_c')?.fields[10];
    expect(fin?.officialLabel).toBe('National identity number, where applicable');
    expect(fin?.whatToWrite.az).toContain('FİN');
  });

  it('never tells people how to answer legal or history questions', () => {
    const uk = formDrafts.find((f) => f.code === 'uk_visitor');
    // User-facing text only (admin notes may name what the owner wrote).
    const all = JSON.stringify([uk, guideOf('GB'), shared], (k, v: unknown) =>
      k === 'adminNote' ? undefined : v,
    );
    expect(all).not.toMatch(/NO seçirik|YES seçirik/);
    expect(all).not.toMatch(/US\/Canada|ABŞ, Kanada/);
    for (const label of [
      'Convictions and other penalties',
      'War crimes',
      'Person of good character',
    ]) {
      const f = uk?.fields.find((x) => x.officialLabel === label);
      expect(f?.whatToWrite.en).toContain('Answer truthfully');
      expect(f?.tip?.az).toContain('imtinaya və gələcək qadağaya');
      expect(f?.sourceUrl).toContain('immigration-rules-part-suitability');
    }
    expect(guideOf('GB')?.steps.length).toBeLessThanOrEqual(30);
    expect(uk?.fields[0]?.officialLabel).toBe('Please select your language');
    expect(uk?.fields.at(-1)?.officialLabel).toBe('Your payment');
  });

  it('marks unavailable sources as needing admin input, so they cannot be published', () => {
    const us = guideOf('US');
    expect(us && isDraftMarked(us.intro)).toBe(true);
    const p = canPublish(
      guidePublishInput(
        { ...(us as DraftGuide) },
        { verifiedBy: 'admin@example.test', confirmed: true, hosts: [] },
      ),
    );
    expect(p.some((x) => x.code === 'draftMarker')).toBe(true);
    const fr = guideOf('FR');
    expect(fr && isDraftMarked(fr.intro)).toBe(true);
    const usForm = formDrafts.find((f) => f.code === 'us_ds160');
    expect(
      canPublish(
        formPublishInput(
          {
            ...(usForm as (typeof formDrafts)[number]),
            name: { az: 'a', en: 'a', ru: 'a', tr: 'a' },
          },
          { verifiedBy: 'admin@example.test', confirmed: true, hosts: [] },
        ),
      ).some((x) => x.code === 'draftMarker'),
    ).toBe(true);
  });
});

const hasDb = !!process.env.DATABASE_URL;
const P = 'KZ'; // test-owned passport; the seeded AZ records are never changed here

describe.skipIf(!hasDb)('visa guide drafts (seed integration)', () => {
  const db = hasDb ? createPrismaClient() : (null as never);
  const json = (v: unknown) => v as never;

  const makeSkeleton = async (code: string) => {
    const target = code === 'SCHENGEN' ? { groupCode: code } : { destinationCode: code };
    const sk = guideSkeletons.find((g) => JSON.stringify(g.target) === JSON.stringify(target));
    const formCode = sk?.formCode ?? 'uk_visitor';
    return db.visaGuide.create({
      data: {
        passportCountryCode: P,
        visaKind: 'tourist',
        ...target,
        intro: json(skeletonGuideRows.intro),
        sourceUrl: sk?.sourceUrl ?? '',
        lastVerifiedAt: new Date('2026-12-25'),
        verifiedBy: 'seed-draft',
        formGuideId: (await db.visaFormGuide.findUnique({ where: { code: formCode } }))?.id ?? null,
        steps: {
          create: skeletonGuideRows.steps.map((s, order) => ({
            order,
            title: json(s.title),
            text: json(s.text),
            officialUrl: s.officialUrl,
          })),
        },
        mistakes: {
          create: skeletonGuideRows.mistakes.map((m, order) => ({
            order,
            wrong: json(m.wrong),
            right: json(m.right),
          })),
        },
        fees: {
          create: skeletonGuideRows.fees.map((f, order) => ({
            order,
            category: json(f.category),
            amountCents: f.amountCents,
            currency: f.currency,
            processingText: json(f.processingText),
          })),
        },
      },
    });
  };

  beforeAll(async () => {
    await db.visaGuide.deleteMany({ where: { passportCountryCode: P } });
  });
  afterAll(async () => {
    await db.visaGuide.deleteMany({ where: { passportCountryCode: P } });
    await db.$disconnect();
  });

  it('writes drafts over untouched skeletons once, unpublished, and never over admin edits', async () => {
    const gb = await makeSkeleton('GB');
    const first = await seedGuideDrafts(db, P);
    expect(first.guidesWritten).toBe(1);
    const written = await guides.getGuide(db, gb.id);
    expect(written?.verifiedBy).toBe(GUIDE_DRAFT_VERIFIER);
    expect(written?.status).toBe('draft');
    expect(written?.published).toBeNull();
    expect(written?.steps.length).toBe(guideOf('GB')?.steps.length);
    expect(written?.documents.length).toBe(guideOf('GB')?.documents.length);
    // A step without an official source is the owner's wording, never unattributed.
    expect(written?.steps.every((s) => !!s.sourceUrl || s.verifiedBy === OWNER_VERIFIER)).toBe(
      true,
    );
    expect(written?.documents.some((d) => d.kind === 'practical')).toBe(true);
    // Users and the API see nothing.
    expect(await guides.publishedGuide(db, P, 'GB')).toBeNull();

    const again = await seedGuideDrafts(db, P);
    expect(again.guidesWritten).toBe(0);
    expect(again.guidesUnchanged).toBe(1);

    // An admin edit is kept by every later seed.
    const rows = guides.guideRows(written as NonNullable<typeof written>);
    await guides.saveGuideDraft(
      db,
      gb.id,
      guideInputSchema.parse({
        ...rows,
        intro: { az: 'Admin', en: 'Admin', ru: 'Admin', tr: 'Admin' },
        fees: rows.fees.map((f) => ({
          ...f,
          amount: f.amountCents === null ? null : f.amountCents / 100,
        })),
      }),
    );
    const third = await seedGuideDrafts(db, P);
    expect(third.guidesWritten).toBe(0);
    expect(third.guidesKept).toBe(1);
    const kept = await guides.getGuide(db, gb.id);
    expect((kept?.intro as { en: string }).en).toBe('Admin');
    expect(kept?.documents.length).toBe(guideOf('GB')?.documents.length);
  });

  it('stores the admin-only fee note and upgrades an earlier unedited draft', async () => {
    const g = await makeSkeleton('SCHENGEN');
    await seedGuideDrafts(db, P);
    const fee = await db.visaFee.findFirst({ where: { guideId: g.id, amountCents: 9000 } });
    expect(fee?.adminNote).toContain('€80');
    // An earlier draft without the note is still ours: the seed adds the note.
    await db.visaFee.updateMany({ where: { guideId: g.id }, data: { adminNote: null } });
    const r = await seedGuideDrafts(db, P);
    expect(r.guidesWritten).toBe(1);
    expect(
      (await db.visaFee.findFirst({ where: { guideId: g.id, amountCents: 9000 } }))?.adminNote,
    ).toContain('€90');
    // Publishing never copies the note to users.
    await guides.publishGuide(db, g.id, { verifiedBy: 'admin@example.test', confirmed: true });
    const after = await db.visaGuide.findUnique({ where: { id: g.id } });
    expect(JSON.stringify(after?.published ?? '')).not.toContain('verify before publishing');
  });

  it('adds the national hosts to the allowlist and upgrades the earlier country placeholder', async () => {
    await seedGuideDrafts(db, P);
    const hosts = await db.guideSourceHost.findMany({
      where: { host: { in: [...NATIONAL_SOURCE_HOSTS] } },
    });
    expect(hosts).toHaveLength(NATIONAL_SOURCE_HOSTS.length);
    expect(hosts.every((h) => h.sourceKind === 'national_mfa')).toBe(true);
    expect(hosts.some((h) => h.addedBy === SEED_HOST_ADDER)).toBe(true);
    expect((await guides.sourceHosts(db)).some((h) => h.host === 'vm.ee')).toBe(true);

    // A record still holding the 25 Dec placeholder gets the national draft.
    const legacy = legacyCountryGuide('EE');
    const g = await db.visaGuide.create({
      data: {
        passportCountryCode: P,
        visaKind: 'tourist',
        destinationCode: 'EE',
        intro: json(legacy.intro),
        sourceUrl: legacy.sourceUrl,
        lastVerifiedAt: new Date('2026-12-25'),
        verifiedBy: GUIDE_DRAFT_VERIFIER,
        steps: {
          create: legacy.steps.map((s, order) => ({
            order,
            title: json(s.title),
            text: json(s.text),
            officialUrl: s.officialUrl,
            sourceUrl: s.sourceUrl,
          })),
        },
        fees: {
          create: legacy.fees.map((f, order) => ({
            order,
            category: json(f.category),
            amountCents: f.amountCents,
            currency: f.currency,
            processingText: json(f.processingText),
            sourceUrl: f.sourceUrl,
          })),
        },
        documents: {
          create: legacy.documents.map((d, order) => ({
            order,
            label: json(d.label),
            description: json(d.description),
            required: d.required,
            sourceUrl: d.sourceUrl,
          })),
        },
      },
    });
    const r = await seedGuideDrafts(db, P);
    expect(r.guidesWritten).toBe(1);
    const after = await guides.getGuide(db, g.id);
    expect(after?.sourceUrl).toBe(guideOf('EE')?.sourceUrl);
    expect(after?.sourceKind).toBe('national_mfa');
    expect(after?.published).toBeNull();
    expect(after?.fees[0]?.amountCents).toBe(3500);
    // Users see only the shared Schengen guide (published above), never the country extra.
    const shown = await guides.publishedGuide(db, P, 'EE');
    expect(shown?.groupCode).toBe('SCHENGEN');
    expect(shown?.country).toBeNull();
    expect((await guides.publishedGuideDestinations(db, P)).has('EE')).toBe(true);
    expect((await seedGuideDrafts(db, P)).guidesWritten).toBe(0); // idempotent
  });

  it('watches item sources and flags the record when one changes', async () => {
    const url = 'https://www.gov.uk/test-item-source-kz';
    await db.guideSourceSnapshot.deleteMany({ where: { url } });
    const g = await makeSkeleton('US');
    await db.visaGuideDocument.create({
      data: { guideId: g.id, order: 0, label: json({ en: 'x' }), sourceUrl: url },
    });
    expect(await guides.watchedSourceUrls(db)).toContain(url);
    await guides.applySourceResult(db, url, { status: 'ok', contentHash: 'a' });
    const r = await guides.applySourceResult(db, url, { status: 'ok', contentHash: 'b' });
    expect(r.change).toBe('changed');
    expect(r.flagged).toBeGreaterThanOrEqual(1);
    expect((await db.visaGuide.findUnique({ where: { id: g.id } }))?.reviewReason).toBe(
      'source_changed',
    );
    await db.guideSourceSnapshot.deleteMany({ where: { url } });
  });
});
