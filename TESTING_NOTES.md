# Integration test pass — notes

Environment note: this pass was done in a sandbox with no network access and
no Docker, so `npm install` / a live Postgres / a running server were not
available. Every flow below was verified by tracing the actual code path
end-to-end (route → controller → service → db schema, and on the frontend,
page → apiClient call → route), not by executing the app. If you can run it
locally, `npm install && docker compose up -d && npm run db:migrate:dev &&
npm run db:seed && npm run dev` (see README) plus `npm run dev` in
`frontend/` is the fastest way to confirm these live.

## Bug found and fixed

**`GET /api/v1/auth/me` was missing the user's `name`.**
- `meHandler` returned `req.user`, which is populated straight from the JWT
  access-token payload (`{ id, role, email }` only — see `middleware/auth.ts`
  and `modules/auth/jwt.ts`).
- The frontend's `AuthUser` type requires `name`, and `UserMenu.tsx` calls
  `user.name.split(" ")` unconditionally to render initials — every
  authenticated page renders `UserMenu` via `AuthenticatedLayout`.
- Net effect: login/register worked fine (their responses come from the DB
  and already include `name`), but **any page reload** re-bootstraps the
  session via `authApi.me()`, which came back without `name` and broke the
  header UI.
- Fix: `meHandler` now loads the full user row via a new
  `authService.getUserById()` and returns `{ id, role, email, name }`.
  Files touched: `src/modules/auth/auth.controller.ts`,
  `src/modules/auth/auth.service.ts`.

## Flows traced and confirmed correct (no changes needed)

1. **Customer creates order → price calculated → order confirmed → admin
   sees order → agent assigned → agent updates status → customer sees
   tracking**
   - `CreateDeliveryPage` → `pricingApi.quote` → `POST /pricing/quote` →
     `pricing.service.quoteOrder` → `pricing.engine.computeFullQuote`.
   - Submit → `ordersApi.create` → `POST /orders` → `orders.service.createOrder`,
     which persists an immutable `orderPricings` snapshot, records the
     `CREATED` tracking event, and (when `autoAssign` is true, the frontend's
     default) calls `assignment.service.autoAssignOrder` in the same request.
   - Admin dashboard/list/detail pages call the same `ordersApi.list` /
     `ordersApi.get` the customer uses — admin sees the same order data plus
     the `AssignmentPanel` for manual/auto reassignment.
   - Agent's `PATCH /orders/:id/status` (`orders.service.updateOrderStatusByAgent`)
     validates the caller actually owns the order, checks the transition
     against `tracking/statusMachine.ts`, and appends a tracking event.
   - Customer tracking pages poll `GET /orders/:id` and render the same
     append-only `trackingHistory` timeline.

2. **Agent fails delivery → customer sees failure → customer reschedules →
   order becomes eligible for reassignment → agent reassigned → delivery
   continues**
   - Agent's `FailureReportDialog` → `ordersApi.updateStatus(..., { status:
     "FAILED", failureReason })`. `updateOrderStatusByAgent` closes out the
     delivery attempt/assignment and **clears `order.currentAgentId`** so the
     order is immediately eligible for reassignment.
   - Customer's `CustomerOrderDetailPage` shows the reschedule form once
     `order.status === "FAILED"`; `ordersApi.reschedule` →
     `reschedule.service.requestReschedule` validates the FAILED state,
     records a `reschedules` row against the specific failed attempt (never
     mutating it), transitions `FAILED → CREATED`, and immediately retries
     `autoAssignOrder` for the new attempt.
   - Old attempt/assignment/tracking rows are never edited — only new rows
     are added, so full history survives a reschedule.

3. **Admin changes rate configuration → new order uses new rate → old order
   retains its historical pricing**
   - `admin.service.createRateCard` runs in a transaction: it flips the
     previously-active rate card for the same `(orderType, zoneRelation)` to
     `isActive: false` / stamps `effectiveTo`, then inserts the new one.
   - `pricing.service.getActiveRateCard` always looks up
     `isActive = true` (ordered by `effectiveFrom desc`), so a new order
     placed after the change picks up the new card.
   - The old order's `orderPricings` row stores a full `rateCardSnapshot`
     (JSONB) taken at creation time and is never rewritten — so its
     historical charge is unaffected by later rate changes, exactly as the
     schema comment on `orderPricings` describes.

## Also checked (no bugs found)

- Role-based route guards (`RequireAuth`, `RequireRole`) and backend
  `authenticate` / `requireRole` middleware.
- Every `apiClient.ts` call against its matching Express route (method,
  path, body/query shape) — auth, pricing, orders, agents, admin.
- Frontend custom router's UUID-segment resolvers for order/tracking/
  delivery detail pages (`CustomerOrdersRoute`, `CustomerTrackingRoute`,
  `AgentDeliveriesRoute`, `AdminOrdersRoute`).
- Status-machine parity between backend (`tracking/statusMachine.ts`) and
  the two frontend copies (`admin.utils.ts`, `agent.utils.ts`).
- Pricing engine unit tests against the actual implementation (slab weight
  pricing, COD surcharge clamping, volumetric-weight divisor).
- Assignment engine scoring (zone match, distance, workload) and the
  service layer's workload/eligibility queries.
- Removed two harmless empty leftover directories under `frontend/src`
  (`{components...}`) from a broken shell brace-expansion in an earlier
  session — no files were inside them.

## Not runnable in this environment

No network access and no Docker meant `npm install`, migrations, seeding,
and actually booting the API/dev server were not possible here. Everything
above is a static trace of the real code paths, which is a good proxy but
not a substitute for actually clicking through the three flows — please
smoke-test them locally before shipping if that's feasible on your end.
