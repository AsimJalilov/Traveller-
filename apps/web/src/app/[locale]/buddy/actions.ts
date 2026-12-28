'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { REQUEST_LIMITS } from '@travelapp/core';
import { normalizePhone } from '@travelapp/core/buddy';
import { PhoneTakenError, buddyRepo, getPrisma } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { discountNextPath } from '@/lib/discount-codes';
import { tipsNextPath } from '@/lib/travel-tips';
import { getCurrentUser } from '@/lib/auth/session';
import { kycProvider, phoneVerifier, recordKycDecision } from '@/lib/buddy';
import { withinLimit } from '@/lib/rate-limit';

export type PhoneState = { step: 'phone' | 'code'; phone?: string; error?: string } | null;

const localeOf = (form: FormData) => {
  const l = String(form.get('locale') ?? '');
  return isLocale(l) ? l : 'az';
};

async function userOrRedirect(locale: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/buddy/verify`)}`);
  return user;
}

/** Step 1 sends the SMS code; step 2 checks it and saves the phone. */
export async function phoneAction(_prev: PhoneState, form: FormData): Promise<PhoneState> {
  const locale = localeOf(form);
  const user = await userOrRedirect(locale);
  const verifier = phoneVerifier();
  if (!verifier) return { step: 'phone', error: 'unavailable' };
  const phone = normalizePhone(String(form.get('phone') ?? ''));
  if (!phone) return { step: 'phone', error: 'phone' };

  if (form.get('intent') === 'send') {
    if (await buddyRepo.isPhoneTaken(getPrisma(), user.id, phone))
      return { step: 'phone', phone, error: 'taken' };
    if (!(await withinLimit(REQUEST_LIMITS.phoneCodeSend, user.id)))
      return { step: 'phone', phone, error: 'tooMany' };
    try {
      await verifier.send(phone);
    } catch {
      return { step: 'phone', phone, error: 'generic' };
    }
    return { step: 'code', phone };
  }

  if (!(await withinLimit(REQUEST_LIMITS.phoneCodeCheck, user.id)))
    return { step: 'code', phone, error: 'tooMany' };
  const code = String(form.get('code') ?? '').replace(/\D/g, '');
  if (code.length !== 6 || !(await verifier.check(phone, code)))
    return { step: 'code', phone, error: 'code' };
  try {
    await buddyRepo.setVerifiedPhone(getPrisma(), user.id, phone);
  } catch (e) {
    if (e instanceof PhoneTakenError) return { step: 'phone', phone, error: 'taken' };
    throw e;
  }
  revalidatePath('/[locale]/buddy/verify', 'page');
  const next = discountNextPath(locale, form.get('next')) ?? tipsNextPath(locale, form.get('next'));
  redirect(`/${locale}/buddy/verify?toast=phone${next ? `&next=${encodeURIComponent(next)}` : ''}`);
}

/** Opens a KYC session at the provider and sends the user there. */
export async function startIdentityAction(form: FormData) {
  const locale = localeOf(form);
  const user = await userOrRedirect(locale);
  const provider = kycProvider();
  const facts = await buddyRepo.trustFacts(getPrisma(), user.id);
  if (!provider || !facts.phoneVerified) redirect(`/${locale}/buddy/verify`);
  if (!(await withinLimit(REQUEST_LIMITS.kycStart, user.id)))
    redirect(`/${locale}/buddy/verify?error=tooMany`);
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const session = await provider.startSession({
    userId: user.id,
    locale,
    returnUrl: `${siteUrl}/${locale}/buddy/verify?toast=returned`,
  });
  await buddyRepo.startIdentity(getPrisma(), user.id, provider.name, session.sessionId);
  redirect(session.url);
}

/** Development only: the mock provider's decision page. */
export async function mockKycDecisionAction(form: FormData) {
  const locale = localeOf(form);
  const user = await userOrRedirect(locale);
  if (kycProvider()?.name !== 'mock') redirect(`/${locale}/buddy/verify`);
  const sessionId = String(form.get('session') ?? '');
  const session = await buddyRepo.getIdentitySession(getPrisma(), sessionId);
  // Only the session's own user can decide it, even in development.
  if (!session || session.userId !== user.id) redirect(`/${locale}/buddy/verify`);
  const outcome = String(form.get('outcome') ?? '');
  const year = new Date().getUTCFullYear();
  const decision =
    outcome === 'adult'
      ? { status: 'approved' as const, dateOfBirth: `${year - 30}-01-01` }
      : outcome === 'minor'
        ? { status: 'approved' as const, dateOfBirth: `${year - 16}-01-01` }
        : outcome === 'resubmit'
          ? { status: 'resubmission' as const, dateOfBirth: null }
          : { status: 'declined' as const, dateOfBirth: null };
  await recordKycDecision({ sessionId, ...decision });
  redirect(`/${locale}/buddy/verify?toast=identity`);
}
