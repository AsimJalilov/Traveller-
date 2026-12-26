'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { parseForm, passportRuleInputSchema, type FieldErrors } from '@travelapp/core';
import { DuplicatePassportRuleError, getPrisma, passportRepo } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser, isStaff } from '@/lib/auth/session';

export type PassportRuleAdminState = { errors?: FieldErrors } | null;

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

export async function savePassportRule(
  _prev: PassportRuleAdminState,
  form: FormData,
): Promise<PassportRuleAdminState> {
  const user = await staffOrThrow();
  const parsed = parseForm(passportRuleInputSchema, Object.fromEntries(form));
  if (!parsed.ok) return { errors: parsed.errors };
  if (parsed.data.passportCountryCode === parsed.data.destinationCode)
    return { errors: { destinationCode: 'sameCountry' } };
  const id = String(form.get('id') ?? '') || null;
  try {
    await passportRepo.saveRule(getPrisma(), parsed.data, { id, verifierUserId: user.id });
  } catch (e) {
    if (e instanceof DuplicatePassportRuleError)
      return { errors: { destinationCode: 'duplicate' } };
    throw e;
  }
  revalidatePath('/[locale]/admin', 'layout');
  redirect(`/${localeOf(form)}/admin/passport-rules?toast=saved`);
}

export async function verifyPassportRule(form: FormData) {
  const user = await staffOrThrow();
  await passportRepo.verifyRule(getPrisma(), String(form.get('id')), {
    name: verifierName(user),
    userId: user.id,
  });
  redirect(`/${localeOf(form)}/admin/passport-rules?toast=verified`);
}

export async function deletePassportRule(form: FormData) {
  await staffOrThrow();
  await passportRepo.deleteRule(getPrisma(), String(form.get('id')));
  redirect(`/${localeOf(form)}/admin/passport-rules?toast=deleted`);
}
