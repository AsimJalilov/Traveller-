import Link from 'next/link';
import { format, type Locale, type Messages } from '@travelapp/i18n';
import { legalInfo } from '@/lib/legal';
import { guideLinks } from '@/lib/nav';
import { navFlags } from '@/lib/nav-flags';

const footLink =
  'inline-flex min-h-11 items-center text-subhead text-ink-700 hover:text-label hover:underline';

/**
 * Footer on every page: the Bələdçilər links (crawlable links to every feature without a tab),
 * privacy and contact.
 */
export function SiteFooter({ t, locale }: { t: Messages; locale: Locale }) {
  const { email } = legalInfo();
  const guides = guideLinks(`/${locale}`, t, navFlags());
  return (
    <footer className="mt-10 border-t border-separator bg-surface">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 text-subhead text-secondary-label sm:px-6 md:grid-cols-[1fr_auto]">
        <nav aria-labelledby="footer-guides">
          <h2 id="footer-guides" className="text-footnote font-semibold text-label uppercase">
            {t.nav.hub.guides}
          </h2>
          <ul className="mt-1 grid grid-cols-2 gap-x-6 sm:grid-cols-3 lg:grid-cols-4">
            {guides.map((g) => (
              <li key={g.key}>
                <Link href={g.href} className={footLink}>
                  {g.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex flex-col gap-1 md:items-end">
          <nav aria-label={t.footer.privacy} className="flex flex-wrap gap-x-4">
            <Link href={`/${locale}/privacy`} className={footLink}>
              {t.footer.privacy}
            </Link>
            {email ? (
              <a href={`mailto:${email}`} className={footLink}>
                {t.footer.contact}
              </a>
            ) : null}
          </nav>
          <p className="text-footnote">
            {format(t.footer.rights, { year: new Date().getFullYear() })}
          </p>
        </div>
        <p className="max-w-xl text-footnote md:col-span-2">{t.footer.disclaimer}</p>
      </div>
    </footer>
  );
}
