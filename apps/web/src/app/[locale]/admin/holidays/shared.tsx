import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { holidayRepo, getPrisma } from '@travelapp/db';
import { format, holidayName, type Locale, type Messages } from '@travelapp/i18n';

/** Dashboard / list notices: next year missing after 1 Dec, lunar drafts within 120 days. */
export async function HolidayNotices({ t, locale }: { t: Messages; locale: Locale }) {
  const n = await holidayRepo.adminNotices(getPrisma()).catch(() => null);
  if (!n) return null;
  const a = t.holidays.admin;
  const lines: { text: string; href: string }[] = [];
  if (n.nextYearMissing)
    lines.push({
      text: format(a.noticeNextYear, { year: n.nextYearMissing }),
      href: `/${locale}/admin/holidays?year=${n.nextYearMissing}`,
    });
  for (const p of n.lunarDrafts)
    lines.push({
      text: format(a.noticeLunar, {
        name: holidayName(locale, { az: p.nameAz, en: p.nameEn, ru: p.nameRu, tr: p.nameTr }),
      }),
      href: `/${locale}/admin/holidays/${p.id}`,
    });
  if (n.needsReview > 0)
    lines.push({
      text: format(a.noticeReview, { count: n.needsReview }),
      href: `/${locale}/admin/holidays`,
    });
  if (lines.length === 0) return null;
  return (
    <ul className="mb-5 space-y-2">
      {lines.map((l) => (
        <li key={l.text}>
          <Link
            href={l.href}
            className="flex min-h-11 items-center gap-2 rounded-xl bg-amber-50 px-4 py-2 text-sm font-medium text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100"
          >
            <AlertTriangle aria-hidden className="size-4 shrink-0" />
            {l.text}
          </Link>
        </li>
      ))}
    </ul>
  );
}
