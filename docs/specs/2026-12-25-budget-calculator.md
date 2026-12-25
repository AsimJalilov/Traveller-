# Budget calculator ("Büdcə kalkulyatoru")

## Idea

Owner: "Büdcə kalkulyatoru" on the country page (web + mobile): the user picks number of days,
travellers and travel style; the app shows an estimated total (flight + hotel + daily costs from
`CountryGuide.avgDailyBudget`) in the user's currency. It must be clearly labelled as an estimate.

## Problem and users

A traveller reading a country page sees "~$X per day" but must add flights, hotel and daily costs
themselves, in USD, to know if the trip fits their money. The calculator gives one total with a
breakdown in AZN/USD/EUR, so they can decide quickly and go to the partner links or full search.

## Scope

- Inputs: **days** (1–30, default 5), **travellers** (1–9, default 1), **style**
  (`budget` | `standard` | `comfort`, default `budget`), optional **start date** (default today+30).
- Output, in the user currency (`userMoney`; guests AZN):
  - Flight: cheapest round trip from home airport (default GYD) × travellers, via FlightProvider
    with `flexDays: 7` from the start date; return = start + days − 1.
  - Hotel: cheapest stay for `days − 1` nights (min 1), `roomsFor(travellers)`, via HotelProvider.
  - Daily costs: `avgDailyBudget × styleFactor × days × travellers` (USD → user currency).
  - Total + per person, each line labelled; an "Estimate" label and a short disclaimer.
  - Buttons: flight / hotel partner links via `/go`; "Search exact dates" → `/search` prefilled.
- Shown only when the country has a `CountryGuide`. Flight/hotel lines degrade independently.
- Result is passed on to "My trip" (see `2026-12-25-trip-plan.md`) as calculator inputs.

## Out of scope

- Storing calculator inputs for guests or in analytics with personal data.
- Per-city prices, hotel star filter, food/transport split, live currency choice on the page
  (the profile setting is used).
- Visa fees (no stored data for them).

## Rules check

- **Adapters + mocks**: existing Flight/HotelProvider and CurrencyRateProvider (CBAR + mock); no
  new provider. Works fully on mocks.
- **Honesty / no invented data**: daily cost comes only from admin-entered `avgDailyBudget`; style
  factors are owner-set constants (decision below), shown in the breakdown ("×2 for standard").
- **Personal data**: none stored; inputs are query params.
- **i18n**: all labels, disclaimer and style names in az/en/ru/tr; `Intl` money formatting.
- **Design**: steppers/segmented control with 44 px targets; result updates without page reload.

## What exists

- `CountryGuide.avgDailyBudget` (Int, USD per person per day, budget style) — `schema.prisma`;
  `apps/web/src/lib/country.ts` (`getGuide`), admin form validates 1–10 000.
- Country page `apps/web/src/app/[locale]/country/[slug]/page.tsx` (shows per-day amount in USD
  only, line ~254); mobile `apps/mobile/app/country/[slug].tsx` (hard-codes `$` at line ~122).
- `/api/v1/countries/[slug]` returns `guide` (incl. `avgDailyBudget`).
- `packages/core/src/travel/providers.ts`, `money.ts` (`addDays`, `nightsBetween`, `roomsFor`),
  `airports.ts` (`DESTINATION_AIRPORTS`), `currency.ts` (`convertCents`).
- `apps/web/src/lib/currency.ts` (`userMoney`), `lib/search/redis.ts` (`getSearchCache`, `cached`),
  shared limiter in `lib/search/search.ts`, `REQUEST_LIMITS`, `/go` route.

## Changes

- **Core** (`packages/core/src/travel/estimate.ts`):
  - `TRAVEL_STYLES = ['budget','standard','comfort']`, `STYLE_FACTORS` (owner-set constants).
  - `estimateSchema` (zod: days, travelers, style, startDate; errors as codes).
  - `dailyCostsCents(avgDailyBudgetUsd, style, days, travelers)` — pure.
  - `estimateTrip(countryCode, origin, input, deps)` → `{ currency: 'USD', flight: Quote|null,
    hotel: Quote|null, dailyCents, totalCents, perPersonCents, missing: ('flight'|'hotel')[] }`;
    uses the same cache keys/limiter as budget search.
- **Web lib**: `getTripEstimate(...)` converts with `userMoney`; never throws.
- **API**: `GET /api/v1/countries/[slug]/estimate?days&travelers&style&startDate` (public; bearer
  optional for home airport/currency); `REQUEST_LIMITS.search`; `400` with field error codes;
  `404` when no guide.
- **Web UI**: `components/budget-calculator.tsx` (client) on the country page, below the budget
  line; calls the API; keeps the per-day line but in the user currency.
- **Mobile**: `BudgetCalculator` block on the country screen using the same endpoint; per-day line
  shown in user currency instead of hard-coded `$`.
- **i18n** (`calculator.*`): title, days, travelers, style, style names, startDate, flight, hotel,
  daily, total, perPerson, estimateBadge, disclaimer, flightMissing, hotelMissing, search, error.
- No data model change, no worker job.

## Acceptance criteria

1. `dailyCostsCents(40, 'budget', 5, 2)` = 40 000 (USD cents); other styles use `STYLE_FACTORS`
   (unit tests).
2. `estimateSchema` rejects days 0 / 31, travelers 0 / 10, unknown style, past start date.
3. On `/az/country/georgia` (mock providers) a guest sees the calculator with defaults and a total
   in AZN = flight + hotel + daily, each line visible (screenshot 375 px).
4. Changing days 5 → 7 updates the total without a full page reload; hotel nights shown = 6.
5. A user with currency EUR sees all amounts in EUR.
6. The result always shows an "Estimate" badge and the disclaimer text (screenshot az + en).
7. Destination with no airport in `DESTINATION_AIRPORTS` or no flight price: the flight line says
   "not available", total is labelled "without flight"; same for hotel.
8. Country without `CountryGuide`: the calculator is not rendered; API returns 404.
9. Provider failure: daily costs still shown; no 500 on the page.
10. Flight/hotel buttons go through `/go` and log `AffiliateClick`; "Search exact dates" opens
    `/search` with origin, dates, travellers filled.
11. Mobile country screen shows the calculator and the per-day amount in the user currency.
12. API: invalid `days` → 400 `{ field: 'days' }`; 31st call per minute per IP → 429.
13. i18n parity test passes for all new keys.

## Risks

- **Misleading totals**: cached fares and mock hotels; mitigate with estimate badge, disclaimer,
  mock notice, and labels when a part is missing.
- **avgDailyBudget quality**: admin-entered, budget style only; factors for other styles are a
  product guess until the owner sets them.
- **Provider load**: each change of days/travellers can trigger calls; debounce input (~400 ms)
  and rely on cache.

## Owner decisions needed

1. Style factors for daily costs? — **Recommend budget ×1, standard ×2, comfort ×3 as a first
   setting, shown in the breakdown and easy to change; replace when you have better data.**
2. Should style also change the hotel (e.g. stars)? — **Recommend no for now: hotel = cheapest
   found, labelled so; the provider has no star filter yet.**
3. Use a start date or only number of days? — **Recommend optional start date, default today+30.**
