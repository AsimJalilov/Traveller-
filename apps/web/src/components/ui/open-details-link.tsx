'use client';

import type { ReactNode } from 'react';

/**
 * In-page link to a section that sits in a closed `<details>` row: opens the row, then scrolls
 * to it and moves focus to its summary. Works as a plain anchor without JavaScript.
 */
export function OpenDetailsLink({
  target,
  className,
  children,
}: {
  /** id of the element that holds (or is) the `<details>`. */
  target: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a
      href={`#${target}`}
      className={className}
      onClick={(e) => {
        const el = document.getElementById(target);
        const details = el?.matches('details') ? el : el?.querySelector('details');
        if (!el || !(details instanceof HTMLDetailsElement)) return;
        e.preventDefault();
        details.open = true;
        el.scrollIntoView({ block: 'start' });
        details.querySelector('summary')?.focus({ preventScroll: true });
      }}
    >
      {children}
    </a>
  );
}
