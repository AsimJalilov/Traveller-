import { NextResponse } from 'next/server';
import { JoinError, getPrisma, planRepo } from '@travelapp/db';
import { apiError, apiJson, apiUser } from '@/lib/api';

/** Owner closes the plan; pending requests are declined. */
export async function POST(req: Request, ctx: RouteContext<'/api/v1/buddy/plans/[id]/close'>) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  try {
    await planRepo.closePlan(getPrisma(), user.id, (await ctx.params).id);
    return apiJson({ status: 'closed' });
  } catch (error) {
    if (error instanceof JoinError) return apiError('not_found', 404);
    throw error;
  }
}
