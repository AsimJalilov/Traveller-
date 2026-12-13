import { NextResponse } from 'next/server';
import { checklistRepo, getPrisma } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';

/** Tick or untick a checklist item: `{ "checked": true }`. */
export async function PUT(req: Request, ctx: RouteContext<'/api/v1/visa/items/[itemId]'>) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const body = await apiBody(req);
  if (typeof body?.checked !== 'boolean') return apiError('invalid_body', 400);
  const ok = await checklistRepo.setItemChecked(
    getPrisma(),
    user.id,
    (await ctx.params).itemId,
    body.checked,
  );
  return ok ? apiJson({ checked: body.checked }) : apiError('not_found', 404);
}
