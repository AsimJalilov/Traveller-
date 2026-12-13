import { NextResponse } from 'next/server';
import { REQUEST_LIMITS, parseForm } from '@travelapp/core';
import { tripPlanInputSchema } from '@travelapp/core/buddy';
import { PlanLimitError, getPrisma, moderationRepo, planRepo } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';
import { planCardView, requireReadyMember } from '@/lib/api-buddy';
import { withinLimit } from '@/lib/rate-limit';

/** Open plans (members only), without plans of blocked members. `?destination=GE&month=2027-05&page=1` */
export async function GET(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const q = new URL(req.url).searchParams;
  const db = getPrisma();
  const hideOwners = await moderationRepo.blockedEitherWay(db, user.id);
  const destination = q.get('destination')?.toUpperCase();
  const r = await planRepo.listPlans(db, {
    hideOwners,
    destination: destination && /^[A-Z]{2}$/.test(destination) ? destination : undefined,
    month: q.get('month') ?? undefined,
    page: Number(q.get('page')) || 1,
  });
  const destinations = await planRepo.planDestinations(db);
  return apiJson({
    items: r.items.map(planCardView),
    page: r.page,
    pages: r.pages,
    total: r.total,
    destinations,
  });
}

/** Share a plan: `{ destinationCode, city?, startDate, endDate, spots, budgetUsd?, description }`. */
export async function POST(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const notReady = await requireReadyMember(user);
  if (notReady) return notReady;
  const b = await apiBody(req);
  if (!b) return apiError('invalid_body', 400);
  const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));
  const parsed = parseForm(tripPlanInputSchema(new Date()), {
    destinationCode: str(b.destinationCode),
    city: str(b.city),
    startDate: str(b.startDate),
    endDate: str(b.endDate),
    spots: str(b.spots),
    budgetUsd: str(b.budgetUsd),
    description: str(b.description),
  });
  if (!parsed.ok) return apiJson({ error: 'invalid', errors: parsed.errors }, { status: 400 });
  const db = getPrisma();
  if (!(await db.country.findUnique({ where: { code: parsed.data.destinationCode } })))
    return apiJson(
      { error: 'invalid', errors: { destinationCode: 'destination' } },
      { status: 400 },
    );
  if (!(await withinLimit(REQUEST_LIMITS.planCreate, user.id))) return apiError('limit', 409);
  try {
    const plan = await planRepo.createPlan(db, user.id, parsed.data);
    return apiJson({ id: plan.id }, { status: 201 });
  } catch (error) {
    if (error instanceof PlanLimitError) return apiError('limit', 409);
    throw error;
  }
}
