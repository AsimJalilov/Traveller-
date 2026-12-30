import { ExternalLink, Trash2 } from 'lucide-react';
import { BUILTIN_GUIDE_HOSTS, isAllowedGuideSource, parseGuideCheckDays } from '@travelapp/core';
import { getPrisma, visaGuideRepo } from '@travelapp/db';
import { format, formatDate, getMessages, type Locale } from '@travelapp/i18n';
import { PageTitle, Toast, inputCls } from '@/components/admin/ui';
import { addGuideHostAction, removeGuideHostAction } from '../visa-guide-actions';

export const dynamic = 'force-dynamic';

export default async function GuideSourcesPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/guide-sources'>) {
  const locale = (await params).locale as Locale;
  const sp = await searchParams;
  const t = getMessages(locale).admin.visaGuide;
  const s = t.sources;
  const db = getPrisma();
  const [hosts, adminHosts, urls, snapshots, runs] = await Promise.all([
    visaGuideRepo.sourceHosts(db),
    visaGuideRepo.listAdminHosts(db),
    visaGuideRepo.watchedSourceUrls(db),
    visaGuideRepo.listSnapshots(db),
    visaGuideRepo.lastSourceRuns(db, 1),
  ]);
  const snap = new Map(snapshots.map((x) => [x.url, x]));
  const last = runs[0];
  const date = (d: Date) => formatDate(locale, d, { dateStyle: 'medium', timeStyle: 'short' });
  const error = sp.error === 'hostInvalid' || sp.error === 'hostBlocked' ? sp.error : null;

  return (
    <>
      <PageTitle title={s.title} />
      <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={t.toast} />
      <p className="max-w-3xl text-sm text-ink-500">
        {format(s.intro, { days: parseGuideCheckDays(process.env.GUIDE_SOURCE_CHECK_DAYS) })}
      </p>
      <p className="mt-2 text-sm font-medium text-ink-700">
        {last ? format(s.lastRun, { date: date(last.startedAt) }) : s.never}
      </p>

      <section className="mt-6 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
        <h2 className="font-semibold">{s.hostsTitle}</h2>
        <ul className="mt-3 divide-y divide-ink-100 text-sm">
          {BUILTIN_GUIDE_HOSTS.map((h) => (
            <li key={h.host} className="flex min-h-11 items-center justify-between gap-3">
              <span className="min-w-0 font-mono [overflow-wrap:anywhere]">{h.host}</span>
              <span className="shrink-0 text-xs text-ink-500">{s.builtin}</span>
            </li>
          ))}
          {adminHosts.map((h) => (
            <li key={h.host} className="flex min-h-11 items-center justify-between gap-3">
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <span className="font-mono">{h.host}</span>
                <span className="ml-2 text-xs text-ink-500">
                  {format(s.addedBy, { by: h.addedBy })}
                </span>
              </span>
              <form action={removeGuideHostAction} className="shrink-0">
                <input type="hidden" name="host" value={h.host} />
                <input type="hidden" name="locale" value={locale} />
                <button
                  type="submit"
                  className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="size-4" aria-hidden /> {s.remove}
                </button>
              </form>
            </li>
          ))}
        </ul>
        <form action={addGuideHostAction} className="mt-4 flex flex-wrap items-end gap-3">
          <input type="hidden" name="locale" value={locale} />
          <label className="block flex-1 text-sm font-medium text-ink-700">
            {s.hostLabel}
            <input
              name="host"
              required
              placeholder={s.hostPlaceholder}
              aria-invalid={!!error}
              aria-describedby={error ? 'host-error' : undefined}
              className={inputCls}
            />
          </label>
          <button
            type="submit"
            className="min-h-11 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-on-fill hover:bg-brand-700"
          >
            {s.add}
          </button>
        </form>
        {error && (
          <p id="host-error" role="alert" className="mt-2 text-sm text-rose-700">
            {s[error]}
          </p>
        )}
      </section>

      <section className="mt-6 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
        <h2 className="font-semibold">{s.urlsTitle}</h2>
        <ul className="mt-3 divide-y divide-ink-100 text-sm">
          {urls.map((u) => {
            const x = snap.get(u);
            const allowed = isAllowedGuideSource(u, hosts).ok;
            return (
              <li key={u} className="py-3">
                <a
                  href={u}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-xs break-all text-brand-700 hover:underline"
                >
                  {u} <ExternalLink className="size-3.5 shrink-0" aria-hidden />
                </a>
                <p className="mt-1 text-xs text-ink-500">
                  {!allowed
                    ? s.notAllowed
                    : x
                      ? [
                          s.status[x.status as keyof typeof s.status] ?? x.status,
                          format(s.checkedAt, { date: date(x.fetchedAt) }),
                          x.failCount ? format(s.failCount, { count: x.failCount }) : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : s.urlsEmpty}
                </p>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
