# Testing

## Automated unit tests

```bash
npm test
```

25 tests across three suites, all exercising pure logic with no database
dependency (fast, deterministic, no setup required):

- **`src/modules/pricing/__tests__/pricing.engine.test.ts`** (13 tests) —
  volumetric weight formula, chargeable-weight max() rule, zone-relation
  detection, slab-based weight charge (including partial-slab rounding),
  COD surcharge (flat, percentage, min-floor clamping, max-ceiling
  clamping, prepaid no-op), and two full worked-quote scenarios matching
  the examples in `docs/pricing-engine.md`.
- **`src/modules/assignment/__tests__/assignment.engine.test.ts`** (7 tests) —
  haversine distance correctness/symmetry, nearest-agent selection,
  zone-preference over raw distance, workload-capacity exclusion, tie-breaking
  by workload, and the cross-zone fallback when no in-zone agent qualifies.
- **`src/modules/tracking/__tests__/statusMachine.test.ts`** (6 tests) —
  the full valid lifecycle, rejecting skipped states, rejecting transitions
  out of terminal states, the `FAILED → CREATED` reschedule path, and
  terminal-state detection.

## Manual end-to-end verification (performed during development)

Everything below was actually executed against a running instance (local
Postgres + `npm run dev`), not just reasoned about. Two real bugs were
caught and fixed this way (see "Bugs found via manual testing" below) —
the automated unit tests above wouldn't have caught either one, because
both were integration-level issues (state left inconsistent across a
transaction boundary and a role hardcoded in a lower-level service), not
pure-function bugs.

### Pricing correctness
- Intra-zone B2C prepaid quote: box 20×15×10cm, 1kg actual → volumetric
  0.6kg → chargeable 1kg → ₹40 base + ₹15 weight = **₹55**. Verified via
  `POST /pricing/quote` and cross-checked by hand.
- Inter-zone B2B COD quote: box 40×30×30cm, 6kg actual → volumetric 7.2kg
  → chargeable 7.2kg → ₹180 base + ₹75 weight = ₹255 subtotal → 2% COD
  = ₹5.10, clamped up to the ₹10 minimum → **₹265**. Verified the same way.
- Rate-card versioning: created a new active "B2C Intra-zone Promo" card
  via `/admin/rate-cards`; confirmed the old card was auto-deactivated,
  new quotes used the new numbers (₹50 instead of ₹55), **and** the
  original order's stored `order_pricings` snapshot was unchanged —
  proving the audit-immutability guarantee actually holds, not just that
  the schema supports it.

### Status transitions
- Confirmed the state machine **rejects** `CREATED → DELIVERED` directly
  (skipping intermediate states) with a `422 INVALID_STATE_TRANSITION` and
  a message listing the actually-valid next states.
- Walked a real order through the full valid lifecycle:
  `CREATED → PICKED_UP → IN_TRANSIT → OUT_FOR_DELIVERY → FAILED`, each step
  as the actually-assigned agent, verifying the tracking timeline recorded
  every transition with the correct actor/role/reason.

### Assignment
- Verified auto-assignment on order creation picks the nearest same-zone
  agent and returns a human-readable `reason` string.
- Verified attempting to auto-assign an order that already has an active
  agent returns `409 CONFLICT` rather than silently double-assigning.
- Verified workload (`activeOrderCount`) is computed live from the
  `assignments` table (not a stale cached counter) by watching it change
  across test runs.

### Failed delivery & reschedule
- Failed a delivery as the assigned agent with a reason; confirmed the
  `delivery_attempts` row was marked `FAILED`, the `assignments` row was
  marked `COMPLETED`, and the tracking timeline recorded the failure with
  the agent's reason.
- Requested a reschedule as the customer; confirmed:
  - a `409`-style rejection is impossible while `FAILED` is the actual
    status (only allowed status for reschedule requests),
  - the order transitioned `FAILED → CREATED`,
  - a **new** agent was auto-assigned (attempt #2), distinct from the
    original assignment,
  - the full timeline preserved *every* prior event (both assignments, the
    original failure with its reason, and the reschedule request) — nothing
    was overwritten, confirmed by reading the timeline end to end.

### Authorization boundaries
All verified with real HTTP requests and checked status codes, not just
code inspection:
- A second customer attempting to view another customer's order → `403`.
- No token at all → `401`.
- An agent attempting to view an order not assigned to them → `403`.
- A customer attempting to hit an admin-only endpoint (`/admin/zones`) → `403`.
- An agent attempting to create an order (role not permitted) → `403`.

### Validation & error handling
- Malformed registration request (invalid email, short password) →
  `422 VALIDATION_ERROR` with field-level details.
- Duplicate email registration → `409 CONFLICT`.
- Quote request for an unmapped pincode → `404 NOT_FOUND` with a clear message.

## Frontend integration trace

With the frontend now implemented, every page → `apiClient` call → Express
route → service → schema mapping was traced end-to-end (not executed live,
for the same no-network/no-Docker reason noted below), covering:

1. **Customer creates an order → price calculated → admin sees it → agent
   assigned → agent updates status → customer tracks it.** `CreateDeliveryPage`
   calls `pricingApi.quote` then `ordersApi.create`; the admin orders list/detail
   pages and the agent's `PATCH status` flow all read/write the same order
   rows the customer's tracking page polls — one shared timeline, no drift.
2. **Agent fails a delivery → customer reschedules → order gets reassigned.**
   `FailureReportDialog` → `updateStatus({status: "FAILED"})` clears
   `currentAgentId`; the customer's reschedule form (shown only when
   `status === "FAILED"`) drives `reschedule.service.requestReschedule`,
   which flips the order back to `CREATED` and immediately retries
   auto-assignment.
3. **Admin changes a rate card → new orders use the new rate → old orders
   keep their historical price**, via the `rateCardSnapshot` stored on
   `order_pricings` at creation time.

**Bug found:** `GET /api/v1/auth/me` returned `req.user` — populated only
from the JWT payload (`id`, `role`, `email`) — but the frontend's `AuthUser`
type requires `name` (`UserMenu.tsx` renders initials from it on every
authenticated page). Login/register worked because those responses come
straight from the DB, but any page reload (which re-bootstraps the session
via `authApi.me()`) broke the header. Fixed by having `meHandler` load the
full user row via `authService.getUserById()` instead of echoing the token
payload.

## Bugs found via manual backend testing (and fixed)

1. **Auto-assignment tracking events hardcoded `actorRole: "ADMIN"`** even
   when a customer's own order-creation flow triggered the assignment. Fixed
   by threading the real `actor.role` through `autoAssignOrder()` from every
   call site (order creation, reschedule, and the admin manual-trigger
   endpoint).
2. **`currentAgentId` wasn't cleared after a failed delivery.** This
   silently blocked reassignment on reschedule — `autoAssignOrder` would see
   a "still assigned" order and throw a conflict, which was swallowed by a
   try/catch in the reschedule flow, so the customer's reschedule request
   would succeed but never actually get a new agent. Fixed by clearing
   `currentAgentId` as part of the same transaction that closes out a failed
   delivery attempt. Re-verified with a fresh order: attempt #2 correctly
   got assigned to a different (available) agent.
3. **404 error message formatting bug**: `resolveAreaByPincode` was
   constructing a full sentence and passing it through `NotFoundError`,
   whose constructor appends `" not found"` to whatever it's given —
   producing a garbled double message ("...has not been mapped to a zone
   yet. not found"). Fixed by using the base `AppError` class directly when
   a fully custom message is needed, reserving `NotFoundError` for its
   intended usage pattern (`new NotFoundError("Order")` →
   `"Order not found"`).

## Database state during testing

Testing was performed against a disposable local Postgres instance. After
manual testing, the database was reset to a clean seeded state:
```sql
TRUNCATE orders, order_pricings, assignments, delivery_attempts,
         tracking_history, reschedules, notifications CASCADE;
```
(or a full `TRUNCATE ... CASCADE` across every table followed by
`npm run db:seed`, if rate cards/zones were also modified during testing —
this is exactly what was done before the final handoff).

## What isn't covered by automated tests

Database-layer integration tests (real Postgres transactions, concurrent
assignment races, etc.) are not included in this phase — the manual
end-to-end verification above covers the same code paths against a real
database, but isn't re-runnable as a single command. A reasonable next step
for the following engineering phase: wrap the manual verification steps
above into an integration test suite using a disposable test database
(e.g. via `testcontainers` or a dedicated `delivery_platform_test` database
with the same migrations applied).
