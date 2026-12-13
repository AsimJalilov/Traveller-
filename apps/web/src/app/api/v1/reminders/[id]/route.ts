import { NextResponse } from 'next/server';
import { getPrisma, reminderRepo } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';
import { reminderView } from '@/lib/api-views';

type Ctx = RouteContext<'/api/v1/reminders/[id]'>;

/** Pause or resume: `{ "active": false }`. */
export async function PATCH(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const body = await apiBody(req);
  if (typeof body?.active !== 'boolean') return apiError('invalid_body', 400);
  const { id } = await ctx.params;
  const db = getPrisma();
  if (!(await reminderRepo.setReminderActive(db, user.id, id, body.active)))
    return apiError('not_found', 404);
  const r = await db.reminder.findFirst({ where: { id, userId: user.id } });
  return r ? apiJson(reminderView(r)) : apiError('not_found', 404);
}

export async function DELETE(req: Request, ctx: Ctx) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const ok = await reminderRepo.deleteReminder(getPrisma(), user.id, (await ctx.params).id);
  return ok ? new NextResponse(null, { status: 204 }) : apiError('not_found', 404);
}
