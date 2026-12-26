# Airport guide ("Hava limanı bələdçisi")

## Idea

Owner (27 Dec 2026) picked **"Hava limanı bələdçisi"**: "Bakı (GYD) və tranzit hava limanları
üçün: terminal, tranzit vizası lazımdırmı, şəhərə necə getmək, təxmini qiymətlər. Səfər planında
avtomatik göstərilir."

A short, verified guide per airport (terminals, getting to / from the city with approximate
prices, and whether an Azerbaijani passport holder needs a transit visa), shown automatically on
a saved trip (Səfərlərim) for the airports that trip uses, and kept in the offline trip pack.

## Problem and users

Budget travellers from Baku usually fly with one change (Istanbul, Dubai / Sharjah, Doha, Abu
Dhabi …). With a "weak" passport the key question at a change is "do I need a transit visa if I
stay airside, and what if I must collect bags or change airports?". Today they ask in Telegram
groups or read blogs; the app says nothing about airports. On arrival they also have to work out
the terminal, the cheapest way into town and what it roughly costs, often without mobile data.

With this feature the trip page lists "Hava limanları" (departure, change, arrival) with one card
each: terminal notes, transit visa line for their passport, transport options with approximate
prices, and an official link. The same cards are in the offline pack.

## Scope

- **Airport guide records** for a short **seed list** (owner decision 1):
  GYD (Bakı), IST and SAW (İstanbul), DXB (Dubay), SHJ (Şarqa), AUH (Əbu-Dabi), DOH (Doha),
  TBS (Tbilisi), KUT (Kutaisi). 9 airports. Others later via admin.
- Per airport, in az/en/ru/tr: **terminals** (short notes), **transport options** to/from the
  city (kind, short text, approximate price range + currency, approximate duration, official
  link), **official links** (airport operator page; government transit page).
- **Transit rule per passport country + airport** (`AirportTransitRule`), MVP for `AZ` only:
  status `airside_ok | visa_required | conditional`, conditions text, source URL,
  lastVerifiedAt, verifiedBy. **No verified rule → "Tranzit qaydasını rəsmi saytda yoxlayın"**
  with the official link. "Visa not required" is shown **only** from a verified rule.
- **Draft → published**, like the visa guide: admins edit a working copy; users see only the
  last **published snapshot**; publishing needs all 4 languages, a source URL on every transit
  rule and transport price, and no `DRAFT` marker. Never auto-published.
- **Source watcher**: the existing 7-day official-source watcher also watches airport guide
  source URLs (allowlisted official hosts only) and flags changed records for review; it never
  publishes.
- **Trip airports detection** (see Changes → Core): departure = `Trip.originAirport`, arrival =
  the destination's main city airports, transits = optional user-picked change airports
  (max 2) on the trip form; airports without a published guide are simply not shown.
- **Where it shows**: web trip page `/[locale]/trips/[id]` and mobile `app/trips/[id].tsx`
  ("Hava limanları" section); a public airport page `/[locale]/airport/[iata]` (web, SSR) and a
  mobile airport screen, reached from the trip cards (owner decision 4).
- **Offline pack v2** includes the trip's airport cards (published content, trip locale only).
- **Admin CRUD**: airports list, guide editor with language tabs, transport options, transit
  rules, publish / unpublish, needs-review queue (30-day stale, source changed).
- Free for everyone (owner decision 6).

## Out of scope (later)

- Live flight status, gates, check-in counters, maps, opening hours of shops / lounges.
- Booking or selling transfers, taxis, lounges, fast track; affiliate links on airport cards.
- Automatic transit-airport detection from partner data (the FlightProvider only returns a
  `transfers` count; Duffel `Booking.itinerary` segments are not linked to trips).
- Transit rules for other passports (UZ, KZ, …): the model allows it, no content this run.
- Changing airports within a city (IST ↔ SAW) as a routed journey; only a text note.
- AI assistant answers about airports; airport reviews / crowd tips.
- Wikipedia, blogs, Timatic, travel forums as sources; any consulate / VFS / TLS / BLS site.

## Rules check

- **No scraping of consulates / VFS / TLS / BLS**: content is written by admins (later an agent
  draft) from **airport operator sites and government transit / immigration pages** only. The
  watcher fetches only hosts on the guide-source allowlist and keeps the existing refusals
  (`isRefusedGuideSource`, `BLOCKED_GUIDE_HOSTS`, robots.txt). No Wikipedia (owner instruction).
- **Visa record rule**: every `AirportTransitRule` and every published airport guide stores
  `sourceUrl`, `lastVerifiedAt`, `verifiedBy`; "needs review" after 30 days **in admin only**.
  **Users see no verification dates or staleness** (owner decision, Dec 2026) — API responses and
  the offline pack carry none.
- **No invented legal facts**: transit status for AZ passports defaults to "unknown → check the
  official site"; "not required" only from a verified rule with its source. Prices always shown
  as "təxmini" ranges with a source link, never as exact fares.
- **Adapters**: no external provider. Content is DB data entered by admins. The watcher reuses the
  existing `GuideSourceFetcher` (already behind an interface with a mock).
- **Personal data**: only airport codes on the trip (`transitAirports`, `arrivalAirport`), no
  flight numbers, times or tickets. Included in export; deleted with the trip / account.
- **i18n**: all UI strings in `airportGuide.*` (az/en/ru/tr); content fields localized
  `{az,en,ru,tr}`; parity check covers them.
- **Secrets**: none new.

## What exists

- `Trip` (`packages/db/prisma/schema.prisma`): `originAirport` (IATA), `destinationCode`
  (country). No arrival or transit airport fields.
- `DESTINATION_AIRPORTS` (`packages/core/src/travel/airports.ts`): main arrival **city** code
  per country (BAK, IST, DXB, TBS, …). Airport coordinates in
  `packages/core/src/compensation/airports-data.ts` (code → lat/lon/country).
- `FlightQuote` / `DayFare` (`packages/core/src/travel/providers.ts`): `transfers` count only.
- Visa guide pattern: `VisaGuide` (`status`, `published` snapshot JSON, `reviewReason`,
  `reviewSince`, `publishedAt/By`), `GUIDE_SEED_VERIFIER = 'seed-draft'`, `GUIDE_DRAFT_MARKER`,
  `localizedDraft` / `localizedAllRequired` (`packages/core/src/visa-guide/content.ts`), repo
  `packages/db/src/repositories/visa-guides.ts`, admin `admin/visa-guides`, `admin/guide-sources`
  (allowlisted hosts), `GuideSourceSnapshot` + watcher (`packages/core/src/visa-guide/sources.ts`).
- Draft-until-verified rule pattern: `PassportValidityRule` (`admin/passport-rules`, "Təsdiqlə",
  no verified rule → "check the official site", never OK).
- Trip pages: web `apps/web/src/app/[locale]/trips/[id]/page.tsx`, `trips/[id]/edit`,
  `apps/web/src/lib/trip-form.ts`, `apps/web/src/components/trips/trip-ui.tsx`; mobile
  `apps/mobile/app/trips/[id].tsx`, `app/trips/offline`; API `apps/web/src/app/api/v1/trips/[id]`.
- Offline pack: `packages/core/src/trips/offline-pack.ts` (`OFFLINE_PACK_VERSION = 1`, strict
  zod schema, 64 KB max), `GET /api/v1/trips/[id]/offline-pack`, mobile SecureStore chunks.
- Export `packages/db/src/repositories/export.ts`; `CurrencyRateProvider` (CBAR + mock) for an
  optional "≈" amount in the user currency.

## Changes

### Data model (additive)

```prisma
enum AirportTransitStatus { airside_ok visa_required conditional }

/// One airport with its guide. Users see only `published` (snapshot of the working copy).
model Airport {
  code            String   @id @db.VarChar(3)   // IATA airport code, e.g. "GYD"
  cityCode        String   @db.VarChar(3)       // IATA city code, e.g. "BAK", "IST"
  countryCode     String   @db.VarChar(2)
  name            Json                           // {az,en,ru,tr}
  city            Json?                          // {az,en,ru,tr} city name for display (developer addition)
  timeZone        String                         // IANA, e.g. "Asia/Baku"
  terminals       Json?                          // {az,en,ru,tr} short text, max 1500 each
  cityNote        Json?                          // e.g. "IST ↔ SAW ~1.5 h by road" (text only)
  officialUrl     String?                        // airport operator page
  status          GuideStatus @default(draft)
  sourceUrl       String
  lastVerifiedAt  DateTime
  verifiedBy      String
  reviewReason    ReviewReason?
  reviewSince     DateTime?
  publishedAt     DateTime?
  publishedBy     String?
  published       Json?                          // AirportSnapshot (no verification fields)
  transport       AirportTransport[]
  transitRules    AirportTransitRule[]
  updatedAt       DateTime @updatedAt
  @@index([cityCode])
}

model AirportTransport {
  id           String  @id @default(cuid())
  airportCode  String
  order        Int
  kind         String  @db.VarChar(20)   // metro | rail | bus | shuttle | taxi | other
  title        Json                      // {az,en,ru,tr}
  text         Json                      // where to find it, how to pay (max 600)
  priceMin     Int?                      // minor units, approximate
  priceMax     Int?
  currency     String? @db.VarChar(3)
  durationMin  Int?                      // approximate minutes to the city centre
  officialUrl  String?
  sourceUrl    String                    // official page the price / text comes from
  airport      Airport @relation(fields: [airportCode], references: [code], onDelete: Cascade)
  @@index([airportCode, order])
}

/// Transit visa rule for a passport at an airport. Shown only when verifiedBy != "seed-draft".
model AirportTransitRule {
  id                  String   @id @default(cuid())
  passportCountryCode String   @db.VarChar(2)
  airportCode         String
  status              AirportTransitStatus
  conditions          Json     // {az,en,ru,tr}: e.g. airside only, max hours, onward ticket
  maxHours            Int?
  sourceUrl           String   // government / airport operator page
  lastVerifiedAt      DateTime
  verifiedBy          String
  verifiedByUserId    String?
  reviewNote          String?  // admin only
  airport             Airport  @relation(fields: [airportCode], references: [code], onDelete: Cascade)
  @@unique([passportCountryCode, airportCode])
}

model Trip {               // existing, new fields only
  arrivalAirport   String?  @db.VarChar(3)  // null = all published airports of the arrival city
  transitAirports  String[] @default([])    // 0–2 IATA airport codes, user-picked
}
```

Transit rules are part of the airport snapshot when the airport is published, but a rule's own
verification is separate (like `PassportValidityRule`): an unverified rule is left out of the
snapshot and the card shows the "check the official site" line.

### Seed

- 9 `Airport` rows (codes, city codes, country, time zone, names in 4 languages), `status
  draft`, `verifiedBy = "seed-draft"`, `sourceUrl` = empty placeholder flagged "needs admin
  input" — **no terminal, transport, price or transit content is seeded** (we have no verified
  source in the repo). A later run (part B, owner decision 2) may draft content from official
  operator / government pages, as drafts only.
- `CITY_AIRPORTS` constant in core for the seed: BAK→[GYD], IST→[IST, SAW], DXB→[DXB],
  SHJ→[SHJ], AUH→[AUH], DOH→[DOH], TBS→[TBS], KUT→[KUT]. Admin-added airports use their
  `cityCode`.

### Core (`packages/core/src/airports/guide.ts`, pure, unit-tested)

- `airportSnapshotSchema` (strict; no `lastVerifiedAt`, `verifiedBy`, `reviewNote`),
  `canPublishAirport(record)` → list of problems (missing language, transport row without
  `sourceUrl`, price with `priceMin > priceMax` or no currency, `DRAFT` marker, non-https or
  refused source URL).
- `tripAirports({ originAirport, destinationCode, arrivalAirport, transitAirports })` →
  ordered `[{ code, role: 'departure' | 'transit' | 'arrival' }]`: origin city code mapped via
  `CITY_AIRPORTS` (BAK → GYD); arrival = `arrivalAirport` or all airports of
  `DESTINATION_AIRPORTS[destinationCode]`'s city; transits in the user's order; duplicates
  removed (keep first role). The return leg uses the same airports (not repeated).
- `transitLine(rule | null)` → `{ kind: 'airside_ok' | 'visa_required' | 'conditional' |
  'unknown', conditions?, sourceUrl? }`. `unknown` when no verified rule. **There is no code
  path that yields "not required" without a verified rule.**
- `approxPrice(row, userCurrency?, rate?)` → `{ min, max, currency, approxUser? }`, always
  flagged approximate.

### DB repos (`packages/db/src/repositories/airports.ts`)

`publishedAirports(db, codes, passportCountry)`, `publishedAirport(db, code, passportCountry)`
(snapshot + verified transit rule, locale-picked by the caller), admin `listAirports` (drafts,
needs-review first), `saveAirport`, transport CRUD, `saveTransitRule`, `verifyTransitRule`,
`publishAirport` (runs `canPublishAirport`, writes snapshot), `unpublishAirport`. Stale check
reuses `packages/core/src/visa/freshness.ts` (30 days).

### API (`/api/v1`)

- `GET /api/v1/airports/[iata]?locale=` (public): published snapshot for the viewer's passport
  (signed-out → `AZ` default, as elsewhere); 404 when not published. Never verification fields.
- `GET /api/v1/trips/[id]` adds `airports: [{ code, role, name, terminals, cityNote,
  transport[], transit, officialUrl }]` (published only) and `transitPickable: boolean` (no
  transit airport picked and ≥ 1 published airport could be one). `Trip` does not store the
  fare's change count, so the app cannot know whether the flight has a change; it only offers.
- `PATCH /api/v1/trips/[id]` (and create) accept `arrivalAirport` (one of the arrival city's
  airports or null) and `transitAirports` (0–2 codes of known airports, not equal to departure
  or arrival); 400 `fields: ["transitAirports"]` otherwise.
- `GET /api/v1/trips/[id]/offline-pack?version=2` → pack v2 (below). Without `version` → v1 as
  today, so installed apps keep working.

### Offline pack v2 (`packages/core/src/trips/offline-pack.ts`)

- `OFFLINE_PACK_VERSION` becomes 2; schema v2 = v1 + `airports` (same shape as the trip API,
  pack locale only, ≤ 3 airports, transport ≤ 6 rows each, texts truncated to the admin limits).
- Server builds v1 or v2 by query; the new app requests v2 and `isValidPack` accepts 1 and 2
  (a stored v1 pack is refreshed on next open). 64 KB limit unchanged; if exceeded, airports are
  dropped from the pack first (flag `airportsOmitted: true`), not the whole pack.
- No verification dates, no rule metadata beyond `sourceUrl`.

### Web

- Trip page: "Hava limanları" section under flight/hotel cards: one card per airport (role
  label, name, terminals, transit line, transport list with "təxmini" prices, official link,
  "Ətraflı" → airport page). Only shown when ≥ 1 trip airport is published. Link "Aktarma
  var? Hava limanını seçin" → trip edit when `transitPickable`.
- Trip form (`trips/[id]/edit`, `lib/trip-form.ts`): optional "Aktarma hava limanları" (pick up to
  2 from published airports) and "Eniş hava limanı" when the arrival city has > 1 airport.
- `/[locale]/airport/[iata]` (public SSR, in sitemap when published, hreflang; owner decision 4).
- Admin `/[locale]/admin/airports`: list (draft / published / needs review), editor with language
  tabs (terminals, city note, transport rows, transit rules per passport with "Təsdiqlə"),
  publish with the problem list, unpublish; dashboard counter; airport hosts added through the
  existing `admin/guide-sources` allowlist.

### Mobile

- `app/trips/[id].tsx`: same section and cards; new `app/airport/[iata].tsx`; trip edit gets the
  two optional pickers; offline pack screen renders the airport cards from the pack. API client
  types in `src/api-core.ts`.

### Worker

- Existing guide-source watcher job also iterates `Airport.sourceUrl`, `AirportTransport.sourceUrl`
  and `AirportTransitRule.sourceUrl`; a change sets `reviewReason = source_changed` (admin
  notice), never edits or publishes. No new schedule.

### i18n

`airportGuide.*` (section title, roles Uçuş / Aktarma / Eniş, transit lines, "təxmini",
"Rəsmi sayt", "Tranzit qaydasını rəsmi saytda yoxlayın", pickers, empty / error states),
`admin.airports.*`. Transport kind labels. All 4 files, parity check.

## Acceptance criteria

1. Seed creates the 9 airports as drafts; no airport page, trip card, API field or pack contains
   them until an admin publishes (integration: `GET /api/v1/airports/GYD` → 404).
2. Admin (non-admin → 404) edits GYD in 4 languages, adds 2 transport rows with source URLs and
   publishes; publish is refused with a listed problem when a language is empty, a transport row
   has no `sourceUrl`, `priceMin > priceMax`, a URL is a refused host (VFS / consulate) or a
   `DRAFT` marker remains (unit for `canPublishAirport` + integration).
3. Editing a published airport does not change what users see until it is published again.
4. A trip BAK → GE (TBS) with no transit shows cards for GYD (Uçuş) and TBS (Eniş) when both are
   published, and only GYD when TBS is a draft (web + mobile screenshot, unit for
   `tripAirports`).
5. A trip to TR shows both IST and SAW until the user picks "Eniş hava limanı: SAW"; then only
   SAW. A trip with transit DOH shows GYD → DOH → arrival in that order.
6. Transit card for AZ passport: with **no verified rule** shows "Tranzit qaydasını rəsmi saytda
   yoxlayın" + official link, never "viza lazım deyil" (unit: every input without a verified rule
   → `unknown`; a `seed-draft` rule is not exposed in the API). With a verified `airside_ok` rule
   shows the conditions text and source link.
7. Every price shows as a range with "təxmini" and the currency; with a user currency set, an
   extra "≈ X AZN" line when a rate exists, none when not.
8. No user page, API response or offline pack contains `lastVerifiedAt`, `verifiedBy`,
   `reviewNote` or staleness text (test greps the JSON and HTML).
9. Trip edit: `transitAirports` with 3 codes, an unknown code, or the departure airport → 400 with
   `fields: ["transitAirports"]`, localized error (az/en/ru/tr).
10. Offline pack: `?version=2` contains the published airport cards in the trip locale; without
    `version` the response is v1 and unchanged; a pack over 64 KB drops airports and sets
    `airportsOmitted` instead of returning 413 (unit + integration). Mobile offline mode shows the
    airport cards with no network (screenshot).
11. Public `/az/airport/gyd` renders the published guide (SSR, hreflang, in sitemap); a draft
    airport → localized 404.
12. Signed-out user on the airport page sees the AZ-passport transit line; signed-in user with
    another passport and no rule sees the "check the official site" line.
13. Watcher: a changed source hash flags the airport "needs review" with an admin notice; the
    published snapshot is unchanged (worker unit with mock fetcher).
14. Export lists each trip's `arrivalAirport` and `transitAirports`; trip / account deletion
    removes them.
15. Free and Premium users see the same feature.
16. i18n parity, lint, typecheck, unit + integration tests pass; smoke test extended (admin
    publishes GYD → trip page card → airport page → pack v2).

## Edge cases

- Origin not in the seed (user's home airport e.g. NAJ): no departure card; nothing breaks.
- Destination country not in `DESTINATION_AIRPORTS`: only departure / transit cards.
- Arrival city with no published airport and no transits: section hidden (no empty block).
- An airport unpublished after a pack was built: the pack keeps the old card until its next
  refresh (≤ 15 min on open).
- Admin deletes an airport a trip references in `transitAirports`: the code is ignored on read and
  removed on the next trip save.
- Transport price in a currency without a CBAR rate: only the local currency range is shown.
- Long texts: admin limits (terminals 1500, transport text 600, conditions 600 per language) keep
  the pack under the size limit with 3 airports.

## Risks

- **Wrong transit info → denied boarding**: the most serious risk. Mitigated by "unknown → check
  the official site" default, admin verification against a government / operator source,
  conditions text (airside only, hours, onward ticket), and a fixed disclaimer on every transit
  line ("Son qərarı aviaşirkət və sərhəd xidməti verir"). No rule content is written by this spec.
- **Zero content at launch**: seed has no content, so the feature is invisible until admins
  publish (owner decision 2).
- **Source access**: some operator / government sites block bots or are JS-only (as seen with
  ministry sites); then the watcher marks them "blocked" and admins check by hand.
- **Prices go stale** quickly: ranges + "təxmini" + 30-day admin review flag.
- **Pack compatibility**: v1 / v2 negotiation must ship in the API before the app update.
- **Cost / privacy**: none new; only airport codes stored on trips.

## Owner decisions

Decided by the owner on 27 Dec 2026. Where these differ from the sections above, **these win**.

1. **Seed airports — expanded.** The 9 airports (GYD, IST, SAW, DXB, SHJ, AUH, DOH, TBS, KUT)
   **plus every airport AZAL (Azerbaijan Airlines) serves from Baku**. azal.az sits behind a
   Cloudflare bot challenge, so the route list could not be read; it is **not bypassed**. The
   developer seeds a **candidate** AZAL list from general knowledge: codes, city codes, country,
   time zone and names only, `status draft` (hidden), `verifiedBy = "seed-draft"`, no content,
   each with the admin-only note **"AZAL route — verify on azal.az"** and a route-check flag.
   Admins confirm or delete each candidate by hand. Expect ~70 airports in admin. Additive model
   fields for this (admin-only, never in any API, page or pack):
   - `Airport.adminNote String?` (max 500) — free admin note; seeded with the text above.
   - `Airport.routeCheck RouteCheck?` with `enum RouteCheck { needed confirmed }` — `needed` on
     every AZAL candidate that is not in the original 9; `confirmed` after an admin confirms;
     `null` for airports added by hand. Confirm stores `routeCheckedBy` / `routeCheckedAt`
     (admin only). An airport with `routeCheck = needed` **cannot be published** (one more
     `canPublishAirport` problem: "AZAL route not confirmed").
   - Delete is allowed only for airports that were never published and that no trip references in
     `transitAirports` / `arrivalAirport`; otherwise the admin unpublishes instead.
   - `CITY_AIRPORTS` is built from the seeded rows (`cityCode`), so multi-airport AZAL cities
     work for the arrival picker.
   The 9 owner-picked airports keep `routeCheck = null` (owner chose them, whether or not AZAL
   flies there); an AZAL candidate that is already one of the 9 is not seeded twice. AC1 becomes:
   "Seed creates the 9 airports plus the AZAL candidates, all as drafts; every candidate has
   `routeCheck = needed` and the admin note; none is visible to users until confirmed and
   published."
2. **First content**: accepted (b) — a later "part B" run drafts content from official operator
   and government pages as drafts (`verifiedBy draft:agent`); admins publish. Nothing is
   auto-published.
3. **Transit airport detection**: accepted — the user picks 0–2 change airports on the trip,
   plus an optional arrival airport for multi-airport cities; no automatic guessing.
4. **Public airport pages**: accepted — `/[locale]/airport/[iata]`, SSR, sitemap, published only.
5. **Price display**: accepted — local-currency range marked "təxmini", plus "≈" in the user's
   currency when a CBAR rate exists.
6. **Free vs Premium**: accepted — free for everyone.
7. **Other passports**: accepted — AZ only in MVP.
8. **Offline pack**: accepted — pack v2 with airport cards and version negotiation.

9. **Designer open points (owner answers, 27 Dec 2026)** — these win over the Design section.
   1. **Offline pack**: up to **5** airport cards (departure + 2 transits + 2 arrival airports).
      When the 64 KB limit is hit, cards are dropped in this order: the **second arrival
      airport**, then the **departure**, then the first arrival airport, and the **transits
      last** (transit cards matter most; the later transit goes before the earlier one).
      `airportsOmitted: true` whenever at least one card was dropped. Only when the pack is still
      over 64 KB with no airport cards is it refused (413) as in v1.
   2. **AZAL candidate list**: seeded from general knowledge as hidden drafts — codes, city codes,
      country, time zone and names only (plus a city name for display), `routeCheck = needed`,
      `adminNote` "AZAL route — verify on azal.az". Domestic (NAJ, GNJ, GBB, LLK, ZTU, FZL, ZZE)
      and international AZAL destinations reasonably believed to be served from Baku in
      2025–2026. No terminals, transport, prices or transit rules are invented. azal.az is behind
      a Cloudflare challenge and is never bypassed; admins confirm or delete each candidate.
   3. **Breadcrumb**: the "Hava limanları" middle item is left out (no index page): "Ana səhifə /
      {name}".
   4. **Azerbaijani wording**: the arrival role is **"Eniş"** (not "Enmə"); the arrival picker is
      "Eniş hava limanı". Acceptance criterion 5 uses the same word.

## Design

Fits the existing trip page cards (`card` sections with `CardTitle` + lucide icon), the admin
visa-guide list (status pills, `PageTitle`, `Toast`, pill tabs) and the mobile `ui.tsx` set
(`Card`, `Chip`, `Notice`, `Loading`, `ErrorState`, `Button`). Status is always **icon + word**,
never colour alone.

### Where it lives

- **Trip page** (web `/[locale]/trips/[id]`, mobile `app/trips/[id].tsx`): section
  "Hava limanları" in the left column **directly under the flight/hotel card** ("Biletlər və
  otel"), above the visa card — the order of the journey. Not shown when no trip airport is
  published and the trip cannot pick a transit (no empty block).
- **Airport page** `/[locale]/airport/[iata]` (web, public) and `app/airport/[iata].tsx`
  (mobile stack screen, opens over the current tab). Reached from "Ətraflı" on each trip card,
  the sitemap / search engines and shared links. **Not** in the tab bar or the header (the tab
  bar stays Explore, Search, Prices, Visa, More); no airport index page in this run.
- **Trip form** (`trips/[id]/edit` web, trip edit screen mobile): new optional fieldset
  "Hava limanları" after the dates / origin fields.
- **Offline pack screen** (mobile `app/trips/offline`): same airport cards, after the flight /
  hotel block.
- **Admin** `/[locale]/admin/airports` (list) and `/[locale]/admin/airports/[code]` (editor);
  admin nav item "Hava limanları" after "Vizaya müraciət bələdçisi"; dashboard tile with three
  counters (below).

### Components

- Reuse: web trip `card` / `CardTitle`, `GuideStatusPills` (admin), `PageTitle`, `Toast`,
  `Field`, `inputCls`, `ConfirmButton`, `retry-button.tsx`; mobile `Card`, `Chip`, `Notice`,
  `Loading`, `ErrorState`, `Button`, `colors`.
- **New `AirportCard`** (web `components/airports/airport-card.tsx`, mobile
  `src/airport-card.tsx`): no existing card shows role + transit line + a price list; one shared
  layout so the trip page, airport page and offline pack look the same. Props: `airport`,
  `role?`, `variant: 'compact' | 'full'`, `labels`.
- **New `TransitLine`** (web + mobile, inside the card): the four transit states below; kept as
  its own component because the same line must be identical in all three places and is the
  safety-critical bit.
- **New `TransportRow`**: icon by kind, title, price + duration, text, link.
- **New mobile `AirportPicker`** (bottom sheet / modal with a search field and a list): the app
  has no list picker (home airport is a typed 3-letter field), and up to ~70 published airports
  is too many for chips. Web uses native `<select>` with `<optgroup>` by country instead — it is
  accessible, keyboard-friendly and Android's native picker on mid-range phones.

### Airport card (trip page, offline pack: `compact`)

Content order, top to bottom:

1. **Role chip + name**: chip with icon and word — `PlaneTakeoff` "Uçuş", `Repeat` "Aktarma",
   `PlaneLanding` "Eniş" (ink-50 chip, ink-700 text). Name as h3 "İstanbul hava limanı" with the
   code in muted tabular text "IST", city below in muted sm.
2. **Transit line** (`TransitLine`) — **only on `Aktarma` cards** (on departure / arrival cards
   it is not relevant and would confuse). States:
   - `airside_ok`: `ShieldCheck` + bold "Tranzit zonada qalsanız, viza lazım deyil" + the
     conditions text (e.g. hours, onward ticket) + link "Mənbə" (`ExternalLink`). Emerald-50
     box, emerald-800 text.
   - `conditional`: `AlertTriangle` + bold "Şərtlərdən asılıdır" + conditions + "Mənbə". Amber.
   - `visa_required`: `XCircle` + bold "Tranzit vizası lazımdır" + conditions + "Mənbə". Rose.
   - `unknown` (default, any unverified rule, other passports): `Info` + bold "Tranzit qaydasını
     rəsmi saytda yoxlayın" + link "Rəsmi sayt" (airport official link, else hidden). Ink-50 box
     — neutral, never green.
   - Always under it, muted xs: "Son qərarı aviaşirkət və sərhəd xidməti verir."
   - When the airport has a `cityNote` (IST ↔ SAW): a second muted line with `Info` icon.
3. **Terminals**: compact shows the first 2 lines (`line-clamp-2`) with "Ətraflı" handling the
   rest; full shows all, `whitespace-pre-line`.
4. **Getting to the city**: label "Şəhərə necə getmək", up to 3 `TransportRow`s in compact
   (cheapest first by `priceMin`, rows without price last), "+{n} variant" text in the "Ətraflı"
   link when more exist. Each row: kind icon (`TrainFront` metro / rail, `Bus` bus / shuttle,
   `CarTaxiFront` taxi, `MapPin` other) + kind word for screen readers, title (semibold),
   right-aligned price block:
   - "{min}–{max} {currency}" tabular (single value when equal), then the word chip
     "təxmini" (amber-50 / amber-800, same look as the budget "estimate" chip);
   - under it "≈ {min}–{max} {userCurrency}" muted, only when a rate exists and the currency
     differs;
   - "~{n} dəq" duration with `Clock`, when set;
   - no price → "Qiyməti rəsmi saytda yoxlayın".
   Full variant adds the text (where to find it, how to pay) and link "Rəsmi sayt".
5. **Footer row**: "Ətraflı" → airport page (text link, 44 px, `ChevronRight`), "Rəsmi sayt"
   (`ExternalLink`, new tab, `rel="noopener"`) when `officialUrl`.

Section layout: phone — cards stacked in journey order (Uçuş → Aktarma 1 → Aktarma 2 → Eniş),
each a full-width bordered block inside the section; desktop — the same stack in the 3/5 column
(cards are text-heavy; a grid would make transit lines hard to compare). Two arrival airports
(IST + SAW, none picked): both cards, then muted line "Hansı hava limanına enirsiniz? Seçin" →
trip edit (`#airports`).

Under the cards, when `transitPickable`: link row (44 px, `Plus` icon) "Aktarma var? Hava
limanını seçin" → trip edit `#airports`. When transits are already picked: "Hava limanlarını
dəyiş" in the section header (right, text button).

### Airport page (`full`)

Phone single column; desktop `max-w-3xl` centred (reading page, same as country pages).
Main action: **know how to get through and into town** — no primary button.

1. Breadcrumb "Ana səhifə / Hava limanları / {name}" (JSON-LD BreadcrumbList; the middle item is
   not a link because there is no index page — render it as text, or omit; developer's choice).
2. h1 "{name} ({code})", line "{city}, {country flag + name}".
3. **Transit card** "Tranzit (Azərbaycan pasportu)" (passport from profile; signed-out → AZ):
   `TransitLine` + disclaimer. Shown on every airport page (here it may be a transit airport for
   the reader). Signed-out: small link "Başqa pasport? Profildə seçin" → sign-in.
4. **Şəhərə necə getmək**: all transport rows, full variant, in admin order.
5. **Terminallar**: full text.
6. **Faydalı keçidlər**: official airport site, government transit page (`sourceUrl` of the rule)
   as link rows with `ExternalLink`.
7. Back link: from a trip (`?trip=` referrer, or `router.back()` on mobile) "Səfərə qayıt",
   otherwise none.

Mobile screen: same order in a `ScrollView`, header title = code ("IST"), back button by the
stack.

### Trip form — "Hava limanları" fieldset (`id="airports"`)

Main action stays **Save trip**.

- Legend "Hava limanları (istəyə bağlı)", hint "Aktarma etdiyiniz hava limanını seçsəniz, səfər
  planında onun tranzit qaydası və şəhərə yol göstəriləcək."
- **Eniş hava limanı** — only when the arrival city has > 1 published airport: radio chips
  ("Fərqi yoxdur / hamısını göstər", "İstanbul (IST)", "Sabiha Gökçen (SAW)"); 44 px, focus ring.
- **Aktarma 1** and **Aktarma 2** (the second appears after the first is set, with "+ İkinci
  aktarma" text button). Web: native `<select>` "Seçin" / "Aktarma yoxdur" first, then
  `<optgroup label="{country}">` with "{city} — {name} ({code})", countries sorted by name in the
  UI language; departure / arrival airports and the other pick are excluded. A "Sil" (`X`,
  `aria-label="Aktarmanı sil"`) button next to a set value. Mobile: field-looking `Pressable`
  (48 px) "Seçin" / "{city} ({code})" opening `AirportPicker`: search input on top (autofocus,
  matches code, city and name in all 4 languages, diacritics-insensitive), list rows 56 px
  "{flag} {city} — {name}" + code, grouped by country headers; "Aktarma yoxdur" as the first row.
  Empty search → "“{q}” tapılmadı. Bu hava limanı üçün hələ bələdçi yoxdur."
- Only **published** airports are pickable. None published → fieldset hidden entirely.
- Error (400 `fields: ["transitAirports"]`): rose ring on the field + "Bu hava limanını seçmək
  olmur. Başqasını seçin." (`airportGuide.form.transitError`).

### States (user side)

- **Loading**: trip page section uses the existing card skeleton (2 grey blocks, 96 px each);
  airport page is SSR (no spinner); mobile `Loading`.
- **Error** (trip airports failed while the trip loaded): inside the section, "Hava limanı
  məlumatı yüklənmədi." + `RetryButton` "Yenidən yoxla"; the rest of the trip page still shows.
  Mobile `ErrorState` with retry. Airport API error on mobile screen: `ErrorState`.
- **Empty**: no published airport for the trip → no section; if `transitPickable` only the link
  row "Aktarma var? Hava limanını seçin" is shown inside a slim card (it is the next step).
- **Not found / draft** (`/az/airport/xyz`): localized 404 page with link "Səfərlərim" and
  "Ana səhifə".
- **Signed out**: airport page works (AZ passport). Trip pages already require sign-in.
- **Offline (mobile pack)**: cards from the pack, "Ətraflı" hidden (no network), "Rəsmi sayt"
  links stay but get "(internet lazımdır)" muted suffix when offline. `airportsOmitted: true` →
  `Notice` "Hava limanı kartları paketə sığmadı. İnternet olanda səfəri açın."
- **Long text**: names wrap (`text-balance`, no truncation in h1); terminals clamp only in
  compact; transport titles wrap; price block never shrinks below its content (`shrink-0`) and
  moves under the title on < 360 px.
- **Many items**: up to 5 cards per trip (departure + 2 transits + 2 arrival airports when none
  is picked); compact caps transport at 3 rows each so the trip page stays scannable. Note for
  the developer: the pack's "≤ 3 airports" limit must become ≤ 5, or the pack keeps departure,
  transits and the picked / first arrival airport in that order and drops the rest.
- **No rate / same currency**: no "≈" line. **No price**: "Qiyməti rəsmi saytda yoxlayın".

### Admin — airport list (`/admin/airports`), built for ~70 rows

Main action: **work through what needs a decision** (route check, review, publish).

**Header**: `PageTitle` "Hava limanları" + `PrimaryLink` "+ Hava limanı əlavə et". Intro (muted,
max-w-3xl): "İstifadəçilər yalnız dərc olunmuş bələdçini görür. AZAL namizədlərini azal.az-da
yoxlayın, sonra təsdiqləyin və ya silin."

**Counters row** (also the dashboard tile): three buttons that set the filter —
"Marşrut yoxlanmalı {n}", "Yoxlanmalı {n}" (stale / source changed), "Dərc olunub {n}" /
"{total} hava limanı". Plain numbers from the DB, no invented targets.

**Toolbar** (sticky on desktop under the admin header; on phone it scrolls with the page):

- Search input (`type="search"`, label "Axtar", placeholder "Kod, şəhər və ya ölkə"): matches
  IATA code, city code, name in any language, country name; instant filter client-side (70 rows
  is small), also kept in `?q=` so links and reloads keep it. `/` focuses it (desktop hint in
  the placeholder only, not required).
- Filter pills (same style as visa-guide tabs, `aria-current`), kept in `?f=`:
  "Hamısı", "Marşrut yoxlanmalı (AZAL)", "Qaralama", "Dərc olunub", "Yoxlanmalı". Counts in each
  pill.
- Sort `<select>`: "Əvvəlcə diqqət tələb edənlər" (default: route check → source changed →
  unreachable → stale → draft → published, then code), "Kod (A–Z)", "Ölkə", "Son dəyişiklik".
- Result line `aria-live="polite"`: "{n} hava limanı göstərilir".

**List** — a dense row list, not the 2-column card grid (70 cards are too tall to scan):

- Desktop: `<table>` with a header row: checkbox · Kod · Hava limanı / şəhər · Ölkə · Status ·
  Məzmun · Əməliyyat. Rows 56 px, zebra-free, hover ink-50.
  - **Kod**: bold tabular "IST".
  - **Hava limanı**: az name, city below in muted xs.
  - **Ölkə**: flag + name.
  - **Status**: `GuideStatusPills` (status, review, "on the site") plus, when
    `routeCheck = needed`, an amber pill `Route` icon "AZAL: marşrutu yoxlayın".
  - **Məzmun**: muted xs "{t} nəqliyyat · tranzit: {state}" where state is "yoxlanılıb" /
    "qaralama" / "yoxdur" — so admins see empty candidates at a glance.
  - **Əməliyyat**: "Redaktə et" (`Pencil`); for route-check rows also inline "Təsdiqlə"
    (`Check`) and "Sil" (`Trash2`, rose text) buttons.
  - The admin note shows as a muted second line under the name with `StickyNote` icon
    ("AZAL route — verify on azal.az"), truncated to one line, full text in `title` and in the
    editor.
- Phone: each row becomes a stacked block (code + name line, pills line, note line, actions
  line), checkbox on the left at 44 px.
- Rows needing attention have the amber left border (`ring-amber-200` + 3 px `border-l`), as in
  the visa-guide list.

**Bulk flow** (for the AZAL candidates):

1. Row checkboxes (44 px hit area, label "{code} seç"), header checkbox "Göstərilənlərin
   hamısını seç" — selects **only the filtered, visible rows**.
2. When ≥ 1 selected, a **bulk bar** appears (sticky bottom on phone above the tab bar, sticky
   top of the table on desktop), `role="region" aria-label="Seçilənlər"`: "{n} seçilib" ·
   "Marşrutu təsdiqlə" · "Sil" · "Seçimi ləğv et".
3. **Marşrutu təsdiqlə** (bulk): confirm dialog (`ConfirmButton` pattern, native `<dialog>`,
   focus trapped, Esc closes) "{n} hava limanının AZAL marşrutu azal.az-da yoxlanılıb?" with the
   codes listed ("GYD, IST, …" up to 20, then "+{k}"), buttons "Bəli, təsdiqlə" / "Ləğv et".
   Sets `routeCheck = confirmed` and clears the AZAL note line (the note text stays in history /
   `adminNote` with "təsdiqləndi {date} {admin}" appended — admin only). Does **not** publish.
   Rows that are not `needed` are skipped and named in the result toast.
4. **Sil** (bulk): dialog "{n} hava limanı silinsin? Bu geri qaytarılmır." with the codes;
   button "Sil ({n})" rose. Rows that cannot be deleted (ever published, or used by a trip) are
   listed under "Bunlar silinmədi" with the reason ("dərc olunub — əvvəlcə dərcdən çıxarın" /
   "{k} səfərdə istifadə olunur") — partial success, never all-or-nothing silently.
5. Result: `Toast` "{a} təsdiqləndi, {b} keçildi" / "{a} silindi, {b} silinmədi"; selection
   cleared; filter and search kept, so the admin continues down the same list.
6. **No bulk publish**: each airport is published from its editor after the problem list is
   clean (safety content needs a look per airport). Bulk "Dərc et" is intentionally absent.

Server-side the bulk actions are one form post with the selected codes (works without JS: the
checkboxes are a form; JS only adds the sticky bar and instant search).

**Admin list states**

- Loading: server-rendered; client search is instant.
- Empty DB: "Hələ hava limanı yoxdur." + "+ Hava limanı əlavə et".
- Empty filter / search: "“{q}” üzrə heç nə tapılmadı." + text button "Filtri sıfırla".
- Filter "Marşrut yoxlanmalı" empty: "Bütün AZAL namizədləri yoxlanılıb." (`CheckCircle2`) +
  link "Qaralamalara bax".
- Action error: rose banner "Əməliyyat alınmadı. Yenidən cəhd edin." + the dialog stays open.
- Long names: wrap in the name cell; code column fixed width.

### Admin — editor (`/admin/airports/[code]`)

Same shape as the visa-guide editor: `PageTitle` "{code} — {name}" + status pills; sections in
this order:

1. **Route check box** (only when `routeCheck = needed`): amber `Notice`-style box "AZAL marşrutu
   təsdiqlənməyib. azal.az-da yoxlayın." with buttons "Marşrutu təsdiqlə" and "Sil" (same
   dialogs as bulk, for one airport). Publish is disabled while this is shown, with the reason in
   the problem list.
2. **Əsas**: code (read-only after create), city code, country, time zone, official URL, source
   URL, **Admin qeydi** (textarea, hint "Yalnız adminlər görür"), names in 4 languages.
3. **Language tabs** az / en / ru / tr (existing tab pattern, each tab shows a "✓" / "boş"
   marker in text): terminals (counter "{n}/1500"), city note.
4. **Nəqliyyat**: rows with kind select, 4-language title / text (600 counter), price min / max /
   currency, duration, official URL, source URL; "Yuxarı" / "Aşağı" buttons (44 px, labelled) for
   order, "Sil" per row; "+ Nəqliyyat əlavə et".
5. **Tranzit qaydaları**: one row per passport (AZ in MVP): status select, conditions (4
   languages), max hours, source URL, admin review note; "Təsdiqlə" (verify) as in passport rules;
   unverified rows show the pill "Təsdiqlənməyib — istifadəçiyə göstərilmir".
6. **Dərc et**: problem list (each problem a bullet with the field link) or "Dərc etməyə hazırdır";
   buttons "Qaralamanı saxla", "Dərc et", and "Dərcdən çıxar" when published (confirm dialog).

### Copy (i18n keys)

`airportGuide.*` (az / en / ru / tr):

| key | az | en | ru | tr |
| --- | --- | --- | --- | --- |
| sectionTitle | Hava limanları | Airports | Аэропорты | Havalimanları |
| role.departure | Uçuş | Departure | Вылет | Kalkış |
| role.transit | Aktarma | Change | Пересадка | Aktarma |
| role.arrival | Eniş | Arrival | Прилёт | Varış |
| transit.airsideOk | Tranzit zonada qalsanız, viza lazım deyil | No visa needed if you stay airside | Виза не нужна, если не выходить из транзитной зоны | Transit alanda kalırsanız vize gerekmez |
| transit.conditional | Şərtlərdən asılıdır | Depends on conditions | Зависит от условий | Koşullara bağlı |
| transit.visaRequired | Tranzit vizası lazımdır | Transit visa required | Нужна транзитная виза | Transit vize gerekli |
| transit.unknown | Tranzit qaydasını rəsmi saytda yoxlayın | Check the transit rule on the official site | Проверьте правило транзита на официальном сайте | Transit kuralını resmi sitede kontrol edin |
| transit.disclaimer | Son qərarı aviaşirkət və sərhəd xidməti verir. | The airline and border officers make the final decision. | Окончательное решение принимают авиакомпания и пограничная служба. | Son kararı havayolu ve sınır görevlileri verir. |
| transit.title | Tranzit ({passport} pasportu) | Transit ({passport} passport) | Транзит (паспорт: {passport}) | Transit ({passport} pasaportu) |
| source | Mənbə | Source | Источник | Kaynak |
| officialSite | Rəsmi sayt | Official site | Официальный сайт | Resmi site |
| needsNetwork | (internet lazımdır) | (needs internet) | (нужен интернет) | (internet gerekir) |
| terminals | Terminallar | Terminals | Терминалы | Terminaller |
| toCity | Şəhərə necə getmək | Getting to the city | Как добраться до города | Şehre nasıl gidilir |
| approx | təxmini | approx. | примерно | yaklaşık |
| approxUser | ≈ {amount} | ≈ {amount} | ≈ {amount} | ≈ {amount} |
| duration | ~{n} dəq | ~{n} min | ~{n} мин | ~{n} dk |
| noPrice | Qiyməti rəsmi saytda yoxlayın | Check the price on the official site | Цену уточняйте на официальном сайте | Fiyatı resmi sitede kontrol edin |
| more | Ətraflı | Details | Подробнее | Ayrıntılar |
| moreOptions | +{n} variant | +{n} more | ещё {n} | +{n} seçenek |
| pickTransit | Aktarma var? Hava limanını seçin | Changing planes? Pick the airport | Есть пересадка? Выберите аэропорт | Aktarma mı var? Havalimanını seçin |
| pickArrival | Hansı hava limanına enirsiniz? Seçin | Which airport do you land at? Choose | В какой аэропорт прилетаете? Выберите | Hangi havalimanına iniyorsunuz? Seçin |
| change | Hava limanlarını dəyiş | Change airports | Изменить аэропорты | Havalimanlarını değiştir |
| backToTrip | Səfərə qayıt | Back to trip | Назад к поездке | Geziye dön |
| otherPassport | Başqa pasport? Profildə seçin | Different passport? Set it in your profile | Другой паспорт? Укажите в профиле | Başka pasaport mu? Profilde seçin |
| links | Faydalı keçidlər | Useful links | Полезные ссылки | Faydalı bağlantılar |
| loadError | Hava limanı məlumatı yüklənmədi. | Airport details didn't load. | Не удалось загрузить данные аэропорта. | Havalimanı bilgileri yüklenemedi. |
| retry | Yenidən yoxla | Try again | Повторить | Tekrar dene |
| packOmitted | Hava limanı kartları paketə sığmadı. İnternet olanda səfəri açın. | Airport cards didn't fit in the pack. Open the trip when you're online. | Карточки аэропортов не поместились в пакет. Откройте поездку при наличии интернета. | Havalimanı kartları pakete sığmadı. İnternet varken geziyi açın. |
| form.legend | Hava limanları (istəyə bağlı) | Airports (optional) | Аэропорты (необязательно) | Havalimanları (isteğe bağlı) |
| form.hint | Aktarma etdiyiniz hava limanını seçsəniz, səfər planında onun tranzit qaydası və şəhərə yol göstəriləcək. | Pick the airport where you change planes to see its transit rule and how to get to town in your trip. | Выберите аэропорт пересадки — в поездке появятся правило транзита и дорога в город. | Aktarma yaptığınız havalimanını seçerseniz gezinizde transit kuralı ve şehre ulaşım gösterilir. |
| form.arrival | Eniş hava limanı | Arrival airport | Аэропорт прилёта | Varış havalimanı |
| form.arrivalAny | Fərqi yoxdur, hamısını göstər | Not sure — show all | Не важно — показать все | Fark etmez, hepsini göster |
| form.transit1 | Aktarma 1 | Change 1 | Пересадка 1 | Aktarma 1 |
| form.transit2 | Aktarma 2 | Change 2 | Пересадка 2 | Aktarma 2 |
| form.addSecond | + İkinci aktarma | + Second change | + Вторая пересадка | + İkinci aktarma |
| form.none | Aktarma yoxdur | No change | Без пересадки | Aktarma yok |
| form.choose | Seçin | Choose | Выбрать | Seçin |
| form.remove | Aktarmanı sil | Remove change | Убрать пересадку | Aktarmayı kaldır |
| form.search | Kod, şəhər və ya hava limanı | Code, city or airport | Код, город или аэропорт | Kod, şehir veya havalimanı |
| form.notFound | “{q}” tapılmadı. Bu hava limanı üçün hələ bələdçi yoxdur. | No match for “{q}”. There's no guide for this airport yet. | «{q}» не найдено. Для этого аэропорта пока нет справки. | “{q}” bulunamadı. Bu havalimanı için henüz rehber yok. |
| form.transitError | Bu hava limanını seçmək olmur. Başqasını seçin. | This airport can't be picked. Choose another one. | Этот аэропорт выбрать нельзя. Выберите другой. | Bu havalimanı seçilemez. Başka birini seçin. |
| kind.metro / rail / bus / shuttle / taxi / other | Metro / Qatar / Avtobus / Şattl / Taksi / Digər | Metro / Train / Bus / Shuttle / Taxi / Other | Метро / Поезд / Автобус / Шаттл / Такси / Другое | Metro / Tren / Otobüs / Servis / Taksi / Diğer |

`admin.airports.*` (az shown; en / ru / tr written by the developer in the same meaning, admin
copy follows the existing admin tone):

`title` Hava limanları · `add` + Hava limanı əlavə et · `intro` (above) · `search` Axtar ·
`searchPlaceholder` Kod, şəhər və ya ölkə · `filter.all` Hamısı · `filter.routeCheck` Marşrut
yoxlanmalı (AZAL) · `filter.draft` Qaralama · `filter.published` Dərc olunub · `filter.review`
Yoxlanmalı · `sort.attention` Əvvəlcə diqqət tələb edənlər · `sort.code` Kod (A–Z) ·
`sort.country` Ölkə · `sort.updated` Son dəyişiklik · `shown` {n} hava limanı göstərilir ·
`routePill` AZAL: marşrutu yoxlayın · `content` {t} nəqliyyat · tranzit: {state} ·
`select` {code} seç · `selectAll` Göstərilənlərin hamısını seç · `selected` {n} seçilib ·
`confirmRoute` Marşrutu təsdiqlə · `confirmRouteQ` {n} hava limanının AZAL marşrutu azal.az-da
yoxlanılıb? · `confirmRouteYes` Bəli, təsdiqlə · `delete` Sil · `deleteQ` {n} hava limanı
silinsin? Bu geri qaytarılmır. · `notDeleted` Bunlar silinmədi · `reasonPublished` dərc olunub —
əvvəlcə dərcdən çıxarın · `reasonTrips` {k} səfərdə istifadə olunur · `clear` Seçimi ləğv et ·
`toastConfirmed` {a} təsdiqləndi, {b} keçildi · `toastDeleted` {a} silindi, {b} silinmədi ·
`empty` Hələ hava limanı yoxdur. · `emptyFilter` “{q}” üzrə heç nə tapılmadı. · `resetFilter`
Filtri sıfırla · `routeDone` Bütün AZAL namizədləri yoxlanılıb. · `seeDrafts` Qaralamalara bax
· `actionError` Əməliyyat alınmadı. Yenidən cəhd edin. · `routeBox` AZAL marşrutu
təsdiqlənməyib. azal.az-da yoxlayın. · `adminNote` Admin qeydi · `adminNoteHint` Yalnız adminlər
görür · `problem.routeCheck` AZAL marşrutu təsdiqlənməyib · `unverifiedRule` Təsdiqlənməyib —
istifadəçiyə göstərilmir · `ready` Dərc etməyə hazırdır · `publish` Dərc et · `saveDraft`
Qaralamanı saxla · `unpublish` Dərcdən çıxar · dashboard `tile` Hava limanları: {route} marşrut
yoxlanmalı · {review} yoxlanmalı · {published}/{total} dərc olunub.

The seeded note text "AZAL route — verify on azal.az" is data (admin note), not an i18n key.
No numbers, prices, ratings or testimonials appear in copy; every number on screen comes from the
DB.

### Accessibility

- Contrast ≥ 4.5:1: transit boxes use the 800 text shades on 50 backgrounds (emerald / amber /
  rose / ink), the "təxmini" chip amber-800 on amber-50, muted text ink-500 on white (existing
  AA token); mobile uses `colors.success / successBg`, `warnText / warnBg`, `danger`.
- Meaning never by colour: every transit state and status pill has an icon **and** a word; role
  chips have words; transport kind icons have the kind word (visible on full, `sr-only` on
  compact).
- Headings: section h2 "Hava limanları", each card h3; airport page h1 → h2 per block.
- Touch targets ≥ 44 px: links "Ətraflı", "Rəsmi sayt", "Mənbə", radio chips, select / picker
  fields (48 px), row checkboxes, bulk bar buttons, reorder buttons.
- Labels: icon buttons have `aria-label` ("Aktarmanı sil", "Yuxarı köçür: {title}", "{code} seç");
  external links say "(yeni pəncərədə açılır)" in `sr-only`; prices read as "50 ilə 80 lira
  arası, təxmini" via a `sr-only` text next to the visual "50–80 TRY".
- Focus order: trip card top-to-bottom (name → source link → transport links → Ətraflı → Rəsmi
  sayt); trip form: arrival → transit 1 → remove → add second → transit 2 → Save. Admin list:
  search → filter pills → sort → select all → rows (checkbox → Redaktə → Təsdiqlə → Sil) → bulk
  bar (it is announced via `aria-live` "{n} seçilib" when it appears, not moved to). Dialogs trap
  focus, return it to the triggering button, Esc cancels.
- Mobile picker: search field gets focus on open, list rows are `accessibilityRole="button"` with
  "{city}, {name}, {code}"; result count announced; close button labelled "Bağla".
- Reduced motion: picker / bulk bar appear without slide animation when the OS asks.
- Table: `<th scope="col">`, caption `sr-only` "Hava limanları siyahısı"; on phone the stacked
  layout keeps the same reading order.
