'use client';

import { BookmarkCheck, BookmarkPlus, ExternalLink, Loader2, MoreHorizontal } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Locale } from '@travelapp/i18n';
import {
  SaveTripNotice,
  useSaveTrip,
  type SaveTripLabels,
  type SaveTripPayload,
} from '@/components/trips/save-trip-button';
import { MenuButton, MenuLink, OverflowMenu } from '@/components/ui/overflow-menu';

export type TripMenuItem = {
  href: string;
  label: string;
  icon: ReactNode;
  /** Partner link through `/go`: new tab, sponsored. */
  partner?: { title: string; opens: string };
};

export interface TripMenuSave {
  labels: SaveTripLabels;
  signedIn: boolean;
  savedId: string | null;
  returnPath: string;
  payload: SaveTripPayload;
}

const ICON = 'size-[1.125rem] shrink-0 text-tint';

/**
 * The "…" menu of a trip card (HIG menus): the secondary actions that used to be buttons —
 * links (price alert, other dates, hotel…) and "Save trip". The save result (plan limit, error)
 * shows under the card's action row, outside the menu.
 */
export function TripCardMenu({
  locale,
  label,
  items,
  save,
  side,
}: {
  locale: Locale;
  /** Passed to OverflowMenu (`top` inside the weekend swipe row). */
  side?: 'bottom' | 'top';
  /** Accessible name, unique per card ("Gürcüstan: daha çox əməliyyat"). */
  label: string;
  items: TripMenuItem[];
  save?: TripMenuSave;
}) {
  const saver = useSaveTrip(
    locale,
    save?.payload ?? { destinationCode: '', startDate: '', endDate: '', travelers: 1, style: '' },
    save?.returnPath ?? '',
  );
  const signIn = save
    ? `/${locale}/sign-in?next=${encodeURIComponent(`/${locale}${save.returnPath}`)}`
    : '';
  return (
    <>
      <OverflowMenu
        label={label}
        side={side}
        trigger={<MoreHorizontal aria-hidden className="size-5" />}
        triggerClassName="grid size-11 shrink-0 place-items-center rounded-control bg-tint-soft text-tint hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint"
      >
        {items.map((i) =>
          i.partner ? (
            <MenuLink
              key={i.href}
              href={i.href}
              target="_blank"
              rel="sponsored nofollow noopener"
              title={i.partner.title}
              prefetch={false}
            >
              <span aria-hidden className={ICON}>
                {i.icon}
              </span>
              <span className="flex-1">
                {i.label}
                <span className="sr-only"> {i.partner.opens}</span>
              </span>
              <ExternalLink aria-hidden className="size-4 shrink-0 text-secondary-label" />
            </MenuLink>
          ) : (
            <MenuLink key={i.href} href={i.href}>
              <span aria-hidden className={ICON}>
                {i.icon}
              </span>
              {i.label}
            </MenuLink>
          ),
        )}
        {save &&
          (!save.signedIn ? (
            <MenuLink href={signIn}>
              <BookmarkPlus aria-hidden className={ICON} />
              {save.labels.signInToSave}
            </MenuLink>
          ) : save.savedId ? (
            <MenuLink href={`/${locale}/trips/${save.savedId}`}>
              <BookmarkCheck aria-hidden className={ICON} />
              {save.labels.saved}
            </MenuLink>
          ) : (
            <MenuButton onClick={saver.save} disabled={saver.pending} aria-busy={saver.pending}>
              {saver.pending ? (
                <Loader2 aria-hidden className={`${ICON} animate-spin`} />
              ) : (
                <BookmarkPlus aria-hidden className={ICON} />
              )}
              {save.labels.save}
            </MenuButton>
          ))}
      </OverflowMenu>
      {save && saver.state.kind !== 'idle' && (
        <div className="basis-full">
          <SaveTripNotice locale={locale} labels={save.labels} state={saver.state} />
        </div>
      )}
    </>
  );
}
