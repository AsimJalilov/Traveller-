# Offline trip pack ("Oflayn səfər paketi")

## Idea

Owner (26 Dec 2026) chose **"Oflayn səfər paketi"**: a trip's key information opens in the app
without internet, which matters abroad where mobile data is expensive or missing (airport,
border, a SIM not yet bought).

## Problem and users

A traveller with a saved Səfərlərim trip lands abroad without data roaming. Today the mobile app
needs the network for everything: `session.tsx` calls `GET /api/v1/config` and `/me` on start,
and offline both fail, so `me` is null and Səfərlərim shows the sign-in prompt. The dates,
visa checklist, currency, notes and "who owes whom" are not there when they are needed most. Users
screenshot pages or keep notes elsewhere.

With the pack, they tap **"Oflayn saxla"** on a trip once while online. The phone keeps an
encrypted, read-only copy that refreshes itself whenever the phone is online, and it opens with no
network at all, with a clear "Son yenilənmə: …" line.

## Scope

- **Mobile app only** (Expo, iOS + Android). Signed-in users, own trips (Səfərlərim), upcoming or
  ongoing trips only (`endDate ≥ today`).
- **Per-trip download**: "Oflayn saxla" on the trip screen. A saved pack shows "Oflayn mövcuddur ·
  Son yenilənmə: 26 dek, 14:05 · 18 KB" with "İndi yenilə" and "Oflayn paketi sil".
- **Contents of the pack** (one JSON document, built by the server in the UI language at download
  time):
  1. **Trip**: country name + flag, origin airport, start / end date, nights, travellers. The
     countdown is **computed on the device** from the dates and the device's date (never stored
     text), so it stays correct offline.
  2. **Flight and hotel**: the saved text (`savedFlightText`, `savedHotelText`, e.g. "Uçuş: 212
     AZN · saxlanılarkən"), `flightBought` / `hotelBooked` as yes/no, and the partner links as
     plain URLs that open only online. Bookings (`Booking`, passenger data) are **not** in the pack.
  3. **Visa**: type for the user's passport, max stay, rule notes, the alternative-entry line if
     any, the checklist items (label, description, required) with the user's ticks and progress
     at download time.
  4. **Official links**: visa rule `sourceUrl`, `evisaUrl`, checklist `sourceUrl`,
     `appointmentUrl` (+ provider name). Shown as text + "Açmaq üçün internet lazımdır" offline.
  5. **Country basics** (from `CountryGuide`, when the country has one): currency code + name,
     **one stored rate** between the local currency and the user currency with its source and
     date ("1 GEL = 0,6312 AZN · CBAR, 26.12.2026"), plug type, language (name in the UI
     language via the names table), tips in the UI language. No rate line when the local
     currency equals the user currency or the rate table has no rate for it (never a made-up
     rate).
  6. **Budget**: the trip's estimate total in the user currency with the "Təxmini" badge (no
     live recalculation offline).
  7. **Expenses** (when the trip has a ledger the user can access): trip currency, total spent,
     number of expenses, "Sizin balansınız", the suggested transfers ("Aysel → Leyla · 18,40
     AZN") and per-person balances, with display names only. **No expense list, descriptions or
     settlement history** (less personal data on the device, small pack). Read-only.
  8. **Notes**: the trip notes (decrypted, ≤ 1 000 chars), stored only inside the encrypted pack.
- **Not in the pack**: eSIM / insurance / tours offers, "when to buy" advice, reminder switches,
  prices that need a provider, visa verification dates, other members' contacts, the visa
  application guide.
- **Storage**: in `expo-secure-store` (iOS Keychain / Android Keystore-encrypted), see Rules
  check → "Encryption on the device".
- **Refresh when online** (silent, never blocks the screen):
  - opening the trip screen online with a pack saved (at most once every 15 min per pack);
  - app start and app returning to foreground (`AppState` → `active`): packs older than 6 h,
    one after another, at most 5 per run;
  - after a successful edit on the trip screen (ticks, toggles, notes) when a pack exists.
  - A failed refresh keeps the old pack and its old time.
- **Removal** (device): sign-out; in-app account deletion; trip deletion in the app; a refresh
  answered with 404 (trip deleted on web or not the user's) or 401 after the session is gone;
  a different user signing in on the device (index user mismatch → all packs wiped); 7 days after
  the trip's `endDate` (cleanup on app start); manual "Oflayn paketi sil".
- **Offline mode**: when `config` / `me` fail with `ApiError('network', 0)` and packs exist, the
  app shows an offline banner and a "Oflayn səfərlərim" list (Profile → Səfərlərim, and a card on
  Explore). Tapping opens the pack screen. Everything else shows the existing network error.
- **Offline actions**: **read-only for the MVP** (recommended; owner question 1). Checklist ticks
  and new expenses need the network; offline the tick boxes are shown as state, disabled, with
  "Dəyişiklik üçün internet lazımdır".
- **Free vs Premium**: **free for everyone** (recommended; owner question 3). The number of packs is
  already bounded by the upcoming-trip limit (free 3 / Premium 30).
- **Web**: no offline trip pages (owner question 2). The service worker keeps caching only the
  four static offline pages; the web offline page gets one line pointing to the mobile app.

## Out of scope (later)

- **Offline edits with a sync queue** (first candidate): checklist ticks queued with
  last-write-wins per item; then offline expenses (need a rate decision offline: store the
  pack's rate table and re-convert on sync, or ask online).
- Web PWA offline trip pages (encrypted IndexedDB, opt-in per device).
- Emergency numbers (no official source stored today; later an admin field with a source URL per
  country, shown in the pack only when verified — owner question 4).
- Offline maps, airport / hotel addresses, boarding passes, ticket PDFs, booking confirmations,
  uploads.
- Biometric lock on the pack (`requireAuthentication`), a "pack size" setting, packs for buddy
  plans or shared ledgers the user does not own.
- Full expense list and settlement history offline; offline currency converter with a keypad.
- Pre-downloading packs automatically for every trip (the user chooses per trip).

## Rules check

- **Personal data, minimum**: the pack holds only what the trip page already shows the user,
  minus offers and expense descriptions. No passport number, ticket data, PNR, booking or
  payment data. Other members appear by display name only, as in the ledger.
- **Encryption on the device**: the pack is stored with `expo-secure-store`, which encrypts values
  with the iOS Keychain and an Android Keystore key. Options `keychainAccessible:
  WHEN_UNLOCKED_THIS_DEVICE_ONLY` (not in iCloud / iTunes backups, not moved to another
  device). The pack JSON is split into 1 800-character chunks like `secure-storage.ts` does for the
  session (`offlinePack.<tripId>.0..n`, count key `.n`), with a hard cap of **64 KB** per pack
  (server trims tips and notes never; it refuses with `pack_too_large` if a pack would exceed it).
  An index `offlinePack.index` holds `{ userKey, packs: [{ tripId, title, flag, startDate,
  endDate, generatedAt, bytes, locale, version }] }`; `userKey` is the SHA-256 of the user id
  computed on the server and sent in the pack (no raw id on the device). Nothing goes to
  AsyncStorage, files or logs; no pack data in Sentry / PostHog events. On web builds of the
  mobile app (`Platform.OS === 'web'`) the feature is hidden.
- **Server stores nothing new**: no tables, no per-device records; the pack is built on request.
  Export and deletion are unchanged on the server. The privacy policy and
  `docs/mobile-release.md` data inventory get one line: "Offline trip packs are stored only on
  your device, encrypted, and removed on sign-out."
- **Visa rule ("users see no verification dates")**: the pack never includes `lastVerifiedAt`,
  `stale` or `freshness`. "Son yenilənmə" is the time **this device** downloaded the pack, not a
  visa verification date; the stale warning is about the device copy and says so.
- **No automation of visa sites**: appointment links are shown as stored, opened by the user only.
- **Adapters + mocks**: the pack calls no external provider. Rates come from the existing
  `CurrencyRateProvider` cached table (mock in dev → source "mock"). Expense data from the ledger
  repo.
- **Request limits**: new `REQUEST_LIMITS.offlinePack` (30 / 10 min per user).
- **Secrets**: none.
- **i18n**: all UI strings in az/en/ru/tr (`offlinePack.*`); pack content is in the locale it was
  downloaded in and is re-downloaded on the next online refresh after a language change.

## What exists

- Trip detail: `apps/web/src/lib/trips.ts` (`loadTripDetail`, `checklistProgress`,
  `tripPartnerHref`), `apps/web/src/lib/trips-api.ts` (`tripDetailJson`), route
  `apps/web/src/app/api/v1/trips/[id]/route.ts`; mobile types `TripDetail` in
  `apps/mobile/src/api-core.ts` (`savedFlightText`, `savedHotelText`, `visa`, `checklist`,
  `estimate`, `notes`).
- Country guide: `CountryGuide` (currency, plugType, language, tips JSON per locale);
  `CountryDetail.guide` in `api-core.ts`; names table in `packages/i18n/src/names.ts`.
- Currency: `packages/core/src/travel/currency.ts` (`convertCents`, `RateTable`, CBAR parses
  every currency in the daily file, mock has AZN/USD/EUR/GEL/TRY), `apps/web/src/lib/currency.ts`.
- Ledger: `packages/db/src/repositories/expenses.ts` (membership-scoped views, balances,
  transfers), `apps/mobile/src/expenses-api.ts` (`balances`, `transfers`, `me`),
  `apps/mobile/src/ledger-screen.tsx`.
- Mobile session + storage: `apps/mobile/src/session.tsx` (`signOut`, `deleteAccount`, `loadMe`,
  `ApiError('network', 0)` from `api-core.ts`, `errorMessageKey`), `apps/mobile/src/secure-storage.ts`
  (chunked SecureStore), `apps/mobile/app/trips/index.tsx`, `apps/mobile/app/trips/[id].tsx`
  (`Section`, delete), `apps/mobile/src/trip-status.ts` (`countdownColors`), `src/ui.tsx`
  (`Card`, `Button`, `Notice`, `Toggle`, `VisaBadge`, `ErrorState`, `Loading`).
- Web PWA: `apps/web/public/sw.js` (network-first navigations, precaches only `/{locale}/offline`,
  comment "personal pages are never stored"), `apps/web/src/app/[locale]/offline/page.tsx`,
  i18n `offline.*`.
- Account deletion: `apps/web/src/lib/auth/delete-account.ts` (`deleteUserEverywhere`),
  `DELETE /api/v1/me`.

## Changes

- **Data model**: none.
- **Core** `packages/core/src/trips/offline-pack.ts`:
  - `OFFLINE_PACK_VERSION = 1`, `OFFLINE_PACK_MAX_BYTES = 65536`, `OfflinePack` type and zod
    `offlinePackSchema`.
  - `buildOfflinePack(input)` — pure: takes trip, visa rule, checklist view + ticks, guide,
    rate table, user currency, ledger summary, notes, locale, now; returns the pack (rate line
    only when both currencies have a rate and differ; `rate = { from, to, micros, date, source }`).
  - `REQUEST_LIMITS.offlinePack` (30 / 600 s).
- **Web lib** `apps/web/src/lib/trip-pack.ts`: `loadTripPack(user, tripId, locale)` reuses the
  trip record, visa/checklist loaders and `checklistProgress` from `lib/trips.ts` **without**
  eSIM, insurance, tours or buy advice; reads the guide, the cached rate table and the ledger
  summary (only if the user can access the trip's ledger); `userKey = sha256(user.id)`.
- **API**: `GET /api/v1/trips/[id]/offline-pack` (bearer, `?locale=`). 200 with the pack and
  `Cache-Control: no-store`; 401 without token; 404 for another user's or missing trip; 409
  `trip_ended` when `endDate < today`; 413 `pack_too_large`; 429 `rate_limited`.
- **Mobile**:
  - `apps/mobile/src/offline-pack.ts` (pure, no RN imports, unit-tested with a memory store):
    `PackStore` interface (get/set/remove), `savePack`, `loadPack`, `listPacks`, `removePack`,
    `wipePacks`, `cleanupPacks(today)` (7 days after end), `checkUser(userKey)`,
    `packAge(generatedAt, now)` → `fresh | stale` (stale after 72 h), `needsRefresh` (6 h /
    15 min rules), `isValidPack` (version + shape; invalid → removed).
  - `apps/mobile/src/offline-store.ts`: `PackStore` on SecureStore (chunked like
    `secure-storage.ts`, `WHEN_UNLOCKED_THIS_DEVICE_ONLY`).
  - `session.tsx`: `offline: boolean` (true when config or me fail with status 0); `signOut` and
    `deleteAccount` call `wipePacks()` before clearing the session; on `me` loaded, `checkUser`
    and `cleanupPacks`; foreground refresh via `AppState`.
  - `api-core.ts` (or `createMoreApi`): `tripPack(id, locale)`.
  - Trip screen `app/trips/[id].tsx`: "Oflayn saxla" card; delete trip → `removePack`.
  - New screen `app/trips/offline/[id].tsx` (renders a pack, used offline and from the
    "Oflayn baxış" link); `app/trips/index.tsx` and the Explore tab show offline packs when
    `session.offline`.
  - Shared `src/offline-banner.tsx`.
  - No new npm dependencies (offline = `ApiError` status 0; `AppState` from React Native).
- **Web**: `apps/web/src/app/[locale]/offline/page.tsx` gets one line `offline.appHint`;
  `sw.js` unchanged (test asserts it caches only the offline pages).
- **i18n** `offlinePack.*` + `offline.appHint` (see Design → Copy).

## Acceptance criteria

1. `GET /api/v1/trips/[id]/offline-pack` for the owner returns version 1 with trip dates,
   saved flight/hotel text, `flightBought`/`hotelBooked`, visa type, checklist items with the
   user's ticks, official links, guide basics, budget estimate, notes decrypted, `generatedAt`,
   `userKey`; it contains no `lastVerifiedAt`, `stale`, `freshness`, eSIM, insurance, tours or
   buy advice keys (integration, test reads the JSON).
2. Another user's trip → 404; no token → 401; ended trip → 409 `trip_ended`; 31st request in
   10 min → 429 (integration).
3. Rate line: AZN user + Georgia guide (GEL) with the mock table → "1 GEL = 0,6312 AZN · mock,
   {date}"; local currency equal to the user currency or missing from the table → no rate
   (unit for `buildOfflinePack`).
4. Expenses: a trip with a ledger → the pack has total, count, my balance, transfers and
   per-person balances with display names only and **no** descriptions, expense rows, e-mails or
   user ids; a trip without a ledger → `expenses: null` (unit + integration).
5. A pack over 64 KB is refused with 413 `pack_too_large` (unit with a big fixture).
6. Mobile, online: "Oflayn saxla" stores the pack; the card shows "Son yenilənmə" and the size;
   SecureStore holds only chunked keys under `offlinePack.` (unit with memory store + screenshot).
7. Mobile, offline (network failing at start): the app opens, shows the offline banner,
   Səfərlərim lists the saved packs, and the pack screen shows dates, a countdown computed for
   the device date, flight/hotel text, visa + checklist ticks (disabled), country basics, budget,
   expense balances and notes (screenshot az + en; unit for countdown from pack dates).
8. Pack older than 72 h → stale notice "Məlumat köhnə ola bilər"; younger → no notice, only
   "Son yenilənmə" (unit for `packAge` + screenshot).
9. Refresh: opening the trip screen online refreshes a saved pack at most once per 15 min;
   foreground refreshes packs older than 6 h, at most 5; a failed refresh keeps the old pack and
   time (unit for `needsRefresh` + store test with a failing fetch).
10. Removal: sign-out, in-app account deletion, deleting the trip, a 404 on refresh, a different
    `userKey` after sign-in and `endDate + 7 days` each leave no `offlinePack.*` keys for the
    affected packs (unit with memory store; sign-out/delete covered in session test).
11. Links in the pack offline show "Açmaq üçün internet lazımdır" and do not try to open; online
    they open (partner links through `/go`).
12. Checklist boxes and expense actions are disabled offline with the "internet lazımdır" hint;
    nothing is queued (screenshot + unit: no write calls when offline).
13. Web: `sw.js` caches only `/{locale}/offline`; visiting a trip page offline shows the offline
    page with the app hint (test + screenshot 375 px).
14. Feature hidden on `Platform.OS === 'web'` builds of the mobile app.
15. Free and Premium users both can save packs for every upcoming trip (test).
16. i18n parity, lint, typecheck pass; mobile unit tests for `offline-pack.ts`.

## Edge cases

- **Started offline with an expired session token**: the pack still opens (device keychain is the
  same trust level as the stored session). The next online start that ends signed out wipes all
  packs.
- **Trip edited on web** (dates, destination): next refresh replaces the pack; until then the pack
  shows old data with its "Son yenilənmə".
- **Trip deleted on web**: next online refresh → 404 → pack removed with a one-line toast
  "Səfər silinib, oflayn paket də silindi".
- **Trip ended**: pack still opens during the trip and up to 7 days after `endDate`; refresh stops
  (409) and the card says "Səfər bitib"; then removed on app start.
- **Language changed** offline: UI chrome in the new language, content stays in the pack's
  language until the next refresh (small note "Məzmun: Azərbaycan dilində").
- **No country guide**: country basics section hidden; **no checklist**: visa section shows
  the type and official links only; **no ledger**: expenses hidden; **no notes**: hidden.
- **Ledger read-only** (60 days after trip) or user removed from the ledger: pack shows what the
  API returns; no access → `expenses: null`.
- **SecureStore write fails** (storage full, keystore error): "Oflayn saxlamaq alınmadı" with
  retry; partial chunks are removed (save writes a new set, then swaps the index entry, then
  deletes the old chunks).
- **Index or chunk corrupted / version unknown**: the pack is removed and the trip card offers
  "Oflayn saxla" again.
- **Many packs** (Premium, 30 trips): fine; foreground refresh is capped at 5 per run.
- **Device date wrong**: countdown follows the device date; dates themselves are shown as stored.
- **Long notes / tips / names**: wrap; no truncation of notes.

## Risks

- **Lost or shared phone**: the pack is in the keychain, `WHEN_UNLOCKED_THIS_DEVICE_ONLY`, and
  removed on sign-out; a biometric lock is a later option.
- **SecureStore size and speed**: ~36 chunks for a 64 KB pack; typical packs are well under
  20 KB. Writes happen in the background; if this proves slow on low-end Android, later move to an
  encrypted file with a key in SecureStore.
- **Stale data abroad**: always-visible "Son yenilənmə" and a 72 h stale notice; balances may
  differ from what friends see — the expense card says "internetdə yenilənəcək".
- **Rate disagreement**: the rate is stored with source and date, as in the ledger.

## Owner decisions needed

1. **Offline actions**: read-only MVP, or queue checklist ticks / new expenses for later sync?
   **Recommend read-only for this run**; queued ticks (last write wins per item) as the next
   step; offline expenses later (rates need the network).
2. **Web PWA**: cache trip pages for offline use? **Recommend no** — shared computers and
   browser caches are a privacy risk; web stays online-only, the offline page points to the app.
3. **Free vs Premium**: **Recommend free for everyone**; packs are already bounded by the
   upcoming-trip limit (3 / 30). Premium could later add biometric lock or auto-download.
4. **Emergency numbers**: no official source is stored. **Recommend leave them out now**; later an
   admin field per country with a source URL, shown only when filled.
5. **Stale warning after 72 h** and **auto-removal 7 days after the trip**: **Recommend as
   listed.**

**Owner decision 2026-12-27**:

1. Offline actions: **read-only** for this run; queued ticks come later.
2. Web PWA: trip pages are **not cached**; the web offline page points to the mobile app.
3. Free vs Premium: **free for everyone**.
4. Emergency numbers: **not included**.
5. The stale warning appears **after 72 h**, and packs are **deleted 7 days after the trip ends**.

## Design

### Where it lives

- **Mobile only.** No new tab. Entry points:
  - **Trip screen** (`app/trips/[id].tsx`): an "Oflayn" card directly under the header (above
    "Uçuş və otel"), because it is the thing to do before leaving.
  - **Səfərlərim list** (`app/trips/index.tsx`): a small `CloudDone` (Ionicons
    `cloud-done-outline`) chip "Oflayn" on trips with a pack (icon + word).
  - **Offline**: banner at the top of every tab; Profile → Səfərlərim shows "Oflayn səfərlərim";
    Explore shows a card "Oflayn səfərləriniz (2)" → the list.
  - **Pack screen** `app/trips/offline/[id].tsx`: opened from the offline list, or online from the
    "Oflayn baxış" link on the Oflayn card (so users can check what they will have).
- **Web**: only the offline page line `offline.appHint`. Nothing else changes.

### Trip screen — "Oflayn" card (online)

Main action: **save the pack**. Uses `Card`, `Button`, `Notice`.

- **Not saved**: title `offlinePack.title` "Oflayn səfər paketi", one line
  `offlinePack.intro` "Tarixlər, viza siyahısı, valyuta, qeydlər və xərc balansı internetsiz
  açılsın.", primary `Button` `offlinePack.save` "Oflayn saxla" (full width, 48 px), muted xs
  `offlinePack.privacy` "Yalnız bu telefonda, şifrələnmiş saxlanılır. Çıxışda silinir."
- **Saving**: button shows spinner + `offlinePack.saving` "Saxlanılır…", disabled; screen stays
  usable.
- **Saved**: `cloud-done-outline` icon + `offlinePack.saved` "Oflayn mövcuddur" (success colour
  **and** icon + word), line `offlinePack.updated` "Son yenilənmə: {time} · {size}" (time via
  `Intl`/server-formatted helpers, size "18 KB"), then a row of two secondary buttons (44 px):
  `offlinePack.refresh` "İndi yenilə", `offlinePack.view` "Oflayn baxış"; text button
  `offlinePack.remove` "Oflayn paketi sil" (danger text, confirm dialog
  `offlinePack.removeConfirm` "Bu telefondakı oflayn paket silinsin? Səfər qalır.").
- **Refreshing silently**: "Son yenilənmə" line shows `offlinePack.refreshing` "Yenilənir…" in
  muted text; no layout jump.
- **Error**: `Notice` tone error `offlinePack.saveError` "Oflayn saxlamaq alınmadı. Yenidən
  cəhd edin." + `Button` `common.retry`; too large: `offlinePack.tooLarge`.
- **Trip ended**: card shows `offlinePack.ended` "Səfər bitib — oflayn paket {date} silinəcək."
  with "Oflayn baxış" and "Sil" only.

### Offline banner

`src/offline-banner.tsx`, pinned under the header of every screen while `session.offline`:
`cloud-offline-outline` icon + `offlinePack.banner` "İnternet yoxdur. Oflayn saxlanmış
səfərləri görə bilərsiniz." Neutral dark background (`colors.text` on `#eef0f3`, contrast ≥ 4.5:1),
`accessibilityRole="alert"` announced once, a 44 px text button `offlinePack.retry` "Yenidən
yoxla" (calls `session.reload`). Disappears when the network returns (next successful request).

### Offline trips list

On Səfərlərim when `session.offline`: title `offlinePack.listTitle` "Oflayn səfərlərim", rows
reuse the `TripRow` card look (flag, name, date range, countdown chip computed on device) plus
"Son yenilənmə: {time}". Stale packs add a `time-outline` "Köhnə ola bilər" chip (icon + word).
**Empty** (offline, no packs): icon + `offlinePack.emptyOffline` "Bu telefonda oflayn səfər yoxdur.
İnternet olanda səfər səhifəsində \"Oflayn saxla\" seçin." No retry loop beyond the banner button.

### Pack screen (`app/trips/offline/[id].tsx`)

Main action: **read** — no primary button. Content order follows what matters at a border:

1. **Header**: flag + country (h1), date range · nights · travellers, countdown chip
   (`countdownColors`, text + colour).
2. **Freshness line** (always): `cloud-done-outline` + "Son yenilənmə: 26 dek, 14:05". If stale
   (> 72 h): `Notice` warn `offlinePack.stale` "Bu məlumat {n} gün əvvəl yenilənib, köhnə ola
   bilər. İnternet olanda avtomatik yenilənəcək." Content language note if it differs from the UI
   language: `offlinePack.contentLanguage` "Məzmun: {language}".
3. **Viza**: `VisaBadge`, max stay ("90 günə qədər"), notes, alt-entry line; checklist with
   progress "8 / 12 hazırdır" and items as read-only rows: tick icon (`checkbox` /
   `square-outline`) + label, required marked with the word "vacib" (not colour only); a muted
   line `offlinePack.readOnly` "Dəyişmək üçün internet lazımdır." Rows are not focusable as
   controls (`accessibilityState={{ checked, disabled: true }}`).
4. **Ölkə haqqında** (`offlinePack.country`): `<dl>`-style rows — Valyuta "GEL (Gürcüstan larisi)",
   Məzənnə "1 GEL = 0,6312 AZN · CBAR, 26.12.2026", Rozetka "C, F", Dil "gürcü", then tips as a
   bullet list.
5. **Uçuş və otel**: saved text lines, "Bilet alınıb: Bəli / Xeyr", "Otel bron edilib: Bəli /
   Xeyr", partner links as list rows (see Links).
6. **Xərclər** (if any): the ledger summary card look from `ledger-screen.tsx` — "Sizin
   balansınız" sentence with arrow icon + words ("Siz Leyla-ya 18,40 AZN borclusunuz" / "Hesabınız
   bağlıdır"), "Cəmi: 412,60 AZN · 9 xərc", transfers list, per-person balances (stacked rows).
   Footer `offlinePack.expensesNote` "Balans {time} vəziyyətinədir; internetdə yenilənəcək."
7. **Büdcə**: estimate total + "Təxmini" badge.
8. **Qeydlər**: notes as selectable text (long-press copy), full length.
9. **Rəsmi keçidlər** (`offlinePack.links`): visa source, e-visa, checklist source, appointment
   page (with provider name).
10. Footer (online only): text button "Səfər səhifəsini aç" → `app/trips/[id]`.

**Links**: each row shows the host ("evisa.gov.ge") and a `open-outline` icon; offline, tapping
shows an inline hint `offlinePack.needsInternet` "Açmaq üçün internet lazımdır." and does nothing
else; long-press copies the URL (`offlinePack.copied` "Keçid kopyalandı").

**Layout**: single column, `Card` per section, 16 px padding, sections in a `ScrollView`; amounts
right-aligned `tabular-nums`; tablets cap width at 640 px centred.

### States

- **Loading** pack from storage: `Loading` (usually instant).
- **Pack invalid / missing**: `ErrorState` `offlinePack.missing` "Oflayn paket tapılmadı." +
  back to list; the invalid pack is removed.
- **Signed out online**: trip screens already show `SignInPrompt`; no packs exist after sign-out.
- **Removed after 404**: toast `offlinePack.tripDeleted` "Səfər silinib, oflayn paket də
  silindi."
- **Long text / many items**: checklist of 30+ items and long tips scroll normally; names wrap,
  amounts never wrap.

### Copy (i18n keys, az · en · ru · tr)

| Key | az | en | ru | tr |
|---|---|---|---|---|
| `offlinePack.title` | Oflayn səfər paketi | Offline trip pack | Офлайн-пакет поездки | Çevrimdışı seyahat paketi |
| `offlinePack.intro` | Tarixlər, viza siyahısı, valyuta, qeydlər və xərc balansı internetsiz açılsın. | Open dates, visa checklist, currency, notes and expense balances without internet. | Даты, визовый список, валюта, заметки и баланс расходов — без интернета. | Tarihler, vize listesi, para birimi, notlar ve harcama bakiyesi internetsiz açılsın. |
| `offlinePack.save` | Oflayn saxla | Save offline | Сохранить офлайн | Çevrimdışı kaydet |
| `offlinePack.saving` | Saxlanılır… | Saving… | Сохраняем… | Kaydediliyor… |
| `offlinePack.privacy` | Yalnız bu telefonda, şifrələnmiş saxlanılır. Çıxışda silinir. | Stored only on this phone, encrypted. Removed when you sign out. | Хранится только на этом телефоне в зашифрованном виде. Удаляется при выходе. | Yalnızca bu telefonda şifreli saklanır. Çıkışta silinir. |
| `offlinePack.saved` | Oflayn mövcuddur | Available offline | Доступно офлайн | Çevrimdışı kullanılabilir |
| `offlinePack.updated` | Son yenilənmə: {time} · {size} | Last updated: {time} · {size} | Обновлено: {time} · {size} | Son güncelleme: {time} · {size} |
| `offlinePack.refresh` | İndi yenilə | Update now | Обновить | Şimdi güncelle |
| `offlinePack.refreshing` | Yenilənir… | Updating… | Обновляем… | Güncelleniyor… |
| `offlinePack.view` | Oflayn baxış | Offline view | Офлайн-просмотр | Çevrimdışı görünüm |
| `offlinePack.remove` | Oflayn paketi sil | Remove offline pack | Удалить офлайн-пакет | Çevrimdışı paketi sil |
| `offlinePack.removeConfirm` | Bu telefondakı oflayn paket silinsin? Səfər qalır. | Remove the offline pack from this phone? The trip stays. | Удалить офлайн-пакет с телефона? Поездка останется. | Bu telefondaki çevrimdışı paket silinsin mi? Seyahat kalır. |
| `offlinePack.saveError` | Oflayn saxlamaq alınmadı. Yenidən cəhd edin. | Couldn't save offline. Try again. | Не удалось сохранить офлайн. Попробуйте ещё раз. | Çevrimdışı kaydedilemedi. Tekrar deneyin. |
| `offlinePack.tooLarge` | Paket çox böyükdür. Qeydləri qısaldıb yenidən cəhd edin. | The pack is too large. Shorten the notes and try again. | Пакет слишком большой. Сократите заметки и попробуйте снова. | Paket çok büyük. Notları kısaltıp tekrar deneyin. |
| `offlinePack.ended` | Səfər bitib — oflayn paket {date} silinəcək. | Trip ended — the offline pack will be removed on {date}. | Поездка окончена — офлайн-пакет удалится {date}. | Seyahat bitti — çevrimdışı paket {date} tarihinde silinecek. |
| `offlinePack.banner` | İnternet yoxdur. Oflayn saxlanmış səfərləri görə bilərsiniz. | No internet. You can open trips saved offline. | Нет интернета. Доступны поездки, сохранённые офлайн. | İnternet yok. Çevrimdışı kaydedilen seyahatleri açabilirsiniz. |
| `offlinePack.retry` | Yenidən yoxla | Check again | Проверить снова | Tekrar dene |
| `offlinePack.listTitle` | Oflayn səfərlərim | My offline trips | Мои офлайн-поездки | Çevrimdışı seyahatlerim |
| `offlinePack.exploreCard` | Oflayn səfərləriniz ({count}) | Your offline trips ({count}) | Ваши офлайн-поездки ({count}) | Çevrimdışı seyahatleriniz ({count}) |
| `offlinePack.emptyOffline` | Bu telefonda oflayn səfər yoxdur. İnternet olanda səfər səhifəsində "Oflayn saxla" seçin. | No offline trips on this phone. When you're online, choose "Save offline" on a trip. | На телефоне нет офлайн-поездок. В сети нажмите «Сохранить офлайн» на странице поездки. | Bu telefonda çevrimdışı seyahat yok. İnternetteyken seyahat sayfasında "Çevrimdışı kaydet"i seçin. |
| `offlinePack.staleChip` | Köhnə ola bilər | May be out of date | Может быть устаревшим | Eski olabilir |
| `offlinePack.stale` | Bu məlumat {n} gün əvvəl yenilənib, köhnə ola bilər. İnternet olanda avtomatik yenilənəcək. | Updated {n} days ago and may be out of date. It updates by itself when you're online. | Обновлено {n} дн. назад, может быть устаревшим. Обновится само в сети. | {n} gün önce güncellendi, eski olabilir. İnternete bağlanınca kendiliğinden güncellenir. |
| `offlinePack.contentLanguage` | Məzmun: {language} | Content: {language} | Содержимое: {language} | İçerik: {language} |
| `offlinePack.readOnly` | Dəyişmək üçün internet lazımdır. | Changes need internet. | Для изменений нужен интернет. | Değişiklik için internet gerekir. |
| `offlinePack.country` | Ölkə haqqında | About the country | О стране | Ülke hakkında |
| `offlinePack.currency` / `rate` / `plug` / `language` / `tips` | Valyuta / Məzənnə / Rozetka / Dil / Məsləhətlər | Currency / Rate / Plug / Language / Tips | Валюта / Курс / Розетка / Язык / Советы | Para birimi / Kur / Priz / Dil / İpuçları |
| `offlinePack.rateLine` | 1 {from} = {value} {to} · {source}, {date} | 1 {from} = {value} {to} · {source}, {date} | 1 {from} = {value} {to} · {source}, {date} | 1 {from} = {value} {to} · {source}, {date} |
| `offlinePack.expensesNote` | Balans {time} vəziyyətinədir; internetdə yenilənəcək. | Balances as of {time}; they update online. | Баланс на {time}; обновится в сети. | Bakiye {time} itibarıyladır; internette güncellenir. |
| `offlinePack.links` | Rəsmi keçidlər | Official links | Официальные ссылки | Resmî bağlantılar |
| `offlinePack.needsInternet` | Açmaq üçün internet lazımdır. | You need internet to open this. | Чтобы открыть, нужен интернет. | Açmak için internet gerekir. |
| `offlinePack.copied` | Keçid kopyalandı | Link copied | Ссылка скопирована | Bağlantı kopyalandı |
| `offlinePack.openTrip` | Səfər səhifəsini aç | Open trip page | Открыть страницу поездки | Seyahat sayfasını aç |
| `offlinePack.missing` | Oflayn paket tapılmadı. | Offline pack not found. | Офлайн-пакет не найден. | Çevrimdışı paket bulunamadı. |
| `offlinePack.tripDeleted` | Səfər silinib, oflayn paket də silindi. | The trip was deleted, so its offline pack was removed. | Поездка удалена, офлайн-пакет тоже удалён. | Seyahat silindi, çevrimdışı paket de silindi. |
| `offlinePack.chip` | Oflayn | Offline | Офлайн | Çevrimdışı |
| `offline.appHint` (web) | Səfər məlumatlarını internetsiz görmək üçün mobil tətbiqdə "Oflayn saxla" seçin. | To see trip details without internet, use "Save offline" in the mobile app. | Чтобы видеть поездку без интернета, нажмите «Сохранить офлайн» в мобильном приложении. | Seyahat bilgilerini internetsiz görmek için mobil uygulamada "Çevrimdışı kaydet"i seçin. |

Yes/no words, countdown, "vacib", "Təxmini", balances and transfer sentences reuse existing
`trips.*`, `checklist.*`, `calculator.*` and `expenses.*` keys. Size uses `Intl.NumberFormat`
("18 KB"), times via the existing date helpers (server-formatted strings are not used for
"Son yenilənmə", since it must render offline in the current UI language — format on device
from the ISO time with the i18n format helpers that already work on Hermes).

### Accessibility

- Banner: `accessibilityRole="alert"`, announced once per offline period; retry button labelled.
- Every status uses icon + word (saved, stale, ticked, required, owes / is owed); never colour
  alone. Contrast ≥ 4.5:1 for muted lines (`colors.muted` on white already passes).
- Touch targets ≥ 44 px (buttons, link rows, remove); link rows have
  `accessibilityLabel` "{title}, {host}, internet lazımdır" when offline.
- Read-only checklist rows expose `accessibilityState={{ checked, disabled: true }}`, not
  `Toggle`s, so screen readers don't offer an action.
- Focus/reading order follows the visual order above; the freshness line comes right after the
  header so it is read before the content.
