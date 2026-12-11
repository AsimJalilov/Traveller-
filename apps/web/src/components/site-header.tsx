import Link from 'next/link';
import type { Locale, Messages } from '@travelapp/i18n';
import { LocaleSwitcher } from './locale-switcher';

export function SiteHeader({ locale, t }: { locale: Locale; t: Messages }) {
  return (
    <header className="sticky top-0 z-30 border-b border-ink-100/80 bg-white/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href={`/${locale}`} className="flex items-center gap-2.5 font-bold tracking-tight">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={32} height={32} className="size-8" />
          <span className="text-lg">TravelApp</span>
        </Link>

        <nav className="hidden items-center gap-1 text-sm font-medium text-ink-500 md:flex">
          <a
            href="#destinations"
            className="rounded-full px-3 py-2 hover:bg-ink-100 hover:text-ink-900"
          >
            {t.nav.map}
          </a>
          <a
            href="#features"
            className="rounded-full px-3 py-2 hover:bg-ink-100 hover:text-ink-900"
          >
            {t.nav.search}
          </a>
          <a
            href="#features"
            className="rounded-full px-3 py-2 hover:bg-ink-100 hover:text-ink-900"
          >
            {t.nav.visaHelper}
          </a>
        </nav>

        <div className="flex items-center gap-1">
          <LocaleSwitcher current={locale} label={t.nav.language} />
          <button
            type="button"
            disabled
            title={t.hero.ctaSoon}
            className="rounded-full bg-ink-900 px-4 py-2 text-sm font-semibold text-white transition enabled:hover:bg-ink-700 disabled:opacity-60"
          >
            {t.nav.signIn}
          </button>
        </div>
      </div>
    </header>
  );
}
