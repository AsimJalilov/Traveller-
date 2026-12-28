import { NextResponse } from 'next/server';
import { isHolidayKind } from '@travelapp/core';
import { getPrisma, holidayRepo, notificationRepo } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';

async function state(userId: string) {
  const db = getPrisma();
  const [pref, s] = await Promise.all([
    holidayRepo.getReminderPref(db, userId),
    notificationRepo.notificationStatus(db, userId),
  ]);
  return { ...pref, hasChannel: s.telegram || s.email || s.pushCount > 0 };
}

/** Holiday reminder switch (off by default) and kinds (empty = every kind). */
export async function GET(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  return apiJson(await state(user.id));
}

export async function PATCH(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const body = await apiBody(req);
  if (!body) return apiError('invalid_body', 400);
  const current = await holidayRepo.getReminderPref(getPrisma(), user.id);
  const enabled = body.enabled === undefined ? current.enabled : body.enabled;
  if (typeof enabled !== 'boolean') return apiError('enabled_invalid', 400);
  let kinds: string[] = current.kinds;
  if (body.kinds !== undefined) {
    if (!Array.isArray(body.kinds) || !body.kinds.every(isHolidayKind))
      return apiError('kind_invalid', 400);
    kinds = body.kinds as string[];
  }
  await holidayRepo.setReminderPref(getPrisma(), user.id, { enabled, kinds });
  return apiJson(await state(user.id));
}
