import {
  ACTIVE_STATUSES,
  DISCOUNT_CODE_LIMITS,
  ENDED_STATUSES,
  addDays,
  canClaim,
  canGiveFeedback,
  canReport,
  canReveal,
  canSeeCode,
  discountToday,
  feedbackSummary,
  foldText,
  isListed,
  isStale,
  needsPremoderation,
  rankCodes,
  searchKey,
  validateBrand,
  validateDiscountCodeEdit,
  type DiscountCodeCategory,
  type DiscountCodeInput,
  type DiscountCodeStatus,
  type DiscountReportReason,
  type DiscountSort,
  type FeedbackSummary,
  type ReportInputResult,
} from '@travelapp/core';
import { shouldAutoHide } from '@travelapp/core/buddy';
import { fieldCipher } from '../crypto';
import type { Prisma, PrismaClient } from '../generated/prisma/client';

/**
 * Endirim kodları. The code text is encrypted (AES-GCM) with an HMAC blind index for the
 * duplicate check (category + upper-case code; the brand is not part of it). Brand and
 * conditions are public text. Posters are never shown by name.
 */

type Db = PrismaClient;
type Tx = Parameters<Parameters<Db['$transaction']>[0]>[0];

export type DiscountCodeErrorCode =
  | 'not_found'
  | 'phone_required'
  | 'suspended'
  | 'terms_required'
  | 'duplicate'
  | 'active_limit'
  | 'daily_limit'
  | 'already_claimed'
  | 'claim_limit'
  | 'locked_after_reveal'
  | 'own_code'
  | 'not_revealed'
  | 'already_reported'
  | 'wrong_kind'
  | 'invalid';

export class DiscountCodeError extends Error {
  constructor(
    readonly code: DiscountCodeErrorCode,
    readonly extra: {
      id?: string;
      errors?: Record<string, string>;
      matches?: Record<string, string>;
    } = {},
  ) {
    super(`Discount code refused: ${code}`);
  }
}

const dayDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const isoOf = (d: Date) => d.toISOString().slice(0, 10);

export function codeHashFor(category: string, code: string) {
  return fieldCipher().blindIndex(`dc:${category}:${code.trim().toUpperCase()}`);
}

// ---------- Poster facts ----------

export async function isDiscountSuspended(db: Db | Tx, userId: string) {
  return (await db.discountCodeSuspension.count({ where: { userId } })) > 0;
}

/** What the form needs to know about the poster before showing or accepting a post. */
export async function posterStatus(db: Db, userId: string, now = new Date()) {
  const [user, phone, suspended, active, approved, posted] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { discountCodeTermsAcceptedAt: true } }),
    db.verifiedPhone.count({ where: { userId } }),
    isDiscountSuspended(db, userId),
    db.discountCode.count({
      where: {
        ownerId: userId,
        status: { in: [...ACTIVE_STATUSES] },
        validUntil: { gte: dayDate(discountToday(now)) },
      },
    }),
    db.discountCode.count({ where: { ownerId: userId, publishedAt: { not: null } } }),
    db.discountCode.count({ where: { ownerId: userId } }),
  ]);
  return {
    phoneVerified: phone > 0,
    suspended,
    termsAccepted: !!user?.discountCodeTermsAcceptedAt,
    activeCount: active,
    approvedCount: approved,
    /** Codes posted so far (any status): the first 3 are pre-moderated (spec AC 23). */
    postedCount: posted,
  };
}

/** Brands already used in a category (for the form's suggestion list): most codes first. */
export async function brandSuggestions(db: Db, category: DiscountCodeCategory, now = new Date()) {
  return (await brandChips(db, category, now)).map((b) => b.label);
}

// ---------- Create / edit / withdraw ----------

/**
 * Posts a code. Checks in order: suspension, verified phone, terms (accepted now when
 * `acceptTerms`), 5 a day, 20 active, duplicate (same category + code while one is active).
 * The first 3 codes of a user and TLD-like codes wait as `pending`.
 */
export async function createCode(
  db: Db,
  userId: string,
  input: DiscountCodeInput,
  opts: { acceptTerms?: boolean } = {},
  now = new Date(),
): Promise<{ id: string; status: 'pending' | 'published' }> {
  const facts = await posterStatus(db, userId, now);
  if (facts.suspended) throw new DiscountCodeError('suspended');
  if (!facts.phoneVerified) throw new DiscountCodeError('phone_required');
  if (!facts.termsAccepted && !opts.acceptTerms) throw new DiscountCodeError('terms_required');
  const today = await db.discountCode.count({
    where: { ownerId: userId, createdAt: { gt: new Date(now.getTime() - 86_400_000) } },
  });
  if (today >= DISCOUNT_CODE_LIMITS.newPerDay) throw new DiscountCodeError('daily_limit');
  if (facts.activeCount >= DISCOUNT_CODE_LIMITS.activePerUser)
    throw new DiscountCodeError('active_limit');
  const codeHash = codeHashFor(input.category, input.code);
  const dup = await db.discountCode.findFirst({
    where: {
      codeHash,
      status: { in: [...ACTIVE_STATUSES] },
      validUntil: { gte: dayDate(discountToday(now)) },
    },
    select: { id: true },
  });
  if (dup) throw new DiscountCodeError('duplicate', { id: dup.id });
  const pending = needsPremoderation({
    publishedCount: facts.postedCount,
    tldLikeCode: input.tldLikeCode,
  });
  const created = await db.$transaction(async (tx) => {
    if (!facts.termsAccepted)
      await tx.user.update({ where: { id: userId }, data: { discountCodeTermsAcceptedAt: now } });
    return tx.discountCode.create({
      data: {
        ownerId: userId,
        category: input.category,
        code: fieldCipher().encrypt(input.code),
        codeHash,
        validUntil: dayDate(input.validUntil),
        percent: input.percent,
        brand: input.brand,
        brandKey: input.brandKey,
        conditions: input.conditions,
        kind: input.kind,
        status: pending ? 'pending' : 'published',
        statusReason: pending ? (input.tldLikeCode ? 'tld_like' : 'first_three') : null,
        statusChangedAt: now,
        publishedAt: pending ? null : now,
        tldLike: input.tldLikeCode,
      },
      select: { id: true, status: true },
    });
  });
  return { id: created.id, status: created.status === 'pending' ? 'pending' : 'published' };
}

async function ownCode(db: Db | Tx, id: string, userId: string) {
  const c = await db.discountCode.findUnique({
    where: { id },
    include: { _count: { select: { reveals: true } } },
  });
  if (!c || c.ownerId !== userId) throw new DiscountCodeError('not_found');
  return c;
}

/** Poster edit: brand, percent, conditions, expiry until the first reveal; then only an earlier expiry. */
export async function editCode(
  db: Db,
  id: string,
  userId: string,
  raw: Record<string, unknown>,
  now = new Date(),
) {
  if (await isDiscountSuspended(db, userId)) throw new DiscountCodeError('suspended');
  const c = await ownCode(db, id, userId);
  if (c.status !== 'pending' && c.status !== 'published') throw new DiscountCodeError('not_found');
  const revealed = c._count.reveals > 0 || !!c.claimedById;
  const r = validateDiscountCodeEdit(raw, { validUntil: isoOf(c.validUntil), revealed }, now);
  if (!r.ok) {
    if (Object.values(r.errors).includes('lockedAfterReveal'))
      throw new DiscountCodeError('locked_after_reveal', { errors: r.errors });
    throw new DiscountCodeError('invalid', { errors: r.errors, matches: r.matches });
  }
  const d = r.data;
  await db.discountCode.update({
    where: { id },
    data: {
      validUntil: dayDate(d.validUntil),
      ...(d.brand !== undefined ? { brand: d.brand, brandKey: d.brandKey } : {}),
      ...(d.percent !== undefined ? { percent: d.percent } : {}),
      ...(d.conditions !== undefined ? { conditions: d.conditions } : {}),
    },
  });
}

export async function withdrawCode(db: Db, id: string, userId: string, now = new Date()) {
  const c = await ownCode(db, id, userId);
  if (c.status !== 'pending' && c.status !== 'published') throw new DiscountCodeError('not_found');
  await db.discountCode.update({
    where: { id },
    data: { status: 'withdrawn', statusReason: null, statusChangedAt: now },
  });
}

// ---------- Listing ----------

const listSelect = {
  id: true,
  ownerId: true,
  category: true,
  brand: true,
  brandKey: true,
  validUntil: true,
  percent: true,
  conditions: true,
  kind: true,
  status: true,
  statusReason: true,
  claimedById: true,
  publishedAt: true,
  createdAt: true,
  feedback: { select: { result: true, updatedAt: true, userId: true } },
} as const;

type ListRow = Prisma.DiscountCodeGetPayload<{ select: typeof listSelect }>;

export interface PublicCode {
  id: string;
  category: DiscountCodeCategory;
  brand: string;
  brandKey: string;
  validUntil: string;
  percent: number;
  conditions: string;
  kind: 'public' | 'single_use';
  status: DiscountCodeStatus;
  publishedAt: Date | null;
  createdAt: Date;
  summary: FeedbackSummary;
  stale: boolean;
  /** Worked answers over all of the poster's codes (last 30 days), for "İstifadəçi · … dəfə işləyib". */
  posterWorked: number;
  posterPhoneVerified: boolean;
  isOwner: boolean;
  /** Set only when the viewer may see it. */
  code: string | null;
  revealedByViewer: boolean;
  claimedByViewer: boolean;
  claimed: boolean;
  viewerFeedback: 'worked' | 'failed' | null;
  viewerReported: boolean;
}

function toRankable(r: ListRow, now: Date) {
  return {
    ...r,
    validUntil: isoOf(r.validUntil),
    summary: feedbackSummary(r.feedback, now),
  };
}

/** Listed codes with their feedback, filtered by category and search (in memory: v1 volumes). */
async function listedRows(
  db: Db,
  f: { category?: DiscountCodeCategory | null; brand?: string | null; q?: string | null },
  now: Date,
) {
  const rows = await db.discountCode.findMany({
    where: {
      status: 'published',
      validUntil: { gte: dayDate(discountToday(now)) },
      ...(f.category ? { category: f.category } : {}),
      ...(f.brand ? { brandKey: f.brand } : {}),
      owner: { discountCodeSuspension: null },
      OR: [{ kind: 'public' }, { claimedById: null }],
    },
    select: listSelect,
    take: 2000,
  });
  const q = f.q?.trim() ? f.q.trim() : null;
  const key = q ? searchKey(q) : '';
  const folded = q ? foldText(q).replace(/\s+/g, ' ') : '';
  return rows
    .filter(
      (r) =>
        !q ||
        (key !== '' && r.brandKey.includes(key)) ||
        foldText(r.conditions).replace(/\s+/g, ' ').includes(folded) ||
        foldText(r.brand).includes(folded),
    )
    .map((r) => toRankable(r, now));
}

/** Top brands of listed codes in a category: label = the most used spelling. */
export async function brandChips(db: Db, category: DiscountCodeCategory, now = new Date()) {
  const rows = await db.discountCode.findMany({
    where: {
      status: 'published',
      category,
      validUntil: { gte: dayDate(discountToday(now)) },
      owner: { discountCodeSuspension: null },
      OR: [{ kind: 'public' }, { claimedById: null }],
    },
    select: { brand: true, brandKey: true },
    take: 5000,
  });
  const groups = new Map<string, { count: number; spellings: Map<string, number> }>();
  for (const r of rows) {
    const g = groups.get(r.brandKey) ?? { count: 0, spellings: new Map<string, number>() };
    g.count++;
    g.spellings.set(r.brand, (g.spellings.get(r.brand) ?? 0) + 1);
    groups.set(r.brandKey, g);
  }
  return [...groups.entries()]
    .map(([key, g]) => ({
      key,
      count: g.count,
      label:
        [...g.spellings.entries()].sort(
          (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
        )[0]?.[0] ?? key,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, DISCOUNT_CODE_LIMITS.brandChips);
}

async function posterStats(db: Db, ownerIds: string[], now: Date) {
  const unique = [...new Set(ownerIds)];
  if (!unique.length) return new Map<string, { worked: number; phone: boolean }>();
  const since = new Date(now.getTime() - DISCOUNT_CODE_LIMITS.feedbackDays * 86_400_000);
  const [worked, phones] = await Promise.all([
    db.discountCodeFeedback.findMany({
      where: { result: 'worked', updatedAt: { gte: since }, code: { ownerId: { in: unique } } },
      select: { code: { select: { ownerId: true } } },
    }),
    db.verifiedPhone.findMany({ where: { userId: { in: unique } }, select: { userId: true } }),
  ]);
  const out = new Map(unique.map((id) => [id, { worked: 0, phone: false }]));
  for (const w of worked) {
    const s = out.get(w.code.ownerId);
    if (s) s.worked++;
  }
  for (const p of phones) {
    const s = out.get(p.userId);
    if (s) s.phone = true;
  }
  return out;
}

async function viewerFacts(db: Db, codeIds: string[], viewerId: string | null) {
  if (!viewerId || !codeIds.length)
    return {
      reveals: new Set<string>(),
      reports: new Set<string>(),
      feedback: new Map<string, 'worked' | 'failed'>(),
    };
  const [reveals, reports, feedback] = await Promise.all([
    db.discountCodeReveal.findMany({
      where: { userId: viewerId, codeId: { in: codeIds } },
      select: { codeId: true },
    }),
    db.discountCodeReport.findMany({
      where: { reporterId: viewerId, codeId: { in: codeIds } },
      select: { codeId: true },
    }),
    db.discountCodeFeedback.findMany({
      where: { userId: viewerId, codeId: { in: codeIds } },
      select: { codeId: true, result: true },
    }),
  ]);
  return {
    reveals: new Set(reveals.map((r) => r.codeId)),
    reports: new Set(reports.map((r) => r.codeId)),
    feedback: new Map(feedback.map((f) => [f.codeId, f.result])),
  };
}

async function toPublic(
  db: Db,
  rows: (ReturnType<typeof toRankable> & { code?: string })[],
  viewer: { userId: string | null; isAdmin?: boolean },
  now: Date,
  encrypted: Map<string, string> = new Map(),
): Promise<PublicCode[]> {
  const ids = rows.map((r) => r.id);
  const [stats, facts] = await Promise.all([
    posterStats(
      db,
      rows.map((r) => r.ownerId),
      now,
    ),
    viewerFacts(db, ids, viewer.userId),
  ]);
  return rows.map((r) => {
    const revealedByViewer = facts.reveals.has(r.id);
    const see = canSeeCode(
      {
        ownerId: r.ownerId,
        status: r.status,
        kind: r.kind,
        claimedById: r.claimedById,
        validUntil: r.validUntil,
        revealedByViewer,
      },
      { userId: viewer.userId, isAdmin: false },
    );
    const enc = encrypted.get(r.id);
    const s = stats.get(r.ownerId);
    return {
      id: r.id,
      category: r.category,
      brand: r.brand,
      brandKey: r.brandKey,
      validUntil: r.validUntil,
      percent: r.percent,
      conditions: r.conditions,
      kind: r.kind,
      status: r.status,
      publishedAt: r.publishedAt,
      createdAt: r.createdAt,
      summary: r.summary,
      stale: isStale(r.summary, now),
      posterWorked: s?.worked ?? 0,
      posterPhoneVerified: s?.phone ?? false,
      isOwner: !!viewer.userId && viewer.userId === r.ownerId,
      code: see && enc ? fieldCipher().decrypt(enc) : null,
      revealedByViewer,
      claimedByViewer: !!viewer.userId && r.claimedById === viewer.userId,
      claimed: !!r.claimedById,
      viewerFeedback: facts.feedback.get(r.id) ?? null,
      viewerReported: facts.reports.has(r.id),
    };
  });
}

export interface ListQuery {
  category?: DiscountCodeCategory | null;
  brand?: string | null;
  q?: string | null;
  sort?: DiscountSort;
  /** Offset cursor ("20", "40"). */
  cursor?: string | null;
  take?: number;
}

/** The public list: published, unexpired, not claimed; ranked; 20 per page. */
export async function listCodes(
  db: Db,
  query: ListQuery,
  viewer: { userId: string | null },
  now = new Date(),
) {
  const rows = await listedRows(db, query, now);
  const ranked = rankCodes(rows, query.sort ?? 'best', now);
  const offset = Math.max(0, Number.parseInt(query.cursor ?? '0', 10) || 0);
  const take = query.take ?? DISCOUNT_CODE_LIMITS.pageSize;
  const page = ranked.slice(offset, offset + take);
  const enc = await encryptedCodes(
    db,
    page.map((r) => r.id),
  );
  const items = await toPublic(db, page, viewer, now, enc);
  const [brands, totalAll] = await Promise.all([
    query.category ? brandChips(db, query.category, now) : Promise.resolve([]),
    countListed(db, now),
  ]);
  return {
    items,
    total: ranked.length,
    /** Listed codes in all categories (tells "empty section" from "no match"). */
    totalAll,
    nextCursor: offset + take < ranked.length ? String(offset + take) : null,
    brands,
  };
}

export function countListed(db: Db, now = new Date()) {
  return db.discountCode.count({
    where: {
      status: 'published',
      validUntil: { gte: dayDate(discountToday(now)) },
      owner: { discountCodeSuspension: null },
      OR: [{ kind: 'public' }, { claimedById: null }],
    },
  });
}

async function encryptedCodes(db: Db | Tx, ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const rows = await db.discountCode.findMany({
    where: { id: { in: ids } },
    select: { id: true, code: true },
  });
  return new Map(rows.map((r) => [r.id, r.code]));
}

export interface CodeDetail extends PublicCode {
  /** Poster / admin only. */
  owner: null | {
    statusReason: string | null;
    reveals: number;
    worked: number;
    failed: number;
    revealedEver: boolean;
  };
}

/**
 * One code for the detail page / API. Codes that are not listed are visible only to the poster,
 * the claimant (their own single-use code) and admins; everyone else gets null (404).
 */
export async function getCode(
  db: Db,
  id: string,
  viewer: { userId: string | null; isAdmin?: boolean },
  now = new Date(),
): Promise<CodeDetail | null> {
  const r = await db.discountCode.findUnique({
    where: { id },
    select: {
      ...listSelect,
      code: true,
      owner: { select: { discountCodeSuspension: { select: { userId: true } } } },
      _count: { select: { reveals: true } },
    },
  });
  if (!r) return null;
  const rank = toRankable(r, now);
  const isOwner = !!viewer.userId && r.ownerId === viewer.userId;
  const isClaimant = !!viewer.userId && r.claimedById === viewer.userId;
  const listed = isListed(rank, now) && !r.owner.discountCodeSuspension;
  if (!listed && !isOwner && !isClaimant && !viewer.isAdmin) return null;
  const [pub] = await toPublic(db, [rank], viewer, now, new Map([[r.id, r.code]]));
  if (!pub) return null;
  const all = feedbackSummary(r.feedback, now);
  return {
    ...pub,
    owner:
      isOwner || viewer.isAdmin
        ? {
            statusReason: r.statusReason,
            reveals: r._count.reveals,
            worked: all.worked,
            failed: all.failed,
            revealedEver: r._count.reveals > 0 || !!r.claimedById,
          }
        : null,
  };
}

// ---------- Reveal / claim / feedback / report ----------

async function factsFor(db: Db | Tx, id: string, userId: string) {
  const c = await db.discountCode.findUnique({
    where: { id },
    select: {
      id: true,
      ownerId: true,
      status: true,
      kind: true,
      claimedById: true,
      validUntil: true,
      code: true,
      category: true,
      percent: true,
      owner: { select: { discountCodeSuspension: { select: { userId: true } } } },
    },
  });
  if (!c) throw new DiscountCodeError('not_found');
  const revealed = await db.discountCodeReveal.count({ where: { codeId: id, userId } });
  return {
    row: c,
    facts: {
      ownerId: c.ownerId,
      // A suspended poster's codes are not listed.
      status:
        c.owner.discountCodeSuspension && c.ownerId !== userId ? ('hidden' as const) : c.status,
      kind: c.kind,
      claimedById: c.claimedById,
      validUntil: isoOf(c.validUntil),
      revealedByViewer: revealed > 0,
    },
  };
}

const denyToError = (reason: string): DiscountCodeErrorCode =>
  reason === 'unauthorized' ? 'not_found' : (reason as DiscountCodeErrorCode);

/** Reveals a public code (one reveal row per user) and returns the code text. */
export async function revealCode(db: Db, id: string, userId: string, now = new Date()) {
  const { row, facts } = await factsFor(db, id, userId);
  const ok = canReveal(facts, { userId }, now);
  if (!ok.ok) throw new DiscountCodeError(denyToError(ok.reason));
  if (row.ownerId !== userId)
    await db.discountCodeReveal.upsert({
      where: { codeId_userId: { codeId: id, userId } },
      create: { codeId: id, userId },
      update: {},
    });
  return {
    code: fieldCipher().decrypt(row.code),
    category: row.category,
    kind: row.kind,
    percent: row.percent,
  };
}

/**
 * Claims a single-use code in one atomic step: `UPDATE … WHERE status = 'published' AND
 * "claimedById" IS NULL`. A concurrent second claim gets `already_claimed`. At most 3 claims in
 * a rolling 7 days.
 */
export async function claimCode(db: Db, id: string, userId: string, now = new Date()) {
  if (await isDiscountSuspended(db, userId)) throw new DiscountCodeError('suspended');
  const { row, facts } = await factsFor(db, id, userId);
  const ok = canClaim(facts, { userId }, now);
  if (!ok.ok) throw new DiscountCodeError(denyToError(ok.reason));
  const since = new Date(now.getTime() - DISCOUNT_CODE_LIMITS.claimWindowDays * 86_400_000);
  const recent = await db.discountCode.count({
    where: { claimedById: userId, claimedAt: { gt: since } },
  });
  if (recent >= DISCOUNT_CODE_LIMITS.claimsPerWeek) throw new DiscountCodeError('claim_limit');
  const n = await db.$executeRaw`
    UPDATE "DiscountCode"
       SET "claimedById" = ${userId}, "claimedAt" = ${now}, status = 'claimed',
           "statusChangedAt" = ${now}, "updatedAt" = ${now}
     WHERE id = ${id} AND status = 'published' AND kind = 'single_use'
       AND "claimedById" IS NULL AND "ownerId" <> ${userId}
       AND "validUntil" >= ${dayDate(discountToday(now))}`;
  if (n !== 1) throw new DiscountCodeError('already_claimed');
  await db.discountCodeNotice.create({
    data: { userId: row.ownerId, codeId: id, kind: 'claimed' },
  });
  return {
    code: fieldCipher().decrypt(row.code),
    category: row.category,
    kind: row.kind,
    percent: row.percent,
  };
}

/** One answer per user per code (changeable); only after a reveal or claim; never the poster. */
export async function setFeedback(db: Db, id: string, userId: string, result: 'worked' | 'failed') {
  const { facts } = await factsFor(db, id, userId);
  const ok = canGiveFeedback(facts, {
    userId,
    suspended: await isDiscountSuspended(db, userId),
  });
  if (!ok.ok) throw new DiscountCodeError(denyToError(ok.reason));
  await db.discountCodeFeedback.upsert({
    where: { codeId_userId: { codeId: id, userId } },
    create: { codeId: id, userId, result },
    update: { result },
  });
}

/**
 * One report per user per code. Once 3 different users have open reports, the code is hidden
 * (`statusReason: auto`) until an admin looks at it.
 */
export async function reportCode(
  db: Db,
  id: string,
  userId: string,
  input: ReportInputResult,
  now = new Date(),
) {
  const { facts } = await factsFor(db, id, userId);
  const ok = canReport(facts, { userId });
  if (!ok.ok) throw new DiscountCodeError(denyToError(ok.reason));
  // Only codes the reporter can see (listed, or the one they claimed).
  if (!isListed(facts, now) && facts.claimedById !== userId)
    throw new DiscountCodeError('not_found');
  return db.$transaction(async (tx) => {
    const exists = await tx.discountCodeReport.findUnique({
      where: { codeId_reporterId: { codeId: id, reporterId: userId } },
    });
    if (exists) throw new DiscountCodeError('already_reported');
    await tx.discountCodeReport.create({
      data: { codeId: id, reporterId: userId, reason: input.reason, details: input.details },
    });
    const open = await tx.discountCodeReport.count({ where: { codeId: id, status: 'open' } });
    let hidden = false;
    if (shouldAutoHide(open)) {
      const r = await tx.discountCode.updateMany({
        where: { id, status: 'published' },
        data: { status: 'hidden', statusReason: 'auto', statusChangedAt: now },
      });
      hidden = r.count > 0;
    }
    return { hidden };
  });
}

// ---------- Mine ----------

export async function myCodes(db: Db, userId: string, now = new Date(), cursor?: string | null) {
  const offset = Math.max(0, Number.parseInt(cursor ?? '0', 10) || 0);
  const rows = await db.discountCode.findMany({
    where: { ownerId: userId },
    orderBy: { createdAt: 'desc' },
    skip: offset,
    take: DISCOUNT_CODE_LIMITS.pageSize + 1,
    select: { ...listSelect, code: true, _count: { select: { reveals: true } } },
  });
  const page = rows.slice(0, DISCOUNT_CODE_LIMITS.pageSize);
  const status = await posterStatus(db, userId, now);
  return {
    items: page.map((r) => {
      const summary = feedbackSummary(r.feedback, now);
      return {
        id: r.id,
        category: r.category,
        brand: r.brand,
        brandKey: r.brandKey,
        code: fieldCipher().decrypt(r.code),
        validUntil: isoOf(r.validUntil),
        percent: r.percent,
        conditions: r.conditions,
        kind: r.kind,
        status: r.status,
        statusReason: r.statusReason,
        reveals: r._count.reveals,
        claimed: !!r.claimedById,
        summary,
        stale: isStale(summary, now),
        editable: r.status === 'pending' || r.status === 'published',
        revealedEver: r._count.reveals > 0 || !!r.claimedById,
        createdAt: r.createdAt,
      };
    }),
    nextCursor:
      rows.length > DISCOUNT_CODE_LIMITS.pageSize
        ? String(offset + DISCOUNT_CODE_LIMITS.pageSize)
        : null,
    activeCount: status.activeCount,
    approvedCount: status.approvedCount,
    postedCount: status.postedCount,
    limit: DISCOUNT_CODE_LIMITS.activePerUser,
  };
}

// ---------- Admin ----------

export type AdminQueue = 'pending' | 'reported' | 'autoHidden';

export async function adminCounts(db: Db) {
  const [pending, reported, autoHidden] = await Promise.all([
    db.discountCode.count({ where: { status: 'pending' } }),
    db.discountCodeReport.count({ where: { status: 'open' } }),
    db.discountCode.count({ where: { status: 'hidden', statusReason: 'auto' } }),
  ]);
  return { pending, reported, autoHidden, nav: pending + reported };
}

export async function adminQueue(
  db: Db,
  queue: AdminQueue,
  f: { q?: string | null; category?: DiscountCodeCategory | null; poster?: string | null } = {},
) {
  const where: Prisma.DiscountCodeWhereInput = {
    ...(f.category ? { category: f.category } : {}),
    ...(f.poster ? { ownerId: f.poster } : {}),
    ...(queue === 'pending'
      ? { status: 'pending' }
      : queue === 'autoHidden'
        ? { status: 'hidden', statusReason: 'auto' }
        : { reports: { some: { status: 'open' } } }),
  };
  const rows = await db.discountCode.findMany({
    where,
    orderBy: { createdAt: 'asc' },
    take: 200,
    include: {
      reports: { orderBy: { createdAt: 'asc' } },
      owner: {
        select: {
          id: true,
          verifiedPhone: { select: { userId: true } },
          discountCodeSuspension: true,
        },
      },
    },
  });
  const q = f.q?.trim();
  const key = q ? searchKey(q) : '';
  const folded = q ? foldText(q) : '';
  const filtered = rows.filter(
    (r) => !q || (key && r.brandKey.includes(key)) || foldText(r.conditions).includes(folded),
  );
  const ownerIds = [...new Set(filtered.map((r) => r.ownerId))];
  const counts = await db.discountCode.groupBy({
    by: ['ownerId', 'status'],
    where: { ownerId: { in: ownerIds } },
    _count: { _all: true },
  });
  const approvedEver = await db.discountCode.groupBy({
    by: ['ownerId'],
    where: { ownerId: { in: ownerIds }, publishedAt: { not: null } },
    _count: { _all: true },
  });
  return filtered.map((r) => {
    const mine = counts.filter((c) => c.ownerId === r.ownerId);
    const approved = approvedEver.find((a) => a.ownerId === r.ownerId)?._count._all ?? 0;
    return {
      id: r.id,
      category: r.category,
      brand: r.brand,
      brandKey: r.brandKey,
      validUntil: isoOf(r.validUntil),
      percent: r.percent,
      conditions: r.conditions,
      kind: r.kind,
      status: r.status,
      statusReason: r.statusReason,
      tldLike: r.tldLike,
      firstThree: r.status === 'pending' && r.statusReason === 'first_three',
      createdAt: r.createdAt,
      reports: r.reports.map((p) => ({
        id: p.id,
        reason: p.reason,
        details: p.details,
        status: p.status,
        createdAt: p.createdAt,
        resolutionNote: p.resolutionNote,
      })),
      openReports: r.reports.filter((p) => p.status === 'open').length,
      poster: {
        id: r.ownerId,
        anonId: `U-${r.ownerId.slice(-6).toUpperCase()}`,
        phoneVerified: !!r.owner.verifiedPhone,
        suspended: !!r.owner.discountCodeSuspension,
        published: approved,
        rejected: mine.find((c) => c.status === 'rejected')?._count._all ?? 0,
      },
    };
  });
}

/** The code text for an admin (the caller writes the audit line). */
export async function adminRevealCode(db: Db, id: string) {
  const r = await db.discountCode.findUnique({ where: { id }, select: { code: true } });
  return r ? fieldCipher().decrypt(r.code) : null;
}

async function notify(db: Db | Tx, userId: string, codeId: string, kind: string) {
  await db.discountCodeNotice.create({ data: { userId, codeId, kind } });
}

export async function adminApprove(db: Db, id: string, now = new Date()) {
  const c = await db.discountCode.findUnique({ where: { id } });
  if (!c) throw new DiscountCodeError('not_found');
  if (c.status !== 'pending' && c.status !== 'hidden') throw new DiscountCodeError('invalid');
  await db.$transaction(async (tx) => {
    await tx.discountCode.update({
      where: { id },
      data: {
        status: 'published',
        statusReason: null,
        statusChangedAt: now,
        publishedAt: c.publishedAt ?? now,
      },
    });
    if (c.status === 'pending') await notify(tx, c.ownerId, id, 'approved');
  });
}

export async function adminEditBrand(db: Db, id: string, brand: string) {
  const v = validateBrand(brand);
  if (!v.ok) throw new DiscountCodeError('invalid', { errors: { brand: v.error } });
  const r = await db.discountCode.updateMany({
    where: { id },
    data: { brand: v.display, brandKey: v.key },
  });
  if (!r.count) throw new DiscountCodeError('not_found');
}

export async function adminReject(
  db: Db,
  id: string,
  reason: DiscountReportReason,
  now = new Date(),
) {
  const c = await db.discountCode.findUnique({ where: { id } });
  if (!c) throw new DiscountCodeError('not_found');
  await db.$transaction(async (tx) => {
    await tx.discountCode.update({
      where: { id },
      data: { status: 'rejected', statusReason: `admin:${reason}`, statusChangedAt: now },
    });
    await notify(tx, c.ownerId, id, 'rejected');
  });
}

export async function adminHide(
  db: Db,
  id: string,
  reason: DiscountReportReason,
  now = new Date(),
) {
  const c = await db.discountCode.findUnique({ where: { id } });
  if (!c) throw new DiscountCodeError('not_found');
  await db.$transaction(async (tx) => {
    await tx.discountCode.update({
      where: { id },
      data: { status: 'hidden', statusReason: `admin:${reason}`, statusChangedAt: now },
    });
    await notify(tx, c.ownerId, id, 'hidden');
  });
}

/** Back to the list (published), closing open reports as dismissed. */
export async function adminUnhide(db: Db, id: string, now = new Date()) {
  const c = await db.discountCode.findUnique({ where: { id } });
  if (!c || c.status !== 'hidden') throw new DiscountCodeError('not_found');
  await db.$transaction([
    db.discountCode.update({
      where: { id },
      data: {
        status: 'published',
        statusReason: null,
        statusChangedAt: now,
        publishedAt: c.publishedAt ?? now,
      },
    }),
    db.discountCodeReport.updateMany({
      where: { codeId: id, status: 'open' },
      data: { status: 'dismissed', resolvedAt: now, resolutionNote: 'unhidden' },
    }),
  ]);
}

export async function adminDelete(db: Db, id: string) {
  await db.discountCode.deleteMany({ where: { id } });
}

export async function adminResolveReport(
  db: Db,
  reportId: string,
  action: 'dismiss' | 'actioned',
  note: string,
  now = new Date(),
) {
  const r = await db.discountCodeReport.updateMany({
    where: { id: reportId, status: 'open' },
    data: {
      status: action === 'dismiss' ? 'dismissed' : 'actioned',
      resolvedAt: now,
      resolutionNote: note.slice(0, 500),
    },
  });
  if (!r.count) throw new DiscountCodeError('not_found');
}

/** Suspends a member from discount codes: their listed and waiting codes are hidden. */
export async function suspendMember(db: Db, userId: string, reason: string, now = new Date()) {
  await db.$transaction([
    db.discountCodeSuspension.upsert({
      where: { userId },
      create: { userId, reason: reason.slice(0, 500) },
      update: { reason: reason.slice(0, 500) },
    }),
    db.discountCode.updateMany({
      where: { ownerId: userId, status: { in: ['published', 'pending'] } },
      data: { status: 'hidden', statusReason: 'admin:suspended', statusChangedAt: now },
    }),
  ]);
}

export function liftSuspension(db: Db, userId: string) {
  return db.discountCodeSuspension.deleteMany({ where: { userId } });
}

// ---------- Worker ----------

/**
 * Daily: codes past their expiry (Asia/Baku day) become `expired` and leave the list; `staleAt`
 * is set or cleared from the feedback of the last 30 days.
 */
export async function expireAndMarkStale(db: Db, now = new Date()) {
  const today = dayDate(discountToday(now));
  const expired = await db.discountCode.updateMany({
    where: { status: { in: ['published', 'pending', 'hidden'] }, validUntil: { lt: today } },
    data: { status: 'expired', statusChangedAt: now },
  });
  const live = await db.discountCode.findMany({
    where: { status: 'published' },
    select: { id: true, staleAt: true, feedback: { select: { result: true, updatedAt: true } } },
  });
  let stale = 0;
  let cleared = 0;
  for (const c of live) {
    const s = isStale(feedbackSummary(c.feedback, now), now);
    if (s && !c.staleAt) {
      await db.discountCode.update({ where: { id: c.id }, data: { staleAt: now } });
      stale++;
    } else if (!s && c.staleAt) {
      await db.discountCode.update({ where: { id: c.id }, data: { staleAt: null } });
      cleared++;
    }
  }
  return { expired: expired.count, stale, cleared };
}

/** Codes that ended (expired, withdrawn, rejected, claimed) 180 days ago, with all their rows. */
export async function purgeEnded(db: Db, now = new Date()) {
  const before = new Date(now.getTime() - DISCOUNT_CODE_LIMITS.purgeDays * 86_400_000);
  const r = await db.discountCode.deleteMany({
    where: { status: { in: [...ENDED_STATUSES] }, statusChangedAt: { lt: before } },
  });
  return r.count;
}

/** Public codes with at least one "worked" that end in 3 days get one `expiring` notice. */
export async function queueExpiringNotices(db: Db, now = new Date()) {
  const target = dayDate(addDays(discountToday(now), DISCOUNT_CODE_LIMITS.expiringNoticeDays));
  const rows = await db.discountCode.findMany({
    where: {
      status: 'published',
      kind: 'public',
      validUntil: target,
      feedback: { some: { result: 'worked' } },
      notices: { none: { kind: 'expiring' } },
    },
    select: { id: true, ownerId: true },
  });
  if (rows.length)
    await db.discountCodeNotice.createMany({
      data: rows.map((r) => ({ userId: r.ownerId, codeId: r.id, kind: 'expiring' })),
    });
  return rows.length;
}

export function unsentNotices(db: Db, take = 500) {
  return db.discountCodeNotice.findMany({
    where: { sentAt: null },
    orderBy: { createdAt: 'asc' },
    take,
    include: {
      user: { include: { pushSubscriptions: true } },
      code: {
        select: { id: true, brand: true, category: true, percent: true, statusReason: true },
      },
    },
  });
}

export function lastSentClaimNotice(db: Db, userId: string) {
  return db.discountCodeNotice.findFirst({
    where: { userId, kind: 'claimed', sentAt: { not: null } },
    orderBy: { sentAt: 'desc' },
    select: { sentAt: true },
  });
}

export function markNoticesSent(db: Db, ids: string[], now = new Date()) {
  return db.discountCodeNotice.updateMany({ where: { id: { in: ids } }, data: { sentAt: now } });
}

// ---------- Export ----------

/** The user's codes (decrypted), reveals, claims, feedback and reports, for the data export. */
export async function exportDiscountCodes(db: Db, userId: string) {
  const [user, codes, reveals, claims, feedback, reports, suspension] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { discountCodeTermsAcceptedAt: true } }),
    db.discountCode.findMany({ where: { ownerId: userId }, orderBy: { createdAt: 'asc' } }),
    db.discountCodeReveal.findMany({
      where: { userId },
      select: { codeId: true, createdAt: true, code: { select: { brand: true, category: true } } },
    }),
    db.discountCode.findMany({
      where: { claimedById: userId },
      select: { id: true, brand: true, category: true, code: true, claimedAt: true },
    }),
    db.discountCodeFeedback.findMany({
      where: { userId },
      select: { codeId: true, result: true, createdAt: true, updatedAt: true },
    }),
    db.discountCodeReport.findMany({
      where: { reporterId: userId },
      select: { codeId: true, reason: true, details: true, status: true, createdAt: true },
    }),
    db.discountCodeSuspension.findUnique({ where: { userId }, select: { createdAt: true } }),
  ]);
  const c = fieldCipher();
  return {
    termsAcceptedAt: user?.discountCodeTermsAcceptedAt ?? null,
    codes: codes.map((r) => ({
      id: r.id,
      category: r.category,
      brand: r.brand,
      code: c.decrypt(r.code),
      validUntil: isoOf(r.validUntil),
      percent: r.percent,
      conditions: r.conditions,
      kind: r.kind,
      status: r.status,
      statusReason: r.statusReason,
      publishedAt: r.publishedAt,
      createdAt: r.createdAt,
    })),
    reveals: reveals.map((r) => ({
      codeId: r.codeId,
      brand: r.code.brand,
      category: r.code.category,
      revealedAt: r.createdAt,
    })),
    claims: claims.map((r) => ({
      codeId: r.id,
      brand: r.brand,
      category: r.category,
      code: c.decrypt(r.code),
      claimedAt: r.claimedAt,
    })),
    feedback,
    reports,
    suspendedSince: suspension?.createdAt ?? null,
  };
}
