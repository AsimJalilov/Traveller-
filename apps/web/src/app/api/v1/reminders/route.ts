import { NextResponse } from 'next/server';
import { REMINDER_TIMEZONES, parseForm, reminderInputSchema } from '@travelapp/core';
import {
  ReminderLimitError,
  billingRepo,
  checklistRepo,
  getPrisma,
  reminderRepo,
} from '@travelapp/db';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';
import { reminderView } from '@/lib/api-views';
import { reachableChannels } from '@/lib/notify';

export async function GET(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const db = getPrisma();
  const [list, reach, plan] = await Promise.all([
    reminderRepo.listReminders(db, user.id),
    reachableChannels(user.id),
    billingRepo.entitlements(db, user.id),
  ]);
  return apiJson({
    items: list.map(reminderView),
    channels: reach,
    timezones: REMINDER_TIMEZONES,
    maxReminders: plan.maxReminders,
  });
}

/** `{ destinationCode, daysOfWeek: [1..5], timeOfDay: "08:55", timezone, channels }` — the user's passport is used. */
export async function POST(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const body = await apiBody(req);
  if (!body) return apiError('invalid_body', 400);
  const passport = user.passports[0]?.countryCode ?? 'AZ';
  const reach = await reachableChannels(user.id);
  const parsed = parseForm(reminderInputSchema, {
    passportCountryCode: passport,
    destinationCode: body.destinationCode,
    daysOfWeek: Array.isArray(body.daysOfWeek) ? body.daysOfWeek : [],
    timeOfDay: body.timeOfDay,
    timezone: body.timezone,
    channels: (Array.isArray(body.channels) ? body.channels : []).filter(
      (c): c is 'telegram' | 'push' | 'email' =>
        typeof c === 'string' && c in reach && reach[c as keyof typeof reach],
    ),
  });
  if (!parsed.ok) return apiJson({ error: 'invalid', errors: parsed.errors }, { status: 400 });
  const db = getPrisma();
  if (!(await checklistRepo.getChecklist(db, passport, parsed.data.destinationCode)))
    return apiJson(
      { error: 'invalid', errors: { destinationCode: 'destination' } },
      { status: 400 },
    );
  try {
    const plan = await billingRepo.entitlements(db, user.id);
    const r = await reminderRepo.createReminder(
      db,
      user.id,
      parsed.data,
      new Date(),
      plan.maxReminders,
    );
    return apiJson(reminderView(r), { status: 201 });
  } catch (error) {
    if (error instanceof ReminderLimitError) return apiError('limit', 409);
    throw error;
  }
}
