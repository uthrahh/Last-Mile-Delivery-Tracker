# Last-Mile Delivery Management Platform

A full-stack last-mile logistics platform: customers book deliveries, an
automatic (and swappable) assignment engine hands each order to the
nearest suitable agent, agents update status from the field, failed
deliveries are rescheduled without losing history, and admins configure
the pricing and geography rules that drive all of it. Three role-scoped
apps — customer, agent, admin — share one backend API.

## Features

- **Customer**: register/login, get an instant price quote, book a
  delivery, track it on a live status timeline, cancel or reschedule a
  failed delivery.
- **Agent**: see assigned deliveries, toggle availability, update location,
  advance a delivery through its status lifecycle, report a failed
  delivery with a reason.
- **Admin**: manage zones/areas/rate cards/COD rules, provision agent and
  admin staff accounts, monitor agent workload, manually (re)assign or
  override any order's status, full visibility into every order.
- Automatic nearest-agent assignment with a pluggable scoring strategy.
- Append-only tracking history — every status change, assignment, and
  reschedule is recorded, never overwritten.
- Rate-card versioning: changing prices never rewrites the price already
  charged on a past order.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Backend runtime | Node.js 22 + TypeScript | Type safety end-to-end; huge ecosystem; easy to deploy anywhere. |
| Backend framework | Express 4 | Minimal, well understood; routes/controllers/services separated by convention. |
| Database | PostgreSQL 16 | Real relational integrity (FKs, constraints, enums, JSONB for audit snapshots). |
| ORM | Drizzle ORM | Type-safe, SQL-shaped queries, zero runtime magic; schema and migrations are plain, readable code. |
| Backend auth | JWT (access + refresh) + bcrypt | Stateless, horizontally scalable, industry standard. |
| Validation | Zod | Schema validation with inferred TypeScript types. |
| Frontend | React 18 + TypeScript + Vite | Fast dev loop, no unnecessary dependencies (only `react`/`react-dom` at runtime — no router or fetch library pulled in beyond a small hand-rolled client). |

Everything here is free/open-source and runs entirely on your own machine
with no external accounts required (notifications default to a console
logger — see [Notifications](#notifications)).

## Architecture

Backend: layered modules under `src/modules/` — `*.schemas.ts` (Zod
validation) → `*.routes.ts` (auth/role/validation middleware) →
`*.controller.ts` (thin HTTP glue) → `*.service.ts` (business logic, DB
access). Pricing and assignment additionally split out a pure,
zero-dependency `*.engine.ts` so the core algorithms are unit-testable and
swappable without touching a database.

Frontend: a Vite SPA with a small custom router, three role-scoped route
trees behind auth/role guards, and one shared design system across the
customer/agent/admin shells.

Full request-lifecycle walkthroughs, the append-only tracking design, the
assignment scoring formula, and the security model are in
[`docs/architecture.md`](docs/architecture.md). A shorter, submission-level
overview is in [`docs/system-design.md`](docs/system-design.md).

## User roles

| Role | Can do |
|---|---|
| `CUSTOMER` | Self-registers. Books/tracks/cancels/reschedules their own orders only. |
| `AGENT` | Provisioned by an admin. Manages their own availability/location and the delivery status of orders currently assigned to them. |
| `ADMIN` | Provisioned by an existing admin (the first admin is seeded — see below). Configures zones/rate cards/COD rules, provisions staff, and has full visibility/override across all orders. |

Every non-public route is gated by `authenticate` + `requireRole(...)`
middleware; a customer can never see another customer's order, and an
agent can never see an order not currently assigned to them (admins are
the intentional exception, as the supervisory role).

## Pricing logic

1. **Volumetric weight** = (L × B × H in cm) ÷ 5000.
2. **Chargeable weight** = max(actual weight, volumetric weight).
3. **Zone relation** (intra-zone vs inter-zone) is resolved from the
   pickup/drop pincodes.
4. The **active rate card** for that (order type, zone relation) pair
   supplies a base charge plus a slab-based per-kg charge for weight above
   the base threshold.
5. **COD orders** get a surcharge (flat or percentage, per the active COD
   rule), clamped between a configured minimum and maximum.

Nothing is hardcoded — every number comes from an admin-configured
`rate_cards`/`cod_rules` row, and the exact same `quoteOrder()` function
backs both the pre-booking price preview and the actual charge, so the two
can never drift apart. Full worked examples:
[`docs/pricing-engine.md`](docs/pricing-engine.md).

## Auto-assignment logic

On order creation (or reschedule), each available, under-capacity agent is
scored:

```
score = (distanceKm × DISTANCE_WEIGHT)
      + (zoneMismatch ? OUT_OF_ZONE_PENALTY : 0)
      + (workloadRatio × WORKLOAD_WEIGHT)
```

Distance is haversine great-circle distance from the agent's last reported
GPS fix to the pickup area; agents at or above their `maxActiveOrders` are
excluded outright, not merely penalized; workload is always computed live
from active assignments, never a cached counter. The lowest-scoring
eligible agent wins. The strategy is implemented behind an
`AssignmentStrategy` interface, so a smarter implementation (e.g. real
routing-API distance) can be swapped in without touching the service layer
that calls it. Admins can also assign manually; both paths write through
the same assignment bookkeeping for a uniform audit trail.

## Failed delivery flow

1. The assigned agent marks a delivery `FAILED` with a reason. The order's
   current agent is cleared and the delivery attempt is closed out
   (marked `FAILED`, never deleted).
2. The customer requests a reschedule with a future date, referencing that
   specific failed attempt.
3. The order transitions `FAILED → CREATED` and immediately goes through
   auto-assignment again as a new attempt (`attemptNumber` incremented).
4. Every prior attempt, assignment, and tracking event remains queryable —
   nothing from a failed attempt is ever overwritten or deleted.

## Quick start

### Backend
```bash
npm install
docker compose up -d          # Postgres 16 on localhost:5432
cp .env.example .env          # replace the two JWT secrets for anything beyond local dev
npm run db:migrate:dev
npm run db:seed               # demo accounts — see docs/setup.md
npm run dev                   # http://localhost:4000
```

### Frontend
```bash
cd frontend
npm install
npm run dev                   # http://localhost:5173, proxies /api to :4000
```

Full setup, demo credentials, and a curl walkthrough:
[`docs/setup.md`](docs/setup.md).

## Environment variables

See [`.env.example`](.env.example) for the backend's full list
(`DATABASE_URL`, `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET`, `PORT`,
`NODE_ENV`, `CORS_ORIGIN`, `NOTIFICATION_PROVIDER`) — every var is
validated at boot by `src/config/env.ts`, which fails fast with a clear
error instead of running with a missing/weak secret. The frontend reads
one optional build-time var, `VITE_API_BASE_URL` (defaults to the relative
`/api/v1`, which assumes same-origin deployment).

## Database setup

Schema lives in `src/db/schema/` (plain Drizzle TypeScript, one file per
domain area — identity, geography, orders, delivery, pricing, enums); the
generated SQL migration is checked into `src/db/migrations/`. Run it with
`npm run db:migrate:dev`, or regenerate after a schema change with
`npm run db:generate`. Full table-by-table rationale (including how the
audit/history guarantees are enforced at the schema level):
[`docs/database-schema.md`](docs/database-schema.md).

## API documentation

Every endpoint, request/response shape, and auth requirement is documented
in [`docs/api.md`](docs/api.md).

## Testing

```bash
npm test
```
25 unit tests across pricing, assignment, and the status machine — all
pure-logic, no database required. See
[`docs/testing.md`](docs/testing.md) for what's covered, the manual
end-to-end verification performed during development (including bugs
found and fixed), and curl examples for exercising the full HTTP flows
yourself.

## Deployment

This project has not been deployed anywhere as part of this submission.
[`docs/setup.md`](docs/setup.md) has step-by-step instructions for
deploying the backend (any Node host + managed Postgres) and the frontend
(as a static build) separately.

## Project layout
```
src/                    # backend
  app.ts, server.ts        # Express app assembly, process entrypoint
  config/env.ts             # validated environment configuration
  db/                      # schema, migrations, migrate/seed scripts
  middleware/               # auth, validation, error handling
  common/errors/             # typed AppError hierarchy
  modules/                 # auth, zones, pricing, orders, assignment,
                            # tracking, reschedule, notifications, agents, admin
frontend/               # React + TypeScript + Vite SPA
  src/pages/{customer,agent,admin}/  # role-scoped page trees
  src/components/ui/               # shared design system
  src/lib/apiClient.ts              # typed REST client
  src/router/, src/guards/           # custom router, auth/role guards
docs/                   # architecture, API, database, pricing, setup, testing
```

## Notifications

`src/modules/notifications/notifications.service.ts` ships a
zero-dependency console provider by default, so the whole platform runs
without any external email/SMS account. Every notification is still
persisted with a real `PENDING → SENT/FAILED` lifecycle — only the
delivery mechanism is a stand-in. Swapping in real email/SMS means
implementing one `NotificationProvider.send()` method.

## License

Built as a portfolio/submission project. No license restrictions implied.
