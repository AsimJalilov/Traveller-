export const VISA_TYPES = [
  'visa_free',
  'visa_on_arrival',
  'evisa',
  'eta',
  'visa_required',
] as const;

export type VisaType = (typeof VISA_TYPES)[number];

/** Lower = easier for the traveler. Used for sorting and map coloring. */
export const VISA_EASE_RANK: Record<VisaType, number> = {
  visa_free: 0,
  visa_on_arrival: 1,
  eta: 2,
  evisa: 3,
  visa_required: 4,
};

export type VisaFilter = 'visa_free' | 'visa_free_strict' | 'easy' | 'all';

/**
 * visa_free → only visa-free (+ visa on arrival, since no advance paperwork is needed)
 * visa_free_strict → only `visa_free` (weekend trips; not offered in the search form)
 * easy      → also eVisa / ETA (online, no consulate visit)
 * all       → everything
 */
export function matchesVisaFilter(type: VisaType, filter: VisaFilter): boolean {
  switch (filter) {
    case 'visa_free':
      return type === 'visa_free' || type === 'visa_on_arrival';
    case 'visa_free_strict':
      return type === 'visa_free';
    case 'easy':
      return type !== 'visa_required';
    case 'all':
      return true;
  }
}

export function compareByEase(a: VisaType, b: VisaType): number {
  return VISA_EASE_RANK[a] - VISA_EASE_RANK[b];
}
