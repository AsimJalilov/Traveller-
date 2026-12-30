import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  IdCard,
  Info,
  XCircle,
} from 'lucide-react';
import type { CountryPassportCheck, TripPassportCheck } from '@travelapp/core';
import { format, passportDay, plural, type Locale, type Messages } from '@travelapp/i18n';

type Tp = Messages['passportValidity'];

export interface PassportRuleView {
  basis: 'arrival' | 'departure';
  extraMonths: number;
  blankPages: number | null;
  idCardAccepted: boolean;
  sourceUrl: string;
}

/** "Girişdən sonra 6 ay etibarlı olmalıdır" / "Bütün səfər boyu etibarlı olmalıdır". */
export function ruleReason(tp: Tp, r: Pick<PassportRuleView, 'basis' | 'extraMonths'>) {
  if (r.basis === 'departure' && r.extraMonths === 0) return tp.reason.stay;
  return format(tp.reason[r.basis], { m: r.extraMonths });
}

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

export function SourceLink({ tp, url }: { tp: Tp; url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-700 underline-offset-2 hover:underline"
    >
      <ExternalLink className="size-3.5" aria-hidden />
      {tp.source} · {hostOf(url)}
    </a>
  );
}

/** "{date} tarixinədək gedə bilərsiniz" (arrival) / "… qayıtmalısınız" (departure). */
export const latestDayText = (
  tp: Tp,
  locale: Locale,
  basis: 'arrival' | 'departure',
  day: string,
) =>
  format(basis === 'arrival' ? tp.goBy : tp.returnBy, {
    date: passportDay(locale, day),
  });

/** Country page: "Pasport tələbi" block (web). */
export function CountryPassportBlock({
  tp,
  locale,
  rule,
  check,
  signedIn,
  visaSourceUrl,
}: {
  tp: Tp;
  locale: Locale;
  rule: PassportRuleView | null;
  /** The viewer's check (signed in), else null. */
  check: CountryPassportCheck | null;
  signedIn: boolean;
  visaSourceUrl?: string | null;
}) {
  const expired = check?.status === 'expired';
  if (!rule) {
    return (
      <section
        aria-label={tp.blockTitle}
        className="flex items-start gap-3 rounded-2xl bg-ink-50 p-4 text-sm text-ink-700 ring-1 ring-ink-100"
      >
        {expired ? (
          <XCircle className="mt-0.5 size-5 shrink-0 text-rose-700" aria-hidden />
        ) : (
          <Info className="mt-0.5 size-5 shrink-0 text-ink-500" aria-hidden />
        )}
        <div className="min-w-0">
          <h3 className="font-semibold text-ink-900">{tp.blockTitle}</h3>
          {expired && <p className="mt-1 font-semibold text-rose-800">{tp.expired}</p>}
          <p className="mt-1">{tp.noRule}</p>
          {visaSourceUrl && <SourceLink tp={tp} url={visaSourceUrl} />}
        </div>
      </section>
    );
  }
  const status = check?.status;
  const tone =
    status === 'blocked' || status === 'expired'
      ? 'bg-rose-50 ring-rose-200'
      : status === 'soon'
        ? 'bg-amber-50 ring-amber-200'
        : 'bg-surface ring-ink-100';
  return (
    <section aria-label={tp.blockTitle} className={`rounded-2xl p-4 text-sm ring-1 ${tone}`}>
      <h3 className="flex items-center gap-2 font-semibold text-ink-900">
        <IdCard className="size-5 shrink-0 text-ink-500" aria-hidden /> {tp.blockTitle}
      </h3>
      {check && status === 'blocked' && (
        <p className="mt-2 flex items-start gap-2 font-semibold text-rose-800">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {tp.blocked}
        </p>
      )}
      {check && status === 'expired' && (
        <p className="mt-2 flex items-start gap-2 font-semibold text-rose-800">
          <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> {tp.expired}
        </p>
      )}
      {check && (status === 'ok' || status === 'soon') && check.latestDay && (
        <p
          className={`mt-2 flex items-start gap-2 font-semibold ${status === 'soon' ? 'text-amber-800' : 'text-emerald-800'}`}
        >
          {status === 'soon' ? (
            <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
          ) : (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          )}
          <span>
            {format(tp.okCountry, {
              when: latestDayText(tp, locale, rule.basis, check.latestDay),
            })}
            {status === 'soon' && ` · ${tp.soonSuffix}`}
          </span>
        </p>
      )}
      <p className="mt-2 text-ink-700">
        {ruleReason(tp, rule)}
        {rule.blankPages ? ` · ${format(tp.blankPages, { n: rule.blankPages })}` : ''}
      </p>
      {rule.idCardAccepted && <p className="mt-1 text-ink-700">{tp.idCard}</p>}
      <div className="mt-1 flex flex-wrap items-center gap-x-4">
        <SourceLink tp={tp} url={rule.sourceUrl} />
        {signedIn && check?.status === 'no_expiry' && (
          <Link
            href={`/${locale}/profile#passport`}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 underline-offset-2 hover:underline"
          >
            {tp.addDateCheck}
          </Link>
        )}
      </div>
      <p className="mt-1 text-xs text-ink-500">{tp.disclaimer}</p>
    </section>
  );
}

/** Full sentence for a trip's check (card text and chip aria-label). */
export function tripCheckSentence(
  tp: Tp,
  locale: Locale,
  check: TripPassportCheck,
  expiresOn: string | null,
): string {
  const day = (d: string | null | undefined) => (d ? passportDay(locale, d) : '');
  switch (check.status) {
    case 'fails':
      return format(tp.tripFails, { required: day(check.requiredUntil), expiry: day(expiresOn) });
    case 'ends_during_trip':
      return format(tp.tripEnds, { expiry: day(expiresOn) });
    case 'expired':
      return tp.expired;
    case 'tight':
      return format(tp.tripTight, { n: check.marginDays ?? 0 });
    case 'ok':
      return format(tp.tripOk, { required: day(check.requiredUntil) });
    case 'no_rule':
      return tp.noRuleTrip;
    case 'no_expiry':
      return tp.tripAddDate;
  }
}

const PROBLEM = new Set(['fails', 'ends_during_trip', 'expired']);

/** Səfərlərim row chip: only for problems (amber) and tight (ink). */
export function TripPassportChip({
  tp,
  locale,
  check,
  expiresOn,
}: {
  tp: Tp;
  locale: Locale;
  check: TripPassportCheck | null | undefined;
  expiresOn: string | null;
}) {
  if (!check || (!PROBLEM.has(check.status) && check.status !== 'tight')) return null;
  const problem = PROBLEM.has(check.status);
  return (
    <span
      role="img"
      aria-label={tripCheckSentence(tp, locale, check, expiresOn)}
      title={tripCheckSentence(tp, locale, check, expiresOn)}
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${problem ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-ink-50 text-ink-700 ring-ink-200'}`}
    >
      {problem ? (
        <AlertTriangle className="size-3" aria-hidden />
      ) : (
        <Clock className="size-3" aria-hidden />
      )}
      {tp.chip}
    </span>
  );
}

/** Trip page card, under the visa warning. */
export function TripPassportCard({
  tp,
  locale,
  check,
  rule,
  expiresOn,
}: {
  tp: Tp;
  locale: Locale;
  check: TripPassportCheck;
  rule: PassportRuleView | null;
  expiresOn: string | null;
}) {
  const text = tripCheckSentence(tp, locale, check, expiresOn);
  if (check.status === 'no_expiry')
    return (
      <Link
        href={`/${locale}/profile#passport`}
        className="flex min-h-11 items-center gap-2 rounded-2xl bg-surface px-4 py-3 text-sm font-semibold text-brand-700 ring-1 ring-ink-100 hover:bg-ink-50"
      >
        <IdCard className="size-4 shrink-0" aria-hidden /> {text}
      </Link>
    );
  if (check.status === 'ok')
    return (
      <p className="flex items-start gap-2 px-1 text-sm text-emerald-800">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden /> {text}
      </p>
    );
  if (check.status === 'no_rule')
    return (
      <p className="flex items-start gap-2 rounded-2xl bg-ink-50 px-4 py-3 text-sm text-ink-700 ring-1 ring-ink-100">
        <Info className="mt-0.5 size-4 shrink-0 text-ink-500" aria-hidden /> {text}
      </p>
    );
  const problem = PROBLEM.has(check.status);
  return (
    <div
      role={problem ? 'alert' : undefined}
      className={`rounded-2xl px-4 py-3 text-sm ring-1 ${problem ? 'bg-amber-50 text-amber-900 ring-amber-200' : 'bg-ink-50 text-ink-900 ring-ink-200'}`}
    >
      <p className="flex items-start gap-2 font-semibold">
        {problem ? (
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
        ) : (
          <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
        )}
        {text}
      </p>
      {rule && <p className="mt-1 pl-6">{ruleReason(tp, rule)}</p>}
      {check.idCardOk && <p className="mt-1 pl-6">{tp.idCard}</p>}
      <div className="flex flex-wrap items-center gap-x-4 pl-6">
        {rule && <SourceLink tp={tp} url={rule.sourceUrl} />}
        <Link
          href={`/${locale}/passport`}
          className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2"
        >
          {tp.title}
        </Link>
      </div>
      <p className="mt-1 pl-6 text-xs opacity-80">{tp.disclaimer}</p>
    </div>
  );
}

/** Home country list banner: shown only when ≥ 1 country is blocked or the passport expired. */
export function PassportBanner({
  tp,
  locale,
  blockedCount,
  expired,
}: {
  tp: Tp;
  locale: Locale;
  blockedCount: number;
  expired: boolean;
}) {
  if (!expired && blockedCount < 1) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
      <AlertTriangle className="size-4 shrink-0" aria-hidden />
      <span className="font-semibold">
        {expired ? tp.expired : plural(locale, tp.banner, blockedCount)}
      </span>
      <Link
        href={`/${locale}/passport`}
        className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2"
      >
        {tp.seeList}
      </Link>
    </div>
  );
}

/** "Pasport" chip after a blocked country's name in the home list. */
export function BlockedCountryChip({ tp, label }: { tp: Tp; label: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 ring-inset"
    >
      <AlertTriangle className="size-3" aria-hidden />
      {tp.chip}
    </span>
  );
}
