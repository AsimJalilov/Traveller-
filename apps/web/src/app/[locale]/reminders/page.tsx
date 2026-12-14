import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BellRing, Pause, Play, Radar, Trash2 } from 'lucide-react';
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
import { ConfirmButton } from '@/components/admin/confirm-button';
import { Toast } from '@/components/admin/ui';
import { ReminderForm } from '@/components/reminders/reminder-form';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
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

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
            <BellRing className="size-6" aria-hidden />
          </span>
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">{r.title}</h1>
            <p className="mt-1.5 max-w-2xl text-ink-500">{r.subtitle}</p>
          </div>
        </div>
        <div className="mt-6">
          <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={toasts} />
        </div>

        <div className="mt-2 grid gap-6 lg:grid-cols-5">
          <section className="space-y-6 lg:col-span-3" aria-labelledby="list-title">
            <h2 id="list-title" className="sr-only">
              {r.title}
            </h2>
            {reminders.length === 0 ? (
              <p className="rounded-[1.75rem] border border-dashed border-ink-200 bg-white p-8 text-center text-ink-500">
                {r.empty}
              </p>
            ) : (
              <ul className="space-y-3">
                {reminders.map((x) => (
                  <li
                    key={x.id}
                    className={`flex flex-wrap items-center gap-4 rounded-2xl bg-white p-4 shadow-soft ring-1 ring-ink-100 sm:p-5 ${x.active ? '' : 'opacity-70'}`}
                  >
                    <span
                      className="grid size-11 shrink-0 place-items-center rounded-xl bg-ink-50 text-2xl"
                      aria-hidden
                    >
                      {flagEmoji(x.destinationCode)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">
                        {slugOf(x.destinationCode) ? (
                          <Link
                            href={`/${locale}/visa/${slugOf(x.destinationCode)}`}
                            className="hover:underline"
                          >
                            {regionName(locale, x.destinationCode)}
                          </Link>
                        ) : (
                          regionName(locale, x.destinationCode)
                        )}
                      </p>
                      <p className="text-sm text-ink-500">
                        {daysLabel(x.daysOfWeek)} · {x.timeOfDay} · {x.timezone}
                      </p>
                      <p
                        className={`mt-0.5 text-xs font-medium ${x.active ? 'text-brand-700' : 'text-ink-500'}`}
                      >
                        {x.active && x.nextRunAt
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
                          : r.paused}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <form action={toggleReminderAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="id" value={x.id} />
                        <input type="hidden" name="active" value={x.active ? '0' : '1'} />
                        <button className="flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold text-ink-700 hover:bg-ink-50">
                          {x.active ? (
                            <Pause className="size-4" aria-hidden />
                          ) : (
                            <Play className="size-4" aria-hidden />
                          )}
                          {x.active ? r.pause : r.resume}
                        </button>
                      </form>
                      <form action={deleteReminderAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="id" value={x.id} />
                        <ConfirmButton
                          message={r.confirmDelete}
                          className="flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="size-4" aria-hidden /> {r.delete}
                        </ConfirmButton>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100">
              <h2 className="flex items-center gap-2 font-bold">
                <Radar className="size-5 text-brand-600" aria-hidden /> {r.watchesTitle}
              </h2>
              {watches.length === 0 ? (
                <p className="mt-3 text-sm text-ink-500">{r.watchesEmpty}</p>
              ) : (
                <ul className="mt-3 divide-y divide-ink-100">
                  {watches.map((w) => (
                    <li key={w.id} className="flex items-center gap-3 py-3">
                      <span className="text-xl" aria-hidden>
                        {flagEmoji(w.destinationCode)}
                      </span>
                      <span className="flex-1 font-medium">
                        {regionName(locale, w.destinationCode)}
                      </span>
                      {slugOf(w.destinationCode) && (
                        <Link
                          href={`/${locale}/visa/${slugOf(w.destinationCode)}#slots`}
                          className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-brand-600 hover:bg-brand-50"
                        >
                          {r.open}
                        </Link>
                      )}
                      <form action={unwatchAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="passport" value={w.passportCountryCode} />
                        <input type="hidden" name="destination" value={w.destinationCode} />
                        <button className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-ink-500 hover:bg-ink-50">
                          {r.stopWatch}
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section id="new" aria-labelledby="new-title" className="scroll-mt-24 lg:col-span-2">
            <h2 id="new-title" className="mb-3 text-lg font-bold">
              {r.newTitle}
            </h2>
            {destinations.length === 0 ? (
              <p className="rounded-2xl bg-ink-50 p-5 text-sm text-ink-500">{r.noChecklists}</p>
            ) : (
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
            )}
          </section>
        </div>
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
