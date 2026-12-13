import { NextResponse } from 'next/server';
import { REQUEST_LIMITS, parseForm } from '@travelapp/core';
import { joinRequestInputSchema } from '@travelapp/core/buddy';
import { JoinError, getPrisma, planRepo } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';
import { requireReadyMember } from '@/lib/api-buddy';
import { withinLimit } from '@/lib/rate-limit';

/** Ask to join: `{ "message": "..." }` (10–500 characters). */
export async function POST(req: Request, ctx: RouteContext<'/api/v1/buddy/plans/[id]/requests'>) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const notReady = await requireReadyMember(user);
  if (notReady) return notReady;
  const b = await apiBody(req);
  const parsed = parseForm(joinRequestInputSchema, { message: String(b?.message ?? '') });
  if (!parsed.ok) return apiJson({ error: 'invalid', errors: parsed.errors }, { status: 400 });
  if (!(await withinLimit(REQUEST_LIMITS.joinRequest, user.id))) return apiError('limit', 409);
  try {
    const r = await planRepo.requestToJoin(
      getPrisma(),
      (await ctx.params).id,
      user.id,
      parsed.data.message,
    );
    return apiJson({ id: r.id, status: r.status }, { status: 201 });
  } catch (error) {
    if (error instanceof JoinError)
      return apiError(
        error.code === 'notFound' ? 'not_found' : error.code,
        error.code === 'notFound' ? 404 : 409,
      );
    throw error;
  }
}
