import Link from 'next/link';
import { BadgeCheck, Eye, EyeOff, Radar, ThumbsDown, ThumbsUp } from 'lucide-react';
import { getPrisma, reminderRepo } from '@travelapp/db';
import {
  format,
  formatDate,
  formatTimeAgo,
  plural,
  type Locale,
  type Messages,
} from '@travelapp/i18n';
import { voteSlot, toggleSlotWatch } from '@/app/[locale]/visa/actions';
import { SlotReportForm } from './slot-report-form';

const NOTICE_OK = new Set(['watching', 'unwatched', 'voted']);

export async function SlotsSection({
  locale,
  t,
  slug,
  passport,
  destination,
  userId,
  status,
  bare = false,
}: {
  locale: Locale;
  t: Messages;
  slug: string;
  passport: string;
  destination: string;
  userId: string | null;
  status?: string;
  /** Inside a `DisclosureCard`: no own card chrome, the heading is for screen readers only. */
  bare?: boolean;
}) {
  const s = t.slots;
  const db = getPrisma();
  const now = new Date();
  const reports = await reminderRepo.visibleReports(db, passport, destination, now);
  const [watch, votes] = userId
    ? await Promise.all([
        reminderRepo.getWatch(db, userId, passport, destination),
        reminderRepo.myVotes(
          db,
          userId,
          reports.map((r) => r.id),
        ),
      ])
    : [null, {} as Record<string, string>];
  const notices: Record<string, string> = {
    watching: s.watching,
    unwatched: s.unwatched,
    voted: s.voted,
    needChannel: s.needChannel,
    watchLimit: s.errors.watchLimit,
    signIn: s.signIn,
  };
  const notice = status ? notices[status] : undefined;
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="destination" value={destination} />
    </>
  );
  const today = now.toISOString().slice(0, 10);
  const signInHref = `/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/visa/${slug}#slots`)}`;

  return (
    <section
      id="slots"
      aria-labelledby="slots-title"
      className={
        bare
          ? 'scroll-mt-24 p-4 sm:p-6'
          : 'scroll-mt-24 rounded-group bg-surface p-6 ring-1 ring-separator sm:p-7'
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2
            id="slots-title"
            className={bare ? 'sr-only' : 'flex items-center gap-2 text-lg font-bold'}
          >
            <Radar className="size-5 text-brand-600" aria-hidden /> {s.title}
          </h2>
          <p className={bare ? 'text-sm text-ink-500' : 'mt-1.5 text-sm text-ink-500'}>
            {s.subtitle}
          </p>
        </div>
        {userId && (
          <form action={toggleSlotWatch}>
            {hidden}
            <input type="hidden" name="on" value={watch ? '0' : '1'} />
            <button
              aria-pressed={!!watch}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-control px-3.5 text-sm font-semibold whitespace-nowrap ${
                watch
                  ? 'text-tint hover:bg-tint-soft'
                  : 'bg-tint-soft text-brand-700 hover:bg-brand-100'
              }`}
            >
              {watch ? (
                <Eye className="size-4" aria-hidden />
              ) : (
                <EyeOff className="size-4" aria-hidden />
              )}
              {watch ? s.watchOff : s.watchOn}
            </button>
          </form>
        )}
      </div>

      {notice && (
        <p
          role="status"
          className={`mt-4 rounded-xl px-3 py-2 text-sm ring-1 ${
            NOTICE_OK.has(status ?? '')
              ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
              : 'bg-amber-50 text-amber-900 ring-amber-200'
          }`}
        >
          {notice}{' '}
          {status === 'needChannel' && (
            <Link href={`/${locale}/profile#notifications`} className="font-semibold underline">
              {s.connect}
            </Link>
          )}
        </p>
      )}
      {userId && !watch && !notice && <p className="mt-3 text-xs text-ink-500">{s.watchHint}</p>}

      {reports.length === 0 ? (
        <p className="mt-5 rounded-xl border border-dashed border-ink-200 p-4 text-center text-sm text-ink-500">
          {s.empty}
        </p>
      ) : (
        <ul className="mt-5 space-y-2.5">
          {reports.map((r) => {
            const date = `${t.reminders.dayShort[r.slotDate.getUTCDay()]}, ${formatDate(locale, r.slotDate, { day: 'numeric', month: 'long', timeZone: 'UTC' })}`;
            const mine = !!userId && r.reporterId === userId;
            const my = (votes as Record<string, string>)[r.id];
            return (
              <li key={r.id} className="rounded-2xl p-4 ring-1 ring-ink-100">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">
                    {r.slotTime ? format(s.slotAt, { date, time: r.slotTime }) : date}
                  </p>
                  {r.source === 'official' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                      <BadgeCheck className="size-3.5" aria-hidden /> {s.official}
                    </span>
                  )}
                  {mine && (
                    <span className="rounded-full bg-ink-50 px-2 py-0.5 text-xs font-medium text-ink-500">
                      {s.yours}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-ink-500">
                  {r.centre ? `${r.centre} · ` : ''}
                  {format(s.reported, { when: formatTimeAgo(locale, r.createdAt, now) })}
                  {r.confirmCount > 0 && ` · ${plural(locale, s.confirmations, r.confirmCount)}`}
                </p>
                {userId && !mine && r.source === 'user' && (
                  <form action={voteSlot} className="mt-3 flex gap-2">
                    {hidden}
                    <input type="hidden" name="reportId" value={r.id} />
                    <button
                      name="vote"
                      value="confirm"
                      aria-pressed={my === 'confirm'}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ring-1 ${
                        my === 'confirm'
                          ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                          : 'text-ink-700 ring-ink-200 hover:bg-ink-50'
                      }`}
                    >
                      <ThumbsUp className="size-3.5" aria-hidden /> {s.sawToo}
                    </button>
                    <button
                      name="vote"
                      value="gone"
                      aria-pressed={my === 'gone'}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ring-1 ${
                        my === 'gone'
                          ? 'bg-rose-50 text-rose-700 ring-rose-200'
                          : 'text-ink-700 ring-ink-200 hover:bg-ink-50'
                      }`}
                    >
                      <ThumbsDown className="size-3.5" aria-hidden /> {s.gone}
                    </button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-5">
        {userId ? (
          <SlotReportForm t={s} destination={destination} today={today} />
        ) : (
          <Link
            href={signInHref}
            className="flex w-full items-center justify-center rounded-xl bg-ink-50 px-4 py-3 text-sm font-semibold text-ink-700 hover:bg-ink-100"
          >
            {s.signIn}
          </Link>
        )}
      </div>
    </section>
  );
}
