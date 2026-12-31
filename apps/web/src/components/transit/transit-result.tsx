import { ExternalLink, Info } from 'lucide-react';
import type { Messages } from '@travelapp/i18n';
import type { TransitRowView, TransitView } from '@/lib/transit-view';
import { TransitBadge } from './transit-badge';

type T = Messages['transit'];

function Row({ r, t }: { r: TransitRowView; t: T }) {
  if (r.skipped)
    return (
      <li
        className="flex items-start gap-2 px-4 py-3 text-sm text-secondary-label"
        data-testid="transit-skipped"
      >
        <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>
          <span className="font-semibold text-label">{r.title}</span> — {r.skipped}
        </span>
      </li>
    );
  return (
    <li className="space-y-2 px-4 py-4" data-testid="transit-row" data-verdict={r.verdict}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="font-semibold text-label">
          {r.sliceLabel ? <span className="text-secondary-label">{r.sliceLabel} · </span> : null}
          {r.title}
        </p>
        {r.layoverText ? <p className="text-sm text-secondary-label">{r.layoverText}</p> : null}
      </div>
      <p className="text-sm text-secondary-label">{r.scenarioText}</p>
      <TransitBadge verdict={r.verdict} label={r.verdictText} />
      {r.reasons.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-sm text-label">
          {r.reasons.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      )}
      {r.conditions ? <p className="text-sm text-label">{r.conditions}</p> : null}
      {r.maxHours ? <p className="text-sm text-label">{r.maxHours}</p> : null}
      {r.exemption ? <p className="text-sm text-label">{r.exemption}</p> : null}
      {r.alternate ? (
        <p className="rounded-xl bg-ink-50 px-3 py-2 text-sm text-label">{r.alternate}</p>
      ) : null}
      <div className="flex flex-wrap gap-x-4">
        {r.eta ? (
          <a
            href={r.eta.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-tint hover:underline"
          >
            {r.eta.label} <ExternalLink aria-hidden className="size-3.5" />
          </a>
        ) : null}
        {r.sourceUrl ? (
          <a
            href={r.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-tint hover:underline"
          >
            {t.source} <ExternalLink aria-hidden className="size-3.5" />
          </a>
        ) : null}
      </div>
    </li>
  );
}

/** Per-connection transit result (checker, trip page, Duffel offer). Same words everywhere. */
export function TransitResult({
  view,
  t,
  showSummary = true,
  footer,
}: {
  view: TransitView;
  t: T;
  showSummary?: boolean;
  footer?: React.ReactNode;
}) {
  return (
    <div className="space-y-3" data-testid="transit-result">
      {showSummary && view.verdict && view.verdictText ? (
        <p className="flex flex-wrap items-center gap-2 text-sm text-secondary-label">
          <TransitBadge verdict={view.verdict} label={view.verdictText} />
          <span>{view.connectionsText}</span>
        </p>
      ) : null}
      {view.rows.length === 0 ? (
        <p className="text-sm text-secondary-label">{t.noConnections}</p>
      ) : (
        <ul className="divide-y divide-separator rounded-group bg-surface ring-1 ring-separator">
          {view.rows.map((r, i) => (
            <Row key={`${r.slice}-${r.airport}-${i}`} r={r} t={t} />
          ))}
        </ul>
      )}
      {footer}
      <p className="text-xs text-secondary-label">{view.disclaimer}</p>
    </div>
  );
}
