import type { Metadata } from 'next';
import {
  AlertTriangle,
  BellRing,
  ChevronDown,
  Download,
  Lightbulb,
  LogOut,
  ShieldCheck,
  Sparkles,
  Trash2,
  TicketPercent,
  Users,
  Map as MapIcon,
} from 'lucide-react';
import { pageMetadata } from '@/lib/seo';
import { notFound } from 'next/navigation';
import {
  PASSPORT_MIN_DAY,
  SUPPORTED_PASSPORTS,
  flagEmoji,
  passportMaxDay,
  passportToday,
} from '@travelapp/core';
import { getPrisma, notificationRepo, passportRepo } from '@travelapp/db';
import { getMessages, isLocale, regionName } from '@travelapp/i18n';
import { DeleteAccountForm, ProfileForm } from '@/components/profile-form';
import { HolidayReminderBox } from '@/components/holidays/reminder-box';
import { NotificationsSection } from '@/components/notifications/notifications-section';
import { holidaysEnabled } from '@/lib/holidays';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { requireUser } from '@/lib/auth/session';
import { navFlags } from '@/lib/nav-flags';
import { travelMapRowValue } from '@/lib/travel-map/nav-row';
import { InsetList, InsetRow } from '@/components/ui/inset-list';
import { PageHeader } from '@/components/ui/page-header';
import { emailIsMock, pushPublicKey, telegramBotUsername } from '@/lib/notify';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/profile'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getMessages(locale);
  return pageMetadata(locale, {
    title: t.profile.title,
    description: t.profile.subtitle,
    path: '/profile',
    index: false,
  });
}

export default async function ProfilePage({
  params,
  searchParams,
}: PageProps<'/[locale]/profile'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const user = await requireUser(locale);
  const t = getMessages(locale);
  const sp = await searchParams;
  const flags = navFlags();

  const [withData, notifyStatus, travelMap] = await Promise.all([
    getPrisma().visaRule.groupBy({ by: ['passportCountryCode'] }),
    notificationRepo.notificationStatus(getPrisma(), user.id),
    travelMapRowValue(user, t, locale),
  ]);
  const hasData = new Set(withData.map((r) => r.passportCountryCode));
  const passports = SUPPORTED_PASSPORTS.map((code) => ({
    code,
    name: regionName(locale, code),
    flag: flagEmoji(code),
    hasData: hasData.has(code),
  }));

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        <PageHeader title={t.profile.title} />
        {/* Who is signed in: initial, name, e-mail (iOS Settings header row). */}
        <div className="mt-4 flex items-center gap-3 rounded-group bg-surface px-4 py-3 ring-1 ring-separator">
          <span
            aria-hidden
            className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-600 text-title-3 text-on-fill"
          >
            {(user.displayName ?? user.email ?? '?').charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0">
            {user.displayName && (
              <span className="block truncate text-headline text-label">{user.displayName}</span>
            )}
            <span className="block truncate text-subhead text-secondary-label">
              {t.profile.signedInAs} {user.email ?? user.phone}
            </span>
          </span>
        </div>
        {sp.n === 'rate-limited' && (
          <p
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-control bg-amber-50 px-4 py-3 text-subhead font-medium text-amber-800 ring-1 ring-amber-200"
          >
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t.rateLimit.message}
          </p>
        )}

        <div className="mt-8 flex flex-col gap-8">
          <ProfileForm
            t={t.profile}
            tp={t.passportValidity}
            expiryBounds={{ min: PASSPORT_MIN_DAY, max: passportMaxDay(passportToday()) }}
            locale={locale}
            passports={passports}
            justSaved={sp.saved === '1'}
            initial={{
              passportCountryCode: user.passports[0]?.countryCode ?? 'AZ',
              homeAirport: user.homeAirport ?? '',
              displayName: user.displayName ?? '',
              currency: user.currency,
              passportExpiresOn: passportRepo.passportExpiryOf(user.passports[0]) ?? '',
              remindPassportExpiry: user.passports[0]?.remindExpiry ?? true,
            }}
          />

          <NotificationsSection
            t={t.notifications}
            locale={locale}
            status={notifyStatus}
            bot={telegramBotUsername()}
            pushKey={pushPublicKey()}
            email={user.email}
            emailMock={emailIsMock()}
            notice={typeof sp.n === 'string' ? sp.n : undefined}
          />

          {holidaysEnabled() && (
            <div id="holiday-reminders" className="-mt-4 scroll-mt-20">
              <HolidayReminderBox
                t={t}
                locale={locale}
                userId={user.id}
                idPrefix="profile-holiday-remind"
              />
            </div>
          )}

          <InsetList title={t.profile.moreTitle} id="profile-more">
            {travelMap ? (
              <InsetRow
                href={`/${locale}/travel-map`}
                icon={<MapIcon className="size-[1.125rem]" />}
                title={t.travelMap.title}
                value={travelMap.value}
              />
            ) : null}
            <InsetRow
              href={`/${locale}/premium`}
              icon={<Sparkles className="size-[1.125rem]" />}
              title={t.nav.premium}
            />
            <InsetRow
              href={`/${locale}/reminders`}
              icon={<BellRing className="size-[1.125rem]" />}
              title={t.nav.reminders}
            />
            {flags.tips && (
              <InsetRow
                href={`/${locale}/tips/mine`}
                icon={<Lightbulb className="size-[1.125rem]" />}
                title={t.tips.mine.title}
              />
            )}
            {flags.discountCodes && (
              <InsetRow
                href={`/${locale}/discount-codes/mine`}
                icon={<TicketPercent className="size-[1.125rem]" />}
                title={t.discountCodes.mine}
              />
            )}
            <InsetRow
              href={`/${locale}/buddy/mine`}
              icon={<Users className="size-[1.125rem]" />}
              title={t.buddy.mine.title}
            />
            <InsetRow
              href={`/${locale}/privacy`}
              icon={<ShieldCheck className="size-[1.125rem]" />}
              title={t.footer.privacy}
            />
          </InsetList>

          {/* Data: export, sign out, delete (destructive, closed, asks for the word). */}
          <section aria-labelledby="data-title">
            <h2 id="data-title" className="mb-2 px-1 text-title-2 text-label">
              {t.profile.exportTitle}
            </h2>
            <ul className="divide-y divide-separator overflow-hidden rounded-group bg-surface ring-1 ring-separator">
              <li>
                <a
                  href={`/api/me/export?l=${locale}`}
                  download
                  className="flex min-h-11 items-center gap-3 px-4 py-2.5 text-label transition-colors hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tint"
                >
                  <span
                    aria-hidden
                    className="grid size-8 shrink-0 place-items-center rounded-lg bg-tint-soft text-tint"
                  >
                    <Download className="size-[1.125rem]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-body">{t.profile.exportButton}</span>
                    <span className="block text-subhead text-secondary-label">
                      {t.profile.exportText}
                    </span>
                  </span>
                </a>
              </li>
              <li>
                <form action="/auth/sign-out" method="post">
                  <button
                    type="submit"
                    className="flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-left text-body text-tint transition-colors hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tint"
                  >
                    <span aria-hidden className="grid size-8 shrink-0 place-items-center">
                      <LogOut className="size-[1.125rem]" />
                    </span>
                    {t.nav.signOut}
                  </button>
                </form>
              </li>
              <li id="delete-account">
                <details className="group/disclosure">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 px-4 py-2.5 text-body text-destructive transition-colors hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tint [&::-webkit-details-marker]:hidden">
                    <span aria-hidden className="grid size-8 shrink-0 place-items-center">
                      <Trash2 className="size-[1.125rem]" />
                    </span>
                    <span className="flex-1">{t.profile.dangerTitle}</span>
                    <ChevronDown
                      aria-hidden
                      className="size-5 shrink-0 text-ink-500 transition-transform group-open/disclosure:rotate-180"
                    />
                  </summary>
                  <div className="px-4 pb-4">
                    <p className="text-subhead text-secondary-label">{t.profile.dangerText}</p>
                    <DeleteAccountForm t={t.profile} locale={locale} />
                  </div>
                </details>
              </li>
            </ul>
          </section>
        </div>
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
