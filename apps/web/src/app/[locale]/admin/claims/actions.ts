'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  airlineContactInputSchema,
  claimStatusInputSchema,
  parseForm,
  type FieldErrors,
} from '@travelapp/core';
import { canAdminTransition, settle, type ClaimStatus } from '@travelapp/core/compensation';
import { ClaimTransitionError, airlineRepo, claimRepo, getPrisma } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser, isStaff } from '@/lib/auth/session';

export type ClaimAdminState = { errors?: FieldErrors } | null;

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

// ---------- Airline contacts ----------

export async function saveAirlineContact(
  _prev: ClaimAdminState,
  form: FormData,
): Promise<ClaimAdminState> {
  await staffOrThrow();
  const parsed = parseForm(airlineContactInputSchema, Object.fromEntries(form));
  if (!parsed.ok) return { errors: parsed.errors };
  await airlineRepo.upsertAirlineContact(getPrisma(), parsed.data);
  revalidatePath('/[locale]/admin', 'layout');
  redirect(`/${localeOf(form)}/admin/airlines?toast=saved`);
}

export async function verifyAirlineContact(form: FormData) {
  const user = await staffOrThrow();
  await airlineRepo.markAirlineContactVerified(
    getPrisma(),
    String(form.get('carrier')),
    verifierName(user),
  );
  redirect(`/${localeOf(form)}/admin/airlines?toast=verified`);
}

export async function deleteAirlineContact(form: FormData) {
  await staffOrThrow();
  await airlineRepo.deleteAirlineContact(getPrisma(), String(form.get('carrier')));
  redirect(`/${localeOf(form)}/admin/airlines?toast=deleted`);
}

// ---------- Claim status ----------

export async function updateClaimStatus(
  _prev: ClaimAdminState,
  form: FormData,
): Promise<ClaimAdminState> {
  await staffOrThrow();
  const id = String(form.get('id') ?? '');
  const from = String(form.get('from') ?? '') as ClaimStatus;
  const parsed = parseForm(claimStatusInputSchema, Object.fromEntries(form));
  if (!parsed.ok) return { errors: parsed.errors };
  const { status, note, airlineRef, received } = parsed.data;
  if (!canAdminTransition(from, status)) return { errors: { status: 'invalid' } };
  const db = getPrisma();
  const claim = await claimRepo.adminGetClaim(db, id);
  if (!claim) return { errors: { status: 'conflict' } };
  try {
    await claimRepo.adminSetStatus(db, id, from, status, {
      note,
      airlineRef,
      // The fee the passenger signed for (older claims 20%, new ones 25%).
      ...(status === 'paid' && received !== null
        ? { settlement: settle(received, claim.feePercent) }
        : {}),
    });
  } catch (e) {
    if (e instanceof ClaimTransitionError) return { errors: { status: 'conflict' } };
    throw e;
  }
  revalidatePath('/[locale]/admin/claims', 'layout');
  redirect(`/${localeOf(form)}/admin/claims/${id}?toast=saved`);
}
