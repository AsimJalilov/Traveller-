'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { insuranceRequirementInputSchema, parseForm, type FieldErrors } from '@travelapp/core';
import { getPrisma, insuranceRepo } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser, isStaff } from '@/lib/auth/session';

export type InsuranceAdminState = { errors?: FieldErrors } | null;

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

const verifierName = (u: {
  displayName: string | null;
  email: string | null;
  phone: string | null;
}) => u.displayName ?? u.email ?? u.phone ?? 'admin';

export async function saveInsuranceRequirement(
  _prev: InsuranceAdminState,
  form: FormData,
): Promise<InsuranceAdminState> {
  await staffOrThrow();
  const raw = Object.fromEntries(form);
  // Checkboxes send one value each; the schema takes them joined.
  raw.appliesTo = form.getAll('appliesTo').map(String).join(',');
  const parsed = parseForm(insuranceRequirementInputSchema, raw);
  if (!parsed.ok) return { errors: parsed.errors };
  await insuranceRepo.upsertRequirement(getPrisma(), parsed.data);
  revalidatePath('/[locale]/admin', 'layout');
  redirect(`/${localeOf(form)}/admin/insurance?toast=saved`);
}

export async function verifyInsuranceRequirement(form: FormData) {
  const user = await staffOrThrow();
  await insuranceRepo.markRequirementVerified(
    getPrisma(),
    String(form.get('code')),
    verifierName(user),
  );
  redirect(`/${localeOf(form)}/admin/insurance?toast=verified`);
}

export async function deleteInsuranceRequirement(form: FormData) {
  await staffOrThrow();
  await insuranceRepo.deleteRequirement(getPrisma(), String(form.get('code')));
  redirect(`/${localeOf(form)}/admin/insurance?toast=deleted`);
}
