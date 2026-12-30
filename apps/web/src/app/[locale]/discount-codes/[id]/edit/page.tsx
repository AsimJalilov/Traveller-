import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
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
}: PageProps<'/[locale]/discount-codes/[id]/edit'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return {
    title: getMessages(locale).discountCodes.form.editTitle,
    robots: { index: false, follow: false },
  };
}

export default async function EditDiscountCodePage({
  params,
}: PageProps<'/[locale]/discount-codes/[id]/edit'>) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !discountCodesEnabled()) notFound();
  const here = `/${locale}/discount-codes/${id}/edit`;
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in?next=${encodeURIComponent(here)}`);
  const code = await discountCodeRepo.getCode(getPrisma(), id, { userId: user.id });
  if (
    !code ||
    !code.isOwner ||
    !code.owner ||
    (code.status !== 'pending' && code.status !== 'published')
  )
    notFound();
  const t = getMessages(locale);
  const tc = t.discountCodes;
  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto w-full max-w-2xl space-y-5 px-4 py-8 sm:px-6 sm:py-10">
        <Link
          href={`/${locale}/discount-codes/${id}`}
          className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {code.brand}
        </Link>
        <h1 className="text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem]">
          {tc.form.editTitle}
        </h1>
        <DiscountCodeForm
          t={tc}
          locale={locale}
          mode="edit"
          termsAccepted
          brands={{}}
          initial={{
            id,
            category: code.category,
            brand: code.brand,
            code: code.code ?? '',
            validUntil: code.validUntil,
            percent: String(code.percent),
            conditions: code.conditions,
            kind: code.kind,
            locked: code.owner.revealedEver,
          }}
        />
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
