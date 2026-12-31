import { NextResponse } from 'next/server';
import { apiError, apiJson, apiLocale, apiUser } from '@/lib/api';
import { loadPlanView, planAccess, planJson } from '@/lib/day-plan';

type Ctx = RouteContext<'/api/v1/trips/[id]/plan'>;

/**
 * Gün-gün plan of a trip with ready-made texts: days (1…N) with items in display order, Plansız,
 * caps, categories and day options. Trip owner and companions of the trip's shared expense list;
 * 401 signed out, 404 for everyone else.
 */
export async function GET(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const access = await planAccess(user.id, (await ctx.params).id);
  if (!access) return apiError('not_found', 404);
  const view = await loadPlanView(access, user.id, apiLocale(req, user.locale));
  return apiJson(planJson(view));
}
