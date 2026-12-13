import { NextResponse } from 'next/server';
import { parseForm } from '@travelapp/core';
import { ratingInputSchema } from '@travelapp/core/buddy';
import { ChatError, chatRepo, getPrisma } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';

/**
 * Rates a trip companion: `{ "rateeId", "stars": 1-5, "comment"? }`. Only members who travelled
 * together, after the trip and within 60 days, once. 409 codes: notMember, tooEarly, tooLate, already.
 */
export async function POST(req: Request, ctx: RouteContext<'/api/v1/buddy/plans/[id]/ratings'>) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const b = await apiBody(req);
  if (!b || typeof b.rateeId !== 'string') return apiError('invalid_body', 400);
  const parsed = parseForm(ratingInputSchema, {
    stars: String(b.stars ?? ''),
    comment: String(b.comment ?? ''),
  });
  if (!parsed.ok) return apiJson({ error: 'invalid', errors: parsed.errors }, { status: 400 });
  try {
    await chatRepo.rateMember(getPrisma(), (await ctx.params).id, user.id, b.rateeId, parsed.data);
  } catch (error) {
    if (error instanceof ChatError)
      return error.code === 'notFound' ? apiError('not_found', 404) : apiError(error.code, 409);
    throw error;
  }
  return apiJson({ ok: true }, { status: 201 });
}
