import { createHash } from 'node:crypto';
import {
  BUILTIN_GUIDE_HOSTS,
  CONTENT_LOCALES,
  GUIDE_SEED_VERIFIER,
  isAllowedGuideSource,
} from '@travelapp/core';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client';
import {
  GUIDE_DRAFT_VERIFIED_AT,
  GUIDE_DRAFT_VERIFIER,
  NATIONAL_SOURCE_HOSTS,
  formDrafts,
  guideDrafts,
  legacyCountryGuide,
  type DraftForm,
  type DraftGuide,
} from '../src/fixtures/visa-guide-drafts';
import {
  formSkeletons,
  guideSkeletons,
  skeletonFormField,
  skeletonGuideRows,
} from '../src/fixtures/visa-guides';

const json = (v: unknown) => v as Prisma.InputJsonValue;
const jsonOrNull = (v: unknown) => (v == null ? undefined : json(v));

/** Verifiers whose records the seed may still rewrite (nobody has verified them). */
const SEED_VERIFIERS = new Set([GUIDE_SEED_VERIFIER, GUIDE_DRAFT_VERIFIER]);

const loc = (raw: unknown) => {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return CONTENT_LOCALES.map((l) => (typeof o[l] === 'string' ? (o[l] as string).trim() : ''));
};
const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');

interface GuideShape {
  intro: unknown;
  officialApplyUrl: string | null;
  feesSourceUrl: string | null;
  sourceUrl: string;
  formCode: string | null;
  steps: {
    title: unknown;
    text: unknown;
    officialUrl: string | null;
    sourceUrl: string | null;
    verifiedBy?: string | null;
  }[];
  mistakes: { wrong: unknown; right: unknown; sourceUrl: string | null }[];
  fees: {
    category: unknown;
    amountCents: number | null;
    currency: string | null;
    processingText: unknown;
    sourceUrl: string | null;
    adminNote?: string | null;
  }[];
  documents: {
    label: unknown;
    description: unknown;
    required: boolean;
    sourceUrl: string | null;
    kind?: string | null;
    verifiedBy?: string | null;
  }[];
}

/** Content fingerprint of a guide working copy (what an admin can edit). */
export function guideFingerprint(g: GuideShape): string {
  return hash([
    loc(g.intro),
    g.officialApplyUrl,
    g.feesSourceUrl,
    g.sourceUrl,
    g.formCode,
    g.steps.map((s) => [
      loc(s.title),
      loc(s.text),
      s.officialUrl,
      s.sourceUrl,
      s.verifiedBy ?? null,
    ]),
    g.mistakes.map((m) => [loc(m.wrong), loc(m.right), m.sourceUrl]),
    g.fees.map((f) => [
      loc(f.category),
      f.amountCents,
      f.currency,
      loc(f.processingText),
      f.sourceUrl,
      f.adminNote ?? null,
    ]),
    g.documents.map((d) => [
      loc(d.label),
      loc(d.description),
      d.required,
      d.sourceUrl,
      d.kind ?? 'official',
      d.verifiedBy ?? null,
    ]),
  ]);
}

interface FormShape {
  name: unknown;
  intro: unknown;
  officialFormUrl: string | null;
  sourceUrl: string;
  fields: {
    section: unknown;
    fieldRef: string;
    officialLabel: string;
    meaning: unknown;
    whatToWrite: unknown;
    sampleValue: string | null;
    tip: unknown;
    sourceUrl: string | null;
    verifiedBy?: string | null;
  }[];
}

export function formFingerprint(f: FormShape): string {
  return hash([
    loc(f.name),
    loc(f.intro),
    f.officialFormUrl,
    f.sourceUrl,
    f.fields.map((x) => [
      loc(x.section),
      x.fieldRef,
      x.officialLabel,
      loc(x.meaning),
      loc(x.whatToWrite),
      x.sampleValue,
      loc(x.tip),
      x.sourceUrl,
      x.verifiedBy ?? null,
    ]),
  ]);
}

const sameTarget = (a: DraftGuide['target'], b: DraftGuide['target']) =>
  'groupCode' in a
    ? 'groupCode' in b && a.groupCode === b.groupCode
    : 'destinationCode' in b && a.destinationCode === b.destinationCode;

function skeletonGuideShape(target: DraftGuide['target']): GuideShape | null {
  const sk = guideSkeletons.find((g) => sameTarget(g.target, target));
  if (!sk) return null;
  return {
    intro: skeletonGuideRows.intro,
    officialApplyUrl: null,
    feesSourceUrl: null,
    sourceUrl: sk.sourceUrl,
    formCode: sk.formCode,
    steps: skeletonGuideRows.steps.map((s) => ({ ...s, sourceUrl: null })),
    mistakes: skeletonGuideRows.mistakes.map((m) => ({ ...m, sourceUrl: null })),
    fees: skeletonGuideRows.fees.map((f) => ({ ...f, sourceUrl: null })),
    documents: [],
  };
}

type HostList = Parameters<typeof isAllowedGuideSource>[1];

/** Source kind from the built-in hosts plus the admin allowlist (null when not allowed). */
const kindOf = (url: string, hosts: HostList) => {
  const r = isAllowedGuideSource(url, hosts);
  return r.ok ? r.kind : null;
};

/** Seed user that adds the owner-approved national hosts to the admin allowlist. */
export const SEED_HOST_ADDER = 'seed:national-sources';

/**
 * Adds the owner-approved national ministry hosts to the admin allowlist read by the source
 * watcher. Idempotent; an existing entry (also an admin's own) is left as it is.
 */
export async function seedNationalSourceHosts(prisma: PrismaClient): Promise<number> {
  const existing = new Set(
    (await prisma.guideSourceHost.findMany({ select: { host: true } })).map((h) => h.host),
  );
  const missing = NATIONAL_SOURCE_HOSTS.filter((h) => !existing.has(h));
  if (missing.length)
    await prisma.guideSourceHost.createMany({
      data: missing.map((host) => ({ host, sourceKind: 'national_mfa', addedBy: SEED_HOST_ADDER })),
      skipDuplicates: true,
    });
  return missing.length;
}

async function loadHosts(prisma: PrismaClient): Promise<HostList> {
  const rows = await prisma.guideSourceHost.findMany({ select: { host: true, sourceKind: true } });
  return [...BUILTIN_GUIDE_HOSTS, ...rows];
}

/** Seeded working copies may be replaced while nobody verified or published them. */
const untouchedByAdmin = (r: { verifiedBy: string; published: unknown }) => {
  const published = r.published as { illustrative?: boolean } | null;
  return SEED_VERIFIERS.has(r.verifiedBy) && (!published || published.illustrative === true);
};

const withoutNotes = (d: DraftGuide): DraftGuide => ({
  ...d,
  fees: d.fees.map((f) => ({ ...f, adminNote: null })),
});

/** Keeps the stored source kind in step with the allowlist for agent drafts nobody edited. */
async function refreshSourceKind(
  prisma: PrismaClient,
  kind: 'guide' | 'form',
  row: { id: string; verifiedBy: string; sourceKind: string | null },
  url: string,
  hosts: HostList,
) {
  const next = kindOf(url, hosts);
  if (row.verifiedBy !== GUIDE_DRAFT_VERIFIER || row.sourceKind === next) return;
  if (kind === 'guide')
    await prisma.visaGuide.update({ where: { id: row.id }, data: { sourceKind: next } });
  else await prisma.visaFormGuide.update({ where: { id: row.id }, data: { sourceKind: next } });
}

export interface DraftSeedResult {
  guidesWritten: number;
  guidesUnchanged: number;
  guidesKept: number;
  formsWritten: number;
  formsUnchanged: number;
  formsKept: number;
  hostsAdded: number;
}

/**
 * Fingerprints of earlier agent drafts that the owner-content rewrite (26 Dec 2026) replaces:
 * the part-B Schengen shared and UK guides and the Schengen / UK form guides, as seeded before
 * the owner's wording. A record still holding one of these (and not touched by an admin) is
 * updated to the current draft; anything else is kept.
 */
export const EARLIER_DRAFT_FINGERPRINTS: ReadonlySet<string> = new Set([
  '52f9776fea220a62685d3f022fc4b484412bc3a7a3e2671f1daa5dbdd99a28c6', // SCHENGEN shared guide
  'a1a2921dcf866a7d65e0cca3ef994e4fd4d83c3ae69ed22ea867d00473568007', // GB guide
  '2e152035529d5581e02d352bcfeb6135233ff3c3fafdc465e21cd81fb9d12c23', // schengen_c form
  '2430d6d4235e4c4878a3879df1b4e277197dea3097c413702b6a00485fd101f4', // uk_visitor form
]);

/**
 * Writes the official-source drafts (`fixtures/visa-guide-drafts.ts`) over records that are still
 * the untouched seed skeleton. Idempotent: a record already holding the current draft is left as
 * is; a record an admin edited, verified or published (content differs from both the skeleton
 * and the draft, or another verifier) is never overwritten. Nothing is published: `published`
 * is not touched and the status stays `draft`.
 */
export async function seedGuideDrafts(
  prisma: PrismaClient,
  passportCountryCode = 'AZ',
): Promise<DraftSeedResult> {
  const out: DraftSeedResult = {
    guidesWritten: 0,
    guidesUnchanged: 0,
    guidesKept: 0,
    formsWritten: 0,
    formsUnchanged: 0,
    formsKept: 0,
    hostsAdded: await seedNationalSourceHosts(prisma),
  };
  const hosts = await loadHosts(prisma);

  for (const d of formDrafts) {
    const row = await prisma.visaFormGuide.findUnique({
      where: { code: d.code },
      include: { fields: { orderBy: { order: 'asc' } } },
    });
    if (!row) continue;
    const sk = formSkeletons.find((f) => f.code === d.code);
    const current = formFingerprint(row);
    const target = formFingerprint({ ...d, name: row.name });
    if (current === target) {
      out.formsUnchanged++;
      await refreshSourceKind(prisma, 'form', row, d.sourceUrl, hosts);
      continue;
    }
    const skeleton = sk
      ? formFingerprint({
          name: sk.name,
          intro: null,
          officialFormUrl: null,
          sourceUrl: sk.sourceUrl,
          fields: [{ ...skeletonFormField, sourceUrl: null }],
        })
      : null;
    if (
      !untouchedByAdmin(row) ||
      (current !== skeleton && !EARLIER_DRAFT_FINGERPRINTS.has(current))
    ) {
      out.formsKept++;
      continue;
    }
    await writeForm(prisma, row.id, d, hosts);
    out.formsWritten++;
  }

  const forms = new Map(
    (await prisma.visaFormGuide.findMany({ select: { id: true, code: true } })).map((f) => [
      f.code,
      f.id,
    ]),
  );
  for (const d of guideDrafts) {
    const where = { passportCountryCode, visaKind: 'tourist', ...d.target };
    const row = await prisma.visaGuide.findFirst({
      where,
      include: {
        steps: { orderBy: { order: 'asc' } },
        mistakes: { orderBy: { order: 'asc' } },
        fees: { orderBy: { order: 'asc' } },
        documents: { orderBy: { order: 'asc' } },
        formGuide: { select: { code: true } },
      },
    });
    if (!row) continue;
    const current = guideFingerprint({ ...row, formCode: row.formGuide?.code ?? null });
    if (current === guideFingerprint(d)) {
      out.guidesUnchanged++;
      await refreshSourceKind(prisma, 'guide', row, d.sourceUrl, hosts);
      continue;
    }
    const sk = skeletonGuideShape(d.target);
    // Replaceable: the skeleton, an earlier version of this draft (before admin notes), or the
    // per-country placeholder seeded before national sources were allowed.
    const earlier = [
      sk ? guideFingerprint(sk) : null,
      guideFingerprint(withoutNotes(d)),
      'destinationCode' in d.target
        ? guideFingerprint(legacyCountryGuide(d.target.destinationCode))
        : null,
    ];
    if (
      !untouchedByAdmin(row) ||
      (!earlier.includes(current) && !EARLIER_DRAFT_FINGERPRINTS.has(current))
    ) {
      out.guidesKept++;
      continue;
    }
    await writeGuide(prisma, row.id, d, d.formCode ? (forms.get(d.formCode) ?? null) : null, hosts);
    out.guidesWritten++;
  }
  return out;
}

async function writeForm(prisma: PrismaClient, id: string, d: DraftForm, hosts: HostList) {
  await prisma.$transaction(async (tx) => {
    await tx.visaFormGuide.update({
      where: { id },
      data: {
        intro: json(d.intro),
        officialFormUrl: d.officialFormUrl,
        sourceUrl: d.sourceUrl,
        sourceKind: kindOf(d.sourceUrl, hosts),
        status: 'draft',
        lastVerifiedAt: GUIDE_DRAFT_VERIFIED_AT,
        verifiedBy: GUIDE_DRAFT_VERIFIER,
      },
    });
    await tx.visaFormField.deleteMany({ where: { formGuideId: id } });
    await tx.visaFormField.createMany({
      data: d.fields.map((f, order) => ({
        formGuideId: id,
        order,
        section: json(f.section),
        fieldRef: f.fieldRef,
        officialLabel: f.officialLabel,
        meaning: json(f.meaning),
        whatToWrite: json(f.whatToWrite),
        sampleValue: f.sampleValue,
        tip: jsonOrNull(f.tip),
        sourceUrl: f.sourceUrl,
        verifiedBy: f.verifiedBy ?? null,
      })),
    });
  });
}

async function writeGuide(
  prisma: PrismaClient,
  id: string,
  d: DraftGuide,
  formId: string | null,
  hosts: HostList,
) {
  await prisma.$transaction(async (tx) => {
    await tx.visaGuide.update({
      where: { id },
      data: {
        intro: json(d.intro),
        officialApplyUrl: d.officialApplyUrl,
        feesSourceUrl: d.feesSourceUrl,
        sourceUrl: d.sourceUrl,
        sourceKind: kindOf(d.sourceUrl, hosts),
        formGuideId: formId,
        status: 'draft',
        lastVerifiedAt: GUIDE_DRAFT_VERIFIED_AT,
        verifiedBy: GUIDE_DRAFT_VERIFIER,
      },
    });
    await tx.visaGuideStep.deleteMany({ where: { guideId: id } });
    await tx.visaGuideMistake.deleteMany({ where: { guideId: id } });
    await tx.visaFee.deleteMany({ where: { guideId: id } });
    await tx.visaGuideDocument.deleteMany({ where: { guideId: id } });
    await tx.visaGuideStep.createMany({
      data: d.steps.map((s, order) => ({
        guideId: id,
        order,
        title: json(s.title),
        text: json(s.text),
        officialUrl: s.officialUrl,
        sourceUrl: s.sourceUrl,
        verifiedBy: s.verifiedBy ?? null,
      })),
    });
    await tx.visaGuideMistake.createMany({
      data: d.mistakes.map((m, order) => ({
        guideId: id,
        order,
        wrong: json(m.wrong),
        right: json(m.right),
        sourceUrl: m.sourceUrl,
      })),
    });
    await tx.visaFee.createMany({
      data: d.fees.map((f, order) => ({
        guideId: id,
        order,
        category: json(f.category),
        amountCents: f.amountCents,
        currency: f.currency,
        processingText: json(f.processingText),
        sourceUrl: f.sourceUrl,
        adminNote: f.adminNote ?? null,
      })),
    });
    await tx.visaGuideDocument.createMany({
      data: d.documents.map((x, order) => ({
        guideId: id,
        order,
        label: json(x.label),
        description: jsonOrNull(x.description),
        required: x.required,
        sourceUrl: x.sourceUrl,
        kind: x.kind ?? 'official',
        verifiedBy: x.verifiedBy ?? null,
      })),
    });
  });
}
