import 'server-only';
import { NextResponse } from 'next/server';
import {
  canRate,
  canRequestJoin,
  canSeeContacts,
  isBuddyVerified,
  missingSteps,
} from '@travelapp/core/buddy';
import { buddyRepo, chatRepo, getPrisma, moderationRepo, planRepo } from '@travelapp/db';
import { apiError } from '@/lib/api';
import type { AppUser } from '@/lib/auth/session';

const day = (d: Date) => d.toISOString().slice(0, 10);

export async function buddyStatus(user: AppUser) {
  const facts = await buddyRepo.trustFacts(getPrisma(), user.id);
  return {
    verified: isBuddyVerified(facts),
    missing: missingSteps(facts),
    suspended: facts.suspended,
    hasName: !!user.displayName?.trim(),
  };
}

/** Plans and requests need a verified adult with a visible name (same as the website). */
export async function requireReadyMember(user: AppUser): Promise<NextResponse | null> {
  const s = await buddyStatus(user);
  if (!s.verified) return apiError('not_verified', 403);
  if (!s.hasName) return apiError('no_name', 403);
  return null;
}

type ListedPlan = Awaited<ReturnType<typeof planRepo.listPlans>>['items'][number];

export function planCardView(p: ListedPlan) {
  return {
    id: p.id,
    destinationCode: p.destinationCode,
    city: p.city,
    startDate: day(p.startDate),
    endDate: day(p.endDate),
    spots: p.spots,
    spotsLeft: Math.max(0, p.spots - p._count.requests),
    budgetUsd: p.budgetUsd,
    status: p.status,
    owner: { id: p.owner.id, displayName: p.owner.displayName, memberSince: p.owner.createdAt },
  };
}

/**
 * One plan as this viewer may see it, or null when it must look like it doesn't exist:
 * closed/hidden plans only for the people involved; blocked members see nothing.
 */
export async function planDetailView(user: AppUser, id: string) {
  const db = getPrisma();
  const plan = await planRepo.getPlan(db, id);
  if (!plan) return null;
  const isOwner = plan.ownerId === user.id;
  const mine = plan.requests.find((r) => r.requesterId === user.id) ?? null;
  const listed =
    (plan.status === 'open' || plan.status === 'full') &&
    !plan.hiddenAt &&
    !plan.owner.buddySuspension;
  if (!isOwner && !mine && !listed) return null;
  if (!isOwner && (await moderationRepo.isBlockedEitherWay(db, user.id, plan.ownerId))) return null;

  const accepted = plan.requests.filter((r) => r.status === 'accepted').length;
  const joinVerdict = plan.hiddenAt
    ? 'closed'
    : canRequestJoin(plan, user.id, mine?.status ?? null, new Date());
  const ownerContact =
    mine && canSeeContacts(user.id, plan, mine)
      ? await planRepo.contactCard(db, plan.ownerId)
      : null;
  const summaries = await chatRepo.ratingSummaries(db, [
    plan.ownerId,
    ...plan.requests.map((r) => r.requesterId),
  ]);
  const rating = (userId: string) => summaries.get(userId) ?? null;
  const order = { pending: 0, accepted: 1, declined: 2, cancelled: 3 } as const;
  const requests = isOwner
    ? await Promise.all(
        [...plan.requests]
          .sort((a, b) => order[a.status] - order[b.status])
          .map(async (r) => ({
            id: r.id,
            status: r.status,
            message: r.message,
            createdAt: r.createdAt,
            requester: {
              id: r.requester.id,
              displayName: r.requester.displayName,
              memberSince: r.requester.createdAt,
              rating: rating(r.requesterId),
            },
            contact: canSeeContacts(user.id, plan, r)
              ? await planRepo.contactCard(db, r.requesterId)
              : null,
          })),
      )
    : [];
  // Members this viewer may rate now (after the trip, within the window, not yet rated).
  const rated = new Set(
    (await chatRepo.ratingsGivenOnPlan(db, plan.id, user.id)).map((r) => r.rateeId),
  );
  const now = new Date();
  const candidates = isOwner
    ? plan.requests.map((r) => ({ id: r.requesterId, name: r.requester.displayName, req: r }))
    : mine
      ? [{ id: plan.ownerId, name: plan.owner.displayName, req: mine }]
      : [];
  const rateable = candidates
    .filter(
      (x) =>
        !rated.has(x.id) &&
        canRate(
          {
            raterId: user.id,
            rateeId: x.id,
            ownerId: plan.ownerId,
            requesterId: x.req.requesterId,
            status: x.req.status,
            endDate: plan.endDate,
          },
          now,
        ) === 'ok',
    )
    .map((x) => ({ id: x.id, displayName: x.name }));
  return {
    id: plan.id,
    destinationCode: plan.destinationCode,
    city: plan.city,
    startDate: day(plan.startDate),
    endDate: day(plan.endDate),
    spots: plan.spots,
    spotsLeft: Math.max(0, plan.spots - accepted),
    budgetUsd: plan.budgetUsd,
    description: plan.description,
    status: plan.status,
    hidden: !!plan.hiddenAt,
    owner: {
      id: plan.owner.id,
      displayName: plan.owner.displayName,
      memberSince: plan.owner.createdAt,
      rating: rating(plan.ownerId),
    },
    isOwner,
    myRequest: mine ? { id: mine.id, status: mine.status, message: mine.message } : null,
    joinVerdict,
    ownerContact,
    requests,
    rateable,
  };
}
