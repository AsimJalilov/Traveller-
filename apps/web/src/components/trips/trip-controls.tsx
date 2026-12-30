'use client';

import Link from 'next/link';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from 'react';
import {
  AlertTriangle,
  BedDouble,
  CheckCircle2,
  Circle,
  ExternalLink,
  Lock,
  Plane,
  Search,
} from 'lucide-react';
import { format, plural, type Locale, type Messages } from '@travelapp/i18n';
import { TRIP_NOTES_MAX, TRIP_PRICE_DAYS, type TripSettings } from '@travelapp/core';
import { saveTripNotesAction, setTripSettingAction } from '@/app/[locale]/trips/actions';
import { TRIP_BUDGET_SAVED } from '@/components/budget-calculator';
import { buttonClass } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';

type Settings = Required<TripSettings>;

const Ctx = createContext<{
  settings: Settings;
  update: (patch: TripSettings) => void;
  error: boolean;
  /** The "Xatırlatmalar" sheet (opened from the "…" menu and the price-watch line). */
  remindersOpen: boolean;
  setRemindersOpen: (open: boolean) => void;
} | null>(null);

function useTripSettings() {
  const v = useContext(Ctx);
  if (!v) throw new Error('TripSettingsProvider missing');
  return v;
}

/** Holds the trip's switches; each change saves at once and is reverted when saving fails. */
export function TripSettingsProvider({
  tripId,
  initial,
  children,
}: {
  tripId: string;
  initial: Settings;
  children: ReactNode;
}) {
  const [settings, setSettings] = useState(initial);
  const [error, setError] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [, start] = useTransition();
  const update = (patch: TripSettings) => {
    const before = settings;
    setSettings({ ...settings, ...patch });
    setError(false);
    start(async () => {
      const r = await setTripSettingAction(tripId, patch).catch(() => ({ ok: false }));
      if (!r.ok) {
        setSettings(before);
        setError(true);
      }
    });
  };
  return (
    <Ctx.Provider value={{ settings, update, error, remindersOpen, setRemindersOpen }}>
      {children}
    </Ctx.Provider>
  );
}

/** `<button role="switch">` with a visible on/off track (state is also announced). */
export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  id,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  id: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <div className="min-w-0">
        <span id={`${id}-label`} className="block text-sm font-semibold text-ink-900">
          {label}
        </span>
        {description && (
          <span id={`${id}-desc`} className="block text-sm text-ink-500">
            {description}
          </span>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={description ? `${id}-desc` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span
          aria-hidden
          className={`relative h-7 w-12 rounded-full transition ${checked ? 'bg-brand-600' : 'bg-ink-200'}`}
        >
          <span
            className={`absolute top-0.5 size-6 rounded-full bg-surface shadow transition-all ${checked ? 'left-[1.375rem]' : 'left-0.5'}`}
          />
        </span>
      </button>
    </div>
  );
}

function SaveError({ text }: { text: string }) {
  const { error } = useTripSettings();
  if (!error) return null;
  return (
    <p role="alert" className="mt-2 flex items-start gap-1.5 text-sm font-medium text-rose-700">
      <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
      {text}
    </p>
  );
}

export interface BookingRow {
  href: string | null;
  savedPrice: string | null;
}

const partnerBtn =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-control bg-tint-soft px-4 text-subhead font-semibold text-brand-700 hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint sm:self-start';

/**
 * Inside the "Aviabilet" / "Otel" row of Hazırlıq: the bought / booked switch first, then the
 * saved price and the partner link (via /go), then extras ("When to buy").
 */
export function TripBookingDetails({
  kind,
  t,
  row: r,
  searchHref,
  hotelSearchHref,
  extra,
}: {
  kind: 'flight' | 'hotel';
  t: Messages['trips'];
  row: BookingRow;
  searchHref: string;
  /** `/go` link to hotels for the trip's dates (used when no hotel link is saved). */
  hotelSearchHref: string | null;
  /** Under the partner link (flight: "When to buy" panel). */
  extra?: ReactNode;
}) {
  const { settings, update } = useTripSettings();
  const on = kind === 'flight' ? settings.flightBought : settings.hotelBooked;
  return (
    <div className="flex flex-col gap-1">
      <Switch
        id={`switch-${kind}`}
        checked={on}
        onChange={(v) => update(kind === 'flight' ? { flightBought: v } : { hotelBooked: v })}
        label={kind === 'flight' ? t.flightBought : t.hotelBooked}
        description={kind === 'flight' && on ? t.priceStopped : undefined}
      />
      {r.savedPrice && (
        <p className="text-subhead text-secondary-label">
          {format(t.savedPrice, { amount: r.savedPrice })}
        </p>
      )}
      {r.href ? (
        <a href={r.href} target="_blank" rel="sponsored nofollow noopener" className={partnerBtn}>
          {kind === 'flight' ? t.openFlight : t.openHotel}
          <ExternalLink aria-hidden className="size-4" />
          <span className="sr-only"> {t.opensPartner}</span>
        </a>
      ) : kind === 'flight' ? (
        <Link href={searchHref} className={partnerBtn}>
          <Search aria-hidden className="size-4" />
          {t.searchFlights}
        </Link>
      ) : hotelSearchHref ? (
        <a
          href={hotelSearchHref}
          target="_blank"
          rel="sponsored nofollow noopener"
          className={partnerBtn}
        >
          <Search aria-hidden className="size-4" />
          {t.searchHotels}
          <ExternalLink aria-hidden className="size-4" />
          <span className="sr-only"> {t.opensPartner}</span>
        </a>
      ) : null}
      {extra}
      <SaveError text={t.reminders.saveError} />
    </div>
  );
}

/** Status on the right of a Hazırlıq row; follows the switch at once (icon + text). */
export function TripBookingStatus({ kind, t }: { kind: 'flight' | 'hotel'; t: Messages['trips'] }) {
  const { settings } = useTripSettings();
  const on = kind === 'flight' ? settings.flightBought : settings.hotelBooked;
  const text =
    kind === 'flight'
      ? on
        ? t.flightBought
        : t.flightNotBought
      : on
        ? t.hotelBooked
        : t.hotelNotBooked;
  return <PrepStatus done={on} text={text} />;
}

/** "✓ Bilet alınıb" / "○ Otel yoxdur": the icon repeats the word, never colour alone. */
export function PrepStatus({ done, text }: { done: boolean; text: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {done ? (
        <CheckCircle2 aria-hidden className="size-4 text-emerald-700" />
      ) : (
        <Circle aria-hidden className="size-4 text-ink-500" />
      )}
      <span className={done ? 'text-label' : ''}>{text}</span>
    </span>
  );
}

/**
 * The trip page's one primary action: the first unfinished step (flight, then hotel, then the
 * visa documents). Nothing once everything is done or the trip has ended.
 */
export function TripNextStep({
  t,
  flight,
  hotel,
  searchHref,
  hotelSearchHref,
  visa,
}: {
  t: Messages['trips'];
  flight: BookingRow;
  hotel: BookingRow;
  searchHref: string;
  hotelSearchHref: string | null;
  /** Visa documents still to prepare: label + link; null when done or none. */
  visa: { href: string; label: string } | null;
}) {
  const { settings } = useTripSettings();
  const cls = buttonClass({ size: 'lg', full: true });
  const partner = (href: string, label: string, icon: ReactNode) => (
    <a href={href} target="_blank" rel="sponsored nofollow noopener" className={cls}>
      {icon}
      {label}
      <ExternalLink aria-hidden className="size-4" />
      <span className="sr-only"> {t.opensPartner}</span>
    </a>
  );
  if (!settings.flightBought)
    return flight.href ? (
      partner(flight.href, t.openFlight, <Plane aria-hidden className="size-5" />)
    ) : (
      <Link href={searchHref} className={cls}>
        <Search aria-hidden className="size-5" />
        {t.searchFlights}
      </Link>
    );
  if (!settings.hotelBooked) {
    const href = hotel.href ?? hotelSearchHref;
    if (href)
      return partner(
        href,
        hotel.href ? t.openHotel : t.searchHotels,
        <BedDouble aria-hidden className="size-5" />,
      );
  }
  if (visa)
    return (
      <Link href={visa.href} className={cls}>
        {visa.label}
      </Link>
    );
  return null;
}

/** Button (or menu item) that opens the "Xatırlatmalar" sheet. */
export function OpenRemindersButton({
  className,
  children,
  role,
}: {
  className: string;
  children: ReactNode;
  role?: 'menuitem';
}) {
  const { setRemindersOpen } = useTripSettings();
  return (
    <button
      type="button"
      role={role}
      tabIndex={role ? -1 : undefined}
      onClick={() => setRemindersOpen(true)}
      className={className}
    >
      {children}
    </button>
  );
}

/** "Xatırlatmalar" in a sheet (HIG sheets): opened from the "…" menu. */
export function TripRemindersSheet({
  title,
  closeLabel,
  children,
}: {
  title: string;
  closeLabel: string;
  children: ReactNode;
}) {
  const { remindersOpen, setRemindersOpen } = useTripSettings();
  return (
    <Sheet
      open={remindersOpen}
      onClose={() => setRemindersOpen(false)}
      title={title}
      closeLabel={closeLabel}
    >
      {children}
    </Sheet>
  );
}

/** Reminders card: one switch per type; price days 3 / 4 when the price update is on. */
export function TripReminders({
  t,
  locale,
  ended,
  hasChecklist,
  hasChannel,
  channelsHref,
}: {
  t: Messages['trips'];
  locale: Locale;
  ended: boolean;
  hasChecklist: boolean;
  hasChannel: boolean;
  channelsHref: string;
}) {
  const { settings, update } = useTripSettings();
  const r = t.reminders;
  if (ended) return <p className="text-sm text-ink-500">{r.ended}</p>;
  const priceOn = settings.remindPrice && !settings.flightBought;
  return (
    <div>
      {!hasChannel && (
        <p className="mb-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
          {r.noChannel}
        </p>
      )}
      <div className="divide-y divide-ink-100">
        <Switch
          id="remind-departure"
          checked={settings.remindDeparture}
          onChange={(v) => update({ remindDeparture: v })}
          label={r.departure}
          description={r.departureHint}
        />
        <div>
          <Switch
            id="remind-price"
            checked={priceOn}
            disabled={settings.flightBought}
            onChange={(v) => update({ remindPrice: v })}
            label={r.price}
            description={
              settings.flightBought
                ? r.priceOff
                : format(r.priceHint, { days: settings.priceEveryDays })
            }
          />
          {priceOn && (
            <div className="pb-3">
              <p id="price-days" className="text-sm font-medium text-ink-700">
                {r.priceDays}
              </p>
              <div role="radiogroup" aria-labelledby="price-days" className="mt-1.5 flex gap-2">
                {TRIP_PRICE_DAYS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    role="radio"
                    aria-checked={settings.priceEveryDays === d}
                    onClick={() => update({ priceEveryDays: d })}
                    className={`min-h-11 rounded-full px-4 text-sm font-semibold ring-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${
                      settings.priceEveryDays === d
                        ? 'bg-brand-600 text-on-fill ring-brand-600'
                        : 'bg-surface text-ink-700 ring-ink-200 hover:bg-brand-50'
                    }`}
                  >
                    {plural(locale, r.everyDays, d)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        {hasChecklist && (
          <Switch
            id="remind-checklist"
            checked={settings.remindChecklist}
            onChange={(v) => update({ remindChecklist: v })}
            label={r.checklist}
            description={r.checklistHint}
          />
        )}
        <Switch
          id="remind-hotel"
          checked={settings.remindHotel}
          onChange={(v) => update({ remindHotel: v })}
          label={r.hotel}
          description={r.hotelHint}
        />
      </div>
      <SaveError text={r.saveError} />
      <Link
        href={channelsHref}
        className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-brand-600 hover:underline"
      >
        {r.channels}
      </Link>
    </div>
  );
}

/** Notes: textarea with a counter, saved encrypted; only the owner sees them. */
export function TripNotes({
  t,
  tripId,
  initial,
}: {
  t: Messages['trips']['notes'];
  tripId: string;
  initial: string;
}) {
  const [value, setValue] = useState(initial);
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [pending, start] = useTransition();
  const length = [...value].length;
  const tooLong = length > TRIP_NOTES_MAX;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (tooLong) return;
        start(async () => {
          const r = await saveTripNotesAction(tripId, value).catch(() => ({ ok: false }));
          setStatus(r.ok ? 'saved' : 'error');
        });
      }}
    >
      <label htmlFor="trip-notes" className="block text-sm font-semibold text-ink-700">
        {t.label}
      </label>
      <textarea
        id="trip-notes"
        rows={5}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setStatus('idle');
        }}
        aria-invalid={tooLong}
        aria-describedby="trip-notes-count trip-notes-private"
        className="input mt-1.5 min-h-32 resize-y"
      />
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span id="trip-notes-private" className="flex items-center gap-1.5 text-ink-500">
          <Lock aria-hidden className="size-3.5" />
          {t.private}
        </span>
        <span
          id="trip-notes-count"
          className={tooLong ? 'font-semibold text-rose-700' : 'text-ink-500 tabular-nums'}
        >
          {format(t.counter, { count: length, max: TRIP_NOTES_MAX })}
        </span>
      </div>
      {tooLong && (
        <p className="mt-1 text-sm font-medium text-rose-700">
          {format(t.tooLong, { max: TRIP_NOTES_MAX })}
        </p>
      )}
      <div className="mt-3 flex items-center gap-3" aria-live="polite">
        <button
          type="submit"
          disabled={pending || tooLong}
          className={buttonClass({ variant: 'tinted' })}
        >
          {t.save}
        </button>
        {status === 'saved' && <span className="text-sm text-emerald-700">{t.saved}</span>}
        {status === 'error' && (
          <span role="alert" className="text-sm font-medium text-rose-700">
            {t.error}
          </span>
        )}
      </div>
    </form>
  );
}

/**
 * Budget card "Dəyiş": shows the budget calculator inline, prefilled with the trip's values; it
 * closes (focus back on the button) when the calculator saved them to the trip.
 */
export function TripBudgetEdit({
  label,
  closeLabel,
  children,
}: {
  label: string;
  closeLabel: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  useEffect(() => {
    const onSaved = () => {
      setOpen(false);
      button.current?.focus();
    };
    window.addEventListener(TRIP_BUDGET_SAVED, onSaved);
    return () => window.removeEventListener(TRIP_BUDGET_SAVED, onSaved);
  }, []);
  return (
    <div>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className={buttonClass({ variant: 'tinted' })}
      >
        {open ? closeLabel : label}
      </button>
      <div id={panelId} hidden={!open} className="mt-4 border-t border-ink-100 pt-5">
        {open && children}
      </div>
    </div>
  );
}

/**
 * "When to buy" on the trip flight card: the panel while the flight is not bought and the price
 * update is on; one line pointing to the reminder switch when it is off; nothing once bought.
 */
export function TripFlightAdvice({
  panel,
  watchOff,
  extra,
}: {
  panel: ReactNode;
  watchOff: ReactNode;
  /** Shown while the flight is not bought, whatever the price watch ("Ən ucuz vaxt" line). */
  extra?: ReactNode;
}) {
  const { settings } = useTripSettings();
  if (settings.flightBought) return null;
  return (
    <>
      {settings.remindPrice ? <div className="my-2">{panel}</div> : watchOff}
      {extra}
    </>
  );
}

/** The trip's "tell me when it's a good time to buy" switch (any plan, off by default). */
export function TripBuyAdviceSwitch({ label, hint }: { label: string; hint: string }) {
  const { settings, update } = useTripSettings();
  return (
    <Switch
      id="trip-buy-advice"
      checked={settings.remindBuyAdvice}
      onChange={(v) => update({ remindBuyAdvice: v })}
      label={label}
      description={hint}
    />
  );
}
