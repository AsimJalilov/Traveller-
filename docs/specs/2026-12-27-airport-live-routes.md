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

## Addendum — free only: Maps Embed map, paid Routes API off (27 Dec 2026)

Owner decision: the feature must be **free**. So:

- **Routes API off by default.** `TRANSIT_ROUTES_PROVIDER` empty or `off` → no provider → the
  "Canlı marşrutlar (Google)" block is not rendered at all (web airport page, web trip cards,
  mobile airport screen and trip cards; the app reads `features.liveRoutes` from
  `GET /api/v1/config`, missing = off). A key alone no longer turns it on: only
  `TRANSIT_ROUTES_PROVIDER=google` + `GOOGLE_MAPS_API_KEY`. `mock` stays for dev and tests
  (production only with `ALLOW_MOCK_ROUTES=1`); `scripts/test-server.sh` sets
  `TRANSIT_ROUTES_PROVIDER=mock` so the smoke test still covers the block. Adapter code kept.
- **Route map (web) — Google Maps Embed API** (no usage charge), directions mode:
  `https://www.google.com/maps/embed/v1/directions?key=…&origin=…&destination=…&mode=transit&language=…`
  with the same pair as the directions link (`"{airport name} {IATA}"` → localized
  `"{city} city centre"`), `language` = the UI locale. Core builders `googleMapsEmbedDirectionsUrl`
  and `airportEmbedUrl` (null without a key or a city).
  - Key `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY`, read at request time on the server and put into the
    iframe URL, so it is public: it **must** be HTTP-referrer restricted to our domains and
    API-restricted to the Maps Embed API. No key → only the "Google Maps-də yol göstər" link.
  - Shown on the airport page ("Şəhər mərkəzinə" card) and on every web trip airport card.
  - **Click to load**: a placeholder box ("Xəritəni göstər" + "Toxunanda xəritə Google
    Maps-dən yüklənir") with a fixed aspect ratio (4:3 on phones, 16:9 from `sm` and on trip
    cards); the iframe replaces it in the same box only after the tap, so Google is not contacted
    before that and nothing shifts. iframe: `title` ("Xəritə: {airport} → {centre} (Google
    Maps)"), `loading="lazy"`, `allowfullscreen`, `referrerpolicy="strict-origin-when-cross-origin"`
    (Google gets our origin for the referrer restriction, not the page path); focus moves to the
    map after the tap.
  - The existing "Google Maps-də yol göstər" link sits right under the map and opens Google Maps
    in a new tab; the embedded map itself also carries Google's own "open in Maps" link.
  - CSP gains `frame-src 'self' https://www.google.com`.
- **Mobile**: no embed and no new native dependency. The airport card and the airport screen show a
  prominent "Xəritədə bax (Google Maps)" button (was a plain link) that opens the universal
  `https://www.google.com/maps/dir/?api=1&…&travelmode=transit` URL with `Linking.openURL`; the
  Google Maps app handles it when installed, else the browser opens it. Offline cards add the
  "needs network" note as before.
- **Nothing from Google is fetched by our server, scraped, stored or copied** for the map or the link.
- **Privacy policy** (section 4, all 4 languages): opening the map loads Google Maps, so the
  browser sends Google the IP address, our site address and the route points; nothing until the tap.
- Strings: `airportGuide.map.{show,hint,title,label,app,appHint}`, `privacy.sections.s4.l.9`.
- Env: `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY` (empty); `TRANSIT_ROUTES_PROVIDER` default now `off`.

### Needs the owner

- A Google Cloud project with the **Maps Embed API** enabled and a browser key restricted to HTTP
  referrers (production and test domains) and to the Maps Embed API only. Google Maps Platform
  needs a billing account on the project even for no-charge APIs; check the current Embed API
  pricing page before launch (it was no-charge when last known; not re-checked here).
- The Routes API "Needs the owner" items above apply only if the paid block is ever turned on.
