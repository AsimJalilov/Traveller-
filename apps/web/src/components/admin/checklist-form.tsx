'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2 } from 'lucide-react';
import { LOCALES, LOCALE_LABELS, format, type Locale, type Messages } from '@travelapp/i18n';
import { saveChecklist, type AdminFormState } from '@/app/[locale]/admin/actions';
import { submitKeepingValues } from '@/lib/use-submit-keep-values';
import { Field, inputCls } from './ui';

type L10n = Record<Locale, string>;
const empty = (): L10n => ({ az: '', en: '', ru: '', tr: '' });

export interface ChecklistItemValues {
  id?: string;
  label: L10n;
  description: L10n;
  required: boolean;
}

export interface ChecklistFormValues {
  id: string | null;
  passportCountryCode: string;
  destinationCode: string;
  intro: L10n;
  sourceUrl: string;
  appointmentUrl: string;
  appointmentProvider: string;
  waitlist: L10n;
  lastVerifiedAt: string;
  verifiedBy: string;
  items: ChecklistItemValues[];
}

let uid = 0;
const withKey = (it: ChecklistItemValues) => ({ ...it, key: `k${++uid}` });

export function ChecklistForm({
  locale,
  t,
  countries,
  initial,
}: {
  locale: Locale;
  t: Messages['admin'];
  countries: { code: string; name: string; flag: string }[];
  initial: ChecklistFormValues;
}) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(saveChecklist, null);
  const [lang, setLang] = useState<Locale>('az');
  const [items, setItems] = useState(() => initial.items.map(withKey));
  const err = (f: string) => {
    const code = state?.errors?.[f];
    return code ? (t.errors[code as keyof typeof t.errors] ?? t.errors.invalid) : undefined;
  };
  const isNew = !initial.id;

  const update = (key: string, fn: (it: ChecklistItemValues) => ChecklistItemValues) =>
    setItems((list) => list.map((it) => (it.key === key ? { ...fn(it), key } : it)));
  const move = (i: number, d: -1 | 1) =>
    setItems((list) => {
      const j = i + d;
      if (j < 0 || j >= list.length) return list;
      const next = [...list];
      [next[i], next[j]] = [next[j] as (typeof list)[number], next[i] as (typeof list)[number]];
      return next;
    });
  const payload = JSON.stringify(
    items.map(({ id, label, description, required }) => ({ id, label, description, required })),
  );

  const select = (name: 'passportCountryCode' | 'destinationCode', label: string) => (
    <Field label={label} error={err(name)}>
      <select
        name={isNew ? name : undefined}
        disabled={!isNew}
        required
        defaultValue={initial[name]}
        aria-invalid={!!err(name)}
        className={`${inputCls} disabled:bg-ink-50`}
      >
        <option value="" disabled>
          {t.form.select}
        </option>
        {name === 'destinationCode' && <option value="SCHENGEN">{t.form.sharedChecklist}</option>}
        {countries.map((c) => (
          <option key={c.code} value={c.code}>
            {c.flag} {c.name}
          </option>
        ))}
      </select>
    </Field>
  );

  return (
    <form
      action={action}
      onSubmit={submitKeepingValues(action)}
      className="space-y-6 rounded-2xl bg-surface p-6 shadow-soft ring-1 ring-ink-100 sm:p-8"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="items" value={payload} />
      {!isNew && (
        <>
          <input type="hidden" name="id" value={initial.id ?? ''} />
          <input type="hidden" name="passportCountryCode" value={initial.passportCountryCode} />
          <input type="hidden" name="destinationCode" value={initial.destinationCode} />
        </>
      )}
      {state?.errors && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200"
        >
          {t.errors.form}
        </p>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        {select('passportCountryCode', t.form.passport)}
        {select('destinationCode', t.form.destination)}
      </div>

      {/* Language tabs: one language visible at a time; all values are submitted. */}
      <div>
        <div role="tablist" aria-label={t.form.langHint} className="flex flex-wrap gap-1.5">
          {LOCALES.map((l) => (
            <button
              key={l}
              type="button"
              role="tab"
              aria-selected={lang === l}
              onClick={() => setLang(l)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
                lang === l ? 'bg-ink-900 text-on-fill' : 'bg-ink-50 text-ink-700 hover:bg-ink-100'
              }`}
            >
              {LOCALE_LABELS[l]}
              {l === 'az' && (
                <span aria-hidden className="text-rose-400">
                  {' *'}
                </span>
              )}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-ink-500">{t.form.langHint}</p>
      </div>

      {LOCALES.map((l) => (
        <div key={l} hidden={lang !== l} className="grid gap-5 sm:grid-cols-2">
          <Field label={`${t.form.intro} · ${LOCALE_LABELS[l]}`} error={err('intro')}>
            <textarea
              name={`intro_${l}`}
              rows={3}
              lang={l}
              maxLength={600}
              defaultValue={initial.intro[l]}
              className={inputCls}
            />
          </Field>
          <Field label={`${t.form.waitlist} · ${LOCALE_LABELS[l]}`} error={err('waitlistInfo')}>
            <textarea
              name={`waitlist_${l}`}
              rows={3}
              lang={l}
              maxLength={1500}
              defaultValue={initial.waitlist[l]}
              className={inputCls}
            />
          </Field>
        </div>
      ))}

      {/* Items */}
      <fieldset>
        <legend className="text-sm font-semibold text-ink-900">
          {t.form.items} · {LOCALE_LABELS[lang]}
        </legend>
        {err('items') && <p className="mt-1 text-xs text-rose-600">{err('items')}</p>}
        <ol className="mt-3 space-y-3">
          {items.map((it, i) => (
            <li key={it.key} className="rounded-2xl bg-ink-50 p-4 ring-1 ring-ink-100">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-500">
                  {format(t.form.itemNumber, { n: i + 1 })}
                </span>
                <div className="flex items-center gap-1">
                  <IconBtn label={t.form.moveUp} disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp className="size-4" />
                  </IconBtn>
                  <IconBtn
                    label={t.form.moveDown}
                    disabled={i === items.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown className="size-4" />
                  </IconBtn>
                  <IconBtn
                    label={t.form.removeItem}
                    danger
                    onClick={() => setItems((list) => list.filter((x) => x.key !== it.key))}
                  >
                    <Trash2 className="size-4" />
                  </IconBtn>
                </div>
              </div>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <Field label={t.form.itemLabel}>
                  <input
                    lang={lang}
                    maxLength={200}
                    required={lang === 'az'}
                    value={it.label[lang]}
                    onChange={(e) =>
                      update(it.key, (x) => ({
                        ...x,
                        label: { ...x.label, [lang]: e.target.value },
                      }))
                    }
                    aria-invalid={lang === 'az' && !it.label.az && !!err('items')}
                    placeholder={lang === 'az' ? undefined : it.label.az}
                    className={inputCls}
                  />
                </Field>
                <Field label={t.form.itemDescription}>
                  <input
                    lang={lang}
                    maxLength={600}
                    value={it.description[lang]}
                    onChange={(e) =>
                      update(it.key, (x) => ({
                        ...x,
                        description: { ...x.description, [lang]: e.target.value },
                      }))
                    }
                    placeholder={lang === 'az' ? undefined : it.description.az}
                    className={inputCls}
                  />
                </Field>
              </div>
              <label className="mt-3 inline-flex items-center gap-2 text-sm text-ink-700">
                <input
                  type="checkbox"
                  checked={it.required}
                  onChange={(e) => update(it.key, (x) => ({ ...x, required: e.target.checked }))}
                  className="size-4 rounded accent-brand-600"
                />
                {t.form.itemRequired}
              </label>
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={() =>
            setItems((list) => [
              ...list,
              withKey({ label: empty(), description: empty(), required: true }),
            ])
          }
          className="mt-3 inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-brand-600 ring-1 ring-brand-200 hover:bg-brand-50"
        >
          <Plus className="size-4" aria-hidden /> {t.form.addItem}
        </button>
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-3">
        <Field
          label={t.form.appointmentUrl}
          hint={t.form.appointmentHint}
          error={err('appointmentUrl')}
          className="sm:col-span-2"
        >
          <input
            name="appointmentUrl"
            type="url"
            placeholder="https://"
            defaultValue={initial.appointmentUrl}
            aria-invalid={!!err('appointmentUrl')}
            className={inputCls}
          />
        </Field>
        <Field
          label={t.form.appointmentProvider}
          hint={t.form.appointmentProviderHint}
          error={err('appointmentProvider')}
        >
          <input
            name="appointmentProvider"
            maxLength={80}
            defaultValue={initial.appointmentProvider}
            className={inputCls}
          />
        </Field>
      </div>

      <div className="rounded-xl bg-ink-50 p-4 ring-1 ring-ink-100">
        <Field label={t.form.sourceUrl} hint={t.form.sourceHint} error={err('sourceUrl')}>
          <input
            name="sourceUrl"
            type="url"
            required
            placeholder="https://"
            defaultValue={initial.sourceUrl}
            aria-invalid={!!err('sourceUrl')}
            className={inputCls}
          />
        </Field>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <Field label={t.form.lastVerifiedAt} error={err('lastVerifiedAt')}>
            <input
              name="lastVerifiedAt"
              type="date"
              required
              defaultValue={initial.lastVerifiedAt}
              aria-invalid={!!err('lastVerifiedAt')}
              className={inputCls}
            />
          </Field>
          <Field label={t.form.verifiedBy} error={err('verifiedBy')}>
            <input
              name="verifiedBy"
              required
              defaultValue={initial.verifiedBy}
              aria-invalid={!!err('verifiedBy')}
              className={inputCls}
            />
          </Field>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-on-fill hover:bg-brand-700 disabled:opacity-60"
        >
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {t.form.save}
        </button>
        <Link
          href={`/${locale}/admin/checklists`}
          className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-medium text-ink-500 hover:bg-ink-50 lg:min-h-10"
        >
          {t.form.cancel}
        </Link>
      </div>
    </form>
  );
}

function IconBtn({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`grid size-8 place-items-center rounded-lg transition disabled:opacity-30 ${
        danger ? 'text-rose-600 hover:bg-rose-50' : 'text-ink-500 hover:bg-surface'
      }`}
    >
      {children}
    </button>
  );
}
