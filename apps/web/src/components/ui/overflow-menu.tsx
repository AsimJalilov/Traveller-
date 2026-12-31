'use client';

import Link, { type LinkProps } from 'next/link';
import type { AnchorHTMLAttributes } from 'react';

type AnchorLinkProps = LinkProps & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps>;
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

const ITEM =
  'flex min-h-11 w-full items-center gap-2.5 rounded-[0.5rem] px-3 text-left text-body text-label hover:bg-ink-50 focus-visible:bg-ink-50 focus-visible:outline-none';

/**
 * Menu behind a button ("…" or the avatar; HIG menus): `aria-haspopup="menu"`, opens on click,
 * Escape or a click outside closes it and focus returns to the button, arrow keys / Home / End
 * move between items. Items are `MenuLink` / `MenuButton` (role="menuitem").
 */
export function OverflowMenu({
  label,
  trigger,
  triggerClassName,
  header,
  align = 'end',
  side = 'bottom',
  triggerId,
  children,
}: {
  /** id of the "…" button, e.g. to move focus back to it after a dialog the menu opened. */
  triggerId?: string;
  /** Accessible name of the button. */
  label: string;
  trigger: ReactNode;
  triggerClassName: string;
  /** Non-interactive line above the items (e.g. the signed-in e-mail). */
  header?: ReactNode;
  align?: 'start' | 'end';
  /** `top`: opens above the button (cards inside a horizontal scroller, which clips below). */
  side?: 'bottom' | 'top';
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const items = () => [
    ...(panel.current?.querySelectorAll<HTMLElement>('[role=menuitem],[role=menuitemradio]') ?? []),
  ];

  useEffect(() => {
    if (!open) return;
    items()[0]?.focus();
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
      button.current?.focus();
      return;
    }
    if (!open) return;
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => list[(i + list.length) % list.length]?.focus();
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(list.length - 1);
    else if (e.key === 'Tab') setOpen(false);
    else return;
    if (e.key !== 'Tab') e.preventDefault();
  };

  return (
    <div ref={root} className="relative" onKeyDown={onKeyDown}>
      <button
        ref={button}
        id={triggerId}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className={triggerClassName}
      >
        {trigger}
      </button>
      <div
        ref={panel}
        id={id}
        role="menu"
        aria-label={label}
        hidden={!open}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('[role=menuitem],[role=menuitemradio]'))
            setOpen(false);
        }}
        className={`absolute z-40 w-60 rounded-[0.875rem] bg-surface p-1.5 shadow-lift ring-1 ring-separator ${
          align === 'end' ? 'right-0' : 'left-0'
        } ${side === 'top' ? 'bottom-full mb-2' : 'mt-2'}`}
      >
        {header ? (
          <div
            role="presentation"
            className="truncate px-3 py-2 text-footnote text-secondary-label"
          >
            {header}
          </div>
        ) : null}
        {children}
      </div>
    </div>
  );
}

export function MenuLink({ className = '', ...rest }: AnchorLinkProps) {
  return <Link role="menuitem" tabIndex={-1} className={`${ITEM} ${className}`.trim()} {...rest} />;
}

export function MenuButton({ className = '', type = 'button', ...rest }: ComponentProps<'button'>) {
  return (
    <button
      role="menuitem"
      tabIndex={-1}
      type={type}
      className={`${ITEM} ${className}`.trim()}
      {...rest}
    />
  );
}
