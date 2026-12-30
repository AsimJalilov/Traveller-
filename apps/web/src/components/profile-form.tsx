'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';
import { ArrowRight, IdCard, Info, Loader2, Plane, ShieldCheck } from 'lucide-react';
import { Button, buttonClass } from '@/components/ui/button';
import { InsetRow } from '@/components/ui/inset-list';
import { DELETE_CONFIRMATION_WORD, DISPLAY_CURRENCIES } from '@travelapp/core';
import { LOCALES, LOCALE_LABELS, format, type Locale, type Messages } from '@travelapp/i18n';
import { deleteAccount, saveProfile, type ProfileState } from '@/app/[locale]/profile/actions';

const inputCls =
  'mt-1.5 block min-h-11 w-full rounded-control border-0 bg-ink-50 px-4 py-2.5 text-callout ring-1 ring-ink-200 transition focus:bg-surface focus:ring-2 focus:ring-brand-500 focus:outline-none aria-[invalid=true]:ring-rose-400';

export function ProfileForm({
  t,
  tp,
  locale,
  passports,
  initial,
  justSaved,
  expiryBounds,
}: {
  t: Messages['profile'];
  tp: Messages['passportValidity'];
  locale: Locale;
  /** min / max for the expiry date input (YYYY-MM-DD). */
  expiryBounds: { min: string; max: string };
  passports: { code: string; name: string; flag: string; hasData: boolean }[];
  initial: {
    passportCountryCode: string;
    homeAirport: string;
    displayName: string;
    currency: string;
    passportExpiresOn: string;
    remindPassportExpiry: boolean;
  };
  justSaved: boolean;
}) {
  const [state, action, pending] = useActionState<ProfileState, FormData>(
    saveProfile,
    justSaved ? { status: 'saved' } : { status: 'idle' },
  );
  const invalid = (f: string) => state.status === 'error' && state.fields.includes(f as never);
  const [expiry, setExpiry] = useState(initial.passportExpiresOn);
  const [country, setCountry] = useState(initial.passportCountryCode);
  const expiryInvalid = invalid('passportExpiresOn');
  const countryChanged = !!initial.passportExpiresOn && country !== initial.passportCountryCode;

  const group =
    'divide-y divide-separator overflow-hidden rounded-group bg-surface ring-1 ring-separator';
  const heading = 'mb-2 px-1 text-title-2 text-label';

  return (
    <form action={action} onSubmit={submitKeepingValues(action)} className="flex flex-col gap-8">
      <input type="hidden" name="currentLocale" value={locale} />

      {/* Hesab: name, home airport, language, currency */}
      <section aria-labelledby="account-title">
        <h2 id="account-title" className={heading}>
          {t.accountTitle}
        </h2>
        <ul className={group}>
          <Row label={t.nameLabel} htmlFor="displayName">
            <input
              id="displayName"
              name="displayName"
              defaultValue={initial.displayName}
              maxLength={60}
              autoComplete="given-name"
              className={inputCls}
            />
          </Row>
          <Row
            label={t.homeAirportLabel}
            htmlFor="homeAirport"
            hint={invalid('homeAirport') ? t.homeAirportError : t.homeAirportHint}
            hintId="homeAirport-hint"
            error={invalid('homeAirport')}
          >
            <div className="relative">
              <Plane
                className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-500"
                aria-hidden
              />
              <input
                id="homeAirport"
                name="homeAirport"
                defaultValue={initial.homeAirport}
                maxLength={3}
                placeholder="GYD"
                autoCapitalize="characters"
                aria-invalid={invalid('homeAirport')}
                aria-describedby="homeAirport-hint"
                className={`${inputCls} pl-10 font-semibold uppercase`}
              />
            </div>
          </Row>
          <Row label={t.localeLabel} htmlFor="locale">
            <select id="locale" name="locale" defaultValue={locale} className={inputCls}>
              {LOCALES.map((l) => (
                <option key={l} value={l}>
                  {LOCALE_LABELS[l]}
                </option>
              ))}
            </select>
          </Row>
          <Row
            label={t.currencyLabel}
            htmlFor="currency"
            hint={t.currencyHint}
            hintId="currency-hint"
          >
            <select
              id="currency"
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
          </Row>
        </ul>
      </section>

      {/* Pasport: country and the optional expiry date */}
      <section aria-labelledby="passport-title" id="passport" className="scroll-mt-24">
        <h2 id="passport-title" className={heading}>
          {t.passportLabel}
        </h2>
        <ul className={group}>
          <Row
            label={t.passportCountry}
            htmlFor="passportCountryCode"
            hint={passports.some((p) => !p.hasData) ? t.noData : undefined}
            hintId="passport-country-hint"
          >
            <select
              id="passportCountryCode"
              name="passportCountryCode"
              defaultValue={initial.passportCountryCode}
              onChange={(e) => setCountry(e.target.value)}
              aria-describedby="passport-country-hint"
              className={inputCls}
            >
              {passports.map((p) => (
                <option key={p.code} value={p.code}>
                  {`${p.flag} ${p.name}${p.hasData ? '' : ` — ${t.soon}`}`}
                </option>
              ))}
            </select>
          </Row>
          <Row label={tp.expiryLabel} htmlFor="passportExpiresOn">
            <input
              id="passportExpiresOn"
              name="passportExpiresOn"
              type="date"
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
              min={expiryBounds.min}
              max={expiryBounds.max}
              aria-invalid={expiryInvalid}
              aria-describedby={`passport-expiry-hint${expiryInvalid ? ' passport-expiry-error' : ''}`}
              className={`${inputCls} sm:max-w-xs`}
            />
            {expiryInvalid && (
              <p
                id="passport-expiry-error"
                role="alert"
                className="mt-1.5 text-footnote text-rose-700"
              >
                {tp.expiryError}
              </p>
            )}
            <p
              id="passport-expiry-hint"
              className="mt-1.5 flex items-center gap-1.5 text-footnote text-secondary-label"
            >
              <ShieldCheck className="size-3.5 shrink-0 text-emerald-700" aria-hidden />{' '}
              {tp.expiryHint}
            </p>
            {countryChanged && (
              <p className="mt-2 flex items-start gap-1.5 rounded-control bg-amber-50 px-3 py-2 text-footnote font-medium text-amber-800 ring-1 ring-amber-200">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {tp.countryChangeNote}
              </p>
            )}
            {expiry && (
              <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1">
                <input type="hidden" name="remindShown" value="1" />
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-subhead text-ink-700">
                  <input
                    type="checkbox"
                    name="remindPassportExpiry"
                    defaultChecked={initial.remindPassportExpiry}
                    className="size-5 rounded border-ink-200 text-brand-600"
                  />
                  {tp.remindLabel}
                </label>
                <button
                  type="button"
                  onClick={() => setExpiry('')}
                  className="min-h-11 rounded-control px-2 text-subhead font-semibold text-destructive hover:bg-rose-50"
                >
                  {tp.clear}
                </button>
              </div>
            )}
          </Row>
          <InsetRow
            href={`/${locale}/passport`}
            icon={<IdCard className="size-[1.125rem]" />}
            title={tp.menu}
            subtitle={tp.seeResult}
          />
        </ul>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto">
          {pending && <Loader2 className="size-5 animate-spin" aria-hidden />}
          {t.save}
        </Button>
        <p aria-live="polite" className="text-subhead font-medium">
          {!pending && state.status === 'saved' && (
            <span className="text-emerald-700">
              {t.saved}
              {(state.hasExpiry ?? !!initial.passportExpiresOn) && (
                <Link
                  href={`/${locale}/passport`}
                  className="ml-3 inline-flex min-h-11 items-center gap-1 font-semibold text-brand-700 underline-offset-2 hover:underline"
                >
                  {tp.seeResult} <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              )}
            </span>
          )}
          {!pending && state.status === 'error' && <span className="text-rose-700">{t.error}</span>}
        </p>
      </div>
    </form>
  );
}

/** One settings row: label above its control (44 px fields), optional hint under it. */
function Row({
  label,
  htmlFor,
  hint,
  hintId,
  error = false,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  hintId?: string;
  error?: boolean;
  children: React.ReactNode;
}) {
  return (
    <li className="px-4 py-3">
      <label htmlFor={htmlFor} className="block text-subhead font-medium text-ink-700">
        {label}
      </label>
      {children}
      {hint && (
        <span
          id={hintId}
          className={`mt-1.5 block text-footnote ${error ? 'text-rose-700' : 'text-secondary-label'}`}
        >
          {hint}
        </span>
      )}
    </li>
  );
}

export function DeleteAccountForm({ t, locale }: { t: Messages['profile']; locale: Locale }) {
  const [state, action, pending] = useActionState(deleteAccount, null);
  return (
    <form action={action} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
      <input type="hidden" name="currentLocale" value={locale} />
      <label className="block flex-1 text-subhead font-medium text-ink-700">
        {format(t.deleteConfirmLabel, { word: DELETE_CONFIRMATION_WORD })}
        <input
          name="confirm"
          autoComplete="off"
          aria-invalid={!!state?.error}
          className={inputCls}
        />
        {state?.error && (
          <span role="alert" className="mt-1.5 block text-footnote text-rose-700">
            {t.deleteError}
          </span>
        )}
        {state?.billing && (
          <span role="alert" className="mt-1.5 block text-footnote text-rose-700">
            {t.deleteBillingError}
          </span>
        )}
      </label>
      <button
        type="submit"
        disabled={pending}
        className={buttonClass({ variant: 'destructive', size: 'lg' })}
      >
        {pending && <Loader2 className="size-5 animate-spin" aria-hidden />}
        {t.deleteButton}
      </button>
    </form>
  );
}
