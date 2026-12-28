/**
 * Səyyah məsləhətləri kill switch. On by default; `TRAVEL_TIPS_ENABLED=false` hides the nav
 * entries and the country block, and the routes answer 404.
 */
export function travelTipsEnabled(env: Record<string, string | undefined> = process.env) {
  return env.TRAVEL_TIPS_ENABLED?.trim().toLowerCase() !== 'false';
}
