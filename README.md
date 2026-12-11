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
