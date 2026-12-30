import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertTriangle, ChevronRight, Download, IdCard } from 'lucide-react';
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

  const [withData, notifyStatus] = await Promise.all([
    getPrisma().visaRule.groupBy({ by: ['passportCountryCode'] }),
    notificationRepo.notificationStatus(getPrisma(), user.id),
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
      <main id="main" className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight">{t.profile.title}</h1>
        <p className="mt-1.5 text-ink-500">{t.profile.subtitle}</p>
        <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-sm text-ink-700 ring-1 ring-ink-100">
          {t.profile.signedInAs}{' '}
          <strong className="font-semibold">{user.email ?? user.phone}</strong>
        </p>
        {sp.n === 'rate-limited' && (
          <p
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 ring-1 ring-amber-200"
          >
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t.rateLimit.message}
          </p>
        )}

        <section className="mt-8 rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-8">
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
        </section>

        <Link
          href={`/${locale}/passport`}
          className="mt-6 flex min-h-14 items-center gap-4 rounded-[1.75rem] bg-white p-5 shadow-soft ring-1 ring-ink-100 transition hover:shadow-lift sm:px-8"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
            <IdCard className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{t.passportValidity.menu}</span>
            <span className="block text-sm text-ink-500">{t.passportValidity.seeResult}</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-ink-500" aria-hidden />
        </Link>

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
          <div id="holiday-reminders" className="mt-6 scroll-mt-20">
            <HolidayReminderBox
              t={t}
              locale={locale}
              userId={user.id}
              idPrefix="profile-holiday-remind"
            />
          </div>
        )}

        <section className="mt-6 flex flex-col gap-4 rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div>
            <h2 className="text-lg font-semibold">{t.profile.exportTitle}</h2>
            <p className="mt-1 text-sm text-ink-500">{t.profile.exportText}</p>
          </div>
          <a
            href={`/api/me/export?l=${locale}`}
            download
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
          >
            <Download className="size-4" aria-hidden /> {t.profile.exportButton}
          </a>
        </section>

        <section className="mt-6 rounded-[1.75rem] bg-white p-6 ring-1 ring-rose-200 sm:p-8">
          <h2 className="text-lg font-semibold text-rose-700">{t.profile.dangerTitle}</h2>
          <p className="mt-1 text-sm text-ink-500">{t.profile.dangerText}</p>
          <DeleteAccountForm t={t.profile} locale={locale} />
        </section>
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
