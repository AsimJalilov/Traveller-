import {
  TRAVEL_TIP_LIMITS,
  canEditTip,
  canReportTip,
  canVoteTip,
  localDay,
  mentionsVisa,
  rankTips,
  tipSearchText,
  toTsQuery,
  tipVisibleTo,
  type TravelTipCategory,
  type TravelTipInput,
  type TravelTipLanguage,
  type TravelTipReportReason,
  type TravelTipSort,
} from '@travelapp/core';
import { shouldAutoHide } from '@travelapp/core/buddy';
import { Prisma, type PrismaClient } from '../generated/prisma/client';

/**
 * Səyyah məsləhətləri. Tips are public text, published at once after the checks in core (a
 * refused tip is never saved). Three different members with open reports hide a tip until an
 * admin looks. Authors are shown by display name only.
 */

type Db = PrismaClient;
type Tx = Parameters<Parameters<Db['$transaction']>[0]>[0];

export type TravelTipErrorCode =
  | 'not_found'
  | 'phone_required'
  | 'name_required'
  | 'terms_required'
  | 'suspended'
  | 'own_tip'
  | 'tip_hidden'
  | 'published_limit'
  | 'already_reported'
  | 'unauthorized';

export class TravelTipError extends Error {
  constructor(readonly code: TravelTipErrorCode) {
    super(`Travel tip refused: ${code}`);
  }
}

const monthDate = (ym: string) => new Date(`${ym.slice(0, 7)}-01T00:00:00Z`);
const ymOf = (d: Date) => d.toISOString().slice(0, 7);

/** Start of the current Baku day as a UTC instant (Baku is UTC+4, no DST). */
const bakuDayStart = (now: Date) => new Date(`${localDay(now)}T00:00:00+04:00`);

// ---------- Author facts ----------

export async function isTipSuspended(db: Db | Tx, userId: string) {
  return (await db.travelTipSuspension.count({ where: { userId } })) > 0;
}

/** What the form needs to know before showing or accepting a tip. */
export async function authorStatus(db: Db, userId: string, now = new Date()) {
  const [user, phone, suspended, published, today] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: { displayName: true, travelTipTermsAcceptedAt: true },
    }),
    db.verifiedPhone.count({ where: { userId } }),
    isTipSuspended(db, userId),
    db.travelTip.count({ where: { authorId: userId, status: 'published' } }),
    db.travelTip.count({ where: { authorId: userId, createdAt: { gte: bakuDayStart(now) } } }),
  ]);
  return {
    phoneVerified: phone > 0,
    hasName: !!user?.displayName?.trim(),
    displayName: user?.displayName?.trim() ?? null,
    suspended,
    termsAccepted: !!user?.travelTipTermsAcceptedAt,
    publishedCount: published,
    todayCount: today,
  };
}

/** The first gate that stops a member from posting (in the order the form shows them). */
export function postingGate(
  s: Awaited<ReturnType<typeof authorStatus>>,
  opts: { acceptTerms?: boolean; edit?: boolean } = {},
): TravelTipErrorCode | null {
  if (s.suspended) return 'suspended';
  if (!s.phoneVerified) return 'phone_required';
  if (!s.hasName) return 'name_required';
  if (opts.edit) return null;
  if (!s.termsAccepted && !opts.acceptTerms) return 'terms_required';
  if (s.publishedCount >= TRAVEL_TIP_LIMITS.publishedPerMember) return 'published_limit';
  return null;
}

// ---------- Create / edit / delete ----------

async function writeSearchVector(db: Db | Tx, id: string) {
  await db.$executeRaw`UPDATE "TravelTip" SET "searchVector" = to_tsvector('simple', "searchText") WHERE "id" = ${id}`;
}

/** Saves a tip that passed every check in core (`checkTravelTip`) as published. */
export async function createTip(
  db: Db,
  userId: string,
  input: TravelTipInput,
  opts: { topicCheckedBy: 'claude' | 'keywords'; acceptTerms?: boolean },
  now = new Date(),
): Promise<{ id: string }> {
  const status = await authorStatus(db, userId, now);
  const gate = postingGate(status, { acceptTerms: opts.acceptTerms });
  if (gate) throw new TravelTipError(gate);
  return db.$transaction(async (tx) => {
    if (!status.termsAccepted)
      await tx.user.update({ where: { id: userId }, data: { travelTipTermsAcceptedAt: now } });
    const tip = await tx.travelTip.create({
      data: {
        authorId: userId,
        countryCode: input.countryCode,
        city: input.city,
        cityKey: input.cityKey,
        category: input.category,
        title: input.title,
        body: input.body,
        wordCount: input.wordCount,
        searchText: input.searchText,
        visitedMonth: monthDate(input.visitedMonth),
        language: input.language,
        mentionsVisa: input.mentionsVisa,
        topicCheckedBy: opts.topicCheckedBy,
        topicReason: 'travel',
        publishedAt: now,
        statusChangedAt: now,
      },
      select: { id: true },
    });
    await writeSearchVector(tx, tip.id);
    return tip;
  });
}

async function ownTip(db: Db | Tx, id: string, userId: string) {
  const t = await db.travelTip.findUnique({
    where: { id },
    select: { id: true, authorId: true, status: true, countryCode: true, language: true },
  });
  if (!t || t.authorId !== userId) throw new TravelTipError('not_found');
  return t;
}

/** Facts the edit check needs before the topic check runs (country and language stay). */
export async function editableTip(db: Db, id: string, userId: string) {
  const t = await ownTip(db, id, userId);
  const ok = canEditTip(t, { userId, suspended: await isTipSuspended(db, userId) });
  if (!ok.ok) throw new TravelTipError(ok.reason === 'unauthorized' ? 'not_found' : ok.reason);
  return t;
}

/** A checked edit of city, category, title, body and visit month. Votes stay. */
export async function editTip(
  db: Db,
  id: string,
  userId: string,
  input: TravelTipInput,
  opts: { topicCheckedBy: 'claude' | 'keywords' },
  now = new Date(),
) {
  await editableTip(db, id, userId);
  await db.$transaction(async (tx) => {
    const r = await tx.travelTip.updateMany({
      where: { id, authorId: userId, status: 'published' },
      data: {
        city: input.city,
        cityKey: input.cityKey,
        category: input.category,
        title: input.title,
        body: input.body,
        wordCount: input.wordCount,
        searchText: input.searchText,
        visitedMonth: monthDate(input.visitedMonth),
        mentionsVisa: input.mentionsVisa,
        topicCheckedBy: opts.topicCheckedBy,
        topicReason: 'travel',
        editedAt: now,
      },
    });
    if (r.count === 0) throw new TravelTipError('tip_hidden');
    await writeSearchVector(tx, id);
  });
}

/** Hard delete by the author, with votes, reports and notices. */
export async function deleteTip(db: Db, id: string, userId: string) {
  await ownTip(db, id, userId);
  await db.travelTip.delete({ where: { id } });
}

// ---------- Reading ----------

const tipSelect = {
  id: true,
  authorId: true,
  countryCode: true,
  city: true,
  cityKey: true,
  category: true,
  title: true,
  body: true,
  wordCount: true,
  visitedMonth: true,
  language: true,
  mentionsVisa: true,
  status: true,
  statusReason: true,
  topicCheckedBy: true,
  publishedAt: true,
  editedAt: true,
  statusChangedAt: true,
  helpfulCount: true,
  createdAt: true,
  country: { select: { slug: true } },
  author: { select: { displayName: true, verifiedPhone: { select: { userId: true } } } },
} satisfies Prisma.TravelTipSelect;

type TipRow = Prisma.TravelTipGetPayload<{ select: typeof tipSelect }>;

export interface TipAuthor {
  displayName: string;
  phoneVerified: boolean;
  tipCount: number;
  helpfulTotal: number;
}

export interface PublicTip {
  id: string;
  countryCode: string;
  countrySlug: string;
  city: string | null;
  cityKey: string | null;
  category: TravelTipCategory;
  title: string;
  body: string;
  wordCount: number;
  /** `YYYY-MM`. */
  visitedMonth: string;
  language: TravelTipLanguage;
  mentionsVisa: boolean;
  status: 'published' | 'hidden';
  publishedAt: Date;
  editedAt: Date | null;
  helpfulCount: number;
  author: TipAuthor;
  isOwner: boolean;
  viewerVoted: boolean;
  viewerReported: boolean;
}

export interface TipDetail extends PublicTip {
  /** Author and admins only. */
  statusReason: string | null;
  /** Admins only. */
  topicCheckedBy: string | null;
}

export interface TipViewer {
  userId: string | null;
  isAdmin?: boolean;
}

/** Published tips and helpful votes per author (the "{n} məsləhət · {m} faydalı" line). */
export async function authorStats(db: Db | Tx, authorIds: string[]) {
  const ids = [...new Set(authorIds)];
  if (!ids.length) return new Map<string, { tipCount: number; helpfulTotal: number }>();
  const rows = await db.travelTip.groupBy({
    by: ['authorId'],
    where: { authorId: { in: ids }, status: 'published' },
    _count: { _all: true },
    _sum: { helpfulCount: true },
  });
  return new Map(
    rows.map((r) => [
      r.authorId,
      { tipCount: r._count._all, helpfulTotal: r._sum.helpfulCount ?? 0 },
    ]),
  );
}

async function toPublic(db: Db, rows: TipRow[], viewer: TipViewer): Promise<PublicTip[]> {
  const ids = rows.map((r) => r.id);
  const [stats, votes, reports] = await Promise.all([
    authorStats(
      db,
      rows.map((r) => r.authorId),
    ),
    viewer.userId && ids.length
      ? db.travelTipVote.findMany({
          where: { userId: viewer.userId, tipId: { in: ids } },
          select: { tipId: true },
        })
      : [],
    viewer.userId && ids.length
      ? db.travelTipReport.findMany({
          where: { reporterId: viewer.userId, tipId: { in: ids } },
          select: { tipId: true },
        })
      : [],
  ]);
  const voted = new Set(votes.map((v) => v.tipId));
  const reported = new Set(reports.map((v) => v.tipId));
  return rows.map((r) => ({
    id: r.id,
    countryCode: r.countryCode,
    countrySlug: r.country.slug,
    city: r.city,
    cityKey: r.cityKey,
    category: r.category,
    title: r.title,
    body: r.body,
    wordCount: r.wordCount,
    visitedMonth: ymOf(r.visitedMonth),
    language: r.language,
    mentionsVisa: r.mentionsVisa,
    status: r.status,
    publishedAt: r.publishedAt,
    editedAt: r.editedAt,
    helpfulCount: r.helpfulCount,
    author: {
      displayName: r.author.displayName?.trim() || '—',
      phoneVerified: !!r.author.verifiedPhone,
      ...(stats.get(r.authorId) ?? { tipCount: 0, helpfulTotal: 0 }),
    },
    isOwner: !!viewer.userId && r.authorId === viewer.userId,
    viewerVoted: voted.has(r.id),
    viewerReported: reported.has(r.id),
  }));
}

export interface TipListQuery {
  country?: string | null;
  cityKey?: string | null;
  category?: TravelTipCategory | null;
  language?: TravelTipLanguage | null;
  /** Folded search terms from core `searchTerms`. */
  terms?: readonly string[];
  sort: TravelTipSort;
  cursor?: string | null;
  pageSize?: number;
  /** Leave one tip out (the "other tips" block on a tip page). */
  excludeId?: string | null;
}

interface Candidate {
  id: string;
  helpfulCount: number;
  visitedMonth: Date;
  publishedAt: Date;
  rank: number;
}

/** Ids of published tips that match the filters (and the search), with what ranking needs. */
async function candidates(db: Db, q: TipListQuery): Promise<Candidate[]> {
  const tsq = toTsQuery(q.terms ?? []);
  const conds: Prisma.Sql[] = [Prisma.sql`t."status" = 'published'`];
  if (q.country) conds.push(Prisma.sql`t."countryCode" = ${q.country}`);
  if (q.cityKey) conds.push(Prisma.sql`t."cityKey" = ${q.cityKey}`);
  if (q.category) conds.push(Prisma.sql`t."category" = ${q.category}::"TravelTipCategory"`);
  if (q.language) conds.push(Prisma.sql`t."language" = ${q.language}::"TravelTipLanguage"`);
  if (q.excludeId) conds.push(Prisma.sql`t."id" <> ${q.excludeId}`);
  if (tsq) conds.push(Prisma.sql`t."searchVector" @@ to_tsquery('simple', ${tsq})`);
  const rank = tsq
    ? Prisma.sql`ts_rank(t."searchVector", to_tsquery('simple', ${tsq}))::float8`
    : Prisma.sql`0::float8`;
  return db.$queryRaw<Candidate[]>`
    SELECT t."id", t."helpfulCount", t."visitedMonth", t."publishedAt", ${rank} AS "rank"
    FROM "TravelTip" t
    WHERE ${Prisma.join(conds, ' AND ')}
    ORDER BY t."publishedAt" DESC
    LIMIT 5000`;
}

export async function listTips(db: Db, q: TipListQuery, viewer: TipViewer, now = new Date()) {
  const size = q.pageSize ?? TRAVEL_TIP_LIMITS.pageSize;
  const offset = Math.max(0, Number.parseInt(q.cursor ?? '0', 10) || 0);
  const ranked = rankTips(await candidates(db, q), q.sort, now);
  const pageIds = ranked.slice(offset, offset + size).map((c) => c.id);
  const rows = pageIds.length
    ? await db.travelTip.findMany({ where: { id: { in: pageIds } }, select: tipSelect })
    : [];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const ordered = pageIds.map((id) => byId.get(id)).filter((r): r is TipRow => !!r);
  return {
    items: await toPublic(db, ordered, viewer),
    total: ranked.length,
    nextCursor: offset + size < ranked.length ? String(offset + size) : null,
  };
}

/** Published tips of a country (the country page block count). */
export function countPublished(db: Db, countryCode?: string) {
  return db.travelTip.count({
    where: { status: 'published', ...(countryCode ? { countryCode } : {}) },
  });
}

/** Countries with at least `min` published tips (for the sitemap and indexing). */
export async function countriesWithTips(db: Db, min: number) {
  const rows = await db.travelTip.groupBy({
    by: ['countryCode'],
    where: { status: 'published' },
    _count: { _all: true },
  });
  return rows.filter((r) => r._count._all >= min).map((r) => r.countryCode);
}

/** Top city chips of a country: `{ key, label, count }`, the label as most often typed. */
export async function cityChips(
  db: Db,
  countryCode: string,
  take: number = TRAVEL_TIP_LIMITS.cityChips,
) {
  const rows = await db.travelTip.groupBy({
    by: ['cityKey', 'city'],
    where: { status: 'published', countryCode, cityKey: { not: null } },
    _count: { _all: true },
  });
  const byKey = new Map<string, { label: string; best: number; count: number }>();
  for (const r of rows) {
    if (!r.cityKey || !r.city) continue;
    const cur = byKey.get(r.cityKey) ?? { label: r.city, best: 0, count: 0 };
    cur.count += r._count._all;
    if (r._count._all > cur.best || (r._count._all === cur.best && r.city < cur.label)) {
      cur.best = r._count._all;
      cur.label = r.city;
    }
    byKey.set(r.cityKey, cur);
  }
  const all = [...byKey.entries()]
    .map(([key, v]) => ({ key, label: v.label, count: v.count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  return take > 0 ? all.slice(0, take) : all;
}

/** One tip: published for everyone; hidden only for its author and admins. */
export async function getTip(db: Db, id: string, viewer: TipViewer): Promise<TipDetail | null> {
  const row = await db.travelTip.findUnique({ where: { id }, select: tipSelect });
  if (!row) return null;
  if (!tipVisibleTo(row, viewer)) return null;
  const [pub] = await toPublic(db, [row], viewer);
  if (!pub) return null;
  const privileged = viewer.isAdmin === true || row.authorId === viewer.userId;
  return {
    ...pub,
    statusReason: privileged ? row.statusReason : null,
    topicCheckedBy: viewer.isAdmin ? row.topicCheckedBy : null,
  };
}

/** Raw fields for the edit form (author only, published only). */
export async function tipForEdit(db: Db, id: string, userId: string) {
  await editableTip(db, id, userId);
  const r = await db.travelTip.findUniqueOrThrow({ where: { id }, select: tipSelect });
  return {
    id: r.id,
    countryCode: r.countryCode,
    countrySlug: r.country.slug,
    city: r.city ?? '',
    category: r.category,
    title: r.title,
    body: r.body,
    visitedMonth: ymOf(r.visitedMonth),
    language: r.language,
  };
}

// ---------- Votes and reports ----------

async function tipFacts(db: Db | Tx, id: string) {
  const t = await db.travelTip.findUnique({
    where: { id },
    select: { id: true, authorId: true, status: true, title: true },
  });
  if (!t) throw new TravelTipError('not_found');
  return t;
}

const denied = (reason: string): TravelTipErrorCode =>
  reason === 'unauthorized' ? 'unauthorized' : (reason as TravelTipErrorCode);

async function recount(db: Db | Tx, tipId: string) {
  const n = await db.travelTipVote.count({ where: { tipId } });
  await db.travelTip.update({ where: { id: tipId }, data: { helpfulCount: n } });
  return n;
}

/** "Faydalı": one per member per tip; `on=false` takes it back. Returns the new count. */
export async function setVote(db: Db, id: string, userId: string, on: boolean) {
  const t = await tipFacts(db, id);
  const ok = canVoteTip(t, { userId, suspended: await isTipSuspended(db, userId) });
  if (!ok.ok) throw new TravelTipError(denied(ok.reason));
  return db.$transaction(async (tx) => {
    if (on)
      await tx.travelTipVote.upsert({
        where: { tipId_userId: { tipId: id, userId } },
        create: { tipId: id, userId },
        update: {},
      });
    else await tx.travelTipVote.deleteMany({ where: { tipId: id, userId } });
    return { helpfulCount: await recount(tx, id), voted: on };
  });
}

/**
 * One report per member per tip. When 3 different members have open reports, the tip is hidden
 * at once (`statusReason: auto`) and the author gets a notice.
 */
export async function reportTip(
  db: Db,
  id: string,
  userId: string,
  input: { reason: TravelTipReportReason; details: string | null },
  now = new Date(),
) {
  const t = await tipFacts(db, id);
  const ok = canReportTip(t, { userId, suspended: await isTipSuspended(db, userId) });
  if (!ok.ok) throw new TravelTipError(denied(ok.reason));
  return db.$transaction(async (tx) => {
    const exists = await tx.travelTipReport.findUnique({
      where: { tipId_reporterId: { tipId: id, reporterId: userId } },
    });
    if (exists) throw new TravelTipError('already_reported');
    await tx.travelTipReport.create({
      data: { tipId: id, reporterId: userId, reason: input.reason, details: input.details },
    });
    const open = await tx.travelTipReport.count({ where: { tipId: id, status: 'open' } });
    let hidden = false;
    if (shouldAutoHide(open)) {
      const r = await tx.travelTip.updateMany({
        where: { id, status: 'published' },
        data: { status: 'hidden', statusReason: 'auto', statusChangedAt: now },
      });
      hidden = r.count > 0;
      if (hidden)
        await tx.travelTipNotice.create({
          data: { userId: t.authorId, tipId: id, kind: 'hidden_auto' },
        });
    }
    return { hidden };
  });
}

// ---------- Mine ----------

export async function myTips(db: Db, userId: string, now = new Date()) {
  const rows = await db.travelTip.findMany({
    where: { authorId: userId },
    orderBy: { createdAt: 'desc' },
    take: 200,
    select: tipSelect,
  });
  const items = await toPublic(db, rows, { userId });
  const status = await authorStatus(db, userId, now);
  return {
    items: items.map((t, i) => ({ ...t, statusReason: rows[i]?.statusReason ?? null })),
    publishedCount: status.publishedCount,
    todayCount: status.todayCount,
    publishedLimit: TRAVEL_TIP_LIMITS.publishedPerMember,
    dailyLimit: TRAVEL_TIP_LIMITS.newPerDay,
  };
}

// ---------- Admin ----------

export type TipAdminQueue = 'reported' | 'hidden';

export async function adminCounts(db: Db) {
  const [reportedTips, autoHidden, hidden] = await Promise.all([
    db.travelTip.count({ where: { status: 'published', reports: { some: { status: 'open' } } } }),
    db.travelTip.count({ where: { status: 'hidden', statusReason: 'auto' } }),
    db.travelTip.count({ where: { status: 'hidden' } }),
  ]);
  const openReports = await db.travelTipReport.count({
    where: { status: 'open', tip: { status: 'published' } },
  });
  return { reported: reportedTips, hidden, autoHidden, nav: openReports + autoHidden };
}

export async function adminQueue(
  db: Db,
  queue: TipAdminQueue,
  f: { q?: string | null; country?: string | null; category?: TravelTipCategory | null } = {},
) {
  const q = f.q?.trim();
  const where: Prisma.TravelTipWhereInput = {
    ...(f.country ? { countryCode: f.country } : {}),
    ...(f.category ? { category: f.category } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { body: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {}),
    ...(queue === 'reported'
      ? { status: 'published', reports: { some: { status: 'open' } } }
      : { status: 'hidden' }),
  };
  const rows = await db.travelTip.findMany({
    where,
    orderBy: { statusChangedAt: 'asc' },
    take: 200,
    select: {
      ...tipSelect,
      reports: { orderBy: { createdAt: 'asc' } },
      author: {
        select: {
          id: true,
          displayName: true,
          verifiedPhone: { select: { userId: true } },
          travelTipSuspension: { select: { userId: true } },
        },
      },
    },
  });
  // Hidden queue: auto-hidden first (awaiting review), then admin-hidden.
  const sorted =
    queue === 'hidden'
      ? [...rows].sort(
          (a, b) =>
            Number(b.statusReason === 'auto') - Number(a.statusReason === 'auto') ||
            a.statusChangedAt.getTime() - b.statusChangedAt.getTime(),
        )
      : rows;
  return sorted.map((r) => ({
    id: r.id,
    countryCode: r.countryCode,
    countrySlug: r.country.slug,
    city: r.city,
    category: r.category,
    title: r.title,
    body: r.body,
    language: r.language,
    status: r.status,
    statusReason: r.statusReason,
    topicCheckedBy: r.topicCheckedBy,
    createdAt: r.createdAt,
    statusChangedAt: r.statusChangedAt,
    helpfulCount: r.helpfulCount,
    author: {
      id: r.author.id,
      displayName: r.author.displayName?.trim() || '—',
      phoneVerified: !!r.author.verifiedPhone,
      suspended: !!r.author.travelTipSuspension,
    },
    reports: r.reports.map((x) => ({
      id: x.id,
      reason: x.reason,
      details: x.details,
      status: x.status,
      createdAt: x.createdAt,
      resolutionNote: x.resolutionNote,
    })),
    openReports: r.reports.filter((x) => x.status === 'open').length,
  }));
}

async function notice(db: Db | Tx, tipId: string, kind: 'hidden_admin' | 'restored') {
  const t = await db.travelTip.findUnique({ where: { id: tipId }, select: { authorId: true } });
  if (t) await db.travelTipNotice.create({ data: { userId: t.authorId, tipId, kind } });
}

/** Reports were wrong: close them; an auto-hidden tip is shown again. */
export async function adminDismiss(db: Db, id: string, note: string | null, now = new Date()) {
  await db.$transaction(async (tx) => {
    await tx.travelTipReport.updateMany({
      where: { tipId: id, status: 'open' },
      data: { status: 'dismissed', resolvedAt: now, resolutionNote: note },
    });
    const r = await tx.travelTip.updateMany({
      where: { id, status: 'hidden', statusReason: 'auto' },
      data: { status: 'published', statusReason: null, statusChangedAt: now },
    });
    if (r.count) await notice(tx, id, 'restored');
  });
}

/** Category / city fix (never the text). */
export async function adminFix(
  db: Db,
  id: string,
  fix: { category: TravelTipCategory; city: string | null; cityKey: string | null },
) {
  await db.travelTip.update({
    where: { id },
    data: { category: fix.category, city: fix.city, cityKey: fix.cityKey },
  });
  // `searchText` holds the city: rebuild it from the stored fields.
  const t = await db.travelTip.findUniqueOrThrow({
    where: { id },
    select: { title: true, body: true, city: true, category: true },
  });
  await db.travelTip.update({
    where: { id },
    data: {
      searchText: tipSearchText(t),
      mentionsVisa: mentionsVisa(t.category, `${t.title}\n${t.body}`),
    },
  });
  await writeSearchVector(db, id);
}

export async function adminHide(
  db: Db,
  id: string,
  reason: TravelTipReportReason,
  note: string | null,
  now = new Date(),
) {
  await db.$transaction(async (tx) => {
    const r = await tx.travelTip.updateMany({
      where: { id },
      data: { status: 'hidden', statusReason: `admin:${reason}`, statusChangedAt: now },
    });
    if (!r.count) throw new TravelTipError('not_found');
    await tx.travelTipReport.updateMany({
      where: { tipId: id, status: 'open' },
      data: { status: 'actioned', resolvedAt: now, resolutionNote: note },
    });
    await notice(tx, id, 'hidden_admin');
  });
}

export async function adminUnhide(db: Db, id: string, now = new Date()) {
  await db.$transaction(async (tx) => {
    const r = await tx.travelTip.updateMany({
      where: { id, status: 'hidden' },
      data: { status: 'published', statusReason: null, statusChangedAt: now },
    });
    if (!r.count) return;
    await tx.travelTipReport.updateMany({
      where: { tipId: id, status: 'open' },
      data: { status: 'dismissed', resolvedAt: now },
    });
    await notice(tx, id, 'restored');
  });
}

export async function adminDelete(db: Db, id: string) {
  await db.travelTip.deleteMany({ where: { id } });
}

export async function adminResolveReport(db: Db, reportId: string, note: string, now = new Date()) {
  await db.travelTipReport.update({
    where: { id: reportId },
    data: { status: 'actioned', resolvedAt: now, resolutionNote: note },
  });
}

/** Suspends a member from tips: their published tips are hidden; posting, voting, reporting stop. */
export async function suspendMember(db: Db, userId: string, reason: string, now = new Date()) {
  await db.$transaction([
    db.travelTipSuspension.upsert({
      where: { userId },
      create: { userId, reason },
      update: { reason },
    }),
    db.travelTip.updateMany({
      where: { authorId: userId, status: 'published' },
      data: { status: 'hidden', statusReason: 'admin:suspended', statusChangedAt: now },
    }),
  ]);
}

/** Lifts a suspension; tips hidden because of it are shown again. */
export async function liftSuspension(db: Db, userId: string, now = new Date()) {
  await db.$transaction([
    db.travelTipSuspension.deleteMany({ where: { userId } }),
    db.travelTip.updateMany({
      where: { authorId: userId, status: 'hidden', statusReason: 'admin:suspended' },
      data: { status: 'published', statusReason: null, statusChangedAt: now },
    }),
  ]);
}

// ---------- Worker ----------

/** Hidden tips 180 days after the status change are deleted with their votes and reports. */
export async function purgeHidden(db: Db, now = new Date()) {
  const before = new Date(now.getTime() - TRAVEL_TIP_LIMITS.purgeHiddenDays * 86_400_000);
  const r = await db.travelTip.deleteMany({
    where: { status: 'hidden', statusChangedAt: { lt: before } },
  });
  return r.count;
}

export function unsentNotices(db: Db, take = 500) {
  return db.travelTipNotice.findMany({
    where: { sentAt: null },
    orderBy: { createdAt: 'asc' },
    take,
    include: {
      user: { include: { pushSubscriptions: true } },
      tip: { select: { id: true, title: true, statusReason: true, status: true } },
    },
  });
}

export function markNoticesSent(db: Db, ids: string[], now = new Date()) {
  return db.travelTipNotice.updateMany({ where: { id: { in: ids } }, data: { sentAt: now } });
}

// ---------- Export / deletion ----------

export async function exportTravelTips(db: Db, userId: string) {
  const [tips, votes, reports, suspension] = await Promise.all([
    db.travelTip.findMany({
      where: { authorId: userId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        countryCode: true,
        city: true,
        category: true,
        title: true,
        body: true,
        wordCount: true,
        visitedMonth: true,
        language: true,
        status: true,
        statusReason: true,
        helpfulCount: true,
        publishedAt: true,
        editedAt: true,
        createdAt: true,
      },
    }),
    db.travelTipVote.findMany({
      where: { userId },
      select: { tipId: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    }),
    db.travelTipReport.findMany({
      where: { reporterId: userId },
      select: { tipId: true, reason: true, details: true, status: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    }),
    db.travelTipSuspension.findUnique({ where: { userId }, select: { createdAt: true } }),
  ]);
  return {
    tips: tips.map((t) => ({ ...t, visitedMonth: ymOf(t.visitedMonth) })),
    votes,
    reports,
    termsAccepted: !!(
      await db.user.findUnique({
        where: { id: userId },
        select: { travelTipTermsAcceptedAt: true },
      })
    )?.travelTipTermsAcceptedAt,
    suspendedSince: suspension?.createdAt ?? null,
  };
}

/**
 * Account deletion: lowers `helpfulCount` on other members' tips the user voted for. Run in the
 * same transaction before the user row is deleted (the votes then go with the cascade).
 */
export function forgetUserVotes(db: Db, userId: string) {
  return db.$executeRaw`
    UPDATE "TravelTip" SET "helpfulCount" = GREATEST(0, "helpfulCount" - 1)
    WHERE "id" IN (SELECT "tipId" FROM "TravelTipVote" WHERE "userId" = ${userId})
      AND "authorId" <> ${userId}`;
}
