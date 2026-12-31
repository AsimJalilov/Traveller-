'use client';
import { useActionState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { format, formatMoney, type Locale, type Messages } from '@travelapp/i18n';
import { bookAction, type BookingFormState } from '@/app/[locale]/book/actions';
import { Field, inputCls } from '@/components/admin/ui';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';

type B = Messages['book'];

export function CheckoutForm({
  locale,
  t,
  offerId,
  passengers,
  totalCents,
  currency,
  email,
  today,
  transitAck = null,
}: {
  locale: Locale;
  t: B;
  offerId: string;
  passengers: number;
  totalCents: number;
  currency: string;
  email: string;
  today: string;
  /** Tranzit: a connection needs a visa / ETA → required tick before "Ödə" (re-checked). */
  transitAck?: { title: string; label: string; error: string } | null;
}) {
  const [state, action, pending] = useActionState<BookingFormState, FormData>(bookAction, null);
  const e = state?.errors ?? {};
  const msg = (code: string | undefined) =>
    code ? ((t.errors as Record<string, string>)[code] ?? t.errors.form) : undefined;
  const seen = state?.newPrice?.cents ?? totalCents;
  const formError =
    e._form === 'priceChanged' && state?.newPrice
      ? format(t.errors.priceChanged, {
          price: formatMoney(locale, state.newPrice.cents, state.newPrice.currency),
        })
      : msg(e._form);
  const c = t.checkout;

  return (
    <form onSubmit={submitKeepingValues(action)} className="space-y-6" noValidate>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="offerId" value={offerId} />
      <input type="hidden" name="seenCents" value={seen} />
      {formError && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 ring-1 ring-rose-200"
        >
          {formError}
        </p>
      )}

      {Array.from({ length: passengers }, (_, n) => (
        <fieldset key={n} className="rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
          <legend className="px-1 font-semibold">{format(c.passenger, { n: n + 1 })}</legend>
          <div className="mt-2 grid gap-4 sm:grid-cols-2">
            <Field label={c.titleLabel} error={msg(e[`p${n}.title`])}>
              <select
                name={`p${n}.title`}
                defaultValue=""
                className={inputCls}
                aria-invalid={!!e[`p${n}.title`]}
              >
                <option value="" disabled>
                  {'—'}
                </option>
                {(['mr', 'ms', 'mrs'] as const).map((v) => (
                  <option key={v} value={v}>
                    {c.titles[v]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={c.gender} error={msg(e[`p${n}.gender`])}>
              <select
                name={`p${n}.gender`}
                defaultValue=""
                className={inputCls}
                aria-invalid={!!e[`p${n}.gender`]}
              >
                <option value="" disabled>
                  {'—'}
                </option>
                {(['m', 'f'] as const).map((v) => (
                  <option key={v} value={v}>
                    {c.genders[v]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={c.givenName} hint={c.latinHint} error={msg(e[`p${n}.givenName`])}>
              <input
                name={`p${n}.givenName`}
                autoComplete={n === 0 ? 'given-name' : 'off'}
                autoCapitalize="characters"
                className={inputCls}
                aria-invalid={!!e[`p${n}.givenName`]}
              />
            </Field>
            <Field label={c.familyName} hint={c.latinHint} error={msg(e[`p${n}.familyName`])}>
              <input
                name={`p${n}.familyName`}
                autoComplete={n === 0 ? 'family-name' : 'off'}
                autoCapitalize="characters"
                className={inputCls}
                aria-invalid={!!e[`p${n}.familyName`]}
              />
            </Field>
            <Field label={c.bornOn} error={msg(e[`p${n}.bornOn`])}>
              <input
                type="date"
                name={`p${n}.bornOn`}
                max={today}
                autoComplete={n === 0 ? 'bday' : 'off'}
                className={inputCls}
                aria-invalid={!!e[`p${n}.bornOn`]}
              />
            </Field>
          </div>
        </fieldset>
      ))}

      <fieldset className="rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
        <legend className="px-1 font-semibold">{c.contact}</legend>
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          <Field label={c.email} error={msg(e.email)}>
            <input
              type="email"
              name="email"
              defaultValue={email}
              autoComplete="email"
              className={inputCls}
              aria-invalid={!!e.email}
            />
          </Field>
          <Field label={c.phone} error={msg(e.phone)}>
            <input
              type="tel"
              name="phone"
              autoComplete="tel"
              placeholder="+994"
              className={inputCls}
              aria-invalid={!!e.phone}
            />
          </Field>
        </div>
      </fieldset>

      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="consent"
          className="mt-0.5 size-4"
          aria-invalid={!!e.consent}
        />
        <span>
          {c.consent}
          {e.consent && <span className="mt-1 block text-xs text-rose-600">{msg(e.consent)}</span>}
        </span>
      </label>

      {transitAck && (
        <div
          className="rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-300"
          data-testid="transit-ack"
        >
          <p className="mb-2 text-sm font-semibold text-amber-900">{transitAck.title}</p>
          <label className="flex min-h-11 items-start gap-3 text-sm text-label">
            <input
              type="checkbox"
              name="transitAck"
              required
              className="mt-0.5 size-5 shrink-0"
              aria-invalid={!!e.transitAck}
              aria-describedby={e.transitAck ? 'transit-ack-error' : undefined}
            />
            <span>{transitAck.label}</span>
          </label>
          {e.transitAck && (
            <p
              id="transit-ack-error"
              role="alert"
              className="mt-1 text-sm font-semibold text-rose-700"
            >
              {transitAck.error}
            </p>
          )}
        </div>
      )}

      <button
        disabled={pending}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 px-5 py-3.5 font-semibold text-on-fill hover:bg-brand-700 disabled:opacity-60"
      >
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {`${c.confirm} · ${formatMoney(locale, seen, state?.newPrice?.currency ?? currency)}`}
      </button>
      <p className="flex items-start gap-2 text-xs text-ink-500">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        {c.privacy}
      </p>
    </form>
  );
}
