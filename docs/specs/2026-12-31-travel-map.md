# My travel map ("Səyahət xəritəm")

## Idea

Owner (30 Dec 2026), chosen from the proposed next features: **"Səyahət xəritəm"**. The user marks
the countries they have visited and sees how many countries, how many days abroad, and how many of
the countries they can enter visa-free with their passport they have already seen; plus an image
card to share with friends. Web and app.

Owner (31 Dec 2026): "Bəli istəsə istifadəçi public edə bilər digər istifadəçilər də görə bilər
istəməsə əgər həm şəkil kimi yükləyə bilər və ya sosial mediada paylaşa bilər. Şəkilin üztündə
isə platformanın loqosu olsun mütləq. Loqo hazır olanda atacam hazırda hazırkı loqo nümunəsi
qalsın əsas loqonu verəndə avtomatik dəyişilsin." See "Owner decisions (31 Dec 2026)" below.

## Problem and users

Budget travellers with weak passports are proud of every stamp, and the visa-free list is their
playground. Today they keep this in their heads, in Instagram highlights, or in generic "visited
countries" apps that know nothing about their passport. Our app already knows their passport and
the visa rules, and many of them have past `Trip` records.

With this feature a user ticks "Gürcüstan, Türkiyə, BƏƏ, Serbiya", optionally types roughly how
many days they spent in each, and sees: **4 ölkə · 37 gün · vizasız ölkələrin 3 / 64-ü**. The
"vizasız" number turns the visa-free list into a goal ("what's next?") and links straight to the
countries not seen yet. A clean image card ("4 ölkə, 37 gün") can be shared in WhatsApp,
Telegram or Instagram stories, which also brings new users.

## Scope

- **Name**: az "Səyahət xəritəm", en "My travel map", ru "Моя карта путешествий", tr "Seyahat
  haritam". The action: "Olmuşam" / "I've been here" / "Я был(а) здесь" / "Burada bulundum".
- **Signed-in only.** Signed-out visitors who open the page see a one-screen explanation and
  "Daxil ol" (back to the page after sign-in). Nothing is stored for signed-out visitors (no local
  storage list either).
- **Marking a country** (one `VisitedCountry` row per user and country):
  - Country picker with search over the existing `Country` table (all rows, names in the UI
    language, grouped by `region`), each row a checkbox "Olmuşam". Multi-select in one sheet;
    "Yadda saxla" saves all ticks at once.
  - Optional **"Neçə gün?"** per country: a whole number 1–3 650 (total days across all visits,
    approximate; label "təxminən"). Empty means "not counted" and the total days line says
    "{n} ölkədə günlər qeyd olunmayıb" when some are empty. No dates, no cities, no years, no
    photos, no notes.
  - Unmark: tap again; the row is deleted (no soft delete).
  - The user's own passport country ("ev ölkəsi", `Passport.isPrimary.countryCode`) is shown
    greyed out with "Ev ölkəsi" and is not markable and never counted (owner decision 5).
- **Stats** (core `travelMapStats`, pure function, unit-tested):
  1. **Ölkələr**: number of marked countries.
  2. **Günlər**: sum of entered days (only rows with a value).
  3. **Vizasız ölkələrdən**: `seen / total`, where `total` = countries with a
     `VisaRule.type = visa_free` for the user's primary passport, and `seen` = marked countries
     among them. Same data source and grouping as the home visa groups (owner rules override
     import, as today). A second, smaller line: "Gəlişdə viza / e-Viza: {a} / {b}" for
     `visa_on_arrival` + `evisa` + `eta` (owner decision 7). Without a passport set:
     the visa line is replaced by "Pasportunu seç" (link to Profil → Pasport).
  4. **Regionlar**: per `Country.region` "seen / total" as rows (e.g. "Avropa 3 / 44").
  5. **Növbəti vizasız**: up to 5 visa-free countries not yet seen, as rows linking to the country
     page (ordered like the home visa-free group). This is the one "what next" hook; no prices.
  Stats are computed on read from the user's rows + `VisaRule`; nothing derived is stored.
- **The map**: a static world map (non-interactive SVG, no map library; map libraries were removed
  in Dec 2026 and stay removed). Visited countries filled with the brand tint, others neutral;
  shapes come from one bundled public-domain Natural Earth 1:110m file converted once at build time
  to `{ iso2: pathString }` JSON (script committed, output committed; no runtime fetch). Shapes are
  joined to `Country.code`; shapes without a `Country` row stay neutral and are not tappable. Tiny
  countries (no shape at 110m, e.g. MV, SG, MT) still count; they are listed under the map as
  "Xəritədə görünməyənlər: Maldiv, Sinqapur". The map is decoration plus `aria-hidden`; the
  accessible content is the stats and the list (text + numbers, never colour only). See owner
  decision 4 (static map, Azerbaijan in its internationally recognised borders).
- **Page layout** (UI-simplify patterns, `docs/specs/2026-12-30-ui-simplify.md`): plain
  `PageHeader` "Səyahət xəritəm" with "…" (Paylaş kartı, Görünmə: Gizli / Açıq, Hamısını sil
  confirmed); under the header one value row "Görünmə · Gizli" (or "Açıq · link"), tap → visibility sheet;
  stats as one row of 3 numbers; the map; **one primary action** "Ölkə əlavə et" (opens the picker
  sheet); "Ölkələrim" inset list (flag, name, "12 gün" or "Gün əlavə et", "…" → Gün dəyiş /
  Sil); "Keçmiş səfərlərdən" inset list (see Trips below, only when there are suggestions);
  "Regionlar" closed disclosure; "Növbəti vizasız" rows. Empty state: map all neutral, "Hələ ölkə
  qeyd etməmisiniz" and the primary action. 44 px targets, dark mode via the existing tokens /
  `theme.ts` (map fills use colour tokens, both palettes), reduced motion (no map animation).
- **Where it lives**:
  - Web route `/[locale]/travel-map` (noindex, not in the sitemap); app screen `travel-map` in the
    Profile stack (pushed from rows below).
  - **Profil**: a row "Səyahət xəritəm · {n} ölkə" in the "Hesab" group's neighbour group
    ("Digər" today; designer picks the exact group, one row only).
  - **Kəşf et**: a row in the signed-in **Hesabım** group (`accountLinks` in `lib/nav.ts` + app
    mirror) — "Səyahət xəritəm" with the count as the row value. Not a Bələdçilər row (Bələdçilər
    are public guides).
  - **Country page** (web + app, signed in): one small toggle row under the visa facts —
    "Burada olmusunuz?" with "Olmuşam" (switch) and, once on, "Gün əlavə et". Signed out: hidden.
  - No new tab; the 5 sections stay unchanged.
- **Trips → map, consent only** (never automatic):
  - A `Trip` whose `endDate` has passed and whose `destinationCode` is not marked and not
    dismissed is a **suggestion**. Suggestions appear (a) on the map page as rows "Gürcüstan ·
    mart 2026 səfəri" with "Əlavə et" / "Yox", (b) once on that past trip's card in Səfərlər as a
    single line "Səyahət xəritənizə əlavə edək?" with "Əlavə et" / "Yox".
  - "Əlavə et" creates the row with `source = trip` and days prefilled to the trip length
    (`endDate − startDate + 1`), shown editable; if the country is already marked, days are **not**
    changed automatically — the user sees "Günləri artır? +7" as an optional tap.
  - "Yox" sets `Trip.travelMapPrompt = dismissed` and the suggestion never returns for that trip.
    "Əlavə et" sets `added`. Deleting the trip deletes nothing on the map; unmarking a country does
    not re-open suggestions for trips already answered.
  - No notification, e-mail or push is ever sent about this.
- **Share card** (server-generated PNG; available whether the map is private or public):
  - `GET /api/v1/travel-map/card.png` (bearer or cookie session) rendered with `next/og`
    `ImageResponse` like `opengraph-image.tsx`. Two sizes: `story` 1080×1920 and `square`
    1080×1080 (`?format=`). UI language of the request.
  - **Always on the card, cannot be turned off: the platform logo** (from the single brand source,
    see "Logo" below), the map and "{n} ölkə". **Options** the user toggles before generating,
    all shown in a live preview: "Günlər" (on), "Vizasız {seen}/{total}" (on; hidden when no
    passport), "Ölkə adları" (off — up to 12 names, then "+{k}"), "Adım" (off — `displayName`
    only, never e-mail/phone). Never on the card: dates, trip data, cities, passport expiry, e-mail,
    phone, avatar, the passport country name unless the user turned "Vizasız" on (the line reads
    "Azərbaycan pasportu ilə vizasız: 3 / 64" — the preview makes this visible; owner decision 6).
    The same options are the user's saved "what is shown" choice (`TravelMapSettings.options`), used
    by the card and by the public page.
  - Flags: the card uses country names (text), not emoji flags, so no emoji font needs to be
    bundled for the image renderer.
  - **Download and share** (owner decision 2): web — "Paylaş" uses the Web Share API with the PNG
    file where `navigator.canShare({ files })` is true, otherwise (and always as a second action)
    "Şəkli yüklə" downloads `travel-map.png`; app — "Paylaş" downloads to the cache directory and
    opens the native share sheet (`expo-sharing` + `expo-file-system`; new dependencies), from which
    the user can also save the image to Photos / Files. No link is attached to the image unless the
    map is public and the user ticks "Linki əlavə et" (then the share text carries the public URL).
    The image is generated on request, `Cache-Control: private, no-store`, never stored.
  - Limit: 30 cards per user per 10 min (existing Redis fixed-window limiter, fail-open, 429
    `rate_limited`).
- **Logo — one source** (owner decision 3):
  - The logo lives in exactly one file: `packages/brand/logo.svg` (new tiny workspace package
    `@travelapp/brand`). For now it holds the **current placeholder logo** (the mark from
    `apps/web/public/icon.svg` + the "TravelApp" wordmark, as in the site header / OG image).
  - `@travelapp/brand` exports the only accessors: `logoSvg()` / `logoDataUri()` (reads the file)
    used by the card generator (`ImageResponse` `<img src={logoDataUri()}>` in a fixed 96 px-high
    box, width auto up to 360 px, so any aspect ratio fits), and a web `BrandLogo` component
    (`apps/web/src/components/brand-logo.tsx`) used on the travel-map page and the public map page.
    The web serves the same file at `/brand/logo.svg` (route handler reading the package file, no
    copy). The app never ships its own copy: every card and public-map preview it shows is the
    server PNG, and any in-app logo (public map screen) loads `/brand/logo.svg` from the API host.
  - **Replacing the logo = replacing that one file** (and deploying). Every card generated after
    the deploy carries the new logo on web and app with no other code change. If the owner sends
    a PNG instead of SVG, it goes in as `packages/brand/logo.png`; the accessor prefers
    `logo.svg`, else `logo.png` (a test fails if neither or both exist). Already downloaded images
    and messenger link previews keep the old logo (cannot be recalled). App icons, favicon and
    splash are separate store assets and are not part of this switch.
  - A lint/test guard: no other file in `apps/` or `packages/` may embed the logo artwork or
    reference `icon.svg` from the card code; the card renderer must call `@travelapp/brand`.
- **Visibility: private or public** (owner decision 1):
  - Default **Gizli** (private): nobody but the user sees the map; no public URL works.
  - The user can switch to **Açıq** (public) in the visibility sheet. The sheet says in plain words
    "Açıq olanda linki olan hər kəs (daxil olmayanlar da) xəritənizi görə bilər" and shows a
    preview of exactly what will be visible (the saved options). Switching creates (once) a random
    `publicId` (128-bit, base64url, 22 chars) and the public URL `/[locale]/map/[publicId]` with
    "Linki kopyala" / "Paylaş".
  - **Public page** `/[locale]/map/[publicId]` (web; app opens the same URL in a screen when the
    link is tapped and the app handles it, else the browser): viewable by signed-in and signed-out
    visitors. Shows the logo (`BrandLogo`), the map, "{n} ölkə" and only the fields the user chose
    (days, visa-free line, country names, display name — display name off by default), live from
    the current data (changes show at once while public). No e-mail, phone, avatar, dates, trips,
    or link to other features of the user. A CTA "Öz səyahət xəritəni yarat". Its OG image is
    `/map/[publicId]/card.png` (square, same renderer, same options, logo always on).
    `noindex, nofollow`, not in the sitemap, `Referrer-Policy: no-referrer`, `Cache-Control:
    no-store` on page and image (so switching to private takes effect at once); per-IP limit
    120 / 10 min.
  - No directory, search, list of public maps, profile pages beyond this map, followers, likes,
    comments or view counts. The page is reachable only by its link.
  - **Switch back to Gizli at any time**: the page and its image return the localized 404 at once,
    byte-identical to an unknown `publicId`. The `publicId` is kept, so switching to Açıq again
    reuses the same link; "Yeni link yarat" (in the sheet, confirmed) replaces it and the old link
    404s for good. Messenger previews already fetched cannot be recalled — the sheet says so.
  - Account deletion or `TRAVEL_MAP_ENABLED=false` → 404 as well.
- **i18n**: every string in az/en/ru/tr under `travelMap.*` (namespaces: `title`, `stats`, `picker`,
  `days`, `trips`, `card`, `share`, `empty`, `errors`, `country` row, `nav` row); plurals via the
  existing plural helper ("1 ölkə / 5 ölkə", ru "1 страна / 2 страны / 5 стран"); numbers via
  `Intl`; country and region names from the existing names table (Hermes has no
  `Intl.DisplayNames`). Card text rendered in the request locale; fonts must cover ə, ğ, ı, ş and
  Cyrillic (Inter latin-ext + cyrillic, already loaded for the web).
- **Free for everyone.** No Premium gate on marking, stats, card, public map (owner decision 8).

## Out of scope

- Interactive or zoomable map, map libraries, city / region-level marking, pins, heat maps.
- Dates, years, visit history, photos, notes, "wish list" / planned countries.
- A directory or search of public maps, user profile pages beyond the single public map page,
  leaderboards, friends, following, comparing maps, comments, likes, view counts.
- Automatic marking from trips, bookings, location, photos' EXIF or e-mail parsing.
- Counting passport stamps, visa usage or days for visa-rule purposes (e.g. Schengen 90/180
  calculator) — this is a personal memory, not a legal record; the page says nothing about stay
  limits.
- Adding countries or territories that are not in our `Country` table; free-text countries.
- Badges, streaks, push notifications about the map.
- Premium card themes (possible later).

## Rules check

- **Minimum personal data**: one row per (user, country) with an optional day count and a source
  flag; no dates, cities or free text. The public page and card show only the fields the user ticked.
- **Field-level encryption** (owner decision 9): `countryCode` and `days` are stored AES-GCM
  encrypted (`fieldCipher()`); a per-user blind index (`countryKey`) keeps one row per user and
  country without plaintext; `source` is plain (manual | trip | country_page). `publicId` is a
  random identifier, not personal data.
- **Private by default**: nothing is public until the user switches the map to Açıq; card images
  are never stored; the public page is noindex, shows only chosen fields and goes 404 the moment
  the user switches back to Gizli.
- **Data export + account deletion**: `visitedCountries` (code, days, source, createdAt) and
  `travelMapSettings` (visibility, options, public URL when public, createdAt) added to the JSON export
  (`apps/web/src/app/api/me/export/route.ts` and the shared export builder used by the app);
  both tables `onDelete: Cascade` from `User` and covered by `deleteUserEverywhere`
  (`apps/web/src/lib/auth/delete-account.ts`) tests. Privacy policy gets one paragraph (4
  languages).
- **i18n**: all strings in az/en/ru/tr, parity guard passes.
- **Visa data**: only the existing `VisaRule` read path; no verification dates shown to users.
- **Adapters / secrets**: no external provider; nothing fetched at runtime; no new env secrets.
  Kill switch `TRAVEL_MAP_ENABLED` (default true) + `travelMapEnabled` in `/api/v1/config`.
- **No scraping, no consulate automation, no parcel carrying**: not touched.
- **TypeScript strict, tests**: core stats + suggestion logic unit-tested; API integration tests.
- **Design**: mobile-first, UI-simplify patterns, dark mode, AA contrast, 44 px targets.

## What exists

- `Country` (code, iso3, slug, names in 4 languages, region, flagEmoji), `VisaRule` for the passport
  view, `Passport.isPrimary` — `packages/db/prisma/schema.prisma`.
- `Trip` (destinationCode, startDate, endDate) and the Səfərlər list/cards (web `/[locale]/trips`,
  app Trips tab).
- Home visa groups logic (same visa-free list and order) — reuse for `total` and "Növbəti vizasız".
- `next/og` `ImageResponse` in `apps/web/src/app/[locale]/opengraph-image.tsx` (fonts, brand).
- UI primitives: `PageHeader`, `InsetList`/`InsetRow`, `InsetValueRow`, `DisclosureRow`, `Sheet`,
  `OverflowMenu`, `Button` (web `components/ui`); `ListSection`/`ListRow`, `Disclosure`,
  `MoreButton`, `Button` kinds (app `ui.tsx`); `accountLinks` in `apps/web/src/lib/nav.ts`.
- Country picker with search (travel tips form) and the 4-language names table (`packages/i18n`).
- Redis fixed-window request limits (`packages/core/src/cache/request-limit.ts`), `track.ts`
  (PostHog with PII scrubbing), export route, `deleteUserEverywhere`, localized 404.

## Changes

### Data model (Prisma, additive)

```
model VisitedCountry {
  id          String   @id @default(cuid())
  userId      String
  countryKey  String   @db.VarChar(64) // blindIndex("visited:<userId>:<code>") — uniqueness, no plaintext
  countryCode String   // AES-GCM encrypted ISO alpha-2 (owner decision 9)
  days        String?  // AES-GCM encrypted whole number 1–3650, approximate total
  source      String   @db.VarChar(12) // manual | trip | country_page
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@unique([userId, countryKey])
  @@index([userId])
}

model TravelMapSettings {
  userId     String   @id
  visibility String   @default("private") @db.VarChar(10) // private | public
  publicId   String?  @unique @db.VarChar(32) // random 128-bit base64url; created on first "Açıq"
  options    Json     // { days: true, visaFree: true, names: false, name: false }
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
}
```

`Trip.travelMapPrompt String? @db.VarChar(10)` (null | added | dismissed).

Limits: at most one row per `Country` (≤ ~195, checked against the `Country` table in the
repository since the encrypted code has no foreign key), `days` 1–3 650. A missing settings row means
private with default options.

New package `packages/brand` (`logo.svg` + accessor, see Scope → Logo).

### Core (`packages/core/src/travel-map/`)

- `travelMapStats({ visited, visaRules, passportCode, countries })` → counts, days (+ rows without
  days), visa-free seen/total, VoA/e-visa seen/total, per-region, next visa-free (5).
- `tripSuggestions(trips, visited, today)` → ended, unmarked, not answered trips (one per country,
  latest trip first).
- `tripDays(trip)`, `validateDays(n)`, `publicView(stats, options)` (drops every field not opted
  in; used by the public page and the card), card model `cardModel(view, locale)` (name list cut
  at 12 + "+k"; logo is a fixed element, not an option).
- Mobile mirror only for pure formatting if needed; the server computes stats.

### API (`/api/v1`, bearer or cookie; 401 signed out; `travelMapEnabled=false` → 404)

- `GET /travel-map` → `{ visited: [{code, days, source}], stats, suggestions, settings: {visibility, options, publicUrl | null} }`.
- `PUT /travel-map/countries` body `{ add: [{code, days?}], remove: [code] }` (picker batch; unknown
  code → 400 `country_unknown`; home country → 400 `home_country`; ≤ 250 items).
- `PATCH /travel-map/countries/[code]` `{ days: number | null }` (400 `days_invalid`).
- `DELETE /travel-map/countries/[code]`, `DELETE /travel-map` (all, confirmed in UI).
- `POST /trips/[id]/travel-map` `{ answer: "add" | "dismiss" }` (404 not own trip; 409 `trip_not_ended`).
- `GET /travel-map/card.png?format=story|square&days=1&visaFree=1&names=0&name=0` (429 at 30/10 min).
- `PATCH /travel-map/settings` `{ visibility?: "private" | "public", options? }` (creates `publicId`
  on the first switch to public; 400 `options_invalid`).
- `POST /travel-map/settings/new-link` (replace `publicId`; only while a `publicId` exists).
- Public, no auth: `GET /[locale]/map/[publicId]` page and `/map/[publicId]/card.png`; 404 when
  private, unknown, deleted or disabled (identical); per-IP 120 / 10 min.
- `GET /brand/logo.svg` (web route reading `packages/brand`, long cache with a content hash ETag).
- Web pages use server actions / the same core functions.

### Web

- `/[locale]/travel-map` page (sections in Scope), picker `Sheet`, card options `Sheet` with live
  preview (`<img>` of `card.png`), share (Web Share API files / download), visibility `Sheet`.
- Country page toggle row; past-trip line on the Səfərlər trip card; Hesabım row in `accountLinks`;
  Profil row.
- `/[locale]/map/[publicId]` public page (noindex, no-referrer, no-store, OG image = card), `BrandLogo`
  component from `@travelapp/brand`, `/brand/logo.svg` route.
- `scripts/build-world-map.ts` (Natural Earth 110m → `apps/web/src/lib/world-map.json`, also copied
  for the app) and the `WorldMap` SVG component (web) / `react-native-svg` component (app, already a
  dependency? developer to check; if not, add it).

### Mobile

- `travel-map` screen in the Profile stack (same sections), picker sheet, card sheet (preview
  `Image` from `card.png` with bearer header), share via `expo-sharing` (native share sheet, save to
  Photos from there); visibility sheet (Gizli / Açıq, copy / share link, Yeni link yarat). Public
  map links (`/map/...`) open in the browser or an in-app web view; no separate native public screen
  in this build.
- Country screen toggle row; trip card prompt; Profile + Kəşf et Hesabım rows.

### i18n

`travelMap.*` keys in `packages/i18n` az/en/ru/tr (titles, stats with plurals, picker, home
country, days, suggestions, card options, visibility texts incl. "cannot recall previews", public page CTA, errors
`country_unknown`, `home_country`, `days_invalid`, `rate_limited`, empty states, privacy paragraph,
nav rows, country page row).

### Worker

None.

## Acceptance criteria

1. A signed-out visitor opening `/az/travel-map` sees the explanation and "Daxil ol"; after sign-in
   they land back on the page. `GET /api/v1/travel-map` without a session returns 401.
2. A signed-in user with no marks sees the empty state, all-neutral map, "0 ölkə" and one primary
   "Ölkə əlavə et".
3. A user with an AZ passport ticks Georgia (no days), Türkiye (10) and UAE (5) in the picker and
   saves: stats show "3 ölkə", "15 gün" plus "1 ölkədə günlər qeyd olunmayıb", and the visa-free
   line equals the number of those three with `visa_free` for AZ over the AZ visa-free total used by
   the home page (unit test with fixture rules; screenshot).
4. Azerbaijan appears greyed out as "Ev ölkəsi" in the picker; `PUT` with `AZ` returns 400
   `home_country`.
5. Days outside 1–3 650 or non-integers are refused (400 `days_invalid`; inline error in 4 languages).
6. The visited countries are filled on the map in light and dark mode; a marked country without a
   map shape (e.g. Maldives) is listed under "Xəritədə görünməyənlər"; text contrast ≥ AA in both
   modes (smoke dark-mode check covers the page).
7. A user without a passport sees "Pasportunu seç" instead of the visa-free line; the card option
   "Vizasız" is hidden.
8. "Növbəti vizasız" lists at most 5 unseen visa-free countries, each linking to its country page
   (200).
9. On a country page, a signed-in user switches "Olmuşam" on: the country appears on the map page
   with `source = country_page`; switching off removes it. Signed out, the row is not rendered.
10. A user with an ended trip to Serbia (not marked) sees it under "Keçmiş səfərlərdən" and once on
    the trip card; "Əlavə et" marks Serbia with days = trip length; "Yox" hides it on both surfaces
    for good; no country is ever marked without a tap (integration test: creating / ending a trip
    leaves `VisitedCountry` unchanged).
11. If the country is already marked, "Əlavə et" from a trip does not change days; "Günləri artır?
    +N" appears and adds N only when tapped.
12. `card.png` returns a PNG of 1080×1920 (`story`) or 1080×1080 (`square`) in the request locale;
    with default options it contains the count, days and visa-free line and does not contain the
    display name, e-mail, any date or city (test on the card model: only opted-in fields present;
    screenshot per locale for az and ru). Every card, with any options, contains the logo from
    `@travelapp/brand`; no query parameter or option removes it.
13. With "Ölkə adları" on and 15 countries, the card shows 12 names and "+3".
14. The 31st card request in 10 minutes returns 429 `rate_limited`.
15. A new user's map is Gizli: `/az/map/<anything>` returns the localized 404. After switching to
    Açıq the public page loads for a signed-out visitor and a different signed-in user, shows the
    logo, the map, the count and only the chosen fields (display name absent by default), has
    `noindex, nofollow`, no-referrer, `no-store` and an OG image; marking a new country shows on the
    public page on the next load.
16. Switching back to Gizli makes the page and its card return the localized 404 immediately,
    identical to an unknown id; switching to Açıq again reuses the same link; "Yeni link yarat"
    makes the old link 404 for good.
17. Data export JSON contains `visitedCountries` and `travelMapSettings`; account deletion removes
    both (deletion test extended); the public link 404s after deletion.
18. Private or public, the user can share the card: web uses the Web Share API with the PNG where
    supported and always offers "Şəkli yüklə"; the app opens the native share sheet with the PNG
    on iOS and Android. The map screen opens from Profil and the Kəşf et Hesabım row; all screens
    in 4 languages.
19. With `TRAVEL_MAP_ENABLED=false`, rows, country toggle, trip prompts and routes are hidden / 404,
    and `/api/v1/config` returns `travelMapEnabled: false`.
20. Layout at 375 and 1440 px has no sideways scroll; Russian strings fit; 44 px targets; axe clean.
21. Logo single source: replacing `packages/brand/logo.svg` with a test fixture logo (no other
    file changed) changes the logo on newly generated cards (web and app requests), on the public
    page and at `/brand/logo.svg`; a test fails if the card code references any other logo asset
    or if neither / both of `logo.svg` and `logo.png` exist.

## Metrics

PostHog via `track.ts`, no country codes, names or counts that identify a person beyond buckets:
`travel_map_opened`, `travel_map_countries_saved` `{ added, removed, source }`,
`travel_map_trip_prompt` `{ answer }`, `travel_map_card_generated` `{ format, options }`,
`travel_map_card_shared` `{ method: web_share | download | native }`, `travel_map_visibility_changed`
`{ to }`, `travel_map_new_link`, `travel_map_public_viewed` (no user id, no publicId),
`travel_map_signup_from_public` (sign-up started from the public page CTA, flag only). Success signals (to review after 30 days): share of active users with ≥ 1 marked
country, cards per marking user, share of markers who go public, sign-ups from public pages, "Növbəti vizasız" country-page clicks.

## Testing

- **Unit (core)**: `travelMapStats` (empty, no passport, home country excluded, mixed days, regions,
  next-5 order, VoA/e-visa line), `tripSuggestions` (ended vs ongoing, answered, already marked, one
  per country), `tripDays`, `validateDays`, `buildShareSnapshot` / `cardModel` drop un-opted fields,
  12-name cut.
- **Integration (API)**: auth 401, batch add/remove, error codes, trip answer 404/409, card 200
  PNG + size + 429, share create/refresh/revoke/replace, public 404 parity, export + deletion,
  kill switch.
- **Smoke test** (`apps/web/e2e/smoke.mjs`): page at 375/1440 light + dark, mark via picker, country
  toggle, trip prompt, card download / Web Share fallback, Gizli → Açıq → public page signed out → Gizli → 404 → new link,
  logo fixture swap, no sideways
  scroll, i18n parity.
- **Mobile**: screen renders in 4 languages, share sheet on a device / simulator (manual check
  listed in the QA report).

## Risks

- **Privacy**: a visited-country list reveals religion / politics / sexuality-adjacent travel in
  some cases (e.g. Israel). Mitigated: private by default, only opted-in fields shown, country
  names and display name off by default, public only on an explicit switch with a preview,
  instant 404 on Gizli, no view tracking, noindex. Messenger caches of link previews cannot be
  recalled (said in the sheet).
- **Logo swap**: the real logo must fit the 96 px-high box on light and dark card backgrounds;
  the owner should provide SVG (or a ≥ 1024 px transparent PNG).
- **Disputed territories / map politics**: we show only shapes that join our `Country` table; the
  Natural Earth file's boundaries may differ from Azerbaijan's official position on some borders
  (notably the territory of Azerbaijan itself must be drawn per its internationally recognised
  borders — the build script must use the "default" NE view and be visually checked on the
  Caucasus; Crimea, Kosovo, Taiwan, Western Sahara, Palestine follow the `Country` table: no row →
  neutral, unclickable). Owner should look at the map before release.
- **Encryption**: the country list is encrypted (owner decision 9); stats decrypt ≤ ~195 rows per
  request in memory, so there is no SQL join on country codes.
- **Card rendering**: `ImageResponse` font coverage for az/ru glyphs; large SVG path payload in the
  image (110m map ~100 KB) — keep the JSON simplified; measure render time (target < 500 ms).
- **New mobile dependencies** (`expo-sharing`, `expo-file-system`, maybe `react-native-svg`) need a
  new native build (dev client + store build), not an OTA update.
- **Cost**: none external; card generation CPU bounded by the rate limit.

## Owner decisions (31 Dec 2026)

1. **Visibility**: private (Gizli) by default. The user can switch the map to public (Açıq); then
   other users — signed in or not — can see it on a public map page reached by its link
   (`/[locale]/map/[publicId]`, noindex). The user can switch back to private at any time; a
   private map's page is a 404 identical to an unknown link. The public page shows only what the
   user chose for the card (countries / days / visa-free line; display name off by default).
2. **Share card**: public or private, the user can download the card as an image and share it to
   social media — native share sheet in the app, Web Share API with a download fallback on web.
3. **Logo**: the card always carries the platform logo; the current placeholder logo is used now.
   The logo comes from one file (`packages/brand/logo.svg`) read through one accessor used by the
   card generator, the web and the app, so replacing that file updates every new card
   automatically with no code change elsewhere.

4. **Map**: a static world map on the page and on the share card (yes). Azerbaijan must be drawn
   within its internationally recognised borders (Nagorno-Karabakh, the surrounding districts and
   Nakhchivan are part of Azerbaijan's shape); the owner checks the borders once before release.
5. **Home country**: the passport (home) country is **not** counted; it is shown as "Ev ölkəsi"
   and cannot be marked.
6. **Passport line on the card**: "Azərbaycan pasportu ilə vizasız N / M" is **on by default** and
   visible in the preview, with one toggle to hide it. Display name and country names are **off by
   default**.
7. **What counts as "vizasız"**: the headline counts only `visa_free`; a smaller second line covers
   visa on arrival and e-visa (`visa_on_arrival` + `evisa` + `eta`) (recommended default accepted).
8. **Price**: everything is free — marking, stats, card, public map (recommended default accepted).
9. **Encryption**: the visited-country list is personal data and is **encrypted at field level**
   with the existing field-encryption helper (`fieldCipher()`, AES-256-GCM, FIELD_ENCRYPTION_KEY):
   the country code and the day count are stored encrypted, uniqueness per user uses a per-user
   blind index (HMAC), and stats / trip suggestions decrypt the user's rows in memory. This follows
   the CLAUDE.md rule instead of the earlier plain-text recommendation.

## Open questions

None open. Questions 1–6 were answered by the owner on 31 Dec 2026 (decisions 4–9 above).

## Design

Mobile-first, on the UI-simplify patterns (`docs/specs/2026-12-30-ui-simplify.md` §1): grouped
background, white inset groups (`InsetList` / `InsetRow` / `InsetValueRow` / `DisclosureRow`),
one filled primary action per screen, everything else plain rows or behind "…" (`OverflowMenu`
web, `MoreButton` app), focused tasks in a `Sheet` (web `<dialog>`, app `presentation:
'formSheet'`-style modal with a grabber). Tokens only (`text-label`, `text-secondary-label`,
`bg-surface`, `ring-separator`, `text-tint`, `bg-tint-soft`, `text-destructive`); dark mode comes
from the existing `prefers-color-scheme` token overrides (web) and `theme.ts` palettes (app).

### New components (and why)

- `components/travel-map/world-map.tsx` (web) and `src/world-map.tsx` (app, `react-native-svg`):
  nothing in the repo draws shapes since the map libraries were removed. One static SVG
  (`viewBox` 1000 × 500, Natural Earth I projection baked in by the build script), `aria-hidden`.
  Fills: visited `--color-tint` (light `#0866d4`, dark `#6cb0ff`), home country `--color-ink-400`,
  others `--color-ink-200` (light `#d3dcec`, dark `#343d4f`), country borders 0.5 px in
  `--color-surface`. The app reads the same roles from `semantic` / `colors`. No animation.
- `components/travel-map/*` client pieces: country picker sheet, days field, visibility sheet,
  card sheet, row "…" menus. They wrap the existing `Sheet`, `Button`, `OverflowMenu`.
- `BrandLogo` (`components/brand-logo.tsx`): an `<img src="/brand/logo.svg">` at a fixed height;
  the logo artwork exists only in `packages/brand`.
- Card renderer (`lib/travel-map/card.tsx`, `ImageResponse`): the share image (below).

Everything else reuses existing primitives.

### Where it lives and how people get there

- Web `/[locale]/travel-map` (signed in; noindex). Entry points: Kəşf et → "Hesabım" row
  "Səyahət xəritəm" with value "{n} ölkə" (icon `Map`), Profil → "Digər" group row
  "Səyahət xəritəm · {n} ölkə" (first row of that group), country page toggle row, trip card
  prompt. No tab, no header item. The header/tab bar shows no current tab (like Profil): the page
  is added to the "no section" list in `lib/nav.ts`.
- App: `travel-map` stack screen (large title "Səyahət xəritəm"), pushed from the Kəşf et
  Bələdçilər/Hesab rows (signed in only) and the Profile "Digər" section.
- Public page `/[locale]/map/[publicId]` (web only), reached only by its link.

### 1. Travel map page (web + app)

Main action: **"Ölkə əlavə et"** (filled, opens the picker). Content order on phones (desktop:
the same single column, `max-w-3xl`, centred; the map grows to the column width):

1. `PageHeader` title "Səyahət xəritəm" + "…" menu: "Paylaşma kartı" (opens the card sheet),
   "Görünmə" (opens the visibility sheet), "Hamısını sil" (destructive; confirm sheet with the
   count "5 ölkə silinsin?" and a destructive "Sil" button). The app: `MoreButton` in the header.
2. Value row "Görünmə · Gizli" / "Görünmə · Açıq" (+ subtitle "Linki olan hər kəs görə bilər"
   when public) — a button row opening the visibility sheet.
3. Stats: one group with three equal cells, big number + label underneath:
   "**4** ölkə", "**37** gün", "**3 / 33** vizasız". Under the group, footnote lines:
   "Gəlişdə viza / e-Viza: 1 / 21" and, when some rows have no days,
   "1 ölkədə günlər qeyd olunmayıb". Without a passport the third cell is a link
   "Pasportunu seç" → `/profile#passport` (app: Profile).
4. The map (full width of the column, rounded group, `bg-surface`), legend line under it in
   text: "Olmuşam · Ev ölkəsi" with swatches (swatch + word, never colour alone). Under the
   legend, only when needed: "Xəritədə görünməyənlər: Maldiv, Sinqapur".
5. Primary action "Ölkə əlavə et" (filled, full width on phones, `lg` size).
6. "Ölkələrim" inset list: flag, country name, value "12 gün" or a plain "Gün əlavə et" text in
   tint; "…" per row (label "{country}: daha çox əməliyyat") → "Günləri dəyiş", "Sil"
   (destructive, no extra confirm: re-adding is one tap). Sorted by name in the UI language.
   "Günləri dəyiş" opens a small sheet with the number field.
7. "Keçmiş səfərlərdən" (only with suggestions): rows "Gürcüstan · mart 2026 səfəri" with two
   buttons "Əlavə et" (tinted) and "Yox" (plain). For an already marked country the row reads
   "Gürcüstan · artıq xəritədə" with "Günləri artır? +7" (tinted) and "Yox".
8. "Regionlar": one closed `DisclosureRow` with value "6 region"; inside, rows "Avropa 3 / 44"
   with a thin progress bar (bar + numbers).
9. "Növbəti vizasız": up to 5 `InsetRow`s (flag, name, chevron) → country page. Footnote
   "Azərbaycan pasportu ilə vizasız gedə bildiyiniz, hələ olmadığınız ölkələr". Hidden when all
   seen or no passport.

States: **loading** — server-rendered on web; app shows `Loading`, then the content.
**Empty** — stats "0 ölkə", neutral map, text "Hələ ölkə qeyd etməmisiniz" and the primary
action; no lists. **Error** — app `ErrorState` with "Yenidən yoxla"; web save errors inline in the
sheet ("Yadda saxlanmadı. Yenidən cəhd edin."). **Signed out** — web: title, one-line
explanation "Olduğunuz ölkələri qeyd edin, statistikanızı görün və kartla paylaşın." and
"Daxil ol" (back to the page after sign-in); app: `SignInPrompt`. **Many items** — the list is
plain rows (≤ 195), no paging; long country names wrap. **Kill switch** — 404 / rows hidden.

### 2. Country picker sheet

Title "Ölkə əlavə et". Search field at the top ("Ölkə axtar", `type="search"`), then countries
grouped by region headings (Avropa, Asiya, Afrika, Şimali Amerika, Cənubi Amerika, Okeaniya),
each row a checkbox labelled with flag + name; already marked rows are ticked. The home country
row is disabled, greyed, with "Ev ölkəsi" on the right. Sticky footer: "Yadda saxla" (filled,
"Yadda saxla (3)" with the number of changes) and "Ləğv et" (plain). Days are not asked here
(one task per sheet); after saving the new rows show "Gün əlavə et". No match: "Heç nə tapılmadı".

### 3. Days sheet

Title "{country}: neçə gün?"; one number field (`inputmode="numeric"`, 1–3 650) with the hint
"Bütün səfərlər üzrə təxminən. Boş saxlasanız, sayılmır."; buttons "Yadda saxla" (filled) and
"Günləri sil" (plain, only when a value exists). Error under the field: "1 ilə 3 650 arasında
tam ədəd yazın." (`aria-describedby`, `aria-invalid`).

### 4. Visibility sheet

Title "Kim görə bilər?". A segmented control (radio group) **Gizli** | **Açıq** with one line
under each state:
- Gizli: "Xəritənizi yalnız siz görürsünüz. Paylaşma kartını yenə də yükləyə bilərsiniz."
- Açıq: "Açıq olanda linki olan hər kəs (daxil olmayanlar da) xəritənizi görə bilər."
Then "Görünəcək" — the same 4 switches as the card (Günlər, Vizasız ({passport line} preview),
Ölkə adları, Adım — the last disabled with "Profildə ad yoxdur" when there is no display name),
a small preview image of the square card (the same PNG), and, when public: the URL in a
read-only field, "Linki kopyala" (tinted; "Kopyalandı" for 2 s, `aria-live`), "Paylaş"
(plain; Web Share / app share sheet with the URL only), "Yeni link yarat" (plain destructive
colour, confirm: "Köhnə link həmişəlik işləməyəcək."). Footnote: "Messencerlərdə artıq
göstərilmiş önizləmələri geri almaq olmur." "Yadda saxla" applies visibility + options.

### 5. Card sheet (share card)

Title "Paylaşma kartı". Segmented **Hekayə 9:16** | **Kvadrat 1:1**; switches "Günlər" (on),
"Vizasız" (on; shows the exact line "Azərbaycan pasportu ilə vizasız 3 / 33" under it so the
passport mention is visible; hidden without a passport), "Ölkə adları" (off), "Adım" (off;
disabled without a display name). Live preview `<img>` of `card.png` with the current options
(aspect-ratio box, max 60 dvh, `alt` = "Paylaşma kartının önizləməsi"), updates 300 ms after a
switch change. Actions: "Paylaş" (filled; Web Share with the PNG file where
`navigator.canShare({files})`, else hidden) and "Şəkli yüklə" (tinted when Paylaş is shown,
filled otherwise) → `travel-map.png`. When the map is public: checkbox "Linki əlavə et" (adds the
public URL to the share text). App: "Paylaş" (filled) downloads to the cache and opens the
native share sheet (save to Photos / Files from there). Options are saved as the user's choice.

### 6. Share card image (1080 × 1920 story, 1080 × 1080 square)

Light theme always (messengers show it on any background): `#f5f7fb` background, a white
rounded panel. Top: the logo from `@travelapp/brand` in a 96 px-high box (auto width ≤ 360 px).
Middle: the map (visited `#0866d4`, others `#d3dcec`, home `#8a99b5`). Then the big line
"**4** ölkə" (title weight 800), optional "37 gün" line, optional "Azərbaycan pasportu ilə
vizasız 3 / 33", optional country names (comma separated, ≤ 12 then "+3"), optional display name
at the bottom ("— Aysel"). Footer: site host in `ink-500` small text. Text in the request locale,
Inter (latin-ext + cyrillic). Contrast ≥ 4.5:1 for all text. No dates, no cities.

### 7. Public map page `/[locale]/map/[publicId]`

Plain page (site header/footer as everywhere): `BrandLogo` at the top of the content, title
"Səyahət xəritəsi" (or "{name}: səyahət xəritəsi" when the owner opted in), the map, "{n} ölkə"
+ chosen lines, chosen country names as a wrapped list, then a tinted CTA group "Öz səyahət
xəritəni yarat" (filled → sign-in with `next=/travel-map`; signed in → the page). No "…", no
other links to the user. Unknown / private → the localized 404.

### 8. Country page row and trip prompt

- Country page (signed in, under the visa facts group): an inset row "Burada olmusunuz?" with a
  switch labelled "Olmuşam" (`role="switch"`, 44 px). Once on, a second row "Gün əlavə et" /
  "12 gün" opening the days sheet. Home country: the row is not shown.
- Trip card (Səfərlər list, past trips only, unanswered): a line under the trip row
  "Səyahət xəritənizə əlavə edək?" with "Əlavə et" (tinted, small) and "Yox" (plain). Answered:
  gone for good.

### Copy (i18n keys `travelMap.*`, az / en / ru / tr written in the files)

All strings above live under `travelMap` (title, stats, map, picker, days, trips, visibility,
card, public, country, nav, errors, privacy). Plurals with the plural helper (ru one / few /
many). No invented numbers: every number is the user's own data or our `VisaRule` counts.

### Accessibility

Map `aria-hidden`, content in text and numbers. Switches are real `role="switch"` /
checkboxes with labels; "…" buttons named per row; sheets trap focus (native dialog) and return
it; 44 px targets; visible focus; AA contrast on both themes (dark-mode smoke check covers the
page); reduced motion: no transitions on the map.
