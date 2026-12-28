# TravelApp — Project Brief for Claude Code

## Product

A travel platform for budget travelers holding "weak" passports (start: Azerbaijan; later Uzbekistan, Kazakhstan, Kyrgyzstan, Georgia, Türkiye).
Core promise: "Where can I go without a visa, how do I get there cheapest, and how do I make a visa application easier?"

## Ground rules (read before every task)

- Work in small, reviewable steps. After each step: run tests, show me what changed, wait for my OK before the next phase.
- Never scrape or automate VFS Global, TLScontact, BLS or any consulate website. No auto-booking of visa appointments. Appointment features = official links, official waiting lists, checklists and user-set reminders only.
- No peer-to-peer parcel/document carrying feature. Do not build it unless I explicitly ask later.
- All external providers go behind adapter interfaces (FlightProvider, HotelProvider, VisaDataProvider, FlightStatusProvider, EsimProvider). Ship a mock implementation of each so the app runs without API keys.
- Secrets only via environment variables. Provide .env.example. Never commit keys.
- Passport numbers, ticket data and personal data: encrypt at field level, collect the minimum, support account + data deletion.
- UI languages: Azerbaijani (default), English, Russian, Turkish via i18n files. All user-facing strings in i18n, none hard-coded.
- Every visa record stores: source URL, last verified date, verified_by. Records older than 30 days are flagged as "needs review" in the admin panel only. Users see no verification dates or staleness warnings (owner decision, Dec 2026): data is refreshed automatically from the partner API and admins correct it by hand.
- TypeScript strict mode. Write unit tests for business logic and integration tests for adapters (with mocks).
- Design: modern, clean and user-friendly (mobile-first, accessible, clear visual hierarchy).

## Tech stack

- Monorepo (pnpm + Turborepo): apps/web (Next.js App Router, TypeScript, Tailwind, PWA), apps/worker (Node, BullMQ), packages/db (Prisma + PostgreSQL), packages/core (domain logic, adapters), packages/i18n.
- Auth: Supabase Auth (email magic link + Google + phone OTP).
- Queue/cache: Redis + BullMQ.
- Notifications: Telegram Bot API, web push (FCM), email (Resend).
- Analytics/errors: PostHog, Sentry.
- Local dev: docker-compose for Postgres + Redis. One command to start everything.

## Data model (initial)

User, Passport (country code only for MVP; no passport number), Country, VisaRule (passportCountry, destination, type: visa_free | visa_on_arrival | evisa | eta | visa_required, maxStayDays, notes, sourceUrl, lastVerifiedAt), CountryGuide (currency, avgDailyBudget, safety, language, plugType, tips), SavedSearch, PriceAlert, PriceSnapshot, VisaChecklist, ChecklistItem, Reminder, Trip, AffiliateClick.

## Phase 1 — Foundation (do first)

1. Scaffold monorepo, docker-compose, Prisma schema, seed script, CI (lint, typecheck, test).
2. Auth + user profile with "my passport" selector and home airport.
3. i18n setup with az/en/ru/tr.
4. Admin panel (role-protected) for VisaRule and CountryGuide CRUD with source URL + verification date.

## Phase 2 — Visa-free map & country guides

1. World map (react-simple-maps or MapLibre) colored by VisaRule type for the user's passport.
2. Filters: visa-free only / visa-free + eVisa / all.
3. Country page (SSR, SEO-friendly URLs like /az/country/georgia): visa rule, max stay, eVisa link, daily budget, tips, "last verified" badge.
4. VisaDataProvider adapter: MockVisaDataProvider (seed data) + SherpaVisaDataProvider stub (implement when I provide the key).

## Phase 3 — Budget search

1. Search form: origin, date range (flexible), total budget, travelers, "visa-free only" toggle.
2. Backend: for each eligible destination, get cheapest flight (FlightProvider) + cheapest hotel for N nights (HotelProvider); compute total; rank by total cost; show breakdown.
3. Adapters: MockFlightProvider, TravelpayoutsFlightProvider (Data API), MockHotelProvider, TravelpayoutsHotelProvider. Redirect to partner with affiliate marker; log AffiliateClick.
4. Cache results in Redis (TTL configurable). Respect provider rate limits.

## Phase 4 — Price alerts

1. User saves a route + max price. Worker checks on a schedule (configurable, default every 6h), stores PriceSnapshot, triggers notification when price ≤ target or drops ≥ X%.
2. Telegram bot: /start links Telegram to account; alerts sent there. Web push + email fallback.
3. Price history chart on the alert page.

## Phase 5 — Visa application helper

1. Per destination + passport: document checklist (editable by admin), user can tick items and upload nothing (MVP: no document storage).
2. Official appointment links (VFS/TLS/BLS/embassy) and instructions for official waiting lists where they exist.
3. User-created reminders (e.g. "check appointments every Monday 09:00") delivered via Telegram/push.
4. AI helper (Claude API, server-side): answers questions about the checklist using only the stored VisaRule/Checklist data; must show the source link and a disclaimer; must say "I don't know, check the official site" when data is missing.

## Later phases (do NOT build until I ask)

- Flight delay compensation module (flight status tracking, EU261/UK261/Türkiye SHY eligibility engine, claim workflow, e-signature power of attorney, 25% fee (was 20%), partner law firm handoff).
- eSIM / insurance / tours affiliate offers in trip page.
- Travel buddy matching (KYC, ratings, reporting, safe chat).
- Premium subscription (Stripe + local AZN provider).
- Direct flight booking via Duffel.
- React Native mobile app.

## Definition of done for each phase

- App runs locally with one command using mock providers.
- Lint, typecheck and tests pass in CI.
- README updated: how to run, env vars, architecture diagram (Mermaid).
- Short summary to me: what was built, what is mocked, what needs a real API key or a decision from me.

## Progress log

- [x] Phase 1.1 — monorepo, docker-compose, Prisma schema, seed, CI, landing page shell
- [x] Phase 1.2 — auth (Supabase + local dev mode) + profile (passport, home airport, language, account deletion)
- [x] Phase 1.3 — i18n: plurals, Intl formatting, locale-preserving switcher, locale cookie, hreflang/sitemap/robots, lint + parity guards
- [x] Phase 1.4 — admin panel (ADMIN_EMAILS role, visa rule + country guide CRUD, stale-first review, dashboard)
- [x] Phase 2.1/2.2/2.4 — world map + filters, VisaDataProvider (db/mock/sherpa stub) with contract tests
- [x] Phase 2.3 — country pages (/[locale]/country/[slug]), linked from map + list, in sitemap
- [x] Phase 3 — budget search (/[locale]/search): Flight/HotelProvider (mock + Travelpayouts flights; hotels stub), ranking engine, Redis cache, rate limiter, /go affiliate redirect + AffiliateClick
- [x] Phase 4a — price alerts: alert CRUD (/[locale]/alerts), worker job + PriceSnapshot history, evaluate/notify logic, Notifier (console mock + Resend email), price chart
- [x] Phase 4b — Telegram bot linking (/start token, polling + webhook), web push (VAPID, service worker), channel fallback, profile notification settings, test notification
- [x] Phase 5a — visa checklists (/[locale]/visa), ticks without uploads, official appointment links + waiting-list info, admin checklist CRUD with language tabs
- [x] Phase 5b — user reminders (days/time/time zone, official link only), crowd-sourced free-slot reports with watch/votes/limits, AppointmentAvailabilityProvider (none/mock; no scraping)
- [x] Phase 5c — AI helper on checklist pages (Claude API via VisaAssistant adapter + mock; grounded in stored VisaRule/checklist only, structured output, fixed "I don't know", sources + disclaimer, 20/day, question text not stored)
- [x] Hardening — CI on Node 24 actions; field-level encryption (Telegram chat id, push subscriptions) with blind index + backfill script
- [x] Hardening — Sentry (web + worker) and PostHog behind env with PII scrubbing; security headers
- [x] Hardening — personal data export (JSON download from profile), PWA offline fallback page
- [x] Hardening — request limits (Redis fixed window, fail-open) on search, /go, assistant, test notification, Telegram link, push subscribe, data export
- [x] Hardening — accessibility pass (axe: contrast tokens, dl markup, map role), localized 404 page
- [x] SEO — localized Open Graph share image, Twitter cards, JSON-LD (WebSite, BreadcrumbList); Lighthouse 93–100
- [x] Later — eSIM offers on country pages (EsimProvider: mock + Travelpayouts stub, ranking, /go kind esim)
- [x] Later 6a — delay compensation check (/[locale]/compensation): EU261/UK261/TR SHY rule engine, FlightStatusProvider (mock + api stub), airport distances
- [x] Later 6b1 — claim workflow: encrypted claim data (name, PNR, IBAN), ClaimLetterWriter (template + Claude with fact check), typed e-signature + SHA-256 fingerprint, my claims list/detail, withdraw, export
- [x] Later 6b2 — claims sent by the worker to admin-verified airline addresses (ClaimMailer: console + Resend, once only, retry), needs_contact wait, admin claims (status transitions, 80/20 settlement, notes) + airline address CRUD with 30-day staleness, passenger notifications per step
- [x] Fee change — success fee 25% for new claims; each claim stores the percent it was signed with (older claims stay 20%)
- [x] Later 7a — travel buddy verification (/[locale]/buddy): email, SMS code (PhoneVerifier: mock + Twilio Verify), KYC document + selfie (KycProvider: mock + Veriff, signed webhook), 18+ check, only outcomes stored
- [x] Later 7b — trip plans (/[locale]/buddy): browse with filters, share a plan, join requests with accept/decline/withdraw/close, contacts only after acceptance, worker notifications both ways, export
- [x] Later 7c — buddy safety: report (reasons, details, optional block), silent blocking both ways, auto-hide after 3 reporters, admin reports (dismiss / hide plan / suspend, unhide, lift), suspension, export
- [x] Later 7d — buddy chat (encrypted, accepted members only, risk warnings, read-only after block, worker notices without text) and ratings (after the trip, 60-day window, member profiles), export
- [x] Later 8 — Premium: PaymentProvider (mock test checkout, Stripe Checkout + signed webhooks, AZN stub), Subscription + idempotent events, plan limits (alerts, check interval, reminders, AI questions), cancel/resume, cancel before account deletion, export
- [x] Later 9 — flight booking (test mode): BookingProvider (mock + Duffel v2, test tokens only), search/offers, passenger checkout with re-pricing, encrypted Booking, my bookings, export; live booking waits for a traveller payment step
- [x] Later 10a — mobile app (apps/mobile, Expo SDK 58): /api/v1 JSON API with bearer auth (config, dev sign-in, destinations, countries, me), Explore / Country / Profile / Sign-in screens in 4 languages, email OTP via Supabase, secure session storage
- [x] Later 10b — mobile: Visa tab (checklists + ticks, official appointment link), Prices tab (alerts list/new/detail with history, pause/delete), reminders (list/new/pause/delete), phone notifications (Expo push via the push channel, ExpoPushNotifier, device register/remove, tap opens the screen); /api/v1 visa, alerts, reminders, devices
- [x] Later 10c — mobile: Search tab (budget search, partner links), My claims (list + timeline, masked IBAN), travel buddy (status gate → verify on web, plans with filter, plan detail, join/withdraw, accept/decline, close, contacts after acceptance, new plan, mine); /api/v1 search, claims, buddy
- [x] Later 10d — mobile: buddy chat (list with unread, conversation with safety tips, read-only states, 8 s refresh), member profiles (rating, reviews), ratings after the trip; /api/v1 buddy chats, members, plan ratings
- [x] Later 10e — mobile release prep: app.config.ts (EAS project id, https API guard, variant app ids), eas.json profiles, app icons, dev client, in-app account deletion (DELETE /api/v1/me, shared deleteUserEverywhere), docs/mobile-release.md with store data inventory
- [x] Privacy policy draft — /[locale]/privacy in 4 languages (footer, sitemap, mobile menu), company details via LEGAL_NAME / LEGAL_ADDRESS / SUPPORT_EMAIL; needs lawyer review
- [x] Map replaced by grouped country list (web home + mobile Explore): 193 AZ-passport rules imported from Wikipedia/Timatic (13 Dec 2026), cross-checked with vizam.az; map libraries removed
- [x] Entry-document checklists for visa-free Türkiye, Georgia, UAE, China and Ecuador (secondary sources, flagged for review); visa-free checklist pages hide appointment/slot sections
- [x] Owner 2026 visa list applied (owner rules override the import, HK/MO added), third-country visa entry (MX, ME, DO, PA, CR, MK) on home list, country pages, admin form and mobile, document guide (visa-free / VoA / online)
- [x] Automatic visa refresh every VISA_REFRESH_DAYS (15) from Wikipedia tables: auto rules updated, admin-entered rules never overwritten, conflicts/missing/source failures go to Admin → Visa review with admin notices
- [x] Visa refresh source switched to the evisas.io Partner API (EvisasVisaRuleSource; Wikipedia source removed); Tunisia and Turkmenistan set to visa required (owner)
- [x] Sherpa visa refresh source (SherpaVisaRuleSource, Trips v3, x-api-key, sandbox URL) is the default; VISA_REFRESH_SOURCE=sherpa|evisas
- [x] Public verification dates and staleness warnings removed from web and mobile (admin panel keeps the 30-day review flag)
- [x] Price move alerts: notify on rises as well as drops (≥ X% vs the last notified price, notifyRise), amount + percent in the user's currency (AZN/USD/EUR profile setting, CurrencyRateProvider: CBAR + mock), web + mobile
- [x] Budget search (web + mobile) in the user currency: budget typed and totals shown in AZN/USD/EUR; Premium shows an approximate amount in it
- [x] Test deploy on Vercel + Neon Postgres (docs/deploy-vercel.md), shared test password sign-in (DEV_AUTH_PASSWORD; production dev auth needs a 32+ char DEV_AUTH_SECRET): apps/web/vercel.json, db:deploy (push + seed only when empty), SITE_NOINDEX, Vercel URL fallback
- [x] Price alert deal cards (web + mobile): ±% vs the usual price (median of earlier checks, priceTrend), "usually ~X", cheapest day, visa type badge, ticket-style card
- [x] Design review fixes (web): phone tab bar (Explore, Search, Prices, Visa, More), no sideways scroll on search and the country list, 44px touch targets, honest home stats (visa-free / on arrival / e-visa), trust and alert copy updated, compact passport picker, feature cards link to their pages
- [x] Design review fixes (mobile): built-in country and language names in 4 languages (packages/i18n names table; Hermes has no Intl.DisplayNames), native date picker (@react-native-community/datetimepicker; typed dates on web), Ionicons tab icons, 44px chips, short date-flex chips; guide language shown in the UI language on web + mobile; web tab order matches the app
- [x] Full test pass + smoke test (apps/web/e2e/smoke.mjs, 153 checks: pages at 375/1440, sign-in, profile, alert, checklist, mobile API, deletion) and scripts/test-server.sh; fix: deleted accounts cannot be revived by older sessions (DeletedAccount: SHA-256 of auth id + time, session issuedAt)
- [x] Claude Code agents (.claude/agents: product-analyst, ux-designer, developer, qa-engineer) and /feature-pipeline skill running them in order; specs in docs/specs
- [x] Weekend trips (signed-in only): next 4 Fri→Sun weekends, 3 cheapest strictly visa-free flight + hotel trips each from the home airport, web home section + mobile Explore, GET /api/v1/weekend-trips (401 signed out); smoke test 176 checks
- [x] Budget calculator on country pages (web + mobile, GET /api/v1/countries/[slug]/estimate): days, travellers, future start date, style Qənaətcil ×1 / Standart ×2 / Komfort ×3 on daily costs and hotel tier (2★/3★/4★+), user currency, always "estimate"; countries without a guide get flight + hotel and an optional own daily cost; visa warning + "visa fee not included" when not visa-free; smoke test 198 checks
- [x] Səfərlərim (/[locale]/trips, /api/v1/trips, mobile under Profile): trips with countdown, partner links, flight bought / hotel booked, visa warning + checklist, eSIM, inline budget calculator, encrypted notes (1000), free 3 / Premium 30 upcoming trips (past ones free), Save trip on weekend, search and calculator cards; worker trip-reminders (departure 7+1 days, price update every 3 or 4 days while not bought via a hidden PriceAlert, checklist 14+3 days, optional hotel 14 days) once each via TripReminderLog; db:deploy applies additive diffs only when risky tables are empty, in one locked transaction; smoke test 267 checks
- [x] Fare calendar (/[locale]/calendar, GET /api/v1/fare-calendar, mobile calendar screen; signed-in only): month grid of the cheapest fare per day from the home airport, cheap/mid/expensive bands with icons and text (not colour only), list view, 3/5/7/10/14 nights, current + 11 months (opens next month when <10 bookable days remain), day panel → prefilled alert / trip / partner search; entry links on country page, search cards and alert detail; smoke test 312 checks
- [x] Insurance comparison + tours (country and trip pages, web + mobile, /api/v1): several InsuranceProviders (local + international, mocks with fake names) merged into one table the user chooses from (Schengen-valid and cover filters, price/cover sort, Yerli/Beynəlxalq labels, no recommended badge, insurer disclaimer always visible), TourProvider (mock + Travelpayouts stub), /go k=insurance|tour, InsuranceRequirement (Schengen minimum cover; 29 drafts hidden until an admin verifies) with admin CRUD; eSIM uses the shared OfferCard; smoke test 363 checks
- [x] Visa application guide — part A (system, no real content yet): guides for 29 Schengen states + US + UK (steps, mistakes, fees, per-country records), field-by-field form guides (Schengen form, DS-160, UK visitor) with fictional NÜMUNƏ samples, draft/published snapshots in 4 languages (publish needs all 4), admin editors + needs-review queue, 7-day official source watcher (GOV.UK Content API / content hash; allowlisted government hosts only, never VFS/TLS/BLS/CEAC; never auto-publishes), application tracker (10 active, appointment date only, reminders, export, deletion), assistant reads published data only; smoke test 427 checks
- [x] Visa application guide — part B (draft content, nothing published): UK Standard Visitor (GOV.UK) and Schengen shared rules + Annex I form fields (Visa Code on EUR-Lex, home-affairs) drafted in az/en/ru/tr with a source URL per item, verifiedBy draft:agent; US source blocked (403) and 29 per-country records left as "needs admin input"; published guide documents shown in Sənədlər (read-only); eur-lex.europa.eu is an official source host
- [x] Per-country Schengen guide drafts from 28 ministry hosts (drafts only): EE, FI, SI drafted; BE, IT, ES partial; 23 marked "needs admin input" with the reason (robots.txt, bot checks, 403/503, JS-only, moved pages); FR needs another official source; ministry hosts added to the 7-day watcher allowlist
- [x] Owner guide content (26 Dec 2026): one shared Schengen guide on every Schengen country page (official documents from the Visa Code + owner practical tips, 38 form fields in the owner wording, FIN explained), UK Standard Visitor A–Z (24 steps, 58 online form pages in order, truthful-answer wording on legal and history questions, GOV.UK figures where the owner differs, with admin-only notes); per-country records admin-only; all drafts ready to publish
- [x] When to buy (Bilet alma vaxtı): rule engine over our own PriceSnapshot history (core buyAdvice: last 30 checks / 30 days, İndi al / Gözlə / Adi qiymət / Məlumat azdır, ±10 % vs usual, 14 / 21 days, ≥ 5 checks over 48 h, route rule ≥ 20 + 20 checks from 5 + 5 dates, Redis 24 h), 1–3 reason codes worded in 4 languages with disclaimer; badge on deal cards (web + mobile), panel on alert detail and trip flight card (not bought); one-time "indi al" message free for all, off by default (PriceAlert.notifyBuyAdvice / Trip.remindBuyAdvice, buyAdviceState, buyAdviceNotifiedAt), merged with a same-check price alert, advice line in trip price updates; /api/v1 buyAdvice + PATCH switches, export; smoke test extended
- [x] Trip expenses (Kim kimə borcludur): one shared list per trip / buddy plan (web + mobile, /api/v1/ledgers), invites by link or 8-char code (hashed, 1/7/14 days, ≤ 11 uses, one `invite_invalid`), plain-name friends, AZN/USD/EUR/GEL/TRY with the stored rate + source + date, equal / exact splits, minimal transfers (exact ≤ 12), Ödədim → receiver confirms (owner can mark paid / undo), no money moved, free 6 people / 60 expenses, Premium 12 / 300, read-only 60 days after the trip, encrypted names and notes, export, "Silinmiş istifadəçi" on deletion, worker notices merged for 10 min (ExpenseNotice outbox); smoke test: two users invite → join → expense → same balances → settle → confirm, outsiders 404
- [x] Offline trip pack (Oflayn səfər paketi, mobile only, free for all): GET /api/v1/trips/[id]/offline-pack (bearer, no-store; 401 / 404 / 409 trip_ended / 413 pack_too_large over 64 KB / 429 at 30 per 10 min) builds a strict version-1 pack (dates, saved flight/hotel, visa + checklist ticks, official links, country basics with one stored rate, budget, expense balances by name only, notes; no verification dates, offers or expense rows); phone keeps it read-only in SecureStore (WHEN_UNLOCKED_THIS_DEVICE_ONLY, 1 800-char chunks, atomic swap), refresh on open (15 min) / foreground (6 h, ≤ 5) / after edits, offline start mode (banner, Oflayn səfərlərim, pack screen; not signed out), stale after 72 h, removed on sign-out, account or trip deletion, 404/401, another account, 7 days after the trip; web offline page points to the app; smoke test 566 checks
- [x] Passport validity (Pasport müddəti): optional passport expiry date only (encrypted, no plaintext derivative; profile save updates the passport row in place, a new passport country clears the date), PassportValidityRule with admin CRUD + Təsdiqlə (33 AZ drafts from repo texts hidden until an admin verifies; no verified rule → "check the official site", never OK), core checkTrip / checkCountry (arrival / departure basis, clamped month ends, tight ≤ 30 days, soon ≤ 90 days), Pasportum page (web + mobile), home / Explore banner + chip, country block, Səfərlərim chip + trip card, worker passport-reminders 9 / 6 / 3 months once each (PassportReminderLog), /api/v1 passport-check + me / countries / trips fields, export + deletion, free for all; offline pack unchanged; smoke test 589 checks
- [x] Airport guide (Hava limanları): Airport / AirportTransport / AirportTransitRule (draft → published snapshot, publish needs all 4 languages + allowlisted https sources; never automatic), 43 hidden seed drafts (9 owner airports + 34 AZAL route candidates with "AZAL route — verify on azal.az", routeCheck blocks publish until confirmed), trip picks (arrivalAirport, 0–2 transitAirports; codes only, 400 `transit_invalid`), compact cards on the trip page (web + mobile), public /[locale]/airport/[iata] (SSR, hreflang, breadcrumb JSON-LD, sitemap, 404 for drafts) + GET /api/v1/airports(/[iata]), transit line only from verified rules (else "check the official site") with disclaimer, approximate prices with ≈ user currency, admin list (search, filters, bulk route confirm / delete with reasons) + editor (language tabs, transport rows, transit rules Təsdiqlə), 7-day source watcher flags airports, offline pack v2 (`?version=2`, ≤ 5 cards, drop order 2nd arrival → departure → transits last, airportsOmitted; v1 unchanged), mobile airport screen + picker; smoke test extended
- [x] Airport guide — part B (draft content, nothing published): all 9 owner airports drafted from official airport / operator pages in az/en/ru/tr (terminals, city note, transport rows with an https source each; prices official where printed — e.g. Havaist via s.hava.ist, Havabus, Tbilisi bus/taxi, Dubai metro — else estimates listed in the admin-only note), verifiedBy draft-agent, 27 Dec 2026; second pass added DXB airline ↔ terminal list, GYD H1 + metro, KUT (kutaisi.aero; bus prices estimated), AUH taxi only (airport site and DMT/ITC blocked, not bypassed); no transit rules; seed `seed-airport-guide-drafts.ts` adds source hosts to the allowlist, upgrades unedited earlier drafts (fingerprints) and never overwrites admin edits
- [x] Airport guide — part C (AZAL candidates, drafts only, 27 Dec 2026): `fixtures/airport-guide-drafts-azal.ts` — 15 of 34 drafted from official airport / operator pages in az/en/ru/tr (LHR T4, VIE T1 for AZAL; BER, PRG, BCN, NCE, MXP, FCO, ESB, AYT, BUS, MED, NQZ, DEL, VKO; official prices where printed, else estimates flagged "Estimate (not from official page)" in the admin note), 19 left as admin-note gaps with the reason (7 domestic AZ: azal.az Cloudflare; CDG, TLV, JED, BEG, LED, ALA, TAS, FRU, PKX, URC, ADB, BJV: bot checks, script-only or no official host); every note keeps "AZAL route — verify on azal.az" first, routeCheck stays needed, nothing published; seed upgrades untouched AZAL skeletons, adds 19 source hosts, keeps admin edits
- [x] Airport guide — Europe list + Google Maps (27 Dec 2026): 93 more hidden draft airports (owner's Europe list: capitals + main airports ≥ ~5 M passengers in 37 countries — EU, EEA, UK, CH, Balkans incl. XK, UA, MD, BY; AD/LI/MC/SM/VA have none, AM left out; TR/GE/RU from the earlier lists), 136 in all, `group: europe`, admin note "Europe list — guide content pending", no route check, no content, never published; arrival = any airport of the destination country (main city first: `DESTINATION_AIRPORTS`, else `GUIDE_MAIN_CITY`; search map unchanged), a picked arrival frees the main city's airports as a change; web arrival chips → select over 4, mobile picker grouped by country (SectionList) and used for many arrivals; admin "Avropa siyahısı" filter; "Google Maps-də yol göstər" on every published airport card / page (web, mobile, offline pack card; plain `maps/dir/?api=1` transit link from "{name} {code}" to the localized city centre, no key, nothing fetched or stored; core `airportDirectionsUrl` + mobile mirror, tested); smoke test 635 checks
- [x] Airport guide — part D (Europe list drafts, 27 Dec 2026, nothing published): `fixtures/airport-guide-drafts-europe.ts` — 53 of 93 drafted from official airport / transport-operator pages in az/en/ru/tr (ES 11 via aena.es, UK/IE, FR, Benelux, CH, DE, PL, IT, MT, CY, PT + GR via metro/OASA pages, Nordics, TLL, TIA, TGD, OTP via CFR; official prices where printed, else estimates flagged "Estimate (not from official page)"), 40 left as admin-note gaps with the reason (bot checks, 403, script-only pages, resets, 404); every note starts with "Europe list — guide content pending", routeCheck stays null; seed upgrades untouched Europe skeletons, adds 41 source hosts, keeps admin edits; tests cover all 136 once
- [x] Airport live routes (27 Dec 2026): "Canlı marşrutlar (Google)" block on airport pages and trip airport cards (web + mobile) via the official Google Routes API behind `TransitRoutesProvider` (mock without key; hidden in production without `GOOGLE_MAPS_API_KEY`); results never stored in Postgres, short Redis cache (`GOOGLE_ROUTES_CACHE_SECONDS`), daily cap (`GOOGLE_ROUTES_DAILY_CAP`), per-IP/user limits, Google attribution; spec `docs/specs/2026-12-27-airport-live-routes.md`. Not yet tested against the real API.
- [x] Airport guide — part E (second pass, 27 Dec 2026, nothing published): 26 of 59 gaps filled from other official sources (transport authorities, rail operators, government tourism boards), AUH/LIS/OPO improved; 33 gaps remain with reasons (incl. all 7 domestic AZ airports); seed upgrades only untouched rows.
- [x] Free Google Maps (27 Dec 2026): paid Routes API block off by default (`TRANSIT_ROUTES_PROVIDER=off`); web shows a click-to-load Google Maps Embed directions map (`NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY`, referrer-restricted, no-charge API) on airport pages and trip cards; mobile "Xəritədə bax (Google Maps)" opens the Maps app; CSP frame-src google.com; privacy policy sentence added. Nothing from Google fetched or stored.
- [x] Endirim kodları (28 Dec 2026, spec `docs/specs/2026-12-28-discount-codes.md`): user-shared promo codes only (Otel, Hava yolları, Turlar, Avtobus, Qatar; brand typed freely 2–40 chars, normalised key for chips/search), fields in the owner order code → expiry → percent (1–90) → conditions; link detector in core (`text/links.ts`: schemes, www, shorteners, IPs, ICANN TLD list, spelled dots "nöqtə/dot", look-alikes, QR/"link in bio" pointers) also used by slot reports, plus card (Luhn), IBAN, phone/e-mail, password and money guards; verified phone + terms on first post, first 3 codes and TLD-like codes pre-moderated, 5/day, 20 active, duplicate check via blind index (code encrypted at field level), reveal log (60/h), single-use atomic claim (3 per 7 days), worked/failed feedback (30 days, stale ranking), reports with auto-hide at 3, admin queues (pending / reported / auto-hidden, approve, brand fix, reject / hide with reason, unhide, delete, suspend; code view writes an audit log line) with nav badge; web `/[locale]/discount-codes` (+ detail, new, edit, mine; noindex, not in sitemap), `/api/v1/discount-codes` + `discountCodesEnabled` in config, `DISCOUNT_CODES_ENABLED=false` kill switch, worker `discount-codes-expire` (03:10 Baku: expire, stale, 180-day purge, expiring notice) and `discount-code-notices` (10 min, claims merged once a day, never the code), mobile list / detail / new / mine under Profile, export + account deletion, privacy paragraphs; smoke test extended
- [x] Bayram təqvimi (28 Dec 2026, spec `docs/specs/2026-12-28-holiday-calendar.md`): admin-entered official rest spans (`HolidayPeriod` draft → Təsdiqlə + publish with allowlisted official source, computed span preview, `spanChangedAt`, needs-review flag from the 7-day source watcher, dashboard notices), public `/[locale]/holidays` (+ `[id]`, sitemap, hreflang) with day strips (icon + word), deals for signed-in users on spans ≥ 3 days: every visa group with Vizasız / e-Viza / Viza tələb olunur / Hamısı chips (`?visa=`), visa-required warning + guide link + lead-time line (`VisaRule.typicalProcessingDays` or our own `VISA_LEAD_DAYS_DEFAULT`=60), one cached search per origin/passport/currency/span; home + Explore next-holiday card, fare-calendar markers (web + mobile), opt-in reminders 8 / 6 weeks at 10:00 Baku + late / changed (worker `holiday-reminders`, `HolidayReminderLog`), kind filter, export + deletion; `/api/v1/holidays`, `/holidays/[id]/trips`, `/holiday-reminders`, `HOLIDAYS_ENABLED`; 2027 drafts from president.az / nk.gov.az (Cabinet decision No. 418: Ramazan 9–10 Mar, Novruz 20–24 Mar, Qurban 16–17 May), no transfer decision yet, nothing published; smoke test extended
- [x] Admin panel on phones (28 Dec 2026, spec `docs/specs/2026-12-28-admin-mobile.md`): below `lg` the 16-section nav row is one "Bölmələr · <current>" button opening the section list in place (closes on navigation / Escape; `AdminNav`), current section marked (`aria-current`) on every width, sidebar scrolls on short screens; visa rules become stacked cards on phones and a table with a sticky first column from `md`; 44 px controls below `lg` (scoped `.admin-shell` rule + explicit button-like links), long hosts wrap on Bələdçi mənbələri (was 390 px at 375), airport bulk bar fixed to the bottom edge on phones; smoke test checks all admin pages at 375 / 768 / 1440 px for sideways scroll
