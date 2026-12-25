'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Luggage } from 'lucide-react';
import { DEFAULT_LOCALE, getMessages, isLocale } from '@travelapp/i18n';

/** Another user's trip or a deleted one: "Səfər tapılmadı" + link to the list (404). */
export default function TripNotFound() {
  const params = useParams<{ locale?: string }>();
  const locale = isLocale(params.locale) ? params.locale : DEFAULT_LOCALE;
  const t = getMessages(locale).trips;
  return (
    <main id="main" className="mx-auto grid min-h-dvh max-w-md place-items-center px-6 text-center">
      <div>
        <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-brand-50 text-brand-600">
          <Luggage className="size-8" aria-hidden />
        </span>
        <h1 className="mt-5 text-2xl font-extrabold tracking-tight">{t.notFound}</h1>
        <p className="mt-2 text-ink-500">{t.notFoundText}</p>
        <Link
          href={`/${locale}/trips`}
          className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
        >
          {t.backToList}
        </Link>
      </div>
    </main>
  );
}
