import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { LOCALES, getMessages, isLocale } from '@travelapp/i18n';
import { Analytics } from '@/components/analytics';
import { ServiceWorker } from '@/components/service-worker';
import { pageMetadata, siteUrl } from '@/lib/seo';
import '../globals.css';

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<'/[locale]'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getMessages(locale);
  return {
    ...pageMetadata(locale, { title: t.meta.title, description: t.meta.description }),
    metadataBase: new URL(siteUrl()),
    title: { default: t.meta.title, template: `%s · TravelApp` },
    icons: { icon: '/icon.svg' },
  };
}

export const viewport: Viewport = { themeColor: '#0866d4', width: 'device-width', initialScale: 1 };

export default async function LocaleLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html lang={locale}>
      <body className="min-h-dvh font-sans max-md:has-[#mobile-nav]:pb-[calc(3.5rem+env(safe-area-inset-bottom))]">
        <a
          href="#main"
          className="sr-only z-50 rounded-full bg-ink-900 px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          {getMessages(locale).nav.skipToContent}
        </a>
        {children}
        <Analytics />
        <ServiceWorker />
      </body>
    </html>
  );
}
