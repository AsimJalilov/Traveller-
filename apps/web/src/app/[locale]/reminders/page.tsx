import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Radar } from 'lucide-react';
import { flagEmoji } from '@travelapp/core';
import { checklistRepo, getPrisma, reminderRepo } from '@travelapp/db';
import {
  format,
  formatDate,
  getMessages,
  isLocale,
  regionName,
  type Locale,
} from '@travelapp/i18n';
import { AlertActionsMenu } from '@/components/alerts/alert-actions';
import { NewAlertSheet } from '@/components/alerts/new-alert-sheet';
import { Toast } from '@/components/admin/ui';
import { ReminderForm } from '@/components/reminders/reminder-form';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { buttonClass } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { getViewerPassport, requireUser } from '@/lib/auth/session';
import { reachableChannels } from '@/lib/notify';
import { pageMetadata } from '@/lib/seo';
import { deleteReminderAction, toggleReminderAction, unwatchAction } from './actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/reminders'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return pageMetadata(locale, {
    title: getMessages(locale).reminders.title,
    path: '/reminders',
    index: false,
  });
}

export default async function RemindersPage({
  params,
  searchParams,
}: PageProps<'/[locale]/reminders'>) {
  const { locale: l } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const sp = await searchParams;
  const user = await requireUser(locale, '/reminders');
  const t = getMessages(locale);
  const r = t.reminders;
  const db = getPrisma();
  const passport = await getViewerPassport();
  const [reminders, watches, lists, reach] = await Promise.all([
    reminderRepo.listReminders(db, user.id),
    reminderRepo.listWatches(db, user.id),
    checklistRepo.listChecklistsForPassport(db, passport),
    reachableChannels(user.id),
  ]);
  const days = r.dayShort;
  const destinations = lists
    .map((c) => ({
      code: c.destinationCode,
      name: regionName(locale, c.destinationCode),
      flag: flagEmoji(c.destinationCode),
      slug: c.destination.slug,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const slugOf = (code: string) => destinations.find((d) => d.code === code)?.slug;
  const wanted = typeof sp.destination === 'string' ? sp.destination.toUpperCase() : '';
  const defaultDestination = destinations.some((d) => d.code === wanted)
    ? wanted
    : (destinations[0]?.code ?? '');
  const daysLabel = (ds: number[]) =>
    ds.length === 7
      ? r.everyDay
      : ds.length === 5 && [1, 2, 3, 4, 5].every((d) => ds.includes(d))
        ? r.weekdays
        : [1, 2, 3, 4, 5, 6, 0]
            .filter((d) => ds.includes(d))
            .map((d) => days[d])
            .join(', ');
  const toasts = { ...r.toast };

  const nextText = (x: (typeof reminders)[number]) =>
    x.active && x.nextRunAt
      ? format(r.next, {
          date: formatDate(locale, x.nextRunAt, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            timeZone: x.timezone,
          }),
          time: formatDate(locale, x.nextRunAt, {
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
            timeZone: x.timezone,
          }),
        })
      : r.paused;

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-3xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
        <PageHeader
          title={r.title}
          subtitle={r.subtitle}
          action={
            destinations.length > 0 ? (
              <NewAlertSheet
                label={r.newTitle}
                closeLabel={t.common.close}
                openInitially={!!wanted}
              >
                <ReminderForm
                  locale={locale}
                  t={r}
                  channelNames={{
                    telegram: t.alerts.form.channelTelegram,
                    push: t.alerts.form.channelPush,
                    email: t.alerts.form.channelEmail,
                  }}
                  destinations={destinations}
                  defaultDestination={defaultDestination}
                  dayNames={days}
                  reachable={reach}
                  profileHref={`/${locale}/profile#notifications`}
                  connectLabel={t.alerts.form.channelConnect}
                />
              </NewAlertSheet>
            ) : undefined
          }
        />
        <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={toasts} />

        <section aria-labelledby="list-title">
          <h2 id="list-title" className="sr-only">
            {r.title}
          </h2>
          {reminders.length === 0 ? (
            <p className="rounded-group bg-surface p-6 text-center text-body text-secondary-label ring-1 ring-separator">
              {destinations.length === 0 ? r.noChecklists : r.empty}
            </p>
          ) : (
            <ul className={groupCls}>
              {reminders.map((x) => {
                const name = regionName(locale, x.destinationCode);
                const slug = slugOf(x.destinationCode);
                const body = (
                  <>
                    <span aria-hidden className="shrink-0 text-3xl leading-none">
                      {flagEmoji(x.destinationCode)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-body text-label">{name}</span>
                      <span className="block text-subhead text-secondary-label">
                        {daysLabel(x.daysOfWeek)} · {x.timeOfDay} · {x.timezone}
                      </span>
                      <span
                        className={`block text-footnote ${x.active ? 'text-brand-700' : 'text-secondary-label'}`}
                      >
                        {nextText(x)}
                      </span>
                    </span>
                  </>
                );
                return (
                  <li key={x.id} className="flex items-center gap-1 pr-2">
                    {slug ? (
                      <Link
                        href={`/${locale}/visa/${slug}`}
                        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 px-4 py-2.5 hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tint"
                      >
                        {body}
                      </Link>
                    ) : (
                      <div className="flex min-h-11 min-w-0 flex-1 items-center gap-3 px-4 py-2.5">
                        {body}
                      </div>
                    )}
                    <AlertActionsMenu
                      label={format(t.common.moreActionsFor, { name })}
                      active={x.active}
                      pauseLabel={r.pause}
                      resumeLabel={r.resume}
                      toggleAction={toggleReminderAction}
                      deleteAction={deleteReminderAction}
                      locale={locale}
                      alertId={x.id}
                      deleteLabels={{
                        delete: r.delete,
                        confirmTitle: r.confirmDelete,
                        confirmText: format(r.confirmDeleteText, { country: name }),
                        cancel: t.trips.form.cancel,
                      }}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="watches-title">
          <h2 id="watches-title" className="mb-2 px-1 text-title-2 text-label">
            {r.watchesTitle}
          </h2>
          {watches.length === 0 ? (
            <p className="rounded-group bg-surface p-4 text-subhead text-secondary-label ring-1 ring-separator">
              {r.watchesEmpty}
            </p>
          ) : (
            <ul className={groupCls}>
              {watches.map((w) => {
                const name = regionName(locale, w.destinationCode);
                const slug = slugOf(w.destinationCode);
                return (
                  <li key={w.id} className="flex items-center gap-1 pr-2">
                    {slug ? (
                      <Link
                        href={`/${locale}/visa/${slug}#slots`}
                        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 px-4 py-2.5 text-body text-label hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tint"
                      >
                        <Radar aria-hidden className="size-5 shrink-0 text-tint" />
                        <span aria-hidden>{flagEmoji(w.destinationCode)}</span>
                        <span className="min-w-0 flex-1">{name}</span>
                      </Link>
                    ) : (
                      <span className="flex min-h-11 flex-1 items-center gap-3 px-4 text-body">
                        {name}
                      </span>
                    )}
                    <form action={unwatchAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="passport" value={w.passportCountryCode} />
                      <input type="hidden" name="destination" value={w.destinationCode} />
                      <button
                        className={buttonClass({ variant: 'plain' })}
                        aria-label={`${r.stopWatch}: ${name}`}
                      >
                        {r.stopWatch}
                      </button>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}

const groupCls =
  'divide-y divide-separator overflow-hidden rounded-group bg-surface ring-1 ring-separator';
