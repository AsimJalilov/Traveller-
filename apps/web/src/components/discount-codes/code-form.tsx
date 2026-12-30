'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useId, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, Ban, ChevronDown, Ticket, Users } from 'lucide-react';
import {
  BRAND_MAX,
  CODE_MAX,
  CONDITIONS_MAX,
  DISCOUNT_CODE_CATEGORIES,
  DISCOUNT_CODE_LIMITS,
  addDays,
  discountToday,
  validateBrand,
  validateCode,
  validateConditions,
  validateExpiry,
  validatePercent,
} from '@travelapp/core';
import { format, plural, type Locale } from '@travelapp/i18n';
import {
  createCodeAction,
  editCodeAction,
  type DcFormState,
} from '@/app/[locale]/discount-codes/actions';
import { Spinner, btn } from '@/components/expenses/expense-ui';
import type { DcT } from './code-card';
import { CATEGORY_ICONS, Disclaimer } from './ui';

type FieldName =
  | 'category'
  | 'brand'
  | 'code'
  | 'validUntil'
  | 'percent'
  | 'conditions'
  | 'declarations'
  | 'terms';
const ORDER: FieldName[] = [
  'category',
  'brand',
  'code',
  'validUntil',
  'percent',
  'conditions',
  'declarations',
  'terms',
];

const inputCls =
  'mt-1.5 block min-h-11 w-full rounded-xl border-0 bg-surface px-3 text-base text-ink-900 ring-1 ring-ink-200 placeholder:text-ink-500 focus:ring-2 focus:ring-brand-600 focus:outline-none aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-rose-500';

export interface FormInitial {
  id?: string;
  category: string | null;
  brand: string;
  code: string;
  validUntil: string;
  percent: string;
  conditions: string;
  kind: 'public' | 'single_use';
  /** Edit after the first reveal: only an earlier expiry. */
  locked?: boolean;
}

function FieldError({ id, text }: { id: string; text: string | null }) {
  if (!text) return null;
  return (
    <p id={id} className="mt-1.5 flex items-start gap-1.5 text-sm font-medium text-rose-700">
      <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>{text}</span>
    </p>
  );
}

function Counter({ n, max }: { n: number; max: number }) {
  const left = max - n;
  return (
    <span aria-live={left <= 20 ? 'polite' : 'off'} className="text-xs text-ink-500 tabular-nums">
      {`${n} / ${max}`}
    </span>
  );
}

export function DiscountCodeForm({
  t,
  locale,
  mode,
  initial,
  termsAccepted,
  brands,
}: {
  t: DcT;
  locale: Locale;
  mode: 'new' | 'edit';
  initial: FormInitial;
  termsAccepted: boolean;
  /** Brands already used per category (suggestions only). */
  brands: Record<string, string[]>;
}) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [declared, setDeclared] = useState({ transferable: false, notPaid: false, free: false });
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [summary, setSummary] = useState<number | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const summaryRef = useRef<HTMLParagraphElement>(null);
  const uid = useId();
  const id = (f: string) => `${uid}-${f}`;
  const today = discountToday();
  const maxDay = initial.locked
    ? initial.validUntil
    : addDays(today, DISCOUNT_CODE_LIMITS.maxDaysAhead);

  const text = (code: string | undefined, match?: string) => {
    if (!code) return null;
    const base = (t.errors as Record<string, string>)[code] ?? t.errors.invalid;
    return match ? `${base} ${format(t.errors.noLinksMatch, { match })}` : base;
  };

  const check = (f: FieldName, val: typeof v = v): string | null => {
    switch (f) {
      case 'category':
        return mode === 'edit' || val.category ? null : text('categoryRequired');
      case 'brand': {
        if (initial.locked) return null;
        const r = validateBrand(val.brand);
        if (r.ok) return null;
        return r.error === 'noLinks'
          ? `${text('noLinks', r.match)} ${t.form.brandNoDomain}`
          : text(r.error, r.match);
      }
      case 'code': {
        if (mode === 'edit') return null;
        const r = validateCode(val.code);
        return r.ok ? null : text(r.error, r.match);
      }
      case 'validUntil': {
        const r = validateExpiry(val.validUntil, new Date(), { max: maxDay });
        if (r.ok) return null;
        return text(initial.locked && r.error === 'expiryTooFar' ? 'lockedAfterReveal' : r.error);
      }
      case 'percent': {
        if (initial.locked) return null;
        const r = validatePercent(val.percent);
        return r.ok ? null : text(r.error);
      }
      case 'conditions': {
        if (initial.locked) return null;
        const r = validateConditions(val.conditions);
        return r.ok ? null : text(r.error, r.match);
      }
      case 'declarations':
        return mode === 'edit' || (declared.transferable && declared.notPaid && declared.free)
          ? null
          : text('declarationsRequired');
      case 'terms':
        return mode === 'edit' || termsAccepted || terms ? null : text('termsRequired');
    }
  };

  const blur = (f: FieldName) => setErrors((e) => ({ ...e, [f]: check(f) ?? undefined }));
  const set = (f: keyof FormInitial, value: string) => {
    setV((x) => ({ ...x, [f]: value }));
    if (errors[f as FieldName]) setErrors((e) => ({ ...e, [f]: undefined }));
  };

  const focusFirst = (errs: Partial<Record<FieldName, string>>) => {
    const first = ORDER.find((f) => errs[f]);
    if (!first) return;
    const el = formRef.current?.querySelector<HTMLElement>(`[data-field="${first}"]`);
    el?.focus();
  };

  // Server answer: field errors, a code-level error, or success.
  function onResult(state: DcFormState) {
    if (!state) return;
    if (state.ok) {
      if (mode === 'edit') router.push(`/${locale}/discount-codes/${state.ok.id}?toast=saved`);
      else if (state.ok.status === 'published')
        router.push(`/${locale}/discount-codes/${state.ok.id}?toast=posted`);
      else router.push(`/${locale}/discount-codes/mine?toast=pending&highlight=${state.ok.id}`);
      return;
    }
    if (state.errors) {
      const errs: Partial<Record<FieldName, string>> = {};
      for (const [f, code] of Object.entries(state.errors)) {
        const key = f as FieldName;
        const base = text(code, state.matches?.[f]);
        errs[key] =
          key === 'brand' && code === 'noLinks'
            ? `${base} ${t.form.brandNoDomain}`
            : (base ?? undefined);
      }
      setErrors(errs);
      const n = Object.values(errs).filter(Boolean).length;
      setSummary(n || null);
      focusFirst(errs);
    } else if (state.error) {
      setSummary(null);
      requestAnimationFrame(() => summaryRef.current?.focus());
    }
  }

  const [state, dispatch, pending] = useActionState<DcFormState, FormData>(async (prev, fd) => {
    const r = await (mode === 'new' ? createCodeAction : editCodeAction)(prev, fd);
    onResult(r);
    return r;
  }, null);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const errs: Partial<Record<FieldName, string>> = {};
    for (const f of ORDER) {
      const m = check(f);
      if (m) errs[f] = m;
    }
    setErrors(errs);
    const n = Object.keys(errs).length;
    if (n) {
      setSummary(n);
      focusFirst(errs);
      return;
    }
    setSummary(null);
    dispatch(new FormData(e.currentTarget));
  };

  const described = (f: FieldName, hint = true) =>
    [hint ? id(`${f}-hint`) : null, errors[f] ? id(`${f}-err`) : null].filter(Boolean).join(' ') ||
    undefined;

  const codeError = state?.error;
  const topBox: ReactNode =
    codeError === 'duplicate' ? (
      <>
        {t.errors.duplicate}{' '}
        {state?.duplicateId && (
          <Link
            href={`/${locale}/discount-codes/${state.duplicateId}`}
            className="font-semibold underline"
          >
            {t.errors.viewExisting}
          </Link>
        )}
      </>
    ) : codeError === 'active_limit' ? (
      <>
        {t.errors.activeLimit}{' '}
        <Link href={`/${locale}/discount-codes/mine`} className="font-semibold underline">
          {t.mine}
        </Link>
      </>
    ) : codeError ? (
      ((
        {
          daily_limit: t.errors.dailyLimit,
          rate_limited: t.errors.rateLimited,
          suspended: t.errors.suspended,
          phone_required: t.errors.phoneRequired,
          locked_after_reveal: t.errors.lockedAfterReveal,
          not_found: t.errors.gone,
        } as Record<string, string>
      )[codeError] ?? t.errors.actionError)
    ) : null;

  const catName = (c: string) => (t.categories as Record<string, string>)[c] ?? c;
  const suggestions = v.category ? (brands[v.category] ?? []) : [];

  return (
    <form ref={formRef} action={dispatch} onSubmit={submit} noValidate className="space-y-6">
      <input type="hidden" name="locale" value={locale} />
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      {initial.locked && <input type="hidden" name="locked" value="1" />}

      {summary !== null && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 ring-1 ring-rose-200"
        >
          <AlertCircle aria-hidden className="size-4 shrink-0" />
          {plural(locale, t.form.errorSummary, summary)}
        </p>
      )}
      {topBox && (
        <p
          ref={summaryRef}
          tabIndex={-1}
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-200"
        >
          {topBox}
        </p>
      )}
      {initial.locked && (
        <p className="rounded-xl bg-ink-100/70 px-4 py-3 text-sm text-ink-700">
          {t.form.lockedNote}
        </p>
      )}

      {mode === 'new' && (
        <details className="group rounded-xl bg-surface ring-1 ring-ink-200">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-semibold text-ink-900 [&::-webkit-details-marker]:hidden">
            {t.whatNot.title}
            <ChevronDown
              aria-hidden
              className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none"
            />
          </summary>
          <ul className="list-disc space-y-1 px-4 pb-4 pl-8 text-sm text-ink-700">
            {t.whatNot.items.split(';').map((x) => (
              <li key={x}>{x.trim()}</li>
            ))}
          </ul>
        </details>
      )}

      {/* 0. Kateqoriya */}
      {mode === 'new' ? (
        <fieldset aria-describedby={errors.category ? id('category-err') : undefined}>
          <legend className="text-sm font-semibold text-ink-900">{t.fields.category}</legend>
          <div
            role="radiogroup"
            aria-label={t.fields.category}
            className="mt-2 flex flex-wrap gap-2"
          >
            {DISCOUNT_CODE_CATEGORIES.map((c, i) => {
              const Icon = CATEGORY_ICONS[c] ?? Ticket;
              return (
                <label
                  key={c}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-surface px-4 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 has-[:checked]:bg-brand-600 has-[:checked]:text-on-fill has-[:checked]:ring-brand-600 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-600"
                >
                  <input
                    type="radio"
                    name="category"
                    value={c}
                    checked={v.category === c}
                    onChange={() => {
                      setV((x) => ({ ...x, category: c }));
                      setErrors((e) => ({ ...e, category: undefined }));
                    }}
                    data-field={i === 0 ? 'category' : undefined}
                    className="sr-only"
                  />
                  <Icon aria-hidden className="size-4" />
                  {catName(c)}
                </label>
              );
            })}
          </div>
          <FieldError id={id('category-err')} text={errors.category ?? null} />
        </fieldset>
      ) : (
        <div>
          <p className="text-sm font-semibold text-ink-900">{t.fields.category}</p>
          <p className="mt-1 text-ink-700">
            {catName(initial.category ?? '')}{' '}
            <span className="text-sm text-ink-500">{`(${t.form.readOnly})`}</span>
          </p>
        </div>
      )}

      {/* 1. Brend */}
      <div>
        <label htmlFor={id('brand')} className="block text-sm font-semibold text-ink-900">
          {t.fields.brand}
        </label>
        <p id={id('brand-hint')} className="mt-0.5 text-sm text-ink-500">
          {t.form.brandHint}
        </p>
        <input
          id={id('brand')}
          name="brand"
          data-field="brand"
          value={v.brand}
          onChange={(e) => set('brand', e.target.value)}
          onBlur={() => blur('brand')}
          maxLength={BRAND_MAX}
          autoComplete="off"
          autoCapitalize="words"
          list={id('brands')}
          readOnly={initial.locked}
          aria-invalid={errors.brand ? true : undefined}
          aria-describedby={described('brand')}
          className={`${inputCls} ${initial.locked ? 'bg-ink-50 text-ink-500' : ''}`}
        />
        <datalist id={id('brands')}>
          {suggestions.map((b) => (
            <option key={b} value={b} />
          ))}
        </datalist>
        <FieldError id={id('brand-err')} text={errors.brand ?? null} />
      </div>

      {/* 2. Kod */}
      {mode === 'new' ? (
        <div>
          <div className="flex items-end justify-between gap-2">
            <label htmlFor={id('code')} className="block text-sm font-semibold text-ink-900">
              {t.fields.code}
            </label>
            <Counter n={v.code.length} max={CODE_MAX} />
          </div>
          <p id={id('code-hint')} className="mt-0.5 text-sm text-ink-500">
            {t.form.codeHint}
          </p>
          <input
            id={id('code')}
            name="code"
            data-field="code"
            value={v.code}
            onChange={(e) => set('code', e.target.value.toUpperCase())}
            onBlur={() => blur('code')}
            maxLength={CODE_MAX}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={errors.code ? true : undefined}
            aria-describedby={described('code')}
            className={`${inputCls} font-mono tracking-widest uppercase`}
          />
          <FieldError id={id('code-err')} text={errors.code ?? null} />
        </div>
      ) : (
        <div>
          <p className="text-sm font-semibold text-ink-900">{t.fields.code}</p>
          <p className="mt-1 font-mono tracking-widest break-all text-ink-700">
            {initial.code}{' '}
            <span className="font-sans text-sm tracking-normal text-ink-500">
              {`(${t.form.readOnly})`}
            </span>
          </p>
        </div>
      )}

      {/* 3. Bitmə tarixi */}
      <div>
        <label htmlFor={id('validUntil')} className="block text-sm font-semibold text-ink-900">
          {t.fields.validUntil}
        </label>
        <p id={id('validUntil-hint')} className="mt-0.5 text-sm text-ink-500">
          {t.form.expiryHint}
        </p>
        <input
          id={id('validUntil')}
          type="date"
          name="validUntil"
          data-field="validUntil"
          value={v.validUntil}
          min={today}
          max={maxDay}
          onChange={(e) => set('validUntil', e.target.value)}
          onBlur={() => blur('validUntil')}
          aria-invalid={errors.validUntil ? true : undefined}
          aria-describedby={described('validUntil')}
          className={`${inputCls} sm:w-56`}
        />
        <FieldError id={id('validUntil-err')} text={errors.validUntil ?? null} />
      </div>

      {/* 4. Endirim faizi */}
      <div>
        <label htmlFor={id('percent')} className="block text-sm font-semibold text-ink-900">
          {t.fields.percent}
        </label>
        <p id={id('percent-hint')} className="mt-0.5 text-sm text-ink-500">
          {t.form.percentHint}
        </p>
        <div className="relative w-32">
          <input
            id={id('percent')}
            name="percent"
            data-field="percent"
            inputMode="numeric"
            value={v.percent}
            onChange={(e) => set('percent', e.target.value)}
            onBlur={() => blur('percent')}
            maxLength={4}
            readOnly={initial.locked}
            aria-invalid={errors.percent ? true : undefined}
            aria-describedby={described('percent')}
            className={`${inputCls} pr-8 tabular-nums ${initial.locked ? 'bg-ink-50 text-ink-500' : ''}`}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-3 mt-0.75 -translate-y-1/2 text-ink-500"
          >
            {'%'}
          </span>
        </div>
        <FieldError id={id('percent-err')} text={errors.percent ?? null} />
      </div>

      {/* 5. Şərtlər */}
      <div>
        <div className="flex items-end justify-between gap-2">
          <label htmlFor={id('conditions')} className="block text-sm font-semibold text-ink-900">
            {t.fields.conditions}
          </label>
          <Counter n={[...v.conditions].length} max={CONDITIONS_MAX} />
        </div>
        <p className="mt-1 flex items-center gap-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-sm font-medium text-rose-800">
          <Ban aria-hidden className="size-4 shrink-0" />
          {t.form.noLinksNote}
        </p>
        <p id={id('conditions-hint')} className="mt-1 text-sm text-ink-500">
          {t.form.conditionsHint}
        </p>
        <textarea
          id={id('conditions')}
          name="conditions"
          data-field="conditions"
          rows={4}
          value={v.conditions}
          onChange={(e) => set('conditions', e.target.value)}
          onBlur={() => blur('conditions')}
          maxLength={CONDITIONS_MAX}
          readOnly={initial.locked}
          aria-invalid={errors.conditions ? true : undefined}
          aria-describedby={described('conditions')}
          className={`${inputCls} py-2 ${initial.locked ? 'bg-ink-50 text-ink-500' : ''}`}
        />
        <FieldError id={id('conditions-err')} text={errors.conditions ?? null} />
      </div>

      {/* 6. Növ */}
      {mode === 'new' ? (
        <fieldset>
          <legend className="text-sm font-semibold text-ink-900">{t.fields.kind}</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {(['public', 'single_use'] as const).map((k) => {
              const Icon = k === 'public' ? Users : Ticket;
              return (
                <label
                  key={k}
                  className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl bg-surface px-3 py-3 text-sm ring-1 ring-ink-200 has-[:checked]:bg-brand-50 has-[:checked]:ring-2 has-[:checked]:ring-brand-600"
                >
                  <input
                    type="radio"
                    name="kind"
                    value={k}
                    checked={v.kind === k}
                    onChange={() => setV((x) => ({ ...x, kind: k }))}
                    className="mt-0.5 accent-brand-600"
                  />
                  <span>
                    <span className="flex items-center gap-1.5 font-semibold text-ink-900">
                      <Icon aria-hidden className="size-4" />
                      {t.kindOption[k]}
                    </span>
                    <span className="mt-0.5 block text-ink-500">
                      {k === 'public' ? t.kindOption.publicHint : t.kindOption.singleUseHint}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : (
        <div>
          <p className="text-sm font-semibold text-ink-900">{t.fields.kind}</p>
          <p className="mt-1 text-ink-700">
            {t.kind[initial.kind]}{' '}
            <span className="text-sm text-ink-500">{`(${t.form.readOnly})`}</span>
          </p>
        </div>
      )}

      {/* 7. Təsdiqlər + qaydalar */}
      {mode === 'new' && (
        <fieldset aria-describedby={errors.declarations ? id('declarations-err') : undefined}>
          <legend className="text-sm font-semibold text-ink-900">
            {t.form.declarationsLegend}
          </legend>
          <div className="mt-2 space-y-1">
            {(['transferable', 'notPaid', 'free'] as const).map((d, i) => (
              <label
                key={d}
                className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl px-1 py-2 text-sm text-ink-900"
              >
                <input
                  type="checkbox"
                  name={`declare_${d}`}
                  checked={declared[d]}
                  data-field={i === 0 ? 'declarations' : undefined}
                  onChange={(e) => {
                    setDeclared((x) => ({ ...x, [d]: e.target.checked }));
                    setErrors((er) => ({ ...er, declarations: undefined }));
                  }}
                  className="mt-0.5 size-5 shrink-0 accent-brand-600"
                />
                {t.form.declarations[d]}
              </label>
            ))}
          </div>
          <FieldError id={id('declarations-err')} text={errors.declarations ?? null} />
          {!termsAccepted && (
            <div className="mt-3 border-t border-ink-100 pt-3">
              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl px-1 py-2 text-sm font-medium text-ink-900">
                <input
                  type="checkbox"
                  name="acceptTerms"
                  checked={terms}
                  data-field="terms"
                  aria-invalid={errors.terms ? true : undefined}
                  aria-describedby={errors.terms ? id('terms-err') : undefined}
                  onChange={(e) => {
                    setTerms(e.target.checked);
                    setErrors((er) => ({ ...er, terms: undefined }));
                  }}
                  className="mt-0.5 size-5 shrink-0 accent-brand-600"
                />
                {t.form.terms}
              </label>
              <details className="group ml-9">
                <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-semibold text-brand-700 [&::-webkit-details-marker]:hidden">
                  {t.form.termsToggle}
                  <ChevronDown
                    aria-hidden
                    className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                  />
                </summary>
                <ol className="list-decimal space-y-1 pb-2 pl-5 text-sm text-ink-700">
                  {Object.values(t.form.rules).map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ol>
              </details>
              <FieldError id={id('terms-err')} text={errors.terms ?? null} />
            </div>
          )}
        </fieldset>
      )}

      <Disclaimer text={t.disclaimer} />

      <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 -mx-4 border-t border-ink-100 bg-surface/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 md:bottom-0">
        <button type="submit" disabled={pending} className={`${btn.primary} w-full sm:w-auto`}>
          <Spinner on={pending} />
          {mode === 'new' ? t.form.submit : t.form.save}
        </button>
      </div>
    </form>
  );
}
