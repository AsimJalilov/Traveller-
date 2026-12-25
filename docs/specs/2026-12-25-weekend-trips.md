# Weekend trips ("Həftə sonu səfərləri")

## Idea

Owner: "Həftə sonu səfərləri" — the cheapest flight + hotel trips from the user's home airport
(default GYD) for the next few weekends, only to destinations the user's passport can enter
easily, on the web home page and in the mobile app. Owner decisions (25 Dec 2026): signed-in users
only, 4 weekends Fri→Sun, **visa-free destinations only**, 3 trips per weekend.

## Problem and users

Signed-in budget travellers (AZ passport first) who have a free weekend but no destination in
mind. Today they fill in the budget search form once per weekend and compare by hand. With this
feature the home page / Explore tab shows, per weekend, the 3 cheapest trips they can take without
any visa, one tap from the partner link.

## Scope

- **Signed-in users only.** Signed-out visitors see no trips and no prices; only a one-line
  sign-in prompt card (see decisions).
- Next **4 weekends**, each **Friday → Sunday (2 nights)**. First weekend = first Friday strictly
  after today (today 2026-12-25 is a Friday → 1, 8, 15, 22 Jan 2027).
- Origin = `User.homeAirport`, else `GYD`. Passport = user's primary passport, else `AZ`.
  1 traveller.
- Visa: **only `VisaRule.type = visa_free`**. No visa on arrival, no e-visa/ETA, no `altEntry`,
  no toggle.
- Per weekend: top **3** options by total (flight + hotel), with flag, country name, visa badge,
  dates, total and breakdown in the user currency (AZN/USD/EUR), flight and hotel buttons via `/go`,
  and "Save trip" (→ Səfərlərim, spec `2026-12-25-trip-plan.md`).
- "See more" per weekend opens `/[locale]/search` prefilled with that weekend's dates.
- Web: section on `/[locale]` home below the hero. Mobile: section at the top of Explore.

## Out of scope

- Any guest version with prices; budget input, traveller count, other weekend shapes.
- Visa on arrival, e-visa, ETA and third-country-visa destinations.
- Weekend-deal notifications; public holiday calendar.

## Rules check

- **Adapters + mocks**: only existing FlightProvider / HotelProvider (mocks work without keys).
  `TravelpayoutsHotelProvider` is still a stub (see Risks).
- **No scraping**: prices come from providers only.
- **Personal data**: nothing new stored; home airport, passport and currency are on the profile.
- **i18n**: all strings in az/en/ru/tr; dates via existing Intl helpers.
- **Visa data**: badge shows type only; no verification dates for users.
- **Design**: mobile-first cards, 44 px targets, loading/empty/error states.

## What exists

- `packages/core/src/travel/budget-search.ts` — `searchBudgetTrips`, `budgetSearchSchema`
  (budget required, min 50), `TripOption`, ranking.
- `packages/core/src/visa/types.ts` — `matchesVisaFilter`; note its `visa_free` filter **also
  includes visa_on_arrival**, so it cannot be reused as-is.
- `packages/core/src/travel/providers.ts`, `airports.ts` (`DESTINATION_AIRPORTS`, 19 countries).
- `apps/web/src/lib/search/search.ts` — `runBudgetSearch`, cache (`getSearchCache`), shared
  `RateLimiter`, `providersInfo().isMock`; `apps/web/src/lib/currency.ts` (`userMoney`);
  `REQUEST_LIMITS.search`; `/go` route; `getCurrentUser`.
- Web home `apps/web/src/app/[locale]/page.tsx`; `components/search`, `visa-badge.tsx`.
- Mobile: `apps/mobile/app/(tabs)/index.tsx`, `src/api-core.ts`, `src/session.tsx`.

## Changes

- **Core** (`packages/core/src/travel/weekend.ts`):
  - `nextWeekends(today, count = 4)` (pure, UTC dates).
  - New visa filter value `visa_free_strict` (only `visa_free`) in `matchesVisaFilter`, not
    exposed in the search form.
  - `searchWeekendTrips(passport, { origin, today }, deps)` → per weekend `searchBudgetTrips` with
    `flexDays: 0`, `travelers: 1`, filter `visa_free_strict`, no budget cap (make budget optional
    internally: `null` → `withinBudget` true); drop `exceedsMaxStay`; top 3 per weekend.
- **Web lib** `apps/web/src/lib/search/weekend.ts`: `getWeekendTrips(user)`; Redis key
  `weekend:origin:passport:currency:firstFriday`, TTL `SEARCH_CACHE_TTL_SECONDS`; returns `null`
  on failure.
- **Web UI** `components/weekend-trips.tsx`: rendered only when `user` exists, streamed with
  `Suspense` + skeleton; for guests `components/weekend-trips-teaser.tsx` (title + one line +
  "Sign in" link with return URL, no data fetched).
- **API** `GET /api/v1/weekend-trips` — **bearer auth required** (401 otherwise),
  `REQUEST_LIMITS.search`, 429 `rate_limited`.
- **Mobile**: section on Explore when signed in (horizontal list per weekend, pull-to-refresh);
  signed out → the same one-line prompt opening sign-in.
- **i18n** (`weekend.*`): title, subtitle ("from {origin}"), weekendLabel, visaFreeOnly, total,
  flight, hotel, seeMore, saveTrip, empty, error, mockNotice, signInPrompt, signIn.
- No data model change, no worker job.

## Acceptance criteria

1. `nextWeekends('2026-12-25', 4)` → 2027-01-01→03, 08→10, 15→17, 22→24; from Thursday
   `2026-12-24` the first is 2026-12-25→27 (unit test).
2. A signed-in user (home airport empty, AZN) opening `/az` sees "Həftə sonu səfərləri" from GYD
   with 4 weekend groups, each ≤ 3 cards sorted by total ascending (screenshots 375 / 1440 px).
3. A signed-in user with home airport `IST` and currency `EUR` sees "from IST" and EUR amounts.
4. Every card shows a visa-free badge; destinations with visa_on_arrival, evisa, eta or
   visa_required are never returned (unit test on `searchWeekendTrips` with mock rules of each type).
5. No option whose 3 stay days exceed `maxStayDays` is shown (unit test).
6. A signed-out visitor on `/az` sees only the sign-in prompt card: no prices, no destinations, and
   no flight/hotel provider calls are made (integration test with a counting mock + screenshot).
7. `GET /api/v1/weekend-trips` without token → 401; with token → same weekends as web; 31st request
   within 60 s from one IP → 429.
8. Flight/hotel buttons link to `/go?...kind=flight|hotel`; a click logs an `AffiliateClick`.
9. "See more" opens `/az/search` with `departDate`, `returnDate`, `flexDays=0` filled.
10. A second load within TTL makes no provider calls (counting mock).
11. A weekend with no priced visa-free option shows the empty text + "See more".
12. All providers failing: home page still returns 200 and shows the error line with retry.
13. Mobile Explore: signed in shows the section (screenshots az + en); signed out shows the prompt.
14. With mock providers the "sample prices" notice is visible.
15. Lint, typecheck and i18n parity pass.

## Risks

- **Provider cost/limits**: 4 weekends × visa-free destinations × 2 calls on a cold cache; cache,
  shared limiter and whole-result caching. Signed-in only also lowers load.
- **Hotel prices**: real hotel provider is a stub → mock notice whenever either provider is mock.
- **Few results**: strict visa-free + 19 mapped airports may give few options for some weekends;
  empty state + "See more" covers it.
- **Price accuracy**: cached fares → label totals "from".

## Owner decisions needed

1. Signed-out home page: nothing, or a one-line sign-in prompt? — **Recommend the one-line prompt
   (no data), so guests know the feature exists; remove it if you prefer nothing.**
