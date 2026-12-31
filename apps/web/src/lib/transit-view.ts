import {
  resultsNeedTransitAction,
  pickLocalized,
  type TransitConnectionResult,
  type TransitReason,
  type TransitSummary,
  type TransitVerdict,
} from '@travelapp/core';
import { format, getMessages, plural, regionName, type Locale } from '@travelapp/i18n';

/**
 * Localized view of a transit check: the same JSON for web components and the app API, so
 * every surface shows the same words. Never verification dates or admin notes.
 */
export interface TransitRowView {
  airport: string;
  nextAirport: string | null;
  title: string;
  slice: number;
  sliceLabel: string | null;
  verdict: TransitVerdict;
  verdictText: string;
  scenarioText: string;
  layoverText: string | null;
  /** Minutes when the times are known (bookings, tracked flights); null otherwise. */
  layoverMinutes: number | null;
  reasons: string[];
  conditions: string | null;
  exemption: string | null;
  maxHours: string | null;
  eta: { label: string; url: string } | null;
  sourceUrl: string | null;
  alternate: string | null;
  /** Skipped connection (home / destination / inside Schengen): one muted line only. */
  skipped: string | null;
  /** Country page slug-free link target (country code) for skipped destination lines. */
  countryCode: string | null;
  askHeld: boolean;
}

export interface TransitView {
  verdict: TransitVerdict | null;
  verdictText: string | null;
  connectionsText: string;
  connections: number;
  airports: string[];
  rows: TransitRowView[];
  /** An exemption on a rule would help and the held visas are not answered. */
  askHeld: boolean;
  /** Visa or ETA needed (booking acknowledgement, reminders). */
  needsAck: boolean;
  disclaimer: string;
}

export function layoverText(locale: Locale, minutes: number | null, overnight = false) {
  const t = getMessages(locale).transit.layover;
  if (minutes === null) return overnight ? t.night : t.unknown;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const v = h && m ? format(t.hm, { h, m }) : h ? format(t.h, { h }) : format(t.m, { m });
  return overnight ? `${v} · ${t.night}` : v;
}

export function verdictText(locale: Locale, v: TransitVerdict, etaName?: string | null): string {
  const t = getMessages(locale).transit.verdict;
  if (v === 'eta_required')
    return etaName ? format(t.eta_required, { eta: etaName }) : t.etaGeneric;
  return t[v];
}

function reasonText(locale: Locale, r: TransitReason, c: TransitConnectionResult): string | null {
  const t = getMessages(locale).transit.reason;
  switch (r) {
    case 'airport_change':
      return format(t.airport_change, { from: c.airport, to: c.nextAirport ?? c.airport });
    case 'long_layover':
      return format(t.long_layover, { hours: 12 });
    case 'schengen_entry':
      return format(t.schengen_entry, { airport: c.airport });
    case 'ticket_unknown':
      return null; // shown as the alternate line
    default:
      return t[r];
  }
}

export function transitView(
  locale: Locale,
  results: readonly TransitConnectionResult[],
  summary: TransitSummary,
): TransitView {
  const t = getMessages(locale).transit;
  const multiSlice = results.some((r) => r.slice > 0);
  const rows = results.map((c): TransitRowView => {
    const country = c.country ? regionName(locale, c.country) : null;
    const title = country ? format(t.airportOf, { airport: c.airport, country }) : c.airport;
    const rule = c.rule;
    const skippedText = c.skipped
      ? c.skipped === 'home_country'
        ? format(t.skipped.home_country, { country: country ?? c.airport })
        : c.skipped === 'destination_entry'
          ? format(t.skipped.destination_entry, { country: country ?? c.airport })
          : format(t.skipped.schengen_internal, {
              country: c.entryCountry ? regionName(locale, c.entryCountry) : (country ?? ''),
            })
      : null;
    const reasons = c.reasons.flatMap((r) => {
      const s = reasonText(locale, r, c);
      return s ? [s] : [];
    });
    if (c.derivedFrom === 'visa_rule' && c.derivedVisa && !c.reasons.includes('schengen_entry'))
      reasons.push(t.derived[c.derivedVisa]);
    const visaName = (code: string) =>
      code === 'EEA'
        ? t.held.EEA
        : ((getMessages(locale).visaList.visaNames as Record<string, string>)[code] ?? code);
    const exemption = c.exemptionApplied
      ? format(t.exemption.applied, { visa: visaName(c.exemptionApplied) })
      : c.exemptionWouldHelp?.length
        ? format(t.exemption.wouldHelp, { visas: c.exemptionWouldHelp.map(visaName).join(', ') })
        : null;
    const alt = c.alternate
      ? format(t.reason.ticket_unknown, {
          verdict: verdictText(locale, c.alternate.verdict, c.alternate.rule?.etaName),
        })
      : null;
    return {
      airport: c.airport,
      nextAirport: c.nextAirport ?? null,
      title,
      slice: c.slice,
      sliceLabel: multiSlice ? (c.slice === 0 ? t.outboundSlice : t.returnSlice) : null,
      verdict: c.verdict,
      verdictText: verdictText(locale, c.verdict, rule?.etaName),
      scenarioText: t.scenario[c.scenario],
      layoverText:
        c.technicalStop || c.skipped
          ? null
          : layoverText(locale, c.layoverMinutes, c.reasons.includes('overnight')),
      layoverMinutes: c.layoverMinutes,
      reasons,
      conditions: rule ? pickLocalized(rule.conditionsText, locale) : null,
      exemption:
        exemption ??
        (rule && c.exemptionApplied ? pickLocalized(rule.exemptionText, locale) : null),
      maxHours: rule?.maxHours ? format(t.maxHours, { n: rule.maxHours }) : null,
      eta:
        c.verdict === 'eta_required' && rule?.applyUrl
          ? { label: format(t.applyEta, { eta: rule.etaName ?? 'ETA' }), url: rule.applyUrl }
          : null,
      sourceUrl: rule?.sourceUrl ?? null,
      alternate: alt,
      skipped: skippedText,
      countryCode: c.skipped === 'destination_entry' ? c.country : null,
      askHeld: !!c.exemptionWouldHelp?.length,
    };
  });
  return {
    verdict: summary.verdict,
    verdictText: summary.verdict
      ? verdictText(
          locale,
          summary.verdict,
          results.find((r) => r.verdict === summary.verdict)?.rule?.etaName,
        )
      : null,
    connectionsText: plural(locale, t.connections, summary.connections),
    connections: summary.connections,
    airports: summary.airports,
    rows,
    askHeld: rows.some((r) => r.askHeld),
    needsAck: resultsNeedTransitAction(results),
    disclaimer: t.disclaimer,
  };
}

/** Compact chip text for cards and lists (no green: ok returns null). */
export function transitChipText(locale: Locale, v: TransitVerdict | null): string | null {
  if (!v || v === 'ok') return null;
  return getMessages(locale).transit.chip[v];
}
