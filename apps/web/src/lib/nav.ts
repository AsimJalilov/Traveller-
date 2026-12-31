import type { Messages } from '@travelapp/i18n';

/**
 * Site navigation (owner decision 30 Dec 2026, docs/specs/2026-12-30-ui-simplify.md §2.2):
 * five sections on web and app — Kəşf et · Viza · Axtarış · Səfərlər · Qiymətlər. Profile is
 * the avatar menu. Every other feature is a row in the "Bələdçilər" hub on Kəşf et and a link
 * in the footer, so nothing is more than two taps away.
 */
export type TabKey = 'explore' | 'visa' | 'search' | 'trips' | 'alerts';

export interface NavLink {
  key: string;
  href: string;
  label: string;
  /** Short value on the right of a hub row, e.g. "4 ölkə". */
  value?: string;
}

/** Kill switches of the features that can be turned off (all on by default). */
export interface NavFlags {
  holidays: boolean;
  discountCodes: boolean;
  tips: boolean;
  bestTime: boolean;
  /** Tranzit viza yoxlaması (TRANSIT_CHECK_ENABLED). Optional: on when left out. */
  transit?: boolean;
}

export function mainTabs(base: string, t: Messages['nav']): (NavLink & { key: TabKey })[] {
  return [
    { key: 'explore', href: base, label: t.tabs.explore },
    { key: 'visa', href: `${base}/visa`, label: t.tabs.visa },
    { key: 'search', href: `${base}/search`, label: t.tabs.search },
    { key: 'trips', href: `${base}/trips`, label: t.tabs.trips },
    { key: 'alerts', href: `${base}/alerts`, label: t.tabs.alerts },
  ];
}

/** Path prefixes (after the locale) owned by each section; the rest belongs to Kəşf et. */
const OWNED: Record<Exclude<TabKey, 'explore'>, string[]> = {
  visa: ['/visa', '/transit'],
  search: ['/search', '/calendar', '/book'],
  trips: ['/trips', '/expenses', '/bookings'],
  alerts: ['/alerts'],
};

/** Pages that are not part of any section (no tab is marked). */
const NONE = [
  '/profile',
  '/premium',
  '/admin',
  '/sign-in',
  '/privacy',
  '/reminders',
  '/travel-map',
  '/map',
];

const under = (rest: string, prefix: string) => rest === prefix || rest.startsWith(`${prefix}/`);

/** Which section a path belongs to, or null (profile, premium, sign-in, privacy…). */
export function activeTab(path: string, base: string): TabKey | null {
  if (path !== base && !path.startsWith(`${base}/`)) return null;
  const rest = path.slice(base.length) || '/';
  for (const [key, prefixes] of Object.entries(OWNED) as [TabKey, string[]][])
    if (prefixes.some((p) => under(rest, p))) return key;
  if (rest.startsWith('/compensation/claims')) return null;
  if (NONE.some((p) => under(rest, p))) return null;
  return 'explore';
}

/** "Bələdçilər": public features without a section of their own (hub on Kəşf et + footer). */
export function guideLinks(base: string, t: Messages, flags: NavFlags): NavLink[] {
  return [
    ...(flags.holidays
      ? [{ key: 'holidays', href: `${base}/holidays`, label: t.nav.holidays }]
      : []),
    ...(flags.transit !== false
      ? [{ key: 'transit', href: `${base}/transit`, label: t.transit.hub.row }]
      : []),
    { key: 'calendar', href: `${base}/calendar`, label: t.calendar.title },
    ...(flags.bestTime
      ? [{ key: 'best-time', href: `${base}/best-time`, label: t.bestTime.title }]
      : []),
    ...(flags.tips ? [{ key: 'tips', href: `${base}/tips`, label: t.nav.tips }] : []),
    ...(flags.discountCodes
      ? [{ key: 'discount-codes', href: `${base}/discount-codes`, label: t.nav.discountCodes }]
      : []),
    { key: 'buddy', href: `${base}/buddy`, label: t.nav.buddy },
    { key: 'compensation', href: `${base}/compensation`, label: t.nav.hub.compensationRow },
  ];
}

/**
 * Signed-in rows that used to sit in the account menu ("Hesabım" group on Kəşf et).
 * `travelMap`: the Səyahət xəritəm row with its count as the value (omitted when switched off).
 */
export function accountLinks(
  base: string,
  t: Messages,
  travelMap?: { value: string } | null,
): NavLink[] {
  return [
    ...(travelMap
      ? [
          {
            key: 'travel-map',
            href: `${base}/travel-map`,
            label: t.travelMap.title,
            value: travelMap.value,
          },
        ]
      : []),
    { key: 'passport', href: `${base}/passport`, label: t.passportValidity.menu },
    { key: 'reminders', href: `${base}/reminders`, label: t.nav.reminders },
    { key: 'bookings', href: `${base}/bookings`, label: t.nav.bookings },
    { key: 'claims', href: `${base}/compensation/claims`, label: t.nav.claims },
    { key: 'expenses', href: `${base}/expenses/join`, label: t.expenses.shared.title },
  ];
}
