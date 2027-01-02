import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { notFound } from 'next/navigation';
import { LOCALES, getMessages, isLocale } from '@travelapp/i18n';
import { AirportFieldProvider } from '@/components/airport-field-context';
import { Analytics } from '@/components/analytics';
import { ServiceWorker } from '@/components/service-worker';
import { pageMetadata, siteUrl } from '@/lib/seo';
import '../globals.css';

/** Fallback face where there is no system UI font (SF); covers ə, ğ, ı, ş and Russian. */
const inter = Inter({
  subsets: ['latin', 'latin-ext', 'cyrillic'],
  display: 'swap',
  variable: '--font-inter',
});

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
    title: { default: t.meta.title, template: `%s · freevisly` },
    icons: { icon: '/icon.svg' },
  };
}

export const viewport: Viewport = {
  // Bar colour of the browser UI: the brand blue in light mode, the grouped background in dark.
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#0866d4' },
    { media: '(prefers-color-scheme: dark)', color: '#0b0f17' },
  ],
  colorScheme: 'light dark',
  width: 'device-width',
  initialScale: 1,
};

export default async function LocaleLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html lang={locale} className={inter.variable}>
      <body className="min-h-dvh font-sans max-md:has-[#mobile-nav]:pb-[calc(3.5rem+env(safe-area-inset-bottom))]">
        <a
          href="#main"
          className="sr-only z-50 rounded-full bg-ink-900 px-4 py-2 text-sm font-semibold text-on-fill focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          {getMessages(locale).nav.skipToContent}
        </a>
        <AirportFieldProvider locale={locale} t={getMessages(locale).airportField}>
          {children}
        </AirportFieldProvider>
        <Analytics />
        <ServiceWorker />
      </body>
    </html>
  );
}
