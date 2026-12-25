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
    <main id="main" className="relative grid min-h-dvh place-items-center px-4 py-10">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-32 left-1/2 h-[30rem] w-[50rem] -translate-x-1/2 rounded-full bg-gradient-to-br from-brand-100 via-sky-50 to-amber-50 blur-3xl" />
      </div>
      <div className="w-full max-w-md">
        <Link
          href={`/${locale}`}
          className="mx-auto mb-8 flex w-fit items-center gap-2.5 font-bold tracking-tight"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={36} height={36} className="size-9" />
          <span className="text-xl">TravelApp</span>
        </Link>
        <div className="rounded-[1.75rem] bg-white p-6 shadow-lift ring-1 ring-ink-100 sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight">{t.auth.title}</h1>
          <p className="mt-1.5 mb-6 text-ink-500">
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
