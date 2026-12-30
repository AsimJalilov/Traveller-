import Link from 'next/link';
import { AlertTriangle, Bot, Moon, Pencil, Plus } from 'lucide-react';
import { HOLIDAY_DRAFT_VERIFIER } from '@travelapp/core';
import { getPrisma, holidayRepo } from '@travelapp/db';
import { format, getMessages, holidayRange, type Locale } from '@travelapp/i18n';
import { PageTitle, PrimaryLink, Toast } from '@/components/admin/ui';
import { HolidayNotices } from './shared';

export const dynamic = 'force-dynamic';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const pill =
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1';

/** Admin: holiday periods by year (drafts are hidden from users until published). */
export default async function AdminHolidaysPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/holidays'>) {
  const locale = (await params).locale as Locale;
  const sp = await searchParams;
  const m = getMessages(locale);
  const h = m.holidays;
  const a = h.admin;
  const db = getPrisma();
  const years = await holidayRepo.periodYears(db);
  const yearRaw = Number(typeof sp.year === 'string' ? sp.year : NaN);
  const year = Number.isInteger(yearRaw) ? yearRaw : undefined;
  const rows = await holidayRepo.listPeriods(db, year);

  return (
    <>
      <PageTitle
        title={a.title}
        action={
          <PrimaryLink href={`/${locale}/admin/holidays/new`}>
            <Plus className="size-4" aria-hidden /> {a.new}
          </PrimaryLink>
        }
      />
      <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={a.toast} />
      <HolidayNotices t={m} locale={locale} />
      <p className="mb-4 max-w-3xl text-sm text-ink-500">{a.intro}</p>

      <form className="mb-5 flex flex-wrap items-end gap-2">
        <label className="text-sm font-medium text-ink-700">
          {a.yearFilter}
          <select
            name="year"
            defaultValue={year ?? ''}
            className="mt-1 block min-h-11 rounded-xl bg-surface px-3 ring-1 ring-ink-200"
          >
            <option value="">{a.allYears}</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <button className="min-h-11 rounded-xl bg-surface px-4 text-sm font-semibold ring-1 ring-ink-200 hover:bg-ink-50">
          {m.admin.filters.apply}
        </button>
      </form>

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-ink-200 bg-surface p-10 text-center text-ink-500">
          {a.empty}
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {rows.map((r) => {
            const span =
              r.restStart && r.restEnd
                ? format(a.spanLine, {
                    range: `${holidayRange(locale, iso(r.restStart), iso(r.restEnd))} ${iso(r.restEnd).slice(0, 4)}`,
                    days:
                      Math.round((r.restEnd.getTime() - r.restStart.getTime()) / 86_400_000) + 1,
                  })
                : a.noSpan;
            return (
              <li
                key={r.id}
                className={`rounded-2xl bg-surface p-5 shadow-soft ring-1 ${r.needsReviewAt ? 'ring-amber-200' : 'ring-ink-100'}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-semibold text-balance">{r.nameAz || h.kind[r.kind]}</h2>
                    <p className="text-sm text-ink-500">
                      {h.kind[r.kind]} · {r.year} · {span}
                    </p>
                  </div>
                  <span className="flex flex-wrap gap-1">
                    <span
                      className={`${pill} ${r.status === 'published' ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-ink-50 text-ink-700 ring-ink-200'}`}
                    >
                      {r.status === 'published' ? a.statusPublished : a.statusDraft}
                    </span>
                    {r.lunar && (
                      <span className={`${pill} bg-surface text-ink-700 ring-ink-200`}>
                        <Moon aria-hidden className="size-3" /> {h.lunarTag}
                      </span>
                    )}
                    {r.verifiedBy === HOLIDAY_DRAFT_VERIFIER && r.status === 'draft' && (
                      <span className={`${pill} bg-sky-50 text-sky-900 ring-sky-200`}>
                        <Bot aria-hidden className="size-3" /> {a.draftAgent}
                      </span>
                    )}
                    {r.needsReviewAt && (
                      <span className={`${pill} bg-amber-50 text-amber-900 ring-amber-200`}>
                        <AlertTriangle aria-hidden className="size-3" /> {a.needsReview}
                      </span>
                    )}
                  </span>
                </div>
                <div className="mt-3 border-t border-ink-100 pt-2">
                  <Link
                    href={`/${locale}/admin/holidays/${r.id}`}
                    className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-ink-700 hover:bg-ink-50"
                  >
                    <Pencil className="size-4" aria-hidden /> {m.admin.table.edit}
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
