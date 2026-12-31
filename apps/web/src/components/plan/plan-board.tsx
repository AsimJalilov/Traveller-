'use client';

import { useActionState, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  BedDouble,
  Bus,
  CalendarArrowUp,
  ExternalLink,
  Landmark,
  Loader2,
  MapPin,
  MoreHorizontal,
  Pencil,
  Plus,
  Route,
  Star,
  Trash2,
  Utensils,
} from 'lucide-react';
import type { PlanCategory } from '@travelapp/core';
import { format, type Messages } from '@travelapp/i18n';
import { Button, buttonClass } from '@/components/ui/button';
import { MenuButton, OverflowMenu } from '@/components/ui/overflow-menu';
import { Sheet } from '@/components/ui/sheet';
import {
  deletePlanItemAction,
  movePlanItemAction,
  savePlanItemAction,
  type PlanFormState,
} from '@/app/[locale]/trips/plan-actions';
import type { PlanItemView, PlanView } from '@/lib/day-plan';

type T = Messages['dayPlan'];

const CATEGORY_ICON: Record<PlanCategory, typeof Landmark> = {
  sight: Landmark,
  food: Utensils,
  transport: Bus,
  stay: BedDouble,
  other: Star,
};

const FIELD =
  'mt-1 block min-h-11 w-full rounded-control bg-surface px-3 text-body text-label ring-1 ring-separator focus:outline-2 focus:outline-tint aria-[invalid=true]:ring-destructive';

const hidden = (fields: Record<string, string>) =>
  Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />);

/**
 * Gün-gün plan board: one group per day (title, date, route link, items in display order, one
 * "Əlavə et"), Plansız when it has items, a sheet for add / edit, a sheet for "move to day" and a
 * confirm dialog for delete. Everything posts server actions; the page re-renders after each.
 */
export function PlanBoard({
  view,
  t,
  locale,
  travelNotes,
}: {
  view: PlanView;
  t: T;
  locale: string;
  /** Tranzit lines on travel days ("Aktarma IST · 3 s 20 dəq · …"), keyed by `day`. */
  travelNotes?: Record<string, string[]>;
}) {
  const [editing, setEditing] = useState<{ item: PlanItemView | null; day: string } | null>(null);
  const [moving, setMoving] = useState<PlanItemView | null>(null);
  const [deleting, setDeleting] = useState<PlanItemView | null>(null);
  const base = { locale, tripId: view.tripId };
  const canAdd = view.canEdit && !view.tripFull;

  const row = (i: PlanItemView) => (
    <ItemRow
      key={i.id}
      i={i}
      t={t}
      base={base}
      canEdit={view.canEdit}
      onEdit={() => setEditing({ item: i, day: i.day === null ? 'none' : String(i.day) })}
      onMove={() => setMoving(i)}
      onDelete={() => setDeleting(i)}
    />
  );

  return (
    <div className="mt-6 flex flex-col gap-7">
      {view.tripFull && view.canEdit ? (
        <p
          className="px-1 text-subhead font-medium text-secondary-label"
          data-testid="plan-trip-full"
        >
          {format(t.tripFull, { limit: view.limits.perTrip })}
        </p>
      ) : null}
      {view.days.map((d) => (
        <section
          key={d.day}
          id={`day-${d.day}`}
          aria-labelledby={`day-${d.day}-title`}
          className="scroll-mt-20"
          data-testid="plan-day"
        >
          <div className="mb-2 flex flex-wrap items-end justify-between gap-x-3 px-1">
            <h2 id={`day-${d.day}-title`} className="min-w-0">
              <span className="block text-title-3 text-label">{d.title}</span>
              <span className="block text-subhead font-normal text-secondary-label">
                {d.dateText}
              </span>
            </h2>
            {d.routeUrl ? (
              <a
                href={d.routeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="-mr-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-subhead font-semibold text-tint hover:bg-tint-soft"
                data-testid="plan-route"
              >
                <Route aria-hidden className="size-4" />
                {t.route}
                <ExternalLink aria-hidden className="size-3.5" />
                <span className="sr-only">{`(${t.opensGoogle})`}</span>
              </a>
            ) : null}
          </div>
          {travelNotes?.[String(d.day)]?.map((line) => (
            <p
              key={line}
              className="mb-2 flex items-start gap-1.5 px-1 text-footnote text-secondary-label"
              data-testid="plan-transit"
            >
              <Route aria-hidden className="mt-0.5 size-3.5 shrink-0" />
              {line}
            </p>
          ))}
          <div className="overflow-hidden rounded-group bg-surface ring-1 ring-separator">
            {d.items.length ? (
              <ol className="divide-y divide-separator">{d.items.map(row)}</ol>
            ) : null}
            {canAdd && !d.full ? (
              <button
                type="button"
                onClick={() => setEditing({ item: null, day: String(d.day) })}
                aria-label={format(t.addTo, { day: d.title })}
                className={`flex min-h-11 w-full items-center gap-2 px-4 py-2.5 text-left text-body font-medium text-tint hover:bg-ink-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tint ${
                  d.items.length ? 'border-t border-separator' : ''
                }`}
                data-testid="plan-add"
              >
                <Plus aria-hidden className="size-5" />
                {t.add}
              </button>
            ) : d.full && view.canEdit ? (
              <p className="border-t border-separator px-4 py-3 text-footnote text-secondary-label">
                {d.fullText}
              </p>
            ) : !d.items.length ? (
              <p className="px-4 py-3 text-subhead text-secondary-label">—</p>
            ) : null}
          </div>
          {d.routeNote ? (
            <p className="mt-1.5 px-1 text-footnote text-secondary-label">{d.routeNote}</p>
          ) : null}
        </section>
      ))}

      {view.unplanned.length ? (
        <section id="unplanned" aria-labelledby="unplanned-title" data-testid="plan-unplanned">
          <h2 id="unplanned-title" className="mb-1 px-1 text-title-3 text-label">
            {t.unplanned}
          </h2>
          <p className="mb-2 px-1 text-subhead text-secondary-label">{t.unplannedHint}</p>
          <ol className="divide-y divide-separator overflow-hidden rounded-group bg-surface ring-1 ring-separator">
            {view.unplanned.map(row)}
          </ol>
        </section>
      ) : null}

      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.item ? t.form.editTitle : t.form.addTitle}
        closeLabel={t.close}
      >
        {editing ? (
          <PlanItemForm
            key={editing.item?.id ?? `new-${editing.day}`}
            t={t}
            base={base}
            item={editing.item}
            day={editing.day}
            view={view}
            onDone={() => setEditing(null)}
          />
        ) : null}
      </Sheet>

      <Sheet
        open={moving !== null}
        onClose={() => setMoving(null)}
        title={t.moveTitle}
        closeLabel={t.close}
      >
        {moving ? (
          <ul className="flex flex-col gap-1" data-testid="plan-move-list">
            {view.dayOptions.map((o) => {
              const current = (moving.day === null ? 'none' : String(moving.day)) === o.value;
              return (
                <li key={o.value}>
                  <form action={movePlanItemAction}>
                    {hidden({ ...base, itemId: moving.id, day: o.value })}
                    <button
                      type="submit"
                      disabled={current}
                      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-control px-3 text-left text-body text-label hover:bg-ink-50 focus-visible:outline-2 focus-visible:outline-tint disabled:text-secondary-label"
                    >
                      <span className="min-w-0">{o.label}</span>
                      {current ? (
                        <span className="shrink-0 text-footnote text-secondary-label">
                          {t.current}
                        </span>
                      ) : null}
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        ) : null}
      </Sheet>

      <ConfirmDelete t={t} base={base} item={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}

function ItemRow({
  i,
  t,
  base,
  canEdit,
  onEdit,
  onMove,
  onDelete,
}: {
  i: PlanItemView;
  t: T;
  base: { locale: string; tripId: string };
  canEdit: boolean;
  onEdit: () => void;
  onMove: () => void;
  onDelete: () => void;
}) {
  const Icon = CATEGORY_ICON[i.category] ?? MapPin;
  const menuId = useId();
  const step = (direction: 'up' | 'down', can: boolean, label: string, icon: ReactNode) => (
    <form action={movePlanItemAction}>
      {hidden({ ...base, itemId: i.id, direction })}
      <MenuButton
        type={can ? 'submit' : 'button'}
        aria-disabled={can ? undefined : true}
        onClick={(e) => {
          if (!can) e.preventDefault();
        }}
        className={can ? '' : 'cursor-not-allowed text-secondary-label opacity-60'}
      >
        {icon}
        {label}
      </MenuButton>
    </form>
  );
  return (
    <li
      id={`item-${i.id}`}
      className="flex scroll-mt-24 gap-3 py-2.5 pr-1 pl-4"
      data-testid="plan-item"
    >
      <div className="w-12 shrink-0 pt-0.5 text-subhead tabular-nums" aria-hidden>
        {i.startTime ? (
          <>
            <span className="block font-semibold text-label">{i.startTime}</span>
            {i.endTime ? <span className="block text-secondary-label">{i.endTime}</span> : null}
          </>
        ) : (
          <span className="grid size-8 place-items-center rounded-lg bg-tint-soft text-tint">
            <Icon className="size-[1.125rem]" />
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1 py-0.5">
        {i.timeText ? <span className="sr-only">{`${i.timeText}, `}</span> : null}
        <p className="text-body break-words text-label">{i.title}</p>
        <p className="text-subhead break-words text-secondary-label">
          {i.categoryText}
          {i.place ? ` · ${i.place}` : null}
        </p>
        {i.note ? (
          <p className="mt-1 line-clamp-3 text-footnote break-words whitespace-pre-line text-secondary-label">
            {i.note}
          </p>
        ) : null}
        {i.editedBy ? (
          <p className="mt-1 text-caption text-secondary-label" data-testid="plan-edited-by">
            {i.editedBy}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-start">
        <a
          href={i.mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={format(t.openMapFor, { title: i.title })}
          title={t.openMap}
          className="grid size-11 place-items-center rounded-full text-tint hover:bg-tint-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint"
          data-testid="plan-map"
        >
          <MapPin aria-hidden className="size-5" />
        </a>
        {canEdit ? (
          <OverflowMenu
            label={format(t.menu, { title: i.title })}
            triggerId={menuId}
            trigger={<MoreHorizontal aria-hidden className="size-5" />}
            triggerClassName="grid size-11 place-items-center rounded-full text-tint hover:bg-tint-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint"
          >
            <MenuButton onClick={onEdit}>
              <Pencil aria-hidden className="size-4" />
              {t.edit}
            </MenuButton>
            {step('up', i.canUp, t.moveUp, <ArrowUp aria-hidden className="size-4" />)}
            {step('down', i.canDown, t.moveDown, <ArrowDown aria-hidden className="size-4" />)}
            <MenuButton onClick={onMove}>
              <CalendarArrowUp aria-hidden className="size-4" />
              {t.moveTo}
            </MenuButton>
            <MenuButton onClick={onDelete} className="text-destructive">
              <Trash2 aria-hidden className="size-4" />
              {t.delete}
            </MenuButton>
          </OverflowMenu>
        ) : null}
      </div>
    </li>
  );
}

function Submit({ t }: { t: T['form'] }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonClass({ variant: 'filled' })}>
      {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
      {pending ? t.saving : t.save}
    </button>
  );
}

function PlanItemForm({
  t,
  base,
  item,
  day,
  view,
  onDone,
}: {
  t: T;
  base: { locale: string; tripId: string };
  item: PlanItemView | null;
  day: string;
  view: PlanView;
  onDone: () => void;
}) {
  const [state, action] = useActionState<PlanFormState, FormData>(savePlanItemAction, null);
  // Controlled fields: React resets uncontrolled ones after a form action, which would wipe
  // what was typed when the server refuses the save.
  const [v, setV] = useState({
    title: item?.title ?? '',
    day,
    startTime: item?.startTime ?? '',
    endTime: item?.endTime ?? '',
    place: item?.place ?? '',
  });
  const bind = (k: keyof typeof v) => ({
    value: v[k],
    onChange: (e: { target: { value: string } }) => setV((o) => ({ ...o, [k]: e.target.value })),
  });
  const formRef = useRef<HTMLFormElement>(null);
  const [note, setNote] = useState(item?.note ?? '');
  const [category, setCategory] = useState<string>(item?.category ?? 'sight');
  const id = useId();
  const f = t.form;

  // A successful save closes the sheet (once per save).
  const [seen, setSeen] = useState(state?.savedAt);
  if (state?.savedAt !== seen) {
    setSeen(state?.savedAt);
    if (state?.ok) onDone();
  }
  // A refused save moves focus to the first field with an error (and scrolls it into view).
  useEffect(() => {
    if (state && !state.ok) {
      const el = formRef.current?.querySelector<HTMLElement>('[aria-invalid=true]');
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: 'center' });
    }
  }, [state]);

  const err = (k: string) => {
    const code = state?.errors?.[k];
    return code ? (t.errors[code as keyof T['errors']] ?? t.errors.generic) : null;
  };
  const top =
    state?.error && state.error !== 'invalid'
      ? format(t.errors[state.error as keyof T['errors']] ?? t.errors.generic, {
          limit: state.limit ?? view.limits.perDay,
        })
      : null;
  const field = (name: string, label: string, input: ReactNode, hint?: string) => {
    const e = err(name);
    return (
      <label className="block text-subhead font-medium text-label">
        {label}
        {input}
        {e || hint ? (
          <span
            id={`${id}-${name}`}
            className="mt-1 block text-footnote font-normal text-secondary-label"
          >
            {e ? <span className="font-medium text-destructive">{e}</span> : hint}
          </span>
        ) : null}
      </label>
    );
  };
  const aria = (name: string, hint?: boolean) => ({
    'aria-invalid': err(name) ? true : undefined,
    'aria-describedby': err(name) || hint ? `${id}-${name}` : undefined,
  });

  return (
    <form
      ref={formRef}
      action={action}
      className="flex flex-col gap-4"
      data-testid="plan-form"
      noValidate
    >
      {hidden({ ...base, itemId: item?.id ?? '', category })}
      {field(
        'title',
        f.title,
        <input
          name="title"
          required
          maxLength={80}
          {...bind('title')}
          placeholder={f.titlePlaceholder}
          autoComplete="off"
          className={FIELD}
          {...aria('title')}
        />,
      )}
      {field(
        'day',
        f.day,
        <select name="day" {...bind('day')} className={FIELD} {...aria('day')}>
          {view.dayOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>,
      )}
      <div className="grid grid-cols-2 gap-3">
        {field(
          'startTime',
          f.start,
          <input
            type="time"
            name="startTime"
            {...bind('startTime')}
            className={FIELD}
            {...aria('startTime', true)}
          />,
          f.timeHint,
        )}
        {field(
          'endTime',
          f.end,
          <input
            type="time"
            name="endTime"
            {...bind('endTime')}
            className={FIELD}
            {...aria('endTime')}
          />,
        )}
      </div>
      <fieldset>
        <legend className="text-subhead font-medium text-label">{f.category}</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {view.categories.map((c) => {
            const Icon = CATEGORY_ICON[c.value];
            const on = category === c.value;
            return (
              <label
                key={c.value}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-subhead font-medium ring-1 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-tint ${
                  on
                    ? 'bg-tint text-on-fill ring-tint'
                    : 'bg-surface text-label ring-separator hover:bg-ink-50'
                }`}
              >
                <input
                  type="radio"
                  name="categoryChoice"
                  value={c.value}
                  checked={on}
                  onChange={() => setCategory(c.value)}
                  className="sr-only"
                />
                <Icon aria-hidden className="size-4" />
                {c.label}
              </label>
            );
          })}
        </div>
      </fieldset>
      {field(
        'place',
        f.place,
        <input
          name="place"
          maxLength={160}
          {...bind('place')}
          autoComplete="off"
          className={FIELD}
          {...aria('place', true)}
        />,
        f.placeHint,
      )}
      {field(
        'note',
        f.note,
        <textarea
          name="note"
          maxLength={500}
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={`${FIELD} py-2.5`}
          {...aria('note', true)}
        />,
        format(f.counter, { count: [...note].length, max: 500 }),
      )}
      <p aria-live="polite" className="text-subhead font-medium text-destructive empty:hidden">
        {top}
      </p>
      <div className="flex flex-wrap gap-2">
        <Submit t={f} />
        <Button variant="plain" onClick={onDone}>
          {f.cancel}
        </Button>
      </div>
    </form>
  );
}

function ConfirmDelete({
  t,
  base,
  item,
  onClose,
}: {
  t: T;
  base: { locale: string; tripId: string };
  item: PlanItemView | null;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const textId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (item && !d.open) d.showModal();
    if (!item && d.open) d.close();
  }, [item]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby={titleId}
      aria-describedby={textId}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-group bg-surface p-0 text-label shadow-lift backdrop:bg-scrim"
    >
      <div className="p-6">
        <h2 id={titleId} className="text-title-3">
          {t.deleteTitle}
        </h2>
        <p id={textId} className="mt-2 text-subhead break-words text-secondary-label">
          {item ? `${item.title}. ${t.deleteText}` : t.deleteText}
        </p>
        <form
          action={deletePlanItemAction}
          className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"
        >
          {hidden({ ...base, itemId: item?.id ?? '' })}
          <button
            type="button"
            autoFocus
            onClick={() => ref.current?.close()}
            className={buttonClass({ variant: 'plain' })}
          >
            {t.cancel}
          </button>
          <button type="submit" className={buttonClass({ variant: 'destructive' })}>
            {t.delete}
          </button>
        </form>
      </div>
    </dialog>
  );
}
