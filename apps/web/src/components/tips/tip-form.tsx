'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { ChevronDown, Info, Lightbulb } from 'lucide-react';
import {
  TITLE_MAX,
  TRAVEL_TIP_CATEGORIES,
  TRAVEL_TIP_LANGUAGES,
  countWords,
  guessTipLanguage,
  type TipField,
  type TipFieldError,
} from '@travelapp/core';
import { format, type Locale } from '@travelapp/i18n';
import { submitTipAction } from '@/app/[locale]/tips/actions';
import { Spinner, btn, input } from '@/components/expenses/expense-ui';
import { track } from '@/lib/track';
import { tipCodeText, tipFieldErrorText } from '@/lib/travel-tips-text';
import { TIP_CATEGORY_ICONS, type TipsT } from './ui';
import { WordCounter, wordBand } from './word-counter';

export interface TipFormValues {
  id?: string;
  countryCode: string;
  city: string;
  category: string;
  title: string;
  body: string;
  /** `YYYY-MM` or empty. */
  visitedMonth: string;
  language: string;
}

const FIELD_IDS: Record<TipField, string> = {
  country: 'tip-country',
  city: 'tip-city',
  category: 'tip-category-transport',
  title: 'tip-title',
  body: 'tip-body',
  visitedMonth: 'tip-visit-month',
  language: 'tip-language',
  declarations: 'tip-declare-ownExperience',
  terms: 'tip-terms',
  details: 'tip-body',
  reason: 'tip-body',
};

const DRAFT_KEY = (id?: string) => `travelapp:tip-draft:${id ?? 'new'}`;

/** The tip form: fields in spec order, live word counter, server checks on "Dərc et". */
export function TipForm({
  t,
  locale,
  countries,
  initial,
  cities,
  termsAccepted,
  nowMonth,
}: {
  t: TipsT;
  locale: Locale;
  countries: { code: string; name: string }[];
  initial: TipFormValues;
  /** City suggestions of the chosen country (names typed by members + airport cities). */
  cities: Record<string, string[]>;
  termsAccepted: boolean;
  /** `YYYY-MM` in Baku time (for the year / month lists). */
  nowMonth: string;
}) {
  const router = useRouter();
  const edit = !!initial.id;
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<TipFieldError[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const [pending, start] = useTransition();
  const [dirty, setDirty] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);
  const counterId = useId();
  const words = countWords(v.body);
  const countryName = countries.find((c) => c.code === v.countryCode)?.name ?? '';

  // Keep unsent text in sessionStorage (sign-in redirects or reloads do not lose it).
  useEffect(() => {
    if (edit) return;
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY());
      if (raw) {
        const d = JSON.parse(raw) as Partial<TipFormValues>;
        // After hydration (sessionStorage does not exist on the server).
        const id = requestAnimationFrame(() =>
          setV((x) => ({ ...x, ...d, countryCode: x.countryCode || d.countryCode || '' })),
        );
        return () => cancelAnimationFrame(id);
      }
    } catch {
      /* storage unavailable */
    }
  }, [edit]);
  useEffect(() => {
    if (!dirty) return;
    try {
      sessionStorage.setItem(DRAFT_KEY(initial.id), JSON.stringify(v));
    } catch {
      /* storage unavailable */
    }
  }, [v, dirty, initial.id]);
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);
  useEffect(() => {
    if (!pending) return;
    const id = setTimeout(() => setSlow(true), 3000);
    return () => clearTimeout(id);
  }, [pending]);

  const set = (k: keyof TipFormValues) => (val: string) => {
    setDirty(true);
    setV((x) => ({ ...x, [k]: val }));
  };
  const errFor = (f: TipField) => errors.find((e) => e.field === f);
  const errText = (f: TipField) => {
    const e = errFor(f);
    return e ? tipFieldErrorText(t, e, countryName) : null;
  };
  const describe = (f: TipField, ...extra: (string | false | undefined)[]) =>
    [errFor(f) ? `${FIELD_IDS[f]}-error` : '', ...extra].filter(Boolean).join(' ') || undefined;

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setSlow(false);
    start(async () => {
      setError(null);
      try {
        const r = await submitTipAction(null, fd);
        if (r?.ok) {
          if (!edit)
            track('travel_tip_posted', {
              country: v.countryCode,
              category: v.category,
              language: v.language,
            });
          setDirty(false);
          try {
            sessionStorage.removeItem(DRAFT_KEY(initial.id));
          } catch {
            /* storage unavailable */
          }
          router.push(`/${locale}/tips/${r.ok.id}?${edit ? 'saved' : 'published'}=1`);
          return;
        }
        setErrors(r?.errors ?? []);
        const first = r?.errors?.[0];
        if (first)
          track('travel_tip_refused', {
            code: first.code === 'off_topic' ? `off_topic:${first.reason ?? ''}` : first.code,
          });
        if (r?.error === 'unauthorized') {
          router.push(
            `/${locale}/sign-in?next=${encodeURIComponent(window.location.pathname + window.location.search)}`,
          );
          return;
        }
        setError(r?.error ? tipCodeText(t, r.error) : null);
      } catch {
        setErrors([]);
        setError(t.errors.network);
      }
      requestAnimationFrame(() => summaryRef.current?.focus());
    });
  };

  const [nowY, nowM] = nowMonth.split('-').map(Number) as [number, number];
  const years = [nowY, nowY - 1, nowY - 2, nowY - 3];
  const [visitY = '', visitM = ''] = v.visitedMonth ? v.visitedMonth.split('-') : [];
  const setVisit = (y: string, m: string) => set('visitedMonth')(y || m ? `${y}-${m}` : '');
  const guess = words >= 30 ? guessTipLanguage(v.body) : null;
  const mismatch = guess && v.language && guess !== v.language ? guess : null;
  const prompts = t.form.prompts.split(' · ');
  const rules = [t.form.rule1, t.form.rule2, t.form.rule3, t.form.rule4, t.form.rule5];
  const cityList = cities[v.countryCode] ?? [];
  const hasSummary = errors.length > 0 || !!error;
  const topicError = errors.find((e) => e.code === 'off_topic');

  return (
    <form onSubmit={submit} noValidate className="space-y-6" aria-busy={pending || undefined}>
      {initial.id && <input type="hidden" name="id" value={initial.id} />}

      <div
        ref={summaryRef}
        tabIndex={-1}
        role="alert"
        className={
          hasSummary
            ? 'rounded-2xl bg-rose-50 p-4 text-rose-900 ring-1 ring-rose-200 focus:outline-2 focus:outline-rose-600'
            : 'sr-only'
        }
      >
        {hasSummary && (
          <>
            <p className="font-bold">{edit ? t.form.refusedEdit : t.form.refusedTitle}</p>
            {error && <p className="mt-1 text-sm">{error}</p>}
            {errors.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {errors.map((e, i) => (
                  <li key={`${e.field}-${i}`}>
                    <a href={`#${FIELD_IDS[e.field]}`} className="underline underline-offset-2">
                      {tipFieldErrorText(t, e, countryName)}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            {(errors.length > 0 || error) && <p className="mt-2 text-sm">{t.form.textKept}</p>}
          </>
        )}
      </div>

      <fieldset disabled={pending} className="space-y-6">
        {/* Ölkə */}
        <div>
          <label htmlFor="tip-country" className="block text-sm font-semibold text-ink-900">
            {t.form.country}
          </label>
          {edit ? (
            <>
              <input type="hidden" name="countryCode" value={v.countryCode} />
              <p id="tip-country" className="mt-1.5 text-base text-ink-900">
                {countryName}
              </p>
            </>
          ) : (
            <select
              id="tip-country"
              name="countryCode"
              value={v.countryCode}
              onChange={(e) => set('countryCode')(e.target.value)}
              aria-invalid={errFor('country') ? true : undefined}
              aria-describedby={describe('country')}
              className={input}
            >
              <option value="">{t.form.countryPlaceholder}</option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          <FieldError id="tip-country-error" text={errText('country')} />
        </div>

        {/* Şəhər */}
        <div>
          <label htmlFor="tip-city" className="block text-sm font-semibold text-ink-900">
            {t.form.city}{' '}
            <span className="font-normal text-ink-500">{`(${t.form.cityOptional})`}</span>
          </label>
          <p id="tip-city-hint" className="mt-0.5 text-sm text-ink-500">
            {t.form.cityHint}
          </p>
          <input
            id="tip-city"
            name="city"
            value={v.city}
            onChange={(e) => set('city')(e.target.value)}
            list="tip-city-list"
            autoComplete="off"
            maxLength={60}
            aria-invalid={errFor('city') ? true : undefined}
            aria-describedby={describe('city', 'tip-city-hint')}
            className={input}
          />
          <datalist id="tip-city-list" aria-label={t.form.citySuggestions}>
            {cityList.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <FieldError id="tip-city-error" text={errText('city')} />
        </div>

        {/* Kateqoriya */}
        <fieldset aria-describedby={describe('category')}>
          <legend className="text-sm font-semibold text-ink-900">{t.form.category}</legend>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {TRAVEL_TIP_CATEGORIES.map((c) => {
              const Icon = TIP_CATEGORY_ICONS[c] ?? Lightbulb;
              return (
                <label
                  key={c}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-surface px-3 py-2 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 has-checked:bg-brand-50 has-checked:text-brand-800 has-checked:ring-2 has-checked:ring-brand-600 has-focus-visible:outline-2 has-focus-visible:outline-brand-600"
                >
                  <input
                    id={`tip-category-${c}`}
                    type="radio"
                    name="category"
                    value={c}
                    checked={v.category === c}
                    onChange={() => set('category')(c)}
                    className="sr-only"
                  />
                  <Icon aria-hidden className="size-4 shrink-0" />
                  {t.categories[c]}
                </label>
              );
            })}
          </div>
          <FieldError id="tip-category-error" text={errText('category')} />
        </fieldset>

        {/* Başlıq */}
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="tip-title" className="block text-sm font-semibold text-ink-900">
              {t.form.titleField}
            </label>
            <span id="tip-title-count" className="text-sm text-ink-500">
              {format(t.form.titleChars, { count: [...v.title].length })}
            </span>
          </div>
          <input
            id="tip-title"
            name="title"
            value={v.title}
            onChange={(e) => set('title')(e.target.value)}
            maxLength={TITLE_MAX + 20}
            aria-invalid={errFor('title') ? true : undefined}
            aria-describedby={describe('title', 'tip-title-count')}
            className={input}
          />
          <FieldError id="tip-title-error" text={errText('title')} />
        </div>

        {/* Məsləhət */}
        <div>
          <label htmlFor="tip-body" className="block text-sm font-semibold text-ink-900">
            {t.form.body}
          </label>
          <p id="tip-body-hint" className="mt-0.5 text-sm text-ink-500">
            {t.form.bodyHint}
          </p>
          <div className="mt-2 rounded-xl bg-ink-100/60 px-3 py-2 text-sm text-ink-700">
            <p className="font-semibold">{t.form.promptsLabel}</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {prompts.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
          <textarea
            id="tip-body"
            name="body"
            value={v.body}
            onChange={(e) => {
              set('body')(e.target.value);
              const el = e.currentTarget;
              el.style.height = 'auto';
              el.style.height = `${Math.min(el.scrollHeight, 30 * 28)}px`;
            }}
            rows={14}
            lang={v.language || undefined}
            aria-invalid={errFor('body') || wordBand(words) === 'over' ? true : undefined}
            aria-describedby={describe('body', 'tip-body-hint', counterId)}
            className={`${input} min-h-[22rem] py-3 leading-7`}
          />
          <WordCounter t={t} count={words} id={counterId} />
          <FieldError id="tip-body-error" text={errText('body')} />
          {topicError && <p className="mt-1 text-sm text-ink-700">{t.form.textKept}</p>}
        </div>

        {/* Nə vaxt olmusunuz? */}
        <fieldset aria-describedby={describe('visitedMonth')}>
          <legend className="text-sm font-semibold text-ink-900">{t.form.visitedMonth}</legend>
          <input type="hidden" name="visitYear" value={visitY} />
          <input type="hidden" name="visitMonth" value={visitM} />
          <div className="mt-1.5 grid grid-cols-2 gap-3 sm:max-w-sm">
            <div>
              <label htmlFor="tip-visit-month" className="text-sm text-ink-700">
                {t.form.month}
              </label>
              <select
                id="tip-visit-month"
                value={visitM}
                onChange={(e) => setVisit(visitY, e.target.value)}
                aria-invalid={errFor('visitedMonth') ? true : undefined}
                className={input}
              >
                <option value="">—</option>
                {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((m) => (
                  <option key={m} value={m} disabled={Number(visitY) === nowY && Number(m) > nowM}>
                    {(t.months as Record<string, string>)[String(Number(m))]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tip-visit-year" className="text-sm text-ink-700">
                {t.form.year}
              </label>
              <select
                id="tip-visit-year"
                value={visitY}
                onChange={(e) => setVisit(e.target.value, visitM)}
                aria-invalid={errFor('visitedMonth') ? true : undefined}
                className={input}
              >
                <option value="">—</option>
                {years.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <FieldError id="tip-visit-month-error" text={errText('visitedMonth')} />
        </fieldset>

        {/* Dil */}
        <div>
          <label htmlFor="tip-language" className="block text-sm font-semibold text-ink-900">
            {t.form.language}
          </label>
          {edit ? (
            <>
              <input type="hidden" name="language" value={v.language} />
              <p id="tip-language" className="mt-1.5 text-base text-ink-900">
                {(t.languages as Record<string, string>)[v.language]}
              </p>
            </>
          ) : (
            <select
              id="tip-language"
              name="language"
              value={v.language}
              onChange={(e) => set('language')(e.target.value)}
              aria-invalid={errFor('language') ? true : undefined}
              aria-describedby={describe('language', mismatch ? 'tip-language-hint' : undefined)}
              className={`${input} sm:max-w-sm`}
            >
              {TRAVEL_TIP_LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {t.languages[l]}
                </option>
              ))}
            </select>
          )}
          {mismatch && !edit && (
            <p
              id="tip-language-hint"
              className="mt-1.5 flex items-start gap-1.5 text-sm text-ink-700"
            >
              <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
              {format(t.form.languageMismatch, { language: t.languageIn[mismatch] })}
            </p>
          )}
          <FieldError id="tip-language-error" text={errText('language')} />
        </div>

        {!edit && (
          <fieldset aria-describedby={describe('declarations')}>
            <legend className="text-sm font-semibold text-ink-900">
              {t.form.declarationsLegend}
            </legend>
            <div className="mt-2 space-y-2">
              {(['ownExperience', 'noPersonalData'] as const).map((d) => (
                <label key={d} className="flex min-h-11 items-start gap-3 text-sm text-ink-900">
                  <input
                    id={`tip-declare-${d}`}
                    type="checkbox"
                    name={`declare_${d}`}
                    onChange={() => setDirty(true)}
                    className="mt-0.5 size-5 shrink-0 accent-brand-600"
                  />
                  {t.form[d]}
                </label>
              ))}
            </div>
            <FieldError id="tip-declare-ownExperience-error" text={errText('declarations')} />
          </fieldset>
        )}

        {!edit && !termsAccepted && (
          <div>
            <details className="group rounded-xl bg-surface px-4 py-2 ring-1 ring-ink-200">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-semibold text-ink-900">
                {t.form.termsToggle}
                <ChevronDown aria-hidden className="size-4 transition group-open:rotate-180" />
              </summary>
              <ul className="list-disc space-y-1 pb-2 pl-5 text-sm text-ink-700">
                {rules.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </details>
            <label className="mt-3 flex min-h-11 items-start gap-3 text-sm text-ink-900">
              <input
                id="tip-terms"
                type="checkbox"
                name="acceptTerms"
                aria-describedby={describe('terms')}
                className="mt-0.5 size-5 shrink-0 accent-brand-600"
              />
              {t.form.terms}
            </label>
            <FieldError id="tip-terms-error" text={errText('terms')} />
          </div>
        )}
      </fieldset>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <button type="submit" disabled={pending} className={`${btn.primary} sm:min-w-44`}>
          <Spinner on={pending} />
          {pending ? t.form.checking : edit ? t.form.publishEdit : t.form.publish}
        </button>
        <p aria-live="polite" className="text-sm text-ink-500">
          {pending && slow ? t.form.checkingSlow : ''}
        </p>
      </div>
    </form>
  );
}

function FieldError({ id, text }: { id: string; text: string | null }) {
  if (!text) return null;
  return (
    <p id={id} className="mt-1.5 text-sm font-semibold text-rose-700">
      {text}
    </p>
  );
}
