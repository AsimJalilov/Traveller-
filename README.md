# freevisly (TravelApp)

Visa-free travel discovery + budget search for travelers with "weak" passports (starting with 🇦🇿 Azerbaijan).

![Home](docs/screenshots/home-desktop-az.png)

## Quick start

Requirements: Node 22+, pnpm 10, Docker.

```bash
cp .env.example .env
pnpm install
pnpm dev          # starts Postgres + Redis (docker compose), pushes schema, seeds, runs web + worker
```

- Web: http://localhost:3000 (redirects to `/az`, `/en`, `/ru` or `/tr` by browser language)
- Worker: BullMQ worker with a heartbeat job (price checks arrive in Phase 4)

Useful scripts:

| Command                                      | What it does                         |
| -------------------------------------------- | ------------------------------------ |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | Checks for every package (Turborepo) |
| `pnpm db:setup`                              | `prisma db push` + seed              |
| `pnpm --filter @travelapp/db db:studio`      | Prisma Studio                        |
| `pnpm services:down`                         | Stop Postgres + Redis                |

## Testing

- `pnpm lint`, `pnpm typecheck`, `pnpm test` — lint, types, unit and integration tests (CI runs these).
- `pnpm build` — production build of the web app.
- Browser smoke test (every main page at 375 and 1440 px, sign-in, profile, price alert,
  checklist, mobile API, account deletion): start `scripts/test-server.sh build` in one
  terminal, then run `DEV_AUTH_PASSWORD=local-test pnpm smoke`. Needs Playwright with Chromium.

## Claude Code agents

`.claude/agents/` holds four project agents: `product-analyst` (spec in `docs/specs/`),
`ux-designer` (design, then review of rendered screens), `developer` (code and tests) and
`qa-engineer` (all checks, fixes bugs). `/feature-pipeline <idea>` runs them in that order and
then commits, pushes and reports.

## Test deploy (Vercel)

A no-domain test site on Vercel + Neon Postgres (free) with mock providers and a shared test password (`AUTH_PROVIDER=dev`, `ALLOW_DEV_AUTH=1`, `DEV_AUTH_PASSWORD`, `DEV_AUTH_SECRET`): see [docs/deploy-vercel.md](docs/deploy-vercel.md). The build runs `pnpm --filter @travelapp/db db:deploy` (schema push, seed only into an empty database; see [Səfərlərim → Deploy](#deploy-schema-step) for changes `db push` refuses). The worker does not run there.

## Environment variables

See [`.env.example`](.env.example). Only `DATABASE_URL` and `REDIS_URL` are needed right now; every provider key is optional — empty means the mock provider is used.

## Visa-free countries (list)

Home page (`/[locale]#destinations`): every destination for the user's passport (default: AZ), grouped by entry rule — visa-free, visa on arrival, eVisa, ETA, visa required. Each group is a native `<details>` (opens on tap, no JavaScript needed); visa-free is open by default. Each country links to its page. The mobile Explore tab shows the same groups as collapsible sections. (The world map was removed in favour of this list.)

**Data:** `packages/db/src/fixtures/az-visa-2026.ts` holds 193 rules for ordinary Azerbaijani passports, imported from Wikipedia's Timatic-based table "Visa requirements for Azerbaijani citizens" (page edited 13 December 2026) and cross-checked against vizam.az's 2026 visa-free list (all 20 of theirs are included). Each rule stores that source URL, the source date and `verifiedBy = "Import: Wikipedia (Timatic) … — confirm on mfa.gov.az"`. `pnpm db:seed` loads it and never overwrites a rule an admin verified later. Admins should confirm each rule against mfa.gov.az / the destination's official site.

## Country pages

`/[locale]/country/[slug]` (e.g. `/az/country/georgia`): visa rule for the viewer's passport (signed-in user's, otherwise AZ), max stay, notes, official eVisa + source links, "last verified" badge (stale → warning banner), and the country guide (daily budget, currency, language, plug, safety, tips in the user's language with en → az fallback). Server-rendered with localized title/description, hreflang and canonical; all countries with data are in `sitemap.xml`. `verifiedBy` is intentionally **not** shown publicly (it usually contains an admin's email).

## Budget search

`/[locale]/search` (also the search card on the home page). Inputs: origin (IATA code), depart/return dates, date flexibility (departure may move up to 7 days later, trip length fixed), total budget in USD, travelers (1–9), visa filter.

For every destination the passport can enter under the chosen filter, the engine (`searchBudgetTrips` in `packages/core`) asks the `FlightProvider` for the cheapest round trip in the window and the `HotelProvider` for the cheapest stay on the actual flight dates (2 guests per room). Total = flight × travelers + hotel. Results are ranked by total cost; trips longer than the allowed visa-free stay are flagged and ranked last; options up to 25% over budget are shown separately. A provider error for one destination never breaks the whole search (it is reported as "results may be incomplete").

- **Cache:** every provider answer is cached in Redis (`travelapp:flight:…` / `travelapp:hotel:…`), TTL `SEARCH_CACHE_TTL_SECONDS` (default 3600, `0` = off). If Redis is down the search still works, just uncached.
- **Rate limits:** all provider calls go through one shared limiter: `PROVIDER_MAX_CONCURRENCY` (default 4) parallel calls, `PROVIDER_MIN_INTERVAL_MS` between call starts.
- **Affiliate links:** "View flight / hotel" goes through `/go?p=…&k=…&d=…&u=…`. The route only redirects to allow-listed partner hosts over https (no open redirect), adds `TRAVELPAYOUTS_MARKER`, logs an `AffiliateClick` (user id if signed in, destination; no other personal data) and answers 404 for anything else. `/go` is disallowed in robots.txt and links carry `rel="sponsored nofollow"`.

## Fare calendar

Signed-in users only (`/[locale]/calendar?from=GYD&to=TBS&month=2027-01&nights=7`, mobile
`app/calendar.tsx`, `GET /api/v1/fare-calendar?origin&destination&month&nights`, bearer auth).
One route and one month: the cheapest round trip per departure day, per person, in the user's
currency, shown as "from ~X" (cached fares are a guide, not a booking price).

- Trip length chips 3 / 5 / 7 / 10 / 14 nights (default 7); months from the current one to
  +11. With fewer than 10 bookable days left in the month, the next month opens by default.
  Links with another length open the nearest chip and say so.
- Bands by tertiles of the month's priced days (cheap / mid / high, all mid with fewer than 3),
  "Ən ucuz" marker on the minimum; icon + word + accessible name, never colour alone.
  Grid view by default, list view as a toggle; keyboard grid navigation.
- Day actions: price alert (prefilled), add to Səfərlərim (plan limit applies), partner link via
  `/go`. Non-visa-free destinations show the visa warning.
- Entry points: country page, budget-search result cards, alert detail (web and mobile).
- Data: `FlightProvider.cheapestByDay` — mock is deterministic; Travelpayouts uses the same
  single `prices_for_dates` month request and groups by departure day. Cached in Redis per
  provider, route, month and length (`SEARCH_CACHE_TTL_SECONDS`), shared provider limiter,
  `REQUEST_LIMITS.search` on page and API. No data stored, no new env vars.

## Price alerts

`/[locale]/alerts` (signed-in users; also "Track price" on every search result, which pre-fills the form). An alert is a route (origin IATA → destination country's main airport), a departure window (≤ 60 days), trip length, a target price (round trip, one person) and optionally "also notify when the price changes by X%" (drops, and rises too when "Also tell me when the price goes up" is on). Max 20 active alerts per user.

- **Worker** (`apps/worker`): a BullMQ job (`price-alerts` queue) runs every `ALERT_TICK_MINUTES` (default 15) and checks each active alert that wasn't checked in the last `ALERT_CHECK_INTERVAL_HOURS` (default 6). Each check stores a `PriceSnapshot` (also "no price" checks), updates last/lowest price, and decides whether to notify (`evaluateAlert` in `packages/core`):
  - price ≤ target, or price fell ≥ X% vs the last notified price (before the first notification: vs the first recorded price);
  - price rose ≥ X% vs the same reference, if the alert has `notifyRise` (e.g. "Bakı → İstanbul: qiymət 15% qalxdı — 517,50 ₼ (+67,50 ₼)");
  - a target hit is never repeated for the same or a higher price; at most one message per 12 h;
  - alerts whose departure window has passed are switched off.
- **Notifications** go through `Notifier` adapters, tried in order Telegram → web push → email with fallback to the next channel. Messages are in the user's language. Only channels the user has connected can be chosen on an alert. See [Notifications](#notifications).
- **Alert page** `/[locale]/alerts/[id]`: current / target / lowest price, last notification, an interactive price-history chart (crosshair tooltip on hover/touch and with ← → keys, target as a dashed reference line, gaps for checks without a price), a text summary, and the full table of checks. Pause/resume and delete. Alerts are only visible to their owner (404 for anyone else) and are deleted with the account.
- Right after an alert is created the first price is fetched (no notification), so the chart is never empty.
- **Currency**: users pick AZN (default), USD or EUR in their profile. Alerts keep prices in USD (the flight search currency); messages, the alert pages and the mobile API convert them with `CurrencyRateProvider` (`CURRENCY_RATES=cbar` for the Central Bank of Azerbaijan daily rates from `www.cbar.az`, cached 6 h; mock fixed rates otherwise, also used if CBAR is down). The target price is typed in the user's currency and stored in USD, so changing the currency never changes an alert. Messages show the move as "Was 450 ₼, now 382 ₼ (−68 ₼)".

### When to buy (Bilet alma vaxtı)

An estimate from our own `PriceSnapshot` history only — no ML, no external forecast, no extra provider calls. `buyAdvice()` in `packages/core/src/alerts/buy-advice.ts` is a pure rule engine with exported constants (unit-tested):

- **Window** (`ADVICE_WINDOW`): the newest 30 checks within the last 30 days, in the alert's own currency. Cards, the alert and trip pages, `/api/v1` and the worker all use it, so they show the same state.
- **States**: `unknown` "Məlumat azdır" (fewer than 5 prices or under 48 h of history; "Hələ qiymət tapılmayıb" with no price at all), `buy` "İndi al" (≥ 10 % below the usual price = median of earlier checks; the lowest of the window; ≤ 14 days to go and ≤ +5 %; or the route rule within 21 days and ≤ +10 %), `wait` "Gözlə" (more than 21 days to go and ≥ +10 %, or the last 3 checks falling vs the 3 before), otherwise `normal` "Adi qiymət". No advice once the departure has passed.
- **Reasons**: 1–3 codes with numbers (`belowUsual`, `lowestSeen`, `nearDeparture`, `routeRises`, `aboveUsual`, `falling`, `rising`, `daysLeft`, `nearUsual`, `fewChecks`, `noPrices`), worded in az/en/ru/tr by `packages/i18n/src/buy-advice.ts`. Every label carries the disclaimer "Təxmindir … zəmanət deyil" and "{n} yoxlama əsasında".
- **Route rule** (`routeLateRise`): prices of every alert on the same origin → destination in the last 365 days (prices and dates only, never who watches them). Used only when both the late bucket (≤ 14 days before departure) and the early bucket (30–90 days) have ≥ 20 checks from ≥ 5 departure dates and the late median is ≥ 10 % higher; cached 24 h in Redis (`buyadv:route:{origin}:{destination}:{currency}`), any failure reads as "no claim".
- **Where**: deal cards on `/alerts` and the mobile Prices tab (badge + first reason), the alert page (panel above the chart, "Necə hesablayırıq?"), the trip page flight card while "Bilet alınıb" is off, mobile alert and trip screens. Badges are icon + word, never colour only.
- **One-time message** "İndi almaq vaxtı olanda xəbər ver": free on every plan, **off by default** (`PriceAlert.notifyBuyAdvice`, `Trip.remindBuyAdvice` copied to the hidden trip watch). The worker stores the last state (`buyAdviceState`) after each check and sends once when it turns to `buy` (`shouldNotifyBuyAdvice`), via the alert's channels with the usual fallback and 12 h cooldown; when the price alert fires in the same check, one message carries both. `buyAdviceNotifiedAt` blocks further buy messages until the trip's route or dates change. Trip price updates (every 3/4 days) get one extra line with the current advice.
- **API**: `buyAdvice: { state, reasons: [{code, params}], points, lastCheckedAt, percentVsUsual, daysToDeparture, display } | null` on `GET /api/v1/alerts`, `/alerts/:id` and `/trips/:id`; `PATCH /api/v1/alerts/:id { notifyBuyAdvice }`, `PATCH /api/v1/trips/:id { remindBuyAdvice }` (no Premium check). The new fields are in the data export and are deleted with the alert, trip and account.

## Notifications

Users connect channels in **Profile → Notifications** (`/[locale]/profile#notifications`), which also has a "Send test notification" button that uses the same channel order as real alerts.

- **Telegram** (`TELEGRAM_BOT_TOKEN` + `TELEGRAM_BOT_USERNAME`): "Connect Telegram" creates a one-time link token (random, stored only as a SHA-256 hash, valid 15 minutes, single use) and opens `https://t.me/<bot>?start=<token>`. The bot links the chat when the user presses Start; `/stop` unlinks; group chats are ignored. Updates arrive by long polling in the worker (default) or via the webhook `POST /api/telegram/webhook` (`TELEGRAM_UPDATES=webhook`, protected by `TELEGRAM_WEBHOOK_SECRET` — register it with `setWebhook(..., secret_token=...)`).
- **Web push** (`NEXT_PUBLIC_VAPID_PUBLIC_KEY` + `VAPID_PRIVATE_KEY` + `VAPID_SUBJECT`): standard Web Push with VAPID keys (Chrome delivers through FCM; the old FCM server-key API is shut down, so no Firebase project is needed). Generate keys once with `pnpm --filter @travelapp/core exec web-push generate-vapid-keys`. Service worker: `apps/web/public/sw.js`. Several devices per user; subscriptions the push service reports as gone (404/410) are deleted automatically. On iPhone, push works only after "Add to Home Screen" (the UI explains this).
- **Email** (`RESEND_API_KEY` + `EMAIL_FROM`), otherwise the console mock (prints the subject only, no personal data).

Notifier code is server-only and imported from `@travelapp/core/notify` (it pulls in Node-only dependencies); the main `@travelapp/core` entry stays safe for client components.

## Səfərlərim (my trips)

Signed-in users save trips at `/[locale]/trips` (header link and the phone "More" sheet on web; Profile → Səfərlərim in the app): from a weekend trip card, the budget calculator ("Save as trip") or the form at `/trips/new`. Each trip has its own private page `/trips/[id]` (404 for anyone else): countdown, flight and hotel partner links via `/go` (`AFFILIATE_HOSTS` only) with the price when saved, "Flight bought" / "Hotel booked" switches, visa badge and warning with the user's checklist ticks, eSIM offers, a live budget estimate and encrypted notes (≤ 1 000 characters, never shown in lists or messages).

- **Limits** (`Entitlements.maxUpcomingTrips`): free **3** upcoming trips at a time, Premium **30**. "Upcoming" = the last day is today or later; past trips do not count and stay visible.
- **Reminders** (worker `system` queue, job `trip-reminders`, hourly; sends from **09:00 Asia/Baku**, days are counted in that time zone). One switch per type on the trip page:
  - departure: 7 days and 1 day before (on by default);
  - price update every **3 or 4 days** (user choice, default 3) while "Flight bought" is off: rose / fell / unchanged since the last update with amount and % in the user's currency, plus the current round-trip price per person; the first update gives the current price only. It uses a hidden `PriceAlert` (`tripId` set) kept in step with the trip (route, dates; paused at once when the flight is bought, the switch is off or the trip starts; deleted with the trip) and its `PriceSnapshot` history. Trip watches are not on `/alerts`, do not count toward the alert limit and are not checked by the regular alert job;
  - checklist incomplete: 14 and 3 days before, only when the destination has a checklist for the user's passport and required items are unticked (on);
  - hotel not booked: 14 days before while "Hotel booked" is off (off by default).

  A step whose day was missed (worker down) is sent later within its window; steps that had already passed when the trip was saved are skipped. Nothing is sent for trips that have started. Each (trip, type, step) is written to `TripReminderLog` before sending, so a second run or a parallel worker never repeats it; undelivered messages are logged, not retried. Messages (`trips.notify.*`, 4 languages) contain only the country, days, document count and prices, and link to `/<locale>/trips/<id>`; channels Telegram → web push / phone push → email, a phone push tap opens the trip screen.

- **API** (bearer token): `GET /api/v1/trips` (upcoming, past, usage), `POST /api/v1/trips` (201; 200 `existing: true` for the same destination and dates; 403 `trip_limit`), `GET /api/v1/trips/[id]` (detail with visa, checklist ticks, eSIM, estimate), `PATCH /api/v1/trips/[id]` (trip fields, switches, `priceEveryDays` 3 | 4, notes), `DELETE /api/v1/trips/[id]` (204). Writes share `REQUEST_LIMITS.trips`.
- **Privacy**: trips, their price watches and reminder log are in the data export (notes decrypted) and are deleted with the account.

<a id="deploy-schema-step"></a>**Deploy (Neon / `db:deploy`)**: this feature adds a unique index (`PriceAlert.tripId`), on which `prisma db push` stops with a data-loss warning. `db:deploy` then applies the schema diff itself, in one transaction, only if every statement that could lose data (dropped tables or columns, type changes) touches an empty table — here the old, unused `Trip` table; otherwise it stops and changes nothing. `--accept-data-loss` is never used. If it stops, take a backup and apply `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` by hand (`npx prisma db execute --file …`) from `packages/db`, with `DATABASE_URL` set to the direct (unpooled) connection.

## Trip expenses (who owes whom)

Every trip (`/[locale]/trips/[id]/expenses`) and buddy plan (`/[locale]/buddy/plans/[id]/expenses`) can have one shared expense list: the owner starts it (trip currency AZN, USD, EUR, GEL or TRY, locked after the first expense), adds friends who are not in the app by name, and invites members with a link (`/expenses/join/<token>`, signed-in users only) or an 8-character code (`/expenses/join`); accepted buddy-plan members join with one tap. Members add expenses (equal or exact split, category, date, optional note), and everyone sees the same "Kim kimə borcludur" on web and in the app (Profile → Səfərlərim, "Paylaşılan xərclər").

- **Maths** (`packages/core/src/expenses`): amounts in minor units; equal splits put the remainder cents on the first participants; foreign-currency expenses are converted once when saved with the stored rate (`rateMicros`, `rateDate`, `rateSource` from `CurrencyRateProvider`: CBAR with `CURRENCY_RATES=cbar`, otherwise the mock, shown as "test məzənnəsi"); no rate → the expense is refused, never 1:1. Balances count confirmed settle-ups only; `minimalTransfers` is exact (fewest transfers) up to 12 people and greedy above.
- **Settling up**: "Ödədim" waits until the receiver taps "Aldım" (or "Almamışam"); "Aldım" by the receiver and "Ödənildi" by the owner are confirmed at once; the receiver or the owner can undo. **The app never moves money** and never asks for card or bank details (a note that looks like a card number or IBAN gets a warning).
- **Who can do what**: the owner edits everything, invites, removes people and changes the currency; a member edits the expenses they paid (or created for a plain name); removed members with a non-zero balance and members of a closed plan are read-only; 60 days after the trip ends the list is read-only for everyone. Non-members get 404.
- **Limits** (`Entitlements`): free **6** people and **60** expenses per list, Premium **12** / **300** (the owner's plan). Invites: 1 / 7 / 14 days, up to 11 uses, stored as SHA-256 hashes; every unusable invite answers the same `invite_invalid`; previews and joins `REQUEST_LIMITS.expenseJoin` (10 / 10 min, user and IP), writes `REQUEST_LIMITS.expenses`.
- **Notifications** (worker, every minute in `visa-tick`): `ExpenseNotice` rows written with each change are sent once over the usual channels; expense notices to one member are merged for 10 minutes ("3 yeni xərc"); nothing goes to the author, muted, removed or deleted members, and no message contains a note.
- **API** (bearer token): `GET/POST /api/v1/ledgers` (`?tripId`, `?planId`, `?shared=1`), `GET/PATCH /api/v1/ledgers/[id]`, `…/expenses[/id]`, `…/participants[/id]`, `PATCH …/participants/me`, `POST …/leave`, `POST …/join`, `POST …/settlements`, `POST …/settlements/[id]/confirm|decline`, `DELETE …/settlements/[id]`, `GET/POST …/invites`, `DELETE …/invites/[id]`, `POST /api/v1/expense-invites/preview|accept`. 401 / 404 / 403 (`expense_limit`, `participant_limit`, `read_only`, `not_allowed`) / 410 `invite_invalid` / 429. Members are identified by participant id and display name only — never e-mail, phone or user id.
- **Privacy**: plain names and notes are field-encrypted; lists are in the data export; deleting an account removes the lists the user owns, and in other people's lists the user becomes "Silinmiş istifadəçi" (their notes erased, amounts kept so balances stay right).

## Offline trip pack (mobile)

On a trip screen in the app, **"Oflayn saxla"** stores a read-only copy of the trip on the phone, so it opens abroad without data. Free for every plan (packs are bounded by the upcoming-trip limit). Mobile only; the website stays online-only and its offline page points to the app.

- **Contents** (`packages/core/src/trips/offline-pack.ts`, `buildOfflinePack` + strict `offlinePackSchema`, version 1): trip dates, nights, travellers, saved flight / hotel text and "bought / booked", partner links (open only online), visa type, max stay, notes, alternative entry, checklist items with the user's ticks, official links (rule source, e-visa, checklist source, appointment page), country basics (currency, one stored rate with source and date — none when the currencies match or the table has no rate — plug, language, tips), budget estimate, expense **balances and suggested transfers by display name only** (no expense rows, notes, e-mails or ids), trip notes. Never visa verification dates, offers, buy advice, bookings or emergency numbers. Built in the UI language; packs over 64 KB are refused (`pack_too_large`), never trimmed.
- **API**: `GET /api/v1/trips/[id]/offline-pack?locale=` (bearer, `Cache-Control: no-store`): 401 / 404 (another user's or missing trip) / 409 `trip_ended` / 413 `pack_too_large` / 429 (`REQUEST_LIMITS.offlinePack`, 30 per 10 min). `GET /api/v1/me` adds `offlineKey` (SHA-256 of the user id). The server stores nothing new.
- **On the phone** (`apps/mobile/src/offline-pack.ts`, `offline-store.ts`): `expo-secure-store` only (Keychain / Keystore, `WHEN_UNLOCKED_THIS_DEVICE_ONLY`), split into 1 800-character chunks under `offlinePack.<tripId>.<generation>.<n>` with an index `offlinePack.index`; a save writes a new set, swaps the index, then deletes the old chunks. Hidden on web builds.
- **Refresh** (silent; a failure keeps the old pack and time): opening the trip screen (at most every 15 min), app start and return to the foreground (packs older than 6 h, at most 5, one after another), after edits on the trip screen. A 404 removes the pack ("Səfər silinib…"), a 401 wipes all packs.
- **Offline start**: when `config` or `me` fail with a network error, the app does not look signed out — a banner says there is no internet, Səfərlərim lists "Oflayn səfərlərim", Explore and Profile show a card, and the pack screen (`app/trips/offline/[id].tsx`) shows everything read-only with "Son yenilənmə" (stale notice after **72 h**), a device-computed countdown and links that say "Açmaq üçün internet lazımdır".
- **Removal**: sign-out, in-app account deletion, deleting the trip in the app, a 404 / 401 on refresh, another account signing in on the phone (key mismatch → all wiped), an online start that ends signed out, **7 days after the trip ends** (app start), or "Oflayn paketi sil".
- **Later**: offline checklist ticks with a sync queue, offline expenses, web offline pages, biometric lock.

## Passport validity (Pasport müddəti)

Users may add **only the expiry date** of their passport (web profile + app Profile; never the number). The app then shows where that passport is no longer enough because of a destination's validity rule ("valid 3 months after you leave", "6 months after arrival").

- **Storage**: `Passport.expiresOn` is AES-GCM encrypted (`FIELD_ENCRYPTION_KEY`, `"YYYY-MM-DD"`); there is **no plaintext month or schedule column**. `expirySetAt` and `remindExpiry` (default on) sit next to it. Profile saves (web action and `PATCH /api/v1/me`) **update the passport row in place** (`passportRepo.savePrimaryPassport`), so the date survives ordinary saves; changing the passport country clears the date and its reminder logs. In the export (decrypted) and removed with the account.
- **Rules** (`PassportValidityRule`: passport country, destination, basis `arrival | departure`, extra months 0–12, blank pages (text only), ID card accepted, admin-only review note, source URL, `lastVerifiedAt`, `verifiedBy`): admin CRUD at `/[locale]/admin/passport-rules` (drafts first, then stale-first, 30-day "needs review" in admin only, "Təsdiqlə" verifies under the admin's name). The seed adds **33 drafts** for the AZ passport from texts already in the repo (29 Schengen states: departure + 3, 2 pages, EU Visa Code; GB: whole stay, GOV.UK; AE / CN / EC: 6 months, basis to confirm) with `verifiedBy = "seed-draft"` — **hidden from users until an admin verifies each one**. Countries without a verified rule never show "OK": they say "check the official site"; only the fact "your passport expires before the trip ends" is shown for them.
- **Logic** (`packages/core/src/passport/validity.ts`, pure, Asia/Baku days): `checkTrip` (no_expiry / expired / ends_during_trip / no_rule / fails / tight ≤ 30 days / ok), `checkCountry` (latest arrival or departure day; blocked / soon ≤ 90 days / ok), clamped month arithmetic at month ends and leap years, `duePassportReminder`.
- **Where**: Pasportum page `/[locale]/passport` (noindex, not in the sitemap; app: Profile → Pasport müddəti), banner + "Pasport" chip on the home list / Explore, "Pasport tələbi" block on country pages, chip on Səfərlərim rows and a card on trip pages.
- **Reminders** (worker `passport-reminders`, hourly, from 09:00 Asia/Baku): 9, 6 and 3 months before expiry, once each (`PassportReminderLog`, claimed before sending), steps that had passed when the date was entered are skipped, a missed step is sent late only until the next step's day; Telegram → push → email. Dates are decrypted in memory in batches of 500 and never logged.
- **API** (bearer): `GET /api/v1/me` → `passport { countryCode, expiresOn, remindExpiry }`; `PATCH /api/v1/me` accepts `passportExpiresOn` (`"YYYY-MM-DD"` | `null`) and `remindPassportExpiry` (400 `fields: ["passportExpiresOn"]`); `GET /api/v1/passport-check` (401 signed out); `GET /api/v1/countries/[slug]` adds `passportRule` (verified only, never verification data) and `passportCheck`; trip rows and details add `passportCheck`.
- Free for everyone. The offline trip pack is unchanged (pack version 1).

## Holiday calendar (Bayram təqvimi)

Official Azerbaijani rest spans (Labour Code art. 105 + Cabinet of Ministers decisions), public at `/[locale]/holidays` and `/[locale]/holidays/[id]` (SSR, sitemap, hreflang, BreadcrumbList), with the cheapest flight + hotel trips for each span of ≥ 3 rest days for signed-in users. Spec: `docs/specs/2026-12-28-holiday-calendar.md`.

- **Data** (`HolidayPeriod`: kind, year, lunar, names az/en/ru/tr, holiday / transferred rest / working-Saturday dates, computed `restStart`–`restEnd`, source URLs, `status draft | published`, `verifiedAt`, `verifiedById`, `publishedAt`, `spanChangedAt`, `needsReviewAt`): entered and published by an admin at `/[locale]/admin/holidays` (live preview of the computed span, Təsdiqlə + publish needs names in 4 languages, an allowlisted https official source and no overlap). Nothing computes a holiday date. The seed adds the **2027 drafts** (`packages/db/src/fixtures/holiday-drafts-2027.ts`, `verifiedBy = "draft-agent"`, hidden until an admin publishes them) drafted from president.az / nk.gov.az (Labour Code art. 105, Cabinet decision No. 418 of 16 Dec 2026 for Ramazan / Novruz / Qurban); the 2027 day-transfer decision was not published yet, so no transferred days are entered.
- **Deals** (core `searchHolidayTrips` / `pickHolidayTrips`): depart on the first rest day, return on the last, 1 traveller, every visa type grouped as Vizasız / e-Viza və gəlişdə viza / Viza tələb olunur (chips, `?visa=`); one Redis result per origin / passport / currency / period / span (`holiday:…`, `SEARCH_CACHE_TTL_SECONDS`) serves every chip. Visa-required cards carry a warning, the visa guide link and a lead-time line from `VisaRule.typicalProcessingDays` (admin-entered) or our own buffer `VISA_LEAD_DAYS_DEFAULT` (60, not an official figure). Weekend trips stay visa-free only.
- **Where**: home "next holiday" card (cached data only), phone "Daha çox" menu, header "Daha çox", footer, fare-calendar markers (grid, list, legend, day panel link), profile reminder switch; mobile Explore card, holiday list / detail screens, calendar markers, Profile row and switch, push tap → holiday screen.
- **Reminders** (worker `holiday-reminders`, hourly, opt-in, off by default): 8 and 6 weeks before the first rest day at 10:00 Baku, one "just announced" message when published ≥ 21 days ahead, one "dates changed" message to users who already got one; kind filter; log row first (`HolidayReminderLog`); up to 3 trips from the cached search (visa word per trip; visa-required trips failing the lead-time check are left out), or no prices when the cache has none.
- **API**: `GET /api/v1/holidays?year=`, `GET /api/v1/holidays/[id]` (public, published only), `GET /api/v1/holidays/[id]/trips?visa=all|free|easy|required` (bearer; 400 `visa_invalid`, 404 drafts, 409 `not_eligible`, 429), `GET` / `PATCH /api/v1/holiday-reminders` (400 `kind_invalid`), `holidaysEnabled` in `/config`. `HOLIDAYS_ENABLED=false` hides it all.
- The reminder switch, chosen kinds and sent-message log are in the data export and removed with the account.

## Tranzit viza yoxlaması (transit visa check)

Whether a connection needs a transit visa / ETA for the traveller's passport, free for everyone (guests too, nothing stored). Spec: `docs/specs/2026-12-31-transit-visa.md`.

- **Rules** (`TransitRule`: passport × area (SCHENGEN) / country / airport × scenario airside / landside / both, type, max hours, conditions, exempting visas / residence permits, ETA name + official apply link, valid from / until, official source URL): admin-only drafts at `/[locale]/admin/transit-rules` (filters, "Boşluqlar" tab of anonymous unknown passport × airport counts, Təsdiqlə və dərc et with an allowlisted official source). The seed adds hidden drafts from official sources only (`packages/db/src/fixtures/transit-rule-drafts.ts`; `type` null where the source did not settle it). Users see "Məlumat yoxdur, rəsmi saytı yoxlayın" until an admin publishes; "ok" needs a published transit rule or a published visa-free `VisaRule`. The old `AirportTransitRule` table was replaced (it was empty).
- **Engine** (core `checkTransit`): airside unless separate tickets, an airport change, a layover ≥ 12 h or a night layover (then landside), Schengen-internal second legs, home / destination skipped, US / CA "no airside transit", exemptions by held visas (asked per trip, country codes only, encrypted), stale / unknown handling, worst verdict across connections.
- **Where**: public checker `/[locale]/transit` (+ app screen from the Viza tab), search card badge + "…" item, booking offers + "Tranzit" section, Duffel checkout tick (re-checked in `bookAction`; unknown never blocks), trip "Hazırlıq → Tranzit" row with held-visa chips, Səfərlər chip, day-plan travel-day line, airport cards; worker reminder 14 days before departure once (`TripReminderLog` kind `transit`) when a visa / ETA is still needed.
- **API**: `POST /api/v1/transit-check` (400 `{ error: 'invalid', errors }`, 429 at 30 / 10 min per IP, 60 per user), `GET /api/v1/trips/[id]/transit`, `PATCH /api/v1/trips/[id]` `transitHeldVisas`, search options carry `transit`, `transitCheckEnabled` in `/config`. `TRANSIT_CHECK_ENABLED=false` hides it all (404s, no badges, no tick, no reminders).
- Held visas are in the data export and removed with the trip / account.

## Airport search (city names)

Every airport field (home page, search, price alerts, profile, trips, fare calendar, best time, booking, compensation, transit check; web and app) takes a city, airport, country or code: "Bakı", "Casablanca", "istanbul", "Москва", "Gürcüstan", "SAW". A city with several airports lists them all (İstanbul: IST + SAW), and the user picks one; the form still sends the 3-letter code.

- Data: `packages/core/src/airports/search-data.ts`, ~4 000 airports with an IATA code and scheduled service from [OurAirports](https://github.com/davidmegginson/ourairports-data) (public domain). Rebuild with `pnpm tsx scripts/build-airport-search.ts <airports.csv>`.
- City names in az / en / ru / tr come from the airport guide seed plus a short table in `packages/core/src/airports/search.ts`; other cities show the English name.
- API: `GET /api/v1/airports/search?q=&locale=` (public, 2+ letters, nothing stored).

## Visa application helper

- **`/[locale]/visa`** lists document checklists for the viewer's passport (signed-in users see their progress); **`/[locale]/visa/[slug]`** shows one checklist. The country page links to it when a checklist exists. Both are in the sitemap.
- Users tick documents they have ready. Only the tick is stored (`ChecklistProgress`: user, item, time) — **no document upload or storage**. Guests can tick too, but nothing is saved. Progress and ticks are deleted with the account.
- **Official appointment link** (VFS/TLS/BLS/embassy) and official waiting-list instructions per checklist. TravelApp never scrapes or automates these sites and never books appointments — the button simply opens the official page.
- Each checklist has a source link, last-verified date and verifier; after 30 days users see a warning and admins see "Needs review". A disclaimer is always shown.
- **Admin** (`/[locale]/admin/checklists`): create/edit/delete, one-click "Confirm" (verified today), stale-first list, dashboard counters. Texts are entered per language with tabs; Azerbaijani is required, empty languages fall back to English, then Azerbaijani. Items can be added, reordered and removed; edited items keep their id, so users' ticks survive rewording and reordering.
- Seed: sample checklists for Germany, Italy (Schengen C) and the UK for the Azerbaijani passport — **unverified sample data**, flagged as needing review until an admin checks them.

### Reminders & free-slot reports

TravelApp **never checks VFS/TLS/BLS or consulate sites itself**. Two features help users catch appointments instead:

- **Reminders** (`/[locale]/reminders`, also "Set a reminder" on each checklist): the user picks a destination, days of the week, a time and a time zone (e.g. weekdays 08:55, Asia/Baku). When it is due, the worker sends the admin-verified official link via the user's connected channels. Up to 10 per user; pause, resume and delete. `nextReminderRun` handles time zones and DST.
- **Free-slot reports** (on each checklist page, `#slots`): a signed-in user who saw a free slot on the official site shares the date, optional time and centre. Everyone who pressed **Watch** for that destination is notified right away with the **official link from the checklist** — never a user-supplied link (the centre field rejects links and e-mails). Other users can vote "I saw it too" / "It's gone"; a report with ≥2 "gone" votes (more than confirmations), older than 72 h or for a past date is hidden and not sent. Limits: 5 reports per user per day, one per destination per 30 min; each watcher gets at most one slot alert per 30 min; the reporter is never notified of their own report.
- **Worker:** the `visa-helper` queue ticks every minute — due reminders, then pending slot reports.
- **`AppointmentAvailabilityProvider`** (`packages/core`): an interface for an _official_ availability feed. `APPOINTMENT_PROVIDER=none` (default) means user reports only; `mock` produces demo slots labelled "Official source". Any other value is refused until there is an official API or written permission.

### AI helper (checklist questions)

- On every checklist page (`#assistant`) a signed-in user can ask a question about that destination. Suggested questions are offered as chips; Enter sends.
- **Grounded only in stored data:** the server builds a plain-text block from the admin-verified `VisaRule` and checklist (items, appointment link, waiting-list info, source URLs, verification dates) and sends only that plus the question. `verifiedBy` (often an admin e-mail) is never sent. With no stored data the model is not called at all.
- **"I don't know":** the model returns structured JSON (`status: answered | unknown`, `answer`). For `unknown`, a refusal, or an empty answer, the UI shows a fixed translated message: "I don't know — check the official site". Invalid or cut-off output is shown as "try again later", never half-rendered.
- **Always shown under an answer:** the source links (checklist source, visa rule source, official appointment page; duplicates removed) and an AI/legal disclaimer.
- **Claude API** (`@travelapp/core/assistant`, server-only): model `claude-opus-5-5` (override with `ASSISTANT_MODEL`), low effort, structured output (`output_config.format`), server-side refusal fallback (`fallbacks: "default"`), the fixed instructions marked for prompt caching. The user's question is wrapped as data and the instructions tell the model to ignore instructions inside it.
- **Privacy & limits:** the question text is sent to the model but **not stored**. Only a usage row (`AssistantQuestion`: user, destination, provider, outcome, time) is kept, for the limit of 20 questions per user per 24 h; it is deleted with the account.
- **Without a key** (`ASSISTANT_PROVIDER=mock`, the default when `ANTHROPIC_API_KEY` is empty): a demo mode quotes matching checklist items and is labelled "Demo mode" in the UI.

### Visa application guide (tourist)

Spec: `docs/specs/2026-12-25-visa-application-guide.md`. Part A (this code) is the system only: **no real guidance text is shipped yet** — every seeded record is an unpublished draft marked `DRAFT — verify`.

- **Records** (`VisaGuide`, `VisaGuideStep`, `VisaGuideMistake`, `VisaFee`, `VisaFormGuide`, `VisaFormField`): one shared Schengen guide (`CountryGroup` `SCHENGEN`, 29 members) + 29 country guides + US + UK, and one field-by-field guide per official form (`schengen_c`, `us_ds160`, `uk_visitor`). Each has draft/published status, `sourceUrl`, `lastVerifiedAt`, `verifiedBy` and texts in az/en/ru/tr. `VisaChecklist` gained `visaKind` (default `tourist`) and an optional `groupCode` (shared Schengen document list).
- **Published snapshot:** users, `/api/v1` and the AI helper only ever read the `published` JSON snapshot. Saving in the admin editor changes the working copy and sets the record to draft; users keep the last published text until an admin publishes again. Every Schengen state shows the one shared Schengen guide (owner decision, 26 Dec 2026: the documents are the same for all members); per-country records are optional admin-only extras, never shown to users and kept outside the review queue (collapsed "optional" section in _Visa guides_).
- **Publishing** (`canPublish`): all 4 languages filled, no `DRAFT` marker, allowed official source, a real admin (not the seed verifier), "checked against the official source" ticked, and form sample values that do not look like real data (e-mail only `example.com`, nothing passport-number-like, phone only `+994 00…`).
- **Admin:** _Visa guides_ (tabs, status / review / on-the-site pills, review queue first), editor with 4 language tabs and missing counts, source-change panel with old/new excerpt, publish / re-verify / take off the site; _Visa forms_ (same for form fields); _Guide sources_ (allowlisted hosts, watched pages, last run).
- **Source watcher** (worker job `guide-source-check`, every `GUIDE_SOURCE_CHECK_DAYS` = 7): GOV.UK pages via the Content API (`https://www.gov.uk/api/content/<path>`), other pages by SHA-256 of the readable text. Only built-in (gov.uk, travel.state.gov, home-affairs.ec.europa.eu, eur-lex.europa.eu) and admin-allowlisted ministry hosts; VFS, TLScontact, BLS, CEAC, usvisa-info, UKVI apply, France-Visas, VIDEX and booking paths are always refused. robots.txt respected (cached 24 h), one request per page per run, conditional GET, no redirects followed, generic User-Agent `TravelApp-guide-check/1.0`. A change or 3 failures in a row flag the record for review and notify the admins once per run — nothing is ever published automatically. Tests use `MockGuideSourceFetcher`.
- **User pages:** `/[locale]/visa/[slug]` gets the disclaimer, application tracker, shared + country documents, steps, form card, common mistakes, fees, "On this page" index; `/[locale]/visa/[slug]/form` lists the form fields (search, section index, expand/collapse, sample values of a fictional person in a "NÜMUNƏ — uydurma şəxs" box, no copy button). Without a published guide: checklist + official links only ("being prepared").
- **Tracker** (`VisaApplication`): up to 10 active applications per user (every plan); steps documents → appointment (official link only) → applied → decision; the appointment **date only** is stored. "Appointment tomorrow" notice at 09:00 Baku (worker `visa-application-reminders`, once via `VisaApplicationReminderLog`); weekly "check appointments" uses the existing Reminder system. Included in the data export, removed with the account.
- **API:** `GET /api/v1/visa/[slug]/guide?kind=tourist`, `GET/POST /api/v1/visa-applications`, `PATCH/DELETE /api/v1/visa-applications/[id]`. Mobile: `app/visa/[slug]` (accordions, tracker, reminder switch) and `app/visa/[slug]/form`.
- **Part B drafts (25 Dec 2026):** `packages/db/src/fixtures/visa-guide-drafts.ts` holds texts drafted from GOV.UK, the Commission's home-affairs page and the Visa Code on EUR-Lex (UK Standard Visitor, shared Schengen + its form). `seedGuideDrafts` writes them as unpublished drafts (`verifiedBy` `draft:agent`) only over untouched skeletons, idempotently; admin edits are never overwritten. Every step, mistake, fee, document and form field stores its own `sourceUrl` (watched like the record source). Guide **documents** are admin-only drafts for now (users keep seeing the checklist). US (travel.state.gov blocked) is `DRAFT — needs admin input`.
- **Per-country Schengen drafts (26 Dec 2026):** read from the owner-approved national ministry hosts (`NATIONAL_SOURCE_HOSTS`), which the seed adds to the admin allowlist (`GuideSourceHost`, added by `seed:national-sources`) so the 7-day watcher checks them. Estonia, Finland and Slovenia are drafted; Belgium, Italy and Spain are partial; the rest could not be read (robots.txt, bot checks, 403/503, moved pages) and say why in their `DRAFT — needs admin input` text. Where Azerbaijani residents apply is admin input everywhere (no page read names the Baku office). France needs another official source (France-Visas is never read). The earlier per-country placeholder is upgraded by the seed only while nobody edited it.
- **Owner content (26 Dec 2026):** the owner's plain-language text is merged into the UK and shared Schengen drafts. Guide documents have a `kind`: `official` (from the Visa Code / GOV.UK, with its `sourceUrl`) or `practical` (owner advice, `sourceUrl` null), shown under "Rəsmi tələb olunan sənədlər" and "Praktik məsləhətlər" on web and mobile. Steps, documents and form fields store an admin-only `verifiedBy` (`owner:2026-12-26` for the owner's wording; never in the snapshot). The UK guide is the A–Z flow (24 steps) and the `uk_visitor` form guide lists each online form page with its English title; legal and history questions always say "answer truthfully; if it does not apply, choose NO". Differences from GOV.UK are in admin-only fee notes. The UK and Schengen guides and forms pass `canPublish` once an admin verifies them; nothing is published by the seed.
- **Dev sample:** `GUIDE_DEV_SAMPLE=1 pnpm db:seed` publishes one fictional France guide + form labelled "[NÜMUNƏ — yoxlanmamış]" for trying the pages; it is hidden whenever `NODE_ENV=production` (except on the local `scripts/test-server.sh`, which sets `GUIDE_SHOW_ILLUSTRATIVE=1`; ignored on Vercel production) and removed by a seed without the flag. The db tests reseed without it, so seed again before `pnpm smoke`.
- **Schema sync:** the new unique keys on `VisaChecklist` make `prisma db push` ask for confirmation; use `pnpm --filter @travelapp/db db:deploy` (the safe additive path), never `--accept-data-loss`.

## Providers (adapters)

| Interface                                 | Implementations                                                                                                                                                                          | Select with                                                                                                                                |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `VisaDataProvider` (`packages/core`)      | `DbVisaDataProvider` (default), `MockVisaDataProvider` (seed fixtures), `SherpaVisaDataProvider` (stub)                                                                                  | `VISA_DATA_PROVIDER=db\|mock\|sherpa`                                                                                                      |
| `FlightProvider` (`packages/core`)        | `MockFlightProvider` (default, deterministic prices), `TravelpayoutsFlightProvider` (Data API `prices_for_dates`, needs `TRAVELPAYOUTS_TOKEN`)                                           | `FLIGHT_PROVIDER=mock\|travelpayouts`                                                                                                      |
| `Notifier` (`packages/core`)              | `TelegramNotifier`, `WebPushNotifier`, `ResendEmailNotifier`, `ConsoleNotifier` (mock) — tried in this order                                                                             | keys set in `.env` (see Notifications)                                                                                                     |
| `AppointmentAvailabilityProvider`         | none (default: user reports only), `MockAppointmentAvailabilityProvider` — real sources only via an official API / written permission                                                    | `APPOINTMENT_PROVIDER=none\|mock`                                                                                                          |
| `VisaAssistant` (`packages/core`)         | `ClaudeVisaAssistant` (Claude API, grounded), `MockVisaAssistant` (demo keyword match)                                                                                                   | `ASSISTANT_PROVIDER=mock\|claude`                                                                                                          |
| `HotelProvider` (`packages/core`)         | `MockHotelProvider` (default), `TravelpayoutsHotelProvider` (stub: endpoint to be confirmed with the partner account)                                                                    | `HOTEL_PROVIDER=mock\|travelpayouts`                                                                                                       |
| `PaymentProvider` (`packages/core`)       | `MockPaymentProvider` (test checkout page), `StripePaymentProvider` (Checkout + signed webhooks), `AznPaymentProvider` (stub)                                                            | `PAYMENT_PROVIDERS=mock,stripe,azn`                                                                                                        |
| `BookingProvider` (`packages/core`)       | `MockBookingProvider` (deterministic test offers), `DuffelBookingProvider` (Flights API v2, test tokens only)                                                                            | `BOOKING_PROVIDER=mock\|duffel\|off`                                                                                                       |
| `FlightStatusProvider` (`packages/core`)  | `MockFlightStatusProvider` (default; scripted ZZ1–ZZ8 scenarios), `AeroDataBoxFlightStatusProvider` (RapidAPI / API.Market, **not yet tested against the real API**)                     | `FLIGHT_STATUS_PROVIDER=mock\|aerodatabox`, `FLIGHT_STATUS_API_KEY`, `FLIGHT_STATUS_API_HOST`                                              |
| `BookingChangeProvider` (`packages/core`) | `MockBookingChangeProvider` (`MOCK_BOOKING_CHANGE`), `DuffelBookingChangeProvider` (`/air/airline_initiated_changes?order_id=`) + signed webhook `/api/webhooks/duffel`                  | follows `BOOKING_PROVIDER`; `DUFFEL_WEBHOOK_SECRET`                                                                                        |
| `InsuranceProvider` (`packages/core`)     | several at once: `MockLocalInsuranceProvider` ("Test Sığorta A/B"), `MockInternationalInsuranceProvider` ("Test Insurance C/D"); one adapter per signed insurer                          | `INSURANCE_PROVIDERS=mock-local,mock-international`                                                                                        |
| `TourProvider` (`packages/core`)          | `MockTourProvider` (default), `TravelpayoutsTourProvider` (stub)                                                                                                                         | `TOURS_PROVIDER=mock\|travelpayouts`                                                                                                       |
| `TransitRoutesProvider` (`packages/core`) | **off by default** (free only); `MockTransitRoutesProvider` (dev / smoke), `GoogleRoutesProvider` (paid Routes API computeRoutes, field masks, 1 h Redis cache, daily cap; never stored) | `TRANSIT_ROUTES_PROVIDER=off\|google\|mock` (empty = off), `GOOGLE_MAPS_API_KEY`, `GOOGLE_ROUTES_CACHE_SECONDS`, `GOOGLE_ROUTES_DAILY_CAP` |
| Google Maps Embed map (web)               | click-to-load directions map (transit) on airport pages and trip airport cards; free Maps Embed API, browser key (HTTP-referrer + API restricted); no key → link only                    | `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY`                                                                                                        |

Visa data implementations pass the same contract test (`@travelapp/core/testing`). The Travelpayouts flight adapter is tested against mocked HTTP responses (token sent in a header, never in the URL). Travelpayouts prices are cached prices from recent user searches: indicative, not bookable quotes — the UI says so.

### Automatic visa refresh

The worker re-checks every passport's visa rules every `VISA_REFRESH_DAYS` days (default 15) through an official
partner API chosen with `VISA_REFRESH_SOURCE`:

- `sherpa` (default): sherpa° Requirements API, `POST /v3/trips?include=procedure`, one tourism trip per destination
  (`SHERPA_API_KEY`, optional `SHERPA_API_URL` for the sandbox). Only government source links are stored.
- `evisas`: evisas.io Partner API, `POST /v1/visa-options` (`EVISAS_API_URL`, `EVISAS_API_KEY`).

Web pages are never crawled (evisas.io's terms forbid it), and VFS, TLScontact, BLS or consulate sites are never read.
Without a key each run fails with "source not configured", admins are told, and no rule changes.

- Rules imported automatically (`verifiedBy` starts with `Import:` / `Auto:`) are updated or re-confirmed.
- Rules an admin entered are never overwritten: a difference opens a **conflict** item instead.
- A country missing from the source, or a source failure / suspiciously short list, opens a review item.
- Admins (`ADMIN_EMAILS` and users with role ADMIN) get a notice via Telegram / push / email with a link to
  **Admin → Visa review** (`/[locale]/admin/visa-review`), where they enter data by hand, open the rule or mark the item checked.
- Saving a rule for that country closes its open items.

## Languages (i18n)

UI languages: **az** (default), en, ru, tr — all strings live in `packages/i18n/src/messages/*.json`.

- URLs are always prefixed: `/az`, `/en/profile` … `/` redirects by the `locale` cookie, then `Accept-Language`.
- Switching language keeps you on the same page; the choice is remembered.
- Plurals use CLDR rules (`plural()`), e.g. ru «До 1 дня / До 5 дней». Plural messages are objects: `{ "one": "...", "few": "...", "many": "...", "other": "..." }`.
- Dates, money, relative days and country names use `Intl` (`formatDate`, `formatMoney`, `formatDaysAgo`, `regionName`).
- Guards: tests fail if a locale misses a key, a placeholder or a plural form; ESLint (`react/jsx-no-literals`) fails on hard-coded JSX text.
- SEO: `hreflang` + `x-default` alternates, localized Open Graph, `sitemap.xml`, `robots.txt` (private pages are `noindex`). Set `NEXT_PUBLIC_SITE_URL` in production.

**Adding a string:** add the key to all 4 JSON files → use `t.section.key` in the component → `pnpm test`.

## Authentication

Passwordless sign-in via Supabase Auth: email magic link, Google and phone OTP.
The sign-in page reads `/auth/v1/settings` and **only shows methods enabled in your Supabase project**.

| Mode       | When                                                                                             | Notes                                                         |
| ---------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `supabase` | `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or legacy `…_ANON_KEY`) set | Real auth. Session cookies refreshed in `src/proxy.ts`.       |
| `dev`      | No Supabase keys, or `AUTH_PROVIDER=dev`                                                         | Local-only email login, no email sent. Refused in production. |

Supabase dashboard checklist:

- **Authentication → URL Configuration**: Site URL `http://localhost:3000`, add redirect URL `http://localhost:3000/auth/callback` (plus your production domain later).
- **Google**: enable provider + Google OAuth client ID/secret.
- **Phone**: enable provider + SMS provider (Twilio etc.).
- **Account deletion**: app data is always deleted; the Supabase auth record is deleted too when `SUPABASE_SERVICE_ROLE_KEY` is set (server only).

Profile (`/[locale]/profile`): passport country (country code only, never a number), home airport (IATA), name, UI language, delete account.

## Admin panel

`/[locale]/admin` — visa rules and country guides (create, edit, delete, "confirm verified today").

- **Access:** set `ADMIN_EMAILS=you@example.com,other@example.com`. Those users become `ADMIN` on their next sign-in. Everyone else gets a 404. Every server action re-checks the role.
- Removing an email from `ADMIN_EMAILS` does **not** demote an existing admin — change `User.role` in the DB (`pnpm --filter @travelapp/db db:studio`).
- Every record requires an official `https` source URL, a verification date (not in the future) and "verified by".
- Records older than 30 days are highlighted and listed first; the dashboard shows how many need review.

## Architecture

```mermaid
flowchart LR
  subgraph apps
    web[apps/web<br/>Next.js App Router · Tailwind · PWA]
    worker[apps/worker<br/>BullMQ]
    mobile[apps/mobile<br/>Expo · React Native]
  end
  subgraph packages
    core[packages/core<br/>domain logic · adapters]
    db[packages/db<br/>Prisma 7]
    i18n[packages/i18n<br/>az · en · ru · tr]
  end
  web --> core & db & i18n
  mobile -->|/api/v1 · bearer token| web
  mobile --> i18n
  worker --> core
  db --> core
  db --> PG[(PostgreSQL)]
  worker --> R[(Redis)]
  web -->|search cache| R
  web -->|FlightProvider / HotelProvider| TP[Travelpayouts · mock]
  web -->|/go redirect + AffiliateClick| Partner[Partner sites]
  web -->|checklist Q&A · stored data only| Claude[Claude API · mock]
  worker -->|price-alerts job · PriceSnapshot| PG
  worker -->|visa-helper job · reminders + slot reports| PG
  worker -->|ClaimMailer · signed claims| Airlines[Airline claims inboxes]
  worker -->|FlightProvider| TP
  worker -->|Notifier: Telegram → web push → email| Users((Users))
  worker -->|getUpdates · /start linking| TG[Telegram Bot API]
  TG -.->|webhook mode| web
```

## Flight delay compensation (check)

`/[locale]/compensation` checks a disrupted flight against EU 261/2004, UK261 and Türkiye SHY-YOLCU with a deterministic rule engine (`packages/core/src/compensation`, server-only subpath `@travelapp/core/compensation`). AI never decides eligibility.

- Scope: EU/EEA/CH departures (any airline) and arrivals on EU carriers; UK departures and arrivals on UK/EU carriers; Türkiye departures and arrivals on Turkish carriers.
- Amounts: EU €250/€400/€600, UK £220/£350/£520 by great-circle distance; long-haul 3–4 h delays and close reroutes are halved. Türkiye: €100 domestic, €250/€400/€600 international for cancellation and denied boarding; delays give care/refund rights but no cash.
- Extraordinary circumstances (weather, ATC, security) → no compensation; technical faults and airline staff strikes are not extraordinary.
- `FlightStatusProvider` (mock by default) fills the arrival delay when the user leaves it empty.
  The same adapter feeds live flight alerts (`docs/specs/2026-12-31-flight-alerts.md`): worker job
  `flight-status` every 5 min polls due flights from 24 h before departure (6 h → 1 h → 20 min
  steps, 45 min while airborne, stop after arrival), ≤ `FLIGHT_STATUS_DAILY_CAP` calls per UTC day
  (default 300), 10-min Redis cache per flight, `FLIGHT_STATUS_MIN_INTERVAL_MS` between calls;
  `booking-changes` hourly re-reads Duffel airline-initiated changes every `BOOKING_CHANGE_POLL_HOURS`.
- Airport coordinates come from [mwgg/Airports](https://github.com/mwgg/Airports) (MIT), trimmed to IATA code, coordinates and country.
- **The rule set must be reviewed by a lawyer before launch**, especially the Türkiye amounts and scope.

### Claim workflow (6b1)

Eligible results link to `/[locale]/compensation/claim` (sign-in required). The passenger enters the full name, booking reference and payout IBAN (mod-97 checked); eligibility is re-checked on the server. A `ClaimLetterWriter` drafts the English letter: `TemplateLetterWriter` by default, `ClaudeLetterWriter` when `ANTHROPIC_API_KEY` is set. Claude only rewords the template, gets the facts as data, and its letter is rejected (template used instead) unless it repeats the flight number, booking reference, date and amount verbatim.

The user signs by typing the passenger name and confirming; the server stores the time and a SHA-256 fingerprint of letter + English authorisation + name + time. Name, booking reference, IBAN and signature are encrypted at field level; claims are included in the data export and deleted with the account. Claims can be withdrawn until the airline has been contacted.

### Sending, admin and payout (6b2)

```mermaid
stateDiagram-v2
  [*] --> draft: passenger fills the form
  draft --> signed: passenger e-signs
  signed --> needs_contact: worker · no verified airline address
  needs_contact --> submitted: worker · address verified by admin
  signed --> submitted: worker · emails the airline
  submitted --> airline_replied: admin
  submitted --> paid: admin enters amount received
  airline_replied --> paid
  submitted --> rejected
  rejected --> escalated: admin · enforcement body
  escalated --> paid
  paid --> payout_sent: admin transfers the passenger's share
  draft --> withdrawn
  signed --> withdrawn
```

- **Sending (worker, every minute):** a signed claim is emailed (`ClaimMailer`: `ConsoleClaimMailer` mock, `ResendClaimMailer`) to the airline's claims address with the letter, the signed English authorisation, the signature time and fingerprint, and optionally the platform's payment details. Sending takes the claim with a conditional update, so it is never sent twice; Resend gets an idempotency key; a failed send goes back to `signed` and is retried.
- **Airline addresses are never guessed.** Admins add them under _Admin → Airlines_ with the official source URL and verification date. Addresses older than 30 days are flagged and not used until re-verified; claims wait in `needs_contact`, and the admin claim page links straight to "Add address".
- **Admin (_Admin → Claims_):** filter by status, see the decrypted claim (the IBAN is shown in full only once the claim is `paid`), and move it forward only along allowed transitions. "Compensation received" requires the amount; the success fee (25% for new claims; each claim keeps the percent the passenger signed, so older claims stay at 20%) and the payout are stored (`receivedMinor`, `feeMinor`, `payoutMinor`). A stale form cannot overwrite a newer status.
- **Passenger notifications:** each new step (and the admin's note) is sent on Telegram → web push → email, once, by the worker. The passenger's own actions (sign, withdraw) are not echoed back.
- Settings: `CLAIMS_MAILER`, `CLAIMS_FROM`, `CLAIMS_REPLY_TO`, `CLAIMS_PAYMENT_DETAILS` (see `.env.example`).
- **Before launch:** holding passengers' money needs a company, a separate client-money account and, in some countries, a licence; a lawyer should review the letter, the authorisation and the rule set. Payouts are made by hand from the admin page; nothing moves money automatically.

## Travel buddy — verification (7a)

`/[locale]/buddy/verify` (sign-in required). Before posting or joining trip plans, a member proves three things:

| Step           | How                                                                                                    | What we store                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Email          | sign-in by magic link or Google                                                                        | the account email                                                                                |
| Phone          | 6-digit SMS code (`PhoneVerifier`: `MockPhoneVerifier` dev only, `TwilioVerifyPhoneVerifier`)          | the number, encrypted, plus a blind index so one number backs only one account (`VerifiedPhone`) |
| Identity + 18+ | document + selfie at the KYC provider (`KycProvider`: `MockKycProvider` dev only, `VeriffKycProvider`) | status, `over18`, decision time (`IdentityVerification`) — no document images, no birth date     |

- The KYC session is opened with only our opaque user id; the decision arrives at `POST /api/kyc/webhook`, checked with the HMAC-SHA256 signature (`VERIFF_SHARED_SECRET`). The birth date is read once to compute 18+ and dropped. Enable "date of birth" in the Veriff integration, otherwise 18+ cannot be confirmed.
- An approval is final; later events for that session cannot undo it. Under-18 members cannot use the feature.
- Mocks are refused in production unless `ALLOW_MOCK_PHONE=1` / `ALLOW_MOCK_KYC=1` (tests only). The mock KYC page is visible only to the session's own user.
- Limits: 3 SMS / 10 min, 8 code checks / 10 min, 5 KYC starts / h per user. Verification data is in the data export and deleted with the account.

## Travel buddy — trip plans (7b)

| Page                         | What it does                                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------------------------ |
| `/[locale]/buddy`            | open plans (status `open`, not yet over), filter by destination and month, 20 per page                 |
| `/[locale]/buddy/plans/new`  | share a plan: country, optional city, dates (≤ 1 year ahead, ≤ 60 days long), 1–10 spots, budget, text |
| `/[locale]/buddy/plans/[id]` | plan details; ask to join with a short message, or (planner) accept / decline / close                  |
| `/[locale]/buddy/mine`       | my plans (with new-request counts) and the requests I sent                                             |

```mermaid
stateDiagram-v2
  [*] --> pending: member asks to join
  pending --> accepted: planner accepts (plan "full" when spots run out)
  pending --> declined: planner declines / closes the plan
  pending --> cancelled: member withdraws
  accepted --> cancelled: member leaves (plan opens again)
```

- Only verified adults (email + phone + KYC 18+) with a display name can post or ask to join; others see what is missing. Browsing needs sign-in, and members appear only by display name and "member since".
- Contact details (verified phone, email) are shown only between the planner and an accepted member, both ways. A declined or withdrawn request cannot be sent again.
- The worker tells the planner about each new request and the member about the answer (Telegram → push → email), once per side.
- Limits: 5 open plans and 20 waiting requests per member; 10 new plans / day and 20 requests / h. Plans and requests are in the data export and deleted with the account.

## Travel buddy — safety and moderation (7c)

- **Report** (`/[locale]/buddy/report?plan=…&user=…`): any signed-in member can report a plan's owner, or (as planner) someone who asked to join. Reasons: harassment, scam, fake profile, inappropriate content, safety, other (with details). The reported member is not told; the page shows the local emergency number. 10 reports / day per member.
- **Block** (with a report or on its own): the two members stop seeing each other's plans and can't send requests either way; open requests between them are closed silently (no notification reveals the block). Unblock from "Mine".
- **Automatic hiding**: a plan reported by 3 different members is hidden (`hiddenReason = auto`) until an admin looks at it.
- **Admin** (`/[locale]/admin/reports`): open / actioned / dismissed tabs, reporter and member details with report counts, and a decision with an internal note: dismiss, hide the plan, or suspend the member. Hidden plans can be shown again and suspensions lifted.
- **Suspension** (`BuddySuspension`): the member counts as unverified for buddy features, their plans drop out of lists and their waiting requests are withdrawn. They see why on the buddy pages.
- Hidden plans, plans of suspended members and blocked members return 404 to everyone outside the plan. Reports made, blocks and suspension date are in the data export; reports about a member are not.

## Travel buddy — chat and ratings (7d)

- **Chat** (`/[locale]/buddy/chat/[requestId]`): opens between a planner and a member once the join request is accepted; nobody else can read it (404). Messages are encrypted at field level (`FIELD_ENCRYPTION_KEY`), 1–2000 characters, 60 per 10 minutes per member. The page refreshes every 8 s while visible.
- **Safety in chat**: a fixed safety banner, plus a warning under any message that mentions money/IBAN/card, passport photos or numbers, or short/messenger links (`chatRisks` in `packages/core/src/buddy/chat.ts`, az/en/ru/tr). Every chat has a report link. A withdrawn request, a block either way or a suspension makes the chat read-only.
- **Notifications**: the worker sends one notice per conversation for unread messages after a 2-minute quiet period (Telegram → push → email). The notice never contains the message text.
- **Ratings**: from the day after the trip ends until 60 days later, the planner and each accepted member can rate each other once (1–5 stars, optional public comment up to 500 characters). Averages show on plan cards, on the plan page and on the member profile (`/[locale]/buddy/members/[id]`, hidden for suspended or blocked members).
- "Mine" lists chats with unread counts. Your own messages and the ratings you gave and received (without who gave them) are in the data export.

## Premium (8)

`/[locale]/premium` compares the plans and starts checkout. Limits live in `packages/core/src/billing/plans.ts`:

|                      | Free      | Premium    |
| -------------------- | --------- | ---------- |
| Active price alerts  | 5         | 30         |
| Price checks         | every 6 h | every hour |
| Visa reminders       | 3         | 20         |
| AI questions per day | 10        | 100        |

- Default prices: $4.99 / month or $39.99 / year (Stripe), 8.49 ₼ / 69.99 ₼ (local AZN, when connected). Change them with `PREMIUM_*`; they must match the Stripe Prices.
- Checkout happens on the provider's page; we store only the subscription id, status and period end (`Subscription`), never card data. Webhook events are verified (Stripe signature, 5-minute tolerance) and applied once (`BillingEventLog`).
- Cancelling stops renewal; Premium lasts until the paid period ends. A failed renewal keeps Premium for 3 days while the provider retries.
- Account deletion first cancels a renewing subscription at the provider; if that fails the account is not deleted and the user is asked to retry.
- Lower limits apply to new items only: existing alerts and reminders above the free limit keep working.
- Stripe setup: create a product with two recurring Prices, set `STRIPE_*`, add the webhook endpoint `https://<domain>/api/billing/webhook/stripe` with `customer.subscription.created`, `.updated` and `.deleted`, and set `PAYMENT_PROVIDERS=stripe`.

## Flight booking (9)

- `/[locale]/book`: search (airports, dates, 1–6 adults), offers cheapest first with times, stops, baggage and refund flag. Budget search results link here with the route and dates filled in.
- `/[locale]/book/[offerId]`: passenger details (Latin names as in the passport, birth date, 18+ on the departure date), airline contact, consent. The offer is re-read before ordering; if the price changed, the new price is shown and must be confirmed again.
- `/[locale]/bookings`: the user's bookings with the airline reference, itinerary and passengers.
- Names, birth dates, contact details and the booking reference are encrypted (`Booking`); the itinerary has no personal data. Bookings are in the data export and deleted with the account.
- **Test mode only.** A Duffel order is paid from the business's Duffel balance and there is no step yet that charges the traveller, so `DuffelBookingProvider` refuses `duffel_live_` tokens. Going live needs a decision: charge the traveller first (e.g. Duffel Payments or Stripe) and only then create the order.
- Limits: 20 searches / 10 min, 5 booking attempts / h per user.

## Mobile app (10a)

`apps/mobile` is an Expo (SDK 58, expo-router) app for iOS and Android. It talks to the web app's JSON API and shares the same translations (`packages/i18n`, `mobile.*` keys plus existing ones).

Tabs: **Explore** (visa rules for your passport, filters, pull to refresh, "needs review" warning), **Search** (budget search: origin, dates, flexibility, budget, travelers, visa filter; ranked flight + hotel totals with partner links through `/go`), **Visa** (document checklists with ticks saved to your account, official appointment link, waiting-list info, "set a reminder"), **Prices** (price alerts: list, new alert, detail with price history bars and the last checks, pause/resume, delete) and **Profile** (name, passport, home airport, language, phone notifications, sign out, and a menu to Travel buddy, My claims and Reminders). **Reminders** also open from the Visa tab. Guests can browse Explore and checklists (ticks are not saved); alerts and reminders need an account.

Run it on a phone with Expo Go (same Wi-Fi as your computer):

```bash
pnpm dev
```

```bash
pnpm --filter @travelapp/mobile start
```

Scan the QR code. In development the app calls `http://<your computer>:3000`; set `EXPO_PUBLIC_API_URL` (see `apps/mobile/.env.example`) for a deployed server.

**Sign-in:** with Supabase the app sends a 6-digit email code (`signInWithOtp` + `verifyOtp`). The Supabase "Magic Link" email template must contain `{{ .Token }}` for the code to appear. The session is stored in the device keychain/keystore (expo-secure-store). In local test mode (`AUTH_PROVIDER=dev`) the app signs in at once, like the web test login.

**API** (`apps/web/src/app/api/v1`, `Cache-Control: no-store`, errors as `{ "error": code }`):

| Endpoint                                   | Auth   | Purpose                                                                |
| ------------------------------------------ | ------ | ---------------------------------------------------------------------- |
| `GET /config`                              | –      | auth mode, public Supabase URL + publishable key, languages, passports |
| `POST /auth/dev`                           | –      | test token for an email; 404 unless `AUTH_PROVIDER=dev`                |
| `GET /destinations?passport&locale&filter` | –      | visa rules with freshness                                              |
| `GET /countries/{slug}?passport&locale`    | –      | rule + guide with `stale` flags                                        |
| `GET`/`PATCH /me`                          | Bearer | profile; same validation as the web form (`fields` lists invalid ones) |

**Phone notifications (10b):** the Profile tab asks for permission only when the user taps "Turn on notifications". The Expo push token is stored encrypted next to browser subscriptions, so the existing **push** channel (Telegram → push → email) reaches the phone; the worker's `ExpoPushNotifier` sends through Expo's push service (`EXPO_ACCESS_TOKEN` only if you enable "enhanced security" in Expo; `EXPO_PUSH=off` disables it). Unregistered devices are removed automatically, and signing out removes the device. Tapping a notification opens the matching screen (alert, reminders, checklist). Remote notifications need a real device and an installed build (EAS development or store build) with an EAS `projectId`; Expo Go and simulators cannot receive them, and the app says so.

**Search, claims and travel buddy (10c):**

| Endpoint                                                                  | Auth     | Purpose                                                                                                |
| ------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------ |
| `GET /search?origin&departDate&returnDate&flexDays&budget&travelers&visa` | optional | budget search, same validation and limits as the web; 400 with `errors` per field                      |
| `GET /claims`, `GET /claims/{id}`                                         | Bearer   | own compensation claims and their timeline; IBAN and booking reference masked to the last 4 characters |
| `GET /buddy/status`                                                       | Bearer   | verification state (email, phone, identity, 18+), name, suspension                                     |
| `GET`/`POST /buddy/plans`                                                 | Bearer   | open plans (blocked members hidden); share a plan (verified members with a name, 5 open plans)         |
| `GET /buddy/plans/{id}`                                                   | Bearer   | plan detail with the same visibility rules as the web; contacts only after acceptance                  |
| `POST /buddy/plans/{id}/requests`, `POST /buddy/plans/{id}/close`         | Bearer   | send a join request; close own plan                                                                    |
| `POST /buddy/requests/{id}/decision`, `DELETE /buddy/requests/{id}`       | Bearer   | owner accepts/declines; requester withdraws                                                            |
| `GET /buddy/mine`                                                         | Bearer   | own plans (with new-request counts) and sent requests                                                  |

New claims are still started and signed on the website (the app links there); identity verification also happens on the website.

**Buddy chat, profiles and ratings (10d):**

| Endpoint                              | Auth   | Purpose                                                                                                                                                                                                                            |
| ------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /buddy/chats`                    | Bearer | conversations with the other member, plan and unread count                                                                                                                                                                         |
| `GET`/`POST /buddy/chats/{requestId}` | Bearer | read (marks it read) / send; only the two members of an accepted request; read-only after withdrawal, a block or suspension; each message has `risks` (money, documents, offPlatform) shown as safety tips; 60 messages per 10 min |
| `GET /buddy/members/{id}`             | Bearer | public profile: name, since, verified, plans shared, rating, recent reviews; suspended or blocked members are 404                                                                                                                  |
| `POST /buddy/plans/{id}/ratings`      | Bearer | 1–5 stars + optional comment, after the trip, within 60 days, once per companion                                                                                                                                                   |

Plan detail also returns `rateable` and each member's rating. The app's chat refreshes every 8 seconds while open; message text is never put in notifications.

**Store builds:** EAS profiles (`development`, `preview`, `production`) are in `apps/mobile/eas.json` and the app config in `apps/mobile/app.config.ts` (`EAS_PROJECT_ID`, `EXPO_PUBLIC_API_URL`, `APP_VARIANT`). Profile → "Delete account" deletes everything, like the website (`DELETE /api/v1/me` with `{ "confirm": "DELETE" }`). Step-by-step release and the store privacy answers: [docs/mobile-release.md](docs/mobile-release.md).

Checked here with typecheck, lint, unit tests, a live test against the API and an Android bundle (`pnpm --filter @travelapp/mobile bundle:check`). Not yet run on a real device or simulator.

## eSIM offers

Country pages show up to three data-only eSIM plans (`EsimProvider`: `MockEsimProvider` by default, `TravelpayoutsEsimProvider` stub). Plans that cover the trip are listed cheapest first; the best price per GB is highlighted. "View" goes through `/go` (kind `esim`), so the click is logged and the affiliate marker added. Results are cached for 6 h.

## Travel insurance comparison and tours

Country pages (public, signed-out visitors included) and trip pages show, below eSIM, a **travel insurance comparison** (`#insurance`) and **tours and excursions** (`#tours`). On the trip page insurance is a full-width row under the grid (cards on phones, a table on desktop). Prices, cover and deductible are formatted on the server in the user currency (eSIM prices too); the min-cover chips use one currency only (the requirement currency, else the most used one). The phone app shows the same on the country and trip screens (filters and sort in a bottom sheet).

- **Insurance** — every `InsuranceProvider` in `INSURANCE_PROVIDERS` runs at once (local Azerbaijani and international insurers); a failing provider never hides the others ("Local offers could not be loaded" + retry). Quotes are merged into one table (cards on phones, a table on desktop): insurer name, **Yerli / Beynəlxalq** label, plan, cover, medical, Schengen-valid (as stated by the insurer; unknown = "—"), deductible or "—", price "from" in the user's currency ("≈" when converted), terms link and "View at {insurer}" via `/go?k=insurance` (click logged with provider and market, no personal data). Filters: Schengen-valid only, minimum cover (chips from the offers' own covers); sort by price (default) or cover. **No recommended/best badge, no pre-selection, no paid ordering**; the disclaimer ("we are not an insurer…") is always visible. Offers appear on visa-free destinations too.
- **Visa requirement line** — `InsuranceRequirement` (one per destination: minimum medical cover, currency, visa types, text in az/en/ru/tr with `{amount}`, source URL, verified date, verifier). Shown with its source link only when the user's visa rule is in `appliesTo` (never visa-free) and an admin verified it: the 29 Schengen seed rows are drafts (`verifiedBy = "seed-draft"`, 30 000 EUR, EU Visa Code source) and stay hidden until an admin checks and verifies them. The rule chip "Meets the visa minimum / Below the minimum" is computed from that record only. On the trip page the visa warning links to `#insurance`.
- **Tours** — up to 3 tours from `TourProvider` (rating, then reviews, then price), title in the partner's language, duration, rating, price "from", "View at partner" via `/go?k=tour`.
- **Window** — trip page: the trip's dates and travellers (started trips: the default window); country page: 7 days starting 14 days from today, 1 traveller. Per-provider Redis cache 6 h (`ins:{provider}:{dest}:{start}:{end}:{travelers}`, `tours:{provider}:{dest}`); filters and sorting are applied after the cache.
- **API** (public, optional bearer for currency/passport, `REQUEST_LIMITS.api`): `GET /api/v1/countries/[slug]/insurance?start&end&travelers&schengenOnly=1&minCover=30000&minCoverCurrency=EUR&sort=price|cover` (same rows and order as the web; all providers failing → `status: "error"`), `GET /api/v1/countries/[slug]/tours` (503 when the partner fails). `GET /api/v1/trips/[id]` adds `insuranceRequired`.
- **Admin** — `/[locale]/admin/insurance`: list (drafts and oldest first, 30-day "needs review" flag, counted on the dashboard), create, edit, "confirm verified today", delete. Saving a draft under your name publishes it.
- **Mocks** — all insurer and tour names are test names ("Test Sığorta A", "Test Insurance C", "… (test)") and the UI shows a sample-prices notice. Real insurers/partners are added as new adapters (and their hosts in `AFFILIATE_HOSTS`) only once a contract is signed. Existing databases get the draft rows with `pnpm --filter @travelapp/db db:seed` (created only when missing; `db:deploy` seeds only an empty database).

## SEO & sharing

- Every page has hreflang alternates, a canonical URL, Open Graph + Twitter tags and a localized share image (`app/[locale]/opengraph-image.tsx`, 1200×630, generated at build).
- schema.org JSON-LD: `WebSite` on the home page, `BreadcrumbList` on country pages.
- Lighthouse (mobile, local production build): performance 93–98, accessibility/best practices/SEO 100 on home, country, search and checklist pages.

## Request limits (abuse protection)

Fixed-window limits in `packages/core/src/cache/request-limit.ts`, counted in Redis (in-memory without `REDIS_URL`). They fail open, so a Redis outage never blocks users.

| Where                            | Limit                            | Over the limit                    |
| -------------------------------- | -------------------------------- | --------------------------------- |
| Budget search                    | 30 / min per IP                  | warning instead of results        |
| `/go` partner redirect           | 60 / min per IP                  | still redirects, click not logged |
| AI assistant                     | 5 / min per user (plus 20 / day) | "too many requests" message       |
| Test notification, Telegram link | 5 / h, 10 / h per user           | profile notice                    |
| Push subscription                | 20 / h per user                  | ignored                           |
| Data export                      | 10 / h per user                  | back to profile with notice       |
| Trip plans, join requests        | 10 / day, 20 / h per user        | form error                        |
| Member reports                   | 10 / day per user                | form error                        |
| Buddy chat messages              | 60 / 10 min per user             | form error                        |
| Premium checkout                 | 10 / h per user                  | error on Premium page             |
| Flight search, booking           | 20 / 10 min, 5 / h per user      | error message                     |
| Mobile API (`/api/v1`)           | 120 / min per IP                 | `429 rate_limited`                |
| Mobile test sign-in              | 10 / 10 min per IP               | `429 rate_limited`                |

The client IP is the first `X-Forwarded-For` address, so run behind a proxy that sets it. `RATE_LIMITS=off` disables all limits (load tests only).

## Data export & offline mode

- **Data export:** signed-in users can download everything stored about them as JSON from _Profile → Your data_ (`GET /api/me/export`, 401 for guests). Hashes and push endpoints are left out; the Telegram chat id is decrypted for the user.
- **Offline page:** in production a service worker (`apps/web/public/sw.js`) precaches `/{az,en,ru,tr}/offline` and shows it when a page navigation fails without network. API calls and other requests are never cached.

## Privacy policy

`/[locale]/privacy` (4 languages, linked in the footer, the sitemap and the mobile Profile menu). The text lives in `packages/i18n` (`privacy.*`) and describes what the code actually collects. Company details come from env: `LEGAL_NAME`, `LEGAL_ADDRESS`, `SUPPORT_EMAIL` (shown as `[placeholders]` until set; `SUPPORT_EMAIL` also adds a contact link to the footer). Update `PRIVACY_UPDATED` in `apps/web/src/lib/legal.ts` when the text changes. **Draft — have a lawyer review it before launch.**

## Personal data & encryption

- **Collected:** e-mail (sign-in), passport country (code only — no passport number), home airport, language, and what the user creates (alerts, reminders, slot watches/reports, checklist ticks). No documents, no ticket data, no AI question text.
- **Encrypted at field level** (`@travelapp/core/crypto`, AES-256-GCM with a random IV per value): Telegram chat id and browser push subscriptions (endpoint and keys). Lookups use an HMAC-SHA256 blind index (`telegramChatIdHash`, `endpointHash`) so the plaintext is never stored. Keys for encryption and indexing are derived from `FIELD_ENCRYPTION_KEY` with HKDF; production refuses to start without it.
- **Upgrading an existing database:** `pnpm db:setup` (or `pnpm --filter @travelapp/db db:encrypt`) encrypts rows saved before encryption existed. It is idempotent.
- **Deletion:** "Delete account" on the profile removes the user row; everything above is deleted with it (cascade).

## Monitoring, analytics & security headers

- **Errors (Sentry):** web (server, edge and browser via `instrumentation*.ts`) and worker (failed jobs) report to Sentry only when `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` are set. Personal data is not collected (`dataCollection` off) and every event passes `scrubEvent` (`packages/core`), which removes e-mails, long numbers such as chat ids, secret query parameters, cookies, bodies and all user fields except an opaque id.
- **Analytics (PostHog):** page views only, when `NEXT_PUBLIC_POSTHOG_KEY` is set. In-memory persistence (no cookies or local storage), no autocapture, no session recording, no person profiles, Do-Not-Track respected.
- **Headers** (`apps/web/next.config.ts`): `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`, a CSP with `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, and HSTS in production.

## Data trust rules

Every `VisaRule`, `CountryGuide` and `VisaChecklist` stores `sourceUrl`, `lastVerifiedAt` and `verifiedBy`.
Records older than 30 days (`packages/core/src/visa/freshness.ts`) show a "needs review" warning.
**Seed data is sample data**: it is deliberately dated 2000-01-01 so it shows as "needs review" until an admin verifies it.
