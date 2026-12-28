import Link from 'next/link';
import { format, type Locale, type Messages } from '@travelapp/i18n';
import { holidaysEnabled } from '@/lib/holidays';
import { legalInfo } from '@/lib/legal';

export function SiteFooter({ t, locale }: { t: Messages; locale: Locale }) {
  const { email } = legalInfo();
  return (
    <footer className="mt-10 border-t border-ink-100 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-ink-500 sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <p className="max-w-xl">{t.footer.disclaimer}</p>
        <div className="flex flex-col gap-1 sm:items-end">
          <nav aria-label={t.footer.privacy} className="flex flex-wrap gap-x-4 gap-y-1">
            {holidaysEnabled() && (
              <Link
                href={`/${locale}/holidays`}
                className="inline-flex min-h-11 items-center font-medium text-ink-700 hover:underline"
              >
                {t.footer.holidays}
              </Link>
            )}
            <Link
              href={`/${locale}/privacy`}
              className="inline-flex min-h-11 items-center font-medium text-ink-700 hover:underline"
            >
              {t.footer.privacy}
            </Link>
            {email ? (
              <a
                href={`mailto:${email}`}
                className="inline-flex min-h-11 items-center font-medium text-ink-700 hover:underline"
              >
                {t.footer.contact}
              </a>
            ) : null}
          </nav>
          <p>{format(t.footer.rights, { year: new Date().getFullYear() })}</p>
        </div>
      </div>
    </footer>
  );
}
