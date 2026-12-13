import { NextResponse } from 'next/server';
import { chatRepo, getPrisma, moderationRepo } from '@travelapp/db';
import { apiError, apiJson, apiUser } from '@/lib/api';

/** A member's public profile: name, since, verified, plans shared, ratings and recent reviews. */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/buddy/members/[id]'>) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const id = (await ctx.params).id;
  const db = getPrisma();
  const p = await chatRepo.memberProfile(db, id);
  // Same rule as the website: suspended and blocked (either way) members look like they don't exist.
  if (
    !p ||
    (id !== user.id &&
      (p.buddySuspension || (await moderationRepo.isBlockedEitherWay(db, user.id, id))))
  )
    return apiError('not_found', 404);
  return apiJson({
    id: p.id,
    displayName: p.displayName,
    memberSince: p.createdAt,
    verified: p.identity?.status === 'approved',
    plans: p._count.tripPlans,
    rating: p.summary,
    reviews: p.ratingsReceived.map((r) => ({
      stars: r.stars,
      comment: r.comment,
      createdAt: r.createdAt,
      raterName: r.rater.displayName,
      destinationCode: r.plan.destinationCode,
    })),
  });
}
