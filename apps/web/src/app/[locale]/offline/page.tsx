import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { WifiOff } from 'lucide-react';
import { LOCALES, getMessages, isLocale } from '@travelapp/i18n';
import { RetryButton } from '@/components/retry-button';

/** Static page the service worker precaches and shows when a navigation fails offline. */
export const dynamic = 'force-static';

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/offline'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return { title: getMessages(locale).offline.title, robots: { index: false } };
}

export default async function OfflinePage({ params }: PageProps<'/[locale]/offline'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale).offline;
  return (
    <main id="main" className="mx-auto grid min-h-dvh max-w-md place-items-center px-6 text-center">
      <div>
        <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-brand-50 text-brand-600">
          <WifiOff className="size-8" aria-hidden />
        </span>
        <h1 className="mt-5 text-2xl font-extrabold tracking-tight">{t.title}</h1>
        <p className="mt-2 text-ink-500">{t.text}</p>
        <p className="mt-3 text-sm text-ink-600">{t.appHint}</p>
        <div className="mt-6 flex justify-center gap-3">
          <RetryButton label={t.retry} />
          <Link
            href={`/${locale}`}
            className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
          >
            {t.home}
          </Link>
        </div>
      </div>
    </main>
  );
}
