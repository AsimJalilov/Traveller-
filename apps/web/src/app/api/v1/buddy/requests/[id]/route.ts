import { NextResponse } from 'next/server';
import { JoinError, getPrisma, planRepo } from '@travelapp/db';
import { apiError, apiUser } from '@/lib/api';

/** The requester withdraws (no verification needed to leave). */
export async function DELETE(req: Request, ctx: RouteContext<'/api/v1/buddy/requests/[id]'>) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  try {
    await planRepo.cancelRequest(getPrisma(), user.id, (await ctx.params).id);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof JoinError)
      return apiError(
        error.code === 'notFound' ? 'not_found' : error.code,
        error.code === 'notFound' ? 404 : 409,
      );
    throw error;
  }
}
