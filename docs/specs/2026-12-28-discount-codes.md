# Discount codes ("Endirim kodları")

## Idea

Owner (27 Dec 2026): "App-də Endirim kuponları üçün ayrıca bir bölmə yarat, insanlar orada hava
yolları, qatar, avtobus və otel endirim kodlarını (kuponları) paylaşa bilsinlər ki, onlara lazım
deyilsə digər istifadəçilər onlardan istifadə edə bilsin."

Owner refinements (27 Dec 2026), in order:
1. "endirim kuponları yox, yalnız endirim kodları, təyyarə, qatar, avtobus və turlar barədə.
   yalnız endirim kodları istifadəçilər tərəfindən paylaşılır, ardıcıllıq belə olur: kod, bitmə
   tarixi, neçə faiz endirim, və hansı şərtlərdə keçərlidir. heç bir halda link qəbul edilmir."
2. "otel də olsun, booking kodları və digər platforma kodları."
3. "brend siyahısı olmasın, adlar: otel, hava yolları, turlar, avtobus, qatar."
4. "brend adını istifadəçi özü istədiyi kimi yaza bilər. Kod hansı brendə aiddir. Hüquqşünas
   yoxlamasına ehtiyac yoxdur, təyyarə bölməsinə keçəndə məsələn istifadəçi görür ki, ora AZAL
   və ya AJet və s. yazılıb." (decided 27–28 Dec 2026)

A separate section, **"Endirim kodları"**, where members share discount codes they won't use.
The user picks a category (Otel, Hava yolları, Turlar, Avtobus, Qatar), writes the **brand** the
code belongs to as free text (e.g. "AZAL", "AJet", "Booking"), then enters code → expiry date →
discount percent → conditions. There is no brand list to pick from: the brand is whatever the
user types. No links are ever accepted from users.

## Problem and users

Budget travellers get promo codes they never use: newsletter sign-up codes, "10 % off your next
booking" from hotel booking platforms, seasonal airline campaigns, one-time codes from rail, bus
or tour operators. The codes expire unused, or get posted in Telegram / Facebook groups among
scams (fake codes, "buy my voucher", phishing links), and other travellers pay full price.

With this feature a member posts a code. Others browse by category, tap to reveal it, use it on
the company's own site and say whether it worked. One-time codes go to the first person who
claims them. Nothing is sold, no money moves between users, and users cannot post links.

## Scope

- **Wording**: the UI says "endirim kodu / endirim kodları" only. Never "kupon", "vauçer",
  "voucher", "coupon". In en this is "discount code", in ru "промокод", in tr "indirim kodu". An
  i18n test fails if the forbidden words appear in the `discountCodes.*` namespace, except in the
  "Nəyi paylaşmaq olmaz" help text.
- **Five categories, displayed in this order**:

  | key | az | en | ru | tr |
  | --- | --- | --- | --- | --- |
  | `hotel` | Otel | Hotels | Отели | Otel |
  | `airline` | Hava yolları | Airlines | Авиакомпании | Havayolları |
  | `tour` | Turlar | Tours | Туры | Turlar |
  | `bus` | Avtobus | Buses | Автобусы | Otobüs |
  | `train` | Qatar | Trains | Поезда | Tren |

  `hotel` covers hotel chains and hotel / booking-platform promo codes. "Booking kodları" in the
  owner's message means promo codes of booking platforms. It does **not** mean booking reference
  numbers (PNR), which stay forbidden.
- **Brand as free text, no brand list.** The user writes the brand in a required "Brend" field,
  spelled as they like. There is no brand model, no brand picker, no admin brand screen, no logo
  and no company link.
  - The brand is shown exactly as typed (trimmed, inner spaces collapsed).
  - For filtering, search and grouping it is normalised to `brandKey`: NFKC, lower case,
    diacritics folded (ə→e, ş→s, ç→c, ğ→g, ı→i, ö→o, ü→u), spaces, `.`, `-` and `&` removed. So
    "azal", "AZAL" and " Azal " group together, and "A-Jet" groups with "AJet".
  - Inside a category, the most common brands of listed codes appear as filter chips (see
    Browse), so a user who opens "Hava yolları" sees for example "AZAL" and "AJet".
- **Two kinds of code**:
  - `public`: a promo code anyone can use. Every signed-in user can reveal it.
  - `single_use`: works once, for anyone. Only the poster and the **first claimant** can see it.
    After that, everyone else sees "Götürülüb".
- **Allowed content: transferable promo codes only.** Forbidden (covered by the declarations and
  a report reason):
  - name-bound vouchers;
  - refund or credit vouchers;
  - loyalty points or miles;
  - gift cards bought with money;
  - booking references and ticket numbers;
  - account logins or passwords;
  - referral or invite codes.
- **Form fields, in this order**:
  0. **Kateqoriya**: Otel / Hava yolları / Turlar / Avtobus / Qatar, as segmented chips, required.
  1. **Brend**: required free text, 2–40 characters after trimming. Letters (any script,
     including ə ş ç ğ ı ö ü), digits, spaces and `& - . '` only. It goes through the link
     detector (so "booking.com" is refused and "Booking" passes) and the contact guards. The hint
     reads: "Kod hansı şirkətə aiddir? Məsələn: AZAL, AJet, Booking. Link yazmayın." A suggestion
     list (`<datalist>`) offers brands already used in the chosen category, but any text is
     accepted.
  2. **Kod**: required, 3–40 characters, `[A-Za-z0-9_-]`, stored in upper case, no spaces.
  3. **Bitmə tarixi**: required date between today and today + 365 days. Past dates are refused.
     There is no default.
  4. **Endirim faizi**: required whole number from 1 to 90 (%).
  5. **Hansı şərtlərdə keçərlidir**: required plain text, 10–300 characters. The hint reads:
     "Minimum məbləğ, istiqamət, tarixlər, yalnız yeni istifadəçilər üçün və s. Link yazmayın."
  6. **Növ**: "Hamı istifadə edə bilər" (public, the default) or "Bir dəfəlik" (single-use).
  7. Three declarations (checkboxes) and, on the first post only, the terms.
- **List cards**, in this order:
  - the **brand** as the card title (with the category label as a small line above it);
  - the **code**, masked "••••••" until revealed;
  - the **expiry date**;
  - the **percent** ("−15 %");
  - the **conditions**.

  Below these: the kind badge, the feedback summary ("Son 30 gündə 4 nəfərdə işlədi · 1 nəfərdə
  işləmədi") and, for stale codes, "Ehtimal ki, işləmir".
- **Browse** (web `/[locale]/discount-codes`, mobile screen):
  - category tabs: Hamısı / Otel / Hava yolları / Turlar / Avtobus / Qatar;
  - inside a category, brand chips: "Bütün brendlər" plus up to 8 brands with the most listed
    codes in that category (label = the most used spelling for that `brandKey`, with a count);
    `?brand=<brandKey>`;
  - a text search over the brand and the conditions (matched against `brandKey` and the
    conditions, case- and diacritic-insensitive);
  - sort by "works best" (the default), "newest", "expires soon" or "biggest percent".
- **Reveal on tap** ("Kodu göstər"): signed-in users only. Each reveal is logged once per user
  and a copy button is shown. For single-use codes, "Götür" claims the code in one atomic step and
  then reveals it.
- **Feedback** after a reveal or claim: "İşlədi" / "İşləmədi", one answer per user per code,
  which can be changed.
- **Poster actions**:
  - "Mənim kodlarım" lists the poster's codes.
  - While nobody has revealed a code, the poster can edit its brand, percent, conditions and
    expiry.
  - After the first reveal, the poster can only shorten the expiry or withdraw the code.
- **Reporting** is on every code. A code is hidden automatically once 3 different users have open
  reports on it, and it goes to the admin queue.
- **Pre-moderation**: each user's first 3 codes, and any code that looks like a domain (see the
  link detector), wait as `pending` until an admin approves them. All other codes publish at once
  and are moderated afterwards.
- **Admin** (`/[locale]/admin/discount-codes`):
  - queues Pending / Reported / Auto-hidden, with search over the brand and the conditions;
  - actions approve, edit the brand text, reject (with a reason code), hide, unhide and delete;
  - suspend a member from discount codes, and lift a suspension.

  Takedown requests, for example from a company that sent an e-mail to `SUPPORT_EMAIL`, are
  handled by hiding or deleting the matching codes.
- **Notifications** use the existing channels and settings and are sent by the worker:
  - code approved, rejected, or hidden by an admin;
  - your single-use code was claimed (merged, at most one per day);
  - your public code expires in 3 days (only if it has at least 1 "worked", sent once).

  The code itself is never put in a notification.
- **Disclaimer** is always visible on the list, the detail page and the form. The first post asks
  the user to accept the terms and stores `discountCodeTermsAcceptedAt`.
- **Platforms and gating**:
  - web, mobile and `/api/v1/discount-codes`, in az/en/ru/tr, with data export and account
    deletion;
  - free for all;
  - **on in production** (owner, 28 Dec 2026: no lawyer review). `DISCOUNT_CODES_ENABLED`
    stays only as a kill switch and **defaults to on** (unset = on; `false` turns it off).

## Out of scope

- Coupons, vouchers, gift cards and points.
- A brand or company list to pick from, brand logos, company links and brand admin (the brand is
  free text).
- Fixed-amount discounts such as "−20 AZN": percent only. Amount rules go in the conditions.
- Selling, buying, swapping, tipping or any price; payments between users.
- Comments, chat or any contact between poster and taker.
- Any link, image, screenshot, QR code or file from users.
- Referral or invite codes.
- Testing codes automatically on company sites, scraping coupon sites or newsletters, and
  importing codes from Telegram groups.
- Official partner code feeds. These come later, behind a `DiscountCodeProvider` adapter with a
  mock.
- "New code" alerts (later).
- Premium-only codes or Premium limits.
- Showing codes on country, trip or search pages (later).

## Rules check

| Ground rule | How the spec meets it |
| --- | --- |
| No scraping or automating consulate or VFS/TLS/BLS sites | Not touched. Company sites are not automated either: there is no code testing, and feedback comes only from people. |
| No P2P parcel or document carrying | Not touched. Only text codes are shared. Name-bound vouchers, booking references and ticket data are forbidden. |
| External providers behind adapters with mocks | v1 has no external provider. Notifications use the existing Notifier. |
| Secrets only via env | No new secret. Codes use `FIELD_ENCRYPTION_KEY` and the blind-index key. `DISCOUNT_CODES_ENABLED` (default on, kill switch) is added to `.env.example`. |
| Personal data: encrypt, minimum, deletion | The code is encrypted (AES-GCM), with an HMAC blind index for duplicate checks. Conditions are public and are checked for links, e-mail, phone, card numbers, IBAN and password words. Posters are anonymous. Covered by export and deletion. |
| i18n az/en/ru/tr | New `discountCodes.*`, `admin.discountCodes.*` and `mobile.discountCodes.*` namespaces, with the parity guard and the wording test. User text is shown as typed. |
| Visa record source / verification | Not applicable. |
| TypeScript strict, tests | Core validation (including the link-detector cases), ranking, claim rules and limits are unit-tested. API routes get integration tests, and the smoke test is extended. |
| Design | The masked code has an accessible label. Reveal and copy buttons are 44 px. Status is shown as text plus icon. The disclaimer is readable. |

## What exists (reuse)

- **Moderation**:
  - `packages/core/src/buddy/moderation.ts`: `AUTO_HIDE_REPORTERS = 3`, `shouldAutoHide`,
    `reportResolutionSchema`;
  - `ReportStatus` and the `BuddySuspension` pattern;
  - admin reports pages in `apps/web/src/app/[locale]/admin/reports/`;
  - `buddy/moderation-actions.ts`.
- **Text guards**:
  - `chatRisks()` in `packages/core/src/buddy/chat.ts` catches money, document and off-platform
    patterns in 4 languages and is already reused by expenses.
  - `LINKISH` in `packages/core/src/slots/slots.ts` is replaced by the new shared detector, and
    slots switch to it.
- **Crowd-report pattern**: `packages/core/src/slots/slots.ts`, `SlotReport` / `SlotReportVote`.
- **Trust**:
  - `packages/core/src/buddy/trust.ts`;
  - `VerifiedPhone` (one phone per account);
  - the phone step on `/[locale]/buddy/verify` (`PhoneVerifier` mock and Twilio).
- **Limits**: `REQUEST_LIMITS` in `packages/core/src/cache/request-limit.ts`; `withinLimit` and
  `clientIp` in `apps/web/src/lib/rate-limit.ts`.
- **Encryption and blind index**: `packages/core/src/crypto`, `packages/db/src/crypto.ts`.
- **Notifications**: `apps/web/src/lib/notify.ts`, the worker notifier, and an outbox like
  `ExpenseNotice`.
- **Admin layout**: `apps/web/src/app/[locale]/admin/layout.tsx`.
- **Navigation**: the "More" menu in web `components/mobile-nav.tsx` and `header-nav.tsx`; the
  mobile Profile menu in `apps/mobile/app/(tabs)/profile.tsx`.
- **Export and deletion**: `apps/web/src/app/api/me/export/route.ts`,
  `apps/web/src/lib/auth/delete-account.ts`.
- **API auth**: `apps/web/src/lib/api.ts`.
- **Affiliate** (`/go`, `buildAffiliateUrl`): **not used**. Discount codes have no outbound links.

## Changes

### Data model (`packages/db/prisma/schema.prisma`, additive)

```prisma
enum DiscountCodeCategory { hotel airline tour bus train }
enum DiscountCodeKind { public single_use }
enum DiscountCodeStatus { pending published rejected hidden withdrawn expired claimed }
enum DiscountFeedbackResult { worked failed }
enum DiscountReportReason {
  not_transferable   // name-bound, refund voucher, points, paid gift card, referral code
  personal_data      // login, booking reference, name, phone, e-mail
  scam               // money request, phishing, fake company
  sale               // offered for money or swap
  link               // a link slipped through in some form
  takedown           // the company asked for removal / misuse of a company name
  inappropriate
  other
}

model DiscountCode {
  id              String               @id @default(cuid())
  ownerId         String
  category        DiscountCodeCategory
  code            String               /// AES-GCM encrypted
  codeHash        String               /// HMAC(category + upper(code)) for duplicate checks
  validUntil      DateTime             @db.Date         // required
  percent         Int                                   // 1–90
  brand           String               @db.VarChar(40)  // required; as typed (trimmed)
  brandKey        String               @db.VarChar(40)  // normalised brand for filter / search / grouping
  conditions      String               @db.VarChar(300) // required
  kind            DiscountCodeKind     @default(public)
  status          DiscountCodeStatus   @default(pending)
  statusReason    String?              @db.VarChar(30)  // auto | admin:<code>
  statusChangedAt DateTime             @default(now())  // basis for the 180-day purge
  publishedAt     DateTime?
  claimedById     String?
  claimedAt       DateTime?
  staleAt         DateTime?
  createdAt       DateTime             @default(now())
  updatedAt       DateTime             @updatedAt

  owner     User                   @relation("DiscountCodeOwner", fields: [ownerId], references: [id], onDelete: Cascade)
  claimedBy User?                  @relation("DiscountCodeClaimer", fields: [claimedById], references: [id], onDelete: SetNull)
  reveals   DiscountCodeReveal[]
  feedback  DiscountCodeFeedback[]
  reports   DiscountCodeReport[]

  @@index([status, category, validUntil])
  @@index([status, category, brandKey])
  @@index([ownerId, createdAt])
  @@index([codeHash])
}

model DiscountCodeReveal     { codeId String; userId String; createdAt DateTime @default(now()); @@id([codeId, userId]) @@index([userId, createdAt]) }
model DiscountCodeFeedback   { codeId String; userId String; result DiscountFeedbackResult; createdAt DateTime @default(now()); updatedAt DateTime @updatedAt; @@id([codeId, userId]) }
model DiscountCodeReport     { id String @id @default(cuid()); codeId String; reporterId String; reason DiscountReportReason; details String? @db.VarChar(500); status ReportStatus @default(open); resolvedAt DateTime?; resolutionNote String? @db.VarChar(500); createdAt DateTime @default(now()); @@unique([codeId, reporterId]) @@index([status, createdAt]) }
model DiscountCodeSuspension { userId String @id; reason String @db.VarChar(500); createdAt DateTime @default(now()) }
model DiscountCodeNotice     { id String @id @default(cuid()); userId String; codeId String?; kind String @db.VarChar(20) /* approved | rejected | hidden | claimed | expiring */; sentAt DateTime?; createdAt DateTime @default(now()); @@index([sentAt, createdAt]) }
```

- Every relation cascades on delete, to the code and to the user.
- `User` gets `discountCodeTermsAcceptedAt DateTime?` and the relations.
- Feedback counts are computed from the rows (last 30 days), so a deleted user's votes disappear.
- The search is a plain case-insensitive match on `brandKey` and the conditions. Brand and
  conditions are public text and are not encrypted.
- Duplicate check: the same category + the same code (`codeHash`) while an active one exists. The
  brand is **not** part of it, so the same code cannot be posted twice under two spellings of a
  brand.
- Report `details` go through the same link and contact guards.

### Core logic (`packages/core/src/discount-codes/`, pure, unit-tested)

- `discountCodeInputSchema(now)` (zod), with fields in form order: `category`, `brand`, `code`,
  `validUntil`, `percent`, `conditions`, `kind`, `declarations`.
- `normalizeBrand(text)` returns `{ display, key }` (see Scope) and is unit-tested
  ("AZAL" / "azal" / " Azal " → `azal`; "A-Jet" / "AJet" → `ajet`; "Qatar Yolları" →
  `qataryollari`).
  - The three declarations must all be `true`:
    - "başqasına verilə bilən promo koddur, mənim adıma deyil";
    - "pulla alınmayıb, bal, bron nömrəsi və ya geri qaytarma deyil";
    - "pulsuz paylaşıram".
  - Error codes: `categoryRequired`, `brandRequired`, `brandLength`, `brandFormat`, `codeFormat`, `codeLength`, `expiryRequired`, `expiryPast`,
    `expiryTooFar`, `percentRequired`, `percentRange`, `percentInteger`, `conditionsRequired`,
    `conditionsLength`, `declarationsRequired`.
- **`containsLink(text)`**: a shared detector in `packages/core/src/text/links.ts`. It replaces
  slots `LINKISH` and runs on the brand, the code, the conditions and report details. Steps:
  1. Normalize the text:
     - Unicode NFKC and lower case;
     - remove zero-width and bidi characters;
     - map look-alike Cyrillic and Greek letters to Latin (а→a, е→e, о→o, р→p, с→c, х→x, і→i,
       ѕ→s, ο→o …);
     - turn full-width and other dot characters (`。` `․` `·` `•`, and `,` between letters) into
       `.`.
  2. Collapse spelled-out dots and slashes:
     - `dot`, `(dot)`, `[dot]`, `{.}`, `nöqtə`, `noqte`, `точка`, `nokta` and `punkt` between word
       parts become `.`;
     - `slash` becomes `/`.
  3. Check both the normalized text and a copy with all whitespace removed. This catches
     `w w w . site . com` and `site . com`.
  4. Reject the text if it contains any of the following:
     - a scheme: `http`, `https`, `ftp`, `hxxp`, `h**p`, `javascript:`, `data:`, `mailto:`,
       `tel:`, `tg:`, `whatsapp:`;
     - `www`, `://` or `@`;
     - any `label.tld`, where tld is in the IANA TLD list shipped as a static file (including
       `.az`, `.com`, `.ru`, `.tr`, `.io`, `.me`, `.ly`, `.gl`, `.co`, `.app`, `.xyz`, `.travel`,
       `.tours`, `.hotel`);
     - known shorteners and messengers written without a dot: `bitly`, `tinyurl`, `goo gl`,
       `t me`, `wa me`, `cutt ly`, `rb gy`, `is gd`, `qrco`;
     - an IP address;
     - pointer phrases: "link", "linkə", "keçid", "ссылк", "bağlantı", "QR", "qr kod", "скан",
       "taramak", "bio", "profilimdə", "DM", "yaz mənə".
  5. Code field: validation lets only `[A-Z0-9_-]` through, so a link cannot fit. A code that ends
     in a TLD after a separator (e.g. `SITE-COM`) is flagged for pre-moderation, not rejected,
     because real codes can end in "AZ".

  The error code is `noLinks`, with the message "Link qəbul edilmir — heç bir formada (sayt,
  qısa link, QR, 'nöqtə' ilə yazılmış ünvan)".

  Company names written in the conditions, such as "Booking", "Aviasales" or "Pegasus", pass.
  Only domain-shaped text ("booking.com", "booking nöqtə com") is refused.
- **Other guards** on the brand, the conditions and report details:
  - `noContact`: an e-mail, or a phone number with 7 or more digits (including spaced digits);
  - `noMoney`: a `chatRisks` money match is rejected, not just warned about;
  - `noCard`: 13–19 digits that pass Luhn;
  - `noIban`;
  - `noCredentials`: login / password / parol / şifrə / пароль / şifre / PIN words.

  On the code itself, Luhn card numbers are rejected.
- `needsPremoderation({ publishedCount, tldLikeCode })` is true for the user's first 3 codes or
  for a TLD-like code.
- Ranking and staleness:
  - `feedbackSummary(rows, now)` summarizes the last 30 days of feedback.
  - `isStale(summary)` is true when there are at least 3 "failed" answers in 30 days, more failed
    than worked, and no "worked" in the last 7 days. A later "worked" clears it.
  - `rankCodes(list, sort, now)` puts stale codes last and never lists claimed single-use codes or
    expired codes.
- `canReveal`, `canClaim`, `canGiveFeedback`, `canEdit`.
- `DISCOUNT_CODE_LIMITS`:
  - 20 active codes per user;
  - 5 new codes per day;
  - 3 single-use claims per rolling 7 days;
  - feedback only after a reveal or claim;
  - the poster cannot give feedback on, report or claim their own code.

### Request limits (`REQUEST_LIMITS`)

| Rule | Limit |
| --- | --- |
| `discountCodeCreate` | 5 per day per user |
| `discountCodeReveal` | 60 per hour per user, and 120 per hour per IP |
| `discountCodeClaim` | 10 per hour per user (the 3-per-7-days rule is checked in the database) |
| `discountCodeFeedback` | 60 per hour |
| `discountCodeReport` | 10 per day |

Over a limit, the API returns 429 `rate_limited`.

### Web (`apps/web`, all behind `DISCOUNT_CODES_ENABLED`; when it is off, routes return 404 and the nav item is hidden)

- `/[locale]/discount-codes`: the list with tabs, brand chips, brand and conditions search, sort, the disclaimer and
  "Kod paylaş". The page is `noindex` and not in `sitemap.xml`.
- `/[locale]/discount-codes/[id]`: the detail page.
  - It shows the fields in card order: brand (with the category), code, expiry, percent,
    conditions.
  - It has reveal / claim / copy, "İşlədi / İşləmədi", "Şikayət et" and the disclaimer.
  - It has no outbound link of any kind.
  - Codes that are not listed return 404, except to the poster (who sees the status and reason)
    and to admins.
- `/[locale]/discount-codes/new`: the form in the order above, with help texts "Nəyi paylaşmaq
  olmaz" and "Link qəbul edilmir".
- `/[locale]/discount-codes/mine`: the user's own codes.
  - Each code shows its status: Gözləyir / Dərc olunub / Rədd edilib / Gizlədilib / Geri
    götürülüb / Vaxtı bitib / Götürülüb.
  - Each code also shows its reveals and feedback, with edit and withdraw actions.
- Nav: "Endirim kodları" in the web "More" menu.
- Admin: `/[locale]/admin/discount-codes` with the queues, reports and actions. Admins can see the
  code, and each view writes an audit line. The nav shows the number of pending codes plus open
  reports.
- A privacy policy paragraph, in all 4 languages.
- User text is rendered as plain text, never auto-linked.

### Mobile (`apps/mobile`)

Profile menu → "Endirim kodları", hidden when the config flag is off. Screens:
- the list, with category chips in the fixed order, search and sort;
- the detail, with reveal / claim, copy, feedback and report;
- the new-code form, in the same order as on web;
- "mine".

Signed-out users see the list. Revealing or posting sends them to sign-in.

### `/api/v1/discount-codes` (bearer, JSON; `/api/v1/config` exposes `discountCodesEnabled`)

- `GET /discount-codes?category&brand&q&sort&cursor` returns no `code` field and works signed
  out. With a category it also returns `brands: [{ key, label, count }]` (top 8) for the chips.
- `GET /discount-codes/[id]` returns `code` only to the poster, a revealer or the claimant.
- `POST /discount-codes`, `PATCH /discount-codes/[id]`, `POST /discount-codes/[id]/withdraw`.
- `POST /discount-codes/[id]/reveal` (public codes).
- `POST /discount-codes/[id]/claim` (single-use codes). The claim is one atomic
  `UPDATE … WHERE status='published' AND "claimedById" IS NULL`.
- `PUT /discount-codes/[id]/feedback` with `{ result }`.
- `POST /discount-codes/[id]/report`.
- `GET /discount-codes/mine`.

Errors:
- 401 `unauthorized`;
- 403 `phone_required`, `suspended`, `terms_required`;
- 404 `not_found` (also when the flag is off);
- 409 `duplicate` (with the existing id), `already_claimed`, `claim_limit`, `active_limit`,
  `locked_after_reveal`;
- 400 field codes, including `noLinks`;
- 429 `rate_limited`.

### Worker (`apps/worker`)

- `discount-codes-expire` runs daily at 03:10 Asia/Baku. It marks codes with `validUntil < today`
  as `expired` (which hides them) and sets or clears `staleAt`.
- `discount-code-notices` runs every 10 minutes. It sends notices, merges `claimed` notices per
  user per day, and sends `expiring` notices 3 days before expiry.
- Purge: codes that are `expired`, `withdrawn`, `rejected` or `claimed` are deleted 180 days after
  `statusChangedAt`, together with their reveals, feedback and reports.

### i18n

- Namespaces: `discountCodes`, `admin.discountCodes`, `mobile.discountCodes`.
- Notification templates go in `packages/i18n/src/discount-code-message.ts`, with tests.
- Section name: az "Endirim kodları", en "Discount codes", ru "Промокоды", tr "İndirim kodları".
- Category names are in the table under Scope.
- Field labels (az): "Kateqoriya", "Brend", "Kod", "Bitmə tarixi", "Endirim faizi", "Hansı
  şərtlərdə keçərlidir", "Növ".
- Disclaimer (az draft): "Endirim kodlarını istifadəçilər paylaşır. TravelApp kodlarda adı
  çəkilən şirkətlərlə bağlı deyil, kodları yoxlamır və işləyəcəyinə zəmanət vermir. Şərtləri
  şirkətin öz saytında yoxlayın. Kod üçün heç vaxt pul ödəməyin, şifrə və ya kart məlumatı
  verməyin."

### Analytics

PostHog events `discount_code_posted`, `discount_code_revealed`, `discount_code_claimed`,
`discount_code_feedback` and `discount_code_reported` carry category, kind and percent only. They
never carry the code, the brand or the conditions.

### Link detector test cases (`links.test.ts`)

Each of these must be rejected:
- `https://site.com`, `http://x.az/a`, `hxxp://site.com`
- `www.site.com`, `WWW site com`
- `site.com`, `site . com`, `s i t e . c o m`
- `site(dot)com`, `site [dot] com`, `site nöqtə com`, `site точка ru`, `site nokta com.tr`
- `booking.com`, `booking nöqtə com`
- brand `Booking.com`, brand `azal nöqtə az`
- `site。com`, `site․com`
- `ѕіte.соm` (Cyrillic look-alikes), `site\u200B.com` (zero-width character)
- `bit.ly/abc`, `bitly abc`, `t.me/channel`, `t me channel`, `wa.me/994…`, `goo gl/xyz`
- `192.168.0.1`, `user@mail.com`, `@mychannel`, `mailto:a@b.az`, `javascript:alert(1)`
- `QR kodu skan et`, `linkə keç`, `ссылка в профиле`, `bağlantı bio'da`

Each of these must be accepted:
- `Booking-də min. 100 AZN sifariş`
- `Yalnız Bakı–Tbilisi, 1–31 mart`
- `Yeni istifadəçilər üçün`
- `Tətbiqdə keçərlidir`
- `10.03.2027-dək uçuşlar` (a date with dots)
- `3.5 saatdan uzun turlar`
- code `SPRING25`
- brand `AZAL`, `AJet`, `Booking`, `Qatar Yolları`, `B&B Hotels`, `Pegasus`
- code `BAKU-AZ` (accepted, but pre-moderated)

## Acceptance criteria

Browse and signed-out

1. A signed-out visitor on `/az/discount-codes` sees published, unexpired codes and the
   disclaimer. Each card shows, in order: brand (as the title, with the category), masked code,
   expiry date, percent and conditions. "Kodu göstər" and "Kod paylaş" go to sign-in and return to the same page.
2. `GET /api/v1/discount-codes` without a token returns 200 with no `code` on any item.
   `POST …/[id]/reveal` without a token returns 401.
3. Category tabs appear in the order Hamısı, Otel, Hava yolları, Turlar, Avtobus, Qatar, in all
   4 languages.
4. An empty category shows "Bu bölmədə hələ endirim kodu yoxdur" with "Kod paylaş". "Hamısı"
   shows the same when there are no codes at all. A search with no matches shows "Heç nə
   tapılmadı".
5. When the list request fails, web and mobile show an error with "Yenidən cəhd et" and no codes.
6. The pages send `noindex` and are not in `sitemap.xml`.
7. Expired, withdrawn, rejected, hidden, pending and claimed codes never appear in the list.
   Their detail URL returns 404 for everyone except the poster and admins.
8. "Works best" ranks 4 worked / 0 failed above 1 / 0. A stale code comes last with the text
   label "Ehtimal ki, işləmir".
9. No screen, notification or API message in any language uses "kupon / vauçer / coupon /
   voucher / купон / ваучер" outside the "Nəyi paylaşmaq olmaz" help text (i18n test).
10. With `DISCOUNT_CODES_ENABLED` unset, the section is on (production included). Set to `false`,
    the web routes and the API return 404, and neither nav shows the section.
11. No discount-code page, on web or mobile, contains an outbound link, and no user text is
    auto-linked.

Posting

12. The form shows the fields in this order: Kateqoriya, Brend, Kod, Bitmə tarixi, Endirim
    faizi, Hansı şərtlərdə keçərlidir, Növ. Brend is free text (no picker); a missing brand,
    under 2 or over 40 characters, or with characters outside letters / digits / spaces /
    `& - . '` is refused; `Booking.com` as a brand is refused with `noLinks`. In "Hava yolları", codes posted with the brands "AZAL", "azal" and "AJet" show brand chips
    "AZAL (2)" and "AJet (1)"; tapping "AZAL" lists both AZAL codes, each showing the brand as
    typed. A search for "ajet" or "a-jet" finds the AJet code.
13. A user without a verified phone sees "Kod paylaşmaq üçün telefonunuzu təsdiqləyin" with a
    link to verification. The API returns 403 `phone_required`.
14. The first post requires accepting the terms; until then the API returns 403
    `terms_required`. The form cannot be submitted until the three declarations are ticked.
15. A missing category is refused.
16. A missing expiry, a past expiry, or one more than 365 days ahead is refused. There is no
    default expiry.
17. A percent that is missing, 0, 91, 12.5 or text is refused. 1 and 90 are accepted.
18. Missing conditions, or conditions under 10 characters, are refused.
19. Every "rejected" case in the link-detector list is refused with `noLinks` in the code,
    conditions and report details. Every "accepted" case passes.
20. Conditions containing an e-mail, phone number, card number (Luhn), IBAN, password words or a
    money request are refused with the matching message.
21. A code with spaces, under 3 or over 40 characters, or a Luhn card number is refused.
22. Posting the same code in the same category while an active one exists returns 409
    `duplicate`, with a link to the existing code.
23. A user's first 3 codes, and any TLD-like code, are saved as "Gözləyir" and are not listed
    until approved. The user's 4th normal code publishes at once.
24. The 6th code in a day returns 429. The 21st active code returns 409 `active_limit`.

Reveal, claim, feedback

25. Tapping "Kodu göstər" on a public code shows it with a copy button. One reveal row exists,
    and revealing again adds none.
26. The first user to tap "Götür" on a single-use code sees the code, and the code leaves the
    list. A concurrent second claim gets 409 `already_claimed`.
27. A 4th single-use claim within 7 days returns 409 `claim_limit`.
28. The poster sees their own code and cannot give feedback on, report or claim it.
29. "İşlədi / İşləmədi" is offered only after a reveal or claim; before that the API returns 403.
    Changing the answer updates the summary.
30. More than 60 reveals in an hour return 429 without the code.

Reports and moderation

31. A user can report a code with a reason, including `takedown`. A second report by the same
    user is refused. Once 3 different users have reported a code it is hidden (`statusReason:
    auto`) and appears under Admin → Auto-hidden.
32. Admins can:
    - search the brand and the conditions;
    - approve, edit the brand text, reject (with a reason), hide, unhide and delete codes;
    - resolve reports with a note;
    - suspend and lift a member.

    A suspended member's codes are hidden, and posting, claiming and feedback return 403
    `suspended`.
33. The poster gets a notification in their language when a code is approved, rejected or hidden
    by an admin (with the reason worded), and one merged notice per day for claims. The code is
    never included.
34. Non-admins get 404 on `/admin/discount-codes`.

Lifecycle, privacy, i18n, mobile

35. The daily job marks codes past their expiry as expired, and they leave the list the next day.
36. The `code` column holds ciphertext. Logs, Sentry and PostHog contain no code or conditions.
37. The poster appears as "İstifadəçi" with "Telefon təsdiqlənib" and their worked count, never
    with a name, e-mail or profile link.
38. The data export contains the user's codes (decrypted), reveals, claims, feedback and reports.
39. Deleting an account removes the user's codes, reveals, feedback and reports. Codes they
    claimed keep `claimedById = null`, and counts on other people's codes drop accordingly.
40. Codes that ended 180 days ago are purged together with their rows.
41. All screens, errors and notifications exist in az, en, ru and tr (parity test).
42. On mobile, the list, detail, reveal / claim, copy, feedback, report, new and mine screens
    work against `/api/v1`. A signed-out reveal goes to sign-in, and network errors offer retry.
43. Smoke test:
    - user A (phone verified) posts 4 codes (Otel / Booking, Hava yolları / AZAL, Turlar,
      Qatar), each with a brand;
    - the first is pending until an admin approves it;
    - user B reveals one and answers "İşlədi", and A sees the count;
    - B claims A's single-use code, and user C gets `already_claimed`;
    - a post with `booking nöqtə com` in the conditions is refused;
    - 3 reports hide a code automatically.

## Risks

- **Legal and company terms (owner accepted the risk, 28 Dec 2026; no lawyer review)**:
  - Promo terms may limit who can use or publish a code.
  - Brand names typed by users are trademarks.
  - Mitigations: names appear as plain user text only (no logos, no links); the disclaimer says
    "not affiliated"; takedown requests via `SUPPORT_EMAIL` are handled by admin hide or delete
    and the `takedown` report reason; only transferable codes are allowed; there is no resale.
  - Whether a formal notice-and-takedown process is required in AZ / EU is not known; the owner
    chose to launch without checking.
- **Affiliate conflict (accepted with the legal risk)**:
  - Travelpayouts and its partner programmes may forbid using or promoting codes that were not
    issued to the affiliate, and using a code can void the commission.
  - Mitigation: codes have no links, never go through `/go`, carry no marker and are not shown
    next to affiliate offers.
  - Not a launch gate any more. If a partner objects, turn the section off with the kill switch.
- **Fraud, scams and phishing**:
  - Mitigations: no links in any form; guards against money, contact details and credentials;
    pre-moderation; phone-verified posters; reports with auto-hide; suspension; no contact between
    users.
  - A determined user can still describe a place to go in words. The `link` report reason and
    admin review cover that.
- **Free-text brand**: users spell brands differently ("Azal", "AZAL", "Azərbaycan Hava
  Yolları"), so grouping is imperfect, and a brand can be misused (a fake or offensive name).
  Mitigations: `brandKey` normalisation, the suggestion list, the duplicate check per category
  plus code, feedback ranking, search, the `takedown` and `inappropriate` report reasons, and
  admin edit / hide.
- **Link-detector false positives**: real conditions such as "10.03.2027" or "3.5 saat" must pass,
  and the test list covers this. A refused user sees the reason and can rephrase.
- **Personal data**: booking references cannot be detected automatically. Mitigations: the
  declarations, `personal_data` reports, fast admin action and an encrypted code.
- **Harvesting and hoarding**: sign-in is needed to reveal, reveals and claims are limited, and
  the pages are `noindex`.
- **Quality**: required expiry, the stale rule and feedback ranking.
- **Cost**: low. Moderation time grows with the number of posts.

## Owner decisions (decided 27–28 Dec 2026)

1. **Coupons or codes?** Decided: **discount codes only**, named "Endirim kodları", with no coupon
   or voucher wording.
2. **Categories?** Decided: **Otel, Hava yolları, Turlar, Avtobus, Qatar**, shown in that order.
   Otel includes hotel and booking-platform promo codes.
3. **Brand list?** Decided: **none to pick from.** The user writes the brand as free text in a
   required "Brend" field (decided 28 Dec 2026), spelled as they like; it is searchable and
   grouped by a normalised key.
4. **Form order?** Decided: category, **brand**, then **code, expiry date, discount percent,
   conditions**. Cards show the brand as the title, then the same order.
5. **Links?** Decided: **never accepted, in any form.** There are no outbound links on discount
   code pages at all.
6. **Expiry?** Decided: **required**, with no default. Past dates are refused, the maximum is 365
   days ahead, and expired codes are hidden automatically.
7. **Selling or swapping?** Decided: **no**, free sharing only.
8. **Allowed content?** Decided: transferable promo codes only. No name-bound codes, refunds,
   points, paid gift cards, booking references or logins.
9. **Who can post?** Decided: users with a verified e-mail and phone. Revealing needs sign-in.
10. **Moderation?** Decided: each user's first 3 codes are pre-moderated, and a code is hidden
    automatically after 3 reports. Admins can hide or delete codes for takedown requests.
11. **Single-use codes?** Decided: yes, for the first claimant only, with 3 claims per 7 days.
12. **Signed-out visitors and search engines?** Decided: the list is visible signed out, codes
    only after sign-in, and the pages are `noindex`.
13. **How is the poster shown?** Decided: anonymous "İstifadəçi" with a badge and their worked
    count.
14. **Referral codes?** Decided: not in v1.
15. **Free or Premium?** Decided: free for all.
16. **Retention?** Decided: codes are deleted 180 days after they end.
17. **"New code" alerts?** Decided: later.
18. **Launch gate?** Decided (28 Dec 2026): **no lawyer review; on in production.**
    `DISCOUNT_CODES_ENABLED` stays as a kill switch and defaults to on. The always-visible
    disclaimer stays.
19. **Duplicate rule?** Decided: same category + same code; the brand is not part of it.

Nothing is open. The owner accepted the legal and affiliate risks listed under Risks.

## Design

### Where it lives and how people get there

- **Web**: `/[locale]/discount-codes` (list), `/[locale]/discount-codes/[id]` (detail),
  `/[locale]/discount-codes/new` (form), `/[locale]/discount-codes/mine` (my codes),
  `/[locale]/admin/discount-codes` (admin). No new tab: the phone tab bar (`mobile-nav.tsx`) has
  five tabs already, so **"Endirim kodları"** goes in its **More** list (icon `TicketPercent`,
  after Səfərlərim and before Pasportum, because it belongs to trip planning) and in the
  desktop header **More** disclosure (`header-nav.tsx`), in the same position. Any
  `/discount-codes*` path keeps **More** active. Both items are hidden only when the kill switch
  is off.
- **Mobile**: stack screens `discount-codes/index`, `discount-codes/[id]`, `discount-codes/new`
  (modal, `presentation: 'modal'`) and `discount-codes/mine`. Entry is the **Profile tab menu**,
  as the first row of `MoreMenu`, and it is hidden when `/api/v1/config` returns
  `discountCodesEnabled: false`.
  - **Why Profile**: the five tabs (Explore, Search, Visa, Prices, Profile) are full, and a sixth
    tab would shrink labels on mid-range Android phones. The Profile tab already works as the
    app's "More": it holds Səfərlərim, Pasportum, Travel buddy, claims and reminders. This
    matches the web, where the section is under More. People look for codes now and then, not
    every day, so a tab is not needed. Explore stays free of codes, because the spec puts codes
    on other pages out of scope.
  - **Signed-out gap fixed**: today the signed-out Profile screen shows only the sign-in card and
    the language picker, so signed-out users could not reach the list. Add one row card
    "Endirim kodları →" between the sign-in card and the language picker (same `Pressable` +
    `Card` style as the Səfərlərim card) so the decided "list visible signed out" works on
    mobile too. Offline: the row is hidden (the list needs the network).
- **Notifications** (approved / rejected / hidden / claimed / expiring): a tap opens
  `discount-codes/mine` with that code highlighted. Telegram button "Kodlarıma bax".
- **No outbound links** anywhere on these screens: no company links, no "go to site" button, no
  `/go`. User text (brand, conditions, report details) is plain text (`whitespace-pre-line`, never
  auto-linked; mobile `Text` without `dataDetectorType`).

### Components (reuse first)

- Web: card shell `rounded-card bg-white shadow-soft ring-1 ring-ink-100`; `btn.primary /
  secondary / danger`, `input`, `ErrorText`, `ToastText`, `Spinner`, `Sheet` (dialog / bottom
  sheet), `Confirm` and `copyText` from `components/expenses/expense-ui.tsx`; `RetryButton`;
  `Field` from `components/admin/ui.tsx`; the radio-card pattern of `buddy/report-form.tsx` for
  report reasons and kind; the phone step stays on `/[locale]/buddy/verify`; admin uses
  `PageTitle`, `Toast`, `confirm-button.tsx` and `report-resolve-form.tsx`.
- Mobile: `Card`, `Button`, `Chip`, `Notice`, `Loading`, `ErrorState`, `SignInPrompt`, `styles`
  from `src/ui.tsx`; `DateField` (`date-field.tsx`); `expo-clipboard` (already a dependency);
  colours from `theme.ts`.
- **New, because nothing fits**:
  - `DiscountCodeCard` (web `components/discount-codes/code-card.tsx`, mobile
    `src/discount-code-card.tsx`). It has a fixed field order and reveal / claim / copy /
    feedback states that no existing card has. `DealCard` and `OfferCard` are price cards with
    partner links, which this feature must not have.
  - `CategoryFilter` and `BrandFilter`: chip rows of links. They are URL filters
    (`?category=airline&brand=azal`), not an ARIA tablist like `WeekendTabs`, because each choice
    loads a different list, and a link can be shared and survives a reload. Each chip is a link
    with `aria-current="page"` on the chosen one, inside `<nav aria-label="Kateqoriyalar">` /
    `<nav aria-label="Brendlər">`.
  - `MaskedCode`: the code box with masked and revealed states, a copy button and an
    `aria-live` announcement.

Category icons (lucide / Ionicons, always next to the word): Otel `BedDouble` / `bed-outline`,
Hava yolları `Plane` / `airplane-outline`, Turlar `Map` / `map-outline`, Avtobus `Bus` /
`bus-outline`, Qatar `TrainFront` / `train-outline`, Hamısı `LayoutGrid` / `grid-outline`.

### The code card (list, detail, mine)

The DOM order and the visual order are the same as the owner's order: brand, code, expiry,
percent, conditions. The brand is the card heading (`h2` on the list, `h1` on the detail page),
so a user scanning "Hava yolları" sees "AZAL", "AJet" first. The other four fields are a `<dl>`
with visible labels, so screen readers read label and value together.

```
┌───────────────────────────────────────────────┐
│ [Plane] Hava yolları           [Users] Hamı üçün│  ← category line · kind badge
│ AZAL                                          │  ← brand title (as typed)
│ Kod            ┌──────────────┐               │
│                │ • • • • • •  │ [Kodu göstər] │  ← 1 code (masked) + main action
│                └──────────────┘               │
│ Bitmə tarixi   31 mart 2027                   │  ← 2 expiry (+ "3 gün qalıb" ≤ 7 days)
│ Endirim        −15 %                          │  ← 3 percent (text-2xl bold)
│ Şərtlər        Yalnız Bakı–İstanbul, min. 2   │  ← 4 conditions (plain text,
│                sərnişin, 1–31 mart …          │     3 lines + "Davamını oxu")
│ ───────────────────────────────────────────── │
│ ✓ Son 30 gündə 4 nəfərdə işlədi · 1 nəfərdə   │  ← feedback summary
│   işləmədi                                    │
│ İstifadəçi · Telefon təsdiqlənib · 9 dəfə     │  ← anonymous poster
│ işləyib                           [⚑ Şikayət] │
└───────────────────────────────────────────────┘
```

- **Category line**: icon + word, `text-xs font-semibold uppercase tracking-wide text-ink-500`.
  On a category-filtered list it stays (it costs one line and keeps cards the same everywhere).
- **Kind badge** (text + icon, never colour alone): "Hamı üçün" (`Users`, ink-100 bg) or "Bir
  dəfəlik" (`Ticket`, sun-50 bg / amber-900 text).
- **Brand title**: `text-xl font-bold text-ink-900`, shown exactly as typed. It wraps; it is never
  truncated (40 characters fit in 2 lines at 375 px). On the list it is the link to the detail
  page (`/discount-codes/[id]`, internal). The buttons inside the card are not nested in it.
- **1. Code**: a mono box (`font-mono tracking-widest text-lg`, ink-50 bg, dashed ink-200 ring)
  showing `••••••`, always 6 dots whatever the real length, so the length is not leaked.
  - `aria-label`: `discountCodes.maskedA11y` "Kod gizlidir".
  - The main action is next to it: **"Kodu göstər"** (public codes) or **"Götür"** (single-use),
    primary, 44 px.
  - After a reveal, the box shows the code (`select-all`), and the action becomes **"Kopyala"**
    (`Copy` icon; after a tap it shows "Kopyalandı" with `Check` for 2 s). `aria-live="polite"`
    announces "Kod: S P R I N G 2 5" (characters spaced) once.
  - On phone the box and the button stack when the code is longer than 14 characters. The code
    wraps with `break-all` and is never truncated.
- **2. Expiry**: "31 mart 2027" (Intl, the user's locale). When 7 days or less are left, it adds
  `CalendarClock` + "3 gün qalıb", with an amber-900 word (the word carries the meaning). On the
  last day: "Bu gün bitir".
- **3. Percent**: "−15 %", `text-2xl font-bold text-brand-700`, `tabular-nums`. `aria-label`
  "15 faiz endirim". It stays in position 3 of the fields (owner order). Its size makes it easy
  to scan without moving it.
- **4. Conditions**: plain user text. On the list it is clamped to 3 lines (`line-clamp-3`) with
  a "Davamını oxu" button that expands it in place (`aria-expanded`). In full on the detail page.
- **Below a rule**:
  - The feedback summary, with `ThumbsUp` / `ThumbsDown` and the words. With no answers yet:
    "Hələ rəy yoxdur".
  - Stale: an amber pill `AlertTriangle` "Ehtimal ki, işləmir", placed above the summary.
  - The poster line `posterLine`: "İstifadəçi · Telefon təsdiqlənib · {count} dəfə işləyib".
    `BadgeCheck` icon, no avatar, no profile link.
  - "Şikayət et": a `Flag` text button, 44 px, at the end of the row.
- **After a reveal or claim**: a feedback row appears under the code. "Kod işlədi?" with two
  toggle buttons **"İşlədi"** (`ThumbsUp`) and **"İşləmədi"** (`ThumbsDown`), each 44 px with
  `aria-pressed`. The chosen one is filled and has a check. Tapping the other one changes the
  answer. After a change: toast "Rəyiniz yadda saxlandı".
- **Poster's own code** (list, detail): instead of reveal, it shows the code itself with
  "Sizin kodunuz" (`User` icon pill), plus "Mənim kodlarım →". There is no feedback, report or
  claim.

### Screen 1: list `/[locale]/discount-codes`

Main action: **find a code and reveal it**. "Kod paylaş" comes second.

Content order:

1. Header row:
   - h1 `discountCodes.title` "Endirim kodları";
   - subtitle `subtitle` "İstifadəçilərin paylaşdığı endirim kodları: otel, hava yolları, turlar,
     avtobus və qatar.";
   - on the right, **"Kod paylaş"** (secondary button, `Plus` icon; it goes to sign-in when
     signed out);
   - "Mənim kodlarım" as a text link (signed in only).
2. **Disclaimer**, always visible and never collapsed: `Info` icon, ink-50 bg, `text-sm
   text-ink-700` (≥ 4.5:1), the full `disclaimer` text.
3. **CategoryFilter**: Hamısı · Otel · Hava yolları · Turlar · Avtobus · Qatar, in this fixed
   order, 44 px chips. On phone the row scrolls sideways inside its own box with
   `overflow-x-auto` and a right fade, and the page itself never scrolls sideways. The selected
   chip scrolls into view.
4. **BrandFilter** (only when a category is chosen and it has codes from at least 2 brands):
   "Bütün brendlər" · then up to 8 brand chips from the API `brands` list, most codes first, each
   "AZAL · 2" (label = the most used spelling, count with `aria-label` "AZAL, 2 kod"). Same
   chip style, a smaller row (`text-sm`) so it reads as the second level. Choosing a brand keeps
   the category; changing the category clears the brand. Brands beyond 8 are reached through the
   search.
5. A row with search and sort:
   - Search: `type="search"` with the visible label `searchLabel` "Brend və ya şərtlərdə axtar"
     and the placeholder "Məsələn: AZAL, Booking, Bakı–Tbilisi". It submits on Enter and on a
     400 ms pause, and sets `?q=`. Case and letters like ə/e, ş/s do not matter.
   - Sort: a `<select>` with the label `sortLabel` "Sırala": "Ən yaxşı işləyən" (default) / "Ən
     yeni" / "Tezliklə bitən" / "Ən böyük endirim". It sets `?sort=`.
   - Under the row, the result count `resultCount` "{count} kod" (plural rules), in
     `aria-live="polite"`.
6. **The list**:
   - one column on phone;
   - `lg:grid-cols-2` at 1440 (`max-w-6xl`), cards of equal height per row;
   - 20 per page, then a "Daha çox göstər" button (cursor). There is no infinite scroll, so the
     footer and focus stay reachable.

Layout:
- **375 px**: single column, 16 px gutters, the header button full width under the subtitle.
- **1440 px**: the header in one row, and search + sort in one row with the search at
  `max-w-md`.

Signed out: the list looks the same (brands, expiry, percent and conditions are public). "Kodu
göstər", "Götür" and "Kod paylaş" go to `/[locale]/sign-in?next=<current URL including
filters>`. A muted line in the header explains why: `signedOutHint` "Kodu görmək üçün daxil
olun."

### Screen 2: detail `/[locale]/discount-codes/[id]`

Main action: **reveal / claim**, then copy.

The content order is: back link "← Endirim kodları" (keeps the filters) → the card in full (brand
as h1, conditions unclamped, the same order) → the feedback block → the disclaimer → "Şikayət et"
(secondary, `Flag`).

The poster sees, in its place:
- a **status panel**: pill + reason, see Mine below;
- reveal and feedback counts;
- "Redaktə et" / "Geri götür".

Single-use code, not claimed: a muted line under "Götür", `claimHint` "Bu kod yalnız bir
dəfə işləyir. Götürsəniz, başqaları onu görməyəcək." The claim needs no confirm dialog: the hint
is shown before the tap, and the user simply gets the code.

### Screen 3: post form `/[locale]/discount-codes/new`

Main action: **"Kodu paylaş"**. It is one screen, and the fields come in the decided order:
Kateqoriya → Brend → Kod → Bitmə tarixi → Endirim faizi → Şərtlər → Növ.

0. **Kateqoriya** (`fieldset` + `legend`, `role="radiogroup"`): five icon + word chips, 44 px,
   wrapping into 2 rows on phone. Required, none preselected (so the choice is deliberate).
1. **Brend**: a text `input`, `maxLength=40`, `autocomplete="off"`, `autocapitalize="words"`.
   - Hint `brandHint` "Kod hansı şirkətə aiddir? Məsələn: AZAL, AJet, Booking. Link yazmayın."
   - A `<datalist>` suggests brands already used in the chosen category (from the same `brands`
     list; empty until a category is picked). Any text is accepted. It is a suggestion, not a
     picker.
   - It is checked on blur with the link detector and the contact guards. "Booking.com" gets the
     `noLinks` error and the extra hint `brandNoDomain` "Saytsız yazın: Booking".
2. **Kod**:
   - `input` mono, `autocapitalize="characters"`, `autocomplete="off"`, `spellcheck=false`,
     `maxLength=40`; the typed text is shown in upper case;
   - counter "0 / 40";
   - hint `codeHint` "Yalnız hərf, rəqəm, - və _. Boşluq olmadan.";
   - spaces are not removed silently (that could change the code); they raise the `codeFormat`
     error.
3. **Bitmə tarixi**: `<input type="date">` with `min`=today and `max`=today+365, **empty**. Hint
   `expiryHint` "Kodun son istifadə günü. Ən çox 1 il sonra."
4. **Endirim faizi**: `inputMode="numeric"` (mobile `number-pad`), a fixed "%" suffix inside the
   field, width 8 rem. Hint "1-dən 90-a qədər tam ədəd".
5. **Hansı şərtlərdə keçərlidir**: `textarea` 4 rows, counter "0 / 300", the hint from the spec.
   An inline warning box (`Ban` icon) sits right under the label: `noLinksNote` "Link qəbul
   edilmir".
6. **Növ** (radio cards, the pattern of `report-form.tsx`):
   - "Hamı istifadə edə bilər" (default), with the sub-line "Daxil olan hər kəs kodu görə bilər";
   - "Bir dəfəlik", with the sub-line "Kodu yalnız ilk götürən görür".
7. **Declarations**: three checkboxes, each a full label row (44 px). On the first post only, a
   fourth checkbox for the terms, "Endirim kodları qaydalarını qəbul edirəm". Next to it, a
   "Qaydalar" disclosure (`<details>`) opens the rules **in place** (not a link out).
8. The disclaimer, then the sticky submit button **"Kodu paylaş"** (primary). On phone it sits
   at the bottom with safe-area padding.

Above field 0 there is a collapsed `<details>` `whatNot.title` "Nəyi paylaşmaq olmaz", which
lists the forbidden kinds (the only place the forbidden words may appear; see the copy table).

**Validation**:
- Client-side on blur, using the pure core schema, `normalizeBrand` and `containsLink` from
  `packages/core`.
- Server-side again on submit.
- Errors appear under each field with `ErrorText`: `aria-invalid`, `aria-describedby`, and the
  `AlertCircle` icon plus the text.
- On submit with errors, focus moves to the first invalid field, and a summary
  `role="alert"` at the top says "{count} sahədə düzəliş lazımdır".
- Typed values are kept (`submitKeepingValues`).
- The button stays enabled: blocking it hides the reason. Without the declarations the submit
  shows the `declarationsRequired` error at the checkboxes.

**After submit**:
- Published: go to the detail page with the toast `toast.posted` "Kodunuz dərc olundu".
- Pending: go to Mine with that code at the top, plus the info toast `toast.pending` "Kodunuz
  göndərildi. Admin yoxladıqdan sonra siyahıda görünəcək."
- `duplicate` (409, same category + same code): a box at the top with `duplicate` "Bu
  kateqoriyada bu kod artıq paylaşılıb." and the internal link "Koda bax" to the existing id.
  The form keeps its values.

**Edit** reuses this screen:
- Title "Kodu redaktə et", button "Dəyişikliyi saxla".
- Category, code and kind are read-only (shown as text). Brand, percent, conditions and expiry
  are editable while nobody has revealed the code.
- After the first reveal, only the expiry is editable, and only to an earlier date (`max` =
  current expiry). An info line explains `lockedAfterReveal` "Kod artıq açılıb: yalnız bitmə
  tarixini qısalda və ya kodu geri götürə bilərsiniz."

### Screen 4: my codes `/[locale]/discount-codes/mine`

Main action: **check status**, second "Kod paylaş".

- The list of the user's codes, newest first, with the brand title and the code shown, not
  masked.
- Each card has a status pill, always icon + word:

  | Status | Pill |
  | --- | --- |
  | `pending` | `Clock` **Gözləyir** |
  | `published` | `CheckCircle` **Dərc olunub** |
  | `rejected` | `XCircle` **Rədd edilib** + the reason in words |
  | `hidden` | `EyeOff` **Gizlədilib** + the reason ("Şikayətlərə görə gizlədilib. Admin yoxlayacaq." / the admin reason) |
  | `withdrawn` | `Undo2` **Geri götürülüb** |
  | `expired` | `CalendarX` **Vaxtı bitib** |
  | `claimed` | `Ticket` **Götürülüb** |

- Each card also shows "{reveals} nəfər açıb" and the feedback summary.
- Actions: "Redaktə et" (when allowed), and **"Geri götür"** (danger text button, which opens
  `Confirm` "Kod siyahıdan çıxacaq və geri qaytarıla bilməz.").
- Above the list:
  - a usage line `mineView.activeUsage` "Aktiv kodlar: {n} / 20";
  - while the user still has fewer than 3 approved codes, an info note `mineView.premodNote`
    "İlk 3 kodunuz admin yoxlamasından keçir."

### Mobile screens (`apps/mobile`)

They follow the same order and copy as the web, in a `ScrollView` / `FlatList`.

- **List**:
  - The header title is "Endirim kodları", and the header right has a "Kod paylaş" button (text +
    `add` icon, 44 px).
  - The disclaimer `Card` comes first, then a horizontal `ScrollView` of category `Chip`s (fixed
    order), then (with a category chosen) a second horizontal row of brand `Chip`s, then a
    search `TextInput` with `accessibilityLabel`, then a row of sort `Chip`s (4 short labels:
    "Ən yaxşı", "Yeni", "Bitən", "Ən böyük" (`sortShort.*`), with the full label as
    `accessibilityLabel`).
  - Then a `FlatList` of `DiscountCodeCard`s with pull-to-refresh and `onEndReached` paging. A
    "Mənim kodlarım" row sits in the list header when signed in.
- **Detail**: the same as web. Copy uses `Clipboard.setStringAsync`, and the button shows
  "Kopyalandı" with `AccessibilityInfo.announceForAccessibility`.
- **New** (modal): the same field order.
  - Category is a `Chip` group with `accessibilityRole="radio"`.
  - Brand is a `TextInput` (`autoCapitalize="words"`, `autoCorrect={false}`) with up to 6
    suggestion chips under it from the chosen category's brands; a tap fills the field.
  - Code uses `autoCapitalize="characters"` and `autoCorrect={false}`.
  - Expiry is a `DateField` with min/max and no default value. It shows the "Tarix seçin"
    placeholder.
  - Percent uses `keyboardType="number-pad"`.
  - Conditions is a `multiline` field with a counter.
  - Kind uses 2 radio `Card`s.
  - The declarations use checkbox rows (`Pressable` + `checkbox` role, 44 px).
  - A sticky "Kodu paylaş" `Button` sits at the bottom. Errors appear under fields in
    `colors.danger`, together with the `alert-circle` icon.
- **Mine**: a `FlatList` with status pills (Ionicons `time-outline`, `checkmark-circle-outline`,
  `close-circle-outline`, `eye-off-outline`, `arrow-undo-outline`, `calendar-outline`,
  `ticket-outline`).
- **Signed out**: on the list, reveal / claim / "Kod paylaş" push `/sign-in`, then return to the
  same screen. `SignInPrompt` on Mine and New.
- **Phone verification**: the app has no phone step. A `Notice` with "Telefonu təsdiqlə (vebdə)"
  opens `session.webUrl('/buddy/verify?next=/discount-codes/new')` in the browser. This is the
  same pattern as the buddy status gate. It is our own site, not a user link.

### Screen 5: admin `/[locale]/admin/discount-codes`

Main action: **clear the Pending queue**. In the admin nav, "Endirim kodları" shows a count badge
(pending + open reports, as a number in a pill, with the sr text "{n} gözləyən").

- Queue tabs (links, `aria-current`): **Gözləyir ({n})** · **Şikayətlər ({n})** · **Avtomatik
  gizlədilib ({n})**, followed by a search over the brand and the conditions and a category
  select.
- Each row is a card (on desktop a table with a `<caption>`), with fields in the same order:
  - category and **brand** (as typed, with the normalised key in muted mono, e.g. `azal`, so
    admins see grouping);
  - code, masked, with the button "Kodu göstər (qeydə alınır)", which writes the audit line;
  - expiry, percent and conditions in full;
  - kind.
- **Flags** are shown as text pills: "İlk 3 koddan biri", "Domenə oxşar kod", "{n} şikayət".
- **The poster**: an internal anonymous id `U-…` (last 6 characters), "Telefon təsdiqlənib",
  published / rejected counts, and "Bütün kodları" (filter by poster). No e-mail is shown in the
  list.
- **Reports** (Şikayətlər / Avtomatik gizlədilib): reason words, details as plain text, date,
  and a resolve form (`report-resolve-form.tsx`) with a note.
- **Actions** (44 px buttons):
  - **Təsdiqlə** (primary);
  - **Brendi düzəlt**: an inline text field to fix a misleading or offensive brand (same
    validation), so a good code need not be rejected for a bad brand;
  - **Rədd et**, which opens a reason select (`not_transferable`, `personal_data`, `scam`,
    `sale`, `link`, `takedown`, `inappropriate`, `other`; worded as in the report reasons);
  - **Gizlət** / **Göstər**;
  - **Sil** (danger, `confirm-button`);
  - **Üzvü dayandır** (danger, with a required reason) / **Dayandırmanı götür**.

  After an action: a `Toast` ("Təsdiqləndi", "Brend yeniləndi", "Rədd edildi", "Gizlədildi",
  "Silindi", "Dayandırıldı"), and the row leaves the queue. Focus moves to the next row's first
  action.
- Empty queue: `CheckCircle` "Gözləyən kod yoxdur". Non-admins get 404 (existing layout).

### States

| State | Web | Mobile |
| --- | --- | --- |
| Loading | Skeleton: the chip rows, then 3 cards with a brand bar and the same field rows (`animate-pulse`, `aria-busy="true"`); the reveal button shows `Spinner` with "Açılır…" | `Loading`; the button is in its `busy` state |
| **Signed out** | The list is visible. Reveal, claim and post link to sign-in with `?next=`, and the header line says "Kodu görmək üçün daxil olun." Mine and New redirect to sign-in. | Same, with `/sign-in` and a return to the screen. `SignInPrompt` on Mine and New |
| **Empty category** | Category icon (no illustration), `empty.category` "Bu bölmədə hələ endirim kodu yoxdur", `empty.hint` "İstifadə etməyəcəyiniz kodu paylaşın, başqasına lazım olar." and primary "Kod paylaş" (opens the form with that category chosen) | Same in a `Card` |
| Empty "Hamısı" | The same text, with the same button | Same |
| Brand chosen, no codes left (e.g. after the last one was claimed) | `empty.brand` "{brand} üçün hələ kod yoxdur" + "Bütün brendlər" | Same |
| Search, no match | `empty.noResults` "Heç nə tapılmadı" + `empty.noResultsHint` "Başqa söz yazın və ya bütün kateqoriyalara baxın." + "Axtarışı təmizlə" (keeps the category) | Same |
| Mine empty | `empty.mine` "Hələ kod paylaşmamısınız" + "Kod paylaş" | Same |
| **Error (list)** | No cards. `errors.loadError` "Endirim kodlarını yükləmək alınmadı." + `RetryButton` "Yenidən cəhd et" | `ErrorState` with retry |
| Error (reveal / claim / feedback / report) | An inline `ErrorText` under the button: `errors.actionError` "Alınmadı. Yenidən cəhd edin." The button stays usable, and the card keeps its state | `Notice` tone error under the button |
| **Pending moderation** (poster) | Mine: the `Clock` pill "Gözləyir", the note "Admin yoxladıqdan sonra siyahıda görünəcək." Detail (poster only) shows the same panel. Others get 404 | Same |
| Rejected / hidden (poster) | The pill plus the reason in words (`rejectReason.*`). Hidden by reports: "Şikayətlərə görə gizlədilib. Admin yoxlayacaq." | Same |
| **Single-use, claimed by me** | The code is shown with the pill `Ticket` "Siz götürdünüz", copy and feedback. It stays on the detail page and in the API for the claimant | Same |
| **Single-use, someone was faster** (409 `already_claimed`) | The card replaces its actions with `Ticket` "Götürülüb" + `errors.alreadyClaimed` "Bu kodu sizdən əvvəl başqası götürdü." After 4 s, or on "Bağla", the card leaves the list (focus moves to the next card) | Same; removed on the next refresh or "Bağla" |
| Claim limit (409 `claim_limit`) | Inline under "Götür": `errors.claimLimit` "7 gün ərzində ən çox 3 bir dəfəlik kod götürmək olar. Bir neçə gün sonra yenidən cəhd edin." Public codes still work | Same |
| **Expired** | Never listed. A detail page or card opened before the daily job sees 404 on reveal and gets `CalendarX` `errors.expired` "Bu kodun vaxtı bitib." + "Endirim kodlarına qayıt". Mine: the "Vaxtı bitib" pill | Same |
| Not listed anymore (withdrawn / hidden while viewing) | `errors.gone` "Bu kod artıq siyahıda deyil." + back link | Same |
| Stale | The amber pill "Ehtimal ki, işləmir" (icon + word), and the card is ranked last | Same |
| **Rate-limited** (429) | Inline under the button, no code shown: `errors.rateLimited` "Çox tez-tez cəhd etdiniz. Bir az sonra yenidən yoxlayın." The button is disabled for 60 s with the text "1 dəqiqə gözləyin". On the form, the post limit gives `errors.dailyLimit` "Bu gün 5 kod paylaşmısınız. Sabah yenidən cəhd edin." | Same |
| Active limit (409 `active_limit`) | A form-top box: `errors.activeLimit` "Eyni anda ən çox 20 aktiv kodunuz ola bilər. Köhnə kodu geri götürün." + "Mənim kodlarım" | Same |
| **Link rejected** (`noLinks`) | Under the field (brand, code, conditions or report details): the `Ban` icon plus `errors.noLinks` "Link qəbul edilmir — heç bir formada (sayt, qısa link, QR, 'nöqtə' ilə yazılmış ünvan)". When the detector returns the match, it adds `errors.noLinksMatch` "Tapılan hissə: «{match}»"; on the brand it also adds `brandNoDomain`. The field gets `aria-invalid`, and the text is kept so the user can rephrase. Checked on blur and on submit; a plain company name ("Booking", "AZAL") never triggers it | Same, under the field |
| Brand errors | `errors.brandRequired` "Brendi yazın", `errors.brandLength` "Brend 2–40 simvol olmalıdır", `errors.brandFormat` "Brenddə yalnız hərf, rəqəm, boşluq və & - . ' ola bilər" | Same |
| Other text guards | Under brand / conditions / details: `errors.noContact` "E-poçt və ya telefon nömrəsi yazmayın.", `errors.noMoney` "Pul, satış və ya dəyişmə barədə yazmaq olmaz: kodlar pulsuz paylaşılır.", `errors.noCard` "Kart nömrəsi yazmayın.", `errors.noIban` "IBAN yazmayın.", `errors.noCredentials` "Login, şifrə və ya PIN yazmayın." | Same |
| Phone not verified (403 `phone_required`) | The form is replaced by a card: `ShieldCheck`, `errors.phoneRequired` "Kod paylaşmaq üçün telefonunuzu təsdiqləyin" + primary "Telefonu təsdiqlə" (`/buddy/verify?next=…`) | `Notice` + a web button |
| Terms not accepted (403 `terms_required`) | The terms checkbox gets the error `errors.termsRequired` "Davam etmək üçün qaydaları qəbul edin." | Same |
| Suspended (403 `suspended`) | Form, claim and feedback: `errors.suspended` "Sizin endirim kodları bölməsindən istifadəniz dayandırılıb." The list stays readable | Same |
| Locked after reveal (409) | The edit form shows `errors.lockedAfterReveal` (above) | Same |
| Already reported | The report sheet shows `report.already` "Bu kod barədə artıq şikayət etmisiniz." | Same |
| Long text | ru/tr labels wrap. The brand title wraps (never truncated). `dt` sits above `dd` on phone and side by side (`grid-cols-[8rem_1fr]`) at ≥ 640 px. A 40-char code wraps with `break-all`. Conditions are clamped to 3 lines on the list. Brand chips truncate at 20 characters with the full name in `aria-label` and `title` | `numberOfLines={3}` + "Davamını oxu"; brand chips `numberOfLines={1}` |
| Many items | 20 per page, "Daha çox göstər"; the count line updates. At most 8 brand chips, the rest by search. Mine is paged by 20 | `FlatList` paging |
| Kill switch off | Routes 404, and the nav items are hidden | The menu rows are hidden |

### Report sheet

It opens from "Şikayət et" (`Sheet` on web: a bottom sheet on phone, a dialog on desktop; a modal
on mobile).

- The title `report.title` "Kod barədə şikayət", with the brand and percent under it ("AZAL ·
  −15 %") so the user knows which code it is.
- Radio cards with the reasons:
  - `not_transferable` "Başqasına verilə bilən kod deyil";
  - `personal_data` "Şəxsi məlumat var";
  - `scam` "Fırıldaqçılıq";
  - `sale` "Pulla satılır və ya dəyişdirilir";
  - `link` "Gizli link və ya ünvan";
  - `takedown` "Şirkət adından sui-istifadə / silinmə tələbi";
  - `inappropriate` "Uyğunsuz məzmun";
  - `other` "Digər".
- Optional details (`textarea`, 500, the same guards).
- The primary button **"Şikayət göndər"**.
- Success: the toast `report.sent` "Şikayətiniz göndərildi. Təşəkkür edirik.", and the button on
  the card becomes "Şikayət edilib" (disabled).

### Copy (i18n keys, az; the developer adds en / ru / tr)

The section name and the category names are fixed in the spec (Scope, i18n). The forbidden words
("kupon", "vauçer", "voucher", "coupon", "купон", "ваучер") may appear **only** in
`discountCodes.whatNot.*`. Brand names typed by users are never translated.

| Key | az |
| --- | --- |
| `discountCodes.title` / `nav` | Endirim kodları |
| `discountCodes.subtitle` | İstifadəçilərin paylaşdığı endirim kodları: otel, hava yolları, turlar, avtobus və qatar. |
| `discountCodes.disclaimer` | (the spec draft, word for word) |
| `discountCodes.categories.all` / `hotel` / `airline` / `tour` / `bus` / `train` | Hamısı / Otel / Hava yolları / Turlar / Avtobus / Qatar |
| `discountCodes.categoriesLabel` | Kateqoriyalar |
| `discountCodes.brandsLabel` / `allBrands` | Brendlər / Bütün brendlər |
| `discountCodes.brandChipA11y` | {brand}, {count} kod (plural) |
| `discountCodes.share` | Kod paylaş |
| `discountCodes.mine` | Mənim kodlarım |
| `discountCodes.searchLabel` / `searchPlaceholder` | Brend və ya şərtlərdə axtar / Məsələn: AZAL, Booking, Bakı–Tbilisi |
| `discountCodes.sortLabel` | Sırala |
| `discountCodes.sort.best` / `newest` / `expiring` / `percent` | Ən yaxşı işləyən / Ən yeni / Tezliklə bitən / Ən böyük endirim |
| `mobile.discountCodes.sortShort.*` | Ən yaxşı / Yeni / Bitən / Ən böyük |
| `discountCodes.resultCount` | {count} kod (plural) |
| `discountCodes.loadMore` | Daha çox göstər |
| `discountCodes.signedOutHint` | Kodu görmək üçün daxil olun. |
| `discountCodes.fields.category` / `brand` / `code` / `validUntil` / `percent` / `conditions` / `kind` | Kateqoriya / Brend / Kod / Bitmə tarixi / Endirim faizi / Hansı şərtlərdə keçərlidir / Növ |
| `discountCodes.card.code` / `expiry` / `percent` / `conditions` | Kod / Bitmə tarixi / Endirim / Şərtlər |
| `discountCodes.maskedA11y` | Kod gizlidir |
| `discountCodes.reveal` / `revealing` | Kodu göstər / Açılır… |
| `discountCodes.revealA11y` | Kodu göstər: {brand}, −{percent} % |
| `discountCodes.claim` | Götür |
| `discountCodes.claimHint` | Bu kod yalnız bir dəfə işləyir. Götürsəniz, başqaları onu görməyəcək. |
| `discountCodes.codeA11y` | Kod: {spaced} |
| `discountCodes.copy` / `copied` / `copyFailed` | Kopyala / Kopyalandı / Kopyalamaq alınmadı, kodu əl ilə seçin |
| `discountCodes.percentValue` / `percentA11y` | −{n} % / {n} faiz endirim |
| `discountCodes.daysLeft` | {count} gün qalıb (plural) |
| `discountCodes.endsToday` | Bu gün bitir |
| `discountCodes.readMore` / `readLess` | Davamını oxu / Qısalt |
| `discountCodes.kind.public` / `single_use` | Hamı üçün / Bir dəfəlik |
| `discountCodes.kindOption.public` / `publicHint` | Hamı istifadə edə bilər / Daxil olan hər kəs kodu görə bilər |
| `discountCodes.kindOption.single_use` / `singleUseHint` | Bir dəfəlik / Kodu yalnız ilk götürən görür |
| `discountCodes.feedback.question` | Kod işlədi? |
| `discountCodes.feedback.worked` / `failed` | İşlədi / İşləmədi |
| `discountCodes.feedback.summary` | Son 30 gündə {worked} nəfərdə işlədi · {failed} nəfərdə işləmədi |
| `discountCodes.feedback.none` | Hələ rəy yoxdur |
| `discountCodes.feedback.saved` | Rəyiniz yadda saxlandı |
| `discountCodes.stale` | Ehtimal ki, işləmir |
| `discountCodes.posterLine` | İstifadəçi · Telefon təsdiqlənib · {count} dəfə işləyib |
| `discountCodes.yours` | Sizin kodunuz |
| `discountCodes.claimedByYou` | Siz götürdünüz |
| `discountCodes.form.title` / `editTitle` | Kod paylaş / Kodu redaktə et |
| `discountCodes.form.submit` / `save` | Kodu paylaş / Dəyişikliyi saxla |
| `discountCodes.form.brandHint` | Kod hansı şirkətə aiddir? Məsələn: AZAL, AJet, Booking. Link yazmayın. |
| `discountCodes.form.brandNoDomain` | Saytsız yazın: Booking |
| `discountCodes.form.codeHint` | Yalnız hərf, rəqəm, - və _. Boşluq olmadan. |
| `discountCodes.form.expiryHint` | Kodun son istifadə günü. Ən çox 1 il sonra. |
| `discountCodes.form.datePlaceholder` | Tarix seçin |
| `discountCodes.form.percentHint` | 1-dən 90-a qədər tam ədəd |
| `discountCodes.form.conditionsHint` | Minimum məbləğ, istiqamət, tarixlər, yalnız yeni istifadəçilər üçün və s. Link yazmayın. |
| `discountCodes.form.noLinksNote` | Link qəbul edilmir |
| `discountCodes.form.declarations.transferable` | Bu, başqasına verilə bilən promo koddur, mənim adıma deyil |
| `discountCodes.form.declarations.notPaid` | Pulla alınmayıb, bal, bron nömrəsi və ya geri qaytarma deyil |
| `discountCodes.form.declarations.free` | Pulsuz paylaşıram |
| `discountCodes.form.terms` / `termsToggle` | Endirim kodları qaydalarını qəbul edirəm / Qaydalar |
| `discountCodes.form.errorSummary` | {count} sahədə düzəliş lazımdır (plural) |
| `discountCodes.whatNot.title` | Nəyi paylaşmaq olmaz |
| `discountCodes.whatNot.items` | Adınıza yazılmış vauçer və kuponlar; geri qaytarma vauçerləri; bal və millər; pulla alınmış hədiyyə kartları; bron və bilet nömrələri; login və şifrələr; referal və dəvət kodları |
| `discountCodes.errors.categoryRequired` | Kateqoriya seçin |
| `discountCodes.errors.brandRequired` / `brandLength` / `brandFormat` | Brendi yazın / Brend 2–40 simvol olmalıdır / Brenddə yalnız hərf, rəqəm, boşluq və & - . ' ola bilər |
| `discountCodes.errors.codeFormat` | Kodda yalnız hərf, rəqəm, - və _ ola bilər, boşluq olmadan |
| `discountCodes.errors.codeLength` | Kod 3–40 simvol olmalıdır |
| `discountCodes.errors.expiryRequired` / `expiryPast` / `expiryTooFar` | Bitmə tarixini seçin / Keçmiş tarix seçmək olmaz / Ən çox 1 il sonrakı tarix seçin |
| `discountCodes.errors.percentRequired` / `percentRange` / `percentInteger` | Endirim faizini yazın / Faiz 1 ilə 90 arasında olmalıdır / Faiz tam ədəd olmalıdır |
| `discountCodes.errors.conditionsRequired` / `conditionsLength` | Şərtləri yazın / Şərtlər 10–300 simvol olmalıdır |
| `discountCodes.errors.declarationsRequired` | Üç təsdiqi də işarələyin |
| `discountCodes.errors.termsRequired` | Davam etmək üçün qaydaları qəbul edin. |
| `discountCodes.errors.noLinks` | Link qəbul edilmir — heç bir formada (sayt, qısa link, QR, 'nöqtə' ilə yazılmış ünvan) |
| `discountCodes.errors.noLinksMatch` | Tapılan hissə: «{match}» |
| `discountCodes.errors.noContact` | E-poçt və ya telefon nömrəsi yazmayın. |
| `discountCodes.errors.noMoney` | Pul, satış və ya dəyişmə barədə yazmaq olmaz: kodlar pulsuz paylaşılır. |
| `discountCodes.errors.noCard` | Kart nömrəsi yazmayın. |
| `discountCodes.errors.noIban` | IBAN yazmayın. |
| `discountCodes.errors.noCredentials` | Login, şifrə və ya PIN yazmayın. |
| `discountCodes.errors.duplicate` / `viewExisting` | Bu kateqoriyada bu kod artıq paylaşılıb. / Koda bax |
| `discountCodes.errors.phoneRequired` / `verifyPhone` | Kod paylaşmaq üçün telefonunuzu təsdiqləyin / Telefonu təsdiqlə |
| `mobile.discountCodes.verifyPhoneWeb` | Telefonu təsdiqlə (vebdə) |
| `discountCodes.errors.suspended` | Sizin endirim kodları bölməsindən istifadəniz dayandırılıb. |
| `discountCodes.errors.activeLimit` | Eyni anda ən çox 20 aktiv kodunuz ola bilər. Köhnə kodu geri götürün. |
| `discountCodes.errors.dailyLimit` | Bu gün 5 kod paylaşmısınız. Sabah yenidən cəhd edin. |
| `discountCodes.errors.rateLimited` / `waitMinute` | Çox tez-tez cəhd etdiniz. Bir az sonra yenidən yoxlayın. / 1 dəqiqə gözləyin |
| `discountCodes.errors.alreadyClaimed` | Bu kodu sizdən əvvəl başqası götürdü. |
| `discountCodes.errors.claimLimit` | 7 gün ərzində ən çox 3 bir dəfəlik kod götürmək olar. Bir neçə gün sonra yenidən cəhd edin. |
| `discountCodes.errors.lockedAfterReveal` | Kod artıq açılıb: yalnız bitmə tarixini qısalda və ya kodu geri götürə bilərsiniz. |
| `discountCodes.errors.expired` | Bu kodun vaxtı bitib. |
| `discountCodes.errors.gone` | Bu kod artıq siyahıda deyil. |
| `discountCodes.errors.loadError` | Endirim kodlarını yükləmək alınmadı. |
| `discountCodes.errors.actionError` | Alınmadı. Yenidən cəhd edin. |
| `discountCodes.retry` | Yenidən cəhd et |
| `discountCodes.back` | Endirim kodlarına qayıt |
| `discountCodes.dismiss` | Bağla |
| `discountCodes.empty.category` / `hint` | Bu bölmədə hələ endirim kodu yoxdur / İstifadə etməyəcəyiniz kodu paylaşın, başqasına lazım olar. |
| `discountCodes.empty.brand` | {brand} üçün hələ kod yoxdur |
| `discountCodes.empty.noResults` / `noResultsHint` / `clearSearch` | Heç nə tapılmadı / Başqa söz yazın və ya bütün kateqoriyalara baxın. / Axtarışı təmizlə |
| `discountCodes.empty.mine` | Hələ kod paylaşmamısınız |
| `discountCodes.toast.posted` | Kodunuz dərc olundu |
| `discountCodes.toast.pending` | Kodunuz göndərildi. Admin yoxladıqdan sonra siyahıda görünəcək. |
| `discountCodes.toast.withdrawn` | Kod geri götürüldü |
| `discountCodes.mineView.activeUsage` | Aktiv kodlar: {n} / 20 |
| `discountCodes.mineView.premodNote` | İlk 3 kodunuz admin yoxlamasından keçir. |
| `discountCodes.mineView.reveals` | {count} nəfər açıb (plural) |
| `discountCodes.status.pending` / `published` / `rejected` / `hidden` / `withdrawn` / `expired` / `claimed` | Gözləyir / Dərc olunub / Rədd edilib / Gizlədilib / Geri götürülüb / Vaxtı bitib / Götürülüb |
| `discountCodes.status.pendingNote` | Admin yoxladıqdan sonra siyahıda görünəcək. |
| `discountCodes.status.autoHidden` | Şikayətlərə görə gizlədilib. Admin yoxlayacaq. |
| `discountCodes.edit` / `withdraw` | Redaktə et / Geri götür |
| `discountCodes.withdrawConfirm` | Kod siyahıdan çıxacaq və geri qaytarıla bilməz. |
| `discountCodes.report.open` / `title` / `submit` / `done` | Şikayət et / Kod barədə şikayət / Şikayət göndər / Şikayət edilib |
| `discountCodes.report.details` | Əlavə məlumat (istəyə görə) |
| `discountCodes.report.reasons.*` (8) | Başqasına verilə bilən kod deyil / Şəxsi məlumat var / Fırıldaqçılıq / Pulla satılır və ya dəyişdirilir / Gizli link və ya ünvan / Şirkət adından sui-istifadə / silinmə tələbi / Uyğunsuz məzmun / Digər |
| `discountCodes.report.sent` | Şikayətiniz göndərildi. Təşəkkür edirik. |
| `discountCodes.report.already` | Bu kod barədə artıq şikayət etmisiniz. |
| `discountCodes.rejectReason.*` | The same 8 reason words, used in Mine and in notifications |
| `admin.discountCodes.title` | Endirim kodları |
| `admin.discountCodes.queues.pending` / `reported` / `autoHidden` | Gözləyir / Şikayətlər / Avtomatik gizlədilib |
| `admin.discountCodes.revealAudited` | Kodu göstər (qeydə alınır) |
| `admin.discountCodes.flags.firstThree` / `tldLike` / `reports` | İlk 3 koddan biri / Domenə oxşar kod / {count} şikayət |
| `admin.discountCodes.posterCodes` | Bütün kodları |
| `admin.discountCodes.actions.approve` / `editBrand` / `reject` / `hide` / `unhide` / `delete` / `suspend` / `unsuspend` | Təsdiqlə / Brendi düzəlt / Rədd et / Gizlət / Göstər / Sil / Üzvü dayandır / Dayandırmanı götür |
| `admin.discountCodes.rejectReasonLabel` / `suspendReasonLabel` | Rədd səbəbi / Dayandırma səbəbi |
| `admin.discountCodes.toast.*` | Təsdiqləndi / Brend yeniləndi / Rədd edildi / Gizlədildi / Göstərildi / Silindi / Dayandırıldı / Dayandırma götürüldü |
| `admin.discountCodes.empty` | Gözləyən kod yoxdur |
| `admin.discountCodes.navCountA11y` | {n} gözləyən |
| `mobile.menu.discountCodes` | Endirim kodları |

Notification copy lives in `discount-code-message.ts`. It names the brand (public text) but never
the code:
- `approved`: "{brand} endirim kodunuz dərc olundu ({category}, −{percent} %)."
- `rejected`: "{brand} endirim kodunuz rədd edildi: {reason}."
- `hidden`: "{brand} endirim kodunuz gizlədildi: {reason}."
- `claimed`: "Bir dəfəlik kodlarınızdan {count}-i bu gün götürüldü."
- `expiring`: "{brand} endirim kodunuz 3 gün sonra bitir ({category}, −{percent} %)."

### Accessibility

- **Contrast**: all text uses tokens with ≥ 4.5:1 on its background (ink-700 on ink-50, ink-500
  on white for the category line, brand-700 on white, amber-900 on sun-50, rose-800 on rose-50).
  The percent and pills are never light colour on white.
- **Meaning is never carried by colour alone**: every status, kind, stale, feedback and expiry
  warning is an icon (`aria-hidden`) plus a word.
- **Headings**: the brand is each card's heading, so screen-reader users can jump card to card by
  heading and hear "AZAL", "AJet".
- **The masked code** has `aria-label` "Kod gizlidir" (the dots are not read out). The revealed
  code is read character by character through `codeA11y`. The copy result is announced
  (`aria-live` / `announceForAccessibility`).
- **Button names** include the context for screen readers: "Kodu göstər: AZAL, −15 %",
  "Kopyala: AZAL kodu", "Şikayət et: AZAL, −15 %". The feedback buttons use `aria-pressed`.
- **Touch targets**: every chip, button, checkbox row and "Davamını oxu" is at least 44 × 44 px,
  with ≥ 8 px between the reveal and copy buttons.
- **Focus order**:
  - List: h1 → "Kod paylaş" → disclaimer → categories → brands → search → sort → cards (within a
    card: brand link → reveal/copy → feedback → report).
  - Form: the field order 0–8, then submit.
  - After a reveal, focus stays on the button (now "Kopyala"). After a removal (claimed by
    someone else, withdrawn), focus moves to the next card, or to the heading if none is left.
- **Dialogs** (report, withdraw confirm, admin reject): they trap focus, Esc closes them, and
  focus returns to the trigger.
- **Forms**: visible labels (not placeholders only); `aria-describedby` links each field to its
  hint and error; the error summary is `role="alert"`; date min/max are exposed natively; the
  counter is in `aria-live="polite"` only when 20 or fewer characters are left; the brand
  `<datalist>` does not replace the label.
- **Reflow and zoom**: no sideways page scroll at 375 px or at 200 % zoom (check
  `scrollWidth`). Only the chip rows scroll inside their own box.
- **Motion**: the skeleton pulse and the "Kopyalandı" swap respect `prefers-reduced-motion`.
- **Mobile**: `accessibilityRole` on chips (`radio` in the form, `button` with `selected` state
  on the list), `accessibilityRole="header"` on the brand title, `accessibilityLabel` on the
  header "Kod paylaş" and the sort chips, and the dynamic font size is respected (no fixed
  heights on the card rows).
