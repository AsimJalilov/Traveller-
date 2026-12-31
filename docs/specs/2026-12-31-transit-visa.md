# Transit visa check ("Tranzit viza yoxlaması")

Status: **ready for design** (not blocked). Every rule is a hidden draft until an admin checks it
against an official source and publishes it. Owner answers are needed on the points in
"Owner decisions needed"; the defaults below are used until then.

## Idea

Owner: "Tranzit viza yoxlaması" — chosen from the post-MVP research
(`reports/MVP sonrası funksiya araşdırması.md`, section 2: "zəif pasportun gizli tələsi").
When a route connects in a third country, tell the traveller clearly, **before they book or
fly**, whether they need an airport transit visa (staying airside) or a visa / ETA to leave
the airport (landside: self-transfer, airport change, long or overnight layover).

## Problem and users

- **Who:** budget travellers with AZ, UZ, KZ, KG, GE, TR passports who buy cheap connecting
  tickets (via IST, DXB, DOH, FRA, LHR, JFK…), often on separate tickets.
- **Today:** global booking sites usually sell the ticket without checking transit rules. The
  traveller finds out at check-in that they need an ATV, a UK DATV or a US C-1 visa, and they
  are refused boarding. Our app checks the destination visa (VisaRule) but not the connection.
  The airport guide already has an `AirportTransitRule` table, but it is per airport only, has
  no landside / exemption logic, holds no rows, and is shown only on airport cards.
- **What changes:** one rule engine checks every connection of a route. The result appears
  where the decision is made: search cards, the Duffel offer page before payment, the trip page
  and a stand-alone checker. It only gives an answer when there is a published rule. Otherwise
  it says "Məlumat yoxdur, rəsmi saytı yoxlayın".
- **Example to check, not a fact yet:** the research notes say Uzbekistan is on the EU common
  ATV list. That note rests on Norway's UDI copy of Annex 12. An admin must confirm it against
  the EU Visa Code Annex IV on EUR-Lex and the current EC list before the UZ row is published.
  The notes did not confirm the ATV status of AZ, KZ, KG, GE or TR.

## Scope

1. **TransitRule data**, maintained by admins. One rule per passport country and place. The
   place is the Schengen area, a country, or optionally one airport. Each rule has a type,
   conditions, exemptions, optional validity dates, and source / verification fields. Seeded
   rows are **drafts only** (6 passports × main hubs) and are never published automatically.
2. **Core rule engine** (pure, client-safe): itinerary → connections → for each one airside
   or landside → matching rule → verdict, with reasons. Covers self-transfer detection,
   Schengen entry on an internal leg, home-country and destination-country connections,
   several connections, and held-visa exemptions.
3. **Where it shows:**
   - search result cards (badge only when action is needed),
   - Duffel offers list and offer page (a confirm step that blocks payment when a visa or ETA
     is needed),
   - trip page ("Tranzit" row in Hazırlıq, chip in the Səfərlər list),
   - tracked flights and the day-plan travel day,
   - airport cards (the old transit line, now from the engine),
   - stand-alone checker `/[locale]/transit` and the app screen.
4. **Held-visa question** per trip ("Etibarlı Şengen / ABŞ / Böyük Britaniya vizanız və ya
   yaşayış icazəniz var?"). Only visa codes are stored, encrypted. No documents, numbers or
   dates.
5. **Admin:** Tranzit qaydaları list and editor, Təsdiqlə və dərc et, 30-day "Yoxlanmalı" flag
   (admin only), source watcher flags, a gaps list (the most-checked place / passport pairs
   with no rule), and route preview with drafts.
6. **AI helper grounding:** published transit rules are added to the assistant context. The
   assistant never decides the verdict itself.
7. **One reminder** 14 days before departure when a trip connection still needs a visa or ETA.
8. Disclaimer and an official source link on every result. i18n in az/en/ru/tr. Metrics,
   privacy text, export and deletion. Kill switch.

## Out of scope (later)

- Automatic rule import or publishing from any source. Sherpa transit data can come later as an
  **admin-only hint** in the review queue (owner question 7).
- Seaport or land-border transit, and crew or diplomatic passports.
- Transit for other passengers on a booking with a different passport. We show a line saying
  so and link to the checker.
- Filtering weekend or holiday deals by transit result. Search cards from Travelpayouts do not
  name the connection airports.
- Offline pack lines (pack v4) and notices when a rule changes for an upcoming trip. Both later.
- Visa applications for the transit visa. We link to the official page only.

## Rules check

| Ground rule | How this spec meets it |
|---|---|
| No scraping or automation of VFS / TLS / BLS / consulates | Nothing is fetched to build rules. Admins type them from official pages. `sourceUrl` must pass `isAllowedGuideSource` (blocked hosts and booking paths are refused). The source watcher only hashes allowlisted government pages, as it does today. `wikipedia.org` (any subdomain) is refused for transit sources. |
| Adapters with mocks | No new external provider is needed. The engine reads our own DB. The mock Flight and Booking providers gain connection airports and transit scenarios. A later Sherpa hint goes behind `TransitHintSource` (mock + stub). |
| Every visa record: sourceUrl, lastVerifiedAt, verifiedBy; >30 days flagged in admin only | TransitRule has all three plus `verifiedByUserId`. `getFreshness()` (30 days) drives the admin "Yoxlanmalı" filter and dashboard count. **Users never see dates or staleness**: a stale published rule is still shown as is. |
| Minimum personal data, field encryption, deletion | Checker inputs are not stored. Trip held visas are kept as an encrypted list of codes. Analytics use no codes. Export and deletion cover the new field. |
| i18n az/en/ru/tr, none hard-coded | New `transit` namespace. Rule texts in 4 languages, and publishing needs all 4 when any text is set. |
| TypeScript strict, unit and integration tests | Engine unit tests. Repo, API and adapter tests with mocks. Smoke test steps. |
| Design: mobile-first, accessible | Status always shown as icon + word, never colour only. 44 px targets. Detailed in the design step. |
| AI helper: grounded, source + disclaimer, "I don't know" | Only published rules go into the context. The verdict comes from the engine. When there is no rule, the fixed "bilmirəm" text is used. |

## What exists (reuse)

- `packages/db/prisma/schema.prisma`:
  - `AirportTransitRule` + enum `AirportTransitStatus` (airside_ok / visa_required /
    conditional): **replaced** by TransitRule (see Changes). It is empty in the seeds.
  - `Trip.transitAirports` (0–2 user-picked IATA codes) and `Trip.arrivalAirport`.
  - `TrackedFlight` (encrypted `statusData` with departure/arrival airport + times).
  - `Booking.itinerary` (slices/segments JSON).
  - `VisaRule` (per passport × country, `altEntry`).
  - `CountryGroup` / `CountryGroupMember` `SCHENGEN` (29 members, with source).
  - `GuideStatus`, `ReviewReason` (stale / source_changed / source_unreachable).
- `packages/core/src/airports/guide.ts`: `tripAirports()` (journey order), `parseTripAirports`,
  `isVerifiedTransitRule`, `AIRPORT_SEED_VERIFIER`, transit rule zod schema (to be replaced).
- `packages/core/src/visa/alt-entry.ts`: `THIRD_COUNTRY_VISAS` (SCHENGEN, US, GB, CA, IE, AU,
  JP, NZ, KR, SG): reused as exemption and held-visa codes.
- `packages/core/src/visa/freshness.ts`: `getFreshness`, `staleCutoff` (30 days).
- `packages/core/src/visa-guide/sources.ts`: `isAllowedGuideSource`, `BLOCKED_GUIDE_HOSTS`,
  `BUILTIN_GUIDE_HOSTS` (gov.uk, travel.state.gov, EC, EUR-Lex), and the 7-day source watcher
  (`apps/worker/src/guide-sources.ts`), which already watches airport and transit sources.
- `packages/core/src/booking/types.ts`: `Offer.slices[].segments[]` (from, to, departAt,
  arriveAt, carrier, flightNumber). The Duffel adapter (`booking/providers.ts`) maps
  `marketing_carrier`. It also needs terminals and the operating carrier.
- `packages/core/src/travel/providers.ts`: `FlightQuote.transfers` only. Travelpayouts does not
  name the connection airports.
- `packages/core/src/compensation/airports-data.ts`: IATA → country for all airports
  (server-side). The `Airport` table has `cityCode` and `timeZone` for 136 airports.
- `packages/core/src/flight-alerts`: tracked flights, `matchBookingToTrip`.
- `packages/core/src/assistant/assistant.ts`: `AssistantContext`, `buildGroundingText`.
- Web: `components/search/trip-card.tsx` + `trip-card-menu.tsx`, `app/[locale]/book/*` +
  `components/booking/itinerary.tsx`, `app/[locale]/trips/[id]/page.tsx` (Hazırlıq rows),
  `components/airports/airport-card.tsx` (transit line), admin `airports`, `visa-rules`,
  `passport-rules` (the draft → Təsdiqlə pattern), `lib/rate-limit.ts`, `lib/track.ts`.
- Mobile: `app/trips/[id].tsx`, `app/trips/[id]/airports.tsx`, `airport-card.tsx`, Viza tab.
- i18n: `airportGuide.transit.*` (airsideOk, conditional, visaRequired, unknown, disclaimer,
  title, maxHours) are moved into the new `transit` namespace.
- Worker `trips.ts` (trip reminders + `TripReminderLog`).

## Changes

### Data model (`schema.prisma`)

```prisma
enum TransitPlaceKind { area country airport }
enum TransitScenario  { airside landside both }
enum TransitRuleType {
  airside_ok               // may change planes without a visa (airside)
  airside_visa_required    // ATV / DATV needed even airside
  landside_visa_required   // a visa is needed to leave the airport (or no airside transit exists, scenario both)
  visa_free_transit_hours  // may leave / stay up to maxHours without a visa
  eta_required             // ETA / eTA / ESTA-type authorisation (etaName, applyUrl)
}

/// Transit rule for a passport at a place. Users see it only when verifiedBy is not a draft marker
/// ("seed-draft" or "draft:*") and type is set.
model TransitRule {
  id                  String            @id @default(cuid())
  passportCountryCode String            @db.VarChar(2)
  placeKind           TransitPlaceKind
  areaCode            String?           @db.VarChar(20) // "SCHENGEN" (CountryGroup.code)
  countryCode         String?           @db.VarChar(2)
  airportCode         String?           @db.VarChar(3)  // optional, for airport-specific rules
  scenario            TransitScenario
  type                TransitRuleType?  // null only on drafts ("needs admin input")
  maxHours            Int?              // 1–720; required for visa_free_transit_hours
  /// { sameTerminalOnly?, onwardTicketRequired?, sameDayOnly?, noAirportChange? }
  conditions          Json              @default("{}")
  conditionsText      Json?             // { az, en, ru, tr } max 600 each
  /// THIRD_COUNTRY_VISAS codes whose valid visa exempts, e.g. ["SCHENGEN","US","CA","JP"]
  exemptVisas         String[]          @default([])
  exemptResidence     String[]          @default([]) // residence-permit codes (same code list + "EEA")
  exemptionText       Json?             // { az, en, ru, tr } max 600 each
  etaName             String?           @db.VarChar(40) // "UK ETA", "ESTA", "eTA"
  applyUrl            String?           // official application page only (allowlisted, never VFS/TLS/BLS)
  validFrom           DateTime?         @db.Date // for announced changes (UK ETA, ETIAS)
  validUntil          DateTime?         @db.Date
  sourceUrl           String            // official page; "" on drafts that need input
  lastVerifiedAt      DateTime
  verifiedBy          String
  verifiedByUserId    String?
  reviewReason        ReviewReason?     // from the source watcher
  reviewSince         DateTime?
  adminNote           String?           // admin only, max 500, never in any API
  createdAt           DateTime          @default(now())
  updatedAt           DateTime          @updatedAt

  @@unique([passportCountryCode, placeKind, areaCode, countryCode, airportCode, scenario, validFrom])
  @@index([passportCountryCode])
  @@index([lastVerifiedAt])
}
```

- Postgres treats NULLs as distinct, so the `@@unique` alone does not stop duplicates. The repo
  also checks uniqueness on save, with `COALESCE` keys, or uses a partial unique index added by
  SQL in `schema-sync`.
- Integrity checks live in zod and are mirrored in the repo:
  - `area` needs `areaCode` only; `country` needs `countryCode`; `airport` needs
    `airportCode` + `countryCode`.
  - The type must fit the scenario: `airside_*` → airside; `landside_visa_required` →
    landside or both; `visa_free_transit_hours` → landside or both and needs `maxHours`;
    `eta_required` → any.
  - Validity ranges must not overlap for the same key.
- `Trip.transitHeldVisas String?`: AES-GCM encrypted JSON
  `{ v: ThirdCountryVisa[], r: string[], none?: true }`. `null` = not asked.
- `Segment` (core type, stored in `Booking.itinerary`) gets optional `fromTerminal`,
  `toTerminal`, `operatingCarrier` and `stops` (airport codes of technical stops). These are
  read from Duffel `origin_terminal`, `destination_terminal`, `operating_carrier` and `stops`.
- **Replace `AirportTransitRule`:**
  - Step 1 adds TransitRule. A one-off script copies any existing rows: `airside_ok` →
    airside_ok, `visa_required` → airside_visa_required, `conditional` → draft with
    `type null` and a note. The airport card and editor then read TransitRule.
  - Step 2, after the count check (owner question 6), drops the old table and enum. This is a
    destructive diff, so it runs only through `db:deploy` with the empty-table guard.
- No change to `VisaRule`.

### Core (`packages/core/src/transit/`, pure, client-safe, unit-tested)

- `types.ts`:

  ```ts
  type Verdict = 'visa_required' | 'eta_required' | 'conditional' | 'unknown' | 'ok';
  // severity: visa_required > eta_required > conditional > unknown > ok

  interface Leg {
    from: string; to: string;
    departAt?: string; arriveAt?: string;
    fromTerminal?: string; toTerminal?: string;
    ticket?: string;
    stops?: string[];
  }
  // ticket = grouping key; legs with different keys = separate tickets; undefined = unknown

  interface CheckInput {
    passport: string;
    slices: Leg[][];
    destinationCountry?: string;
    heldVisas?: ThirdCountryVisa[] | null;
    heldResidence?: string[] | null;
    leavesAirport?: boolean;
    travelDate: string;
  }

  interface ConnectionResult {
    airport: string; country: string; area?: 'SCHENGEN';
    layoverMinutes: number | null;
    scenario: 'airside' | 'landside';
    reasons: Reason[];
    verdict: Verdict;
    rule?: PublicTransitRule;
    derivedFrom?: 'visa_rule';
    exemptionApplied?: string;
    exemptionWouldHelp?: string[];
    alternate?: { scenario: 'landside'; verdict: Verdict; rule?: PublicTransitRule };
    skipped?: 'home_country' | 'destination_entry';
  }
  ```

  `Reason` values: `airport_change` | `separate_tickets` | `ticket_unknown` | `long_layover` |
  `overnight` | `leaves_airport` | `no_airside_transit` | `schengen_entry` | `terminal_change` |
  `max_hours_exceeded` | `technical_stop`.
- `connections(slices)`:
  - A connection is the point between two consecutive legs of a slice. The airport is
    `leg[i].to`. When `leg[i].to ≠ leg[i+1].from`, the connection is an **airport change**
    (both codes, landside).
  - The layover runs from `leg[i].arriveAt` to `leg[i+1].departAt`. Same-airport local times
    are subtracted directly. With an airport change, times are normalised through the `Airport`
    time zone; if the time zone is unknown, the layover is `null`.
  - Technical stops (`stops`) are not connections. A stop in a country whose rule has
    `scenario both` (e.g. US) adds a `technical_stop` → conditional line.
- `scenarioFor(connection, rule?)`: **landside** when any of these holds:
  - airport change,
  - separate tickets (different `ticket` keys),
  - `leavesAirport`,
  - layover ≥ `TRANSIT_LANDSIDE_HOURS` (12, owner question 4), or > `rule.maxHours` when the
    rule sets it,
  - overnight: the layover covers local 00:00–05:00 and is ≥ 4 h (constants exported).

  When ticketing is unknown (manual tracked flights, picked trip airports), the result is
  **airside**, with `alternate` = the landside result, and the line
  "Ayrı biletlərlə uçursunuzsa: …".
- `matchRule(rules, passport, connection, scenario, date)`: published rules only, valid on the
  date. Precedence: **airport > country > area (SCHENGEN, when the country is a member)**. For
  each place the scenario must match exactly, then `both`.
- `derive(visaRule)`, used only when no transit rule matches (owner question 11):
  - transit country's VisaRule is `visa_free` → `ok` for both scenarios, `derivedFrom: visa_rule`;
  - `eta` → `eta_required` for landside;
  - `visa_required` / `evisa` / `visa_on_arrival` → landside `visa_required` (or `conditional`
    for VoA / e-visa, with that wording);
  - airside with a non-free VisaRule → `unknown`. **Never `ok` without a published rule.**
- Verdict for a matched rule:
  - `airside_ok` → ok (or conditional when a condition can't be confirmed, e.g.
    `sameTerminalOnly` with a terminal change or unknown terminals);
  - `*_visa_required` → visa_required, or **ok with `exemptionApplied`** when a held visa or
    residence code is in the exemptions;
  - if the held visas are unknown (`null`) and an exemption exists → `conditional` +
    `exemptionWouldHelp` (this triggers the question);
  - `visa_free_transit_hours` → ok if the layover is ≤ maxHours, visa_required if it is longer,
    conditional if the layover is unknown;
  - `eta_required` → eta_required (+ etaName, applyUrl).
- **Special cases, in this order:**
  1. The connection country is the passport country → `skipped: home_country`, no line.
  2. The connection country is the slice's final destination country → `skipped:
     destination_entry`. The normal destination VisaRule covers it, with a note "giriş X-də
     olur".
  3. **Schengen entry:** when a slice has two consecutive Schengen airports (an internal leg,
     e.g. TAS→FRA→MUC→JFK), the first Schengen airport is the entry point. The verdict comes
     from the VisaRule of that country (Schengen visa), with reason `schengen_entry` and the
     copy "Tranzit vizası kifayət deyil — Şengen vizası lazımdır". The same applies when the
     final destination is Schengen and the connection is at another Schengen airport. The
     destination VisaRule already says "visa required"; the line only adds where the border
     check happens.
  4. A connection airport missing from the country table → `unknown`.
- `summarize(results)`: the worst verdict plus a count of connections. It is the input for
  badges.
- `text.ts`: picks the reason and verdict copy keys and the localized rule text (fallback
  en → az, as in `altConditions`).

### DB repos (`packages/db/src/repositories/transit.ts`)

- `publishedTransitRules(db, passport)`: cached per passport in Redis, 10 min, busted on
  publish.
- Admin: `listTransitRules(filters)`, `saveTransitRuleDraft`, `verifyAndPublish(id, admin)`
  (sets `lastVerifiedAt = now`, `verifiedBy = admin name`, `verifiedByUserId`, clears
  `reviewReason`), `deleteTransitRule`, `duplicateForPassports(id, codes[])` (copies as drafts),
  `transitRuleSources()` (for the watcher).
- `setTripHeldVisas(tripId, value)` encrypts. It is read in `trips.ts`. Export adds the
  decrypted codes, and deletion goes with the trip / account (cascade).
- Gaps counter: Redis `transit:gap:{yyyy-mm-dd}` hash `{passport}:{placeCode}` → count, TTL
  31 days. **No user ids.** It is written whenever a check returns `unknown`.

### Web lib (`apps/web/src/lib/transit.ts`)

- `checkOffer(offer, passport, held)` → legs from `offer.slices`, with one ticket key per
  offer.
- `checkTrip(trip, flights, bookings)` → it builds the legs:
  - from the trip's Bookings (one ticket per booking),
  - then from TrackedFlights (consecutive flights whose arrival airport = the next departure
    airport, or another airport of the same `cityCode`, with a gap ≤ 48 h; ticket key = the
    booking id or unknown),
  - else from the picked `transitAirports` (airports only, no times, ticketing unknown).

### API (`/api/v1`, bearer as today; `Cache-Control: no-store` on personal data)

- `POST /api/v1/transit-check` is public. Body: passport, slices (airports + optional local
  times / layover bucket), `leavesAirport`, `separateTickets`, `heldVisas`, travelDate. It
  returns `ConnectionResult[]` + summary + disclaimer key. Rate limits: 30 per 10 min per IP,
  60 per user. Request values are never logged.
- `GET /api/v1/trips/[id]/transit` → results for the trip (404 for others' trips).
- `PATCH /api/v1/trips/[id]` gains `transitHeldVisas` (`{ visas: [], residence: [], none }`),
  400 `held_visas_invalid`.
- Search (`/api/v1/search`) and weekend cards gain `flight.transit?: { verdict, airports }`,
  only when the provider returned connection airports.
- `GET /api/v1/config` gains `transitCheckEnabled` (`TRANSIT_CHECK_ENABLED`, default true once
  launched; owner question 8).

### Adapters and mocks

- `FlightQuote.connectionAirports?: string[]`. The mock fills it deterministically for
  `transfers ≥ 1` (e.g. IST, FRA, LHR, JFK by destination). Travelpayouts leaves it undefined.
- `MockBookingProvider` scenario offers, picked by destination:
  - FRA airside (UZ → visa required),
  - IST short (ok),
  - LHR (needs rule),
  - JFK (no airside → visa required),
  - airport change LHR→LGW,
  - overnight DXB,
  - Schengen internal FRA→MUC→JFK,
  - two connections IST + DOH,
  - codeshare (marketing ≠ operating),
  - terminal change.
- The Duffel adapter maps terminals, the operating carrier and stops. A contract test uses a
  recorded fixture.

### Web pages and components

- `components/transit/transit-badge.tsx`: icon + word.
  - visa_required: rose `XCircle` "Tranzit vizası lazımdır".
  - eta_required: amber "ETA lazımdır".
  - conditional: amber "Şərtlidir".
  - unknown: ink `Info` "Məlumat yoxdur".
  - ok: emerald `ShieldCheck` "Tranzit vizası lazım deyil". Shown only on detail views and
    only from a verified rule or a derived visa-free VisaRule.
- `components/transit/transit-result.tsx`: one row per connection with:
  - airport + country,
  - layover ("2 s 40 dəq" / "gecə"),
  - scenario words ("Tranzit zonada" / "Hava limanından çıxış"),
  - reasons as plain sentences,
  - rule text, exemption line, ETA apply link,
  - "Rəsmi mənbə" link (`sourceUrl`),
  - disclaimer "Son qərar aviaşirkət və sərhəd orqanınındır."
- `components/transit/held-visas-question.tsx`: the question and visa chips (multi-select),
  "Heç biri", "Sonra".
- **Search cards:**
  - When `flight.transit` is present and the verdict is visa / ETA / conditional → a badge
    under the flight line.
  - When it is unknown → a small ink chip "Tranzit: yoxlayın".
  - **No green on cards.**
  - With transfers ≥ 1 but no airports (Travelpayouts) → no badge, and the "…" menu gets
    "Tranzit vizasını yoxla", which opens the checker prefilled with the passport, origin and
    destination.
- **Duffel:**
  - `/book` offer list: a badge per offer (as on the cards, no green).
  - `/book/[offerId]`: a "Tranzit" section between the summary and CheckoutForm, with the full
    result incl. green.
  - With visa_required or eta_required (after exemptions), CheckoutForm shows a required
    checkbox "Bu aktarma üçün lazımi vizam / icazəm var və ya alacağam" before "Ödə". The
    server action re-runs the check and returns `transit_ack_required` when the ack is missing.
  - Unknown → a notice, not blocking. A line "Yoxlama {passport} pasportu üçündür. Digər
    sərnişinlərin pasportu fərqlidirsə, ayrıca yoxlayın" links to the checker.
- **Trip page:**
  - The Hazırlıq row "Tranzit" (closed row with the worst badge) shows only when the trip has
    connections. It opens the per-connection list and the held-visas question.
  - The Səfərlər list chip shows only for visa / ETA / conditional.
  - The tracked flights screen shows the result under a connection pair.
  - Day plan (after the day-plan work lands): on the travel day, a read-only line above the
    items, "Aktarma IST · 3 s 20 dəq · {verdict}". It shows only when connections with times
    exist.
- **Airport card:** the transit line uses the engine (airport → country → area) for the user's
  passport, airside, without times.
- **Checker `/[locale]/transit`:**
  - Open to guests (owner question 1), SSR shell, indexable, in sitemap and hreflang. Results
    are client-side via the API and are never in the URL.
  - Fields: passport (profile default; guests pick), from, 1–3 connection airports, to;
    per connection the layover (< 6 h / 6–12 h / 12–24 h / > 24 h / gecə / bilmirəm), a
    "Hava limanını dəyişirəm / ayrı biletlər / şəhərə çıxacağam" toggle, held visas chips,
    travel date (default today + 30).
  - Linked from the Viza hub row "Tranzit vizası yoxlaması", the Bələdçilər hub, search card
    menus and airport pages.
- **Admin `/[locale]/admin/transit-rules`:**
  - List filters: passport, place, type, draft / published, Yoxlanmalı (> 30 days),
    source_changed / unreachable, needs input (type null / no source).
  - Editor: all fields, condition flags, 4-language texts, exemption chips, ETA,
    validFrom / Until, source (allowlist check with the reason shown), admin note. Buttons
    "Qaralama kimi saxla" (hides a published rule only after a confirm) and "Təsdiqlə və dərc
    et" (needs a type, an allowed https source, and all 4 languages for any text set).
  - Duplicate to other passports (as drafts).
  - "Boşluqlar" tab: top 20 gap pairs over 7 / 30 days.
  - Route preview with drafts marked "QARALAMA".
  - The dashboard counts drafts, Yoxlanmalı rows and source changes. The airport editor's
    "Tranzit qaydaları" section lists that airport's rules with links to the new editor.

### Mobile (`apps/mobile`)

- Trip screen "Tranzit" row → transit screen (results, held-visas chips).
- Checker screen from the Viza tab and Bələdçilər.
- Search card "…" item, and a badge when `flight.transit` is present.
- Airport card line from the engine. It uses the API only, with no rules on the device.

### Worker

- `guide-sources` watcher: adds `transitRuleSources()` and sets `reviewReason` /
  `reviewSince` on changed or unreachable sources. It only flags and never edits or unpublishes.
- `trips` reminders: kind `transit`, 14 days before departure, once (`TripReminderLog`). It is
  sent only when the trip result is visa_required / eta_required after exemptions. It follows
  the trip's reminder switches. Text: "{airport} aktarması üçün {pasport} pasportu ilə viza /
  ETA lazım ola bilər. Yoxlayın." + trip link.

### AI helper

- `AssistantContext.transit?: { airport, country, scenario, type, maxHours, conditionsText,
  exemptionText, sourceUrl }[]`: published rules for the passport at the trip's connections.
  On the checklist page it holds the passport's rules for the destination's main hubs.
- The system text says: verdicts come only from these rows, always cite `sourceUrl`, and add
  the disclaimer. When there is no row, use the fixed "Bilmirəm, rəsmi saytı yoxlayın".
  Fact check: any visa / no-visa claim must match a row, else the template text is used.

### i18n (`transit` namespace, az shown; en/ru/tr in the files)

- `verdict.visa_required` "Tranzit vizası lazımdır" · `verdict.eta_required` "{eta} lazımdır" ·
  `verdict.conditional` "Şərtlidir" · `verdict.unknown` "Məlumat yoxdur, rəsmi saytı yoxlayın" ·
  `verdict.ok` "Tranzit vizası lazım deyil".
- `scenario.airside` "Tranzit zonada qalırsınız" · `scenario.landside` "Hava limanından
  çıxırsınız".
- Reasons:
  - `airport_change` "Hava limanı dəyişir: {from} → {to}. Sərhəddən keçməli olacaqsınız."
  - `separate_tickets` "Ayrı biletlər: baqajı götürüb yenidən qeydiyyatdan keçməlisiniz."
  - `ticket_unknown` "Ayrı biletlərlə uçursunuzsa: {verdict}"
  - `long_layover` "Aktarma {hours} saatdan uzundur."
  - `overnight` "Gecə aktarması."
  - `no_airside_transit` "Bu ölkədə tranzit zona yoxdur: hər kəs sərhəddən keçir."
  - `schengen_entry` "Şengen ərazisinə {airport}-da daxil olursunuz. Tranzit vizası kifayət
    deyil — Şengen vizası lazımdır."
  - `terminal_change` "Terminal dəyişir: şərtləri yoxlayın."
  - `max_hours` "Ən çox {n} saat."
- Skipped connections: `skipped.destination_entry` "Giriş {country}-da olur — ölkənin viza
  qaydasına baxın."
- Exemptions:
  - `exemption.applied` "Etibarlı {visa} vizanız olduğu üçün tranzit vizası lazım deyil."
  - `held.question` "Etibarlı Şengen, ABŞ, Böyük Britaniya və ya başqa vizanız, yaşayış
    icazəniz var?"
  - `held.none` "Heç biri"
  - `held.later` "Sonra"
  - `held.note` "Yalnız ölkə seçimi saxlanılır, sənəd yox."
- `source` "Rəsmi mənbə" · `disclaimer` "Son qərar aviaşirkət və sərhəd orqanınındır."
- Booking:
  - `book.ack` "Bu aktarma üçün lazımi vizam / icazəm var və ya alacağam"
  - `book.ackError` "Davam etmək üçün təsdiqləyin."
  - `book.otherPassengers` (see above)
- Checker: `checker.*` (title "Tranzit vizası yoxlaması", fields, layover buckets, empty state
  "Aktarma hava limanı əlavə edin").
- Reminder text, the cards' `cardChip` "Tranzit: yoxlayın" and the menu item
  `menu` "Tranzit vizasını yoxla".
- Admin `admin.transitRules.*`.
- Remove `airportGuide.transit.*` after the move. The parity lint guards all 4 files.

### Privacy

- Policy paragraph (4 languages): the checker sends the passport country and airports to our
  server to compute the result, and nothing is saved. On a trip, the visa countries you mark are
  saved encrypted and removed with the trip or account. Counts of checks without data are kept
  for 31 days without any user link.
- Export: `trips[].transitHeldVisas`. Deletion: trip / account cascade.
- Analytics: no passport or airport codes.

### Metrics (PostHog via `track`, no codes)

- `transit_check` {surface: checker | search | offer | trip | airport, verdict, connections}.
- `transit_held_visas_set` {count}.
- `transit_source_click` {surface}.
- `transit_ack` {surface: offer}.
- `transit_book_after_warning` {verdict} (server-side, from the order action).
- Admin numbers (DB, not PostHog): published rules per passport, the share of `unknown`
  results (gaps counter / all checks counter), stale count.
- Goals to watch, not promise: unknown share falls week by week after launch; no Duffel booking
  without an ack when a visa is needed.

## Seed drafts (`packages/db/prisma/seed-transit-drafts.ts`, hidden, `verifiedBy "seed-draft"`)

Every row is a **proposal** for an admin to verify, never shown until published. The
`adminNote` states what to confirm and on which official page. Where nothing reliable is known,
`type` is `null` ("needs admin input"). Rows already edited by an admin are never overwritten
(fingerprint as in the airport seeds).

| Place | Passports | Scenario | Proposed type (to verify) | Official source to use |
|---|---|---|---|---|
| SCHENGEN area | UZ | airside | airside_visa_required, exemptions per Visa Code Art. 3(5) (valid visa of a member state, EEA, CA, JP, US; listed residence permits) | EUR-Lex Visa Code Annex IV (`eur-lex.europa.eu/eli/reg/2009/810/oj`, consolidated), EC Annex 7B (`home-affairs.ec.europa.eu/document/download/7337515c-60a1-4510-b639-80de714f543e_en`) |
| SCHENGEN area | AZ, KZ, KG, TR | airside | null: confirm the common list does not include them | same |
| SCHENGEN area | GE | airside | null: visa-free for Schengen per VisaRule → engine derives ok; admin confirms and notes ETIAS `validFrom` when officially dated | same + EC ETIAS page |
| DE, FR, NL, AT, PL (country) | all 6 | airside | null: check the **national ATV additions** of each state; delete the row if equal to the area row | auswaertiges-amt.de, france-visas info pages on diplomatie.gouv.fr (not the application site), netherlandsworldwide.nl/…/airport-transit-visa, bmeia.gv.at, gov.pl |
| GB (country; LHR) | all 6 | airside | null: check the Direct Airside Transit Visa list | gov.uk/transit-visa, Immigration Rules Appendix Visitor: DATV list |
| GB (country) | all 6 | landside | null: Visitor in Transit visa / transit-without-visa concession, exemptions (e.g. valid AU/CA/NZ/US/EEA visas — confirm) | gov.uk/transit-visa |
| GB (country) | all 6 | both | ETA rows only if a passport is ETA-eligible: confirm, and note the airside ETA position with `validFrom` | gov.uk ETA guidance |
| US (country; JFK…) | all 6 | both | landside_visa_required with reason no_airside_transit (C-1 or B visa; none of the six is a Visa Waiver country — confirm) | travel.state.gov transit visa page, cbp.gov ESTA |
| CA (country; YYZ) | all 6 | both | null: transit visa vs eTA vs TWOV / CTP eligibility | canada.ca IRCC transit page |
| TR (country; IST, SAW) | AZ, UZ, KZ, KG, GE | airside | null: confirm the airside transit rule (landside is derived from VisaRule) | mfa.gov.tr visa information |
| AE (country; DXB, AUH, SHJ) | all 6 | airside | null: confirm airside rule and 48/96 h transit visa options | u.ae, icp.gov.ae, gdrfad.gov.ae |
| QA (country; DOH) | all 6 | airside | null | portal.moi.gov.qa, visitqatar.com (official board) |
| AZ (country; GYD) | UZ, KZ, KG, GE, TR | airside | null: AZAL connects Central Asia to Europe via GYD | migration.gov.az, evisa.gov.az info page |

That is about 70 rows. The URLs are candidates; the admin opens and confirms each one, and its
host must be on (or added to) the guide allowlist. **No consulate appointment systems, VFS, TLS,
BLS or Wikipedia.**

## Acceptance criteria

1. With no published TransitRule, a UZ user checking TAS → FRA → JFK in the checker sees FRA
   "Məlumat yoxdur, rəsmi saytı yoxlayın" and JFK "Məlumat yoxdur". The page has no green
   anywhere.
2. After an admin publishes UZ × SCHENGEN airside `airside_visa_required` with a EUR-Lex source,
   the same check shows FRA "Tranzit vizası lazımdır" with a "Rəsmi mənbə" link to that URL and
   the disclaimer. The page shows no verification date.
3. The same UZ user who marks a valid US visa sees FRA "Etibarlı ABŞ vizanız olduğu üçün tranzit
   vizası lazım deyil" in green (US is in the rule's exemptions). Marking only GB does not
   change the red verdict when GB is not in the exemptions.
4. With an exemption on the rule and held visas not answered, the result is "Şərtlidir" and the
   held-visas question is shown.
5. An AZ user with a published AZ×TR visa-free VisaRule and no TR transit rule, checking GYD →
   IST (6 h) → AMS (destination NL), sees IST green "lazım deyil" (derived). No line appears for
   AMS as a transit.
6. With an airport change (LHR arrival, LGW departure), the connection is landside with the
   reason "Hava limanı dəyişir". The landside rule or the derived VisaRule decides.
7. A 14 h layover, or one covering 00:00–05:00 local time and lasting ≥ 4 h, is evaluated as
   landside and shows the matching reason.
8. TAS → FRA → MUC → JFK for UZ shows FRA as the Schengen entry: "Tranzit vizası kifayət deyil —
   Şengen vizası lazımdır". The verdict comes from the DE VisaRule, not the ATV rule.
9. A TR passport connecting at IST shows no IST line (home country). A GE passport connecting at
   TBS likewise.
10. Two connections (IST + DOH) show two rows. The badge shows the worst verdict.
11. Any JFK connection for the six passports, once the US row is published, shows "Tranzit
    vizası lazımdır" with "Bu ölkədə tranzit zona yoxdur", even with a 2 h layover.
12. Search cards (mock) with connection airports and a visa_required result show the red badge.
    With unknown they show the "Tranzit: yoxlayın" chip, and with ok no badge. Travelpayouts
    cards with transfers ≥ 1 show no badge and have "Tranzit vizasını yoxla" in "…", which opens
    the checker prefilled.
13. On `/book/[offerId]` with visa_required, "Ödə" fails without the ack checkbox (client and
    server, `transit_ack_required`). With the ack ticked, the order goes through. With unknown,
    only the notice shows and payment is not blocked.
14. The trip page shows the "Tranzit" row only when the trip has connections (picked airports,
    tracked flight pairs or a booking). Without times, the row shows the airside verdict plus
    the "Ayrı biletlərlə uçursunuzsa: …" line.
15. The Səfərlər list shows the transit chip only for visa / ETA / conditional.
16. Held visas saved on a trip are stored encrypted, appear in the data export, and are gone
    after trip or account deletion. Changing them updates the trip result at once.
17. A rule with `validFrom` in the future is not used for a trip before that date and is used
    for a trip after it.
18. Admin: a draft (type null or empty source) cannot be published, and the reason is shown. A
    source on a blocked host (vfsglobal.com, tlscontact.com…) or wikipedia.org is refused.
    Publishing sets lastVerifiedAt / verifiedBy. A rule older than 30 days appears under
    Yoxlanmalı in admin and still shows unchanged to users.
19. The source watcher marks a TransitRule `source_changed` when the page hash changes. The rule
    stays published and the admin sees the flag.
20. A guest can use the checker (default). The 31st check in 10 minutes from one IP gets 429
    with the rate-limit message. The checker and API store nothing about the request except the
    gap counter (no user id).
21. Checker, trip, booking and card texts exist in az/en/ru/tr. The i18n parity lint passes. A
    rule text missing in the UI language falls back to en, then az.
22. The assistant on a trip whose connection has no published rule answers "Bilmirəm, rəsmi
    saytı yoxlayın". With a rule, it cites the rule's sourceUrl and the disclaimer.
23. A trip with a visa-required connection and reminders on gets one transit reminder 14 days
    before departure, and only one.
24. With `TRANSIT_CHECK_ENABLED=false`: no badges, rows or reminders, the checker returns 404,
    and the config flag is false. Booking is not blocked.
25. Mobile: the trip transit row and screen, the checker and the search menu item work at
    375 pt in all 4 languages, with icon + word statuses.

## Edge cases

- **Rule unknown**: grey "Məlumat yoxdur, rəsmi saytı yoxlayın", never a guess, and the gap is
  counted for the admin.
- **Rule stale** (> 30 days): shown to users as is (owner decision). It is flagged in admin
  only. A source change is flagged and stays published until the admin acts.
- **Codeshare**: the verdict depends only on the airports. The operating carrier is shown in the
  itinerary for clarity, and the marketing flight number does not change anything.
- **UK ETA / ETIAS changes**: entered as rules with `validFrom` / `validUntil`. The 7-day
  watcher on gov.uk / EC pages flags edits. Nothing changes automatically.
- **Connection in the passport's own country** → skipped. **In the destination country** →
  entry, so the destination VisaRule applies.
- **Return slice** is checked separately (a different hub is common).
- **Same city, different airport** (IST / SAW, LHR / LGW) → airport change → landside, with
  the city note from the airport guide when published.
- **Unknown times** → airside with a landside alternate. An unknown layover never yields "ok"
  for `visa_free_transit_hours`.
- **Multiple passports**: the user's primary passport is used. The checker lets them pick
  another. Bookings show the other-passengers line.
- **Terminal change** with `sameTerminalOnly` → conditional.
- **Technical stop** in a no-airside country → conditional line.
- **Non-Schengen EU** (IE, CY) → national country rules only. Schengen membership always comes
  from `CountryGroup` data, never hard-coded.

## Risks

- **Legal / trust**: a wrong green could strand someone. Mitigations:
  - green only from a published rule or a published visa-free VisaRule,
  - the disclaimer and source link everywhere,
  - the booking ack is a confirmation, not advice,
  - the 30-day admin review.
  The privacy policy / terms need a line, for lawyer review.
- **Admin workload**: about 70 drafts at start, and each needs reading national lists. Launch
  per passport (owner question 8).
- **Data gaps on search**: Travelpayouts gives no connection airports, so card coverage is
  partial until a provider gives segments.
- **Source access**: some official pages block bots (403 seen before on travel.state.gov). The
  watcher marks them unreachable, and admins check by hand. Never bypass.
- **Cost**: none external. One cached DB read per passport, and a small Redis counter.
- **Migration**: dropping `AirportTransitRule` is destructive and runs only after the copy and
  count check.

## Owner decisions needed (defaults used until answered)

1. **Can guests use the checker without signing in?** Default: **yes**, open to everyone, and
   nothing is saved.
2. **Free or Premium?** Default: **free for everyone** (safety feature).
3. **Held-visa question: one yes/no or a choice of countries?** Default: **choose countries**
   (Şengen, ABŞ, Böyük Britaniya, Kanada, Yaponiya…). A single "yes" can give a wrong green,
   for example a UK visa does not exempt from the Schengen ATV. Only country codes are saved,
   encrypted, per trip.
4. **When do we treat a connection as "leaving the airport"?** Default: separate tickets, an
   airport change, a layover of 12 h or more, or a night layover (≥ 4 h between 00:00–05:00).
5. **Block payment on Duffel until the user ticks "I understand" when a visa or ETA is
   needed?** Default: **yes**. When data is missing, a warning only.
6. **Replace the old airport-guide transit table with the new one (it is empty)?** Default:
   **yes**, after copying any rows.
7. **Use Sherpa transit data?** Default: **later**, only as a hint for admins and never shown to
   users.
8. **When to switch it on?** Default: launch when the **AZ** rows for all listed hubs are
   verified. Other passports show "Məlumat yoxdur" until their rows are verified. Who verifies
   the ~70 drafts?
9. **Reminder 14 days before the flight when a transit visa is needed?** Default: **yes**, once,
   with the trip reminder switches.
10. **Search cards without airport data: only a "Tranzit vizasını yoxla" item in the "…"
    menu?** Default: **yes**, so the cards stay light.
11. **If entry to the transit country is visa-free, count the transit as "no visa needed"
    automatically?** Default: **yes**, only from a published visa rule.

## Decisions (owner, 31 Dec 2026)

The owner approved all recommended defaults ("Bəli, belə qur"): free for everyone; guests can use the checker (nothing saved); held visas chosen by country; leaving the airport = separate tickets, airport change, layover ≥ 12 h or night layover; Duffel payment needs the "I understand" tick when a visa or ETA is needed (warning only when data is missing); one reminder 14 days before departure; rules are drafts from official sources only, users see "Məlumat yoxdur, rəsmi saytı yoxlayın" until an admin publishes. Azerbaijani passport at the main hubs first, other passports later. Defaults for the remaining owner questions (old table replaced, Sherpa admin-hint only, menu item on cards without airports, visa-free entry counts only from a published rule) apply.

## Design

### Where it lives

- Web checker `/[locale]/transit` (public, indexable, sitemap + hreflang). Entry points: Viza hub
  (`/[locale]/visa`) first inset row "Tranzit vizası yoxlaması" (icon `Plane` + `ArrowLeftRight`
  feel: lucide `Route`), Bələdçilər hub row, search card "…" → "Tranzit vizasını yoxla", airport
  page transit line → "Marşrutu yoxla" link, Duffel other-passengers line.
- App: Viza tab → row "Tranzit vizası yoxlaması" → `transit/index` (checker); trip screen →
  Hazırlıq row "Tranzit" → `trips/[id]/transit`; search card "…" item opens the checker with the
  route prefilled.
- Admin: nav item "Tranzit qaydaları" (after "Pasport qaydaları") → `/[locale]/admin/transit-rules`
  (list), `/new`, `/[id]` (editor), `?tab=gaps` (Boşluqlar).

### Status language (shared by every surface)

One component `TransitBadge` (web) / `TransitBadge` in `apps/mobile/src/transit-ui.tsx`:
icon + word, never colour alone, text colour from the 700/800 shade on the 50 tint (≥ 4.5:1 in
light and dark tokens).

| Verdict | Icon (lucide / Ion) | Word (az) | Tint |
|---|---|---|---|
| visa_required | `XCircle` / `close-circle` | Tranzit vizası lazımdır | rose |
| eta_required | `FileWarning` / `document-text` | {eta} lazımdır | amber |
| conditional | `AlertTriangle` / `alert-circle` | Şərtlidir | amber |
| unknown | `Info` / `information-circle` | Məlumat yoxdur, rəsmi saytı yoxlayın | ink |
| ok | `ShieldCheck` / `shield-checkmark` | Tranzit vizası lazım deyil | emerald |

Compact (cards, lists): `size="sm"` pill, unknown becomes the ink chip "Tranzit: yoxlayın", ok is
never rendered on compact surfaces (`compact` prop drops it).

### Checker (phone first; desktop the same column `max-w-2xl`)

1. Header: title "Tranzit vizası yoxlaması" (large title), one-line intro "Aktarma etdiyiniz
   ölkədə viza lazım olub-olmadığını yoxlayın. Heç nə yadda saxlanılmır."
2. Form card (one column; two columns from `sm` for From / To):
   - Pasport (select of supported passports; profile default, guests AZ),
   - Haradan, Haraya (IATA inputs, uppercase, 3 letters, `autocomplete=off`, hint "Hava limanı
     kodu, məs. GYD"),
   - "Aktarmalar" group: 1–3 rows, each: airport code input, layover select (< 6 saat / 6–12
     saat / 12–24 saat / 24 saatdan çox / Gecə aktarması / Bilmirəm), checkbox "Hava limanını
     dəyişirəm, ayrı biletlərlə uçuram və ya şəhərə çıxacağam" (44 px label), remove button
     (icon `X`, `aria-label` "Aktarmanı sil"). "+ Aktarma əlavə et" plain tint button (hidden at 3).
   - "Etibarlı vizanız və ya yaşayış icazəniz" chips (multi-select toggle buttons with
     `aria-pressed`: Şengen, ABŞ, Böyük Britaniya, Kanada, İrlandiya, Avstraliya, Yaponiya, Yeni
     Zelandiya, Koreya, Sinqapur) + "Heç biri"; note "Yalnız seçiminiz yoxlamada istifadə olunur."
   - Səfər tarixi (date input, default today + 30).
   - Primary (filled, full width on phone): "Yoxla".
3. Result (below the form, `aria-live="polite"`, focus moves to its heading "Nəticə"):
   - Summary line with the worst `TransitBadge` + "{n} aktarma".
   - One card per connection (`TransitResult`): "IST · İstanbul, Türkiyə" (country via
     `regionName`), layover "2 s 40 dəq" / "Gecə" / "Müddət məlum deyil", scenario words, the
     badge, reasons as sentences (bulleted), rule conditions / exemption text, "{eta} üçün
     müraciət" link, "Rəsmi mənbə" external link, alternate line "Ayrı biletlərlə uçursunuzsa: …"
     when ticketing is unknown. Skipped connections are a single muted line ("Giriş X-də olur —
     ölkənin viza qaydasına baxın" with a link to the country page).
   - When held visas are not answered and an exemption would help: the held-visas question
     inline (same chips) with "Yenidən yoxla".
   - Footer: disclaimer "Son qərar aviaşirkət və sərhəd orqanınındır."
- States: empty (no connection) — inline hint "Aktarma hava limanı əlavə edin" and the button
  stays enabled (server answers `no_connections`); loading — button spinner + `aria-busy`;
  validation error per field ("Hava limanı kodu tapılmadı"); 429 — top `role=alert` with the
  shared rate-limit message; disabled (`TRANSIT_CHECK_ENABLED=false`) — 404 page.
- Prefill from links: `?passport=&from=&to=&via=` only fills the form (results never in URL).

### Search cards

- Under the flight line: `TransitBadge size="sm" compact` only for visa / ETA / conditional, the
  ink chip "Tranzit: yoxlayın" for unknown, nothing for ok. Chip is not a button (the card stays
  one action).
- "…" menu: "Tranzit vizasını yoxla" (icon `Route`) when transfers ≥ 1 → checker prefilled
  (passport, origin, destination city airport, connection airports when known).

### Duffel

- Offer list `/book`: compact badge per offer under the itinerary line (no green).
- Offer page `/book/[offerId]`: section "Tranzit" between summary and form: `TransitResult`
  list with the full verdict incl. green, the passport line "Yoxlama {passport} pasportu
  üçündür. Digər sərnişinlərin pasportu fərqlidirsə, ayrıca yoxlayın" + link to the checker.
- With visa_required / eta_required: a bordered amber box above "Ödə" with a required checkbox
  "Bu aktarma üçün lazımi vizam / icazəm var və ya alacağam"; error under it "Davam etmək üçün
  təsdiqləyin." (`role=alert`, from client and server `transit_ack_required`). Unknown: notice
  only (ink box), payment not blocked.

### Trip page

- Hazırlıq row "Tranzit" (icon `Route`), only when the trip has connections; value = compact
  badge (or plain "Lazım deyil" text for ok, emerald word with icon); opens automatically for
  visa / ETA. Content: `TransitResult` list, then the held-visas question card ("Etibarlı Şengen,
  ABŞ, Böyük Britaniya və ya başqa vizanız, yaşayış icazəniz var?", chips, "Heç biri", "Sonra",
  note "Yalnız ölkə seçimi saxlanılır, sənəd yox.") and "Saxla".
- Səfərlər list: compact chip next to the passport chip for visa / ETA / conditional only.
- Day plan travel day (first and last day): read-only footnote line above the items
  "Aktarma IST · 3 s 20 dəq · {verdict}" with the icon; only when connections with times exist.
- Airport card: transit line now from the engine; unchanged look.

### Admin

- List: filters as chips (Hamısı, Qaralama, Dərc olunub, Yoxlanmalı, Mənbə dəyişib, Məlumat
  lazımdır) + passport select; cards like Pasport qaydaları (flag of the place, "UZ · Şengen ·
  Tranzit zona", type word or "Məlumat lazımdır", draft / stale pills, admin note, verified line,
  actions Redaktə et, Mənbə, Sil). Tab "Boşluqlar": table of the top 20 pairs (7 / 30 days).
- Editor: sections Yer (passport, place kind, area / country / airport, scenario), Qayda (type,
  max hours, condition switches), Mətnlər (4 language tabs-free grid: az/en/ru/tr textareas for
  conditions and exemption), Azadolmalar (visa + residence chips), ETA (name, apply URL),
  Etibarlılıq (from / until), Mənbə (URL with allowlist reason), Admin qeydi. Buttons: "Qaralama
  kimi saxla" (secondary) and "Təsdiqlə və dərc et" (primary); publish problems listed in a
  `role=alert` box; "Başqa pasportlara kopyala" (passport chips + button) below.

### Mobile

- Checker screen: same fields as web, `ListSection`s, chips for held visas, layover as chips.
- Trip transit screen: result cards + held-visa chips + "Yadda saxla".
- Statuses icon + word; 44 pt targets; texts wrap.

### Accessibility

- Every badge has the word; icons `aria-hidden`. Chips are `button[aria-pressed]`. Inputs have
  visible labels; layover selects are labelled "Aktarma müddəti: IST". Result heading receives
  focus after a check. All touch targets ≥ 44 px. No horizontal scroll at 375 px.

### Design review (rendered, 31 Dec 2026)

Screens checked light + dark at 375 and 1440: checker with ok / visa needed / unknown rows, search card chip, Duffel offer list + acknowledgement, admin list + editor. No sideways scroll; verdicts carry icon + word.

- Must (fixed): `/transit` and the trip page answered 500 — a client-module helper (`heldLabelsOf`) was called from server pages; moved to `components/transit/held-labels.ts`.
- Should (fixed): the "Haraya" field hint said "e.g. GYD" (same as "Haradan"); now "3-letter airport code". Admin review badge repeated "Mənbə: Mənbə dəyişib"; now the reason only.
- Could (left): in full-page screenshots the sticky header / tab bar sit over content (screenshot artefact only); the summary counts connections across both directions ("2 aktarma" for one per direction).

## Owner follow-up (31 Dec 2026)

- A published visa-free `VisaRule` for the transit country counts as "ok" without a TransitRule (e.g. AZ at IST). Kept as built.
- An unanswered held-visa question with a helpful exemption needs the Duffel "Öyrəndim" tick and the 14-day reminder ("may be needed" title).
