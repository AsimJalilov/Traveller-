import { notFound } from 'next/navigation';
import { CheckCheck, EyeOff, Trash2 } from 'lucide-react';
import { getPrisma, holidayRepo, visaGuideRepo } from '@travelapp/db';
import { format, formatDate, getMessages, type Locale } from '@travelapp/i18n';
import { ConfirmButton } from '@/components/admin/confirm-button';
import { HolidayPeriodForm } from '@/components/admin/holiday-period-form';
import { issueText } from '@/components/admin/holiday-issue-text';
import { PageTitle, Toast } from '@/components/admin/ui';
import { requireStaff } from '@/lib/auth/session';
import { deleteHolidayPeriod, publishHolidayPeriod, unpublishHolidayPeriod } from '../actions';

export const dynamic = 'force-dynamic';

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export default async function EditHolidayPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/holidays/[id]'>) {
  const { locale: l, id } = await params;
  const locale = l as Locale;
  await requireStaff();
  const sp = await searchParams;
  const db = getPrisma();
  const p = await holidayRepo.getPeriod(db, id);
  if (!p) notFound();
  const h = getMessages(locale).holidays;
  const a = h.admin;
  const input = holidayRepo.inputOf(p);
  const [hosts, published, issues] = await Promise.all([
    visaGuideRepo.sourceHosts(db),
    holidayRepo.publishedPeriods(db),
    holidayRepo.periodIssues(db, input, p.id),
  ]);
  const btn =
    'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';
  return (
    <>
      <PageTitle title={a.editTitle} />
      <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={a.toast} />
      <p className="mb-4 text-sm text-ink-500">
        {p.status === 'published' ? a.statusPublished : a.statusDraft}
        {p.verifiedAt &&
          ` · ${format(a.verifiedLine, { by: p.verifiedBy ?? '—', date: formatDate(locale, p.verifiedAt) })}`}
      </p>
      <HolidayPeriodForm
        t={h}
        locale={locale}
        hosts={hosts}
        published={published}
        initial={{
          id: p.id,
          kind: p.kind,
          year: p.year,
          lunar: p.lunar,
          names: { az: p.nameAz, en: p.nameEn, ru: p.nameRu, tr: p.nameTr },
          holidayDates: input.holidayDates,
          transferredRestDates: input.transferredRestDates,
          workingSaturdays: input.workingSaturdays,
          sourceUrls: p.sourceUrls.join('\n'),
          adminNote: p.adminNote ?? '',
          published: p.status === 'published',
          restStart: iso(p.restStart),
          restEnd: iso(p.restEnd),
        }}
      />

      <section className="mt-6 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
        {issues.length > 0 && (
          <div className="mb-4 text-sm text-rose-800">
            <p className="font-semibold">{a.publishBlocked}</p>
            <ul className="mt-1 list-disc pl-5">
              {issues.map((i) => (
                <li key={`${i.code}${i.date ?? ''}`}>{issueText(h, locale, i)}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <form action={publishHolidayPeriod}>
            <input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="locale" value={locale} />
            {issues.length > 0 ? (
              <button type="button" disabled className={`${btn} bg-emerald-600 text-on-fill`}>
                <CheckCheck aria-hidden className="size-4" /> {a.publish}
              </button>
            ) : (
              <ConfirmButton
                message={a.publishConfirm}
                className={`${btn} bg-emerald-600 text-on-fill hover:bg-emerald-700`}
              >
                <CheckCheck aria-hidden className="size-4" /> {a.publish}
              </ConfirmButton>
            )}
          </form>
          {p.status === 'published' ? (
            <form action={unpublishHolidayPeriod}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="locale" value={locale} />
              <ConfirmButton
                message={a.unpublishConfirm}
                className={`${btn} bg-surface text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50`}
              >
                <EyeOff aria-hidden className="size-4" /> {a.unpublish}
              </ConfirmButton>
            </form>
          ) : (
            <form action={deleteHolidayPeriod} className="ml-auto">
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="locale" value={locale} />
              <ConfirmButton
                message={a.deleteConfirm}
                className={`${btn} text-rose-700 hover:bg-rose-50`}
              >
                <Trash2 aria-hidden className="size-4" /> {a.delete}
              </ConfirmButton>
            </form>
          )}
        </div>
      </section>
    </>
  );
}
