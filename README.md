# TravelApp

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

## Environment variables

See [`.env.example`](.env.example). Only `DATABASE_URL` and `REDIS_URL` are needed right now; every provider key is optional — empty means the mock provider is used.

## Visa-free map

Home page (`/[locale]#map`): world map colored by visa type for the user's passport (default: AZ), with zoom, tap/keyboard selection and a details card. Filters via `?visa=visa_free|easy|all` (plain links — work without JavaScript). The list below the map is the accessible alternative and also covers tiny states missing from the 1:110m map (e.g. Maldives).

Map: `react-simple-maps` + Natural Earth `world-atlas` (ISO numeric ids, mapped with `i18n-iso-countries`).

## Country pages

`/[locale]/country/[slug]` (e.g. `/az/country/georgia`): visa rule for the viewer's passport (signed-in user's, otherwise AZ), max stay, notes, official eVisa + source links, "last verified" badge (stale → warning banner), and the country guide (daily budget, currency, language, plug, safety, tips in the user's language with en → az fallback). Server-rendered with localized title/description, hreflang and canonical; all countries with data are in `sitemap.xml`. `verifiedBy` is intentionally **not** shown publicly (it usually contains an admin's email).

## Providers (adapters)

| Interface                            | Implementations                                                                                         | Select with                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `VisaDataProvider` (`packages/core`) | `DbVisaDataProvider` (default), `MockVisaDataProvider` (seed fixtures), `SherpaVisaDataProvider` (stub) | `VISA_DATA_PROVIDER=db\|mock\|sherpa` |

All implementations pass the same contract test (`@travelapp/core/testing`).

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

| Mode       | When                                                             | Notes                                                         |
| ---------- | ---------------------------------------------------------------- | ------------------------------------------------------------- |
| `supabase` | `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or legacy `…_ANON_KEY`) set | Real auth. Session cookies refreshed in `src/proxy.ts`.       |
| `dev`      | No Supabase keys, or `AUTH_PROVIDER=dev`                         | Local-only email login, no email sent. Refused in production. |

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
  end
  subgraph packages
    core[packages/core<br/>domain logic · adapters]
    db[packages/db<br/>Prisma 7]
    i18n[packages/i18n<br/>az · en · ru · tr]
  end
  web --> core & db & i18n
  worker --> core
  db --> core
  db --> PG[(PostgreSQL)]
  worker --> R[(Redis)]
  web -.later.-> R
```

## Data trust rules

Every `VisaRule`, `CountryGuide` and `VisaChecklist` stores `sourceUrl`, `lastVerifiedAt` and `verifiedBy`.
Records older than 30 days (`packages/core/src/visa/freshness.ts`) show a "needs review" warning.
**Seed data is sample data**: it is deliberately dated 2000-01-01 so it shows as "needs review" until an admin verifies it.
