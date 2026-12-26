# Trip expense split ("Səfər xərcləri bölgüsü")

## Idea

Owner (26 Dec 2026): "səfər xərcləri bölgüsü" — inside a trip, record who paid what and see who
owes whom, with as few transfers as possible, and mark debts as settled. The app never moves money.

## Problem and users

Friends or travel buddies on a budget trip share taxis, hotels and dinners in several currencies
(AZN at home, GEL/TRY/EUR abroad). Today they keep notes or a spreadsheet and argue about rates.
The ledger keeps one list per trip, converts every amount to one trip currency with a stored,
visible rate, and shows the short list of transfers that settles everyone.

## Scope

Owner (26 Dec 2026): "app olsun bu funksiya, appda istifadəçilər görsün ki, kimin kimə nə qədər
borcu var" — every participant who uses the app sees **who owes whom** inside the app (web and
mobile), not only the ledger owner.

- **Where**: an "Xərclər" section on a Səfərlərim trip (`/[locale]/trips/[id]/expenses`) and on a
  buddy plan (`/[locale]/buddy/plans/[id]/expenses`). One ledger per trip or plan. Ledgers the
  user joined but does not own are listed under **"Paylaşılan xərclər"** on `/[locale]/trips` and
  the mobile Səfərlərim screen.
- **Who** (participants, max per plan limit below; the owner counts):
  - **Ledger owner**: the trip owner / plan owner. Creates the ledger, chooses the currency,
    invites, removes participants.
  - **App-user members**, who join in one of two ways:
    - **Invite** (trip and plan ledgers): the owner creates an invite link or short code; it works
      only after sign-in, joins on accept, expires, can be revoked and has a limited number of uses.
    - **Buddy plan**: accepted members tap **"Xərclərə qoşul"** (opt-in).
  - **Plain-name participants** (friends not in the app), added by the owner. A plain-name
    participant can later be **linked** to an account: the owner creates a one-use invite for that
    name; whoever accepts it takes over that participant (history and balance included).
- **What members see**: balances "kim kimə borcludur" (main screen), suggested transfers, the
  expense list, settle-ups, the participant list with **display names only** (never e-mail or
  phone). Members do **not** see the trip's notes, reminders, partner links, budget or checklist,
  nor the buddy plan's chat or other members' profiles beyond what the plan already shows.
- **Permissions** (`canAccessLedger`, `canEditExpense`, `canSettle`):

  | Action | Owner | Member | Read-only member |
  |---|---|---|---|
  | View balances, expenses, settlements | ✓ | ✓ | ✓ |
  | Add expense (any payer, any split) | ✓ | ✓ | — |
  | Edit / delete an expense | ✓ any | the payer's linked user; the creator when the payer is a plain name | — |
  | Mark a transfer as paid | ✓ any (confirmed at once) | as payer (pending) or receiver (confirmed at once) | — |
  | Confirm / decline a pending settlement | ✓ | the receiver | — |
  | Undo a confirmed settlement | ✓ | the receiver | — |
  | Add / remove plain names, invites, link names | ✓ | — | — |
  | Mute own notifications, leave | — | ✓ | ✓ |

- **Expense**: payer (a participant), amount (> 0, ≤ 100 000.00), currency, category, date
  (trip start − 30 days … today; future dates refused), optional description (≤ 120 chars),
  split **equal** among chosen participants (default all) or **exact amounts** per participant
  (must add up to the total).
- **Currencies**: AZN, USD, EUR, GEL, TRY. Trip currency chosen when the ledger is created
  (default the owner's user currency); it is locked once the first expense exists.
- **Conversion**: at save time the amount is converted to the trip currency with
  `CurrencyRateProvider` for the expense date (CBAR; mock in dev), and the rate, its date and its
  source are stored on the expense and shown ("1 GEL = 0.6312 AZN · CBAR, 26.12.2026"). Rates are
  never re-applied later; editing the amount, currency or date fetches a new rate.
- **Balances**: per person "paid", "share", "balance"; **suggested transfers** with the minimum
  number of transfers (exact for ≤ 12 participants).
- **Settle-ups need confirmation**: "Ödədim" by the payer creates a **pending** settlement; it
  counts in balances only after the **receiver confirms** ("Aldım") — or the owner does. A
  receiver or the owner marking it is confirmed at once. When the receiver is a plain name, the
  owner confirms. The receiver may decline ("Almamışam"). Confirmed settlements can be undone by
  the receiver or the owner.
- **Notifications** (existing channels: Telegram, web push, Expo push, e-mail fallback, via the
  worker): to members when an expense is added that involves them (payer or in the split, not the
  person who added it), when they are marked as paid / asked to confirm, and when their payment is
  confirmed or declined. No descriptions in messages. One mute switch per member per ledger
  (default on).
- **Categories**: flight, hotel, food, transport, activities, shopping, other (icon + word).
- **Share outside the app**: "Mətn kimi paylaş" — the device share sheet / clipboard with a plain
  text summary (totals + transfers, no descriptions). **No public read-only link.**
- Web + mobile (trip screen, buddy plan screen, Səfərlərim shared list → expenses screen; invite
  link / code join screens), `/api/v1`.

## Out of scope (later)

- Read-only public share link (owner decision: no).
- Receipt photos or uploads, OCR; recurring expenses; percent / shares splits; itemised bills.
- Payment links, IBAN, card numbers, "pay now" buttons, any money movement or payment provider.
- Inviting by e-mail or phone (the app never looks people up by contact); member-created invites.
- Budget vs actual comparison with the calculator.
- Currencies beyond the five; manual rate override.
- Linking a Səfərlərim trip to a buddy plan (still out of scope, as in the trip spec).

## Rules check

- **Never moves money**: no payment fields or actions; copy says "Tətbiq pul köçürmür, yalnız
  hesablayır." The description field reuses `chatRisks` money pattern to show a safety tip if
  someone types card / IBAN words (not blocked, nothing extra stored).
- **Personal data**: plain names (≤ 40 chars) and descriptions are encrypted with the existing
  field cipher (`createFieldCipher`, like trip notes and chat). App-user participants are linked
  by user id and show their current `displayName` (not copied). Amounts, categories, dates and
  rates are not personal and stay plain for the calculations.
- **Privacy between members**: API views and pages expose only `participantId`, display name
  (or the fallback "Üzv {n}") and a `isMe` flag — never user id, e-mail, phone, avatar URL, Telegram
  or buddy verification data. Joining requires a display name (asked on the join screen if the
  profile has none; saved to the profile). The join screen says what others will see.
- **Invites**: token = 32 random bytes (base64url), code = 8 chars Crockford base32; only SHA-256
  hashes stored. Work only for a signed-in, non-suspended user; nothing about the ledger is shown
  before sign-in. Expire (1 / 7 / 14 days, default 7), revocable, `maxUses` 1–11 (default 5,
  never above the free seats), name-linked invites are single-use. Invalid / expired / revoked /
  used-up / blocked-by-owner all show the same generic message (no enumeration, blocks stay
  silent). `REQUEST_LIMITS.expenseJoin` (10 / 10 min per user and per IP) on preview + accept.
- **Access**: every read and write checks membership in the repository (owner / joined member /
  read-only member); non-members get 404. Blocks and suspensions follow the buddy rules (edge
  cases).
- **Notifications**: worker messages carry names, amounts and category only (no descriptions),
  coalesced per member per ledger (10 min), honour the member's mute and channel settings.
- **Export**: `exportUserData` adds `expenseLedgers` the user owns or participates in: their own
  expenses with decrypted descriptions, all amounts, rates, settlements; plain names only in
  ledgers the user owns; invites the user created (status, expiry, uses — never the token).
  **Deletion**: see data model and edge cases.
- **Adapters + mocks**: `CurrencyRateProvider` already has mock + CBAR; the mock gains GEL and TRY.
  Notifications go through the existing `Notifier` (console mock in dev).
- **Request limits**: new `REQUEST_LIMITS.expenses` (60 / 10 min) on writes, `expenseJoin` above;
  rate lookups use the cached rates.
- **i18n**: every label, category, notification and the share text in az/en/ru/tr; amounts via
  Intl helpers.

## What exists

- `Trip` (owner-only) and repo `packages/db/src/repositories/trips.ts`; trip page
  `apps/web/src/app/[locale]/trips/[id]/page.tsx`; mobile `apps/mobile/app/trips/[id].tsx`.
- Buddy: `TripPlan`, `JoinRequest` (status `accepted`), `packages/db/src/repositories/plans.ts`
  (`getPlan`), `moderation.ts` (`isBlockedEitherWay`, `isSuspended`), web
  `buddy/plans/[id]/page.tsx`, mobile `app/buddy/plans/[id].tsx`. Today an accepted member sees
  the owner only, not the other members (pairwise chat and contacts).
- Encryption: `packages/core/src/crypto/field.ts`; chat `ChatMessage.body` pattern.
- Currency: `packages/core/src/travel/currency.ts` (`DISPLAY_CURRENCIES`, `convertCents` via AZN,
  `CbarCurrencyRateProvider.rates(date)` with 5-day look-back, `CachedRates`, mock);
  `apps/web/src/lib/currency.ts`; money helpers `packages/core/src/travel/money.ts`.
- Plans `packages/core/src/billing/plans.ts`; export `packages/db/src/repositories/export.ts`;
  deletion `apps/web/src/lib/auth/delete-account.ts` (cascade from `User`).
- `chatRisks` in `packages/core/src/buddy/chat.ts`; `REQUEST_LIMITS` in
  `packages/core/src/cache/request-limit.ts`.

## Changes

- **Data model** (additive, new tables):
  - `ExpenseLedger { id, tripId? @unique (Cascade), planId? @unique (Cascade), ownerId (Cascade),
    currency VarChar(3), createdAt, updatedAt }` — exactly one of `tripId` / `planId`.
  - `ExpenseParticipant { id, ledgerId (Cascade), userId? (SetNull), name? /// encrypted,
    joinedVia VarChar(8) owner|name|invite|buddy, notify Boolean @default(true), removedAt?,
    deletedUser Boolean @default(false), createdAt, @@unique([ledgerId, userId]) }` — app user or
    plain name; linking a name sets `userId` and clears `name`.
  - `Expense { id, ledgerId (Cascade), createdById? (SetNull), payerId → participant, amountCents,
    currency, rateMicros Int (trip-currency units per 1 unit × 1e6), rateDate @db.Date,
    rateSource VarChar(10), tripAmountCents, category VarChar(12), spentOn @db.Date,
    description? /// encrypted, splitMode equal|exact, createdAt, updatedAt,
    @@index([ledgerId, spentOn]) }`
  - `ExpenseShare { expenseId (Cascade), participantId, tripAmountCents, @@id([expenseId,
    participantId]) }` — stored in trip currency after rounding.
  - `ExpenseSettlement { id, ledgerId (Cascade), fromId, toId → participants, tripAmountCents,
    settledOn @db.Date, status VarChar(9) pending|confirmed|declined, createdById?,
    confirmedById?, decidedAt?, createdAt }` — only `confirmed` counts in balances.
  - `ExpenseInvite { id, ledgerId (Cascade), createdById (Cascade), tokenHash @unique,
    codeHash @unique, participantId? (Cascade, name link → maxUses 1), maxUses Int, uses Int
    @default(0), expiresAt, revokedAt?, createdAt }`.
  - `Entitlements.maxExpenseParticipants` (FREE 6, PREMIUM 12), `maxExpensesPerLedger`
    (FREE 60, PREMIUM 300) — read from the ledger owner's plan; invites never exceed the seats
    left.
- **Core** `packages/core/src/expenses/`:
  - `expenseInputSchema`, `participantNameSchema`, `inviteInputSchema` (zod),
    `EXPENSE_CURRENCIES`, `EXPENSE_CATEGORIES`, `INVITE_TTL_DAYS = [1, 7, 14]`.
  - `splitEqual(totalCents, participantIds)` — remainder cents to the first participants in a
    stable order, shares sum exactly to the total; `validateExact(total, shares)`.
  - `balances(expenses, shares, settlements)` → per participant `{ paid, share, balance }`,
    balances sum to 0; pending / declined settlements ignored.
  - `minimalTransfers(balances)` — exact minimum for ≤ 12 non-zero balances (subset DP: maximum
    number of zero-sum groups, each group settled with size − 1 transfers), deterministic order;
    greedy fallback above 12.
  - `convertWithRate(amount, currency, tripCurrency, table)` → `{ tripAmountCents, rateMicros,
    rateDate, rateSource }` using `convertCents`.
  - `canAccessLedger(...)` → `owner | edit | readOnly | none`; `canEditExpense` (owner, payer's
    user, or creator when the payer is a plain name); `canSettle(actor, settlement)` → `pending |
    confirmed | none`; `canConfirm` (receiver or owner).
  - `newInviteSecret()` (token + code + hashes), `inviteStatus(invite, now)` → `ok | expired |
    revoked | usedUp`.
  - `expenseNotice(kind, params)` for the worker; `shareSummaryText(locale, ledger)`.
- **DB repo** `packages/db/src/repositories/expenses.ts`: membership-scoped CRUD, encryption of
  `name` / `description`, limit counts, invites (create / list / revoke / preview / accept in one
  transaction: re-check status, seats, block, suspension; increment `uses`; create or link the
  participant), leave, member views without contact fields, export mapping, deletion handling.
- **Worker** `apps/worker/src/expenses.ts`: job `expense-notice` enqueued by the repo after a
  write, coalesced per (participant, ledger) for 10 min, sent with the existing channel fallback;
  skipped for muted, removed or deleted participants and for the actor.
- **Web**: pages `trips/[id]/expenses`, `buddy/plans/[id]/expenses`, `expenses/join` (code form)
  and `expenses/join/[token]` (preview + accept), sharing `components/expenses/`; "Xərclər" card
  with total + "sizin balansınız" on the trip and plan pages; "Paylaşılan xərclər" list on
  `/trips`; server actions.
- **API**: `GET/POST /api/v1/ledgers` (`?tripId` | `?planId` | `?shared=1`),
  `GET /api/v1/ledgers/[id]` (expenses, participants, balances, transfers, pending settlements,
  `me`, `role`), `POST/PATCH/DELETE …/expenses[/id]`, `POST/DELETE …/participants[/id]`,
  `PATCH …/participants/me` (`notify`), `POST …/leave`, `POST …/settlements`,
  `POST …/settlements/[id]/confirm|decline`, `DELETE …/settlements/[id]` (undo),
  `POST …/join` (buddy), `GET/POST …/invites`, `DELETE …/invites/[id]` (revoke),
  `POST /api/v1/expense-invites/preview` and `/accept` (`{ token } | { code }`).
  401 without token, 404 for non-members, 403 `expense_limit` / `participant_limit` /
  `read_only` / `not_allowed`, 410 `invite_invalid` (one code for every invalid invite), 429.
- **Mobile**: `app/trips/[id]/expenses.tsx`, `app/buddy/plans/[id]/expenses.tsx`,
  `app/expenses/join.tsx` (code + deep link `…/expenses/join/[token]`), shared list on
  `app/trips/index.tsx`; summary, list, add form with native date picker, share sheet via
  `Share.share`; notification tap opens the ledger.
- **i18n** `expenses.*`: see Design → Copy.

## Acceptance criteria

1. `splitEqual(1000, [a,b,c])` → 334/333/333; shares always sum to the total (unit, property test).
2. Exact split not adding up to the total is refused with `splitMismatch` (unit + form test).
3. `balances` sum to 0; a **confirmed** settlement of the full debt makes both balances 0; a
   pending or declined one changes nothing (unit).
4. `minimalTransfers`: balances {A:+30, B:+20, C:−30, D:−20} → 2 transfers; 4 people where one
   person owes everyone → 3; result is never more than n − 1 and is deterministic (unit).
5. A 50 GEL expense on a AZN ledger stores `tripAmountCents`, rate, rate date and source; the list
   shows "1 GEL = … AZN · CBAR, {date}"; with the mock provider it shows the mock label (unit +
   screenshot).
6. Changing the ledger currency after the first expense is refused (test).
7. A signed-in trip owner adds "Leyla" and "Murad", records 3 expenses in two currencies, sees
   balances and transfers, marks one settled (confirmed at once) and undoes it (e2e at 375 / 1440,
   az).
8. **Invite**: the owner creates a link (7 days, 5 uses); a signed-out visitor sees only the
   sign-in prompt; after sign-in the preview shows owner display name, trip title and what others
   will see; "Qoşul" adds the user; they see the same balances as the owner on web and in
   `GET /api/v1/ledgers/[id]` (e2e + integration). The code form joins the same way.
9. Expired, revoked, used-up and wrong invites, and an invite from an owner who blocked the user,
   all return 410 `invite_invalid` with the same message; a suspended user cannot accept; the 11th
   preview within 10 min → 429 (integration).
10. A name-linked invite accepted by a user turns "Leyla" into that user: expenses and balance
    stay, the plain name is erased, the invite cannot be used again (integration).
11. Buddy plan: an accepted member who tapped "Xərclərə qoşul" sees the ledger and can add an
    expense; a pending, declined or not-joined member, another user and a guest get 404 / sign-in;
    API without token → 401 (integration).
12. Permissions: any member adds; only the owner, the payer's user, or the creator of a
    plain-name-payer expense edits or deletes it; others get 403 `not_allowed`; read-only members
    get 403 `read_only` on every write (test).
13. Settle-up: member A marks "Ödədim" to B → pending, balances unchanged, B is notified; B taps
    "Aldım" → confirmed, balances updated, A is notified; B "Almamışam" → declined; the owner can
    confirm for a plain-name receiver; only B or the owner can undo (integration).
14. Notifications: adding an expense that splits with B and C notifies B and C (not the author)
    once each; 3 expenses within 10 min → one coalesced message; a muted member gets none; messages
    contain no description (worker integration, console notifier).
15. Member views and API responses contain no e-mail, phone or user id of other members (test
    reads the JSON); a user without display name must set one before joining.
16. Free owner: the 7th participant (including invite accepts) and the 61st expense are refused
    with the limit message + Premium link (web, API 403); invites cannot be created with more uses
    than free seats; Premium allows 12 / 300; values come from `FREE` / `PREMIUM`.
17. Plain names and descriptions are not plain text in the DB; invite tokens and codes are stored
    only as hashes (test reads raw rows).
18. Data export contains the user's ledgers, expenses with decrypted descriptions, rates,
    settlements and created invites without tokens; a member's export has no plain names from
    ledgers they don't own (test).
19. Deleting a trip or plan removes its ledger and invites; deleting a member's account keeps the
    ledger for the others with that participant shown as "Silinmiş istifadəçi" and their
    descriptions erased; deleting the owner's account removes the ledger (integration).
20. "Mətn kimi paylaş" produces totals and transfers in the UI language with no descriptions or
    notes (unit for `shareSummaryText`). There is no public URL that shows a ledger without
    sign-in (test).
21. No screen asks for card, IBAN or bank data; typing "IBAN" in a description shows the safety
    tip (test).
22. Mobile expenses, add-expense and join screens in az and en (screenshots). Lint, typecheck, i18n
    parity pass.

## Edge cases

- **Removing a participant** with expenses or a non-zero balance: soft-remove (`removedAt`), kept
  in history and balances, hidden from new expenses; without any history: deleted. A removed app
  user keeps **read-only** access while their balance ≠ 0, then loses access.
- **Leaving** ("Xərclərdən çıx"): allowed only at balance 0 (otherwise the button explains why);
  the participant stays in history as removed; the owner can re-invite.
- **Member leaves the plan** (request cancelled) or is suspended: keeps **read-only** access so
  debts stay visible; their expenses stay. **Block** between two participants: both keep read-only
  access to each other's entries; the block keeps chats and profiles hidden as today. An owner who
  blocked a user: that user's invites fail generically.
- **Already a member** opening an invite: goes straight to the ledger, `uses` not incremented.
- **Seats** fill while an invite is open: accept → "Siyahı dolub" (`participant_limit`), invite
  stays for later if the owner frees a seat.
- **Owner downgrades** from Premium with more than 6 participants / 60 expenses: nothing is
  removed; new participants / expenses are refused until under the limit.
- **Plan owner closes the plan / trip ended**: ledger stays editable until 60 days after `endDate`,
  then read-only (same window as ratings); invites stop working then.
- **Rates**: no CBAR file for the date → the 5-day look-back; provider down → saved with the
  cached table and its own date/source shown; no rate at all → expense refused with a retry
  message (never a silent 1:1). Same-currency expense stores rate 1 and source "—".
- **Rounding**: conversion rounds to cents once; shares are split after conversion, so the trip
  currency totals add up exactly.
- **Zero participants in a split**, payer not in the split (allowed: paid for others), expense
  dated before the trip (allowed down to 30 days before, e.g. tickets).
- **Pending settlement** and the debt changes (new expense): the pending one stays as entered; the
  suggested transfers are recomputed from confirmed data only; a pending one older than 14 days
  shows "Hələ təsdiqlənməyib" to both.
- **Concurrent edits** by two members: last write wins per expense; balances recomputed on read.
- **Long names** wrap; duplicate names (plain or display) shown with a number suffix; a member
  without display name → "Üzv {n}" until they set one.

## Risks

- **Privacy**: members of a trip ledger see each other's display names and amounts; mitigated by
  explicit join (invite accept or "Xərclərə qoşul"), the join screen stating what others see, no
  contact fields anywhere, and no public link.
- **Invite forwarding**: a link can be forwarded; mitigated by sign-in, expiry, limited uses,
  revoke, the owner seeing who joined (and removing them), and seat limits.
- **Notification fatigue**: coalescing, involved-only messages, per-ledger mute.
- **Disputes**: the app only calculates; settle-ups need the receiver's confirmation; copy is
  clear that amounts are what members entered.
- **Rate disagreement**: the stored rate, date and source are always visible; users can enter the
  amount in the trip currency if they prefer their own rate.
- **Deletion vs shared data**: an owner's account deletion removes the ledger for everyone (the
  owner is the controller); the deletion screen warns the owner, members can export before.

## Owner decisions (resolved)

1. Limits — **free 6 participants / 60 expenses per ledger, Premium 12 / 300**, counted on the
   ledger owner's plan; everything else free. *Owner decision 2026-12-26.*
2. Members in the app — **every participant who uses the app sees who owes whom, on web and
   mobile**. App users join by invite link / code (sign-in required, join on accept, expiry,
   revoke, limited uses) or, in buddy plans, by tapping "Xərclərə qoşul"; plain-name participants
   stay and can be linked to an account through a name invite. Any member adds expenses; the
   payer or the owner edits and deletes (the creator too when the payer is a plain name);
   settle-ups need the receiver's or the owner's confirmation; members are notified on the
   existing channels for expenses that involve them and settle-ups. *Owner decision 2026-12-26.*
3. Currencies — **AZN, USD, EUR, GEL, TRY**. *Owner decision 2026-12-26.*
4. Member account deletion — **keep the amounts for the others as "Silinmiş istifadəçi", erase
   their descriptions**; owner deletion removes the ledger. *Owner decision 2026-12-26.*
5. Public read-only link — **no**. "Mətn kimi paylaş" (text summary) as the extra.
   *Owner decision 2026-12-26.*
6. Trip currency **locked after the first expense**. *Owner decision 2026-12-26.*

## Design

### Where it lives

- **Web**: `/[locale]/trips/[id]/expenses` and `/[locale]/buddy/plans/[id]/expenses`; join pages
  `/[locale]/expenses/join/[token]` and `/[locale]/expenses/join` (code form). No new tab: the
  phone tab bar (`mobile-nav.tsx`) keeps **More** active (Səfərlərim / Travel buddy live there).
  Entry points:
  - Trip page and buddy plan page: **"Xərclər" card** (Wallet icon): total, "Sizin balansınız:
    +24 AZN / −18 AZN / Hesab bağlıdır" (sign word, not colour only), button "Xərclərə bax".
    No ledger yet → owner sees "Xərcləri bölməyə başla"; buddy member sees "Xərclərə qoşul".
  - `/[locale]/trips`: section **"Paylaşılan xərclər"** under the user's trips (ledgers joined,
    not owned): trip title, owner name, my balance, chevron. Plus a text button "Kodla qoşul" →
    code form.
  - Notification tap / Telegram button "Xərclərə bax" → ledger.
- **Mobile**: stack screens `trips/[id]/expenses`, `buddy/plans/[id]/expenses`,
  `expenses/join` (deep link with token, or code field), pushed from the same cards; shared list on
  `trips/index.tsx`. Add / edit expense is a full-screen modal (`presentation: 'modal'`).

### Ledger screen — balances first ("Kim kimə borcludur")

Main action: **add an expense** (primary). Secondary: **mark a transfer as paid**. Content order:

1. Header: back link to the trip / plan, h1 `expenses.title` "Xərclər", subtitle trip title +
   dates, currency pill "AZN" (lock icon once locked), overflow menu (`aria-label`
   "Xərc əməliyyatları"): Üzvlər, Dəvət et (owner), Mətn kimi paylaş, Bildirişlər (switch), Xərclərdən çıx
   (member).
2. **"Sizin balansınız" summary card** (`rounded-card`, `shadow-soft`): one big line in the
   viewer's terms — "Siz **Leyla**-ya **18,40 AZN** borclusunuz" / "**Murad** sizə **24,00 AZN**
   borcludur" / "Hesabınız bağlıdır" (CheckCircle) — with ArrowUpRight / ArrowDownLeft icons and
   the words "borclusunuz" / "sizə borcludur", never sign or colour alone. Below: total spent
   "Cəmi: 412,60 AZN · 9 xərc".
3. **Transfers list** `expenses.transfers` "Kim kimə borcludur": one row per suggested transfer,
   "Aysel → Leyla · 18,40 AZN" (names bold, arrow icon `aria-hidden`, accessible text
   `expenses.owesA11y` "Aysel Leyla-ya 18,40 AZN borcludur"). Rows involving the viewer come first
   and carry "Siz". Row action (44 px, secondary button): payer sees **"Ödədim"**, receiver sees
   **"Aldım"**, owner sees **"Ödənildi kimi qeyd et"**; others see no button. Pending rows show
   a muted Clock pill "Təsdiq gözləyir" and, for the receiver, **"Aldım" / "Almamışam"**.
   All settled → CheckCircle + `allSettled` "Hamı hesablaşıb".
4. **Per-person balances** (collapsible on phone, open on desktop): rows name · paid · share ·
   balance with words "alacaq" / "borclu" / "0" (`<table>` with `<caption>` on desktop, stacked
   `<dl>` rows on phone).
5. **Expense list** grouped by date (sticky date headers), each row: category icon + word, title
   (description or category), "Ödəyən: Leyla", amount in its currency, trip-currency amount + rate
   line under converted ones (muted xs). "Siz" chip on the viewer's rows. Tap row → detail sheet
   (split table, rate, who added; Edit / Delete only if `canEditExpense`).
6. Settlement history (collapsed): confirmed / declined entries with "Geri al" where allowed.
7. Footer note `noMoney` "Tətbiq pul köçürmür, yalnız hesablayır." (Info icon).

**Primary "Xərc əlavə et"**: phone = sticky bottom bar button full width above the tab bar
(safe-area padding, does not cover the last row); mobile app = same sticky `Button`; desktop =
button in the header row.

**Layout 375 px**: single column, order above; amounts right-aligned with `tabular-nums`; names
wrap, amounts never wrap. **1440 px**: max-w-6xl, two columns — left (≈ 420 px, sticky): summary
card, transfers, per-person balances; right: expense list + history. Add-expense opens as a right
side panel (`<dialog>`) on desktop, full page on phone web.

### Add-expense flow (phone first)

One screen, top to bottom in the order people think: **amount → who paid → split**, the rest
optional.

1. **Amount**: large numeric field autofocused (`inputMode="decimal"`, mobile `keyboardType=
   "decimal-pad"`), 32 px text, currency selector chip beside it (5 currencies, defaults to the
   last used, then the trip currency). Live line under it when currency ≠ trip currency: "≈ 31,56
   AZN · 1 GEL = 0.6312 AZN · CBAR, 26.12" (mock label in dev).
2. **Kim ödədi?**: horizontal chips of participants (`Chip`, 44 px, `aria-pressed`), default
   **"Siz"**; overflow → list sheet when > 6.
3. **Kimlər arasında?**: chips multi-select, all selected by default, link "Hamısı / Heç kim";
   segmented control **Bərabər / Dəqiq məbləğ** (`role="radiogroup"`). Equal shows per-person
   amount live ("hər biri 10,52 AZN"). Exact shows a numeric field per chosen person and a running
   line "Qalıb: 3,20 AZN" / "Artıqdır: 1,00 AZN" (text + icon; `splitMismatch` blocks save).
4. **Category**: 7 icon + word chips (Plane, BedDouble, Utensils, Bus, Ticket, ShoppingBag,
   MoreHorizontal), default "Digər".
5. **Date** (default today; native picker on mobile, `<input type="date">` with min/max on web)
   and **Qeyd** (optional, 120 counter, IBAN/card safety tip inline as warn `Notice`).
6. Sticky **"Yadda saxla"** (primary, disabled until amount > 0 and ≥ 1 in split); after save:
   toast "Xərc əlavə edildi" + back to the ledger with the new row highlighted for 2 s. "Yadda
   saxla və yenisini əlavə et" text button for quick entry.

Edit uses the same screen with "Dəyişikliyi saxla" and a danger "Sil" (confirm dialog "Bu xərc
hamı üçün silinəcək."). Read-only or not allowed → the detail sheet shows who can edit.

### Invite flow (owner)

Overflow → **"Dəvət et"** sheet / dialog:

- Two options: **"Yeni üzv dəvət et"** (general) or **"{name} üçün dəvət"** per plain-name
  participant (also from the Üzvlər list row: "Hesabla əlaqələndir").
- Settings: valid for chips **1 gün / 7 gün / 14 gün** (default 7), uses stepper (`Stepper`,
  1 … seats left, default min(5, seats left)); name invites fixed at 1 use.
- "Dəvət yarat" → shows link (read-only field + "Linki kopyala", "Paylaş" via share sheet / Web
  Share) and the code in large mono `XK4P-9QRT` with "Kodu kopyala". Copy: "Link yalnız daxil
  olmuş istifadəçi üçün işləyir. Kim qoşulsa, üzvlər onun adını görəcək."
- **Active invites list** (in Üzvlər): "7 gün · 2 / 5 istifadə · 2 yanvara qədər", "Ləğv et"
  (danger text button, confirm). Expired / used-up shown greyed with the word, then hidden after
  7 days.
- Seats full → the sheet shows the limit card instead (see States).

### Join flow (invitee)

1. Link opens `/expenses/join/[token]` (mobile deep link → app if installed, else web). Signed
   out → plain card: "Xərc siyahısına qoşulmaq üçün daxil olun" + "Daxil ol" (`?next=` back
   here). **No trip, owner or names shown before sign-in.**
2. Signed in → **preview card**: Wallet icon, "**Nigar** sizi xərc siyahısına dəvət edir",
   trip title + dates, "{n} üzv". Privacy box (Lock icon): "Üzvlər sizi belə görəcək: **Aysel**.
   E-poçt və telefon nömrəniz görünmür." If the profile has no display name: required name field
   here ("Adınız", ≤ 40) saved to the profile. Name invite: "Siz bu siyahıda **Leyla** kimi
   qeyd olunmusunuz. Qoşulduqda Leyla-nın xərcləri və balansı hesabınıza keçir."
3. Buttons: primary **"Qoşul"**, secondary **"İmtina"** (back to Səfərlərim, invite untouched).
   Success → ledger with toast "Siz qoşuldunuz".
4. Code path: "Kodla qoşul" → one field (8 chars, auto-uppercase, dash inserted, `autocomplete="off"`)
   → same preview.
5. Buddy plan member: plan page card **"Xərclərə qoşul"** → small confirm with the same privacy box
   → joined.

### States

| State | Web | Mobile |
|---|---|---|
| Signed out | Ledger pages redirect to sign-in with return URL; join page shows the sign-in card only. | `SignInPrompt`; deep link resumes after sign-in. |
| Loading | Skeleton: summary card, 3 transfer rows, 5 list rows (`animate-pulse`, `aria-busy`). | `Loading`. |
| Empty ledger (owner) | Wallet icon (no illustration), `empty` "Hələ xərc yoxdur" + `emptyHint` "İlk xərci əlavə edin, kim kimə borclu olduğunu biz hesablayaq." + primary "Xərc əlavə et" + secondary "Dəvət et". | Same in `Card`. |
| Empty ledger (member) | Same text, primary "Xərc əlavə et" only. | Same. |
| Only owner, no others | Info line "Birlikdə bölmək üçün dostlarınızı əlavə edin" + "Ad əlavə et" / "Dəvət et". | Same. |
| Error | Section line `error` + `RetryButton`; a failing rate shows `rateError` on the form with "Yenidən yoxla" (never saves 1:1). | `ErrorState`; form `Notice` tone error. |
| Limit reached (participants) | Invite / add-name sheet replaced by card `limitParticipants` "Pulsuz planda bir siyahıda 6 nəfər ola bilər." + owner: "Premium-a bax"; member who accepts: `inviteFull` "Siyahı dolub. Sahibinə yazın." | `Notice` + Premium button (owner only). |
| Limit reached (expenses) | "Xərc əlavə et" stays visible; on tap: card `limitExpenses` "Bu siyahıda 60 xərc limiti dolub." + owner Premium link; counter text "60 / 60 · Limit dolub". | Same. |
| Invite invalid | One card for expired / revoked / used / wrong / blocked: `inviteInvalid` "Bu dəvət artıq etibarlı deyil. Sahibindən yenisini istəyin." + "Səfərlərim". | Same. |
| Rate limited | `rateLimited` + retry after 1 min. | Same. |
| Read-only | Banner (Eye icon) `readOnly` "Yalnız baxış: siz bu siyahıdan çıxmısınız / plan bağlanıb." Add and row actions hidden; balances visible. | Same. |
| Removed member | Name with "(çıxıb)" suffix and muted text, still in balances and history, not in new-expense chips. | Same. |
| Deleted member | "Silinmiş istifadəçi" with UserX icon, italic muted; their descriptions show "—"; transfers to/from them confirmable by the owner only. | Same. |
| Pending > 14 days | Clock pill turns to warn tone **and** text "Hələ təsdiqlənməyib". | Same. |
| Long text / many items | ru/tr names wrap; amounts `whitespace-nowrap`; list paginates by 50 ("Daha çox göstər"); transfers never truncated (max 11 rows). | `FlatList` with sticky headers. |

### Notifications (copy, az; en/ru/tr in `expenses.notify.*`)

- `added`: "{trip}: {name} {amount} xərc əlavə etdi ({category}). Sizin payınız: {share}."
- `addedMany`: "{trip}: {count} yeni xərc. Balansınız: {balance}."
- `confirmAsk`: "{trip}: {name} sizə {amount} ödədiyini qeyd etdi. Təsdiqləyin."
- `markedPaid`: "{trip}: {name} sizin {amount} ödənişinizi qeyd etdi." (owner / receiver marked)
- `confirmed` / `declined`: "{trip}: {name} {amount} ödənişinizi təsdiqlədi / təsdiqləmədi."
- Telegram button "Xərclərə bax"; push opens the ledger. No descriptions.

### Copy (i18n keys, az → en / ru / tr)

- `expenses.title`: "Xərclər" / "Expenses" / "Расходы" / "Harcamalar"
- `expenses.whoOwes`: "Kim kimə borcludur" / "Who owes whom" / "Кто кому должен" / "Kim kime borçlu"
- `expenses.youOwe`: "Siz {name}-ya {amount} borclusunuz" / "You owe {name} {amount}" / "Вы должны
  {name} {amount}" / "{name} kişisine {amount} borçlusunuz"
- `expenses.owesYou`: "{name} sizə {amount} borcludur" / "{name} owes you {amount}" / "{name}
  должен вам {amount}" / "{name} size {amount} borçlu"
- `expenses.settledUp`: "Hesabınız bağlıdır" / "You're settled up" / "Вы в расчёте" /
  "Hesabınız kapalı"
- `expenses.add`: "Xərc əlavə et" / "Add expense" / "Добавить расход" / "Harcama ekle"
- `expenses.paidBy`: "Kim ödədi?" / "Who paid?" / "Кто платил?" / "Kim ödedi?"
- `expenses.splitAmong`: "Kimlər arasında?" / "Split between" / "Между кем?" / "Kimler arasında?"
- `expenses.splitEqual` / `splitExact`: "Bərabər" / "Dəqiq məbləğ" · "Equally" / "Exact amounts" ·
  "Поровну" / "Точные суммы" · "Eşit" / "Tam tutar"
- `expenses.iPaid`: "Ödədim" / "I paid" / "Я оплатил(а)" / "Ödedim"
- `expenses.iReceived`: "Aldım" / "I received it" / "Получил(а)" / "Aldım"
- `expenses.notReceived`: "Almamışam" / "Not received" / "Не получал(а)" / "Almadım"
- `expenses.markPaid`: "Ödənildi kimi qeyd et" / "Mark as paid" / "Отметить как оплачено" /
  "Ödendi olarak işaretle"
- `expenses.pending`: "Təsdiq gözləyir" / "Awaiting confirmation" / "Ждёт подтверждения" /
  "Onay bekliyor"
- `expenses.allSettled`: "Hamı hesablaşıb" / "Everyone is settled up" / "Все рассчитались" /
  "Herkes hesaplaştı"
- `expenses.invite`: "Dəvət et" · `inviteCreate`: "Dəvət yarat" · `copyLink`: "Linki kopyala" ·
  `copyCode`: "Kodu kopyala" · `revoke`: "Ləğv et" · `joinByCode`: "Kodla qoşul" (+ en "Invite",
  "Create invite", "Copy link", "Copy code", "Revoke", "Join with a code"; ru, tr)
- `expenses.inviteHint`: "Link yalnız daxil olmuş istifadəçi üçün işləyir. Kim qoşulsa, üzvlər
  onun adını görəcək." (+ en/ru/tr)
- `expenses.joinTitle`: "{owner} sizi xərc siyahısına dəvət edir" / "{owner} invited you to an
  expense list" / "{owner} приглашает вас в список расходов" / "{owner} sizi harcama listesine
  davet ediyor"
- `expenses.joinPrivacy`: "Üzvlər sizi belə görəcək: {name}. E-poçt və telefon nömrəniz
  görünmür." / "Members will see you as {name}. Your e-mail and phone are not shown." / ru, tr
- `expenses.join` (buddy + invite): "Xərclərə qoşul" / "Join expenses" / "Присоединиться к
  расходам" / "Harcamalara katıl" · `decline`: "İmtina" · `leave`: "Xərclərdən çıx"
- `expenses.inviteInvalid`, `inviteFull`, `limitParticipants`, `limitExpenses`, `readOnly`,
  `removedMember` "(çıxıb)", `deletedMember` "Silinmiş istifadəçi", `memberFallback` "Üzv {n}",
  `empty`, `emptyHint`, `noMoney`, `rateLine`, `rateMock`, `rateError`, `shareText` "Mətn kimi
  paylaş", `notifySwitch` "Bu siyahı üzrə bildirişlər", category.* — as in States above, each in
  en/ru/tr.

### Accessibility

- Debt direction always in words ("borclusunuz", "sizə borcludur", "alacaq", "borclu"), icons
  `aria-hidden`; no red/green-only signals. Balance colours (emerald-700 / amber-900 on white) are
  extra, ≥ 4.5:1.
- Transfer rows have a full accessible sentence (`owesA11y`); action buttons name the person and
  amount (`aria-label` "Leyla-ya 18,40 AZN ödədim").
- Amount field has a visible label "Məbləğ" and currency in the label for screen readers; exact
  split mismatch announced via `aria-live="polite"`.
- Chips 44 px, `aria-pressed` / `accessibilityState.selected`; segmented control radiogroup;
  sticky button never hides focused fields (scroll padding).
- Focus order (ledger): header → summary → transfers → balances → list → add. Dialogs trap focus,
  Esc closes, focus returns to the trigger; confirm dialogs for delete, revoke, leave.
- Invite code in mono with dashes, read out character by character (`aria-label` with spaces).
