import { NextResponse } from 'next/server';
import { apiError, apiJson, apiUser } from '@/lib/api';
import { planDetailView } from '@/lib/api-buddy';

export async function GET(req: Request, ctx: RouteContext<'/api/v1/buddy/plans/[id]'>) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const view = await planDetailView(user, (await ctx.params).id);
  return view ? apiJson(view) : apiError('not_found', 404);
}
