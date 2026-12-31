# Live flight notifications ("Canlı uçuş bildirişləri")

## Idea

Owner (31 Dec 2026): "Canlı uçuş bildirişləri üçün açarları duffel-dən birbaşa çəkmək olarmı?
olarsa bunu qur olmazsa izah ver necə edə bilərəm". Answer given to the owner: Duffel gives no
live delay or gate data; for orders booked through Duffel it only reports airline-initiated
schedule changes and cancellations. Owner decision: **"İkisini də qur"** — build both:

- **Part 1 — Duffel bookings:** airline-initiated changes on orders we booked through Duffel
  (`order.airline_initiated_change_detected` webhook + polling fallback).
- **Part 2 — live status for any trip flight:** flight number + date on a trip, polled from a
  `FlightStatusProvider` near departure; delay / cancellation / gate / terminal / diversion
  notices, and the existing compensation check on a long delay or cancellation.

## Problem and users

Budget travellers fly low-cost and connecting itineraries and often learn about a 3-hour delay or
a gate change at the airport. Today they install an airline app per carrier or refresh a flight
tracker. Our users already keep the trip in Səfərlərim and get Telegram / push / e-mail from us;
one message "J2 8023 · 45 dəq gecikir · yeni çıxış 10:45" in the channel they already use is the
whole value. A cancellation or ≥ 3 h delay is also exactly when EU261 / UK261 / SHY money is due —
we already have the check; we only need to offer it at the right moment.

## Scope

- **Name**: az "Uçuş statusu" (row) / "Canlı uçuş bildirişləri" (feature), en "Flight status" /
  "Live flight alerts", ru "Статус рейса" / "Уведомления о рейсе", tr "Uçuş durumu" / "Canlı uçuş
  bildirimleri".
- **Signed-in only**, free for everyone (owner brief: free with sane caps, no 1-flight free plan).
  Caps: **6 flights per trip**, **20 tracked upcoming flights per user**, add/remove 30 per 10 min.
- **Adding a flight** (Part 2): on a trip page, "Uçuş əlavə et" → flight number ("J2 8023",
  "tk342" normalised to `J28023` / `TK342`; same `parseFlightNumber` as compensation) + local
  departure date as printed on the ticket (trip start − 1 day … trip end + 1 day). Optional
  delay threshold 15 (default, `FLIGHT_ALERT_DELAY_MINUTES`) / 30 / 60 min.
- **From a Duffel booking**: booking page "Canlı statusu izlə" adds every segment of the booking
  as tracked flights (opt-in, one tap; linked to the matching trip when there is one, see
  "Trip ↔ booking match"). Bookings are never tracked without the tap.
- **Polling cadence** (core `nextFlightCheck`): nothing before 24 h before the scheduled
  departure; T−24 h … T−6 h every 6 h; T−6 h … T−3 h every 60 min; T−3 h … take-off every
  20 min; while airborne every 45 min; **stop** when landed / arrived, cancelled (one final check
  2 h later for a rebooking note is not done — the user adds the new flight), or 12 h after the
  scheduled arrival with no data. Statuses are cached in Redis per flight + date for 10 min, so
  100 users on one flight cost one call. A provider error backs off 30 min. A global daily cap
  `FLIGHT_STATUS_DAILY_CAP` (default 300 provider calls / UTC day) and the shared `RateLimiter`
  (`FLIGHT_STATUS_MIN_INTERVAL_MS`, default 1 000) protect the quota; when the cap is reached the
  remaining flights wait for the next day's window and the card says "Status yenilənmədi".
- **Notices** (Part 2), each at most once per distinct value (`FlightAlertLog` dedupe by kind +
  SHA-256 of the value): delay ≥ threshold (and again only when it grows by ≥ 30 min more or
  falls back under the threshold, "Gecikmə azaldı"), cancellation, gate change (departure gate),
  terminal change (departure terminal), diversion (landed elsewhere). The first status seen only
  sets the baseline for gate / terminal (no "gate changed" when there was no gate before; a
  first-seen gate is shown on the card, not pushed).
- **Compensation offer**: on cancellation, or arrival delay ≥ 180 min, the message and the card
  add "Kompensasiya hüququnu yoxla" linking to `/[locale]/compensation?flight=…&date=…&from=…&to=…
  &type=delay|cancellation&delay=…`, **only when** `assessClaim` (reason `unknown`) returns
  `eligible` or `reduced` for the route + operating carrier. The rule engine decides; we never say
  "you will get €400" — the text says "ola bilər" and the compensation page does the rest.
- **Part 1 — airline-initiated changes** on Duffel orders:
  - `POST /api/webhooks/duffel`: verifies `X-Duffel-Signature` (`t=<unix>,v1=<hex>`,
    HMAC-SHA256 over `<t>.<raw body>` with `DUFFEL_WEBHOOK_SECRET`, constant-time compare,
    ±5 min tolerance), handles `order.airline_initiated_change_detected` (others → 204), reads
    the order id from the payload and **re-reads the changes from the provider** by `order_id`
    (`GET /air/airline_initiated_changes?order_id=…`); the payload object is used only when the
    re-read fails. Unknown orders → 204 (no information leak). Idempotent by change id.
  - Worker `booking-changes` (hourly): every upcoming booking (departure in the future, ≤ 50 per
    run, each at most every `BOOKING_CHANGE_POLL_HOURS`, default 6) is re-read the same way, so a
    lost webhook is caught within hours.
  - Change kinds: `schedule_change` (added + removed slices), `cancellation` (removed only),
    `resolved` (Duffel `action_taken` set: accepted / cancelled / changed — shown, never acted on).
  - The user is notified once per change (and once when it is resolved). Booking page and the
    matching trip page show the change: old → new times per segment, and **"Dəyişikliyi necə
    həll etmək olar"**: "Biz dəyişikliyi sizin adınıza qəbul etmirik." + link to our support
    (`SUPPORT_EMAIL`, mailto with the booking reference) and the airline's own channel text. No
    accept / cancel button (owner brief: never auto-accept; Duffel's accept action is not used).
- **Codeshare**: the user may enter the marketing number. The provider's answer may name the
  operating flight; the card shows "Uçuşu {airline} {number} həyata keçirir". Compensation uses
  the operating carrier when known.
- **Overnight / time zones**: the date is the **local departure date** (as on the ticket); all
  times are shown in the airport's local time with "yerli vaxt" and the arrival day marker "+1"
  when it lands on a later local date. The server never converts to the viewer's zone.
- **Cancelled then rebooked**: the cancelled flight stays on the trip with "Ləğv edildi" and the
  compensation offer; the card offers "Yeni uçuş əlavə et" (the same add form). Duffel changes
  with added slices offer "Yeni uçuşu izlə" when the booking is tracked (re-tracks from the new
  itinerary).
- **Mock (default)**: `MockFlightStatusProvider.getLiveStatus` with scripted test flights (carrier
  `ZZ`), relative to the scheduled departure so a worker run with a fake clock walks through each
  scenario; all other flight numbers are "on time" with a fixed 12:00 departure and no airports.
  Every card shows "Test məlumatı" while the mock is used. In production the mock is refused
  unless `ALLOW_MOCK_FLIGHT_STATUS=1` (test server only): the "Uçuş statusu" row is hidden.
- **AeroDataBox (real)**: `FLIGHT_STATUS_PROVIDER=aerodatabox`, key `FLIGHT_STATUS_API_KEY`
  (RapidAPI host by default, `FLIGHT_STATUS_API_HOST` to change). Implemented against the
  documented `GET /flights/number/{number}/{dateLocal}` shape; **not tested against the real API**
  (docs host unreachable from this session).

Scripted mock flights (date = any day; departure 10:00 at GYD, +04:00; arrival 11:30 at IST, +03:00):

| Flight | Story |
| --- | --- |
| ZZ1 | On time; gate A5 from T−3 h; lands on time |
| ZZ2 | Delay 45 min from T−3 h; lands +45 |
| ZZ3 | VIE → GYD (10:00 +01:00): delay 200 min from T−4 h (EU261 → compensation offer) |
| ZZ4 | IST → GYD (10:00 +03:00): cancelled from T−5 h (SHY → compensation offer) |
| ZZ5 | Gate A5 from T−4 h → B12 from T−90 min |
| ZZ6 | Diverted to SAW after departure |
| ZZ7 | Terminal 1 → 2 from T−4 h |
| ZZ8 | Overnight: departs 23:30 GYD, arrives 01:10 IST next local day; 20 min delay |

Duffel mock: `MockBookingChangeProvider` returns nothing unless `MOCK_BOOKING_CHANGE` is
`schedule_change` or `cancellation` (dev / smoke only), then one change per mock order.

## Out of scope

- Accepting / rejecting airline changes in the app (Duffel `actions/accept`), rebooking, refunds.
- Scraping airline or airport sites, Google, Wikipedia; FlightAware / OAG adapters.
- Live map, aircraft position, inbound aircraft, baggage belt notices, check-in reminders,
  boarding passes, ticket import from e-mail, Apple Wallet.
- Tracking flights of other people (sharing a flight with family) — candidate for later.
- Premium-only cadence. Everything is free with the caps above.

## Rules check

- **Adapters + mock**: `FlightStatusProvider` (extended, not duplicated: `getLiveStatus` added
  next to `getStatus`), `BookingChangeProvider` (Duffel + mock). App runs without keys.
- **Secrets via env**: `FLIGHT_STATUS_API_KEY`, `DUFFEL_WEBHOOK_SECRET`, `DUFFEL_ACCESS_TOKEN`
  (existing). `.env.example` documented. Nothing in code.
- **Field-level encryption**: flight number, departure date, last status (gate, terminal, times)
  and booking-change contents are AES-GCM (`FIELD_ENCRYPTION_KEY`). A per-user blind index
  (flight + date) prevents duplicates without plaintext. Plaintext scheduling columns only:
  `nextCheckAt`, `state` (scheduled / delayed / … enum) and `doneAt`. Notification logs store
  hashes, not values. Provider requests carry only flight number + date, never a user id.
- **Minimum data**: no passenger names, PNRs or seat numbers for Part 2.
- **i18n**: every string in az/en/ru/tr; notification copy built in `packages/i18n`.
- **Deletion / export**: rows cascade from `User` / `Trip` / `Booking`; `exportUserData` adds
  `trackedFlights` (decrypted, with notices sent) and `bookingChanges`.
- **No scraping**: official APIs only.

## What exists

- `packages/core/src/compensation/flight-status.ts` (`FlightStatusProvider`, mock, api stub),
  `carriers.ts` (`parseFlightNumber`, `carrierRegion`), `engine.ts` (`assessClaim`), airports.
- `packages/core/src/booking/providers.ts` (Duffel v2 client, test tokens only), `Booking` model
  with encrypted reference + passengers, `bookingRepo`, `/[locale]/bookings/[id]`.
- Notifier + `dispatchNotification` + `CHANNEL_PRIORITY`, `notificationRepo.recipientFor`.
- Worker scheduler (`systemQueue`), `RateLimiter`, `RedisCache`.
- Trip page (`InsetList` Hazırlıq, `DisclosureRow`), mobile trip screen (`ListSection`,
  `Disclosure`), `/api/v1/trips/[id]`.

## Changes

### Data model (additive)

- `TrackedFlight`: id, userId → User (cascade), tripId? → Trip (cascade), bookingId? → Booking
  (cascade), `flightNumber` (enc), `flightDate` (enc, YYYY-MM-DD), `flightKey` (blind index
  `flight:{userId}:{number}:{date}`, unique per user), `delayThreshold` Int (15/30/60), `state`
  (`pending` | `scheduled` | `delayed` | `departed` | `landed` | `cancelled` | `diverted` |
  `unknown`), `statusData` (enc JSON of the last `LiveFlightStatus`), `checkedAt`, `nextCheckAt`
  (indexed), `doneAt`, `failures`, `createdAt`.
- `FlightAlertLog`: flightId → TrackedFlight (cascade), `kind`, `valueHash` (SHA-256 hex, 64),
  `sentAt`, `delivered`; @@id(flightId, kind, valueHash).
- `BookingChange`: id, bookingId → Booking (cascade), `changeId` unique, `kind`
  (`schedule_change` | `cancellation`), `data` (enc JSON: removed / added slices),
  `actionTaken` (`accepted` | `cancelled` | `changed` | null), `actionTakenAt`, `detectedAt`,
  `notifiedAt`, `resolvedNotifiedAt`.
- `Booking.changesCheckedAt DateTime?`.

### Core

- `compensation/flight-status.ts`: `LiveFlightStatus` (state, departure / arrival with airport,
  scheduled / estimated / actual local times, terminal, gate; divertedTo; operating flight for
  codeshares; `delayMinutes` departure + arrival), `getLiveStatus(number, date)` on the
  interface; mock scenarios; `AeroDataBoxFlightStatusProvider` (also answers `getStatus` for the
  compensation check); `api` stays as an alias of `aerodatabox`.
- `flight-alerts/`: `normalizeFlightInput`, `nextFlightCheck(status, now)`, `flightEvents(prev,
  next, threshold)` → events (delay, delay_reduced, cancelled, gate, terminal, diverted),
  `compensationOffer(status)` (uses `assessClaim`), `flightCardView` helpers (local time,
  "+1"), `matchBookingToTrip`.
- `booking/changes.ts`: `BookingChangeProvider` (Duffel `listChanges(orderId)`, mock),
  `verifyDuffelSignature`, `parseDuffelWebhook`.

### API

- `GET/POST /api/v1/trips/[id]/flights` (list with cards + booking changes / add),
  `PATCH/DELETE /api/v1/flights/[id]` (threshold / remove). "Canlı statusu izlə" on a booking
  is a web server action only for now (the app has no bookings screen); the app adds booking
  flights by number on the trip. Errors: 400 `flight_invalid` / `date_invalid`, 409
  `duplicate`, 403 `flight_limit` (with `limit`), 404, 429 `rate_limited`, 401 signed out.
- `GET /api/v1/config` adds `flightAlertsEnabled`; `GET /api/v1/trips/[id]` adds
  `flightAlerts: { enabled, count, headline, attention }`.
- `POST /api/webhooks/duffel` (above).

### Worker

- `flight-status` every 5 min (due by `nextCheckAt`, ≤ 100 per run).
- `booking-changes` hourly.
- Kill switch `FLIGHT_ALERTS_ENABLED=false` (rows hidden on web/app; jobs skip).

## Notification copy (az; en/ru/tr in i18n)

- Delay: subject "{flight} gecikir · {minutes} dəq", text "{from} → {to}, {date}. Yeni uçuş vaxtı
  {time} (yerli vaxt)." + optional "Çıxış: {gate}".
- Delay reduced: "{flight}: gecikmə azaldı, yeni vaxt {time}".
- Cancelled: subject "{flight} ləğv edildi", "{from} → {to}, {date}. Aviaşirkətlə əlaqə saxlayın:
  pulun qaytarılması və ya başqa uçuş hüququnuz ola bilər."
- Gate: "{flight}: çıxış dəyişdi · {old} → {new}". Terminal: "{flight}: terminal dəyişdi · {old}
  → {new}". Diversion: "{flight} {airport} hava limanına yönləndirildi".
- Compensation line: "Kompensasiya hüququnuz ola bilər — yoxlayın." link "Kompensasiyanı yoxla".
- Booking change: subject "Aviaşirkət uçuşu dəyişdi · {route}", "Bron {ref}: {summary}. Biz
  dəyişikliyi sizin adınıza qəbul etmirik — bron səhifəsində nə etmək lazım olduğuna baxın."
- Booking cancelled by airline: "Aviaşirkət uçuşu ləğv etdi · {route}".
- Link label: "Uçuşa bax" / "Brona bax".

## Acceptance criteria

1. A signed-in user on an upcoming trip opens Hazırlıq → "Uçuş statusu", adds "j2 8023" + a date
   in the trip window; the row shows "J2 8023" with "Gözlənilir" (pending) and the date.
2. Adding the same flight + date again → "Bu uçuş artıq əlavə edilib" (409 `duplicate`); a bad
   number → field error; a date outside trip start − 1 … end + 1 → field error; the 7th flight on
   one trip → limit message (403 `flight_limit`).
3. Signed out: `GET /api/v1/trips/x/flights` → 401; another user's trip → 404.
4. Worker with the mock and a clock at T−2 h for ZZ2 sends one "ZZ2 gecikir · 45 dəq" notice;
   a second run sends nothing (dedupe); the card shows "45 dəq gecikir" and the new time.
5. ZZ4 (IST → GYD) at T−4 h → "ləğv edildi" notice with the compensation line (Turkish SHY
   covers departures from Türkiye) and the flight stops polling (`doneAt` set); ZZ3 (VIE → GYD,
   200 min) gets the line (EU261); ZZ2 (45 min) does not.
6. ZZ5: gate A5 first is silent; B12 later sends "çıxış dəyişdi · A5 → B12".
7. ZZ6 after departure → diversion notice; ZZ7 → terminal notice; ZZ8 card shows "+1".
8. Polling: no provider call earlier than T−24 h; cadence matches the table; a landed flight is
   never polled again; daily cap reached → no more calls that UTC day.
9. Duffel webhook with a bad / missing signature → 401; correct signature, unknown order → 204;
   correct signature for a known order → `BookingChange` stored once (replay → no duplicate) and
   the user notified once.
10. Worker `booking-changes` with `MOCK_BOOKING_CHANGE=schedule_change` stores the change for an
    upcoming mock booking and notifies once; the booking page shows old → new times and the
    "Biz dəyişikliyi sizin adınıza qəbul etmirik" guidance with the support link; no accept
    button exists.
11. The matching trip page shows the booking change banner in "Uçuş statusu".
12. Booking page "Canlı statusu izlə" adds the booking's segments (idempotent).
13. Data export contains `trackedFlights` (decrypted number + date) and `bookingChanges`;
    account deletion removes them; DB columns hold no plaintext flight number or date.
14. App: trip screen row "Uçuş statusu" → flights screen (list, add sheet, remove with confirm,
    threshold); dark mode readable; 44 px targets.
15. Light + dark at 375 and 1440 px: no sideways scroll; state never by colour alone (icon +
    word).
16. With `FLIGHT_ALERTS_ENABLED=false`, or in production with the mock and no
    `ALLOW_MOCK_FLIGHT_STATUS`, the row is hidden and the API returns 404 `disabled`.

## Edge cases

- **Codeshare**: marketing number accepted; operating flight shown; dedupe is on what the user
  typed (two users can track the same operating flight under different numbers — one Redis
  status key per number + date, acceptable).
- **Several legs under one number** (e.g. J2 13 GYD–NAJ–…): the first leg departing on that local
  date is used; the card says "Bu nömrə ilə {n} hissə var, birincisi göstərilir".
- **Flight not found**: state `unknown`, card "Məlumat tapılmadı — nömrəni və tarixi yoxlayın";
  retried with the normal cadence; no notice.
- **Trip date edited** after adding flights: flights outside the new window stay (the user
  removes them); no auto-delete.
- **Trip deleted**: its flights are deleted (cascade). **Booking deleted**: changes cascade.
- **Time zones**: due times use the provider's UTC instants; before any status arrives the first
  check is at 00:00 UTC of the day before the flight date (≥ 24 h before any local departure).

## Privacy

- New paragraph in the privacy policy (4 languages): flight number + date, the last status and
  which notices were sent are stored encrypted to send flight notices; the flight number + date
  are sent to the flight-data provider (AeroDataBox) without any personal data; Duffel tells us
  about airline changes to bookings made through us; removed with the trip / account.
- Export + deletion as above.

## Metrics (PostHog events, no flight numbers)

`flight_tracked` (source trip | booking), `flight_untracked`, `flight_notice_sent` (kind),
`flight_compensation_click`, `booking_change_detected` (kind, via webhook | poll). Provider calls
per day (worker log). Target: ≥ 30 % of trips with a bought flight have a tracked flight after
1 month; notice delivery rate ≥ 95 %.

## Risks

- **Provider cost / quota**: AeroDataBox is billed per call; the cadence, the 10-min shared
  cache and the daily cap bound it (≈ 20 calls per flight, measured by the worker test). Owner must pick a plan.
- **Data accuracy**: provider data can lag; texts say "aviaşirkətin məlumatına görə" via the
  disclaimer "Məlumat aviaşirkət və hava limanı mənbələrindən gəlir, gecikə bilər. Hava limanında
  lövhəyə baxın."
- **Webhook security**: signature + timestamp tolerance + re-read from the provider.
- **Duffel test mode**: bookings are test-only today; webhooks fire in test mode via Duffel's
  dashboard "Send test event"; live mode waits for traveller payment.

## Owner decisions needed (defaults used)

1. Free for all with caps 6 per trip / 20 per user? **Default: yes.**
2. Delay threshold default 15 min, user choice 15 / 30 / 60? **Default: yes.**
3. AeroDataBox plan (RapidAPI / API.Market) and `FLIGHT_STATUS_DAILY_CAP`? **Default: 300 calls
   per day until a plan is chosen.**
4. Should users ever accept an airline change inside the app (we would call Duffel's accept on
   their behalf after an explicit tap)? **Default: no — guidance + support link only.**
5. Booking flights tracked automatically after booking? **Default: no, one-tap opt-in.**
6. Compensation offer threshold 3 h arrival delay or cancellation (EU261 / UK261 / SHY)?
   **Default: yes.**

## Design

### Where it lives

- **Web trip page** (`/[locale]/trips/[id]`), Hazırlıq list, a fifth row right after "Aviabilet":
  icon `PlaneTakeoff`, title "Uçuş statusu", value = headline ("J2 8023 · Vaxtında",
  "2 uçuş", "45 dəq gecikir", or "Əlavə et" when empty). Opens in place (DisclosureRow) — opens
  by itself when a flight is delayed / cancelled / diverted or a booking change is open.
- **Web booking page** (`/[locale]/bookings/[id]`): a "Aviaşirkət dəyişiklikləri" section above
  the itinerary when there is one, and a "Canlı statusu izlə" row under the itinerary.
- **App trip screen**: the same row in "Hazırlıq" (ListRow with chevron) → `trips/[id]/flights`
  stack screen (title "Uçuş statusu").

### Flight card (web + app, the one component)

```
[✈ icon]  J2 8023 · 5 yan                         [state pill: icon + word]
          GYD 10:00 → IST 11:30   (yerli vaxt)
          Yeni vaxt 10:45 · Terminal 1 · Çıxış B12
          ⓘ Uçuşu Turkish Airlines TK 6123 həyata keçirir
          [Kompensasiyanı yoxla →]        (only when offered)
          Yeniləndi 09:12 · Test məlumatı                         […]
```

- States (pill = icon + word, never colour alone): pending "Gözlənilir" (clock, neutral),
  scheduled "Vaxtında" (check, green), delayed "{n} dəq gecikir" (alert, amber), departed
  "Uçuşdadır" (plane, tint), landed "Endi" (check-circle, green), cancelled "Ləğv edildi"
  (x-circle, red), diverted "Yönləndirildi" (signpost, red), unknown "Məlumat yoxdur" (help,
  neutral).
- Changed values (new time, new gate) are bold with the old value struck through + "əvvəl"
  text for screen readers.
- "…" menu: "Gecikmə həddi: 15 / 30 / 60 dəq" (radio), "Sil" (confirm "Bu uçuşu izləməyi
  dayandıraq?").
- Pending card: "Status uçuşdan 24 saat əvvəl görünəcək." Unknown: "Məlumat tapılmadı — nömrəni
  və tarixi yoxlayın."
- Below the list: "Uçuş əlavə et" (secondary button) → inline form: "Uçuş nömrəsi" (placeholder
  "J2 8023", autocapitalize), "Tarix (biletdəki yerli tarix)", "Gecikmə həddi" segmented
  15/30/60, primary "Əlavə et", "Ləğv et". Errors under fields.
- Footnote: "Məlumat aviaşirkət və hava limanı mənbələrindən gəlir və gecikə bilər. Hava limanında
  lövhəyə baxın." + "Bildirişlər profil kanallarınıza gəlir" with the channel link when there is
  no channel.

### Booking change card

```
⚠ Aviaşirkət uçuşu dəyişdi · 31 dek            [Açıq | Həll edildi: qəbul edildi]
  Əvvəl:  J2 8023  GYD 10:00 → IST 11:30   (struck through)
  İndi:   J2 8025  GYD 14:00 → IST 15:30
  Nə etməli? Biz dəyişikliyi sizin adınıza qəbul etmirik. Yeni vaxt uyğun deyilsə,
  bron kodunuzla bizə yazın — aviaşirkətin qaydalarına görə pulsuz dəyişmə və ya pulun
  qaytarılması mümkün ola bilər.   [Dəstəyə yaz →] (mailto)
```

Cancellation: "Əvvəl" only + "Aviaşirkət bu uçuşu ləğv etdi."

### States

- Loading (app): spinner; web is server-rendered. Error: "Uçuşlar yüklənmədi" + "Yenidən cəhd et".
- Empty: "Bilet aldınızsa, uçuş nömrəsini əlavə edin — gecikmə, ləğv və çıxış dəyişikliyini
  bildirək." + "Uçuş əlavə et".
- Limit: "Bu səfərə ən çox 6 uçuş əlavə etmək olar."
- Many items: sorted by date; each card full width; 6 max.
- Signed out: trip pages already require sign-in.

### Accessibility

44 px targets, pill text ≥ 4.5:1 in light and dark (tokens), icon buttons labelled ("Uçuş
seçimləri"), focus order number → date → threshold → Əlavə et; `aria-live="polite"` for form
errors; times with `<time>`.
