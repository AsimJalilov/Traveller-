import Link from 'next/link';
import { ArrowLeft, Ban, LogIn, ShieldCheck, UserRound } from 'lucide-react';
import { bakuMonth, countryCityNames } from '@travelapp/core';
import { getPrisma, travelTipRepo } from '@travelapp/db';
import type { Locale, Messages } from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { countryOptions } from '@/lib/admin';
import type { AppUser } from '@/lib/auth/session';
import { TipForm, type TipFormValues } from './tip-form';
import { TipsDisclaimer, tipsSignInHref } from './ui';

function Gate({
  icon: Icon,
  text,
  cta,
  tone = 'brand',
}: {
  icon: typeof Ban;
  text: string;
  cta?: { href: string; label: string };
  tone?: 'brand' | 'rose';
}) {
  return (
    <div role="alert" className="rounded-group bg-surface p-6 ring-1 ring-separator">
      <p className="flex items-start gap-2 font-semibold text-ink-900">
        <Icon
          aria-hidden
          className={`mt-0.5 size-5 shrink-0 ${tone === 'rose' ? 'text-rose-700' : 'text-brand-700'}`}
        />
        {text}
      </p>
      {cta && (
        <Link
          href={cta.href}
          className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-on-fill hover:bg-brand-700"
        >
          {cta.label}
        </Link>
      )}
    </div>
  );
}

/** New / edit page body: the gates in spec order, then the form. */
export async function TipFormPage({
  m,
  locale,
  user,
  here,
  initial,
}: {
  m: Messages;
  locale: Locale;
  user: AppUser | null;
  /** This page's path (sign-in and phone verification come back here). */
  here: string;
  initial: TipFormValues;
}) {
  const t = m.tips;
  const edit = !!initial.id;
  let body: React.ReactNode;
  if (!user) {
    body = (
      <Gate
        icon={LogIn}
        text={t.gate.signIn}
        cta={{ href: tipsSignInHref(locale, here), label: t.gate.signInCta }}
      />
    );
  } else {
    const db = getPrisma();
    const status = await travelTipRepo.authorStatus(db, user.id);
    const gate = travelTipRepo.postingGate(status, { acceptTerms: true, edit });
    if (gate === 'suspended') body = <Gate icon={Ban} tone="rose" text={t.gate.suspended} />;
    else if (gate === 'phone_required')
      body = (
        <Gate
          icon={ShieldCheck}
          text={t.gate.phone}
          cta={{
            href: `/${locale}/buddy/verify?next=${encodeURIComponent(here)}`,
            label: t.gate.phoneCta,
          }}
        />
      );
    else if (gate === 'name_required')
      body = (
        <Gate
          icon={UserRound}
          text={t.gate.name}
          cta={{ href: `/${locale}/profile`, label: t.gate.nameCta }}
        />
      );
    else if (gate === 'published_limit')
      body = (
        <Gate
          icon={Ban}
          tone="rose"
          text={t.gate.publishedLimit}
          cta={{ href: `/${locale}/tips/mine`, label: t.mineLink }}
        />
      );
    else {
      const countries = await countryOptions(locale);
      const cities: Record<string, string[]> = {};
      for (const c of countries) {
        const names = countryCityNames(c.code).map((n) => n[locale]);
        if (names.length) cities[c.code] = names;
      }
      const typed = await db.travelTip.groupBy({
        by: ['countryCode', 'city'],
        where: { status: 'published', city: { not: null } },
        _count: { _all: true },
        orderBy: { _count: { city: 'desc' } },
        take: 2000,
      });
      for (const r of typed) {
        if (!r.city) continue;
        const list = (cities[r.countryCode] ??= []);
        if (!list.some((x) => x.toLowerCase() === r.city?.toLowerCase())) list.push(r.city);
      }
      body = (
        <>
          <p className="text-sm text-ink-700">{t.form.autoCheck}</p>
          <details className="rounded-xl bg-surface px-4 py-2 ring-1 ring-ink-200">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-ink-900">
              {t.form.whatNot}
            </summary>
            <ul className="list-disc space-y-1 pb-2 pl-5 text-sm text-ink-700">
              {t.form.whatNotItems.split(';').map((x) => (
                <li key={x}>{x.trim()}</li>
              ))}
            </ul>
          </details>
          <p className="text-sm text-ink-500">{t.nameNote}</p>
          <TipForm
            t={t}
            locale={locale}
            countries={countries.map((c) => ({ code: c.code, name: c.name }))}
            initial={initial}
            cities={cities}
            termsAccepted={status.termsAccepted}
            nowMonth={bakuMonth(new Date())}
          />
          <TipsDisclaimer text={t.disclaimer} small />
        </>
      );
    }
  }
  return (
    <>
      <SiteHeader locale={locale} t={m} user={user} />
      <main id="main" className="mx-auto w-full max-w-2xl space-y-5 px-4 py-8 sm:px-6 sm:py-10">
        <Link
          href={edit ? `/${locale}/tips/${initial.id}` : `/${locale}/tips`}
          className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {edit ? initial.title : t.title}
        </Link>
        <h1
          tabIndex={-1}
          className="text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem]"
        >
          {edit ? t.form.editTitle : t.form.title}
        </h1>
        {body}
      </main>
      <SiteFooter t={m} locale={locale} />
    </>
  );
}
