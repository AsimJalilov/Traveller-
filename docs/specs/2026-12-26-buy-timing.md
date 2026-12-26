# When to buy the ticket ("Bilet alma vaxtı")

## Idea

Owner (26 Dec 2026): "biletin alınma tarixi" — advice from our own price history whether to buy
now ("indi al"), wait ("gözlə"), or that we know too little ("məlumat azdır"). Only stored
`PriceSnapshot` data and simple, explainable rules; no ML, no external prediction API. Always an
estimate with no guarantee, always with the reason in plain words.

## Problem and users

Signed-in budget travellers who watch a route (price alert) or have a trip in Səfərlərim with the
flight not bought. Today they see the price, "usually ~X" and a chart, and must judge alone whether
this is a good moment. The advice turns the same data into one label plus one to three plain
reasons, and (optionally) one message when the moment looks right.

## Scope

- Pure rule engine `buyAdvice()` over the snapshots we already store; four states:
  **İndi al** (`buy`), **Gözlə** (`wait`), **Adi qiymət** (`normal`, see owner decision 1),
  **Məlumat azdır** (`unknown`).
- Shown on: alert detail (full), deal cards on `/alerts` and mobile Prices (label + first reason),
  Səfərlərim trip page flight card while "Flight bought" is off (full), mobile alert and trip screens.
- One optional notification per alert / trip when the advice turns to **İndi al** — free for
  everyone, off by default (owner decisions 2, 3).
- The trip price update message (every 3/4 days) gets one extra line with the current advice.

## Out of scope (later)

- Fare calendar day panel: calendar fares come from the provider cache per day, not from our
  snapshot history, and its cheap/mid/high bands already compare a day with the month. Revisit
  when route-level history is richer.
- Hotel price advice; one-way fares; advice for search results or weekend cards (no history).
- Any ML, external forecast API, "price will be X on date Y" predictions, probabilities in %.
- Charts of the rule internals; admin tuning UI (thresholds are constants in core).

## Rules check

- **No new provider**: reads `PriceSnapshot` only; no extra provider calls, so no rate-limit or
  cost change. Mock provider runs unchanged.
- **Honesty**: every label carries `buyAdvice.disclaimer` ("Təxmindir, zəmanət deyil") and the
  number of checks it is based on. The "prices usually rise near departure" sentence appears only
  when the route rule below is supported by our own data.
- **Personal data**: nothing new about the user except two booleans and one state per alert.
  The route rule pools prices of all alerts on a route — prices only, never who watches it; a
  minimum of 5 distinct departure dates and 20 checks per bucket keeps a single user's watch from
  being singled out.
- **Export / deletion**: new `PriceAlert` / `Trip` fields join the existing alert and trip export;
  they cascade with the alert, trip and user.
- **i18n**: labels, reasons (as codes + params) and notifications in az/en/ru/tr.
- **Premium**: no gate (owner decision 2). Advice, reasons and the one-time notification are free
  on every plan; no new entitlement. Premium alerts are still checked hourly (existing plan
  limit), so a Premium user may simply get the same message sooner.

## What exists

- `packages/core/src/alerts/trend.ts` — `priceTrend(prices)`: median of earlier checks
  (`typicalCents`), latest vs median in %, `FLAT_PERCENT = 3`, needs ≥ 3 prices.
- `packages/core/src/alerts/evaluate.ts` (`evaluateAlert`, cooldown `DEFAULT_NOTIFY_COOLDOWN_HOURS`),
  `check.ts` (`checkAlert`, `AlertStore.recordCheck`, `dispatchNotification`).
- `packages/db/src/repositories/alerts.ts` — `listAlerts(…, recentChecks = 30)`,
  `getAlert(…, historyLimit = 120)`.
- Deal cards: `apps/web/src/app/[locale]/alerts/page.tsx` (`dealData`),
  `components/alerts/deal-card.tsx`, `pill.tsx`; mobile view `apps/web/src/lib/api-views.ts`
  (`alertView`) → `apps/mobile/app/(tabs)/alerts.tsx`, `app/alerts/[id].tsx`.
- Trip hidden price watch: `PriceAlert.tripId`, `syncTripPriceAlert` in
  `packages/db/src/repositories/trips.ts`, `apps/worker/src/trips.ts`, `apps/worker/src/alerts.ts`,
  trip page `apps/web/src/app/[locale]/trips/[id]/page.tsx`, mobile `app/trips/[id].tsx`.
- Messages: `packages/i18n/src/alert-message.ts` (`buildAlertMessage`).
- Currency: `apps/web/src/lib/currency.ts` (`userMoney`), `convertCents`.
- Plans: `packages/core/src/billing/plans.ts` (`Entitlements`, `FREE`, `PREMIUM`) — unchanged by
  this feature (no gate).

## The rules (core, pure)

`packages/core/src/alerts/buy-advice.ts`:

```
buyAdvice({ checks, departDate, today, routeLateRise }) → BuyAdvice | null
BuyAdvice { state: 'buy' | 'wait' | 'normal' | 'unknown', reasons: Reason[] (1–3),
            points: number, percentVsUsual: number | null, daysToDeparture: number }
Reason   { code, params }  // localized by the UI, never free text
```

Inputs:
- `checks`: the alert's non-null snapshot prices, oldest first, **last 30 checks within the last
  30 days** (`ADVICE_WINDOW`). The same window on cards, detail, API and worker, so all show the
  same advice. Only snapshots in the alert's stored currency (no conversion inside the rules).
- `departDate`: departure date of the latest check's cheapest option, else `departFrom`
  (trip: `startDate`). `daysToDeparture = departDate − today` (Asia/Baku day).
- `routeLateRise`: result of the route rule below, or `null`.

Steps, first match wins (constants exported, unit-tested):

1. `daysToDeparture < 0` → `null` (nothing shown).
2. Fewer than **5** prices, or first-to-last span < **48 h** → `unknown`, reason `fewChecks {n}`.
3. `pct` = `priceTrend(checks).percent` (latest vs median of earlier = the existing "usual price").
   `recent` = median of the last 3 vs median of the 3 before (needs ≥ 6): `falling` / `rising` /
   `flat` (±3 %, same as `FLAT_PERCENT`).
4. **buy** if any of:
   a. `pct ≤ −10` → `belowUsual {pct}` ("qiymət adi səviyyədən 12% aşağıdır");
   b. latest is the lowest of the window and `pct ≤ 0` → `lowestSeen {n}` ("son {n} yoxlamanın ən
      aşağı qiymətidir");
   c. `daysToDeparture ≤ 14` and `pct ≤ +5` → `nearDeparture {days}` ("uçuşa 14 gün qalıb, qiymət
      adi səviyyədədir") — states the days only, no claim about future prices;
   d. `routeLateRise` supported and `daysToDeparture ≤ 21` and `pct ≤ +10` → `routeRises {percent}`
      ("bu marşrutda uçuşa 14 gündən az qalanda qiymət bizim yoxlamalarda adətən 15% baha olub").
5. **wait** if `daysToDeparture > 21` and (`pct ≥ +10` → `aboveUsual {pct}`, or `recent = falling`
   → `falling`), with `daysLeft {days}` as second reason.
6. Otherwise **normal** → `nearUsual {pct}` (+ `daysLeft` / `rising` when they apply).

Reasons: the deciding one first, then at most two supporting facts from: `recent` direction,
`daysLeft`, `routeRises`. Every advice also returns `points` for the footnote
"{n} yoxlama əsasında · son yoxlama {date}".

**Route rule** `routeLateRise(snapshots)` (pure) + loader: all snapshots on the same
`origin`+`destination` (any user, any nights) captured in the last 365 days, same currency;
`leadDays = departDate − capturedAt`. Late bucket `leadDays ≤ 14`, early bucket 30–90.
Supported only when each bucket has **≥ 20 checks from ≥ 5 distinct departure dates** and
median(late) ≥ median(early) × 1.10; returns `{ percent }`. Otherwise `null` and no claim is ever
made. Loader cached in Redis 24 h (`buyadv:route:{origin}:{destination}`), fail-open to `null`.

## Changes

- **Data model** (additive):
  - `PriceAlert.notifyBuyAdvice Boolean @default(false)`, `buyAdviceState String? @db.VarChar(8)`
    (last state seen by the worker), `buyAdviceNotifiedAt DateTime?`,
    `@@index([origin, destination])` for the route rule.
  - `Trip.remindBuyAdvice Boolean @default(false)` — copied to the hidden alert by
    `syncTripPriceAlert`, so it survives the alert being recreated.
- **Core**: `buy-advice.ts` (`buyAdvice`, `routeLateRise`, `ADVICE_WINDOW`, thresholds),
  `shouldNotifyBuyAdvice(prev, next, alert)` → true only when `next = buy`,
  `prev ≠ buy`, switch on, `buyAdviceNotifiedAt` null (any plan).
- **DB repo** `alerts.ts`: `adviceChecks(alertId)` (window query), `routeSnapshots(origin,
  destination, since)`, `recordBuyAdvice(id, state, notifiedAt?)`; editing an alert's route,
  dates or nights resets `buyAdviceState` and `buyAdviceNotifiedAt`.
- **Worker** (inside `runAlertChecks`, after `recordCheck`): compute advice, store the state; if
  `shouldNotifyBuyAdvice` → send via the alert's channels with the existing fallback. If the price
  alert itself notifies in the same check, **one** message carries both (no second message); the
  buy-advice message also honours the 12 h cooldown. Trip price updates append the advice line.
  Paused, expired or bought watches compute nothing.
- **Web**:
  - `components/alerts/buy-advice.tsx` (`BuyAdviceBadge` compact, `BuyAdvicePanel` full: label,
    reasons, footnote, disclaimer, "Necə hesablayırıq?" disclosure listing the rules in plain words).
  - Deal card: badge + first reason under the price; detail page: panel above the chart; switch
    "İndi almaq vaxtı olanda xəbər ver" (every plan, off by default).
  - Trip page flight card (flight not bought): panel + the same switch. Price watch off →
    one line "Məsləhət üçün qiymət yeniləməsini açın".
- **API**: `alertView` and trip detail gain `buyAdvice: { state, reasons: [{code, params}],
  points, lastCheckedAt, percentVsUsual, daysToDeparture } | null`; PATCH alert
  `notifyBuyAdvice`, PATCH trip `remindBuyAdvice` (boolean, any plan; no `premium_required`).
- **Mobile**: same badge on the Prices list, panel + switch on alert detail and trip detail.
- **i18n** `buyAdvice.*`: `state.buy|wait|normal|unknown` ("İndi al", "Gözlə", "Adi qiymət",
  "Məlumat azdır"), `reason.*` for each code (plural-aware), `footnote`, `disclaimer`
  ("Təxmindir, bizim qiymət yoxlamalarımıza əsaslanır, zəmanət deyil."), `howTitle`, `how.*`,
  `notifySwitch`, `notifySwitchHint`, `watchOff`, `notify.message` ("{route}: indi almaq üçün yaxşı
  vaxt ola bilər — {reason}. İndi {amount}. Təxmindir.").

## Acceptance criteria

1. `buyAdvice` with 4 prices → `unknown` with `fewChecks 4`; with 5 prices in 30 h → `unknown`
   (unit).
2. Latest 12 % below the median → `buy`, first reason `belowUsual −12` (unit).
3. New lowest with `pct = −4` → `buy` / `lowestSeen`; `pct = −4` but not lowest, 40 days out,
   flat → `normal` (unit).
4. 10 days out, `pct = +3` → `buy` / `nearDeparture 10`; 10 days out, `pct = +8`, no route rule →
   `normal` (unit).
5. 40 days out, `pct = +15` → `wait` / `aboveUsual 15` + `daysLeft 40`; 40 days out, last 3 falling
   → `wait` / `falling` (unit).
6. `routeLateRise`: 19 late checks → `null`; 20+20 checks from 5+5 dates with late median 15 %
   higher → `{ percent: 15 }`; 8 % higher → `null` (unit). The `routeRises` reason never appears
   when it returns `null` (unit).
7. Departure in the past → no advice anywhere (unit + screenshot).
8. The deal card, alert detail and `GET /api/v1/alerts/[id]` show the same state for the same alert
   (integration: same `ADVICE_WINDOW`).
9. A signed-in user's deal card shows the badge with icon + word (not colour only) and the first
   reason; detail shows up to 3 reasons, the footnote with the number of checks and the disclaimer
   (screenshots 375 / 1440, az).
10. Trip with flight not bought shows the panel on the flight card; after "Flight bought" on, the
    panel is gone (screenshot + test).
11. Worker: an alert (free plan and Premium) with the switch on going `normal → buy` sends one
    message; the next check (still `buy`) and a later `wait → buy` send nothing; editing the alert
    dates allows one new message (integration, console notifier).
12. Same check also triggers the price-drop notification → exactly one message containing both
    (integration).
13. Free user: the switch is enabled with no Premium link or lock; PATCH `notifyBuyAdvice: true`
    → 200; the worker sends the one-time buy message for a free user exactly as for Premium; a new
    alert / trip has the switch off (test).
14. Trip price update message includes the advice line in the user's language (unit for message
    builder).
15. Data export includes `notifyBuyAdvice`, `buyAdviceState`, `buyAdviceNotifiedAt`, `remindBuyAdvice`;
    account deletion leaves no rows (existing cascade test extended).
16. Mobile Prices list, alert detail and trip detail show the advice in az and en (screenshots).
17. Lint, typecheck, i18n parity pass.

## Edge cases

- All checks `null` (no price found) → `unknown`. Flat mock prices → `normal` ("adi səviyyəyə
  yaxındır, 0 %"); dev mock notice stays.
- Flexible windows: the cheapest option may move between departure days; `departDate` is taken
  from the latest check, and the "Necə hesablayırıq?" text says prices are for the cheapest day
  in the window.
- Alert currency differs from the user currency: rules use the stored currency; amounts in reasons
  are shown converted with `userMoney` (percent needs no conversion).
- Paused alert: last advice shown with "Dayandırılıb" and no notification; reactivated alert
  recomputes on the next check.
- Very new trip watch: `unknown` until 5 checks over 48 h (about 2 days at 6 h checks).
- Route rule loader or Redis failure → `routeLateRise = null`, advice still shown.

## Risks

- **Wrong advice hurts trust**: conservative thresholds, explicit disclaimer, no claims without
  data, "Adi qiymət" instead of forcing buy/wait.
- **Sparse history**: most routes will be `unknown` or `normal` early on; the route rule will
  rarely fire at launch. Acceptable, and honest.
- **Notification fatigue**: one buy message per alert per route/date setting, off by default,
  merged with price alerts.

## Owner decisions (resolved)

1. Fourth neutral state "Adi qiymət" (`normal`) — **yes**. *Owner decision 2026-12-26.*
2. Free vs Premium — **everything free**: label, reasons and the one-time "indi al" notification,
   on every plan. No Premium gate, no new entitlement. *Owner decision 2026-12-26.*
3. Notification switch default — **off** for alerts and trips; the user turns it on.
   *Owner decision 2026-12-26.*
4. Thresholds — **±10 % vs usual, 14 days "near departure", 21+ days for "wait", ≥ 5 checks over
   48 h minimum**, as listed (constants in core). *Owner decision 2026-12-26.*
5. Fare calendar day panel — **later**. *Owner decision 2026-12-26.*

## Design

### Where it lives

No new route or tab. The advice sits where the price already is:

- **Web**: deal cards on `/[locale]/alerts` (Prices tab in `mobile-nav.tsx`), alert detail
  `/[locale]/alerts/[id]` (panel above the chart), Səfərlərim trip page flight card
  `/[locale]/trips/[id]` while "Bilet alınıb" is off.
- **Mobile**: Prices tab list (`(tabs)/alerts.tsx`), `alerts/[id].tsx`, `trips/[id].tsx` flight
  card. Same components, same order.

### Badge and labels (never colour only)

Each state = **icon + word + tone**; the word is always printed, the icon is `aria-hidden`, and
the four icons differ in shape so the states read in greyscale.

| State | Word (az) | Icon (lucide / Ionicons) | Web tone (reuse `Pill` tones; add `warn`) | Mobile |
|---|---|---|---|---|
| `buy` | İndi al | `ShoppingCart` / `cart-outline` | `good`: `bg-emerald-50 text-emerald-700 ring-emerald-200` | `visaColors.visa_free` bg + `colors.success` |
| `wait` | Gözlə | `Hourglass` / `hourglass-outline` | new `warn`: `bg-amber-50 text-amber-900 ring-amber-200` | `warnBg` / `warnText` |
| `normal` | Adi qiymət | `Equal` / `remove-outline` | `info`: `bg-brand-50 text-brand-700 ring-brand-100` | `brandSoft` / `brand` |
| `unknown` | Məlumat azdır | `HelpCircle` / `help-circle-outline` | `muted`: `bg-ink-50 text-ink-500 ring-ink-200` | `bg` / `muted` + border |

- `Pill` gains one `warn` tone (only addition; amber-900 on amber-50 ≈ 9:1). No red: "wait" is
  not a danger. All pairs ≥ 4.5:1.
- **On the deal card** (white text on gradient) the badge is a solid white chip (`bg-white`,
  `text-ink-900`, icon in the state colour: emerald-700 / amber-700 / brand-700 / ink-500), placed
  in the bottom-left column under the round-trip line, replacing nothing. The first reason sits
  under it in `text-sm text-white/85`, max 2 lines (`line-clamp-2`), the rest on the detail page.
  The card's `aria-label` (`alerts.deal.aria`) gains `{advice}`: "İndi al: qiymət adi səviyyədən
  12% aşağıdır".
- **No numbers in the badge itself** (no "%", no probability). Paused alert: the badge is followed
  by "· Dayandırılıb" and shown at the card's existing reduced opacity; no badge when
  `buyAdvice` is `null` (past departure).

### Panel (`BuyAdvicePanel`, detail + trip flight card)

Card (`rounded-card`, `shadow-soft`, white; mobile `Card`), content order:

1. Eyebrow `buyAdvice.title` "Bilet alma vaxtı" (muted, xs caps) — h2 on web.
2. **Large badge** (same tones, `text-base`, icon 20 px) + one-line headline from the deciding
   reason.
3. Reasons as a list (`<ul>`, max 3), each with a small leading icon matching its code
   (TrendingDown for below/falling, TrendingUp for above/rising/routeRises, CalendarClock for
   nearDeparture/daysLeft, Award for lowestSeen, BarChart3 for fewChecks).
4. Footnote `buyAdvice.footnote` (muted xs): "12 yoxlama əsasında · son yoxlama 26 dek, 14:00".
5. Disclaimer `buyAdvice.disclaimer` with Info icon, always visible (not behind a tap).
6. Disclosure `buyAdvice.howTitle` "Necə hesablayırıq?" — web `<details>/<summary>` (44 px
   summary), mobile pressable row with chevron and `accessibilityState.expanded`; body is the
   `how.*` list in plain words (window, ±10 %, 14 / 21 days, 5 checks over 48 h, "cheapest day in
   your window", route rule only with enough data).
7. Switch row `buyAdvice.notifySwitch` + hint `notifySwitchHint` — **free for all, default off**,
   no Premium lock, link or icon. Web `<button role="switch" aria-checked>`, mobile `Toggle`
   switch variant. Saves immediately (optimistic, revert + toast on error). If the user has no
   notification channel: warn `Notice` `trips.noChannel` with the profile link (reuse).

Phone 375: panel full width, reasons stack, switch row wraps label above hint. Desktop 1440:
detail page keeps its two-column layout — the panel heads the main column above the chart; on the
trip page it sits inside the flight row under the partner button.

### How the reason text reads

- One sentence, starts with the fact, ends without advice words ("you should"); numbers are our
  own and say "bizim yoxlamalarda" whenever they come from history.
- Percent always as integer with sign word, never "+/-": "12% aşağı", "15% yuxarı". Amounts via
  `userMoney` ("~142 AZN").
- `nearDeparture` states days only, no forecast. `routeRises` names the source ("bizim
  yoxlamalarda adətən"). No "will", "guaranteed", "best price".
- Examples (az): "Qiymət adi səviyyədən 12% aşağıdır." · "Son 18 yoxlamanın ən aşağı
  qiymətidir." · "Uçuşa 10 gün qalıb, qiymət adi səviyyədədir." · "Qiymət adi səviyyədən 15%
  yuxarıdır." · "Son yoxlamalarda qiymət düşür." · "Uçuşa 40 gün var." · "Hələ cəmi 3 yoxlama
  var — 2 gün sonra baxın."

### States

| State | Web | Mobile |
|---|---|---|
| Signed out | n/a (alerts and trips are signed-in only; existing redirect / `SignInPrompt`). | Same. |
| Loading | Panel skeleton (badge + 2 lines, `animate-pulse`, `aria-busy`) inside the existing page skeleton; cards render the badge with the card (server data). | `Loading` in the panel area. |
| `unknown` / few checks | Grey badge + `fewChecks` reason with next step ("2 gün sonra baxın"); switch still available. | Same. |
| No prices at all | `unknown` + `reason.noPrices` "Hələ qiymət tapılmayıb". | Same. |
| Error (advice failed) | Panel shows one muted line `buyAdvice.error` + `RetryButton`; chart and card still render. | `ErrorState` inside the panel. |
| Past departure | No badge, no panel. | Same. |
| Paused alert | Last advice + "Dayandırılıb"; switch disabled with hint `pausedHint`. | Same. |
| Trip: watch off | One line `watchOff` + link to the Reminders switch. | Same. |
| Trip: flight bought | Panel removed. | Same. |
| Long text | ru/tr reasons wrap; badge words never truncate (`whitespace-nowrap` on the badge only, it is short); card reason `line-clamp-2`, full text in `aria-label` and on detail. | `numberOfLines={2}` on the card reason only. |

### Copy (i18n keys, az → en / ru / tr)

- `buyAdvice.title`: "Bilet alma vaxtı" / "When to buy" / "Когда покупать" / "Ne zaman alınır"
- `buyAdvice.state.buy`: "İndi al" / "Buy now" / "Покупать сейчас" / "Şimdi al"
- `buyAdvice.state.wait`: "Gözlə" / "Wait" / "Подождать" / "Bekle"
- `buyAdvice.state.normal`: "Adi qiymət" / "Usual price" / "Обычная цена" / "Normal fiyat"
- `buyAdvice.state.unknown`: "Məlumat azdır" / "Not enough data" / "Мало данных" / "Veri az"
- `buyAdvice.reason.belowUsual`: "Qiymət adi səviyyədən {pct}% aşağıdır." / "The price is {pct}%
  below usual." / "Цена на {pct}% ниже обычной." / "Fiyat normalden %{pct} düşük."
- `buyAdvice.reason.aboveUsual`: "… {pct}% yuxarıdır." / "… {pct}% above usual." / "… на {pct}%
  выше обычной." / "… %{pct} yüksek."
- `buyAdvice.reason.lowestSeen`: "Son {n} yoxlamanın ən aşağı qiymətidir." / "Lowest of our last
  {n} checks." / "Самая низкая из последних {n} проверок." / "Son {n} kontrolün en düşüğü."
- `buyAdvice.reason.nearDeparture`: "Uçuşa {days} gün qalıb, qiymət adi səviyyədədir." / "{days}
  days to departure, the price is at its usual level." / ru, tr same meaning (plural-aware).
- `buyAdvice.reason.routeRises`: "Bu marşrutda uçuşa 14 gündən az qalanda qiymət bizim
  yoxlamalarda adətən {percent}% baha olub." / "On this route our checks show prices usually
  {percent}% higher in the last 14 days." / ru, tr same meaning.
- `buyAdvice.reason.falling` / `rising`: "Son yoxlamalarda qiymət düşür / qalxır." / "Prices have
  been falling / rising in recent checks." / ru, tr.
- `buyAdvice.reason.daysLeft`: "Uçuşa {days} gün var." · `fewChecks`: "Hələ cəmi {n} yoxlama var
  — {days} gün sonra baxın." · `noPrices`: "Hələ qiymət tapılmayıb."
- `buyAdvice.footnote`: "{n} yoxlama əsasında · son yoxlama {date}" / "Based on {n} checks · last
  check {date}" / "На основе {n} проверок · последняя {date}" / "{n} kontrole göre · son kontrol
  {date}"
- `buyAdvice.disclaimer`: "Təxmindir, bizim qiymət yoxlamalarımıza əsaslanır, zəmanət deyil." /
  "An estimate from our own price checks, not a guarantee." / "Оценка по нашим проверкам цен, не
  гарантия." / "Kendi fiyat kontrollerimize dayalı tahmin, garanti değil."
- `buyAdvice.howTitle`: "Necə hesablayırıq?" / "How we work it out" / "Как мы считаем" /
  "Nasıl hesaplıyoruz?"
- `buyAdvice.notifySwitch`: "İndi almaq vaxtı olanda xəbər ver" / "Tell me when it's a good time
  to buy" / "Сообщить, когда стоит покупать" / "Alma zamanı gelince haber ver"
- `buyAdvice.notifySwitchHint`: "Bir dəfə, seçdiyiniz kanalla. Pulsuz." / "Once, on your
  channels. Free." / "Один раз, по вашим каналам. Бесплатно." / "Bir kez, kanallarınızdan.
  Ücretsiz."
- `buyAdvice.watchOff`: "Məsləhət üçün qiymət yeniləməsini açın." · `pausedHint`: "İzləmə
  dayandırılıb." · `error`: "Məsləhəti göstərmək alınmadı." (+ en/ru/tr)
- `buyAdvice.notify.message`: as in Changes; Telegram button "Qiymətə bax".

### Accessibility

- Badge = text + icon; screen readers hear the word ("İndi al"), never the colour. Deal card
  `aria-label` includes the state and first reason.
- Contrast ≥ 4.5:1 for every tone (table above); white chip on the gradient card avoids
  white-on-colour text.
- Panel heading order h1 page → h2 "Bilet alma vaxtı"; reasons in a list; disclosure and switch
  are 44 px targets with visible focus (`outline-brand-600`). Focus order: badge/headline →
  reasons → "Necə hesablayırıq?" → switch.
- Switch announces on/off (`role="switch"` / `accessibilityRole="switch"`); errors announced via
  the existing toast `aria-live="polite"`.
