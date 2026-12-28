import { Fragment } from 'react';

/**
 * Plain text with `<mark>` around search matches. Ranges come from core `highlightRanges`; the
 * text itself is always rendered as text (never HTML, never auto-linked).
 */
export function Highlight({ text, ranges }: { text: string; ranges: readonly [number, number][] }) {
  if (!ranges.length) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let at = 0;
  ranges.forEach(([a, b], i) => {
    if (a < at) return;
    if (a > at) parts.push(<Fragment key={`t${i}`}>{text.slice(at, a)}</Fragment>);
    parts.push(
      <mark key={`m${i}`} className="rounded-sm bg-sun-400/40 px-0.5 text-ink-900">
        {text.slice(a, b)}
      </mark>,
    );
    at = b;
  });
  if (at < text.length) parts.push(<Fragment key="end">{text.slice(at)}</Fragment>);
  return <>{parts}</>;
}
