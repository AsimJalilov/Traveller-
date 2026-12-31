'use client';

import { useActionState, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  THIRD_COUNTRY_VISAS,
  TRANSIT_CONDITION_FLAGS,
  TRANSIT_RESIDENCE_CODES,
  TRANSIT_RULE_TYPES,
  type TransitPublishProblem,
} from '@travelapp/core';
import { format, type Messages } from '@travelapp/i18n';
import {
  saveTransitRuleAction,
  type TransitRuleAdminState,
} from '@/app/[locale]/admin/transit-rules/actions';
import { Field, inputCls } from './ui';

type T = Messages['admin']['transitRules'];
const LANGS = ['az', 'en', 'ru', 'tr'] as const;
type Loc = Record<(typeof LANGS)[number], string>;

export interface TransitRuleValues {
  id: string | null;
  published: boolean;
  passportCountryCode: string;
  placeKind: 'area' | 'country' | 'airport';
  areaCode: string;
  countryCode: string;
  airportCode: string;
  scenario: 'airside' | 'landside' | 'both';
  type: string;
  maxHours: string;
  conditions: Record<string, boolean>;
  conditionsText: Loc;
  exemptVisas: string[];
  exemptResidence: string[];
  exemptionText: Loc;
  etaName: string;
  applyUrl: string;
  validFrom: string;
  validUntil: string;
  sourceUrl: string;
  adminNote: string;
}

function problemText(t: T, p: TransitPublishProblem, langName: (l: string) => string): string {
  const pr = t.problems;
  switch (p.code) {
    case 'sourceRefused':
      return format(pr.sourceRefused, {
        reason: (t.sourceReason as Record<string, string>)[p.reason] ?? p.reason,
      });
    case 'missingLanguage':
      return format(pr.missingLanguage, {
        field:
          p.field === 'conditionsText'
            ? t.form.conditionsText.replace(' ({lang})', '')
            : t.form.exemptionText.replace(' ({lang})', ''),
        lang: langName(p.locale),
      });
    default:
      return pr[p.code];
  }
}

const section = 'space-y-4 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100';
const h2 = 'text-base font-bold text-label';

/**
 * Tranzit rule editor: "Qaralama kimi saxla" (a published rule only after a confirm) and
 * "Təsdiqlə və dərc et" (problems listed in a `role=alert` box). Never auto-publishes.
 */
export function TransitRuleEditor({
  t,
  locale,
  initial,
  passports,
  visaNames,
  langNames,
}: {
  t: T;
  locale: string;
  initial: TransitRuleValues;
  passports: { code: string; name: string }[];
  visaNames: Record<string, string>;
  langNames: Record<string, string>;
}) {
  const [state, action, pending] = useActionState<TransitRuleAdminState, FormData>(
    saveTransitRuleAction,
    null,
  );
  const [kind, setKind] = useState(initial.placeKind);
  const e = state?.errors ?? {};
  const err = (k: string) => {
    const c = e[k];
    return c ? ((t.errors as Record<string, string>)[c] ?? t.errors.required) : undefined;
  };
  const f = t.form;
  const langName = (l: string) => langNames[l] ?? l;

  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="locale" value={locale} />
      {initial.id ? <input type="hidden" name="id" value={initial.id} /> : null}

      {state?.problems?.length ? (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800 ring-1 ring-rose-200"
        >
          <p className="mb-1 flex items-center gap-2 font-semibold">
            <AlertTriangle aria-hidden className="size-4" /> {t.problems.title}
          </p>
          <ul className="list-disc space-y-0.5 pl-5">
            {state.problems.map((p, i) => (
              <li key={i}>{problemText(t, p, langName)}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <section className={section} aria-labelledby="tr-place">
        <h2 id="tr-place" className={h2}>
          {f.place}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={f.passport} error={err('passportCountryCode')}>
            <select
              name="passportCountryCode"
              defaultValue={initial.passportCountryCode}
              className={inputCls}
            >
              {passports.map((p) => (
                <option key={p.code} value={p.code}>
                  {`${p.name} (${p.code})`}
                </option>
              ))}
            </select>
          </Field>
          <Field label={f.placeKind} error={err('placeKind')}>
            <select
              name="placeKind"
              value={kind}
              onChange={(ev) => setKind(ev.target.value as TransitRuleValues['placeKind'])}
              className={inputCls}
            >
              {(['area', 'country', 'airport'] as const).map((k) => (
                <option key={k} value={k}>
                  {t.kind[k]}
                </option>
              ))}
            </select>
          </Field>
          {kind === 'area' ? (
            <Field label={f.areaCode} error={err('areaCode')}>
              <select
                name="areaCode"
                defaultValue={initial.areaCode || 'SCHENGEN'}
                className={inputCls}
              >
                <option value="SCHENGEN">{t.schengen}</option>
              </select>
            </Field>
          ) : (
            <Field label={f.countryCode} error={err('countryCode')}>
              <input
                name="countryCode"
                defaultValue={initial.countryCode}
                maxLength={2}
                className={`${inputCls} uppercase`}
                aria-invalid={!!err('countryCode')}
              />
            </Field>
          )}
          {kind === 'airport' ? (
            <Field label={f.airportCode} error={err('airportCode')}>
              <input
                name="airportCode"
                defaultValue={initial.airportCode}
                maxLength={3}
                className={`${inputCls} uppercase`}
                aria-invalid={!!err('airportCode')}
              />
            </Field>
          ) : null}
          <Field label={f.scenario} error={err('scenario')}>
            <select name="scenario" defaultValue={initial.scenario} className={inputCls}>
              {(['airside', 'landside', 'both'] as const).map((s) => (
                <option key={s} value={s}>
                  {t.scenario[s]}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </section>

      <section className={section} aria-labelledby="tr-rule">
        <h2 id="tr-rule" className={h2}>
          {f.rule}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={f.type} error={err('type')}>
            <select name="type" defaultValue={initial.type} className={inputCls}>
              <option value="">{f.typeNone}</option>
              {TRANSIT_RULE_TYPES.map((x) => (
                <option key={x} value={x}>
                  {t.type[x]}
                </option>
              ))}
            </select>
          </Field>
          <Field label={f.maxHours} hint={f.maxHoursHint} error={err('maxHours')}>
            <input
              name="maxHours"
              type="number"
              min={1}
              max={720}
              inputMode="numeric"
              defaultValue={initial.maxHours}
              className={inputCls}
            />
          </Field>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          {TRANSIT_CONDITION_FLAGS.map((c) => (
            <label key={c} className="flex min-h-11 items-center gap-2 text-sm text-label">
              <input
                type="checkbox"
                name={`cond.${c}`}
                defaultChecked={!!initial.conditions[c]}
                className="size-4"
              />
              {t.conditionFlags[c]}
            </label>
          ))}
        </div>
      </section>

      <section className={section} aria-labelledby="tr-texts">
        <h2 id="tr-texts" className={h2}>
          {f.texts}
        </h2>
        <p className="text-xs text-ink-500">{f.textHint}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {LANGS.map((l) => (
            <Field key={`c-${l}`} label={format(f.conditionsText, { lang: langName(l) })}>
              <textarea
                name={`conditionsText.${l}`}
                defaultValue={initial.conditionsText[l]}
                rows={3}
                maxLength={600}
                lang={l}
                className={inputCls}
              />
            </Field>
          ))}
          {LANGS.map((l) => (
            <Field key={`e-${l}`} label={format(f.exemptionText, { lang: langName(l) })}>
              <textarea
                name={`exemptionText.${l}`}
                defaultValue={initial.exemptionText[l]}
                rows={3}
                maxLength={600}
                lang={l}
                className={inputCls}
              />
            </Field>
          ))}
        </div>
      </section>

      <section className={section} aria-labelledby="tr-ex">
        <h2 id="tr-ex" className={h2}>
          {f.exemptions}
        </h2>
        {(
          [
            ['exemptVisas', f.exemptVisas, THIRD_COUNTRY_VISAS, initial.exemptVisas],
            [
              'exemptResidence',
              f.exemptResidence,
              TRANSIT_RESIDENCE_CODES,
              initial.exemptResidence,
            ],
          ] as const
        ).map(([name, label, codes, on]) => (
          <fieldset key={name}>
            <legend className="mb-1 text-sm font-medium text-ink-700">{label}</legend>
            <div className="flex flex-wrap gap-x-4">
              {codes.map((c) => (
                <label key={c} className="flex min-h-11 items-center gap-2 text-sm text-label">
                  <input
                    type="checkbox"
                    name={name}
                    value={c}
                    defaultChecked={(on as readonly string[]).includes(c)}
                    className="size-4"
                  />
                  {visaNames[c] ?? c}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </section>

      <section className={section} aria-labelledby="tr-eta">
        <h2 id="tr-eta" className={h2}>
          {f.eta} · {f.validity}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={f.etaName} error={err('etaName')}>
            <input
              name="etaName"
              defaultValue={initial.etaName}
              maxLength={40}
              className={inputCls}
            />
          </Field>
          <Field label={f.applyUrl} error={err('applyUrl')}>
            <input
              name="applyUrl"
              type="url"
              defaultValue={initial.applyUrl}
              className={inputCls}
            />
          </Field>
          <Field label={f.validFrom} error={err('validFrom')}>
            <input
              name="validFrom"
              type="date"
              defaultValue={initial.validFrom}
              className={inputCls}
            />
          </Field>
          <Field label={f.validUntil} error={err('validUntil')}>
            <input
              name="validUntil"
              type="date"
              defaultValue={initial.validUntil}
              className={inputCls}
            />
          </Field>
        </div>
      </section>

      <section className={section} aria-labelledby="tr-src">
        <h2 id="tr-src" className={h2}>
          {f.source}
        </h2>
        <Field label={f.sourceUrl} hint={f.sourceHint} error={err('sourceUrl')}>
          <input
            name="sourceUrl"
            type="url"
            defaultValue={initial.sourceUrl}
            className={inputCls}
            aria-invalid={!!err('sourceUrl')}
          />
        </Field>
        <Field label={f.adminNote} hint={f.adminNoteHint} error={err('adminNote')}>
          <textarea
            name="adminNote"
            defaultValue={initial.adminNote}
            rows={4}
            maxLength={500}
            className={inputCls}
          />
        </Field>
      </section>

      <div className="flex flex-wrap gap-2">
        <button
          name="intent"
          value="draft"
          disabled={pending}
          onClick={(ev) => {
            if (initial.published && !window.confirm(t.unpublishConfirm)) ev.preventDefault();
          }}
          className="inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50 disabled:opacity-50"
        >
          {f.saveDraft}
        </button>
        <button
          name="intent"
          value="publish"
          disabled={pending}
          className="inline-flex min-h-11 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-on-fill hover:bg-brand-700 disabled:opacity-50"
          data-testid="transit-publish"
        >
          {f.publish}
        </button>
      </div>
    </form>
  );
}
