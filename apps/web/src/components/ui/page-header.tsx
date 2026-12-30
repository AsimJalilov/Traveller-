import type { ReactNode } from 'react';

/** Page title in the Large Title style, one optional subtitle line and one optional primary action. */
export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem]">{title}</h1>
        {subtitle ? <p className="mt-1 text-body text-secondary-label">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}
