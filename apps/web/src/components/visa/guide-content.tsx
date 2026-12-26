import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Info,
  Lightbulb,
  XCircle,
} from 'lucide-react';
import type { MergedGuide } from '@travelapp/core';
import { RetryButton } from '@/components/retry-button';
import { formatMoney, plural, type Locale, type Messages } from '@travelapp/i18n';

type T = Messages['visaGuide'];

const external =
  'inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand-700 hover:underline';

/** Always-visible note at the top: guidance, not legal advice; the official site prevails. */
export function GuideDisclaimer({
  t,
  sourceUrl,
  illustrative,
}: {
  t: T;
  sourceUrl: string | null;
  illustrative: boolean;
}) {
  return (
    <div className="mt-4 space-y-3">
      {illustrative && (
        <p
          role="note"
          className="rounded-2xl border-2 border-dashed border-amber-400 bg-amber-50 p-4 text-sm font-semibold text-amber-900"
        >
          {t.illustrative}
        </p>
      )}
      <p className="flex gap-2 rounded-2xl bg-ink-50 p-4 text-sm leading-relaxed text-ink-700 ring-1 ring-ink-100">
        <Info className="mt-0.5 size-4 shrink-0 text-ink-500" aria-hidden />
        <span>
          {t.disclaimer}
          {sourceUrl && (
            <>
              {' '}
              <a
                href={sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${t.officialSource} (${t.opensNewTab})`}
                className="inline-flex min-h-11 items-center px-1 font-semibold text-brand-700 underline"
              >
                {t.officialSource}
              </a>
            </>
          )}
        </span>
      </p>
    </div>
  );
}

export function GuideSteps({ t, guide }: { t: T; guide: MergedGuide }) {
  return (
    <ol className="space-y-4">
      {guide.steps.map((s, i) => (
        <li key={i} className="flex gap-3">
          <span
            aria-hidden
            className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700"
          >
            {i + 1}
          </span>
          <div className="min-w-0">
            <h3 className="font-semibold text-ink-900">{s.title}</h3>
            <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-ink-700">
              {s.text}
            </p>
            {s.officialUrl && (
              <a
                href={s.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${t.officialLink}: ${s.title} (${t.opensNewTab})`}
                className={`${external} text-sm`}
              >
                {t.officialLink} <ExternalLink className="size-4" aria-hidden />
              </a>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function GuideFormSummary({
  t,
  locale,
  name,
  fieldCount,
  href,
  officialFormUrl,
}: {
  t: T;
  locale: Locale;
  name: string;
  fieldCount: number;
  href: string;
  officialFormUrl: string | null;
}) {
  return (
    <div className="rounded-2xl bg-ink-50 p-4 ring-1 ring-ink-100">
      <p className="flex items-start gap-2 font-semibold text-ink-900">
        <FileText className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
        <span>
          {name}
          <span className="block text-sm font-normal text-ink-500">
            {plural(locale, t.fieldCount, fieldCount)}
          </span>
        </span>
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Link
          href={href}
          className="inline-flex min-h-11 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
        >
          {t.formOpen}
        </Link>
        {officialFormUrl && (
          <a
            href={officialFormUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${t.officialForm} (${t.opensNewTab})`}
            className={`${external} text-sm`}
          >
            {t.officialForm} <ExternalLink className="size-4" aria-hidden />
          </a>
        )}
      </div>
    </div>
  );
}

export function GuideMistakes({ t, guide }: { t: T; guide: MergedGuide }) {
  return (
    <ul className="space-y-3">
      {guide.mistakes.map((m, i) => (
        <li key={i} className="rounded-2xl bg-ink-50/70 p-4 ring-1 ring-ink-100">
          <p className="flex gap-2 text-sm text-ink-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
            <span>
              <strong className="font-semibold">{t.mistakeWrong}:</strong> {m.wrong}
            </span>
          </p>
          <p className="mt-2 flex gap-2 text-sm text-ink-900">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
            <span>
              <strong className="font-semibold">{t.mistakeRight}:</strong> {m.right}
            </span>
          </p>
        </li>
      ))}
    </ul>
  );
}

export function GuideFees({ t, locale, guide }: { t: T; locale: Locale; guide: MergedGuide }) {
  const amount = (f: MergedGuide['fees'][number]) =>
    f.amountCents !== null && f.currency
      ? formatMoney(locale, f.amountCents, f.currency)
      : t.feeNotStated;
  return (
    <>
      {/* Phone: stacked rows; wider: a table. */}
      <dl className="space-y-3 sm:hidden">
        {guide.fees.map((f, i) => (
          <div key={i} className="rounded-2xl bg-ink-50/70 p-4 ring-1 ring-ink-100">
            <dt className="font-semibold text-ink-900">{f.category}</dt>
            <dd className="mt-1 text-sm text-ink-700">
              {t.feeAmount}: <span className="font-semibold">{amount(f)}</span>
            </dd>
            <dd className="text-sm text-ink-700">
              {t.feeProcessing}: {f.processing}
            </dd>
          </div>
        ))}
      </dl>
      <table className="hidden w-full text-left text-sm sm:table">
        <thead className="text-xs text-ink-500 uppercase">
          <tr>
            <th scope="col" className="py-2 pr-4">
              {t.feeCategory}
            </th>
            <th scope="col" className="py-2 pr-4">
              {t.feeAmount}
            </th>
            <th scope="col" className="py-2">
              {t.feeProcessing}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-100">
          {guide.fees.map((f, i) => (
            <tr key={i}>
              <th scope="row" className="py-3 pr-4 font-semibold text-ink-900">
                {f.category}
              </th>
              <td className="py-3 pr-4 whitespace-nowrap">{amount(f)}</td>
              <td className="py-3">{f.processing}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {guide.feesSourceUrl && (
        <a
          href={guide.feesSourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${t.feeSource} (${t.opensNewTab})`}
          className={`${external} mt-2 text-sm`}
        >
          {t.feeSource} <ExternalLink className="size-4" aria-hidden />
        </a>
      )}
    </>
  );
}

/**
 * "Bu səhifədə" index: a scrollable chip row at the top on phones (`chips`, hidden from lg),
 * the sticky side list from lg (`side`).
 */
export function GuideIndex({
  t,
  items,
  variant,
}: {
  t: T;
  items: { id: string; label: string }[];
  variant: 'chips' | 'side';
}) {
  if (variant === 'chips') {
    return (
      <nav aria-label={t.onThisPage} className="mt-4 lg:hidden">
        <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {items.map((i) => (
            <li key={i.id} className="shrink-0">
              <a
                href={`#${i.id}`}
                className="inline-flex min-h-11 items-center rounded-full bg-white px-4 text-sm font-semibold whitespace-nowrap text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
              >
                {i.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    );
  }
  return (
    <nav
      aria-label={t.onThisPage}
      className="hidden rounded-[1.75rem] bg-white p-5 shadow-soft ring-1 ring-ink-100 lg:sticky lg:top-24 lg:block"
    >
      <h2 className="text-sm font-semibold text-ink-500">{t.onThisPage}</h2>
      <ul className="mt-2 space-y-0.5">
        {items.map((i) => (
          <li key={i.id}>
            <a
              href={`#${i.id}`}
              className="flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-ink-700 hover:bg-ink-50"
            >
              {i.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** "Being prepared" note that says only what the page really shows, plus the official page. */
export function GuidePreparing({
  t,
  officialUrl,
  withList = false,
  text,
}: {
  t: T;
  officialUrl: string | null;
  withList?: boolean;
  text?: string;
}) {
  return (
    <div className="mt-4 flex gap-2 rounded-2xl bg-ink-50 p-4 text-sm text-ink-700 ring-1 ring-ink-100">
      <Info className="mt-0.5 size-4 shrink-0 text-ink-500" aria-hidden />
      <div>
        <p>{text ?? (withList ? t.preparingList : t.preparing)}</p>
        {officialUrl && (
          <a
            href={officialUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${t.officialPage} (${t.opensNewTab})`}
            className={`${external} text-sm`}
          >
            {t.officialPage} <ExternalLink className="size-4" aria-hidden />
          </a>
        )}
      </div>
    </div>
  );
}

export function GuideError({ t }: { t: T }) {
  return (
    <p
      role="alert"
      className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl bg-rose-50 p-4 text-sm text-rose-800 ring-1 ring-rose-200"
    >
      <XCircle className="size-4 shrink-0" aria-hidden />
      {t.error}
      <RetryButton label={t.retry} />
    </p>
  );
}

/**
 * Published guide documents (read-only: ticks are stored per checklist item, and these come
 * from the published snapshot). Each item links to the official page it was taken from.
 */
export function GuideDocuments({
  t,
  optionalLabel,
  extrasTitle,
  guide,
}: {
  t: T;
  optionalLabel: string;
  extrasTitle: string;
  guide: MergedGuide;
}) {
  // Official requirements first, then practical advice (never presented as a rule). Country
  // extras get their own heading only next to shared documents.
  const official = guide.documents.filter((d) => d.kind !== 'practical');
  const hasShared = official.some((d) => d.scope === 'shared');
  const groups = [
    {
      key: 'official',
      items: hasShared ? official.filter((d) => d.scope === 'shared') : official,
    },
    { key: 'country', items: hasShared ? official.filter((d) => d.scope === 'country') : [] },
    { key: 'practical', items: guide.documents.filter((d) => d.kind === 'practical') },
  ].filter((g) => g.items.length > 0);
  const labelled = groups.some((g) => g.key === 'practical');
  const title = (key: string) =>
    key === 'practical' ? t.docsPractical : key === 'country' ? extrasTitle : t.docsOfficial;
  return (
    <div className="mt-5 space-y-6">
      {groups.map((grp) => {
        const practical = grp.key === 'practical';
        const headed = labelled || grp.key === 'country';
        return (
          <div key={grp.key}>
            {headed && (
              <h3 className="mb-1 flex items-center gap-2 text-base font-semibold">
                {practical ? (
                  <Lightbulb className="size-5 shrink-0 text-amber-600" aria-hidden />
                ) : (
                  <FileText className="size-5 shrink-0 text-brand-600" aria-hidden />
                )}
                {title(grp.key)}
              </h3>
            )}
            {practical && <p className="mb-3 text-sm text-ink-500">{t.docsPracticalNote}</p>}
            <ul className={`space-y-3 ${headed && !practical ? 'mt-2' : ''}`}>
              {grp.items.map((d, i) => (
                <li
                  key={i}
                  className={`flex gap-3 rounded-2xl p-4 ring-1 ${
                    practical ? 'bg-amber-50 ring-amber-100' : 'bg-ink-50 ring-ink-100'
                  }`}
                >
                  {practical ? (
                    <Lightbulb className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden />
                  ) : (
                    <FileText className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold break-words text-ink-900">
                      {d.label}
                      {!practical && !d.required && (
                        <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-xs font-medium text-ink-600 ring-1 ring-ink-200">
                          {optionalLabel}
                        </span>
                      )}
                    </p>
                    {d.description && (
                      <p className="mt-1 text-sm leading-relaxed break-words text-ink-700">
                        {d.description}
                      </p>
                    )}
                    {d.sourceUrl && (
                      <a
                        href={d.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${t.officialSource}: ${d.label} (${t.opensNewTab})`}
                        className={`${external} text-sm`}
                      >
                        {t.officialSource} <ExternalLink className="size-4" aria-hidden />
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
