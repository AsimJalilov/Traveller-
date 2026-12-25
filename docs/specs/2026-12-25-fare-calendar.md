# Cheap-date fare calendar ("Ucuz tarix təqvimi")

## Idea

Owner (25 Dec 2026): "ucuz tarix təqvimi" — for one route (home airport → destination), a month
grid showing the cheapest round-trip fare per departure day, cheap to expensive, so the user picks
the cheapest date and turns it into a price alert, a trip or a search.

## Problem and users

Signed-in budget travellers (AZ passport first) who know where they want to go but not when.
Today they shift dates in the budget search or on the partner site one by one. With the calendar
they see a whole month at once, spot the cheapest day, and act on it in one tap.

## Scope

- Route: origin = `User.homeAirport` (else `GYD`, editable on the page), destination = the
  country's airport from `DESTINATION_AIRPORTS` or an IATA code from an alert. Round trip,
  **trip length** chips 3 / 5 / 7 / 10 / 14 nights (default 7), 1 adult, price per person.
- **Month grid** (Monday first), one month at a time; **month navigation** from the current month
  to 11 months ahead; previous disabled on the current month. Past days and days without data are
  disabled and show "—".
- Each priced day shows the **price text** (short, user currency) and a colour band: cheap / mid /
  expensive (tertiles of that month's priced days). The cheapest day(s) get a **"Ən ucuz" marker**
  (icon + text). Colour is never the only signal: a legend explains bands, and each cell's
  accessible name reads "8 yanvar, 142 AZN, ucuz".
- **Tap a day** → sheet with depart and return dates, price, and three actions:
  "Qiymət izləməsi yarat" (→ `/alerts/new` prefilled: origin, destination, departFrom = departTo =
  day, nights, maxPrice = shown price), "Səfərə əlavə et" (→ `/trips/new` prefilled; plan limit of
  Səfərlərim applies), "Bileti axtar" (partner link via `/go?k=flight`).
- **Visa warning**: if the destination is not visa-free, `VisaBadge` + one line with a link to the
  visa helper on the page header (owner rule).
- **Entry points**: country page ("Ucuz tarixlər"), each budget-search result card ("Başqa
  tarixlər"), alert detail page ("Təqvimdə bax"). Mobile: same three screens.
- Web page `/[locale]/calendar?from=GYD&to=TBS&month=2027-01&nights=7`; mobile screen
  `app/calendar.tsx` with the same params.
- **Signed-in only** (owner, 25 Dec 2026). Signed-out visitors get a one-line sign-in card (title,
  one line, "Daxil ol" with return URL), like `weekend-trips-teaser.tsx`; no prices, no provider
  calls. Entry buttons stay visible to guests and lead to that card.

## Out of scope

- One-way fares, multi-city, flexible-length matrix (depart × return grid).
- Hotel prices in the calendar; total trip cost.
- Calendar notifications (the alert it creates handles that).
- Price predictions or "best time to buy" advice.

## Rules check

- **Adapters + mocks**: extends `FlightProvider`; mock implements it deterministically.
- **No scraping**: Travelpayouts Data API only.
- **Rate limits / cache**: Redis cache per month, shared `RateLimiter` for provider calls,
  `REQUEST_LIMITS.search` on the page action and API.
- **Personal data**: nothing new stored.
- **i18n**: all labels, month names and dates via Intl helpers / names table in az/en/ru/tr.
- **Design / a11y**: price text + marker + legend, not colour only; 44 px cells; keyboard grid nav.

## What exists

- `packages/core/src/travel/providers.ts` — `FlightProvider`, `MockFlightProvider`
  (`stableUnit`, `MOCK_FLIGHT_BASE_USD`), `TravelpayoutsFlightProvider` (v3 `prices_for_dates`,
  already fetches a whole month with `departure_at=YYYY-MM`, `limit=1000`, filters by nights).
- `packages/core/src/travel/airports.ts` (`DESTINATION_AIRPORTS`), `money.ts` (`addDays`,
  `nightsBetween`).
- `packages/core/src/cache/cache.ts` (`cached`), `rate-limit.ts`, `request-limit.ts`
  (`REQUEST_LIMITS.search`); `apps/web/src/lib/search/search.ts` (provider factory, shared
  limiter, `providersInfo().isMock`), `lib/search/redis.ts` (`getSearchCache`).
- `apps/web/src/lib/currency.ts` (`userMoney`); `/go` route; `components/visa-badge.tsx`.
- Alerts: `apps/web/src/app/[locale]/alerts` (new + `[id]`), `PriceAlert`; trips
  `apps/web/src/app/[locale]/trips/new`; plan limits in `packages/core/src/billing/plans.ts`.
- Mobile: `app/country/[slug].tsx`, `app/(tabs)/search.tsx`, `app/alerts/[id].tsx`,
  `src/api-core.ts`.

## Travelpayouts endpoint

The current adapter already calls v3 `prices_for_dates` per month and returns individual cached
fares; grouping them by departure day gives the cheapest-per-day result with **no new endpoint**.
The Data API also documents month/calendar style endpoints (v3 `grouped_prices` with
`group_by=departure_at`, older v1 `prices/calendar` and v2 `month-matrix`), but their docs could not
be reached from this environment (host blocked), so their exact parameters are unverified.
**Plan**: implement `cheapestByDay` on `prices_for_dates` + local grouping (known to work with our
token); the developer may switch to `grouped_prices` only after confirming it against the partner
account in a contract test. Cached prices are a guide, not a booking price → label "from".

## Changes

- **Core** (`packages/core/src/travel/fare-calendar.ts` + provider change):
  - `FlightProvider` gains `cheapestByDay(q: { origin, destination, month: 'YYYY-MM', nights,
    currency }): Promise<DayFare[]>`, `DayFare { date, returnDate, pricePerPersonCents, currency,
    airline, transfers, bookingUrl }`, at most one per date (cheapest).
  - `MockFlightProvider.cheapestByDay`: deterministic per day from the route base × `stableUnit`,
    about 1 in 6 days without data, weekends dearer — stable for tests.
  - `TravelpayoutsFlightProvider.cheapestByDay`: one `prices_for_dates` request for the month,
    keep fares with `nightsBetween == nights`, cheapest per departure date.
  - Pure `buildFareCalendar(month, fares, today)` → weeks (Monday first) of cells
    `{ date, inMonth, past, fare | null, band: 'cheap' | 'mid' | 'high' | null, cheapest }`;
    bands by tertiles of priced, non-past days; with < 3 priced days all are `mid`; ties for the
    minimum all get `cheapest`.
  - `fareCalendarQuerySchema` (zod): IATA codes, month within [current, +11], nights in
    {3,5,7,10,14}.
- **Web lib** `apps/web/src/lib/search/fare-calendar.ts`: `getFareCalendar(user, query)`; Redis
  key `farecal:{provider}:{origin}:{dest}:{month}:{nights}:{currency}`, TTL
  `SEARCH_CACHE_TTL_SECONDS`; provider calls through the shared limiter; `null` on failure.
- **Web UI**: page `/[locale]/calendar` (server component, signed-in gate), `components/fare-calendar/`
  (`month-grid.tsx` with `role="grid"`, `day-sheet.tsx`, `legend.tsx`, nights chips, origin
  field); links added to country page, `search/trip-card.tsx`, alert detail.
- **Prefill**: `/alerts/new` and `/trips/new` accept `from`, `to`, `depart`, `nights`, `max`
  query params (validated; ignored if invalid).
- **API**: `GET /api/v1/fare-calendar?origin&destination&month&nights` — bearer auth (401
  otherwise), `REQUEST_LIMITS.search` (429 `rate_limited`), returns the built calendar + `isMock`.
- **Mobile**: `app/calendar.tsx` (month grid, swipe/arrow month nav, bottom sheet with the three
  actions), entry buttons on country, search result card and alert detail.
- **i18n** (`calendar.*`): title, subtitle ("{origin} → {destination}, {nights} gecə"), nights,
  prev/next month, legend cheap/mid/high, cheapest, noData, from, createAlert, addTrip,
  searchFlight, empty, error, mockNotice, signInPrompt, cellLabel.
- No data model change, no worker job.

## Acceptance criteria

1. `buildFareCalendar('2027-01', fares, '2026-12-25')` returns 5–6 Monday-first weeks; days of
   other months are `inMonth: false`; bands follow tertiles; two equal minimum days are both
   `cheapest` (unit tests).
2. With 2 priced days all bands are `mid`; past days get `past: true` and no band (unit test).
3. `MockFlightProvider.cheapestByDay` is identical across calls and has some empty days (unit test).
4. `TravelpayoutsFlightProvider.cheapestByDay` with a recorded response keeps only fares of the
   chosen length and the cheapest per date, and makes exactly 1 request (adapter test with fake
   fetch).
5. A signed-in user (GYD, AZN) opening the calendar from the Georgia country page sees "GYD → TBS",
   7 nights, the current month, price text on every priced day, a legend and an "Ən ucuz" marker
   (screenshots 375 px and 1440 px).
6. In grayscale the cheapest day is still identifiable by marker + text (screenshot); each cell has
   an accessible name with date, price and band (axe / unit test).
7. Next/previous month changes the grid; previous is disabled on the current month and next on
   month +11 (test).
8. Changing nights to 3 reloads prices for 3-night trips (test with counting mock).
9. Tapping a day opens the sheet; "Qiymət izləməsi yarat" opens `/az/alerts/new` with origin,
   destination, date and max price prefilled; "Səfərə əlavə et" opens `/az/trips/new` prefilled;
   "Bileti axtar" goes to `/go?...&k=flight` and logs `AffiliateClick` (integration tests).
10. A free user with 3 upcoming trips choosing "Səfərə əlavə et" sees the existing limit message.
11. A month with no data shows the empty text; provider failure shows the error line with retry and
    the page returns 200.
12. A second load within TTL makes no provider calls (counting mock).
13. Signed-out `/az/calendar` (and the mobile screen) shows only the one-line sign-in card, no
    prices and no provider calls (counting mock + screenshot); "Daxil ol" returns to the calendar
    after sign-in;
    `GET /api/v1/fare-calendar` without token → 401; 31st request in 60 s → 429.
14. Destination that needs a visa shows `VisaBadge` + warning line on the header.
15. Mobile calendar screen in az and en (screenshots); the three entry points open it with the right
    route.
16. Lint, typecheck, i18n parity pass.

## Risks

- **Sparse data**: Travelpayouts cache has gaps, worse for exact trip lengths and far months →
  "—" cells, "from" label, mock notice when mocked.
- **Provider limits**: one request per route/month/length; cache + shared limiter; month
  navigation fetches only the shown month (no prefetch of all 12).
- **Price drift**: cached fare may differ from the partner page → "from" + the alert as follow-up.

## Owner decisions

Decided (25 Dec 2026): **signed-in users only**; signed-out visitors see a one-line sign-in card,
as with weekend trips.

Still open:

1. Trip-length chips 3/5/7/10/14 with default 7? — **Recommend yes.**
2. How far ahead: 12 months? — **Recommend current + 11 months; cached data thins out beyond that.**
