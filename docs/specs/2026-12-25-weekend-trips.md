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

## Design

### Where it lives

- **Web**: section on `/[locale]` right below `Hero`, above the visa category list. No new tab;
  the Explore tab in `mobile-nav.tsx` already points here. Anchor `#weekend` so "Save trip"
  return flows and links from Səfərlərim's empty state can land on it.
- **Mobile**: first block on the Explore tab (`app/(tabs)/index.tsx`), above the country list;
  pull-to-refresh on the screen reloads it with the list.

### Screen (phone 375 px first, desktop 1440 px)

Main action: **open the flight partner link** of a trip. Secondary: Save trip, See more.

1. Heading row: `weekend.title` (h2) + subtitle `weekend.subtitle` ("{origin} çıxışlı, 2 gecə,
   1 nəfər"), and a small `VisaBadge type="visa_free"` with `weekend.visaFreeOnly` so the rule is
   visible once, not guessed.
2. **Weekend picker**: 4 chips in one row ("1–3 yan", "8–10 yan", …, from `formatDate` short
   range). One weekend shown at a time keeps the home page short (12 cards stacked would push the
   country list off screen). Web: `role="tablist"`, chips as `role="tab"` with arrow-key
   movement; mobile: `Chip` (44 px, `accessibilityState.selected`). First weekend selected.
   Chips scroll sideways inside their own row only if the locale text is long — never the page.
3. **Cards** for the selected weekend, sorted by total:
   - Web: reuse `components/search/trip-card.tsx` with a new `compact` prop that hides the
     budget bar, "under budget" text and rank (there is no budget here). Phone: stacked, full
     width. Desktop (`lg`): 3-column grid, equal heights, buttons pinned to the card bottom.
   - Mobile: a new `TripOptionCard` in `src/trip-card.tsx` built from `Card`, `VisaBadge`,
     `flagEmoji` and `Button` (no existing mobile card shows a flight + hotel breakdown;
     `DealCard` is for alerts and has no hotel line). The search tab can adopt it later.
   - Card order: flag + country name (h3) → `VisaBadge` → dates "Cü 1 yan → B 3 yan" →
     **total** large ("~{amount}-dan", `weekend.totalFrom`) → breakdown lines with icons
     (Plane: flight, BedDouble: hotel, 2 nights) → buttons: primary `weekend.flight`
     ("Aviabilet axtar"), secondary `weekend.hotel` ("Otel bax"), text button with Bookmark
     icon `weekend.saveTrip` ("Səfərlərimə əlavə et").
   - After save: button becomes "Əlavə edildi · Bax" (`weekend.saved`) linking to the trip;
     limit reached → inline `Notice` (see below), button stays enabled for retry later.
4. Footer row: `weekend.seeMore` ("Bu həftə sonu üçün bütün variantlar") → `/search` prefilled.
5. `weekend.mockNotice` (existing warn `Notice` / web amber note) under the cards when any
   provider is mock.

### States

| State | Web | Mobile |
|---|---|---|
| Signed out | `WeekendTripsTeaser`: one-line card, Luggage icon, `weekend.signInPrompt` + link `weekend.signIn` (`/az/sign-in?next=/az#weekend`). No chips, no prices. | One-line `Card` with the same text + secondary `Button` → `/sign-in`. Not the full-screen `SignInPrompt`. |
| Loading | `Suspense` skeleton: heading, 4 grey chips, 3 card skeletons (`animate-pulse`, `aria-busy`), same heights as cards → no layout jump. | `Loading` inside the section only; list below stays usable. |
| Empty weekend | Text `weekend.empty` in a dashed card + "See more" as button. Chip still selectable. | Same in `Card`. |
| All weekends empty | One card `weekend.emptyAll` + "See more" for weekend 1. | Same. |
| Error | Line `weekend.error` + `RetryButton`; rest of home page renders. | `ErrorState` with retry, inside the section. |
| Rate limited (429) | Same as error, text `weekend.rateLimited`. | Same. |
| Save: limit reached | Inline note `trips.limitReached` + link "Premium" (`/az/premium`). | `Notice` + `Button` "Premium". |
| Long text | Country names wrap to 2 lines (no truncation); amounts never wrap (`whitespace-nowrap`). | `numberOfLines` not set on names. |

### Copy (i18n keys, az → en / ru / tr)

- `weekend.title`: Həftə sonu səfərləri → Weekend trips / Поездки на выходные / Hafta sonu gezileri
- `weekend.subtitle`: {origin} çıxışlı, 2 gecə → From {origin}, 2 nights / Из {origin}, 2 ночи / {origin} çıkışlı, 2 gece
- `weekend.visaFreeOnly`: Yalnız vizasız ölkələr → Visa-free only / Только без визы / Yalnızca vizesiz
- `weekend.totalFrom`: {amount}-dan → from {amount} / от {amount} / {amount}'den başlayan
- `weekend.flight`: Aviabilet axtar → Find flight / Найти билет / Uçuş bul
- `weekend.hotel`: Otelə bax → See hotel / Смотреть отель / Otele bak
- `weekend.saveTrip`: Səfərlərimə əlavə et → Add to My trips / Добавить в Мои поездки / Seyahatlerime ekle
- `weekend.saved`: Əlavə edildi · Bax → Added · View / Добавлено · Открыть / Eklendi · Gör
- `weekend.seeMore`: Bu həftə sonu üçün bütün variantlar → All options for this weekend / Все варианты на эти выходные / Bu hafta sonu için tüm seçenekler
- `weekend.empty`: Bu həftə sonu üçün vizasız qiymət tapılmadı. → No visa-free prices for this weekend yet. / На эти выходные цен без визы пока нет. / Bu hafta sonu için vizesiz fiyat bulunamadı.
- `weekend.emptyAll`: Növbəti 4 həftə sonu üçün qiymət tapılmadı. → No prices for the next 4 weekends. / …
- `weekend.error`: Qiymətləri yükləmək alınmadı. → Couldn't load prices. / Не удалось загрузить цены. / Fiyatlar yüklenemedi.
- `weekend.rateLimited`: Çox sorğu. Bir dəqiqə sonra yenidən cəhd edin. → Too many requests. Try again in a minute. / …
- `weekend.signInPrompt`: Daxil olun — vizasız həftə sonu səfərlərini görün. → Sign in to see visa-free weekend trips. / Войдите, чтобы увидеть поездки на выходные без визы. / Vizesiz hafta sonu gezilerini görmek için giriş yapın.
- `weekend.signIn`: Daxil ol → Sign in / Войти / Giriş yap
- `weekend.mockNotice`: reuse `search.results.mockNotice`.

### Accessibility

- Section is a `<section aria-labelledby>`; chip row is a tablist with a visible focus ring
  (`ring-brand-600`); the card panel has `role="tabpanel"`.
- Visa type is shown as text in the badge, never colour alone. Buttons say where they go;
  partner buttons have the ExternalLink icon + `sr-only` "(opens partner site)".
- Focus order: heading → chips → card 1 (name, flight, hotel, save) → … → See more.
- All buttons and chips ≥ 44 px; text on brand buttons meets 4.5:1 (`brand-600` on white).
