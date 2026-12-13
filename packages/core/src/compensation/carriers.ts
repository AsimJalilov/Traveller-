/**
 * Licensing region of common operating carriers (IATA code → region). Used only to decide
 * which passenger-rights regime applies to inbound flights. Unknown carriers count as "other";
 * the user can still claim and the airline/authority makes the final decision.
 */
export type CarrierRegion = 'EU' | 'UK' | 'TR' | 'other';

const EU =
  'AF KL LH LX OS SN AZ IB VY UX TP SK AY EI FR W6 W4 HV TO U2 EC EW 4U DY D8 LO OK RO A3 OA BT LG FB OU JU JP 0B EN WK DE X3 HG V7 NT YW I2 QS VL'.split(
    ' ',
  );
const UK = 'BA VS LS BY T3 LM'.split(' ');
const TR = 'TK PC XQ VF 8Q KK XC'.split(' ');

export function carrierRegion(code: string): CarrierRegion {
  const c = code.trim().toUpperCase();
  if (TR.includes(c)) return 'TR';
  // EU/EEA/CH licence; "U2" is easyJet UK but also sells EU-licensed (EC/EJU) flights — treated as EU.
  if (EU.includes(c)) return 'EU';
  if (UK.includes(c)) return 'UK';
  return 'other';
}

/** "TK 342", "tk342" → { carrier: "TK", number: "342" } */
export function parseFlightNumber(raw: string): { carrier: string; number: string } | null {
  const m = /^\s*([A-Z0-9]{2})\s*(\d{1,4}[A-Z]?)\s*$/i.exec(raw);
  if (!m?.[1] || !m[2] || /^\d{2}$/.test(m[1])) return null;
  return { carrier: m[1].toUpperCase(), number: m[2].toUpperCase() };
}
