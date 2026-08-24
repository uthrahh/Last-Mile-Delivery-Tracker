# Last-Mile Delivery Management Platform

A production-oriented backend for a last-mile logistics operation: customers
book deliveries, an automatic (and swappable) assignment engine hands each
order to the nearest suitable agent, agents update status from the field,
failed deliveries are rescheduled without losing history, and admins
configure the pricing and geography rules that drive all of it.

This is the backend/API phase of the project. The frontend architecture is
documented in [`docs/architecture.md`](docs/architecture.md#frontend-architecture-for-the-next-phase)
but not yet implemented.

## Why this stack

| Concern | Choice | Why |
|---|---|---|
| Runtime | Node.js 22 + TypeScript | Type safety across the whole codebase; huge ecosystem; trivial to deploy on Render/Railway. |
| Framework | Express 4 | Minimal, well understood, doesn't fight you. Routes/controllers/services are separated by convention, not framework magic. |
| Database | PostgreSQL 16 | Real relational integrity (FKs, constraints, enums, JSONB for audit snapshots) — this domain has too many real relationships for a document store. |
| ORM | Drizzle ORM | Type-safe, SQL-shaped queries with zero runtime magic and no native binary engine to download at build time (unlike some alternatives) — makes CI/deploys simpler and faster. Schema is plain TypeScript, migrations are plain SQL you can read. |
| Auth | JWT (access + refresh) + bcrypt | Stateless, horizontally scalable, industry standard. |
| Validation | Zod | Schema validation with inferred TypeScript types — one source of truth for shape + types. |

Everything here is free/open-source and runs entirely on your machine with
no external accounts required (notifications default to a console logger —
see [Notifications](#notifications)).

## Quick start

### 1. Prerequisites
- Node.js 20+
- Docker (for Postgres) — or a local Postgres 14+ install

### 2. Install dependencies
```bash
npm install
```

### 3. Start Postgres
```bash
docker compose up -d
```
This starts Postgres 16 on `localhost:5432` with user/password/db
`delivery`/`delivery`/`delivery_platform` (matches `.env.example` exactly).

If you'd rather use an existing Postgres install, just create a database and
point `DATABASE_URL` at it.

### 4. Configure environment
```bash
cp .env.example .env
```
The defaults work as-is against the docker-compose Postgres. Replace the two
JWT secrets with real random strings before doing anything beyond local dev:
```bash
openssl rand -base64 48
```

### 5. Run migrations
```bash
npm run db:migrate:dev
```

### 6. Seed demo data
```bash
npm run db:seed
```
This creates 3 zones, 6 areas (mapped to real-looking pincodes), one active
rate card per (B2B/B2C × intra/inter-zone) combination, one COD surcharge
rule, an admin account, 3 delivery agents (one per zone), and 2 customers.
Credentials are printed to the console at the end of the seed run — see
[`docs/setup.md`](docs/setup.md) for the full list.

### 7. Run the API
```bash
npm run dev
```
The API is now listening on `http://localhost:4000`. Confirm with:
```bash
curl http://localhost:4000/health
```

## Documentation map

| Document | Covers |
|---|---|
| [`docs/setup.md`](docs/setup.md) | Full local setup, demo accounts, troubleshooting |
| [`docs/architecture.md`](docs/architecture.md) | Module layout, request lifecycle, design decisions, frontend plan |
| [`docs/database-schema.md`](docs/database-schema.md) | Every table, why it exists, and how the audit/history guarantees work |
| [`docs/api.md`](docs/api.md) | Every endpoint, request/response shape, auth requirements |
| [`docs/pricing-engine.md`](docs/pricing-engine.md) | How charges are calculated, with worked examples |
| [`docs/testing.md`](docs/testing.md) | How to run tests, what's covered, how to test manually |

## Project layout
```
src/
  app.ts                 # Express app assembly (middleware + route mounting)
  server.ts               # Process entrypoint (listen, graceful shutdown)
  config/env.ts            # Validated environment configuration
  db/
    schema/               # Drizzle table definitions (one file per domain area)
    client.ts              # DB connection singleton
    migrate.ts, seed.ts      # Migration runner / demo data
    migrations/             # Generated SQL migrations (checked in)
  middleware/              # auth, validation, error handling
  common/errors/            # Typed AppError hierarchy
  modules/
    auth/                  # register, login, refresh, JWT, password hashing
    zones/                  # pincode -> area -> zone resolution
    pricing/                 # pricing ENGINE (pure) + pricing SERVICE (DB-aware)
    orders/                  # order creation orchestration, status updates, listing
    assignment/               # assignment ENGINE (pure, replaceable strategy) + SERVICE
    tracking/                 # append-only tracking history + status state machine
    reschedule/                # failed-delivery reschedule flow
    notifications/              # notification abstraction (console provider by default)
    agents/                   # agent-facing endpoints (availability, location, my orders)
    admin/                    # zones/areas/rate-cards/cod-rules/users/agent monitoring
docs/                       # see table above
```

Every module follows the same shape: `*.schemas.ts` (Zod validation),
`*.service.ts` (business logic, talks to the DB), `*.controller.ts` (thin
HTTP glue), `*.routes.ts` (wires auth/validation middleware to controllers).
The **pricing** and **assignment** engines are deliberately split into a pure
`*.engine.ts` file with zero DB dependency, so the core business logic is
trivially unit-testable and swappable — see
[`docs/pricing-engine.md`](docs/pricing-engine.md) and
[`docs/architecture.md`](docs/architecture.md#assignment-engine).

## Notifications

The notification abstraction (`src/modules/notifications/notifications.service.ts`)
ships with a zero-dependency console provider so the whole platform runs
without any external email/SMS account. Every notification is still
persisted to the `notifications` table with a real `PENDING → SENT/FAILED`
lifecycle — only the delivery mechanism is a stand-in. Swapping in real
email/SMS means implementing one `NotificationProvider.send()` method; no
call site elsewhere in the app changes.

## Running tests
```bash
npm test
```
See [`docs/testing.md`](docs/testing.md) for what's covered and how to
exercise the full HTTP flows manually (curl examples included).

## License
Built as a placement/portfolio project. No license restrictions implied.
