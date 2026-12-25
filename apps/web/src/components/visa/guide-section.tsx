'use client';

import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * One guide section: an h2 with an anchor, collapsible (the first ones start open), opened by
 * its "On this page" link. Keyboard operable (<details>/<summary>).
 */
export function GuideSection({
  id,
  title,
  defaultOpen,
  children,
}: {
  id: string;
  title: string;
  defaultOpen: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => {
    // Opening from the section index (#id), also when the page loads with that hash.
    const onHash = () => {
      if (window.location.hash === `#${id}`) setOpen(true);
    };
    const frame = requestAnimationFrame(onHash);
    window.addEventListener('hashchange', onHash);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('hashchange', onHash);
    };
  }, [id]);
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="rounded-[1.75rem] bg-white shadow-soft ring-1 ring-ink-100"
    >
      <details
        id={id}
        open={open}
        onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
        className="group scroll-mt-24"
      >
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-[1.75rem] px-6 py-4 sm:px-8 [&::-webkit-details-marker]:hidden">
          <h2 id={`${id}-title`} tabIndex={-1} className="text-lg font-bold">
            {title}
          </h2>
          <ChevronDown
            className="size-5 shrink-0 text-ink-500 transition group-open:rotate-180"
            aria-hidden
          />
        </summary>
        <div className="px-6 pb-6 sm:px-8 sm:pb-8">{children}</div>
      </details>
    </section>
  );
}
