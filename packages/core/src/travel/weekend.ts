import { searchBudgetTrips, type BudgetSearchDeps, type TripOption } from './budget-search';
import { addDays } from './money';

export const WEEKEND_COUNT = 4;
export const WEEKEND_TRIPS_PER_WEEKEND = 3;
export const WEEKEND_DEFAULT_ORIGIN = 'GYD';
export const WEEKEND_DEFAULT_PASSPORT = 'AZ';

export interface Weekend {
  /** Friday (ISO date). */
  departDate: string;
  /** Sunday (ISO date). */
  returnDate: string;
}

/**
 * The next `count` weekends, Friday → Sunday (2 nights). The first is the first Friday strictly
 * after `today` (ISO date, UTC), so on a Friday the list starts a week later.
 */
export function nextWeekends(today: string, count = WEEKEND_COUNT): Weekend[] {
  const day = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 = Sunday … 5 = Friday
  const toFriday = (5 - day + 7) % 7 || 7;
  const first = addDays(today, toFriday);
  return Array.from({ length: Math.max(0, count) }, (_, i) => {
    const departDate = addDays(first, i * 7);
    return { departDate, returnDate: addDays(departDate, 2) };
  });
}

export interface WeekendTripsGroup extends Weekend {
  /** Up to 3 cheapest visa-free options, total ascending. */
  options: TripOption[];
  /** Destinations considered for this weekend. */
  checked: number;
  /** Destinations where a provider failed. */
  failed: string[];
}

export interface WeekendTripsResult {
  origin: string;
  currency: string;
  weekends: WeekendTripsGroup[];
}

/**
 * Cheapest flight + hotel per weekend for 1 traveller, visa-free destinations only
 * (no visa on arrival, e-visa, ETA or third-country visa), no budget cap. Options whose
 * 3 stay days exceed the visa-free stay are dropped.
 */
export async function searchWeekendTrips(
  passportCountryCode: string,
  opts: { origin: string; today: string; count?: number; perWeekend?: number },
  deps: BudgetSearchDeps,
): Promise<WeekendTripsResult> {
  const perWeekend = opts.perWeekend ?? WEEKEND_TRIPS_PER_WEEKEND;
  const weekends = nextWeekends(opts.today, opts.count ?? WEEKEND_COUNT);
  const results = await Promise.all(
    weekends.map((w) =>
      searchBudgetTrips(
        passportCountryCode,
        {
          origin: opts.origin,
          departDate: w.departDate,
          returnDate: w.returnDate,
          flexDays: 0,
          budget: null,
          travelers: 1,
          visaFilter: 'visa_free_strict',
        },
        deps,
      ),
    ),
  );
  const currency = results[0]?.currency ?? 'USD';
  return {
    origin: opts.origin,
    currency,
    weekends: weekends.map((w, i) => {
      const r = results[i];
      return {
        ...w,
        options: (r?.options ?? [])
          .filter((o) => !o.exceedsMaxStay && o.visa.type === 'visa_free')
          .slice(0, perWeekend),
        checked: r?.checked ?? 0,
        failed: r?.failed ?? [],
      };
    }),
  };
}

/** True when nothing was priced and providers failed: show the error state, not "empty". */
export function weekendTripsFailed(r: WeekendTripsResult): boolean {
  return (
    r.weekends.every((w) => w.options.length === 0) && r.weekends.some((w) => w.failed.length > 0)
  );
}
