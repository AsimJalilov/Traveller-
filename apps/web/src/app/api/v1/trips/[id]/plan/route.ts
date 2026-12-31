import { NextResponse } from 'next/server';
import { apiError, apiJson, apiLocale, apiUser } from '@/lib/api';
import { loadPlanView, planAccess, planJson } from '@/lib/day-plan';
import { planTravelNotes } from '@/lib/transit-trip';

type Ctx = RouteContext<'/api/v1/trips/[id]/plan'>;

/**
 * Gün-gün plan of a trip with ready-made texts: days (1…N) with items in display order, Plansız,
 * caps, categories, day options and owner-only tranzit lines per day (`travelNotes`). Trip owner and companions of the trip's shared expense list;
 * 401 signed out, 404 for everyone else.
 */
export async function GET(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const { id } = await ctx.params;
  const access = await planAccess(user.id, id);
  if (!access) return apiError('not_found', 404);
  const locale = apiLocale(req, user.locale);
  const view = await loadPlanView(access, user.id, locale);
  const travelNotes = await planTravelNotes(user, id, locale, view.days, view.access === 'owner');
  return apiJson({ ...planJson(view), travelNotes });
}
