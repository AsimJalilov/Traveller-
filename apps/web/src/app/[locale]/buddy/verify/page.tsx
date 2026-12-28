import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Circle,
  IdCard,
  Mail,
  Smartphone,
  Users,
} from 'lucide-react';
import { isBuddyVerified, maskPhone } from '@travelapp/core/buddy';
import { buddyRepo, getPrisma } from '@travelapp/db';
import { format, getMessages, isLocale, type Locale } from '@travelapp/i18n';
import { Toast } from '@/components/admin/ui';
import { PhoneForm } from '@/components/buddy/phone-form';
import { SiteFooter } from '@/components/site-footer';
import { discountNextPath } from '@/lib/discount-codes';
import { tipsNextPath } from '@/lib/travel-tips';
import { SiteHeader } from '@/components/site-header';
import { requireUser } from '@/lib/auth/session';
import { kycProvider, phoneVerifier } from '@/lib/buddy';
import { pageMetadata } from '@/lib/seo';
import { startIdentityAction } from '../actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/buddy/verify'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale).buddy;
  return pageMetadata(locale, {
    title: t.metaTitle,
    description: t.subtitle,
    path: '/buddy/verify',
    index: false,
  });
}

function Step({
  icon: Icon,
  title,
  done,
  children,
}: {
  icon: typeof Mail;
  title: string;
  done: boolean;
  children: React.ReactNode;
}) {
  return (
    <li
      className={`rounded-2xl bg-white p-5 shadow-soft ring-1 ${done ? 'ring-emerald-200' : 'ring-ink-100'}`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`grid size-10 shrink-0 place-items-center rounded-xl ${done ? 'bg-emerald-50 text-emerald-700' : 'bg-ink-50 text-ink-500'}`}
        >
          <Icon className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 font-semibold">
            {title}
            {done ? (
              <CheckCircle2 className="size-4 text-emerald-600" aria-hidden />
            ) : (
              <Circle className="size-4 text-ink-300" aria-hidden />
            )}
          </h2>
          {children}
        </div>
      </div>
    </li>
  );
}

export default async function BuddyPage({
  params,
  searchParams,
}: PageProps<'/[locale]/buddy/verify'>) {
  const { locale: l } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const sp = await searchParams;
  const user = await requireUser(locale, '/buddy/verify');
  const t = getMessages(locale);
  const b = t.buddy;
  const facts = await buddyRepo.trustFacts(getPrisma(), user.id);
  const dcNext = discountNextPath(locale, sp.next) ?? tipsNextPath(locale, sp.next);
  const verified = isBuddyVerified(facts);
  const kyc = kycProvider();
  const sms = phoneVerifier();
  const idState = facts.identity;
  const idLabel = idState === 'none' ? null : b.identity.state[idState];
  const canStart = idState !== 'approved' && idState !== 'review';
  const startLabel =
    idState === 'none'
      ? b.identity.start
      : idState === 'started'
        ? b.identity.continue
        : b.identity.retry;

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
            <Users className="size-6" aria-hidden />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{b.title}</h1>
            <p className="mt-1 text-ink-500">{b.subtitle}</p>
          </div>
        </div>

        <div className="mt-6">
          <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={b.toast} />
          {sp.error === 'tooMany' && (
            <p
              role="alert"
              className="mb-5 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200"
            >
              {b.errors.tooMany}
            </p>
          )}
        </div>

        {dcNext && facts.phoneVerified && (
          <p className="mb-5">
            <Link
              href={dcNext}
              className="inline-flex min-h-11 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
            >
              {dcNext.includes('/tips/') ? t.tips.write : t.discountCodes.back}
            </Link>
          </p>
        )}

        <section
          className={`flex items-start gap-3 rounded-2xl p-5 ring-1 ${verified ? 'bg-emerald-50 text-emerald-900 ring-emerald-200' : 'bg-brand-50 text-brand-900 ring-brand-100'}`}
        >
          <BadgeCheck className="mt-0.5 size-6 shrink-0" aria-hidden />
          <div>
            <p className="font-semibold">{verified ? b.status.ready : b.status.todo}</p>
            <p className="mt-0.5 text-sm">{verified ? b.status.readyText : b.status.todoText}</p>
          </div>
        </section>

        <ol className="mt-6 space-y-4">
          <Step icon={Mail} title={b.email.title} done={facts.emailVerified}>
            <p className="mt-1 text-sm break-words text-ink-500">
              {facts.emailVerified
                ? format(b.email.ok, { email: user.email ?? '' })
                : b.email.missing}
            </p>
          </Step>

          <Step icon={Smartphone} title={b.phone.title} done={facts.phoneVerified}>
            {facts.phone ? (
              <p className="mt-1 text-sm text-ink-500">
                {format(b.phone.ok, { phone: maskPhone(facts.phone) })}
              </p>
            ) : (
              <>
                <p className="mt-1 text-sm text-ink-500">{b.phone.hint}</p>
                {sms ? (
                  <PhoneForm locale={locale} t={b} next={dcNext} />
                ) : (
                  <p className="mt-3 text-sm text-amber-700">{b.errors.unavailable}</p>
                )}
              </>
            )}
          </Step>

          <Step icon={IdCard} title={b.identity.title} done={idState === 'approved'}>
            <p className="mt-1 text-sm text-ink-500">{b.identity.hint}</p>
            {idLabel && (
              <p className="mt-3 text-sm">
                <span className="rounded-full bg-ink-50 px-2.5 py-1 text-xs font-semibold text-ink-700 ring-1 ring-ink-200">
                  {idLabel}
                </span>
              </p>
            )}
            {idState === 'approved' && facts.over18 === false && (
              <p className="mt-3 flex items-center gap-2 text-sm text-rose-700">
                <AlertTriangle className="size-4" aria-hidden /> {b.age.under18}
              </p>
            )}
            {idState === 'approved' && facts.over18 === null && (
              <p className="mt-3 flex items-center gap-2 text-sm text-amber-700">
                <AlertTriangle className="size-4" aria-hidden /> {b.age.unknown}
              </p>
            )}
            {!kyc ? (
              <p className="mt-3 text-sm text-amber-700">{b.identity.unavailable}</p>
            ) : !facts.phoneVerified ? (
              <p className="mt-3 text-sm text-ink-500">{b.identity.needPhone}</p>
            ) : (
              canStart && (
                <form action={startIdentityAction} className="mt-4">
                  <input type="hidden" name="locale" value={locale} />
                  <button className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">
                    {startLabel}
                  </button>
                </form>
              )
            )}
          </Step>
        </ol>

        {verified && (
          <Link
            href={`/${locale}/buddy`}
            className="mt-8 flex items-center justify-center gap-2 rounded-2xl bg-brand-600 px-5 py-3.5 font-semibold text-white hover:bg-brand-700"
          >
            {b.nav.browse} <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
