'use client';

import { BellPlus } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';

/**
 * "Yeni xəbərdarlıq": the page's one primary action opens the alert form in a sheet. Opens by
 * itself when the page was reached with a prefilled route (search, calendar, holidays) or
 * with `#new` in the address.
 */
export function NewAlertSheet({
  label,
  closeLabel,
  openInitially,
  children,
}: {
  label: string;
  closeLabel: string;
  openInitially: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(openInitially);
  useEffect(() => {
    const fromHash = () => {
      if (window.location.hash === '#new') setOpen(true);
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, []);
  return (
    <>
      <Button onClick={() => setOpen(true)} className="w-full sm:w-auto" aria-haspopup="dialog">
        <BellPlus aria-hidden className="size-4" />
        {label}
      </Button>
      <Sheet
        open={open}
        onClose={() => {
          setOpen(false);
          if (window.location.hash === '#new')
            history.replaceState(null, '', window.location.pathname + window.location.search);
        }}
        title={label}
        closeLabel={closeLabel}
      >
        {children}
      </Sheet>
    </>
  );
}
