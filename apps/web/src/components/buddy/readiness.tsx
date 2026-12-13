import Link from 'next/link';
import { BadgeCheck, ShieldOff, UserRound } from 'lucide-react';
import type { Locale, Messages } from '@travelapp/i18n';

/** Tells a member what's missing before they can share plans or ask to join. */
export function ReadinessBanner({
  locale,
  t,
  verified,
  hasName,
  suspended = false,
}: {
  locale: Locale;
  t: Messages['buddy'];
  verified: boolean;
  hasName: boolean;
  suspended?: boolean;
}) {
  if (suspended)
    return (
      <p
        role="status"
        className="flex items-start gap-3 rounded-2xl bg-rose-50 p-4 text-sm text-rose-900 ring-1 ring-rose-200"
      >
        <ShieldOff className="size-5 shrink-0" aria-hidden />
        {t.suspended}
      </p>
    );
  if (verified && hasName) return null;
  const [Icon, text, cta, href] = !verified
    ? [BadgeCheck, t.plans.needVerify, t.plans.verifyCta, `/${locale}/buddy/verify`]
    : [UserRound, t.plans.needName, t.plans.nameCta, `/${locale}/profile`];
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-brand-50 p-4 text-brand-900 ring-1 ring-brand-100 sm:flex-row sm:items-center">
      <Icon className="size-6 shrink-0" aria-hidden />
      <p className="flex-1 text-sm">{text}</p>
      <Link
        href={href}
        className="rounded-xl bg-brand-600 px-4 py-2 text-center text-sm font-semibold text-white hover:bg-brand-700"
      >
        {cta}
      </Link>
    </div>
  );
}
