/** All prices are integer minor units (cents) in one currency per search. */
export type Cents = number;

export const SEARCH_CURRENCY = 'USD';

export function nightsBetween(checkIn: string, checkOut: string): number {
  const ms = Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Hotel rooms needed: two guests per room. */
export function roomsFor(travelers: number): number {
  return Math.max(1, Math.ceil(travelers / 2));
}
