# Holiday calendar ("Bayram təqvimi")

## Idea

Owner (27 Dec 2026) picked **"Bayram təqvimi"**: "Azərbaycanın rəsmi bayram və uzun istirahət
günləri (Novruz, Qurban və s.) üçün ən ucuz vizasız səfərlər. Bayramdan 6–8 həftə əvvəl
xatırlatma gəlir." The cheapest visa-free trips for each official Azerbaijani holiday and long
rest period, with a reminder 6–8 weeks before the holiday.

## Problem and users

AZ-passport budget travellers with fixed office or school schedules. Their only long breaks are
the official holidays (Novruz, Ramazan and Qurban bayramı, New Year, others) plus the working days
the Cabinet of Ministers moves to make longer breaks. Today they wait for the yearly decision
in the news, work out the rest days by hand, then search each span themselves, often too late
for cheap fares. With this feature they see every upcoming rest span with exact dates, including
moved days, get the cheapest flight + hotel trips for each one (visa-free, e-visa / visa on
arrival, or visa required, as they choose), and can ask for a reminder 8 and 6 weeks before.

## Scope

- **Holiday periods** for passport country `AZ`, one row per rest span ("Novruz bayramı 2027"):
  official holiday dates, transferred rest dates, and Saturdays made working days. The **rest
  span** (holiday + transferred + Sat/Sun days that join them) is computed in core, never typed
  by hand.
- **Dates are entered and verified by an admin each year**, with an official source URL and
  `verifiedBy`. They are never guessed or computed from astronomy. That includes the lunar holidays
  (Ramazan, Qurban), which move every year and are confirmed by official announcement. Draft periods
  are hidden from users.
- **Public calendar page** `/[locale]/holidays`: upcoming published periods for the next
  12 months (and the rest of the current year), each with name, rest-span dates, day count, a day
  strip (holiday / moved rest day / weekend, shown with text and icons, not colour only) and
  "working Saturday" notes. SSR, in the sitemap with hreflang. No deals for signed-out visitors.
- **Holiday deals (signed-in only)**: for each published span of **≥ 3 rest days** inside the
  fare horizon (same as fare calendar: current + 11 months), the cheapest flight + hotel trips from
  the home airport (default GYD), departing on the first rest day and returning on the last one.
  1 traveller, user currency, "from" prices. Dropped if the stay is longer than `maxStayDays`.
  **Visa filter (owner, 28 Dec 2026)**: the user picks one of four chips: **Vizasız**
  (`visa_free` only), **e-Viza və gəlişdə viza** (`visa_on_arrival`, `evisa`, `eta`), **Viza
  tələb olunur** (`visa_required`), **Hamısı** (default). Results are sorted by total price: up to
  3 per group chip, up to 6 in "Hamısı". Every card carries its visa badge (text + dot, not colour
  only). Destinations reachable only with a third-country visa (`altEntry`) count by their own
  `type` and show the existing third-country note.
- **Visa-required trips**: each such card shows a strong warning ("Viza bir neçə həftə çəkə
  bilər"), a link to the destination's visa guide / checklist (`/[locale]/visa/[slug]`) and a
  **lead-time check**: days from today to `restStart` against the rule's typical processing time
  (new optional `VisaRule.typicalProcessingDays`, entered by an admin from the official page) or,
  when it is empty, the generic product buffer `VISA_LEAD_DAYS_DEFAULT` (env, default 60 — owner decision 28 Dec 2026; a
  cautious app setting, not an official figure, and never shown as one). Enough time → "Müraciət
  üçün vaxt var" note; not enough → "Vaxt az ola bilər" warning, and the card sorts after cards
  without that warning inside the same chip. E-visa / visa-on-arrival / ETA cards show a softer
  note "Səfərdən əvvəl rəsmi şərtləri yoxlayın" with the same guide link.
- Same cards as weekend trips: visa badge, `/go` flight + hotel
  buttons, "Save trip" (Səfərlərim), "Set price alert" (span dates prefilled), "See more" (budget
  search prefilled with the span, `flexDays=0`), "Open in fare calendar".
- **Passport validity chip** on holiday deal cards when the user has an expiry date (reuse
  `checkTrip`). Nothing shown when no date is set.
- **Fare calendar**: published holiday rest days get a small labelled marker ("Novruz") in the grid
  and list view. The day panel links to the holiday page.
- **Home / Explore**: a compact "next holiday" card (name, dates, days left, link). Signed in:
  cheapest deal total, "from X". Signed out: dates only, plus the sign-in line.
- **Reminders (opt-in, off by default)**: one switch "Bayramdan əvvəl xatırlat". Messages at
  **8 weeks and 6 weeks** before the first rest day, at 10:00 Asia/Baku, once per period and step,
  for all periods or chosen holiday kinds. Channels: the user's existing notification channels
  with the usual fallback (Telegram → push → email). The message has the holiday name, rest-span
  dates, up to 3 deal totals (if they can be priced) and a link. Late publication: if a period is
  published after its 8-week point, only the 6-week one is sent. If it is published after the
  6-week point but ≥ 21 days before, one "just announced" message is sent. Closer than 21 days,
  none. Date correction: if an admin changes a published period's span after a reminder went out,
  one "dates changed" message goes to the users who got it.
- **Admin** `/admin/holidays`: list by year (draft / published, lunar flag, "needs review"),
  editor (kind, names in 4 languages, holiday dates, transferred dates, working Saturdays, source
  URLs, admin note), live preview of the computed span, **Təsdiqlə + Publish**, unpublish. A
  dashboard notice appears when the next calendar year has no published periods by 1 December.
  Another appears when a lunar-kind period of the coming 120 days is still a draft.
- **Web + mobile** (Expo), `/api/v1` endpoints, i18n az/en/ru/tr, data export + deletion for the
  reminder preference and logs.
- **Free for all** (recommended, see decisions).

## Out of scope

- Any automatic import or scraping of e-qanun.az, president.az, cabinet.gov.az or ministry sites.
  Admins read the official text and enter dates by hand. (The existing 7-day source watcher may
  only flag a saved source URL for review, see Changes. It never changes dates.)
- Holidays of other countries (model keeps `countryCode` for later UZ/KZ/KG), school holidays,
  religious days that are not official rest days, "take 1 day off, get 5" suggestions.
- Visa type filters on **weekend trips** (they stay strictly visa-free, unchanged). Any visa
  application help beyond linking the existing visa guide / checklist.
- Calendar export (ICS), group/traveller count, other trip shapes (leave the evening before,
  partial spans).
- Public deal prices for signed-out visitors. Email to users who did not opt in.

## Rules check

- **No scraping / no consulate automation**: dates come from admins reading official sources. No
  VFS/TLS/BLS or consulate sites are involved. The optional watcher only fetches allowlisted
  official information pages, as today.
- **Adapters + mocks**: deals use the existing FlightProvider / HotelProvider (mocks work without
  keys) through `searchBudgetTrips`. No new external provider. Notifications use the existing
  Notifier set.
- **Official-source discipline** (same as visa records): every period stores source URL(s),
  `verifiedAt` and `verifiedBy`. Publishing needs an https source on an allowlisted official host
  and a verifier. Users see no verification dates.
- **Personal data minimum**: only the reminder switch, chosen kinds and send logs. Home airport,
  passport, currency, channels and passport expiry already exist. Included in export and deletion.
- **i18n**: all strings and holiday names in az/en/ru/tr. Dates use the existing Intl helpers
  (Asia/Baku calendar dates).
- **Design**: mobile-first, 44 px targets, day types shown with text and icon, loading / empty /
  error states.
- **No invented facts**: this spec contains no 2027 dates. See "2027 data" below.

## What exists

- `packages/core/src/travel/weekend.ts`: `nextWeekends`, `searchWeekendTrips` (calls
  `searchBudgetTrips` with `visaFilter: 'visa_free_strict'`, `budget: null`, `flexDays: 0`,
  maxStay drop, top N). Holiday search follows the same path with spans instead of weekends.
- `packages/core/src/travel/budget-search.ts`, `fare-calendar.ts` (`FARE_CALENDAR_MONTHS_AHEAD`,
  horizon), `money.ts` (`addDays`), `currency.ts`.
- `packages/core/src/passport` (`checkTrip`), `packages/core/src/notify` (`dispatchNotification`,
  `CHANNEL_PRIORITY`, fallback), `packages/core/src/billing/plans.ts` (entitlements, unchanged).
- Web: `apps/web/src/lib/search/weekend.ts` (Redis cache + shared limiter pattern),
  `components/weekend-trips.tsx`, `weekend-trips-teaser.tsx`, `weekend-tabs.tsx`,
  `components/search/trip-card.tsx`, `app/[locale]/calendar`, `app/[locale]/page.tsx`,
  `app/[locale]/trips/actions.ts` (Save trip), alerts prefill, `/go`, admin layout + Təsdiqlə
  pattern (`admin/passport-rules`), sitemap / hreflang helpers.
- API: `app/api/v1/weekend-trips/route.ts` (bearer, 401, `REQUEST_LIMITS.search`),
  `fare-calendar`, `me`.
- Worker: `apps/worker/src/passport.ts` (hourly job, `localHour`, log-row-first dedupe,
  batch), `trips.ts`, `index.ts` scheduler, `guide-sources.ts` (allowlisted watcher,
  `GuideSourceHost`).
- Mobile: `apps/mobile/src/weekend-section.tsx`, `trip-card.tsx`, `save-trip.tsx`,
  `app/calendar.tsx`, `app/(tabs)/index.tsx` (Explore), `app/(tabs)/profile.tsx`,
  `src/api-core.ts`.
- DB: `PassportReminderLog` / `TripReminderLog` (dedupe pattern), `NotificationChannel`,
  `GuideSourceHost`.

## Changes

### Data model (additive)

- `enum HolidayKind { new_year, novruz, ramazan, qurban, independence, victory, other }`. The
  admin picks the kind; names come from the row, not from the enum.
- `enum HolidayStatus { draft, published }`.
- `model HolidayPeriod`: `id`, `countryCode VarChar(2) = 'AZ'`, `year Int`, `kind`,
  `lunar Boolean` (true for ramazan / qurban), `nameAz/En/Ru/Tr`, `holidayDates Date[]` (official
  holiday days), `transferredRestDates Date[]` (working days moved to rest),
  `workingSaturdays Date[]` (rest days made working, shown as a note), `restStart Date`,
  `restEnd Date` (**stored copy of the computed span**, for queries and the worker, written only
  by the save action), `sourceUrls String[]` (≥ 1 https, e.g. Labour Code text + Cabinet
  decision), `status`, `verifiedAt`, `verifiedById` (→ User, like `PassportValidityRule`),
  `adminNote`, `publishedAt`, `spanChangedAt`, timestamps. `@@unique([countryCode, year, kind,
  restStart])`, `@@index([status, restStart])`.
- `model HolidayReminderPref`: `userId @id`, `enabled Boolean @default(false)`,
  `kinds HolidayKind[]` (empty = all), `updatedAt`.
- `model HolidayReminderLog`: `periodId`, `userId`, `step VarChar(8)`
  (`"8" | "6" | "late" | "changed"`), `restStart Date` (span the message described), `sentAt`.
  `@@id([periodId, userId, step])`. Cascade on period and user.
- `VisaRule.typicalProcessingDays Int?` (optional, admin-entered from the official page, 1–180;
  null = use `VISA_LEAD_DAYS_DEFAULT`). Not touched by the automatic visa refresh. Shown to users
  only as "usually about N days" inside the lead-time line.
- `GuideSourceHost`: add `GuideSourceKind.national_gov` for Azerbaijani government hosts. The
  admin adds hosts. Nothing is seeded as verified.

### Core (`packages/core/src/holidays/`)

- `restSpan({ holidayDates, transferredRestDates, workingSaturdays })` → `{ start, end, days:
  [{ date, type: 'holiday' | 'transferred' | 'weekend' }] }`. A contiguous run of holiday +
  transferred days, extended over joining Sat/Sun unless that Saturday is in `workingSaturdays`.
  Throws `span_gap` if the entered days are not one contiguous run, and `span_too_long` over 14 days.
- `validateHolidayPeriod(p, allowlistedHosts)` → error codes: `names_missing`, `no_source`,
  `source_not_allowed`, `dates_wrong_year`, `span_gap`, `span_too_long`, `overlap` (with another
  published period of the same country).
- `upcomingHolidays(periods, today, months = 12)` (published, `restEnd >= today`, sorted).
- `holidayDealEligible(period, today)` → span ≥ 3 days, `restStart > today`, inside
  the fare horizon.
- `searchHolidayTrips(passport, { origin, period }, deps)`. Same path as `searchWeekendTrips` for
  one span, but with `visaFilter: 'all'`, keeping the cheapest 3 per visa group
  (`free` / `easy` / `required`) so one cached result serves every chip.
  `pickHolidayTrips(result, visa)` → 3 for a group chip, the 6 cheapest of all groups for `all`.
- `visaLeadCheck(visaType, typicalProcessingDays | null, restStart, today, defaultDays)` →
  `null` (not visa-required) | `{ ok: boolean, daysLeft, basis: 'rule' | 'default' }`.
- `dueHolidayReminder(period, log, now)` → `'8' | '6' | 'late' | 'changed' | null`. Rules from
  Scope, 10:00 Asia/Baku, 21-day late-message floor, step points passed before publication skipped,
  `changed` only when `spanChangedAt` is after a logged send and the log's `restStart` differs.
- Unit tests for all of the above, including a transferred-day fixture with **made-up dates**
  labelled as test data.

### Web

- `lib/holidays.ts`: published periods (cached 1 h). `getHolidayTrips(user, periodId)` uses
  Redis key `holiday:origin:passport:currency:periodId:restStart`, TTL
  `SEARCH_CACHE_TTL_SECONDS`, shared limiter, returns `null` on failure.
- `/[locale]/holidays` (SSR, sitemap, hreflang, BreadcrumbList JSON-LD): list of periods,
  day strips, and for signed-in users each eligible period's deals streamed with `Suspense` +
  skeleton. Signed-out visitors get dates plus a one-line sign-in prompt (no provider calls).
  Spans < 3 days say "short break". Spans beyond the horizon say "prices appear closer to the date"
  with "Set price alert".
- `/[locale]/holidays/[id]`: one period (deals, Save trip, alert, calendar link).
- Home: "next holiday" card. Fare calendar: holiday markers + day-panel link.
- Profile → Notifications: "Bayramdan əvvəl xatırlat" switch + kind chips. The same control sits
  on the holidays page.
- Admin `/admin/holidays` (list, year filter, editor with computed span preview, Təsdiqlə +
  Publish / Unpublish, dashboard notices). Every publish / date edit writes `verifiedById`,
  `verifiedAt`, and `spanChangedAt` when the span moves.

### API (`/api/v1`)

- `GET /holidays?year=` public, published only (no admin fields, no verification dates).
- `GET /holidays/[id]/trips?visa=all|free|easy|required` (default `all`, else 400
  `visa_invalid`), bearer required (401), `REQUEST_LIMITS.search` (429 `rate_limited`). Each trip
  has `visa: { type, label }` and, for `visa_required`, `lead: { ok, daysLeft,
  typicalProcessingDays | null }` plus `guidePath`. The response also has `counts` per group so
  empty chips can say so. Returns 409 `not_eligible` for short / past / beyond-horizon spans and 404
  for drafts.
- `GET` / `PATCH /holiday-reminders` bearer: `{ enabled, kinds }`, 400 `kind_invalid`.
- `config`: `holidaysEnabled` (env `HOLIDAYS_ENABLED`, default true).

### Worker

- `holiday-reminders` hourly (like `passport-reminders`): loads published periods with
  `restStart` in the next 57 days, users with `enabled` prefs (and a matching kind), and calls
  `dueHolidayReminder`. It writes the log row first, then dispatches. Deals are priced through the
  same cache, and if pricing fails the message goes without prices. No channel → counted, not retried.
- Optional: the period source URLs join the 7-day `guide-source-check` (allowlisted hosts
  only). A content change sets the period's "needs review" in admin only.

### Mobile

- Explore: "next holiday" card. Screens `app/holidays/index.tsx` (list + day strips + deals when
  signed in) and `app/holidays/[id].tsx`. Holiday markers in `app/calendar.tsx`. Reminder switch
  in Profile → notifications. Push tap opens the holiday screen. Reuse `trip-card.tsx` and
  `save-trip.tsx`.

### i18n (`holidays.*`, az/en/ru/tr)

title, subtitle, nextHoliday, daysLeft (plural), restDays (plural), dayHoliday, dayTransferred,
dayWeekend, workingSaturday, shortBreak, dealsTitle, fromOrigin, visa filter chips + visa notes
(see Design copy table), pricesLater,
setAlert, openCalendar, seeMore, saveTrip, empty (no published holidays), dealsEmpty, error,
mockNotice, signInPrompt, remindSwitch, remindKinds, remindHint ("8 and 6 weeks before"),
message templates (`reminder8`, `reminder6`, `late`, `changed`), kind labels, admin strings.

### 2027 data

The analyst can read only repo files, so no official 2027 text was checked. **No dates are seeded.**
The seed creates **empty drafts only** for 2027 (one per kind the admin expects, names in 4 languages,
no dates, note "Enter dates from the official source"). They stay hidden until an admin fills in
and publishes them. If the developer stage can open an official page (e-qanun.az, the Cabinet
of Ministers' site), it may fill drafts with the source URL and `verifiedBy: draft:agent`, still
unpublished, as with the visa and airport guides. Pages that cannot be read are left as
"needs admin input" with the reason.

## Acceptance criteria

1. `restSpan` with test dates (holiday Thu–Fri, no transfer) gives Thu→Sun, 4 days, Sat/Sun typed
   `weekend`. With a transferred Monday it gives Thu→Mon. A `workingSaturdays` entry stops the
   extension. Non-contiguous input gives `span_gap` (unit tests).
2. `validateHolidayPeriod` rejects a missing language name, no source, a non-allowlisted or
   non-https host, dates outside `year`, a span over 14 days and an overlap (unit tests).
3. A draft period appears nowhere for users: not on `/az/holidays`, not in
   `GET /api/v1/holidays`, not in the fare calendar, not in reminders. `/az/holidays/[draftId]`
   returns 404.
4. An admin can publish only after Təsdiqlə with a valid source. The published row then has
   `verifiedById` and `verifiedAt`. Users see no verification date.
5. A signed-out visitor on `/az/holidays` sees names, dates and day strips, plus the sign-in line.
   They see no prices, and no flight or hotel provider call is made (counting mock + screenshot
   375 / 1440).
6. A signed-in user (home airport empty, AZN) sees the visa chips with "Hamısı" selected: up to 6
   deals per eligible period sorted by total, each with its visa badge, departing `restStart` and
   returning `restEnd`. "Vizasız" shows only `visa_free`, "e-Viza və gəlişdə viza" only
   `visa_on_arrival` / `evisa` / `eta`, "Viza tələb olunur" only `visa_required`, up to 3 each
   (unit test with mock rules of each type; API `visa=` returns the same, 400 for an unknown
   value). Stays over `maxStayDays` are dropped. Weekend trips still return `visa_free` only.
6a. A visa-required card shows the strong warning and the visa guide link. With
   `typicalProcessingDays = 20` and the span 30 days away it shows "Müraciət üçün vaxt var"; with
   the span 15 days away "Vaxt az ola bilər". With no processing days the 60-day default is used
   and the line says nothing about "usually N days" (unit test of `visaLeadCheck` + screenshot).
7. A user with `IST` / `EUR` sees "from IST" and EUR amounts.
8. A span of 2 days shows "short break" and no deals. A span beyond the horizon shows "prices
   appear closer" and "Set price alert" prefilled with the span.
9. Save trip creates a Səfərlərim trip with the span dates (free limit 3 applies). The alert
   button opens a prefilled alert form. "See more" opens `/az/search` with the dates and
   `flexDays=0`.
10. With a passport expiry set that fails for the span, the deal card shows the passport chip.
11. The fare calendar shows a labelled holiday marker on each rest day of a published period
    (web + mobile screenshots).
12. `GET /api/v1/holidays/[id]/trips` without a token gives 401, a short span gives 409, a draft
    gives 404, and the 31st call in 60 s from one IP gives 429.
13. Reminders are off by default. With them on, a period published 10 weeks ahead gets exactly one
    message at the 8-week point and one at the 6-week point, at 10:00 Baku, through the first
    available channel. Re-running the job sends nothing more (worker test with fixed `now`).
14. Published 7 weeks ahead: only the 6-week message is sent. Published 4 weeks ahead: one
    `late` message. Published 2 weeks ahead: none. Span edited after a send: one `changed`
    message, only to users who got one.
15. The kind filter works (ramazan only → no Novruz message). Pricing failure → the message
    still goes, without prices.
16. Empty states: no published periods → "the official dates are not announced yet" (web +
    mobile). Providers all failing → page 200 with the error line and retry.
17. Data export includes the reminder pref and logs. Account deletion removes them.
18. Admin dashboard shows the notice when the next year has no published periods after
    1 December, and when a lunar period within 120 days is a draft.
19. Mobile: Explore card, holiday list / detail, reminder switch (az + en screenshots). Push tap
    opens the holiday screen.
20. Mock providers → the "sample prices" notice is visible. Lint, typecheck, tests and i18n parity
    pass. The smoke test is extended (public page, signed-in deals, API 401/200, reminder toggle).

## Risks

- **Wrong dates**: a wrong holiday date sends people on wrong trips. Mitigation: admin-only
  entry, official source + verifier, no automatic dates, `changed` message, admin notices.
- **Timing for 2027**: the Cabinet's day-transfer decision and the lunar dates may be announced
  late. Then the 8-week reminders for the first-quarter holidays (Novruz, and possibly Ramazan)
  could be missed. They need to be entered as soon as published, and the `late` message covers
  the rest. This is an open question for the owner.
- **Source access**: e-qanun.az and government sites may block bots or be script-only. Admins
  enter by hand, and the watcher is optional.
- **Provider cost / limits**: ≈ 10 periods × all priced destinations × 2 calls on a cold cache
  (more than visa-free only, after decision 9),
  plus the reminder batch. Mitigations: per-period cache key shared by all users of one
  origin/passport/currency, the shared limiter, signed-in-only deals, and reminder pricing reusing
  the cache.
- **Far-ahead fares**: fares 6–11 months out are sparse or estimates. Prices are labelled "from",
  and there is no deal beyond the horizon.
- **Holiday demand**: fares rise near holidays. Cached prices can be stale, so the cards say
  "from" and the alert path is offered.
- **Hotel prices**: the real hotel provider is still a stub, so the mock notice shows while either
  provider is mock.

## Owner decisions (decided 28 Dec 2026)

All recommended answers below are accepted, except decision 9, which the owner changed:

1. Free for all. 2. Public dates page; deals and reminders signed-in only. 3. Two reminders, 8 and
6 weeks before, 10:00 Baku, opt-in, off by default. 4. Deals only for spans of ≥ 3 rest days.
5. Depart on the first rest day, return on the last. 6. One `late` message when published ≥ 21
days ahead, none closer; one `dates changed` message on corrections. 7. Every Labour Code rest
period. 8. An admin enters and verifies the dates; the agent may draft unpublished entries from
official pages only.
9. **Changed**: holiday deals are **not** visa-free only. The user chooses Vizasız / e-Viza və
gəlişdə viza / Viza tələb olunur / Hamısı (default Hamısı, sorted by total) to find the best
flight + hotel for them. Visa-required cards carry a strong warning, the visa guide link and the
lead-time check (see Scope). Weekend trips stay visa-free only. Reminder messages list up to 3
cheapest trips of any group, each with its visa label in words; a visa-required trip is left out
of a reminder when its lead-time check fails.

Cost note for decision 9: the deal search now prices every destination (not only visa-free) per
period, about 2–3× the provider calls on a cold cache. The per-period cache shared by all users of
one origin / passport / currency and the shared limiter still apply.

### Original questions (kept for the record)

1. **Free or Premium?** Recommend **free for all**: calendar, deals and reminders, like passport
   validity and buy advice. It brings people back before each holiday. Premium limits that already
   exist (e.g. trips) still apply.
2. **Signed-out visibility?** Recommend **public dates page (SEO), deals and reminders signed-in
   only**, matching weekend trips.
3. **Reminder timing?** Recommend **two messages, 8 and 6 weeks before**, at 10:00 Baku, with
   opt-in and off by default. The alternative is one message at 8 weeks only.
4. **Which spans get deals?** Recommend **≥ 3 rest days**. A single weekday holiday shows dates
   only.
5. **Trip shape?** Recommend **depart on the first rest day, return on the last** (nights = days
   − 1). Not "evening before".
6. **Late announcement?** Recommend a single `late` message when published ≥ 21 days ahead and
   none closer. Also send a `dates changed` message on corrections: yes.
7. **Which holidays?** Recommend **every official rest period in the Labour Code** (New Year,
   Novruz, Ramazan, Qurban and the others). The admin enters them from the law and the Cabinet
   decision. Should single national days also be listed, as dates only?
8. **2027 data owner**: who enters and verifies the 2027 dates, and by when? Recommend an admin
   enters them within days of the Cabinet decision. The agent may draft from official pages only,
   never published.
9. **Visa scope confirmed?** Recommend holiday deals are **strictly visa-free** (no VoA or
   e-visa), like weekends. Elsewhere (search, calendar) the existing visa warnings stay.

## Design

Fits the existing look: white cards on `ink-50`, `rounded-[var(--radius-card)]`, `shadow-soft`,
`ring-ink-100`, brand-600 primary buttons (`min-h-11`), `VisaBadge` for every visa type, lucide
icons on web, Ionicons on mobile. Mobile-first at 375 px; desktop at `max-w-6xl`.

### Where it lives and how people get there

- **Web** `/[locale]/holidays` (list) and `/[locale]/holidays/[id]` (one period). No new tab: the
  phone tab bar keeps 5 items. Entry points: (1) "next holiday" card on the home page under the
  passport banner, above weekend trips; (2) the "Daha çox" sheet in `mobile-nav.tsx` gets
  "Bayram təqvimi" (`CalendarHeart` icon) after Səfərlərim; (3) desktop header "Daha çox" menu,
  same item; (4) fare calendar day panel link; (5) footer link (SEO); (6) reminder messages and
  push taps go to `/[locale]/holidays/[id]`. `Search` tab stays active for `/calendar` only;
  `/holidays` lights "Daha çox".
- **Mobile (Expo)** `app/holidays/index.tsx` and `app/holidays/[id].tsx`, pushed on the stack
  from: the Explore "next holiday" card, Profile → "Bayram təqvimi" row, the calendar day sheet,
  and push taps. Reminder switch lives in Profile → Bildirişlər and on the holiday list screen.
- **Admin** `/[locale]/admin/holidays` in the admin side nav after "Pasport qaydaları", with the
  needs-review count badge like other queues.

### Components (reuse first)

| Need | Use | New? |
| --- | --- | --- |
| Deal card | `search/trip-card.tsx` with `compact` (web), `trip-card.tsx` `TripOptionCard` (mobile) | Add an optional `visaNote` slot under the badges (web + mobile). Needed because weekend cards never had visa warnings. |
| Visa badge | `visa-badge.tsx` / mobile `VisaBadge` | no |
| Save trip | `SaveTripButton` / `save-trip.tsx` | no |
| Passport chip | `passport/passport-ui.tsx` chip | no |
| Chips (visa filter, kinds) | Weekend chip style (web), mobile `Chip` | no |
| Period picker on the list | not needed: each period is its own section | — |
| Day strip | — | **New `HolidayDayStrip`** (web + mobile): nothing shows day types per date today. |
| Next holiday card | layout of `weekend-trips-teaser.tsx` | **New `NextHolidayCard`** (thin wrapper, reuses teaser markup) |
| Switch | `notifications/push-toggle.tsx` pattern (web), mobile `Toggle` | no |
| Loading / error / sign-in | `retry-button.tsx`, skeletons from `weekend-trips.tsx`; mobile `Loading`, `ErrorState`, `SignInPrompt`, `Notice` | no |
| Fare calendar marker | `fare-calendar/month-grid.tsx`, `fare-list.tsx`, `legend.tsx`, `day-sheet.tsx` | adds a marker, no new component |

### Day strip (`HolidayDayStrip`)

One row of day cells, one per rest day (max 14), scrolls sideways inside its own box at 375 px
when > 7 days (the page never scrolls sideways; `overflow-x-auto` on the strip only, with
`scroll-snap`). Each cell 44 × 56 px: weekday short ("Ç.a."), day number, and an icon + one-word
type below:

| Type | Icon (web / mobile) | Word | Cell style |
| --- | --- | --- | --- |
| holiday | `PartyPopper` / `sparkles` | Bayram | `bg-brand-600 text-white` |
| transferred | `ArrowRightLeft` / `swap-horizontal` | Köçürülüb | `bg-brand-100 text-brand-900` |
| weekend | `Sofa` / `bed-outline` | Həftə sonu | `bg-ink-50 text-ink-700` |

Under the strip, when there are working Saturdays: a line with `BriefcaseBusiness` icon:
"İş günü: 22 mart, şənbə" (several joined with commas). The strip is a `<ol>` with
`aria-label="İstirahət günləri, 20–24 mart"`; each cell reads "20 mart, cümə axşamı, bayram".
A legend (three items, same icons and words) sits once at the top of the list page, not per strip.

### Screen 1: holiday list `/[locale]/holidays` (web)

**Main action**: find the next rest span and its trips (signed in) / its dates (signed out).

Order on phone (one column) and desktop (same order, deals in a 3-column grid):

1. `h1` "Bayram təqvimi", subtitle "Azərbaycanın rəsmi bayram və istirahət günləri".
2. **Reminder row** (signed in): switch "Bayramdan əvvəl xatırlat" + hint "8 və 6 həftə əvvəl
   mesaj". When on, kind chips appear under it ("Hamısı" + one chip per kind). Signed out: hidden
   (the sign-in line covers it).
3. Legend of day types.
4. Year groups: `h2` "2027". Each period is a section card:
   - `h3` name ("Novruz bayramı"), line "20–24 mart · 5 istirahət günü · 82 gün qalıb".
     Lunar periods add a small text tag "Ay təqvimi ilə" (no colour meaning).
   - Day strip + working Saturday line.
   - Signed out: one line "Qiymətləri görmək üçün daxil olun" + "Daxil ol" button (shown once at
     the top of the list as a teaser card, and as a short text link in each eligible card, so the
     page does not repeat big buttons 10 times).
   - Signed in, eligible (≥ 3 days, in horizon): **deals block** (below), streamed with Suspense.
   - Span < 3 days: muted line "Qısa istirahət — səfər təklifi yoxdur" (no deals).
   - Beyond horizon: line "Qiymətlər tarixə yaxın görünəcək" + secondary button "Qiymət
     izləməsi qur" (alert form prefilled with the span).
   - Footer link "Ətraflı" → `/holidays/[id]`.
5. Past periods of the current year are not shown; the current one (today inside the span)
   shows "İndi davam edir" instead of days left and no deals.

On the list page each period shows the **"Hamısı" top 3** (not 6) to keep the page short, plus
"Bütün təkliflər və viza filtri" → detail page. The full chips live on the detail page and on the
first upcoming eligible period of the list (the "featured" one), so the filter is visible
without a tap.

### Deals block (list featured period, detail page; web + mobile)

```
Səfərlər GYD-dən · 20–24 mart · 1 nəfər
[ Hamısı ] [ Vizasız ] [ e-Viza və gəlişdə viza ] [ Viza tələb olunur ]
Ümumi qiymətə görə sıralanıb
┌ card ┐ ┌ card ┐ ┌ card ┐   (desktop 3 per row; phone 1 per row)
Daha çox axtar · Qiymət təqvimində aç
```

- **Chips**: an ARIA `radiogroup` (one choice) styled like the weekend chips; 44 px tall,
  wrap to two lines at 375 px (no sideways scroll). Each chip has an icon too: `Check` for
  Vizasız, `Globe` for e-Viza, `FileWarning` for Viza tələb olunur, none for Hamısı. Selected
  chip: `bg-brand-600 text-white` + check mark, never colour alone. Count in the label when known:
  "Vizasız (3)". A group with 0 results stays clickable and shows its empty line.
- Changing a chip updates `?visa=` in the URL (shareable, back button works) and swaps the cards
  without a full reload (client fetch of the same cached result; no new provider call).
- Default "Hamısı": up to 6 cards on the detail page (3 on list cards), sorted by total.
- **Card** = `TripCard compact`: flag, country, dates "Cü, 20 mar → Ç, 24 mar · 4 gecə", visa
  badge, "from" total, flight + hotel lines, partner buttons, Save trip, alert, passport chip.
  New `visaNote` slot under the badge:
  - `visa_free`: nothing extra.
  - `visa_on_arrival` / `evisa` / `eta`: soft info line (`Info` icon, `text-ink-700`):
    "Səfərdən əvvəl rəsmi şərtləri yoxlayın" + link "Viza bələdçisi".
  - `visa_required`: **strong warning box** (`bg-rose-50 ring-rose-200 text-rose-900`,
    `AlertTriangle` icon, role `note`, heading "Viza bir neçə həftə çəkə bilər"), then the
    lead-time line, then a link-button "Viza bələdçisi və sənəd siyahısı" → `/[locale]/visa/[slug]`
    (44 px, outlined). Lead-time line:
    - ok, rule basis: `CalendarCheck` "Müraciət üçün vaxt var: bayrama 82 gün qalıb (adətən
      təxminən 15 gün)".
    - ok, default basis: `CalendarCheck` "Bayrama 82 gün qalıb — müraciəti indi başlamaq
      məsləhətdir".
    - not ok: `CalendarX` bold "Vaxt az ola bilər: bayrama 20 gün qalıb" + (rule basis) "adətən
      təxminən 30 gün". These cards sort after the "time ok" ones in the same chip.
  - Third-country entry (`altEntry`): the existing third-country note from search cards.
- Below the cards: "Daha çox axtar" (budget search prefilled, `flexDays=0`, and the visa filter
  mapped: Vizasız → `visa_free`, e-Viza → `easy`, Viza tələb olunur / Hamısı → `all`) and
  "Qiymət təqvimində aç".
- Mock providers: the existing "Nümunə qiymətlər" notice above the chips.

### Screen 2: one period `/[locale]/holidays/[id]` (web)

**Main action**: pick a trip for this holiday. Order: breadcrumb (Bayram təqvimi › Novruz
bayramı 2027), `h1` name, date line, day strip + working Saturday note, reminder switch (signed
in; same control), deals block with chips (signed in) or the sign-in card, then the short / beyond
horizon lines when they apply. Draft id → localized 404.

### Home / Explore "next holiday" card

Under the passport banner, above weekend trips (web home and mobile Explore). One card, whole
card is the link (single tab stop) to `/holidays/[id]`:

- Icon `CalendarHeart`, small label "Növbəti bayram", name "Novruz bayramı", "20–24 mart · 5 gün",
  right side "82 gün qalıb".
- Signed in, deals priced: second line "Səfərlər 312 AZN-dən" (cheapest of "Hamısı", with
  the visa word of that trip: "· Vizasız"). Not priced yet / failed: line omitted (no spinner on
  the home page; the card renders from the cached holidays list only, deal total from cache if
  present).
- Signed out: "Qiymətləri görmək üçün daxil olun" text under the dates (the card stays a link to
  the public page; no extra button).
- No published period: card hidden (home stays clean; the empty message lives on the page).
- Today inside a span: "Bayram davam edir" and the next one is shown below as a text link.

### Fare calendar marking (web + mobile)

- Month grid cell of a published rest day: a small label row at the top of the cell with the
  `PartyPopper` icon and the short name ("Novruz", truncated with ellipsis, full name in the
  cell's accessible name: "20 mart, Novruz bayramı, 145 AZN, ucuz"). Cell keeps its price band
  style; the marker adds a `ring-2 ring-sun-400` *plus* the icon/word (never the ring alone).
- Legend gets one item: icon + "Bayram günü".
- List view: row gets a tag "Novruz bayramı" after the date.
- Day panel / sheet: a line "Novruz bayramı: 20–24 mart" with link "Bayram səfərlərinə bax" →
  `/holidays/[id]`.

### Reminder settings

- Profile → Bildirişlər (web `notifications-section.tsx`, mobile Profile): row "Bayramdan əvvəl
  xatırlat", hint "Bayramdan 8 və 6 həftə əvvəl, saat 10:00-da", switch (off by default). When on:
  "Hansı bayramlar?" chips: "Hamısı" (default) + Yeni il, Novruz, Ramazan, Qurban, Müstəqillik,
  Qələbə, Digər (multi-select `checkbox` chips, 44 px). Unselecting the last chip returns to
  "Hamısı". Saved on change with a polite live region "Yadda saxlanıldı"; failure → inline error +
  switch returns to its last saved state.
- No notification channel: under the switch, "Bildiriş kanalı yoxdur — Telegram və ya push
  qoşun" with a link to the channels block.
- Same control on the holiday list (signed in) and detail page.

### Mobile screens (`apps/mobile`)

- **Explore**: `NextHolidayCard` as a `Pressable` `Card`, same content as web, placed above
  `WeekendSection`.
- **Holidays list** (`app/holidays/index.tsx`): header title "Bayram təqvimi"; `ScrollView`
  with reminder `Toggle` card (signed in), legend, year headings, period cards (name, date line,
  day strip as a horizontal `ScrollView` inside the card, working Saturday note, top 3 "Hamısı"
  trips for the featured period with chips, "Ətraflı" button). Pull-to-refresh. Signed out:
  `SignInPrompt` card at the top, dates only.
- **Holiday detail** (`app/holidays/[id].tsx`): date line, strip, toggle, chips (`Chip` row,
  wraps), up to 6 `TripOptionCard`s with the `visaNote`, "Daha çox axtar", "Təqvimdə aç".
  Visa guide link opens `app/visa/[slug]`.
- **Calendar** (`app/calendar.tsx`): same marker and day-sheet line as web.
- Push tap → `app/holidays/[id]`.

### Admin `/[locale]/admin/holidays`

- **List**: year filter (select), table on desktop / cards on phone: name (az), kind, rest span
  "20–24 mar 2027 · 5 gün", status pill (Qaralama / Dərc olunub, with text), "Ay təqvimi" tag,
  "Yoxlama lazımdır" tag when the watcher flagged it. Button "Yeni dövr". Dashboard notices
  (missing next year after 1 Dec, lunar draft within 120 days) at the top with links.
- **Editor** (one page, two columns ≥ lg; preview on the right, sticky; phone: preview below
  the dates):
  1. Kind (select), year, lunar checkbox (auto-checked for Ramazan / Qurban).
  2. Names: language tabs az / en / ru / tr (`guide-pills.tsx`), each required; tab shows a
     dot + "boş" text when empty.
  3. Dates: three date lists, each with "+ Tarix əlavə et" (native date input) and a remove button
     per row (`aria-label="20 mart tarixini sil"`): "Bayram günləri", "Köçürülmüş istirahət
     günləri", "İş günü olan şənbələr".
  4. Source URLs (≥ 1, https; allowlist error inline), admin note.
  5. **Preview**: the same `HolidayDayStrip` users see, plus "İstirahət: 20–24 mart · 5 gün".
     Updates on every change (core `restSpan` runs client-side). Errors from
     `validateHolidayPeriod` shown above the strip in plain words (e.g. "Günlər arasında boşluq
     var: 22 mart") and linked to the field.
  6. Footer actions: "Yadda saxla" (draft), "Təsdiqlə və dərc et" (disabled with the reason until
     valid; confirm dialog "Bu tarixlər istifadəçilərə görünəcək" via `confirm-button.tsx`),
     "Dərcdən çıxar". Editing a published period's span shows "Tarix dəyişdi — xatırlatma alanlara
     'tarix dəyişdi' mesajı gedəcək" before saving.
- **Visa rule form** (`visa-rule-form.tsx`): new optional number field "Adi baxılma müddəti
  (gün)" with hint "Rəsmi səhifədən; boş qalsa 60 günlük ümumi xəbərdarlıq işləyir".

### States

| State | Web | Mobile |
| --- | --- | --- |
| Loading list | SSR, no spinner. Deals: 3 skeleton cards (weekend skeleton) per eligible period | `Loading` then cards; deals skeleton rows |
| Chip switch | cards dim (`opacity-60`, `aria-busy`) ≤ 300 ms, no layout jump | same |
| No published periods | card "Rəsmi bayram tarixləri hələ elan olunmayıb" + link "Həftə sonu səfərlərinə bax" (home `#weekend`). Signed in: the reminder switch stays visible, since it also covers periods published later | same text, button to Explore |
| Deals empty (all chips) | "Bu tarixlər üçün səfər tapılmadı" + "Daha çox axtar" | same |
| Deals empty in a chip | "Bu viza növü üçün səfər tapılmadı" + button "Hamısını göstər" | same |
| Providers failed | page 200; in the deals block "Qiymətləri yükləmək alınmadı" + `RetryButton` "Yenidən yoxla" | `ErrorState` with retry |
| Rate limited | "Çox sorğu göndərildi, bir dəqiqə sonra yenidən yoxlayın" + retry | same |
| Signed out | dates + day strips + teaser card "Qiymətləri görmək üçün daxil olun" + "Daxil ol" (`next` back to the page) | `SignInPrompt` |
| Short break / beyond horizon / ongoing | lines as in Screen 1 | same |
| Mock providers | "Nümunə qiymətlər" notice | `Notice` |
| Long text | names wrap (`text-balance`), never truncate in headings; country names wrap in cards; short marker names in the fare grid truncate with full name in accessible label | `numberOfLines` only on the calendar marker |
| Many items | ~10 periods per year, grouped by year; strip max 14 cells with its own scroll; deals ≤ 6 | same |
| Reminder save failed | inline error, switch reverts | `Notice` error |
| Visa guide missing for a country | link goes to the country page visa block instead; label "Viza məlumatı" | same |

### Accessibility

- Contrast: all text pairs ≥ 4.5:1 (brand-600 on white, white on brand-600, rose-900 on rose-50,
  brand-900 on brand-100, ink-700 on ink-50). Muted lines use `ink-500` on white (passes).
- Meaning never by colour alone: day types have icon + word; visa groups have badge text + chip
  icon; warnings have icon + heading; selected chip has a check mark; fare-calendar holiday
  marker has icon + name.
- Chips: visa filter `role="radiogroup"` with arrow-key movement (pattern of `weekend-tabs.tsx`);
  reminder kinds are checkboxes. All ≥ 44 × 44 px; mobile `hitSlop` where the visual is smaller.
- Icon-only buttons have labels: remove date ("20 mart tarixini sil"), strip scroll is not a
  button. Next holiday card is one link with a full accessible name ("Növbəti bayram: Novruz
  bayramı, 20–24 mart, 82 gün qalıb").
- Focus order: h1 → reminder switch → legend → period sections in date order → inside a period:
  strip → chips → cards (card internal order as weekend cards) → more links. Focus stays on the
  selected chip after the cards swap; a polite live region announces "6 səfər göstərilir".
- Visa-required warning is `role="note"` with a heading so screen readers reach it before prices.
- Dates read out in full ("20 mart, cümə axşamı"), not abbreviations.
- Mobile: `accessibilityRole` on chips (`radio` / `checkbox`), `accessibilityState` selected,
  strip cells have `accessibilityLabel`, font scaling allowed (cells grow in height).

### Copy (i18n keys `holidays.*`, az; developer adds en / ru / tr)

No numbers here are facts: "82 gün", "312 AZN", dates are placeholders filled from data.

| Key | az |
| --- | --- |
| title | Bayram təqvimi |
| subtitle | Azərbaycanın rəsmi bayram və istirahət günləri |
| navLabel | Bayram təqvimi |
| nextHoliday | Növbəti bayram |
| daysLeft (plural) | {count} gün qalıb |
| ongoing | Bayram davam edir |
| restDays (plural) | {count} istirahət günü |
| lunarTag | Ay təqvimi ilə |
| legendTitle | Günlərin növü |
| dayHoliday | Bayram |
| dayTransferred | Köçürülüb |
| dayWeekend | Həftə sonu |
| workingSaturday | İş günü: {dates} |
| stripLabel | İstirahət günləri, {range} |
| shortBreak | Qısa istirahət — səfər təklifi yoxdur |
| pricesLater | Qiymətlər tarixə yaxın görünəcək |
| setAlert | Qiymət izləməsi qur |
| details | Ətraflı |
| allDeals | Bütün təkliflər və viza filtri |
| dealsTitle | Səfərlər {origin}-dən · {range} · 1 nəfər |
| sortedByTotal | Ümumi qiymətə görə sıralanıb |
| visaFilterLabel | Viza növü |
| visaAll | Hamısı |
| visaFree | Vizasız |
| visaEasy | e-Viza və gəlişdə viza |
| visaRequired | Viza tələb olunur |
| visaCount | {label} ({count}) |
| easyNote | Səfərdən əvvəl rəsmi şərtləri yoxlayın |
| requiredWarning | Viza bir neçə həftə çəkə bilər |
| leadOkRule | Müraciət üçün vaxt var: bayrama {days} gün qalıb (adətən təxminən {processing} gün) |
| leadOkDefault | Bayrama {days} gün qalıb — müraciəti indi başlamaq məsləhətdir |
| leadTight | Vaxt az ola bilər: bayrama {days} gün qalıb |
| leadTightRule | adətən təxminən {processing} gün |
| visaGuideLink | Viza bələdçisi və sənəd siyahısı |
| visaGuideShort | Viza bələdçisi |
| visaInfoLink | Viza məlumatı |
| fromTotal | Səfərlər {amount}-dən |
| seeMore | Daha çox axtar |
| openCalendar | Qiymət təqvimində aç |
| showingCount (plural) | {count} səfər göstərilir |
| signInPrompt | Qiymətləri görmək üçün daxil olun |
| signIn | Daxil ol |
| empty | Rəsmi bayram tarixləri hələ elan olunmayıb |
| emptyNext | Həftə sonu səfərlərinə bax |
| dealsEmpty | Bu tarixlər üçün səfər tapılmadı |
| chipEmpty | Bu viza növü üçün səfər tapılmadı |
| showAll | Hamısını göstər |
| error | Qiymətləri yükləmək alınmadı |
| retry | Yenidən yoxla |
| rateLimited | Çox sorğu göndərildi, bir dəqiqə sonra yenidən yoxlayın |
| mockNotice | Nümunə qiymətlər — real qiymətlər fərqli ola bilər |
| remindSwitch | Bayramdan əvvəl xatırlat |
| remindHint | Bayramdan 8 və 6 həftə əvvəl, saat 10:00-da |
| remindKinds | Hansı bayramlar? |
| remindAll | Hamısı |
| remindSaved | Yadda saxlanıldı |
| remindError | Yadda saxlamaq alınmadı, yenidən yoxlayın |
| remindNoChannel | Bildiriş kanalı yoxdur — Telegram və ya push qoşun |
| calendarMarkerLegend | Bayram günü |
| calendarDayLine | {name}: {range} |
| calendarDayLink | Bayram səfərlərinə bax |
| kind.new_year / novruz / ramazan / qurban / independence / victory / other | Yeni il / Novruz / Ramazan / Qurban / Müstəqillik / Qələbə / Digər |
| reminder8 | {name}: {range}. Bayrama 8 həftə qalıb. {deals} Bax: {link} |
| reminder6 | {name}: {range}. Bayrama 6 həftə qalıb. {deals} Bax: {link} |
| late | Yeni elan olundu — {name}: {range}. {deals} Bax: {link} |
| changed | {name} tarixləri dəyişdi: indi {range}. Bax: {link} |
| dealLine | {country} · {visa} · {amount}-dən |
| admin.title | Bayram dövrləri |
| admin.new | Yeni dövr |
| admin.statusDraft / statusPublished | Qaralama / Dərc olunub |
| admin.needsReview | Yoxlama lazımdır |
| admin.holidayDates | Bayram günləri |
| admin.transferredDates | Köçürülmüş istirahət günləri |
| admin.workingSaturdays | İş günü olan şənbələr |
| admin.addDate | Tarix əlavə et |
| admin.removeDate | {date} tarixini sil |
| admin.sources | Rəsmi mənbə linkləri |
| admin.preview | İstirahət: {range} · {days} gün |
| admin.gap | Günlər arasında boşluq var: {date} |
| admin.save | Yadda saxla |
| admin.publish | Təsdiqlə və dərc et |
| admin.publishConfirm | Bu tarixlər istifadəçilərə görünəcək |
| admin.unpublish | Dərcdən çıxar |
| admin.spanChanged | Tarix dəyişdi — xatırlatma alanlara "tarix dəyişdi" mesajı gedəcək |
| admin.noticeNextYear | {year} üçün dərc olunmuş bayram yoxdur |
| admin.noticeLunar | {name} 120 gün ərzindədir, hələ qaralamadır |
| admin.processingDays | Adi baxılma müddəti (gün) |
| admin.processingHint | Rəsmi səhifədən; boş qalsa 60 günlük ümumi xəbərdarlıq işləyir |
