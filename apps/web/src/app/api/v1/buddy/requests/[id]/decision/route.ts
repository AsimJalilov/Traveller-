import { NextResponse } from 'next/server';
import { JoinError, getPrisma, planRepo } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';
import { requireReadyMember } from '@/lib/api-buddy';

/** Plan owner accepts or declines: `{ "accept": true }`. */
export async function POST(
  req: Request,
  ctx: RouteContext<'/api/v1/buddy/requests/[id]/decision'>,
) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const notReady = await requireReadyMember(user);
  if (notReady) return notReady;
  const b = await apiBody(req);
  if (typeof b?.accept !== 'boolean') return apiError('invalid_body', 400);
  try {
    const planId = await planRepo.decideRequest(
      getPrisma(),
      user.id,
      (await ctx.params).id,
      b.accept,
    );
    return apiJson({ planId, status: b.accept ? 'accepted' : 'declined' });
  } catch (error) {
    if (error instanceof JoinError)
      return apiError(
        error.code === 'notFound' ? 'not_found' : error.code,
        error.code === 'notFound' ? 404 : 409,
      );
    throw error;
  }
}
