'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { checkReportLimits, parseForm, slotReportSchema, type FieldErrors } from '@travelapp/core';
import { WatchLimitError, checklistRepo, getPrisma, reminderRepo } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser, getViewerPassport } from '@/lib/auth/session';
import { reachableChannels } from '@/lib/notify';

/** Tick/untick one item for the signed-in user. Guests get { ok: false }. */
export async function setChecklistItem(itemId: string, checked: boolean): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user || typeof itemId !== 'string' || itemId.length > 40) return { ok: false };
  const ok = await checklistRepo.setItemChecked(getPrisma(), user.id, itemId, checked === true);
  if (ok) revalidatePath('/[locale]/visa', 'page');
  return { ok };
}

export async function resetChecklist(checklistId: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user || typeof checklistId !== 'string' || checklistId.length > 40) return { ok: false };
  await checklistRepo.resetProgress(getPrisma(), user.id, checklistId);
  revalidatePath('/[locale]/visa', 'page');
  return { ok: true };
}

// ---------- Free-slot reports (crowd-sourced; no site is ever checked automatically) ----------

function back(form: FormData, query: string) {
  const l = String(form.get('locale') ?? '');
  const locale = isLocale(l) ? l : 'az';
  const slug = String(form.get('slug') ?? '').replace(/[^a-z0-9-]/g, '');
  return `/${locale}/visa/${slug}?${query}#slots`;
}

const code = (v: FormDataEntryValue | null) => {
  const s = String(v ?? '').toUpperCase();
  return /^[A-Z]{2}$/.test(s) ? s : null;
};

export async function toggleSlotWatch(form: FormData) {
  const user = await getCurrentUser();
  const destination = code(form.get('destination'));
  if (!user || !destination) redirect(back(form, 'slots=signIn'));
  const passport = await getViewerPassport();
  const db = getPrisma();
  if (form.get('on') !== '1') {
    await reminderRepo.removeWatch(db, user.id, passport, destination);
    redirect(back(form, 'slots=unwatched'));
  }
  const reach = await reachableChannels(user.id);
  const channels = (['telegram', 'push', 'email'] as const).filter((c) => reach[c]);
  if (channels.length === 0) redirect(back(form, 'slots=needChannel'));
  try {
    await reminderRepo.setWatch(db, user.id, passport, destination, [...channels]);
  } catch (error) {
    if (error instanceof WatchLimitError) redirect(back(form, 'slots=watchLimit'));
    throw error;
  }
  redirect(back(form, 'slots=watching'));
}

export type SlotReportState = { ok?: boolean; errors?: FieldErrors } | null;

export async function reportSlot(_prev: SlotReportState, form: FormData): Promise<SlotReportState> {
  const user = await getCurrentUser();
  if (!user) return { errors: { _form: 'signIn' } };
  const passport = await getViewerPassport();
  const parsed = parseForm(slotReportSchema(), {
    passportCountryCode: passport,
    destinationCode: String(form.get('destination') ?? ''),
    slotDate: String(form.get('slotDate') ?? ''),
    slotTime: String(form.get('slotTime') ?? ''),
    centre: String(form.get('centre') ?? ''),
  });
  if (!parsed.ok) return { errors: parsed.errors };
  const db = getPrisma();
  // Only destinations with an admin-verified checklist (and its official link) can get reports.
  if (!(await checklistRepo.getChecklist(db, passport, parsed.data.destinationCode)))
    return { errors: { _form: 'invalid' } };
  const limit = checkReportLimits(
    await reminderRepo.recentReportsBy(db, user.id),
    parsed.data.destinationCode,
  );
  if (limit) return { errors: { _form: limit } };
  await reminderRepo.createReport(db, user.id, parsed.data);
  revalidatePath('/[locale]/visa/[slug]', 'page');
  return { ok: true };
}

export async function voteSlot(form: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect(back(form, 'slots=signIn'));
  const vote = form.get('vote') === 'gone' ? 'gone' : 'confirm';
  const id = String(form.get('reportId') ?? '').slice(0, 40);
  await reminderRepo.voteOnReport(getPrisma(), user.id, id, vote);
  redirect(back(form, 'slots=voted'));
}
