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

## Design

### Where it lives

- **Web**: `/[locale]/calendar`, no new tab (Search tab stays active in `mobile-nav.tsx`). Entry
  buttons: country page header ("Ucuz tarixlər", CalendarDays icon, secondary button), each
  `search/trip-card.tsx` ("Başqa tarixlər", text button), alert detail ("Təqvimdə bax").
- **Mobile**: stack screen `app/calendar.tsx` pushed from `country/[slug].tsx`, the Search tab
  result card and `alerts/[id].tsx`; header back button returns to the source.

### Screen (phone 375 px first, desktop 1440 px)

Main action: **pick a day → create a price alert**. Content order:

1. Header: h1 `calendar.title`, subtitle `calendar.subtitle` ("GYD → TBS, 7 gecə, 1 nəfər"),
   `VisaBadge` + `TripVisaWarning`-style line with link to `/visa/[slug]` when not visa-free.
2. Controls row: origin field (3-letter IATA, `inputCls`, label visible), nights chips 3/5/7/10/14
   (`Pill`-style on web, `Chip` on mobile, 44 px, `aria-pressed`), currency note `calendar.perPerson`
   ("Qiymətlər AZN, bir nəfər üçün, təxmini").
3. Month bar: `‹` month name year `›` (icon buttons with `aria-label` prev/next month,
   disabled states per spec) + view toggle **Təqvim / Siyahı** (segmented, `role="radiogroup"`).
4. **Grid** (`month-grid.tsx`, `role="grid"`, Monday first, weekday headers from Intl): 7 columns.
   Phone: cells ≥ 46×56 px (343 px / 7); day number top-left, price below in compact form
   ("142", "1,2k" via `Intl.NumberFormat` compact), currency only in the note above. Desktop
   (`lg`): grid max 720 px left, **day sheet becomes a sticky side panel** on the right.
5. **Legend** (`legend.tsx`) directly under the grid, always visible: swatch + icon + word.
6. Day sheet (`day-sheet.tsx`): web = bottom sheet on phone (`<dialog>`, focus trapped, Esc
   closes, focus returns to the cell), side panel on desktop; mobile = `@expo/ui` BottomSheet.
   Content: "Cü 8 yan → Cü 15 yan", "7 gecə", price large `calendar.from` ("~142 AZN-dən"),
   airline + transfers line, buttons: primary `calendar.createAlert`, secondary
   `calendar.addTrip`, text `calendar.searchFlight` (ExternalLink icon).
7. `calendar.mockNotice` amber note when `isMock`.

### Colour scale (colourblind-safe, never colour alone)

Blue → orange is safe for protan/deutan/tritan; each band also has an icon and a word.

| Band | Web tokens (bg / text) | Mobile | Extra signal |
|---|---|---|---|
| Ən ucuz | `brand-700` / white (6.4:1) | `colors.brand` / white | Star icon + bold, ring-2 |
| Ucuz | `brand-100` / `brand-900` | `brandSoft` / `brand` | TrendingDown icon |
| Orta | `ink-50` / `ink-700` | `bg` / `text` | none |
| Baha | `amber-50` / `amber-900` | `warnBg` / `warnText` | TrendingUp icon |
| Yoxdur / keçmiş | white / `ink-400`, "—", not focusable as action | `card` / `muted` | `aria-disabled` |

Cell accessible name `calendar.cellLabel` ("8 yanvar, 142 AZN, ucuz"; cheapest adds "ən ucuz").
Grayscale check: cheapest = filled dark + star; cheap/high differ by arrow icon.

### List fallback ("Siyahı")

Same data as a sortable list/table: phone = rows (date range, weekday, price, band word + icon,
chevron → day sheet); desktop = `<table>` with `<caption>`, columns Gediş / Qayıdış / Qiymət /
Səviyyə, sort by price (default) or date (`aria-sort`). Screen-reader users get the list as the
simpler path; the choice is remembered in `localStorage` (web) and in screen state (mobile).

### Keyboard and focus

Arrow keys move between days, Home/End row start/end, PageUp/PageDown month, Enter opens sheet;
roving `tabIndex`; focus order: origin → nights → month bar → toggle → grid → legend.

### States

| State | Web | Mobile |
|---|---|---|
| Signed out | One-line card like `WeekendTripsTeaser`: `calendar.signInPrompt` + "Daxil ol" (`/az/sign-in?next=…`). No grid skeleton. | One-line `Card` + secondary `Button` → `/sign-in`. |
| Loading | Grid skeleton with same cell sizes (`animate-pulse`, `aria-busy`), controls usable. | `Loading` inside the grid area. |
| Month empty | Grid shows "—" cells + dashed note `calendar.empty` with next step: "Növbəti ay" button and other nights chips. | Same in `Card`. |
| Sparse (< 3 priced) | All `mid`, no "Ən ucuz" unless a minimum exists; legend stays. | Same. |
| Error | Line `calendar.error` + `RetryButton`; header stays. | `ErrorState` with retry. |
| Rate limited | `calendar.rateLimited` + retry after 1 min. | Same. |
| Add trip: limit | `TripLimitCard` inside the sheet. | `Notice` + "Premium" button. |
| Long text | ru/tr month names wrap in the month bar; prices never wrap; airline names wrap in sheet. | Same; no `numberOfLines` on names. |

### Copy (az → en / ru / tr)

- `calendar.title`: "Ucuz tarixlər" / "Cheap dates" / "Дешёвые даты" / "Ucuz tarihler"
- `calendar.perPerson`: "Qiymətlər {currency}, bir nəfər üçün, təxmini" / "Prices in {currency},
  per person, estimated" / "Цены в {currency}, за человека, ориентировочно" / "Fiyatlar
  {currency}, kişi başı, tahmini"
- `calendar.viewGrid` / `viewList`: "Təqvim" / "Siyahı" · "Calendar" / "List" · "Календарь" /
  "Список" · "Takvim" / "Liste"
- `calendar.legend.cheapest|cheap|mid|high|none`: "Ən ucuz", "Ucuz", "Orta", "Baha", "Məlumat yoxdur"
  (en "Cheapest, Cheap, Mid, High, No data"; ru "Самая низкая, Дёшево, Средне, Дорого, Нет данных";
  tr "En ucuz, Ucuz, Orta, Pahalı, Veri yok")
- `calendar.createAlert`: "Bu tarix üçün qiymət izləməsi yarat" / "Track this date's price" /
  "Следить за ценой на эту дату" / "Bu tarihin fiyatını takip et"
- `calendar.addTrip`: "Səfərlərimə əlavə et" / "Add to My trips" / "Добавить в мои поездки" /
  "Seyahatlerime ekle"
- `calendar.searchFlight`: "Bileti partnyorda axtar" / "Find ticket at partner" / "Искать билет у
  партнёра" / "Bileti partnerde ara"
- `calendar.empty`: "Bu ay üçün qiymət tapılmadı. Başqa ayı və ya gecə sayını yoxlayın." (en/ru/tr
  same meaning)
- `calendar.signInPrompt`: "Ucuz tarixləri görmək üçün daxil olun." / "Sign in to see cheap
  dates." / "Войдите, чтобы увидеть дешёвые даты." / "Ucuz tarihleri görmek için giriş yapın."
- `calendar.from`: "~{amount}-dan" (en "from ~{amount}", ru "от ~{amount}", tr "~{amount}'dan başlayan")
