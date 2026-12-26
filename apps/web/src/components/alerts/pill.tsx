export function Pill({
  tone,
  icon,
  children,
}: {
  tone: 'good' | 'info' | 'muted' | 'warn';
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  const cls = {
    good: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    info: 'bg-brand-50 text-brand-700 ring-brand-100',
    muted: 'bg-ink-50 text-ink-500 ring-ink-200',
    warn: 'bg-amber-50 text-amber-900 ring-amber-200',
  }[tone];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${cls}`}
    >
      <span aria-hidden>{icon}</span>
      {children}
    </span>
  );
}
