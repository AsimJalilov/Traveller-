import type { FareBand } from '@travelapp/core';

/** One priced day, every text formatted on the server (same Intl data as the rest of the page). */
export interface DayFareView {
  /** User currency cents (list sort). */
  cents: number;
  returnDate: string;
  /** "142 ₼" */
  priceText: string;
  /** "142", "1,2K" (currency only in the note above the grid). */
  compactText: string;
  /** "~142 ₼-dan" */
  fromText: string;
  /** "Cü 8 yan → Cü 15 yan" */
  rangeText: string;
  departText: string;
  returnText: string;
  /** "J2 · Birbaşa" */
  detailText: string;
  alertHref: string;
  tripHref: string;
  flightHref: string;
}

export interface CalendarCellView {
  date: string;
  day: number;
  inMonth: boolean;
  past: boolean;
  band: FareBand | null;
  cheapest: boolean;
  /** Accessible name: "8 yanvar, 142 ₼, ucuz". */
  label: string;
  /** Band word for the list ("Ucuz", "Ən ucuz"). */
  bandText: string | null;
  fare: DayFareView | null;
  /** Published rest day (Bayram təqvimi): marker word + day-panel line and link. */
  holiday?: CellHolidayView | null;
}

export interface CellHolidayView {
  id: string;
  /** "Novruz" (grid marker, truncated). */
  short: string;
  /** "Novruz bayramı" (list tag). */
  name: string;
  /** "Novruz bayramı: 20–24 mart" (day panel). */
  line: string;
  href: string;
}

export interface CalendarLabels {
  prevMonth: string;
  nextMonth: string;
  view: string;
  viewGrid: string;
  viewList: string;
  legendTitle: string;
  legend: { cheapest: string; cheap: string; mid: string; high: string; none: string };
  pickDay: string;
  close: string;
  createAlert: string;
  addTrip: string;
  searchFlight: string;
  opensPartner: string;
  sponsored: string;
  nightsLabel: string;
  origin: string;
  originApply: string;
  /** \"Dəyiş\": opens the origin and trip-length controls under the summary line. */
  change: string;
  empty: string;
  listCaption: string;
  colDepart: string;
  colReturn: string;
  colPrice: string;
  colBand: string;
  sortBy: string;
  sortPrice: string;
  sortDate: string;
  listEmpty: string;
  holidayLegend: string;
  holidayLink: string;
}
