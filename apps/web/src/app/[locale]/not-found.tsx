'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Compass } from 'lucide-react';
import { DEFAULT_LOCALE, getMessages, isLocale } from '@travelapp/i18n';

/** Localized 404 for everything under /[locale] (notFound() calls and unknown paths). */
export default function LocaleNotFound() {
  const params = useParams<{ locale?: string }>();
  const locale = isLocale(params.locale) ? params.locale : DEFAULT_LOCALE;
  const t = getMessages(locale).notFound;
  return (
    <main id="main" className="mx-auto grid min-h-dvh max-w-md place-items-center px-6 text-center">
      <div>
        <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-brand-50 text-brand-600">
          <Compass className="size-8" aria-hidden />
        </span>
        <h1 className="mt-5 text-2xl font-extrabold tracking-tight">{t.title}</h1>
        <p className="mt-2 text-ink-500">{t.text}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href={`/${locale}`}
            className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            {t.home}
          </Link>
          <Link
            href={`/${locale}/search`}
            className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
          >
            {t.search}
          </Link>
        </div>
      </div>
    </main>
  );
}
