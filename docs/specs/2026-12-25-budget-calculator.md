# Budget calculator ("Büdcə kalkulyatoru")

## Idea

Owner: "Büdcə kalkulyatoru" on the country page (web + mobile): the user picks number of days,
travellers and travel style; the app shows an estimated total (flight + hotel + daily costs from
`CountryGuide.avgDailyBudget`) in the user's currency, clearly labelled as an estimate.
Owner decisions (25 Dec 2026): daily factors budget ×1, standard ×2, comfort ×3; style also changes
the hotel; start date = any future date.

## Problem and users

A traveller on a country page sees "~$X per day" but must add flights, hotel and daily costs
themselves, in USD. The calculator gives one total with a breakdown in AZN/USD/EUR for their style
of travel, so they can decide quickly and go to partner links, full search or "Save as trip".

## Scope

- Inputs: **days** (1–30, default 5), **travellers** (1–9, default 1), **style** in this order:
  `budget` (Qənaətcil) | `standard` (Standart) | `comfort` (Komfort), default `budget`;
  **start date**: date picker, any date from today on (no past dates, no product window; prefilled
  with today + 30 only as a starting value).
- Output, in the user currency (`userMoney`; guests AZN):
  - **Flight**: cheapest round trip from home airport (default GYD) × travellers, FlightProvider,
    `flexDays: 0`, depart = start date, return = start + days − 1.
  - **Hotel by style** for `days − 1` nights (min 1), `roomsFor(travellers)`:
    - budget → cheapest stay of any rating;
    - standard → cheapest stay rated **3★**;
    - comfort → cheapest stay rated **4★ or 5★**.
    - Fallback when no hotel in the list has a star rating for that tier: pick by price position
      in the returned list — standard = median price, comfort = 80th percentile.
    - Label shown: "Cheapest hotel" / "Mid-range hotel (3★)" / "Upper-range hotel (4–5★)"; when the
      fallback was used: "Mid-range by price" / "Upper-range by price". Hotel name and stars shown.
  - **Daily costs**: `avgDailyBudget × STYLE_FACTORS[style] × days × travellers` (USD → user
    currency), breakdown shows the factor ("×2, standard").
  - Total + per person; an "Estimate" badge and a short disclaimer.
  - Buttons: flight / hotel partner links via `/go`; "Search exact dates" → `/search` prefilled;
    "Save as trip" (signed in) → Səfərlərim with these inputs.
- Shown only when the country has a `CountryGuide`. Flight/hotel lines degrade independently.

## Out of scope

- Visa fees, per-city prices, food/transport split, currency switch on the page (profile setting).
- Storing calculator inputs for guests or sending them to analytics.

## Rules check

- **Adapters + mocks**: HotelProvider gets a list method (below) with mock + stub; FlightProvider and
  CurrencyRateProvider unchanged. Works fully on mocks.
- **No invented data**: daily cost only from admin-entered `avgDailyBudget`; factors are owner-set
  constants shown in the breakdown; hotel tier comes from provider data (stars or price position).
- **Personal data**: none stored (inputs are request params).
- **i18n**: labels, style names, hotel tier labels, disclaimer in az/en/ru/tr.
- **Design**: steppers, segmented style control, native date picker, 44 px targets.

## What exists

- `CountryGuide.avgDailyBudget` (Int, USD/person/day, budget style); `apps/web/src/lib/country.ts`.
- Country page `apps/web/src/app/[locale]/country/[slug]/page.tsx` (per-day in USD, ~line 254);
  mobile `apps/mobile/app/country/[slug].tsx` (hard-coded `$`, ~line 122).
- `/api/v1/countries/[slug]` (guide incl. `avgDailyBudget`).
- `packages/core/src/travel/providers.ts`: `HotelQuote` already has `stars: number | null`;
  `HotelProvider` only has `cheapestStay`; `MockHotelProvider` returns one 2★ "Mock Hostel".
- `money.ts` (`addDays`, `nightsBetween`, `roomsFor`), `airports.ts`, `currency.ts`,
  `MAX_BOOKING_HORIZON_DAYS` (365) in `budget-search.ts`.
- `apps/web/src/lib/currency.ts` (`userMoney`), `lib/search/redis.ts` (`cached`), shared limiter,
  `REQUEST_LIMITS.search`, `/go`; mobile date field `apps/mobile/src/date-field.tsx`.

## Changes

- **Core** `packages/core/src/travel/estimate.ts`:
  - `TRAVEL_STYLES = ['budget','standard','comfort'] as const`;
    `STYLE_FACTORS = { budget: 1, standard: 2, comfort: 3 }` — the single place to change factors.
  - `estimateSchema` (days, travelers, style, startDate ≥ today; error codes).
  - `dailyCostsCents(avgUsd, style, days, travelers)`; `pickHotelForStyle(quotes, style)` →
    `{ quote, tier: 'cheapest'|'stars'|'price_position' } | null` — both pure.
  - `estimateTrip(countryCode, origin, input, deps)` →
    `{ flight, hotel, hotelTier, dailyCents, totalCents, perPersonCents, missing[] }` (USD), cached.
- **HotelProvider**: add `stays(query): Promise<HotelQuote[]>` (sorted by price).
  `MockHotelProvider.stays` returns a deterministic set of 4 hotels per city (2★, 3★, 4★, 5★, rising
  prices from `MOCK_HOTEL_NIGHT_USD`); `cheapestStay` = first of `stays`. Travelpayouts stub throws
  `ProviderNotImplementedError` as today. Contract test for both methods.
- **Web lib** `getTripEstimate(...)` converts with `userMoney`; never throws.
- **API** `GET /api/v1/countries/[slug]/estimate?days&travelers&style&startDate` (public; bearer
  optional for home airport/currency); `REQUEST_LIMITS.search`; 400 with field codes; 404 without
  guide.
- **Web UI** `components/budget-calculator.tsx` (client, debounced ~400 ms) below the budget line;
  per-day line shown in the user currency.
- **Mobile** `BudgetCalculator` block on the country screen (same endpoint, native date picker with
  `minimumDate = today`); per-day line in the user currency instead of `$`.
- **i18n** (`calculator.*`): title, days, travelers, style, styleBudget/Standard/Comfort, factor,
  startDate, flight, hotel, hotelCheapest, hotelMid, hotelUpper, hotelMidByPrice, hotelUpperByPrice,
  daily, total, perPerson, estimateBadge, disclaimer, flightMissing, hotelMissing, noPriceYet,
  search, saveTrip, error.
- No data model change, no worker job.

## Acceptance criteria

1. `STYLE_FACTORS` is `{budget:1, standard:2, comfort:3}`; `dailyCostsCents(40,'budget',5,2)` =
   40 000, `'standard'` = 80 000, `'comfort'` = 120 000 (unit tests).
2. `pickHotelForStyle` on the mock list (2★…5★) returns 2★ cheapest for budget, the 3★ for standard,
   the cheapest of 4★/5★ for comfort; on a list with all `stars: null` it returns the median and
   80th-percentile prices with tier `price_position` (unit tests).
3. `estimateSchema` rejects days 0/31, travelers 0/10, unknown style, start date yesterday; accepts
   today and a date 2 years ahead.
4. On `/az/country/georgia` (mock) the calculator shows flight, hotel, daily, total in AZN; switching
   budget → standard → comfort raises daily costs ×1 → ×2 → ×3 and changes the hotel line label and
   name (screenshots 375 px, each style).
5. Days 5 → 7 updates the total without a page reload; hotel shows 6 nights.
6. A user with currency EUR sees all amounts in EUR.
7. The "Estimate" badge and disclaimer are always visible (screenshots az + en).
8. Start date beyond the provider horizon (> 365 days) or a destination without airport: flight
   and/or hotel line shows "No price yet / not available" and the total is labelled without it;
   daily costs still shown.
9. Country without `CountryGuide`: no calculator; API 404.
10. Provider failure: daily costs still shown, no 500.
11. Partner buttons go through `/go` and log `AffiliateClick`; "Search exact dates" opens `/search`
    with origin, dates, travellers filled.
12. Mobile country screen shows the calculator; the date picker does not allow past dates.
13. API: invalid `days` → 400 `{ field: 'days' }`; 31st call per minute per IP → 429.
14. i18n parity passes.

## Risks

- **Misleading totals**: cached fares and mock hotels → badge, disclaimer, mock notice, missing labels.
- **Star data gaps**: real hotel data may lack stars → price-position fallback, labelled.
- **Factor quality**: ×1/×2/×3 are owner-set, not measured; shown openly in the breakdown.
- **Far dates**: no product limit, but providers rarely have prices months ahead → "No price yet".
- **Provider load**: debounce + cache.

## Owner decisions needed

None open. (Hotel tier rule — 3★ / 4–5★ with price-position fallback — is the analyst's
proposal; change it if you want a different split.)
