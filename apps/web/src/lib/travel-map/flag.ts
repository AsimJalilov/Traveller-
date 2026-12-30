/**
 * Səyahət xəritəm kill switch. On by default; `TRAVEL_MAP_ENABLED=false` hides the rows, the
 * country toggle and the trip prompts, and the page, public maps, cards and API answer 404.
 */
export function travelMapEnabled(env: Record<string, string | undefined> = process.env) {
  return env.TRAVEL_MAP_ENABLED?.trim().toLowerCase() !== 'false';
}
