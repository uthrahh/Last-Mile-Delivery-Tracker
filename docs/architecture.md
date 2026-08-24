# Architecture

## Layering

Every module follows the same four-file shape:

```
orders.schemas.ts     Zod schemas — request validation + inferred TS types
orders.service.ts     Business logic. Talks to the DB. No HTTP concepts (no req/res).
orders.controller.ts  Thin glue: pull validated input from req, call service, shape response.
orders.routes.ts      Wires middleware (auth, role, validation) to controllers.
```

This is enforced by convention, not tooling, but it's consistent across
every module in `src/modules/`. The reason: a service function should be
callable from a route, a background job, a script, or a test without ever
touching `req`/`res`. Every service in this codebase satisfies that.

Two modules go one layer deeper and split out a **pure engine**:

- `pricing/pricing.engine.ts` — volumetric weight, chargeable weight,
  slab-based weight pricing, COD surcharge math. Zero database calls.
- `assignment/assignment.engine.ts` — agent scoring/selection. Zero database
  calls.

`pricing.service.ts` and `assignment.service.ts` are the DB-aware layer that
loads real rows (active rate card, candidate agents) and calls into the
engine. This split is what makes both algorithms replaceable and unit
testable without spinning up Postgres (see `src/modules/*/​__tests__/`).

## Request lifecycle (worked example: creating an order)

1. `POST /api/v1/orders` hits `orders.routes.ts`.
2. `authenticate` middleware verifies the JWT, attaches `req.user`.
3. `requireRole("CUSTOMER", "ADMIN")` rejects agents/unauthenticated callers.
4. `validateBody(createOrderSchema)` parses & type-checks the body (throws a
   422 with field-level errors on failure).
5. `orders.controller.createOrderHandler` calls `orders.service.createOrder`.
6. The service:
   a. Resolves customer identity (self, or `customerId` if an admin is
      creating on a customer's behalf).
   b. Resolves pickup/drop pincodes to Area → Zone via `geography.service.ts`.
   c. Calls `pricing.service.quoteOrder()` — same function the `/pricing/quote`
      preview endpoint uses, so the quote a customer sees and the amount
      actually charged can never drift apart.
   d. Inserts the `orders` row and an immutable `order_pricings` snapshot
      **in one transaction**.
   e. Records a `CREATED` tracking event (append-only, see below).
   f. Sends an `ORDER_CREATED` notification.
   g. If `autoAssign: true`, calls `assignment.service.autoAssignOrder()`.
      A failure here (no agent available) does **not** roll back order
      creation — the order still exists and can be assigned later, manually
      or by a retry job.
7. Response includes the full order, its tracking timeline so far, and the
   pricing breakdown.

## Status transitions & the append-only ledger

`tracking/statusMachine.ts` defines every legal transition as an explicit
graph (`CREATED → PICKED_UP → IN_TRANSIT → OUT_FOR_DELIVERY → DELIVERED`,
plus `FAILED` and `CANCELLED` branches). Nothing in the codebase mutates
`orders.status` without first calling `assertValidTransition()` — this is
what makes `CREATED → DELIVERED` return a clean 422 instead of silently
corrupting state.

`tracking/tracking.service.ts` exposes exactly one write function,
`recordTrackingEvent()`, and it is the **only** place in the codebase
permitted to `INSERT INTO tracking_history`. There is no update or delete
path for that table at all — the full timeline (assignment events, agent
status updates, admin overrides, reschedules) is reconstructed purely by
reading it in order.

`FAILED → CREATED` is the one transition that looks unusual: it represents
a successful reschedule (see below). This is a deliberate modeling choice —
documented explicitly in `statusMachine.ts` — rather than inventing a new
status the assignment brief didn't ask for.

## Failed delivery & reschedule flow

1. Agent calls `PATCH /orders/:id/status` with `status: "FAILED"`.
   `orders.service.updateOrderStatusByAgent`:
   - validates the transition,
   - marks the current `DeliveryAttempt` row `FAILED` (never deleted),
   - marks the current `Assignment` row `COMPLETED` (closed out, not deleted),
   - **clears `orders.currentAgentId`** so the order becomes eligible for a
     fresh assignment (this was a real bug caught during manual testing —
     see `docs/testing.md`),
   - records a tracking event,
   - notifies the customer.
2. Customer calls `POST /orders/:id/reschedule` with a future date.
   `reschedule.service.requestReschedule`:
   - verifies order ownership and that it's actually `FAILED`,
   - verifies no reschedule already exists for that specific failed attempt,
   - inserts a `Reschedule` row that references the failed `DeliveryAttempt`
     by ID (so which attempt is being redelivered is unambiguous even after
     several failures),
   - transitions the order `FAILED → CREATED`,
   - records a tracking event,
   - immediately attempts auto-assignment for a **new** `Assignment` +
     `DeliveryAttempt` (`attemptNumber` incremented) — the original attempt's
     rows are untouched,
   - notifies the customer.

Every attempt an order ever went through — successful or not — remains
queryable via `delivery_attempts`, `assignments`, and `tracking_history`.
Nothing is overwritten at any point in this flow.

## Assignment engine

`assignment/assignment.engine.ts` implements `AssignmentStrategy`, an
interface with one method: `select(target, candidates) → AssignmentResult`.
The shipped implementation, `NearestAvailableAgentStrategy`, scores each
eligible agent as:

```
score = (distanceKm × DISTANCE_WEIGHT)
       + (zoneMismatch ? OUT_OF_ZONE_PENALTY : 0)
       + (workloadRatio × WORKLOAD_WEIGHT)
```

- Distance is haversine great-circle distance between the agent's last
  reported GPS fix and the pickup area's centroid (falls back to a flat
  assumed distance when GPS isn't available but the zone matches, and to a
  larger flat distance when neither is available).
- Agents already at `activeOrderCount >= maxActiveOrders` are excluded
  entirely (hard constraint), not merely penalized.
- Workload is always computed live from `COUNT(*) FROM assignments WHERE
  agent_id = ? AND status = 'ACTIVE'` — never a cached counter that could
  drift from reality.

To replace this with a smarter strategy later (e.g. one that calls a real
routing API for road distance instead of haversine), implement
`AssignmentStrategy` and swap the `defaultAssignmentStrategy` export — no
other file needs to change, because `assignment.service.ts` only depends on
the interface.

Both `autoAssignOrder` (system-triggered) and `manualAssignOrder`
(admin-triggered) write through the same `assignments` +
`delivery_attempts` bookkeeping, so assignment history is uniform regardless
of how an assignment happened — see `assignment_method` (`AUTO`/`MANUAL`) on
every `Assignment` row for the audit trail.

## Pricing correctness guarantee

`quoteOrder()` in `pricing.service.ts` is called from exactly two places:
`POST /pricing/quote` (pre-confirmation preview) and `orders.service.createOrder`
(actual charge). Because both call sites go through the identical function
with the identical inputs, the number a customer sees before confirming can
never differ from the number they're actually charged — there's no
duplicated pricing logic anywhere else in the codebase to drift out of sync.
See `docs/pricing-engine.md` for the full math and worked examples.

## Security

- Passwords hashed with bcrypt (cost factor 12).
- JWT access tokens (short-lived, 15m default) + refresh tokens (7d
  default), both HMAC-signed with separate secrets.
- `authenticate` + `requireRole(...)` middleware gates every non-public
  route; verified in `docs/testing.md` with real 401/403 responses against
  running endpoints (not just code review).
- Customer data isolation: `orders.service.assertOrderAccess` checks that a
  customer only ever sees their own orders and an agent only ever sees
  orders currently assigned to them; admins bypass this by design (they are
  the supervisory role).
- `express-rate-limit` on all routes (600 req/15min) with a tighter limit on
  `/auth/*` (30 req/15min) to blunt credential-stuffing attempts.
- `helmet` for standard security headers, `cors` scoped to `CORS_ORIGIN`.
- No secrets committed — `.env` is gitignored, `.env.example` ships only
  placeholder values, and `config/env.ts` fails fast at boot if a real
  secret hasn't been provided.

## Frontend architecture

`frontend/` is a React + TypeScript + Vite single-page app, matching the
same "no unnecessary dependencies" philosophy as the backend — the only
runtime dependencies are `react` and `react-dom`; there is no router or
data-fetching library pulled in beyond what's hand-rolled for this app's
size.

- **Data layer**: `src/lib/apiClient.ts` is a single typed client wrapping
  `fetch` against the versioned REST API (`/api/v1/...`) documented in
  `docs/api.md`, including access-token storage and silent refresh on 401.
- **Routing**: a small custom router (`src/router/`) rather than
  react-router — three role-scoped route trees (`roleNav` / `paths` in
  `router/routes.ts`), each behind `RequireAuth` + `RequireRole` guards
  (`src/guards/`) that mirror the backend's `authenticate` /
  `requireRole` middleware.
- **Shells, not one dashboard**: `CUSTOMER`, `AGENT`, and `ADMIN` each get
  their own page tree under `src/pages/` and their own sidebar nav — not a
  single dashboard with role-based hiding. All three share one design
  system (`src/components/ui/`, `src/styles/tokens.css`) and one
  authenticated shell layout (`src/layout/AuthenticatedLayout.tsx`).
- **State**: React context (`AuthContext`) for the session; page-level
  `useState`/`useEffect` data fetching — no global client-state library, in
  keeping with the app's size.
- **Updates**: the tracking timeline and agent delivery list poll on an
  interval rather than using WebSockets — the data doesn't change fast
  enough to justify that infrastructure yet.

See `docs/setup.md` for how to run and build the frontend, and
`docs/testing.md`'s "Frontend integration trace" section for how the three
role workflows were verified end-to-end.
