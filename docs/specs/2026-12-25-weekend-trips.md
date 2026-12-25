# Weekend trips ("Həftə sonu səfərləri")

## Idea

Owner: "Həftə sonu səfərləri" — the cheapest flight + hotel trips from the user's home airport
(default GYD) for the next few weekends, only to destinations the user's passport can enter
easily, on the web home page and in the mobile app.

## Problem and users

Budget travellers with an AZ passport who have a free weekend but no destination in mind. Today
they must fill in the budget search form once per weekend (dates, budget, visa filter) and compare
by hand. With this feature they open the home page / Explore tab and see, per weekend, the few
cheapest trips they can take without a visa, one tap from the partner link.

## Scope

- Next **4 weekends**, each **Friday → Sunday (2 nights)**. First weekend = first Friday strictly
  after today (today 2026-12-25 is a Friday → 1, 8, 15, 22 Jan 2027).
- Origin = `User.homeAirport`, else `GYD`. Passport = viewer passport, else `AZ`. 1 traveller.
- Visa filter default **visa-free + on arrival** (`visa_free` filter); a toggle adds e-visa/ETA
  (`easy` filter).
- Per weekend: top **3** options by total (flight + hotel), with flag, country name, visa badge,
  dates, total and per-part breakdown in the user currency (AZN/USD/EUR), flight and hotel partner
  buttons via `/go`.
- "See more" per weekend opens `/[locale]/search` prefilled with that weekend's dates and filter.
- Web: a section on `/[locale]` home (below the hero). Mobile: a section at the top of the Explore
  tab, same data via `/api/v1`.

## Out of scope

- Budget input, traveller count, custom weekend shape (Thu–Sun, Sat–Mon) — use the full search.
- Third-country visa entry (`altEntry`) destinations; visa_required destinations.
- Notifications / alerts for weekend deals (could reuse price alerts later).
- Public holidays calendar.

## Rules check

- **Adapters + mocks**: only the existing FlightProvider / HotelProvider (mock works without keys).
  No new provider. `TravelpayoutsHotelProvider.cheapestStay` is still a stub → in non-mock setups
  hotel prices are missing (see Risks).
- **No scraping**: none; prices come from providers only.
- **Personal data**: nothing new is stored. Home airport and passport are already on the profile.
- **i18n**: all strings in az/en/ru/tr; weekday/date formatting through existing Intl helpers.
- **Visa data**: badges show type only; no verification dates for users (owner decision Dec 2026).
- **Design**: mobile-first cards, 44 px touch targets, loading/empty/error states.

## What exists

- `packages/core/src/travel/budget-search.ts` — `searchBudgetTrips`, `budgetSearchSchema`
  (budget required, min 50), `TripOption`, ranking (exceedsMaxStay, then total).
- `packages/core/src/travel/providers.ts` — Mock/Travelpayouts flight, Mock/stub hotel providers.
- `packages/core/src/travel/airports.ts` — `DESTINATION_AIRPORTS` (19 countries).
- `packages/core/src/visa/types.ts` — `matchesVisaFilter` (`visa_free` = free + on arrival).
- `apps/web/src/lib/search/search.ts` — `runBudgetSearch` (currency conversion, Redis cache via
  `getSearchCache`, shared `RateLimiter`), `providersInfo().isMock`.
- `apps/web/src/lib/currency.ts` — `userMoney`; `REQUEST_LIMITS.search` in
  `packages/core/src/cache/request-limit.ts`; `/go` route (`apps/web/src/app/go/route.ts`).
- Web home `apps/web/src/app/[locale]/page.tsx`; search result cards in
  `apps/web/src/components/search`; `visa-badge.tsx`.
- Mobile: `apps/mobile/app/(tabs)/index.tsx` (Explore), `(tabs)/search.tsx`, `src/api-core.ts`,
  `/api/v1/search/route.ts`.

## Changes

- **Core** (`packages/core/src/travel/weekend.ts`):
  - `nextWeekends(today: string, count = 4): { departDate; returnDate }[]` (pure, UTC dates).
  - `searchWeekendTrips(passport, { origin, visaFilter, today }, deps)` → for each weekend call
    `searchBudgetTrips` with `flexDays: 0`, `travelers: 1` and no budget cap; drop
    `exceedsMaxStay` options; return `{ weekends: [{ departDate, returnDate, options: top 3 }],
    failed, noPrice }`. Make the budget optional in the engine (internal param, e.g. `budget:
    null` → `withinBudget` always true) rather than passing a fake large number.
- **Web lib**: `getWeekendTrips(user)` in `apps/web/src/lib/search/weekend.ts` — reuses
  providers, cache, limiter and `userMoney`; result cached in Redis per
  `origin:passport:filter:currency:firstFriday` (TTL `SEARCH_CACHE_TTL_SECONDS`). Never throws:
  returns `null` on failure so the home page still renders.
- **Web UI**: `components/weekend-trips.tsx` on the home page, streamed with `Suspense` + skeleton
  so the home page is not blocked by provider calls. Filter toggle as a link with `?weekend=easy`.
- **API**: `GET /api/v1/weekend-trips?visa=visa_free|easy` (public; bearer token optional for
  home airport/passport/currency), limited by `REQUEST_LIMITS.search`, `429 rate_limited`.
- **Mobile**: `WeekendTrips` section on Explore (horizontal list per weekend), partner buttons
  open `/go` links; pull-to-refresh.
- **i18n keys** (`weekend.*`): title, subtitle ("from {origin}"), weekendLabel ("{fri} – {sun}"),
  visaFreeOnly, includeEvisa, total, flight, hotel, seeMore, empty, error, mockNotice, estimateNote.
- No data model change. No worker job.

## Acceptance criteria

1. `nextWeekends('2026-12-25', 4)` returns 2027-01-01→03, 08→10, 15→17, 22→24; for a Thursday
   `2026-12-24` the first is 2026-12-25→27 (unit test).
2. A guest opening `/az` sees "Həftə sonu səfərləri" with 4 weekend groups from GYD, each with ≤ 3
   cards sorted by total ascending, amounts in AZN (screenshot 375 px and 1440 px, mock providers).
3. A signed-in user with home airport `IST` and currency `EUR` sees "from IST" and EUR amounts.
4. With the default filter no card shows an e-visa/ETA badge; after "include e-visa" cards may show
   them; no card ever shows `visa_required` (unit test on `searchWeekendTrips` with mock data).
5. No option whose 3 stay days exceed `maxStayDays` is shown (unit test).
6. Flight and hotel buttons link to `/go?...kind=flight|hotel`; clicking one logs an `AffiliateClick`.
7. "See more" opens `/az/search` with `departDate`, `returnDate`, `flexDays=0`, `visa` filled.
8. Second load within TTL makes no provider calls (integration test with a counting mock).
9. Empty: a weekend with no priced options shows "No trips found for this weekend" + see more.
10. Error: if all providers fail, the home page still returns 200 and shows the error text with a
    retry; the rest of the home page renders.
11. `GET /api/v1/weekend-trips` returns the same weekends as the web; 31st request within 60 s from
    one IP returns 429.
12. Mobile Explore shows the section in all 4 languages (screenshot az + en); signed-out works.
13. When mock providers are active, the "sample prices" notice is shown (same as search).
14. Lint, typecheck, all strings present in az/en/ru/tr (i18n parity test).

## Risks

- **Provider cost/limits**: 4 weekends × up to 19 destinations × 2 calls on a cold cache. Mitigate
  with cache, shared limiter, and caching the whole weekend result; consider a worker warm-up later.
- **Hotel prices**: real hotel provider is a stub; with a real flight provider and mock hotels the
  totals mix real and sample data — must show the mock notice whenever either provider is mock.
- **Price accuracy**: Data API prices are cached fares, not live → label totals "from / approx.".
- **e-visa on short notice**: processing may take longer than a week; the toggle copy must say so.

## Owner decisions needed

1. How many weekends and which shape? — **Recommend 4 weekends, Fri→Sun.**
2. Default visa filter? — **Recommend visa-free + on arrival; e-visa as an opt-in toggle.**
3. Options per weekend? — **Recommend 3.**
4. Should the home page show it to guests (default GYD/AZ)? — **Recommend yes.**
