'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useState, useSyncExternalStore, useTransition } from 'react';
import { Check, Copy, Download, Ellipsis, Globe2, Lock, Search, Share2 } from 'lucide-react';
import { format, plural, type Locale, type Messages } from '@travelapp/i18n';
import type { TravelMapOptions } from '@travelapp/core';
import {
  answerTripAction,
  clearAllAction,
  newLinkAction,
  removeCountryAction,
  saveCountriesAction,
  saveSettingsAction,
  setDaysAction,
  type SettingsView,
} from '@/app/[locale]/travel-map/actions';
import { track } from '@/lib/track';
import { Button } from '../ui/button';
import { MenuButton, OverflowMenu } from '../ui/overflow-menu';
import { PageHeader } from '../ui/page-header';
import { Segmented } from '../ui/segmented';
import { Sheet } from '../ui/sheet';

type TM = Messages['travelMap'];

const noSubscribe = () => () => undefined;
/** Web Share with files (phones): checked once on the client; false on the server. */
function canShareFilesNow(): boolean {
  try {
    const probe = new File([new Uint8Array(1)], 'travel-map.png', { type: 'image/png' });
    return !!navigator.canShare?.({ files: [probe] });
  } catch {
    return false;
  }
}

const errorText = (tm: TM, code: string) =>
  (tm.errors as Record<string, string>)[code] ?? tm.errors.generic;

/** Folded text for search: lower case, no diacritics (ə → e, ş → s, ı → i). */
const fold = (s: string) =>
  s
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ə/g, 'e')
    .replace(/ı/g, 'i');

export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
  describedBy,
  id,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
  describedBy?: string;
  id?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-11 w-16 shrink-0 items-center rounded-full p-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint disabled:opacity-50 motion-reduce:transition-none ${
        checked ? 'bg-tint' : 'bg-ink-200'
      }`}
    >
      <span
        aria-hidden
        className={`inline-flex size-9 items-center justify-center rounded-full bg-surface shadow transition-transform motion-reduce:transition-none ${
          checked ? 'translate-x-5' : ''
        }`}
      >
        {checked ? <Check className="size-4 text-tint" /> : null}
      </span>
    </button>
  );
}

function OptionRow({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const hintId = useId();
  return (
    <li className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
      <span className="min-w-0">
        <span className="block text-body text-label">{label}</span>
        {hint ? (
          <span id={hintId} className="block text-footnote text-secondary-label">
            {hint}
          </span>
        ) : null}
      </span>
      <Switch
        checked={checked}
        onChange={onChange}
        label={label}
        disabled={disabled}
        describedBy={hint ? hintId : undefined}
      />
    </li>
  );
}

const group =
  'divide-y divide-separator overflow-hidden rounded-group bg-surface ring-1 ring-separator';

// ---------- Country picker ----------

export interface PickerCountry {
  code: string;
  name: string;
  flag: string;
  region: string | null;
  home: boolean;
}

export function CountryPicker({
  tm,
  closeLabel,
  countries,
  regions,
  marked,
}: {
  tm: TM;
  closeLabel: string;
  countries: PickerCountry[];
  /** Region keys in display order with their localized names. */
  regions: { key: string; name: string }[];
  marked: string[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [ticked, setTicked] = useState<Set<string>>(() => new Set(marked));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const markedKey = marked.join(',');
  const openPicker = () => {
    setTicked(new Set(markedKey ? markedKey.split(',') : []));
    setQ('');
    setError(null);
    setOpen(true);
  };
  const before = useMemo(() => new Set(markedKey ? markedKey.split(',') : []), [markedKey]);
  const add = [...ticked].filter((c) => !before.has(c));
  const remove = [...before].filter((c) => !ticked.has(c));
  const changes = add.length + remove.length;
  const needle = fold(q.trim());
  const shown = needle ? countries.filter((c) => fold(c.name).includes(needle)) : countries;
  const save = () =>
    start(async () => {
      const r = await saveCountriesAction(add, remove);
      if (!r.ok) {
        setError(errorText(tm, r.error));
        return;
      }
      track('travel_map_countries_saved', {
        added: r.added,
        removed: r.removed,
        source: 'manual',
      });
      setOpen(false);
      router.refresh();
    });
  return (
    <>
      <Button size="lg" full onClick={openPicker} className="sm:w-auto">
        {tm.add}
      </Button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={tm.picker.title}
        closeLabel={closeLabel}
      >
        <label className="relative block">
          <span className="sr-only">{tm.picker.search}</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-label"
          />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={tm.picker.search}
            enterKeyHint="search"
            className="min-h-11 w-full rounded-control bg-ink-100 py-2 pr-3 pl-9 text-callout text-label placeholder:text-secondary-label focus-visible:outline-2 focus-visible:outline-tint"
          />
        </label>
        <div className="mt-3 space-y-4">
          {shown.length === 0 ? (
            <p className="py-6 text-center text-body text-secondary-label">{tm.picker.none}</p>
          ) : (
            regions.map((r) => {
              const list = shown.filter((c) => (c.region ?? 'other') === r.key);
              if (!list.length) return null;
              return (
                <section key={r.key} aria-label={r.name}>
                  <h3 className="mb-1.5 px-1 text-footnote font-semibold text-secondary-label uppercase">
                    {r.name}
                  </h3>
                  <ul className={group}>
                    {list.map((c) => (
                      <li key={c.code}>
                        <label
                          className={`flex min-h-11 items-center gap-3 px-4 py-2 ${
                            c.home ? 'opacity-60' : 'cursor-pointer hover:bg-ink-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="size-5 shrink-0 accent-[var(--color-tint)]"
                            checked={!c.home && ticked.has(c.code)}
                            disabled={c.home}
                            onChange={(e) => {
                              const next = new Set(ticked);
                              if (e.target.checked) next.add(c.code);
                              else next.delete(c.code);
                              setTicked(next);
                            }}
                          />
                          <span aria-hidden className="text-2xl leading-none">
                            {c.flag}
                          </span>
                          <span className="min-w-0 flex-1 text-body text-label">{c.name}</span>
                          {c.home ? (
                            <span className="shrink-0 text-subhead text-secondary-label">
                              {tm.picker.home}
                            </span>
                          ) : null}
                        </label>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })
          )}
        </div>
        <div className="sticky bottom-0 -mx-4 mt-4 flex flex-col gap-2 border-t border-separator bg-surface px-4 pt-3 pb-1 sm:flex-row-reverse">
          {error ? (
            <p role="alert" className="text-footnote text-destructive sm:mr-auto sm:self-center">
              {error}
            </p>
          ) : null}
          <Button onClick={save} disabled={pending || changes === 0} size="lg">
            {changes > 0 ? format(tm.picker.saveCount, { n: changes }) : tm.picker.save}
          </Button>
          <Button variant="plain" size="lg" onClick={() => setOpen(false)}>
            {tm.picker.cancel}
          </Button>
        </div>
      </Sheet>
    </>
  );
}

// ---------- Days ----------

export function DaysSheet({
  tm,
  closeLabel,
  open,
  onClose,
  code,
  name,
  days,
}: {
  tm: TM;
  closeLabel: string;
  open: boolean;
  onClose: () => void;
  code: string;
  name: string;
  days: number | null;
}) {
  const router = useRouter();
  const [value, setValue] = useState(days === null ? '' : String(days));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const inputId = useId();
  const errId = useId();
  const hintId = useId();
  // Reset the field each time the sheet opens (state adjusted during render, no effect).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setValue(days === null ? '' : String(days));
      setError(null);
    }
  }
  const submit = (text: string) =>
    start(async () => {
      const r = await setDaysAction(code, text);
      if (!r.ok) {
        setError(errorText(tm, r.error));
        return;
      }
      onClose();
      router.refresh();
    });
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={format(tm.days.title, { country: name })}
      closeLabel={closeLabel}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(value);
        }}
      >
        <label htmlFor={inputId} className="block text-subhead font-semibold text-label">
          {tm.days.label}
        </label>
        <input
          id={inputId}
          inputMode="numeric"
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${hintId}${error ? ` ${errId}` : ''}`}
          className="mt-2 min-h-11 w-full rounded-control bg-ink-100 px-3 py-2 text-callout text-label focus-visible:outline-2 focus-visible:outline-tint aria-invalid:ring-2 aria-invalid:ring-destructive"
        />
        <p id={hintId} className="mt-2 text-footnote text-secondary-label">
          {tm.days.hint}
        </p>
        {error ? (
          <p id={errId} role="alert" className="mt-2 text-footnote text-destructive">
            {error}
          </p>
        ) : null}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
          <Button type="submit" size="lg" disabled={pending}>
            {tm.days.save}
          </Button>
          {days !== null ? (
            <Button variant="plain" size="lg" disabled={pending} onClick={() => submit('')}>
              {tm.days.clear}
            </Button>
          ) : null}
        </div>
      </form>
    </Sheet>
  );
}

// ---------- Ölkələrim ----------

export interface VisitedRow {
  code: string;
  name: string;
  flag: string;
  days: number | null;
  daysText: string | null;
}

export function VisitedList({
  tm,
  t,
  rows,
}: {
  tm: TM;
  t: Pick<Messages, 'common'>;
  rows: VisitedRow[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<VisitedRow | null>(null);
  const [, start] = useTransition();
  return (
    <section aria-labelledby="tm-mine">
      <h2 id="tm-mine" className="mb-2 px-1 text-title-2 text-label">
        {tm.mine.title}
      </h2>
      <ul className={group}>
        {rows.map((r) => (
          <li key={r.code} className="flex min-h-11 items-center gap-3 py-1.5 pr-1 pl-4">
            <span aria-hidden className="shrink-0 text-3xl leading-none">
              {r.flag}
            </span>
            <span className="min-w-0 flex-1 text-body break-words text-label">{r.name}</span>
            {r.daysText ? (
              <span className="shrink-0 text-body text-secondary-label tabular-nums">
                {r.daysText}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setEditing(r)}
                className="min-h-11 shrink-0 rounded-control px-2 text-subhead font-semibold text-tint hover:bg-tint-soft focus-visible:outline-2 focus-visible:outline-tint"
              >
                {tm.mine.addDays}
              </button>
            )}
            <OverflowMenu
              label={format(t.common.moreActionsFor, { name: r.name })}
              trigger={<Ellipsis aria-hidden className="size-5" />}
              triggerClassName="grid size-11 shrink-0 place-items-center rounded-full text-secondary-label hover:bg-ink-100 focus-visible:outline-2 focus-visible:outline-tint"
            >
              <MenuButton onClick={() => setEditing(r)}>{tm.mine.changeDays}</MenuButton>
              <MenuButton
                className="text-destructive"
                onClick={() =>
                  start(async () => {
                    await removeCountryAction(r.code);
                    router.refresh();
                  })
                }
              >
                {tm.mine.remove}
              </MenuButton>
            </OverflowMenu>
          </li>
        ))}
      </ul>
      <DaysSheet
        tm={tm}
        closeLabel={t.common.close}
        open={editing !== null}
        onClose={() => setEditing(null)}
        code={editing?.code ?? ''}
        name={editing?.name ?? ''}
        days={editing?.days ?? null}
      />
    </section>
  );
}

// ---------- Trip suggestions ----------

export interface SuggestionRow {
  tripId: string;
  title: string;
  name: string;
  kind: 'add' | 'extend';
  days: number;
}

/** "Əlavə et" / "Yox" for one ended trip (map page rows and the trip card line). */
export function TripPromptButtons({
  tm,
  row,
  compact = false,
}: {
  tm: TM;
  row: SuggestionRow;
  compact?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [extendBy, setExtendBy] = useState<number | null>(row.kind === 'extend' ? row.days : null);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const answer = (a: 'add' | 'dismiss' | 'extend') =>
    start(async () => {
      const r = await answerTripAction(row.tripId, a);
      if (!r.ok) {
        setError(errorText(tm, r.error));
        return;
      }
      track('travel_map_trip_prompt', { answer: a });
      if (r.result.status === 'already_marked') setExtendBy(r.result.extendBy);
      else {
        setDone(r.result.status === 'dismissed' ? '' : tm.trips.added);
        router.refresh();
      }
    });
  if (done !== null)
    return done ? (
      <p role="status" className="text-subhead text-secondary-label">
        {done}
      </p>
    ) : null;
  const size = compact ? 'min-h-11 px-3 text-subhead' : '';
  return (
    <div className="flex flex-wrap items-center gap-2">
      {extendBy !== null ? (
        <Button
          variant="tinted"
          className={size}
          disabled={pending}
          onClick={() => answer('extend')}
        >
          {format(tm.trips.extend, { n: extendBy })}
        </Button>
      ) : (
        <Button
          variant="tinted"
          className={size}
          disabled={pending}
          aria-label={format(tm.trips.addFor, { country: row.name })}
          onClick={() => answer('add')}
        >
          {tm.trips.add}
        </Button>
      )}
      <Button
        variant="plain"
        className={size}
        disabled={pending}
        aria-label={format(tm.trips.dismissFor, { country: row.name })}
        onClick={() => answer('dismiss')}
      >
        {tm.trips.dismiss}
      </Button>
      {error ? (
        <p role="alert" className="w-full text-footnote text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

// ---------- Header menu, visibility, card, clear all ----------

type OptionKey = keyof TravelMapOptions;

function OptionSwitches({
  tm,
  options,
  onChange,
  visaLine,
  hasName,
}: {
  tm: TM;
  options: TravelMapOptions;
  onChange: (o: TravelMapOptions) => void;
  /** The exact visa-free line (passport visible), or null without a passport. */
  visaLine: string | null;
  hasName: boolean;
}) {
  const set = (k: OptionKey) => (v: boolean) => onChange({ ...options, [k]: v });
  return (
    <ul className={group}>
      <OptionRow label={tm.options.days} checked={options.days} onChange={set('days')} />
      {visaLine ? (
        <OptionRow
          label={tm.options.visaFree}
          hint={visaLine}
          checked={options.visaFree}
          onChange={set('visaFree')}
        />
      ) : null}
      <OptionRow label={tm.options.names} checked={options.names} onChange={set('names')} />
      <OptionRow
        label={tm.options.name}
        hint={hasName ? undefined : tm.options.noName}
        checked={hasName && options.name}
        disabled={!hasName}
        onChange={set('name')}
      />
    </ul>
  );
}

const cardUrl = (format: 'story' | 'square', o: TravelMapOptions, locale: string) =>
  `/api/v1/travel-map/card.png?${new URLSearchParams({
    format,
    days: o.days ? '1' : '0',
    visaFree: o.visaFree ? '1' : '0',
    names: o.names ? '1' : '0',
    name: o.name ? '1' : '0',
    locale,
  })}`;

/** The live card preview: debounced so quick switch taps do not each render an image. */
function CardPreview({ src, alt, ratio }: { src: string; alt: string; ratio: string }) {
  const [shown, setShown] = useState(src);
  useEffect(() => {
    const t = setTimeout(() => setShown(src), 300);
    return () => clearTimeout(t);
  }, [src]);
  return (
    <div
      className="mx-auto max-h-[50dvh] overflow-hidden rounded-group bg-ink-100 ring-1 ring-separator"
      style={{ aspectRatio: ratio, maxWidth: '100%', width: ratio === '9 / 16' ? 'auto' : '100%' }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={shown} alt={alt} className="h-full w-full object-contain" />
    </div>
  );
}

export function MapTop({
  title,
  tm,
  t,
  locale,
  settings: initial,
  count,
  visaLine,
  hasName,
}: {
  title: string;
  tm: TM;
  t: Pick<Messages, 'common'>;
  locale: Locale;
  settings: SettingsView;
  count: number;
  visaLine: string | null;
  hasName: boolean;
}) {
  const router = useRouter();
  const [settings, setSettings] = useState(initial);
  const [sheet, setSheet] = useState<'card' | 'visibility' | 'clear' | 'newLink' | null>(null);
  const [visibility, setVisibility] = useState(initial.visibility);
  const [options, setOptions] = useState(initial.options);
  const [cardFormat, setCardFormat] = useState<'story' | 'square'>('story');
  const [withLink, setWithLink] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [seen, setSeen] = useState(initial);
  if (initial !== seen) {
    setSeen(initial);
    setSettings(initial);
  }
  const canShareFiles = useSyncExternalStore(noSubscribe, canShareFilesNow, () => false);
  const openSheet = (next: 'card' | 'visibility') => {
    setVisibility(settings.visibility);
    setOptions(settings.options);
    setError(null);
    setSheet(next);
  };

  const saveSettings = (input: { visibility?: 'private' | 'public'; options?: TravelMapOptions }) =>
    new Promise<SettingsView | null>((resolve) =>
      start(async () => {
        const r = await saveSettingsAction(locale, input);
        if (!r.ok) {
          setError(errorText(tm, r.error));
          resolve(null);
          return;
        }
        if (input.visibility && input.visibility !== settings.visibility)
          track('travel_map_visibility_changed', { to: input.visibility });
        setSettings(r.settings);
        router.refresh();
        resolve(r.settings);
      }),
    );

  const fetchCard = async () => {
    const res = await fetch(cardUrl(cardFormat, options, locale));
    if (!res.ok) throw new Error(res.status === 429 ? 'rate_limited' : 'generic');
    return res.blob();
  };
  const download = () =>
    start(async () => {
      try {
        const blob = await fetchCard();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'travel-map.png';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        track('travel_map_card_shared', { method: 'download' });
        track('travel_map_card_generated', { format: cardFormat });
        void saveSettingsAction(locale, { options });
      } catch (e) {
        setError(errorText(tm, (e as Error).message));
      }
    });
  const shareCard = () =>
    start(async () => {
      try {
        const blob = await fetchCard();
        const file = new File([blob], 'travel-map.png', { type: 'image/png' });
        const link = withLink && settings.publicUrl ? settings.publicUrl : undefined;
        await navigator.share({
          files: [file],
          text: link ? `${tm.card.shareText} ${link}` : tm.card.shareText,
        });
        track('travel_map_card_shared', { method: 'web_share' });
        void saveSettingsAction(locale, { options });
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError(errorText(tm, (e as Error).message));
      }
    });
  const copy = async () => {
    if (!settings.publicUrl) return;
    try {
      await navigator.clipboard.writeText(settings.publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const ratio = cardFormat === 'story' ? '9 / 16' : '1 / 1';
  const close = () => setSheet(null);
  const menu = (
    <OverflowMenu
      label={tm.menu.label}
      trigger={<Ellipsis aria-hidden className="size-5" />}
      triggerClassName="grid size-11 place-items-center rounded-full bg-surface text-label ring-1 ring-separator hover:bg-ink-50 focus-visible:outline-2 focus-visible:outline-tint"
    >
      <MenuButton onClick={() => openSheet('card')}>
        <Share2 aria-hidden className="size-4" /> {tm.menu.card}
      </MenuButton>
      <MenuButton onClick={() => openSheet('visibility')}>
        {settings.visibility === 'public' ? (
          <Globe2 aria-hidden className="size-4" />
        ) : (
          <Lock aria-hidden className="size-4" />
        )}{' '}
        {tm.menu.visibility}
      </MenuButton>
      {count > 0 ? (
        <MenuButton className="text-destructive" onClick={() => setSheet('clear')}>
          {tm.menu.clearAll}
        </MenuButton>
      ) : null}
    </OverflowMenu>
  );
  return (
    <>
      <PageHeader title={title} action={menu} />
      <VisibilityRow tm={tm} settings={settings} onOpen={() => openSheet('visibility')} />

      <Sheet
        open={sheet === 'card'}
        onClose={close}
        title={tm.card.title}
        closeLabel={t.common.close}
      >
        <div className="space-y-4">
          <Segmented
            label={tm.card.format}
            value={cardFormat}
            onChange={setCardFormat}
            options={[
              { value: 'story', label: tm.card.story },
              { value: 'square', label: tm.card.square },
            ]}
            className="w-full [&>button]:flex-1"
          />
          <CardPreview
            src={cardUrl(cardFormat, options, locale)}
            alt={tm.card.preview}
            ratio={ratio}
          />
          <OptionSwitches
            tm={tm}
            options={options}
            onChange={setOptions}
            visaLine={visaLine}
            hasName={hasName}
          />
          {settings.publicUrl ? (
            <label className="flex min-h-11 items-center gap-3 px-1">
              <input
                type="checkbox"
                checked={withLink}
                onChange={(e) => setWithLink(e.target.checked)}
                className="size-5 accent-[var(--color-tint)]"
              />
              <span className="text-body text-label">{tm.card.addLink}</span>
            </label>
          ) : null}
          {error ? (
            <p role="alert" className="text-footnote text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            {canShareFiles ? (
              <Button size="lg" onClick={shareCard} disabled={pending}>
                <Share2 aria-hidden className="size-4" /> {tm.card.share}
              </Button>
            ) : null}
            <Button
              size="lg"
              variant={canShareFiles ? 'tinted' : 'filled'}
              onClick={download}
              disabled={pending}
            >
              <Download aria-hidden className="size-4" /> {tm.card.download}
            </Button>
          </div>
        </div>
      </Sheet>

      <Sheet
        open={sheet === 'visibility'}
        onClose={close}
        title={tm.visibility.title}
        closeLabel={t.common.close}
      >
        <div className="space-y-4">
          <Segmented
            label={tm.visibility.title}
            value={visibility}
            onChange={setVisibility}
            options={[
              { value: 'private', label: tm.visibility.private },
              { value: 'public', label: tm.visibility.public },
            ]}
            className="w-full [&>button]:flex-1"
          />
          <p className="text-body text-label">
            {visibility === 'public' ? tm.visibility.publicBody : tm.visibility.privateBody}
          </p>
          <h3 className="px-1 text-footnote font-semibold text-secondary-label uppercase">
            {tm.visibility.shown}
          </h3>
          <OptionSwitches
            tm={tm}
            options={options}
            onChange={setOptions}
            visaLine={visaLine}
            hasName={hasName}
          />
          <CardPreview
            src={cardUrl('square', options, locale)}
            alt={tm.card.preview}
            ratio="1 / 1"
          />
          {settings.visibility === 'public' && settings.publicUrl ? (
            <div className="space-y-2">
              <label className="block text-subhead font-semibold text-label">
                {tm.visibility.link}
                <input
                  readOnly
                  value={settings.publicUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="mt-1 min-h-11 w-full rounded-control bg-ink-100 px-3 text-callout font-normal text-label"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button variant="tinted" onClick={copy}>
                  <Copy aria-hidden className="size-4" />
                  <span aria-live="polite">
                    {copied ? tm.visibility.copied : tm.visibility.copy}
                  </span>
                </Button>
                <Button
                  variant="plain"
                  onClick={() => {
                    if (navigator.share && settings.publicUrl)
                      void navigator.share({ url: settings.publicUrl }).catch(() => undefined);
                    else void copy();
                  }}
                >
                  <Share2 aria-hidden className="size-4" /> {tm.visibility.share}
                </Button>
                <Button
                  variant="plain"
                  className="text-destructive hover:bg-ink-50"
                  onClick={() => setSheet('newLink')}
                >
                  {tm.visibility.newLink}
                </Button>
              </div>
            </div>
          ) : null}
          <p className="text-footnote text-secondary-label">{tm.visibility.previews}</p>
          {error ? (
            <p role="alert" className="text-footnote text-destructive">
              {error}
            </p>
          ) : null}
          <Button
            size="lg"
            full
            disabled={pending}
            onClick={async () => {
              if (await saveSettings({ visibility, options })) close();
            }}
          >
            {tm.visibility.save}
          </Button>
        </div>
      </Sheet>

      <Sheet
        open={sheet === 'newLink'}
        onClose={() => setSheet('visibility')}
        title={tm.visibility.newLink}
        closeLabel={t.common.close}
      >
        <p className="text-body text-label">{tm.visibility.newLinkConfirm}</p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
          <Button
            variant="destructive"
            size="lg"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await newLinkAction(locale);
                if (r.ok) {
                  setSettings(r.settings);
                  track('travel_map_new_link', {});
                  router.refresh();
                }
                setSheet('visibility');
              })
            }
          >
            {tm.visibility.newLink}
          </Button>
          <Button variant="plain" size="lg" onClick={() => setSheet('visibility')}>
            {tm.clear.cancel}
          </Button>
        </div>
      </Sheet>

      <Sheet
        open={sheet === 'clear'}
        onClose={close}
        title={tm.clear.title}
        closeLabel={t.common.close}
      >
        <p className="text-body text-label">{plural(locale, tm.clear.body, count)}</p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
          <Button
            variant="destructive"
            size="lg"
            disabled={pending}
            onClick={() =>
              start(async () => {
                await clearAllAction();
                close();
                router.refresh();
              })
            }
          >
            {tm.clear.confirm}
          </Button>
          <Button variant="plain" size="lg" onClick={close}>
            {tm.clear.cancel}
          </Button>
        </div>
      </Sheet>
    </>
  );
}

function VisibilityRow({
  tm,
  settings,
  onOpen,
}: {
  tm: TM;
  settings: SettingsView;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      className="flex min-h-11 w-full items-center gap-3 rounded-group bg-surface px-4 py-2.5 text-left ring-1 ring-separator hover:bg-ink-50 focus-visible:outline-2 focus-visible:outline-tint"
    >
      <span
        aria-hidden
        className="grid size-8 shrink-0 place-items-center rounded-lg bg-tint-soft text-tint"
      >
        {settings.visibility === 'public' ? (
          <Globe2 className="size-4" />
        ) : (
          <Lock className="size-4" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-body text-label">{tm.visibility.row}</span>
        {settings.visibility === 'public' ? (
          <span className="block text-subhead text-secondary-label">
            {tm.visibility.publicSubtitle}
          </span>
        ) : null}
      </span>
      <span className="shrink-0 text-body text-secondary-label">
        {settings.visibility === 'public' ? tm.visibility.public : tm.visibility.private}
      </span>
    </button>
  );
}

// ---------- Country page toggle ----------

export function CountryToggle({
  tm,
  closeLabel,
  code,
  name,
  initial,
  days,
  daysText,
}: {
  tm: TM;
  closeLabel: string;
  code: string;
  name: string;
  initial: boolean;
  days: number | null;
  daysText: string | null;
}) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const labelId = useId();
  const toggle = (next: boolean) =>
    start(async () => {
      setError(null);
      const r = next
        ? await saveCountriesAction([code], [], 'country_page')
        : await removeCountryAction(code);
      if (!r.ok) {
        setError(errorText(tm, r.error));
        return;
      }
      setOn(next);
      if (next)
        track('travel_map_countries_saved', { added: 1, removed: 0, source: 'country_page' });
      router.refresh();
    });
  return (
    <>
      <li className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
        <span className="min-w-0">
          <span id={labelId} className="block text-body text-label">
            {tm.country.question}
          </span>
          <span className="block text-subhead text-secondary-label">{tm.country.been}</span>
          {error ? (
            <span role="alert" className="block text-footnote text-destructive">
              {error}
            </span>
          ) : null}
        </span>
        <Switch checked={on} onChange={toggle} label={tm.country.been} disabled={pending} />
      </li>
      {on ? (
        <li>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tint"
          >
            <span className="text-body text-label">{tm.mine.changeDays}</span>
            <span className={daysText ? 'text-body text-secondary-label' : 'text-body text-tint'}>
              {daysText ?? tm.mine.addDays}
            </span>
          </button>
          <DaysSheet
            tm={tm}
            closeLabel={closeLabel}
            open={editing}
            onClose={() => setEditing(false)}
            code={code}
            name={name}
            days={days}
          />
        </li>
      ) : null}
    </>
  );
}
