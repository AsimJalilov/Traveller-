'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { holidayPeriodInputSchema, type HolidayIssue } from '@travelapp/core';
import { getPrisma, holidayRepo } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser, isStaff } from '@/lib/auth/session';
import { clearHolidayCache } from '@/lib/holidays';

export type HolidayAdminState = {
  invalid?: boolean;
  issues?: HolidayIssue[];
  duplicate?: boolean;
} | null;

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

const verifier = (u: {
  id: string;
  displayName: string | null;
  email: string | null;
  phone: string | null;
}) => ({ userId: u.id, name: u.displayName ?? u.email ?? u.phone ?? 'admin' });

const list = (form: FormData, key: string): unknown => {
  try {
    const v: unknown = JSON.parse(String(form.get(key) ?? '[]'));
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x) : [];
  } catch {
    return [];
  }
};

function done(locale: string, toast: string, id?: string) {
  clearHolidayCache();
  revalidatePath('/[locale]/admin', 'layout');
  revalidatePath('/[locale]/holidays', 'layout');
  redirect(`/${locale}/admin/holidays${id ? `/${id}` : ''}?toast=${toast}`);
}

export async function saveHolidayPeriod(
  _prev: HolidayAdminState,
  form: FormData,
): Promise<HolidayAdminState> {
  const user = await staffOrThrow();
  const parsed = holidayPeriodInputSchema.safeParse({
    kind: form.get('kind'),
    year: form.get('year'),
    lunar: form.get('lunar') === 'on',
    nameAz: form.get('nameAz') ?? '',
    nameEn: form.get('nameEn') ?? '',
    nameRu: form.get('nameRu') ?? '',
    nameTr: form.get('nameTr') ?? '',
    holidayDates: list(form, 'holidayDates'),
    transferredRestDates: list(form, 'transferredRestDates'),
    workingSaturdays: list(form, 'workingSaturdays'),
    sourceUrls: String(form.get('sourceUrls') ?? '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean),
    adminNote: form.get('adminNote') ?? '',
  });
  if (!parsed.success) return { invalid: true };
  const id = String(form.get('id') ?? '') || null;
  const r = await holidayRepo.savePeriod(getPrisma(), parsed.data, {
    id,
    verifier: verifier(user),
  });
  if (!r.ok) return 'duplicate' in r ? { duplicate: true } : { issues: r.issues };
  done(localeOf(form), 'saved', r.id);
  return null;
}

export async function publishHolidayPeriod(form: FormData) {
  const user = await staffOrThrow();
  const id = String(form.get('id'));
  const r = await holidayRepo.publishPeriod(getPrisma(), id, verifier(user));
  done(localeOf(form), r.ok ? 'published' : 'blocked', id);
}

export async function unpublishHolidayPeriod(form: FormData) {
  await staffOrThrow();
  const id = String(form.get('id'));
  await holidayRepo.unpublishPeriod(getPrisma(), id);
  done(localeOf(form), 'unpublished', id);
}

export async function deleteHolidayPeriod(form: FormData) {
  await staffOrThrow();
  await holidayRepo.deletePeriod(getPrisma(), String(form.get('id')));
  done(localeOf(form), 'deleted');
}
