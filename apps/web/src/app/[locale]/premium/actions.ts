'use server';
import { redirect } from 'next/navigation';
import { REQUEST_LIMITS } from '@travelapp/core';
import {
  BILLING_PERIODS,
  MockPaymentProvider,
  createPaymentProvider,
  enabledPaymentProviders,
  isPremiumActive,
  type BillingPeriod,
  type PaymentProviderName,
} from '@travelapp/core/billing';
import { billingRepo, getPrisma } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser } from '@/lib/auth/session';
import { withinLimit } from '@/lib/rate-limit';
import { siteUrl } from '@/lib/seo';

const localeOf = (form: FormData) => {
  const l = String(form.get('locale') ?? '');
  return isLocale(l) ? l : 'az';
};

async function signedIn(locale: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/premium`)}`);
  return user;
}

const back = (locale: string, q: string) => redirect(`/${locale}/premium?${q}`);

export async function checkoutAction(form: FormData) {
  const locale = localeOf(form);
  const user = await signedIn(locale);
  const period = String(form.get('period')) as BillingPeriod;
  const provider = String(form.get('provider')) as PaymentProviderName;
  if (!BILLING_PERIODS.includes(period) || !enabledPaymentProviders().includes(provider))
    back(locale, 'error=unavailable');
  const db = getPrisma();
  const sub = await billingRepo.getSubscription(db, user.id);
  if (isPremiumActive(sub) && !sub?.cancelAtPeriodEnd) back(locale, 'error=already');
  if (!(await withinLimit(REQUEST_LIMITS.checkout, user.id))) back(locale, 'error=failed');
  let url: string;
  try {
    const p = createPaymentProvider(provider);
    const base = `${siteUrl()}/${locale}/premium`;
    url = (
      await p.createCheckout({
        userId: user.id,
        email: user.email,
        period,
        locale,
        successUrl: `${base}?toast=pending`,
        cancelUrl: `${base}?toast=checkoutCanceled`,
      })
    ).url;
  } catch (e) {
    console.error('[premium] checkout failed', (e as Error).message);
    return back(locale, 'error=failed');
  }
  redirect(url);
}

/** Completes a test checkout. Only the user who started it can complete it. */
export async function completeTestCheckoutAction(form: FormData) {
  const locale = localeOf(form);
  const user = await signedIn(locale);
  if (!enabledPaymentProviders().includes('mock')) back(locale, 'error=unavailable');
  const provider = createPaymentProvider('mock') as MockPaymentProvider;
  const event = provider.completedEvent(String(form.get('t') ?? ''));
  if (!event || event.userId !== user.id) back(locale, 'error=failed');
  else await billingRepo.applyEvent(getPrisma(), 'mock', event);
  back(locale, 'toast=success');
}

async function changeRenewal(form: FormData, cancel: boolean) {
  const locale = localeOf(form);
  const user = await signedIn(locale);
  const db = getPrisma();
  const sub = await billingRepo.getSubscription(db, user.id);
  if (!sub || !isPremiumActive(sub)) back(locale, 'error=failed');
  else {
    try {
      const p = createPaymentProvider(sub.provider as PaymentProviderName);
      await (cancel ? p.cancelAtPeriodEnd(sub.externalId) : p.resume(sub.externalId));
    } catch (e) {
      console.error('[premium] renewal change failed', (e as Error).message);
      return back(locale, 'error=failed');
    }
    // The provider's webhook confirms this too; recording it now keeps the page in step.
    await billingRepo.setCancelAtPeriodEnd(db, user.id, cancel);
  }
  back(locale, `toast=${cancel ? 'canceled' : 'resumed'}`);
}

export async function cancelRenewalAction(form: FormData) {
  await changeRenewal(form, true);
}
export async function resumeRenewalAction(form: FormData) {
  await changeRenewal(form, false);
}
