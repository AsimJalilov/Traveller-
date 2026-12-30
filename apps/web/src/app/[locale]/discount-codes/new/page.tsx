import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, Ban, ShieldCheck } from 'lucide-react';
import { DISCOUNT_CODE_CATEGORIES, isDiscountCodeCategory } from '@travelapp/core';
import { discountCodeRepo, getPrisma } from '@travelapp/db';
import { getMessages, isLocale } from '@travelapp/i18n';
import { DiscountCodeForm } from '@/components/discount-codes/code-form';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser } from '@/lib/auth/session';
import { discountCodesEnabled } from '@/lib/discount-codes';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/discount-codes/new'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return {
    title: getMessages(locale).discountCodes.form.title,
    robots: { index: false, follow: false },
  };
}

export default async function NewDiscountCodePage({
  params,
  searchParams,
}: PageProps<'/[locale]/discount-codes/new'>) {
  const { locale } = await params;
  if (!isLocale(locale) || !discountCodesEnabled()) notFound();
  const sp = await searchParams;
  const category =
    typeof sp.category === 'string' && isDiscountCodeCategory(sp.category) ? sp.category : null;
  const here = `/${locale}/discount-codes/new${category ? `?category=${category}` : ''}`;
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in?next=${encodeURIComponent(here)}`);
  const t = getMessages(locale);
  const tc = t.discountCodes;
  const db = getPrisma();
  const status = await discountCodeRepo.posterStatus(db, user.id);

  let body: React.ReactNode;
  if (status.suspended) {
    body = (
      <div role="alert" className="rounded-group bg-surface p-6 ring-1 ring-separator">
        <p className="flex items-start gap-2 font-semibold text-ink-900">
          <Ban aria-hidden className="mt-0.5 size-5 shrink-0 text-rose-700" />
          {tc.errors.suspended}
        </p>
      </div>
    );
  } else if (!status.phoneVerified) {
    body = (
      <div className="rounded-group bg-surface p-6 ring-1 ring-separator">
        <p className="flex items-start gap-2 font-semibold text-ink-900">
          <ShieldCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-700" />
          {tc.errors.phoneRequired}
        </p>
        <Link
          href={`/${locale}/buddy/verify?next=${encodeURIComponent(here)}`}
          className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-on-fill hover:bg-brand-700"
        >
          {tc.errors.verifyPhone}
        </Link>
      </div>
    );
  } else {
    const lists = await Promise.all(
      DISCOUNT_CODE_CATEGORIES.map(
        async (c) => [c, await discountCodeRepo.brandSuggestions(db, c)] as const,
      ),
    );
    body = (
      <>
        {status.activeCount >= 20 && (
          <p
            role="alert"
            className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-200"
          >
            {tc.errors.activeLimit}{' '}
            <Link href={`/${locale}/discount-codes/mine`} className="font-semibold underline">
              {tc.mine}
            </Link>
          </p>
        )}
        {status.postedCount < 3 && <p className="text-sm text-ink-700">{tc.mineView.premodNote}</p>}
        <DiscountCodeForm
          t={tc}
          locale={locale}
          mode="new"
          termsAccepted={status.termsAccepted}
          brands={Object.fromEntries(lists)}
          initial={{
            category,
            brand: '',
            code: '',
            validUntil: '',
            percent: '',
            conditions: '',
            kind: 'public',
          }}
        />
      </>
    );
  }

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto w-full max-w-2xl space-y-5 px-4 py-8 sm:px-6 sm:py-10">
        <Link
          href={`/${locale}/discount-codes`}
          className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {tc.title}
        </Link>
        <h1 className="text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem]">
          {tc.form.title}
        </h1>
        {body}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
