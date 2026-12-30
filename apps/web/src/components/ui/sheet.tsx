'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

/**
 * A focused task in a sheet (HIG sheets): native modal `<dialog>` — a bottom sheet with a
 * grabber on phones, centred from `sm`. Escape, the close button and a backdrop click close it;
 * focus returns to the opener (native dialog behaviour).
 */
export function Sheet({
  open,
  onClose,
  title,
  closeLabel,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  closeLabel: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="fixed inset-x-0 bottom-0 mx-auto mt-auto mb-0 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[1.25rem] bg-surface p-0 text-label shadow-lift backdrop:bg-ink-900/40 sm:inset-0 sm:m-auto sm:rounded-[1.25rem]"
    >
      <div className="sticky top-0 z-10 bg-surface px-4 pt-2 pb-3">
        <div aria-hidden className="mx-auto mb-2 h-1.5 w-9 rounded-full bg-ink-200 sm:hidden" />
        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-title-3">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="grid size-11 place-items-center rounded-full text-secondary-label hover:bg-ink-100 focus-visible:outline-2 focus-visible:outline-tint"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
      </div>
      <div className="px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">{children}</div>
    </dialog>
  );
}
