import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { safeNextPath } from '@travelapp/core';
import { getMessages, isLocale } from '@travelapp/i18n';
import { SignInForm } from '@/components/sign-in-form';
import { getAuthMethods } from '@/lib/auth/methods';
import { getIdentity } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/sign-in'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getMessages(locale);
  return pageMetadata(locale, {
    title: t.auth.title,
    description: t.auth.subtitle,
    path: '/sign-in',
    index: false,
  });
}

export default async function SignInPage({ params, searchParams }: PageProps<'/[locale]/sign-in'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const sp = await searchParams;
  const next = safeNextPath(typeof sp.next === 'string' ? sp.next : null, `/${locale}/profile`);
  if (await getIdentity()) redirect(next);

  const t = getMessages(locale);
  const methods = await getAuthMethods();

  return (
    <main id="main" className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <Link
          href={`/${locale}`}
          className="mx-auto mb-8 flex w-fit items-center gap-2.5 font-bold tracking-tight"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={36} height={36} className="size-9" />
          <span className="text-xl">TravelApp</span>
        </Link>
        <div className="rounded-group bg-surface p-6 ring-1 ring-separator sm:p-8">
          <h1 className="text-title-1 text-label">{t.auth.title}</h1>
          <p className="mt-1 mb-6 text-body text-secondary-label">
            {methods.testPassword ? t.auth.subtitleTest : t.auth.subtitle}
          </p>
          <SignInForm
            t={t.auth}
            methods={methods}
            next={next}
            initialError={sp.error === 'callback' ? 'callbackError' : undefined}
          />
        </div>
      </div>
    </main>
  );
}
