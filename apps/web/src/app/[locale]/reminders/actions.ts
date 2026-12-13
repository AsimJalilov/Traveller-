'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { parseForm, reminderInputSchema, type FieldErrors } from '@travelapp/core';
import {
  ReminderLimitError,
  billingRepo,
  checklistRepo,
  getPrisma,
  reminderRepo,
} from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser, getViewerPassport } from '@/lib/auth/session';
import { reachableChannels } from '@/lib/notify';

export type ReminderFormState = { errors?: FieldErrors } | null;

function localeOf(form: FormData) {
  const l = String(form.get('locale') ?? '');
  return isLocale(l) ? l : 'az';
}

async function userOrRedirect(locale: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/reminders`)}`);
  return user;
}

export async function createReminderAction(
  _prev: ReminderFormState,
  form: FormData,
): Promise<ReminderFormState> {
  const locale = localeOf(form);
  const user = await userOrRedirect(locale);
  const passport = await getViewerPassport();
  const reach = await reachableChannels(user.id);
  const parsed = parseForm(reminderInputSchema, {
    passportCountryCode: passport,
    destinationCode: String(form.get('destination') ?? ''),
    daysOfWeek: form.getAll('days').map(String),
    timeOfDay: String(form.get('time') ?? ''),
    timezone: String(form.get('timezone') ?? ''),
    // Only channels the user has connected count.
    channels: form
      .getAll('channels')
      .map(String)
      .filter(
        (c): c is 'telegram' | 'push' | 'email' => c in reach && reach[c as keyof typeof reach],
      ),
  });
  if (!parsed.ok) return { errors: parsed.errors };
  const db = getPrisma();
  if (!(await checklistRepo.getChecklist(db, passport, parsed.data.destinationCode)))
    return { errors: { destinationCode: 'destination' } };
  try {
    const plan = await billingRepo.entitlements(db, user.id);
    await reminderRepo.createReminder(db, user.id, parsed.data, new Date(), plan.maxReminders);
  } catch (error) {
    if (error instanceof ReminderLimitError) return { errors: { _form: 'limit' } };
    throw error;
  }
  revalidatePath('/[locale]/reminders', 'page');
  redirect(`/${locale}/reminders?toast=created`);
}

export async function toggleReminderAction(form: FormData) {
  const locale = localeOf(form);
  const user = await userOrRedirect(locale);
  const active = form.get('active') === '1';
  await reminderRepo.setReminderActive(getPrisma(), user.id, String(form.get('id') ?? ''), active);
  redirect(`/${locale}/reminders?toast=${active ? 'resumed' : 'paused'}`);
}

export async function deleteReminderAction(form: FormData) {
  const locale = localeOf(form);
  const user = await userOrRedirect(locale);
  await reminderRepo.deleteReminder(getPrisma(), user.id, String(form.get('id') ?? ''));
  redirect(`/${locale}/reminders?toast=deleted`);
}

export async function unwatchAction(form: FormData) {
  const locale = localeOf(form);
  const user = await userOrRedirect(locale);
  const p = String(form.get('passport') ?? '').toUpperCase();
  const d = String(form.get('destination') ?? '').toUpperCase();
  await reminderRepo.removeWatch(getPrisma(), user.id, p, d);
  redirect(`/${locale}/reminders?toast=unwatched`);
}
