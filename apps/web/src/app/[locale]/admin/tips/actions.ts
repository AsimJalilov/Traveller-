'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  TRAVEL_TIP_REPORT_REASONS,
  cityDisplay,
  cityKey,
  isTravelTipCategory,
  type TravelTipReportReason,
} from '@travelapp/core';
import { TravelTipError, getPrisma, travelTipRepo } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser, isStaff } from '@/lib/auth/session';

/** Every action re-checks permissions — never trust that the page was protected. */
async function staffOrThrow() {
  const user = await getCurrentUser();
  if (!user || !isStaff(user)) throw new Error('Forbidden');
  return user;
}

const localeOf = (form: FormData) => {
  const l = String(form.get('locale') ?? '');
  return isLocale(l) ? l : 'az';
};

const reasonOf = (form: FormData): TravelTipReportReason => {
  const r = String(form.get('reason') ?? '');
  return (TRAVEL_TIP_REPORT_REASONS as readonly string[]).includes(r)
    ? (r as TravelTipReportReason)
    : 'other';
};

const note = (form: FormData) =>
  String(form.get('note') ?? '')
    .trim()
    .slice(0, 500) || null;

/** Back to the same queue (and filters) with a toast. */
function back(form: FormData, toast: 'ok' | 'error'): never {
  const locale = localeOf(form);
  const ret = String(form.get('return') ?? '');
  const base = `/${locale}/admin/tips`;
  const safe = ret.startsWith(`${base}?`) || ret === base ? ret : base;
  const u = new URL(safe, 'https://x.invalid');
  u.searchParams.set('toast', toast);
  revalidatePath('/[locale]/admin', 'layout');
  revalidatePath('/[locale]/tips', 'layout');
  revalidatePath('/[locale]/country/[slug]', 'layout');
  redirect(`${u.pathname}${u.search}`);
}

async function run(form: FormData, fn: (id: string) => Promise<unknown>) {
  await staffOrThrow();
  const id = String(form.get('id') ?? '');
  try {
    await fn(id);
  } catch (e) {
    if (e instanceof TravelTipError) back(form, 'error');
    throw e;
  }
  back(form, 'ok');
}

export async function dismissTipAction(form: FormData) {
  await run(form, (id) => travelTipRepo.adminDismiss(getPrisma(), id, note(form)));
}
export async function hideTipAction(form: FormData) {
  await run(form, (id) => travelTipRepo.adminHide(getPrisma(), id, reasonOf(form), note(form)));
}
export async function unhideTipAction(form: FormData) {
  await run(form, (id) => travelTipRepo.adminUnhide(getPrisma(), id));
}
export async function deleteTipAdminAction(form: FormData) {
  await run(form, (id) => travelTipRepo.adminDelete(getPrisma(), id));
}
export async function fixTipAction(form: FormData) {
  await run(form, async (id) => {
    const category = String(form.get('category') ?? '');
    if (!isTravelTipCategory(category)) throw new TravelTipError('not_found');
    const raw = cityDisplay(String(form.get('city') ?? '')).slice(0, 60);
    await travelTipRepo.adminFix(getPrisma(), id, {
      category,
      city: raw || null,
      cityKey: raw ? cityKey(raw) || null : null,
    });
  });
}
export async function resolveTipReportAction(form: FormData) {
  await run(form, (id) => travelTipRepo.adminResolveReport(getPrisma(), id, note(form) ?? '—'));
}
export async function suspendTipAuthorAction(form: FormData) {
  await run(form, (userId) =>
    travelTipRepo.suspendMember(getPrisma(), userId, note(form) ?? reasonOf(form)),
  );
}
export async function liftTipAuthorAction(form: FormData) {
  await run(form, (userId) => travelTipRepo.liftSuspension(getPrisma(), userId));
}
