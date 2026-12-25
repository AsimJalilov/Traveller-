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

## Design

### Where it lives

- **Web**: `components/budget-calculator.tsx` card on `/[locale]/country/[slug]`, directly below
  the daily-budget line (which now shows the user currency). Not rendered without `CountryGuide`.
- **Mobile**: `BudgetCalculator` block in `app/country/[slug].tsx` at the same place.
- No nav change; reached from country links on Explore, weekend cards and search results.

### Screen (phone first; desktop two columns)

Main action: **see the total**; it updates as inputs change (debounced ~400 ms, no submit button).
Next action: "Search exact dates".

Phone (single column, in this order):

1. Heading `calculator.title` + `Pill` "Təxmini" (`calculator.estimateBadge`, always visible).
2. **Start date**: web `input type="date"` (`.input`, `min=today`, no max); mobile `DateField`
   with `minimumDate = today` (iOS/Android pickers block past days; web fallback validates and
   shows `calculator.errorPastDate`). Below it a muted line "{n} gün · {start} → {end}".
3. **Days** and **Travellers**: two steppers side by side (− value +). New small `Stepper`
   component (web `components/stepper.tsx`, mobile in `src/ui.tsx`) because the search form uses a
   `<select>` and a 1–30 select is slow on phones. Buttons 44 × 44, `aria-label` "Günləri azalt" /
   "Günləri artır", value has `aria-live="polite"`; − disabled at the minimum, + at the maximum.
4. **Style**: segmented control, always in this order Qənaətcil · Standart · Komfort. Web:
   radio group styled as chips (`role="radiogroup"`, arrow keys); mobile: three `Chip`s. Under the
   control one muted line explains the choice: "Gündəlik xərc ×2, 3★ otel".
5. **Result block** (`aria-live="polite"`, updates announced once after the debounce):
   - Total large + "nəfər başına {amount}" muted.
   - Breakdown rows (icon, label, amount, right-aligned, tabular numbers):
     Plane "Aviabilet (gediş-dönüş) × {n}"; BedDouble hotel tier label + hotel name + stars as text
     ("3★") · "{nights} gecə"; Wallet "Gündəlik xərclər (×2, standart)".
   - Disclaimer `calculator.disclaimer` in muted small text, always shown.
6. Buttons: primary `calculator.search` ("Dəqiq tarixlərlə axtar"), secondary flight / hotel
   partner links (ExternalLink icon), text button `calculator.saveTrip` (signed in only; guests
   see "Səfər kimi saxlamaq üçün daxil olun" link to sign-in with return URL).

Desktop (`lg`): inputs left column, sticky result block right column; same order for keyboard.

### States

- **Loading** (first load and while recalculating): previous numbers stay, dimmed
  (`opacity-60`) with a small spinner next to the total — no jumping skeleton on every tap.
  First load only: skeleton rows of the same height.
- **Flight or hotel missing** (no airport, beyond provider horizon, provider down): that row
  shows "Hələ qiymət yoxdur" in muted text instead of an amount; total label changes to
  `calculator.totalWithout` ("Cəmi, aviabiletsiz"). Daily costs always shown.
- **All prices failed**: daily row + total of daily costs only, plus line `calculator.error` with
  retry (web `RetryButton` pattern, mobile `ErrorState` compact).
- **Validation**: inline under the field (`calculator.errorPastDate`), result keeps last good value.
- **Rate limited**: `calculator.rateLimited` line, inputs stay usable.
- **Save: limit reached**: inline `trips.limitReached` + Premium link (same as weekend cards).
- **Signed out**: calculator works fully (public), amounts in AZN; only Save asks to sign in.
- **Mock providers**: `search.results.mockNotice` under the breakdown.
- **Long text**: hotel names wrap to 2 lines; ru/tr style labels fit because chips are flexible
  width and wrap to a second row below 340 px.

### Copy (i18n keys, az → en / ru / tr)

- `calculator.title`: Büdcə kalkulyatoru → Budget calculator / Калькулятор бюджета / Bütçe hesaplayıcı
- `calculator.estimateBadge`: Təxmini → Estimate / Примерно / Tahmini
- `calculator.startDate`: Başlanğıc tarixi → Start date / Дата начала / Başlangıç tarihi
- `calculator.days` / `travelers`: Gün / Nəfər → Days / Travellers; Дней / Путешественников; Gün / Kişi
- `calculator.styleBudget|Standard|Comfort`: Qənaətcil / Standart / Komfort → Budget / Standard / Comfort; Эконом / Стандарт / Комфорт; Ekonomik / Standart / Konfor
- `calculator.styleHint`: Gündəlik xərc ×{factor}, {hotel} → Daily costs ×{factor}, {hotel} / Ежедневно ×{factor}, {hotel} / Günlük ×{factor}, {hotel}
- `calculator.hotelCheapest|Mid|Upper`: Ən ucuz otel / Orta səviyyəli otel (3★) / Yuxarı səviyyəli otel (4–5★)
- `calculator.hotelMidByPrice|UpperByPrice`: Orta səviyyə (qiymətə görə) / Yuxarı səviyyə (qiymətə görə)
- `calculator.daily`: Gündəlik xərclər (×{factor}, {style}) → Daily costs (×{factor}, {style}) / …
- `calculator.total` / `totalWithout`: Cəmi / Cəmi, {missing} olmadan → Total / Total without {missing}
- `calculator.perPerson`: nəfər başına {amount} → {amount} per person / {amount} на человека / kişi başı {amount}
- `calculator.noPriceYet`: Hələ qiymət yoxdur → No price yet / Цены пока нет / Henüz fiyat yok
- `calculator.disclaimer`: Bu təxmini hesabdır: qiymətlər dəyişə bilər, viza rüsumu daxil deyil. → This is an estimate: prices change and visa fees are not included. / …
- `calculator.search`: Dəqiq tarixlərlə axtar → Search these dates / Искать на эти даты / Bu tarihlerle ara
- `calculator.saveTrip`: Səfər kimi saxla → Save as trip / Сохранить как поездку / Seyahat olarak kaydet
- `calculator.signInToSave`: Səfər kimi saxlamaq üçün daxil olun → Sign in to save as a trip / …
- `calculator.errorPastDate`: Bu gündən sonrakı tarix seçin. → Choose today or a later date. / …
- `calculator.error`: Aviabilet və otel qiymətlərini yükləmək alınmadı. → Couldn't load flight and hotel prices. / …
- `calculator.rateLimited`: reuse `weekend.rateLimited`.

### Accessibility

- Every input has a visible label; steppers announce the new value; style group has a legend
  (`calculator.style`, "Səyahət tərzi").
- Stars are written as text ("3★" plus `sr-only` "3 ulduz"); missing prices are words, not grey
  colour only. Amounts use tabular figures so columns line up.
- Focus order: date → days → travellers → style → result → buttons. Targets ≥ 44 px.

## Visa warning (owner, 25 Dec 2026)

When the country is not visa-free for the user's passport, the calculator card shows the visa
warning above the result (`VisaBadge` + visa type + link to the visa helper), and e-visa / visa fees
are not silently assumed to be zero: the breakdown notes "Viza rüsumu daxil deyil".

## Deferred: "Save as trip"

"Save as trip" (`calculator.saveTrip` / `signInToSave`, the save-limit state) is not built in this
step. It opens the Səfərlərim feature (`docs/specs/2026-12-25-trip-plan.md`), which does not exist
yet; the button is added together with that feature.

## Countries without a guide (owner, 25 Dec 2026)

Most countries have no `CountryGuide` (only GE / TR / UZ today), and they still get the calculator:

- The estimate API returns 404 only for an unknown country. Without a guide it returns 200 with
  flight and hotel from the providers as usual, `dailyCents: null` and `missing` containing `daily`.
- The daily row shows "Məlumat yoxdur" (`calculator.dailyNoData`). An optional number field
  "Gündəlik xərcin (nəfər başına, {currency})" (`calculator.dailyCustom`, user currency, param
  `dailyCustom`) lets the traveller enter their own figure; the style factor (×1 / ×2 / ×3) applies to
  it. Empty field: the total reads "Cəmi, gündəlik xərclərsiz" (`calculator.totalWithoutDaily`);
  with flight/hotel also missing, `calculator.totalPartial`.
- Daily budgets are never invented: only the admin guide or the traveller's own number is used.
- When the country is not visa-free the visa warning (VisaBadge, visa type, visa helper link,
  "Viza rüsumu daxil deyil") is shown on top of the card.
- Web: the guide card keeps its "bələdçi hazırlanır" notice; the calculator is shown below it.
  Mobile: the calculator is shown on every country screen.
- Dates, money and row labels are formatted on the server (`display` in the action / API result),
  because browsers and Hermes lack some az formats.
