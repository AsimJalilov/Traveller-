'use client';

import { useActionState } from 'react';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';
import { Check, Loader2, Plane, ShieldCheck } from 'lucide-react';
import { DELETE_CONFIRMATION_WORD, DISPLAY_CURRENCIES } from '@travelapp/core';
import { LOCALES, LOCALE_LABELS, format, type Locale, type Messages } from '@travelapp/i18n';
import { deleteAccount, saveProfile, type ProfileState } from '@/app/[locale]/profile/actions';

const inputCls =
  'mt-1.5 block w-full rounded-2xl border-0 bg-ink-50 px-4 py-3.5 text-base ring-1 ring-ink-200 transition focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none aria-[invalid=true]:ring-rose-400';

export function ProfileForm({
  t,
  locale,
  passports,
  initial,
  justSaved,
}: {
  t: Messages['profile'];
  locale: Locale;
  passports: { code: string; name: string; flag: string; hasData: boolean }[];
  initial: {
    passportCountryCode: string;
    homeAirport: string;
    displayName: string;
    currency: string;
  };
  justSaved: boolean;
}) {
  const [state, action, pending] = useActionState<ProfileState, FormData>(
    saveProfile,
    justSaved ? { status: 'saved' } : { status: 'idle' },
  );
  const invalid = (f: string) => state.status === 'error' && state.fields.includes(f as never);

  return (
    <form action={action} onSubmit={submitKeepingValues(action)} className="space-y-6">
      <input type="hidden" name="currentLocale" value={locale} />

      <fieldset>
        <legend className="text-sm font-medium text-ink-700">{t.passportLabel}</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {passports.map((p) => (
            <label
              key={p.code}
              className="relative flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl bg-white py-3 pr-9 pl-3.5 ring-1 ring-ink-200 transition hover:ring-ink-400 has-[:checked]:bg-brand-50 has-[:checked]:ring-2 has-[:checked]:ring-brand-500"
            >
              <input
                type="radio"
                name="passportCountryCode"
                value={p.code}
                defaultChecked={p.code === initial.passportCountryCode}
                className="peer sr-only"
              />
              <span className="text-2xl" aria-hidden>
                {p.flag}
              </span>
              <span className="min-w-0 flex-1 text-sm font-semibold">{p.name}</span>
              {!p.hasData && (
                <span className="shrink-0 rounded-full bg-ink-100 px-2 py-0.5 text-xs font-medium text-ink-600">
                  {t.soon}
                </span>
              )}
              <Check
                className="absolute top-1/2 right-3 hidden size-4 -translate-y-1/2 text-brand-600 peer-checked:block"
                aria-hidden
              />
            </label>
          ))}
        </div>
        {passports.some((p) => !p.hasData) && (
          <p className="mt-2 text-xs text-ink-500">{t.noData}</p>
        )}
        <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-500">
          <ShieldCheck className="size-3.5 text-emerald-600" aria-hidden /> {t.passportHint}
        </p>
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-medium text-ink-700">
          {t.homeAirportLabel}
          <div className="relative">
            <Plane
              className="pointer-events-none absolute top-1/2 left-4 mt-0.75 size-4 -translate-y-1/2 text-ink-500"
              aria-hidden
            />
            <input
              name="homeAirport"
              defaultValue={initial.homeAirport}
              maxLength={3}
              placeholder="GYD"
              autoCapitalize="characters"
              aria-invalid={invalid('homeAirport')}
              className={`${inputCls} pl-10 font-semibold uppercase`}
            />
          </div>
          <span
            className={`mt-1.5 block text-xs ${invalid('homeAirport') ? 'text-rose-600' : 'text-ink-500'}`}
          >
            {invalid('homeAirport') ? t.homeAirportError : t.homeAirportHint}
          </span>
        </label>

        <label className="block text-sm font-medium text-ink-700">
          {t.localeLabel}
          <select name="locale" defaultValue={locale} className={inputCls}>
            {LOCALES.map((l) => (
              <option key={l} value={l}>
                {LOCALE_LABELS[l]}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm font-medium text-ink-700">
          {t.currencyLabel}
          <select
            name="currency"
            defaultValue={initial.currency}
            aria-describedby="currency-hint"
            aria-invalid={invalid('currency')}
            className={inputCls}
          >
            {DISPLAY_CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {`${c} — ${t.currencies[c]}`}
              </option>
            ))}
          </select>
          <span id="currency-hint" className="mt-1.5 block text-xs text-ink-500">
            {t.currencyHint}
          </span>
        </label>

        <label className="block text-sm font-medium text-ink-700">
          {t.nameLabel}
          <input
            name="displayName"
            defaultValue={initial.displayName}
            maxLength={60}
            autoComplete="given-name"
            className={inputCls}
          />
        </label>
      </div>

      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className="flex items-center gap-2 rounded-2xl bg-brand-600 px-6 py-3.5 font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
        >
          {pending && <Loader2 className="size-5 animate-spin" />}
          {t.save}
        </button>
        <p aria-live="polite" className="text-sm font-medium">
          {!pending && state.status === 'saved' && (
            <span className="text-emerald-700">{t.saved}</span>
          )}
          {!pending && state.status === 'error' && <span className="text-rose-600">{t.error}</span>}
        </p>
      </div>
    </form>
  );
}

export function DeleteAccountForm({ t, locale }: { t: Messages['profile']; locale: Locale }) {
  const [state, action, pending] = useActionState(deleteAccount, null);
  return (
    <form action={action} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
      <input type="hidden" name="currentLocale" value={locale} />
      <label className="block flex-1 text-sm font-medium text-ink-700">
        {format(t.deleteConfirmLabel, { word: DELETE_CONFIRMATION_WORD })}
        <input
          name="confirm"
          autoComplete="off"
          aria-invalid={!!state?.error}
          className={inputCls}
        />
        {state?.error && (
          <span role="alert" className="mt-1.5 block text-xs text-rose-600">
            {t.deleteError}
          </span>
        )}
        {state?.billing && (
          <span role="alert" className="mt-1.5 block text-xs text-rose-600">
            {t.deleteBillingError}
          </span>
        )}
      </label>
      <button
        type="submit"
        disabled={pending}
        className="flex items-center justify-center gap-2 rounded-2xl bg-rose-600 px-5 py-3.5 font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
      >
        {pending && <Loader2 className="size-5 animate-spin" />}
        {t.deleteButton}
      </button>
    </form>
  );
}
