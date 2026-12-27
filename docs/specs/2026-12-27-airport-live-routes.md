# Airport guide — live routes from Google (addendum)

Addendum to `2026-12-27-airport-guide.md`. Owner decision (27 Dec 2026): show live public
transport routes and the taxi (drive) time from the airport to the city, **legally**, through the
official Google Maps Platform **Routes API** (`computeRoutes`). Never by scraping Google Maps or
google.com. Our own approximate transport rows stay exactly as they are; the live block is an
extra, clearly labelled source.

## Scope

- **Adapter** `TransitRoutesProvider` in `packages/core/src/airports/live-routes.ts`:
  - `MockTransitRoutesProvider` — deterministic, realistic data (bus / metro / rail lines, stops,
    durations, a fare on some options), marked `source: "mock"`; used in dev without a key.
  - `GoogleRoutesProvider` — `POST https://routes.googleapis.com/directions/v2:computeRoutes`,
    `X-Goog-Api-Key` from `GOOGLE_MAPS_API_KEY` (server-side only, never sent to the browser or
    the app), `X-Goog-FieldMask` kept small:
    - TRANSIT: `routes.duration,routes.distanceMeters,routes.travelAdvisory.transitFare,`
      `routes.localizedValues,routes.legs.steps.travelMode,routes.legs.steps.staticDuration,`
      `routes.legs.steps.transitDetails` with `computeAlternativeRoutes: true`.
    - DRIVE (taxi time): `routes.duration,routes.distanceMeters,routes.localizedValues`,
      `routingPreference: TRAFFIC_UNAWARE` (no traffic-aware routing, the cheaper option).
  - Origin / destination are text addresses (no coordinates stored): `"{English airport name}
    {IATA}"` and `"{English city} city centre"` — the same pair as the existing
    "Google Maps-də yol göstər" link. Departure airports (trip role `departure`) ask the reverse
    direction (`dir=from_city`).
  - `languageCode` = the user locale (`az`, `en`, `ru`, `tr` are all in Google's supported
    language list as far as we know; **not re-checked here — developers.google.com was not
    reachable from the build session**). If Google answers 400 about the language, the adapter
    retries once with `en`.
  - Factory `createTransitRoutesProvider(env)`: key set → Google; no key → mock outside
    production (or with `ALLOW_MOCK_ROUTES=1`, set only by `scripts/test-server.sh`); no key in
    production → `null` = the block is hidden. `TRANSIT_ROUTES_PROVIDER=off` turns it off.
- **Mapping**: up to 3 options with ≥ 1 transit step; each option: total minutes, distance,
  walking minutes, lines (vehicle type → our word, Google's vehicle name, short / long line name,
  headsign, departure stop, arrival stop, stop count, local departure / arrival times as Google
  formats them), fare **only if Google gives one** (`localizedValues.transitFare.text` as given,
  else amount + currency). Drive: minutes + km.
- **Cost control**
  - Results are fetched **on demand** when the airport page is viewed or the user opens the
    block on a trip card (trip cards show a "Canlı marşrutları göstər" button so a trip with
    four airports does not spend four lookups per view).
  - Redis cache per airport + direction + language, `GOOGLE_ROUTES_CACHE_SECONDS` (default
    3600, clamped to 0…86 400; 0 disables). **Never stored in Postgres.**
  - Global daily cap `GOOGLE_ROUTES_DAILY_CAP` (default 500 Google requests per UTC day; one
    page view with a cache miss = 2 requests: transit + drive). Counted only on cache misses, in
    Redis (memory without Redis). Cap hit, or the counter store failing → **block hidden** (fail
    closed: cost matters more than the block).
  - Per-IP (and per signed-in user) limit `liveRoutes`: 20 per 10 min → 429 → block hidden.
- **Google terms (ToS consideration)**: Maps Platform terms restrict caching / storing content
  and require attribution. We: show "Google Maps" attribution on every live block, link to Google
  Maps next to it, never store results in our database, never mix them into our own price rows,
  and keep only a short-lived cache (default 1 h, max 24 h). The exact caching allowance for the
  Routes API should be confirmed against the current Google Maps Platform Service Specific Terms
  before launch; set `GOOGLE_ROUTES_CACHE_SECONDS=0` if in doubt.
- **API**: `GET /api/v1/airports/[iata]/routes?locale=&dir=to_city|from_city` (public, optional
  bearer). Published airports only (404 for drafts / unknown, same as `/airports/[iata]`).
  `200 { status: "ok" | "empty" | "unavailable", source: "google" | "mock", attribution,
  options[≤3], drive | null, mapsUrl }`; `unavailable` = no provider / no city / cap reached /
  counter store down (UI hides the block); Google error → `502 provider_error` (UI: error +
  retry); per-IP / per-user limit (`liveRoutes`) → `429` (UI hides the block);
  `Cache-Control: no-store`.
- **UI** — "Canlı marşrutlar (Google)" block:
  - Web: airport page (auto-loads, client component) and trip airport cards (button → loads).
  - Mobile: airport screen (auto-loads) and trip airport card (button → loads); **not** in the
    offline pack screen (`offline` cards never show it).
  - States: loading (skeleton text), empty ("Google bu marşrut üçün məlumat vermədi"), error +
    retry, hidden on `unavailable` / 429. Every option says "Google-dan, canlı"; mock data says
    "Test məlumatı" instead. Fare text exactly as Google gives it; no "≈ user currency".
  - All strings in az / en / ru / tr (`airportGuide.live.*`).

## Out of scope

- Storing Google data, admin editing of live data, maps / map tiles, Places API, coordinates.
- Departure-time picker (Google defaults to "now").

## Env

`GOOGLE_MAPS_API_KEY` (empty), `GOOGLE_ROUTES_CACHE_SECONDS` (3600), `GOOGLE_ROUTES_DAILY_CAP`
(500), `TRANSIT_ROUTES_PROVIDER` (empty = auto; `off`), `ALLOW_MOCK_ROUTES` (test server only).

## Needs the owner

- A Google Cloud project with the Routes API enabled, billing, and a server key restricted to the
  Routes API (API restriction; IP restriction where the host allows it). Check current Routes
  API pricing / free usage and set the daily cap to match the budget.
- Confirm the caching allowance in the current Google terms (see above).
