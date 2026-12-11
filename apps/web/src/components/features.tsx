import { BellRing, FileCheck2, Map, Search, ShieldCheck } from 'lucide-react';
import type { Messages } from '@travelapp/i18n';

export function Features({ t }: { t: Messages }) {
  const items = [
    { icon: Map, color: 'bg-emerald-50 text-emerald-600', ...t.features.map },
    { icon: Search, color: 'bg-brand-50 text-brand-600', ...t.features.budget },
    { icon: BellRing, color: 'bg-amber-50 text-amber-600', ...t.features.alerts },
    { icon: FileCheck2, color: 'bg-violet-50 text-violet-600', ...t.features.visa },
  ];

  return (
    <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14 sm:px-6">
      <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
        {t.features.title}
      </h2>
      <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(({ icon: Icon, color, title, text }) => (
          <li
            key={title}
            className="rounded-[var(--radius-card)] bg-white p-6 shadow-soft ring-1 ring-ink-100"
          >
            <span className={`grid size-11 place-items-center rounded-2xl ${color}`}>
              <Icon className="size-5" aria-hidden />
            </span>
            <h3 className="mt-4 font-semibold">{title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-500">{text}</p>
          </li>
        ))}
      </ul>

      <div className="mt-10 flex flex-col items-start gap-4 rounded-[1.75rem] bg-ink-900 p-7 text-white sm:flex-row sm:items-center sm:p-9">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/10">
          <ShieldCheck className="size-6 text-emerald-300" aria-hidden />
        </span>
        <div>
          <h3 className="text-lg font-semibold">{t.trust.title}</h3>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-200">{t.trust.text}</p>
        </div>
      </div>
    </section>
  );
}
