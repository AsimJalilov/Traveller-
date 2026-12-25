import 'server-only';
import {
  WEEKLY_APPOINTMENT_REMINDER,
  appointmentDateInRange,
  applicationCreateSchema,
  applicationUpdateSchema,
  reminderInputSchema,
} from '@travelapp/core';
import {
  ApplicationLimitError,
  ReminderLimitError,
  billingRepo,
  getPrisma,
  reminderRepo,
  visaApplicationRepo,
} from '@travelapp/db';
import { reachableChannels } from './notify';
import { applicationView, type ApplicationView } from './visa-guide';

const today = () => new Date().toISOString().slice(0, 10);

export type ApplicationResult =
  | { ok: true; application: ApplicationView; existing?: boolean }
  | { ok: false; error: 'invalid' | 'not_found' | 'limit' | 'country' };

/** Starts tracking (same destination + kind while active returns the existing one). */
export async function startApplication(
  userId: string,
  passport: string,
  body: unknown,
): Promise<ApplicationResult> {
  const parsed = applicationCreateSchema.safeParse(body);
  if (!parsed.success) return { ok: false, error: 'invalid' };
  const db = getPrisma();
  if (!(await db.country.findUnique({ where: { code: parsed.data.destinationCode } })))
    return { ok: false, error: 'country' };
  try {
    const r = await visaApplicationRepo.createApplication(db, userId, passport, parsed.data);
    return { ok: true, application: applicationView(r.application), existing: r.existing };
  } catch (error) {
    if (error instanceof ApplicationLimitError) return { ok: false, error: 'limit' };
    throw error;
  }
}

export async function changeApplication(
  userId: string,
  id: string,
  body: unknown,
): Promise<ApplicationResult> {
  const parsed = applicationUpdateSchema.safeParse(body);
  if (!parsed.success) return { ok: false, error: 'invalid' };
  const day = parsed.data.appointmentDate;
  if (day && !appointmentDateInRange(day, today())) return { ok: false, error: 'invalid' };
  try {
    const a = await visaApplicationRepo.updateApplication(getPrisma(), userId, id, parsed.data);
    return a ? { ok: true, application: applicationView(a) } : { ok: false, error: 'not_found' };
  } catch (error) {
    if (error instanceof ApplicationLimitError) return { ok: false, error: 'limit' };
    throw error;
  }
}

export function removeApplication(userId: string, id: string) {
  return visaApplicationRepo.deleteApplication(getPrisma(), userId, id);
}

/**
 * "Check appointments weekly": an ordinary Reminder (Monday 09:00 Asia/Baku, the user's
 * connected channels) that counts toward the plan's reminder limit.
 */
export async function createWeeklyReminder(
  userId: string,
  passport: string,
  destinationCode: string,
): Promise<{ ok: true } | { ok: false; error: 'invalid' | 'limit' | 'needChannel' }> {
  const reach = await reachableChannels(userId);
  const channels = (['telegram', 'push', 'email'] as const).filter((c) => reach[c]);
  if (channels.length === 0) return { ok: false, error: 'needChannel' };
  const parsed = reminderInputSchema.safeParse({
    passportCountryCode: passport,
    destinationCode,
    ...WEEKLY_APPOINTMENT_REMINDER,
    daysOfWeek: [...WEEKLY_APPOINTMENT_REMINDER.daysOfWeek],
    channels,
  });
  if (!parsed.success) return { ok: false, error: 'invalid' };
  const db = getPrisma();
  try {
    const plan = await billingRepo.entitlements(db, userId);
    await reminderRepo.createReminder(db, userId, parsed.data, new Date(), plan.maxReminders);
    return { ok: true };
  } catch (error) {
    if (error instanceof ReminderLimitError) return { ok: false, error: 'limit' };
    throw error;
  }
}

export async function listApplicationViews(userId: string) {
  const rows = await visaApplicationRepo.listApplications(getPrisma(), userId);
  return rows.map(applicationView);
}
