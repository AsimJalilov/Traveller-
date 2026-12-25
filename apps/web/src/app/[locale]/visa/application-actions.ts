'use server';
import { revalidatePath } from 'next/cache';
import { getCurrentUser, getViewerPassport } from '@/lib/auth/session';
import {
  changeApplication,
  createWeeklyReminder,
  removeApplication,
  startApplication,
  type ApplicationResult,
} from '@/lib/visa-applications';

const refresh = () => revalidatePath('/[locale]/visa', 'layout');

/** Tracker card: start tracking one destination's application (signed-in only). */
export async function startApplicationAction(destinationCode: string): Promise<ApplicationResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'invalid' };
  const r = await startApplication(user.id, await getViewerPassport(), {
    destinationCode,
    visaKind: 'tourist',
  });
  if (r.ok) refresh();
  return r;
}

export async function updateApplicationAction(
  id: string,
  changes: Record<string, unknown>,
): Promise<ApplicationResult> {
  const user = await getCurrentUser();
  if (!user || typeof id !== 'string' || id.length > 40) return { ok: false, error: 'invalid' };
  const r = await changeApplication(user.id, id, changes);
  if (r.ok) refresh();
  return r;
}

export async function deleteApplicationAction(id: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user || typeof id !== 'string' || id.length > 40) return { ok: false };
  const ok = await removeApplication(user.id, id);
  if (ok) refresh();
  return { ok };
}

export async function weeklyReminderAction(destinationCode: string) {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: 'invalid' as const };
  const code = String(destinationCode).toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return { ok: false as const, error: 'invalid' as const };
  const r = await createWeeklyReminder(user.id, await getViewerPassport(), code);
  if (r.ok) revalidatePath('/[locale]/reminders', 'page');
  return r;
}
