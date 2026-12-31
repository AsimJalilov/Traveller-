import {
  BUILTIN_GUIDE_HOSTS,
  DEFAULT_VISA_KIND,
  GUIDE_SOURCE_MAX_FAILURES,
  REVIEW_ORDER,
  asFormSnapshot,
  asGuideSnapshot,
  buildFormSnapshot,
  buildGuideSnapshot,
  canPublish,
  detectSourceChange,
  effectiveReviewReason,
  formPublishInput,
  guidePublishInput,
  isAllowedGuideSource,
  isShowableSnapshot,
  needsReview,
  type FormGuideInput,
  type FormRows,
  type FormSnapshot,
  type GuideInput,
  type GuideRows,
  type GuideSnapshot,
  type GuideSourceHostEntry,
  type GuideSourceResult,
  type PublishProblem,
  type SourceChange,
} from '@travelapp/core';
import { Prisma, type PrismaClient } from '../generated/prisma/client';
import { airportOpenFlags, airportSourceUrls, flagAirports } from './airports';
import { flagPeriods, holidaySourceUrls } from './holidays';
import { flagTransitSource, transitRuleSources } from './transit';

type Db = PrismaClient;

const json = (v: unknown) => v as Prisma.InputJsonValue;
/**
 * Illustrative (fictional dev sample) snapshots are hidden in production. The local
 * production-mode test server (scripts/test-server.sh) may show them with
 * GUIDE_SHOW_ILLUSTRATIVE=1; a Vercel production deploy never does.
 */
const isProduction = () =>
  process.env.NODE_ENV === 'production' &&
  !(process.env.GUIDE_SHOW_ILLUSTRATIVE === '1' && process.env.VERCEL_ENV !== 'production');

const guideInclude = {
  steps: { orderBy: { order: 'asc' } },
  mistakes: { orderBy: { order: 'asc' } },
  fees: { orderBy: { order: 'asc' } },
  documents: { orderBy: { order: 'asc' } },
  formGuide: { select: { code: true } },
} satisfies Prisma.VisaGuideInclude;

export type GuideRecord = Prisma.VisaGuideGetPayload<{ include: typeof guideInclude }>;

const formInclude = {
  fields: { orderBy: { order: 'asc' } },
} satisfies Prisma.VisaFormGuideInclude;

export type FormRecord = Prisma.VisaFormGuideGetPayload<{ include: typeof formInclude }>;

export function guideRows(g: GuideRecord): GuideRows {
  return {
    intro: g.intro,
    officialApplyUrl: g.officialApplyUrl,
    feesSourceUrl: g.feesSourceUrl,
    sourceUrl: g.sourceUrl,
    formCode: g.formGuide?.code ?? null,
    steps: g.steps,
    mistakes: g.mistakes,
    fees: g.fees,
    documents: g.documents,
  };
}

export function formRows(f: FormRecord): FormRows {
  return {
    code: f.code,
    name: f.name,
    intro: f.intro,
    officialFormUrl: f.officialFormUrl,
    sourceUrl: f.sourceUrl,
    fields: f.fields,
  };
}

// ---------- Groups ----------

/** Groups (e.g. SCHENGEN) a destination belongs to. */
export async function groupsOf(db: Db, countryCode: string): Promise<string[]> {
  const rows = await db.countryGroupMember.findMany({
    where: { countryCode },
    select: { groupCode: true },
  });
  return rows.map((r) => r.groupCode).sort();
}

export async function groupMembers(db: Db, groupCode: string): Promise<string[]> {
  const rows = await db.countryGroupMember.findMany({
    where: { groupCode },
    select: { countryCode: true },
    orderBy: { countryCode: 'asc' },
  });
  return rows.map((r) => r.countryCode);
}

// ---------- Public: published snapshots only ----------

export interface PublishedGuide {
  shared: GuideSnapshot | null;
  country: GuideSnapshot | null;
  form: FormSnapshot | null;
  groupCode: string | null;
}

const guideWhere = (
  passportCountryCode: string,
  target: { destinationCode: string } | { groupCode: string },
  visaKind: string,
) => ({ passportCountryCode, visaKind, ...target });

/**
 * The published guide for one destination, or null. A group member (Schengen state) shows the
 * shared group guide only: the documents are the same for all members (owner decision, 26 Dec
 * 2026), so per-country records are admin-only extras and never reach users. US / GB need their
 * own. Drafts and unpublished edits are never returned; illustrative dev samples never in
 * production.
 */
export async function publishedGuide(
  db: Db,
  passportCountryCode: string,
  destinationCode: string,
  visaKind: string = DEFAULT_VISA_KIND,
): Promise<PublishedGuide | null> {
  const [groupCode] = await groupsOf(db, destinationCode);
  const row = await db.visaGuide.findFirst({
    where: guideWhere(
      passportCountryCode,
      groupCode ? { groupCode } : { destinationCode },
      visaKind,
    ),
    select: { published: true },
  });
  const s = asGuideSnapshot(row?.published);
  const snapshot = isShowableSnapshot(s, isProduction()) ? s : null;
  if (!snapshot) return null;
  const shared = groupCode ? snapshot : null;
  const country = groupCode ? null : snapshot;
  const formCode = snapshot.formCode;
  let form: FormSnapshot | null = null;
  if (formCode) {
    const f = await db.visaFormGuide.findUnique({
      where: { code: formCode },
      select: { published: true },
    });
    const s = asFormSnapshot(f?.published);
    form = isShowableSnapshot(s, isProduction()) ? s : null;
  }
  return { shared, country, form, groupCode: groupCode ?? null };
}

/** Destinations with a published guide for this passport (for "Bələdçi" chips and links). */
export async function publishedGuideDestinations(
  db: Db,
  passportCountryCode: string,
  visaKind: string = DEFAULT_VISA_KIND,
): Promise<Set<string>> {
  const rows = await db.visaGuide.findMany({
    where: { passportCountryCode, visaKind, published: { not: Prisma.DbNull } },
    select: { destinationCode: true, groupCode: true, published: true },
  });
  const ok = rows.filter((r) => isShowableSnapshot(asGuideSnapshot(r.published), isProduction()));
  const groups = new Set(ok.flatMap((r) => (r.groupCode ? [r.groupCode] : [])));
  const members = await db.countryGroupMember.findMany({
    select: { groupCode: true, countryCode: true },
  });
  const groupOf = new Map(members.map((m) => [m.countryCode, m.groupCode]));
  const out = new Set<string>();
  // Every member of a published group (its own record is an admin-only extra).
  for (const m of members) if (groups.has(m.groupCode)) out.add(m.countryCode);
  for (const r of ok) {
    if (r.destinationCode && !groupOf.has(r.destinationCode)) out.add(r.destinationCode);
  }
  return out;
}

/**
 * The destination has a guide record (draft or published), so the page says "being prepared".
 * Only the official link is returned (an allowed official source); never draft text.
 */
export async function guideRecordLink(
  db: Db,
  passportCountryCode: string,
  destinationCode: string,
  visaKind: string = DEFAULT_VISA_KIND,
): Promise<{ officialUrl: string | null } | null> {
  // A group member links to the shared guide's official page, never its admin-only extra.
  const [groupCode] = await groupsOf(db, destinationCode);
  const row = await db.visaGuide.findFirst({
    where: groupCode
      ? { passportCountryCode, groupCode, visaKind }
      : { passportCountryCode, destinationCode, visaKind },
    select: { sourceUrl: true, officialApplyUrl: true },
  });
  if (!row) return null;
  const hosts = await sourceHosts(db);
  const ok = (u: string | null) => (u && isAllowedGuideSource(u, hosts).ok ? u : null);
  return { officialUrl: ok(row.officialApplyUrl) ?? ok(row.sourceUrl) };
}

// ---------- Admin ----------

export type ReviewReasonView = 'source_changed' | 'source_unreachable' | 'stale' | null;

const reviewRank = (r: ReviewReasonView) => (r ? (REVIEW_ORDER[r] ?? 9) : 9);

/** All guides with their effective review reason; queue order source_changed → unreachable → stale. */
export async function adminListGuides(db: Db, now = new Date()) {
  const rows = await db.visaGuide.findMany({
    include: {
      group: { select: { code: true } },
      _count: { select: { steps: true, mistakes: true, fees: true } },
    },
    orderBy: [{ groupCode: 'asc' }, { destinationCode: 'asc' }],
  });
  const memberCodes = new Set(
    (await db.countryGroupMember.findMany({ select: { countryCode: true } })).map(
      (m) => m.countryCode,
    ),
  );
  return rows
    .map((r) => {
      // Per-country records of group members: optional admin-only extras, outside the queue.
      const optional = !!r.destinationCode && memberCodes.has(r.destinationCode);
      return {
        ...r,
        optional,
        hasPublished: !!asGuideSnapshot(r.published),
        review: optional
          ? null
          : (effectiveReviewReason(r, (d) => needsReview(d, now)) as ReviewReasonView),
      };
    })
    .sort(
      (a, b) =>
        Number(a.optional) - Number(b.optional) ||
        reviewRank(a.review) - reviewRank(b.review) ||
        (a.groupCode ? 0 : 1) - (b.groupCode ? 0 : 1) ||
        (a.destinationCode ?? '').localeCompare(b.destinationCode ?? ''),
    );
}

export async function adminListForms(db: Db, now = new Date()) {
  const rows = await db.visaFormGuide.findMany({
    include: { _count: { select: { fields: true, guides: true } } },
    orderBy: { code: 'asc' },
  });
  return rows
    .map((r) => ({
      ...r,
      hasPublished: !!asFormSnapshot(r.published),
      review: effectiveReviewReason(r, (d) => needsReview(d, now)) as ReviewReasonView,
    }))
    .sort((a, b) => reviewRank(a.review) - reviewRank(b.review));
}

export function getGuide(db: Db, id: string) {
  return db.visaGuide.findUnique({ where: { id }, include: guideInclude });
}

export function getForm(db: Db, id: string) {
  return db.visaFormGuide.findUnique({ where: { id }, include: formInclude });
}

export function listFormCodes(db: Db) {
  return db.visaFormGuide.findMany({
    select: { id: true, code: true, name: true },
    orderBy: { code: 'asc' },
  });
}

/** Admin allowlist plus the built-in official hosts. */
export async function sourceHosts(db: Db): Promise<GuideSourceHostEntry[]> {
  const rows = await db.guideSourceHost.findMany({ orderBy: { host: 'asc' } });
  return [...BUILTIN_GUIDE_HOSTS, ...rows.map((r) => ({ host: r.host, sourceKind: r.sourceKind }))];
}

export function listAdminHosts(db: Db) {
  return db.guideSourceHost.findMany({ orderBy: { host: 'asc' } });
}

export async function addSourceHost(db: Db, host: string, addedBy: string) {
  await db.guideSourceHost.upsert({
    where: { host },
    // Azerbaijani government hosts (holiday calendar sources) get their own kind.
    create: {
      host,
      addedBy,
      sourceKind: /(^|\.)gov\.az$|^president\.az$/.test(host) ? 'national_gov' : 'national_mfa',
    },
    update: {},
  });
}

export async function removeSourceHost(db: Db, host: string) {
  await db.guideSourceHost.deleteMany({ where: { host } });
}

export function listSnapshots(db: Db) {
  return db.guideSourceSnapshot.findMany({ orderBy: [{ changedAt: 'desc' }, { url: 'asc' }] });
}

export function getSnapshot(db: Db, url: string) {
  return db.guideSourceSnapshot.findUnique({ where: { url } });
}

const kindOf = (url: string | null, hosts: GuideSourceHostEntry[]) => {
  if (!url) return null;
  const r = isAllowedGuideSource(url, hosts);
  return r.ok ? r.kind : null;
};

/**
 * Saves an admin edit of a guide's working copy. Users keep seeing the last published snapshot;
 * the record becomes a draft until an admin publishes it again.
 */
export async function saveGuideDraft(db: Db, id: string, input: GuideInput) {
  const hosts = await sourceHosts(db);
  const form = input.formCode
    ? await db.visaFormGuide.findUnique({ where: { code: input.formCode }, select: { id: true } })
    : null;
  await db.$transaction(async (tx) => {
    await tx.visaGuide.update({
      where: { id },
      data: {
        intro: json(input.intro),
        officialApplyUrl: input.officialApplyUrl,
        feesSourceUrl: input.feesSourceUrl,
        sourceUrl: input.sourceUrl,
        sourceKind: kindOf(input.sourceUrl, hosts),
        formGuideId: form?.id ?? null,
        status: 'draft',
      },
    });
    await tx.visaGuideStep.deleteMany({ where: { guideId: id } });
    await tx.visaGuideMistake.deleteMany({ where: { guideId: id } });
    await tx.visaFee.deleteMany({ where: { guideId: id } });
    await tx.visaGuideDocument.deleteMany({ where: { guideId: id } });
    if (input.steps.length)
      await tx.visaGuideStep.createMany({
        data: input.steps.map((s, order) => ({
          guideId: id,
          order,
          title: json(s.title),
          text: json(s.text),
          officialUrl: s.officialUrl,
          sourceUrl: s.sourceUrl,
          verifiedBy: s.verifiedBy,
        })),
      });
    if (input.mistakes.length)
      await tx.visaGuideMistake.createMany({
        data: input.mistakes.map((m, order) => ({
          guideId: id,
          order,
          wrong: json(m.wrong),
          right: json(m.right),
          sourceUrl: m.sourceUrl,
        })),
      });
    if (input.fees.length)
      await tx.visaFee.createMany({
        data: input.fees.map((f, order) => ({
          guideId: id,
          order,
          category: json(f.category),
          amountCents: f.amount,
          currency: f.currency,
          processingText: json(f.processingText),
          sourceUrl: f.sourceUrl,
          adminNote: f.adminNote,
        })),
      });
    if (input.documents.length)
      await tx.visaGuideDocument.createMany({
        data: input.documents.map((d, order) => ({
          guideId: id,
          order,
          label: json(d.label),
          description: json(d.description),
          required: d.required,
          sourceUrl: d.sourceUrl,
          kind: d.kind,
          verifiedBy: d.verifiedBy,
        })),
      });
  });
}

export async function saveFormDraft(db: Db, id: string, input: FormGuideInput) {
  const hosts = await sourceHosts(db);
  await db.$transaction(async (tx) => {
    await tx.visaFormGuide.update({
      where: { id },
      data: {
        name: json(input.name),
        intro: json(input.intro),
        officialFormUrl: input.officialFormUrl,
        sourceUrl: input.sourceUrl,
        sourceKind: kindOf(input.sourceUrl, hosts),
        status: 'draft',
      },
    });
    await tx.visaFormField.deleteMany({ where: { formGuideId: id } });
    if (input.fields.length)
      await tx.visaFormField.createMany({
        data: input.fields.map((f, order) => ({
          formGuideId: id,
          order,
          section: json(f.section),
          fieldRef: f.fieldRef,
          officialLabel: f.officialLabel,
          meaning: json(f.meaning),
          whatToWrite: json(f.whatToWrite),
          sampleValue: f.sampleValue,
          tip: json(f.tip),
          sourceUrl: f.sourceUrl,
          verifiedBy: f.verifiedBy,
        })),
      });
  });
}

export type PublishResult = { ok: true } | { ok: false; problems: PublishProblem[] };

/**
 * Publishes (or re-verifies) a guide: the working copy must pass `canPublish` (all four
 * languages, no DRAFT marker, allowed official source, "checked against the official source"
 * ticked). Then it becomes the snapshot users see, with a new lastVerifiedAt / verifiedBy, and
 * the review flag is cleared.
 */
export async function publishGuide(
  db: Db,
  id: string,
  publisher: { verifiedBy: string; confirmed: boolean },
  now = new Date(),
): Promise<PublishResult> {
  const g = await getGuide(db, id);
  if (!g) return { ok: false, problems: [{ code: 'empty' }] };
  const rows = guideRows(g);
  const problems = canPublish(
    guidePublishInput(rows, { ...publisher, hosts: await sourceHosts(db) }),
  );
  if (problems.length) return { ok: false, problems };
  await db.visaGuide.update({
    where: { id },
    data: {
      published: json(buildGuideSnapshot(rows)),
      status: 'published',
      publishedAt: now,
      publishedBy: publisher.verifiedBy,
      lastVerifiedAt: now,
      verifiedBy: publisher.verifiedBy,
      reviewReason: null,
      reviewSince: null,
    },
  });
  return { ok: true };
}

export async function publishForm(
  db: Db,
  id: string,
  publisher: { verifiedBy: string; confirmed: boolean },
  now = new Date(),
): Promise<PublishResult> {
  const f = await getForm(db, id);
  if (!f) return { ok: false, problems: [{ code: 'empty' }] };
  const rows = formRows(f);
  const problems = canPublish(
    formPublishInput(rows, { ...publisher, hosts: await sourceHosts(db) }),
  );
  if (problems.length) return { ok: false, problems };
  await db.visaFormGuide.update({
    where: { id },
    data: {
      published: json(buildFormSnapshot(rows)),
      status: 'published',
      publishedAt: now,
      publishedBy: publisher.verifiedBy,
      lastVerifiedAt: now,
      verifiedBy: publisher.verifiedBy,
      reviewReason: null,
      reviewSince: null,
    },
  });
  return { ok: true };
}

/** Takes a guide off the site (users then see the checklist and official links only). */
export async function unpublishGuide(db: Db, id: string) {
  await db.visaGuide.update({
    where: { id },
    data: { published: Prisma.DbNull, status: 'draft', publishedAt: null, publishedBy: null },
  });
}

export async function unpublishForm(db: Db, id: string) {
  await db.visaFormGuide.update({
    where: { id },
    data: { published: Prisma.DbNull, status: 'draft', publishedAt: null, publishedBy: null },
  });
}

export async function guideReviewStats(db: Db, now = new Date()) {
  const [guides, forms] = await Promise.all([adminListGuides(db, now), adminListForms(db, now)]);
  const all = [...guides, ...forms];
  return {
    total: all.length,
    published: all.filter((r) => r.hasPublished).length,
    review: all.filter((r) => r.review).length,
  };
}

// ---------- Source watcher ----------

const itemUrl = { sourceUrl: { not: null } };
const selectUrl = { sourceUrl: true } as const;

/** Every distinct official source URL used by a guide, its fees, its items or a form guide. */
export async function watchedSourceUrls(db: Db): Promise<string[]> {
  const [guides, forms, ...items] = await Promise.all([
    db.visaGuide.findMany({ select: { sourceUrl: true, feesSourceUrl: true } }),
    db.visaFormGuide.findMany({ select: { sourceUrl: true } }),
    db.visaGuideStep.findMany({ where: itemUrl, select: selectUrl, distinct: ['sourceUrl'] }),
    db.visaGuideMistake.findMany({ where: itemUrl, select: selectUrl, distinct: ['sourceUrl'] }),
    db.visaFee.findMany({ where: itemUrl, select: selectUrl, distinct: ['sourceUrl'] }),
    db.visaGuideDocument.findMany({ where: itemUrl, select: selectUrl, distinct: ['sourceUrl'] }),
    db.visaFormField.findMany({ where: itemUrl, select: selectUrl, distinct: ['sourceUrl'] }),
  ]);
  const urls = new Set<string>();
  for (const g of guides) {
    urls.add(g.sourceUrl);
    if (g.feesSourceUrl) urls.add(g.feesSourceUrl);
  }
  for (const f of forms) urls.add(f.sourceUrl);
  for (const list of items) for (const i of list) if (i.sourceUrl) urls.add(i.sourceUrl);
  // Airport guide sources are watched by the same job (flags only, never publishes).
  for (const u of await airportSourceUrls(db)) urls.add(u);
  // Holiday periods: a changed official page only flags the period for review (dates untouched).
  for (const u of await holidaySourceUrls(db)) urls.add(u);
  // Published transit rules: a changed page only flags the rule (never edits or unpublishes).
  for (const u of await transitRuleSources(db)) urls.add(u);
  return [...urls].sort();
}

/**
 * Starts a run unless another one holds the lock (one run at a time across workers). The lock
 * expires after `leaseMs`, so a crashed worker does not block the job for ever.
 */
export async function startSourceRun(
  db: Db,
  intervalDays: number,
  now = new Date(),
  leaseMs = 2 * 3_600_000,
): Promise<{ id: string } | 'locked' | 'not_due'> {
  return db.$transaction(
    async (tx) => {
      const running = await tx.guideSourceRun.findFirst({
        where: { finishedAt: null, lockedUntil: { gt: now } },
        select: { id: true },
      });
      if (running) return 'locked';
      const last = await tx.guideSourceRun.findFirst({
        where: { finishedAt: { not: null } },
        orderBy: { startedAt: 'desc' },
        select: { startedAt: true },
      });
      if (last && now.getTime() - last.startedAt.getTime() < intervalDays * 86_400_000) {
        return 'not_due';
      }
      const run = await tx.guideSourceRun.create({
        data: { startedAt: now, lockedUntil: new Date(now.getTime() + leaseMs) },
        select: { id: true },
      });
      return run;
    },
    { isolationLevel: 'Serializable' },
  );
}

export async function finishSourceRun(
  db: Db,
  id: string,
  counts: { checked: number; changed: number; failed: number },
  now = new Date(),
) {
  await db.guideSourceRun.update({
    where: { id },
    data: { ...counts, finishedAt: now, lockedUntil: now },
  });
}

export function lastSourceRuns(db: Db, take = 5) {
  return db.guideSourceRun.findMany({ orderBy: { startedAt: 'desc' }, take });
}

/**
 * Stores one fetch result and flags the records using the URL: `source_changed` on a change,
 * `source_unreachable` after 3 failed runs in a row. Never edits or publishes content.
 * Returns what happened and how many records were newly flagged.
 */
export async function applySourceResult(
  db: Db,
  url: string,
  result: GuideSourceResult,
  now = new Date(),
): Promise<{ change: SourceChange; flagged: number }> {
  const prev = await db.guideSourceSnapshot.findUnique({ where: { url } });
  const change = detectSourceChange(prev, result);
  const failCount = change === 'failed' ? (prev?.failCount ?? 0) + 1 : 0;
  const fresh = result.status === 'ok';
  const data = {
    status: change === 'changed' ? 'changed' : result.status,
    fetchedAt: now,
    failCount,
    error: result.error?.slice(0, 300) ?? null,
    ...(fresh
      ? {
          contentHash: result.contentHash ?? null,
          publicUpdatedAt: result.publicUpdatedAt ?? null,
          etag: result.etag ?? null,
          lastModified: result.lastModified ?? null,
          excerpt: result.excerpt?.slice(0, 1000) ?? null,
        }
      : {}),
    ...(change === 'changed'
      ? { changedAt: now, previousExcerpt: prev?.excerpt?.slice(0, 1000) ?? null }
      : {}),
  };
  await db.guideSourceSnapshot.upsert({
    where: { url },
    create: { url, ...data },
    update: data,
  });

  let flagged = 0;
  if (change === 'changed') flagged = await flagRecords(db, url, 'source_changed', now);
  else if (change === 'failed' && failCount >= GUIDE_SOURCE_MAX_FAILURES) {
    flagged = await flagRecords(db, url, 'source_unreachable', now);
  }
  return { change, flagged };
}

/** `source_changed` wins over `source_unreachable`; an existing flag keeps its date. */
async function flagRecords(
  db: Db,
  url: string,
  reason: 'source_changed' | 'source_unreachable',
  now: Date,
): Promise<number> {
  const keep =
    reason === 'source_changed'
      ? { OR: [{ reviewReason: null }, { reviewReason: { not: 'source_changed' as const } }] }
      : { OR: [{ reviewReason: null }, { reviewReason: 'stale' as const }] };
  const [guides, forms] = await Promise.all([
    db.visaGuide.updateMany({
      where: {
        AND: [
          {
            OR: [
              { sourceUrl: url },
              { feesSourceUrl: url },
              { steps: { some: { sourceUrl: url } } },
              { mistakes: { some: { sourceUrl: url } } },
              { fees: { some: { sourceUrl: url } } },
              { documents: { some: { sourceUrl: url } } },
            ],
          },
          keep,
        ],
      },
      data: { reviewReason: reason, reviewSince: now },
    }),
    db.visaFormGuide.updateMany({
      where: {
        AND: [{ OR: [{ sourceUrl: url }, { fields: { some: { sourceUrl: url } } }] }, keep],
      },
      data: { reviewReason: reason, reviewSince: now },
    }),
  ]);
  const airports = await flagAirports(db, url, reason, now);
  const holidays = reason === 'source_changed' ? await flagPeriods(db, url, now) : 0;
  const transit = (await flagTransitSource(db, url, reason, now)).count;
  return guides.count + forms.count + airports + holidays + transit;
}

export function runsToAnnounce(db: Db) {
  return db.guideSourceRun.findMany({
    where: {
      finishedAt: { not: null },
      adminNotifiedAt: null,
      OR: [{ changed: { gt: 0 } }, { failed: { gt: 0 } }],
    },
    orderBy: { startedAt: 'asc' },
  });
}

export async function markRunsAnnounced(db: Db, ids: string[], now = new Date()) {
  await db.guideSourceRun.updateMany({
    where: { id: { in: ids } },
    data: { adminNotifiedAt: now },
  });
}

/** Open review counts for the admin notice. */
export async function openSourceFlags(db: Db) {
  const [changedG, unreachableG, changedF, unreachableF] = await Promise.all([
    db.visaGuide.count({ where: { reviewReason: 'source_changed' } }),
    db.visaGuide.count({ where: { reviewReason: 'source_unreachable' } }),
    db.visaFormGuide.count({ where: { reviewReason: 'source_changed' } }),
    db.visaFormGuide.count({ where: { reviewReason: 'source_unreachable' } }),
  ]);
  const airports = await airportOpenFlags(db);
  return {
    changed: changedG + changedF + airports.changed,
    unreachable: unreachableG + unreachableF + airports.unreachable,
  };
}
