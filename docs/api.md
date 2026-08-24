# API Reference

Base URL: `http://localhost:4000/api/v1`

All requests/responses are JSON. All protected endpoints require
`Authorization: Bearer <accessToken>`.

## Conventions

- **Errors** always look like:
  ```json
  { "error": { "code": "SOME_CODE", "message": "Human readable message", "details": {} } }
  ```
  Common codes: `VALIDATION_ERROR` (422), `UNAUTHORIZED` (401),
  `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409),
  `INVALID_STATE_TRANSITION` (422), `BAD_REQUEST` (400).
- **Pagination** (list endpoints): `?page=1&pageSize=20`, response includes
  `{ data: [...], total, page, pageSize }`.
- **Dates**: ISO 8601 strings throughout.
- All UUIDs are v4.

---

## Auth — `/auth`

### `POST /auth/register`
Public. Registers a **customer** account (agents/admins are provisioned by
an existing admin — see `/admin/users` — since operational access isn't
self-serve).

Request:
```json
{
  "name": "Meena Iyer",
  "email": "meena@example.com",
  "password": "Customer@12345",
  "phone": "9800000000",
  "defaultAddress": "12 Anna Nagar 2nd Ave"
}
```
`201` → `{ accessToken, refreshToken, user: { id, role, email, name } }`

### `POST /auth/login`
Public. `{ "email": "...", "password": "..." }` → same shape as register.

### `POST /auth/refresh`
Public. `{ "refreshToken": "..." }` → fresh `{ accessToken, refreshToken, user }`.

### `GET /auth/me`
Auth required. Returns the decoded identity of the current token:
`{ "user": { "id", "role", "email" } }`.

---

## Pricing — `/pricing`

### `POST /pricing/quote`
Roles: `CUSTOMER`, `ADMIN`. Pre-confirmation price preview — uses the exact
same calculation as order creation (see `docs/pricing-engine.md`).

Request:
```json
{
  "pickupPincode": "600040",
  "dropPincode": "600011",
  "lengthCm": 20,
  "breadthCm": 15,
  "heightCm": 10,
  "actualWeightKg": 1,
  "orderType": "B2C",
  "paymentType": "PREPAID"
}
```
`200`:
```json
{
  "pickup": { "area": "Anna Nagar", "zone": "North Chennai" },
  "drop": { "area": "Perambur", "zone": "North Chennai" },
  "volumetricWeightKg": 0.6,
  "chargeableWeightKg": 1,
  "zoneRelation": "INTRA_ZONE",
  "breakdown": { "baseCharge": 40, "weightCharge": 15, "codSurcharge": 0 },
  "totalCharge": 55,
  "rateCardName": "B2C Intra-zone Standard"
}
```
`404` if either pincode isn't mapped to a zone. `422` if no active rate
card exists for the requested `(orderType, zoneRelation)`.

---

## Orders — `/orders`

### `POST /orders`
Roles: `CUSTOMER`, `ADMIN`. Creates an order, prices it, records the initial
tracking event, and (by default) attempts auto-assignment.

Request:
```json
{
  "pickupAddress": "12 Anna Nagar 2nd Ave",
  "dropAddress": "45 Perambur High Rd",
  "pickupPincode": "600040",
  "dropPincode": "600011",
  "lengthCm": 20, "breadthCm": 15, "heightCm": 10,
  "actualWeightKg": 1,
  "orderType": "B2C",
  "paymentType": "PREPAID",
  "autoAssign": true,
  "customerId": "uuid — required only when role=ADMIN, creating on a customer's behalf"
}
```
`201` → `{ order, timeline, assignmentInfo, pricing }`. `assignmentInfo` is
`null` if `autoAssign` was false or no agent was currently available (the
order still exists and can be assigned later via `/admin/orders/:id/assign`).

### `GET /orders`
Auth required. Visibility is role-scoped automatically:
- `CUSTOMER` → only their own orders
- `AGENT` → only orders currently assigned to them
- `ADMIN` → all orders, with full filtering

Query params: `status`, `orderType`, `paymentType`, `zoneId`, `agentId`
(admin only), `customerId` (admin only), `page`, `pageSize`,
`sortBy` (`createdAt`|`updatedAt`), `sortOrder` (`asc`|`desc`).

`200` → `{ data: [...orders], total, page, pageSize }`

### `GET /orders/:id`
Auth required. Returns the order plus its full tracking timeline. `403` if
the caller (customer or agent) doesn't own/isn't assigned to this order.

### `PATCH /orders/:id/status`
Role: `AGENT` (must be the agent currently assigned to this order — `403`
otherwise). Advances the delivery status.

```json
{ "status": "OUT_FOR_DELIVERY", "lat": 13.09, "lng": 80.21 }
```
For `FAILED`:
```json
{ "status": "FAILED", "failureReason": "Customer not available at address" }
```
`200` → `{ orderId, status, deliveryAttemptId }`. `422` if the transition
isn't legal from the order's current status (see the state machine in
`docs/architecture.md`).

### `POST /orders/:id/override-status`
Role: `ADMIN`. Supervisory override — same state-machine validation as the
agent path, but bypasses the "must be the assigned agent" check. Reason is
mandatory and stored on the tracking record.
```json
{ "status": "CANCELLED", "reason": "Customer called support to cancel" }
```
`200` → `{ orderId, status }`

### `POST /orders/:id/cancel`
Roles: `CUSTOMER` (only their own order, and only while it's still
`CREATED` — i.e. before pickup), `ADMIN` (any order, any valid state per
the state machine).
```json
{ "reason": "Ordered by mistake" }
```
`200` → `{ orderId, status: "CANCELLED" }`

### `POST /orders/:id/reschedule`
Roles: `CUSTOMER` (own order), `ADMIN`. Only valid when the order is
currently `FAILED`.
```json
{ "requestedDate": "2026-08-25T00:00:00Z", "reason": "Will be home after 6pm" }
```
`201` → `{ reschedule, newAssignment }`. `newAssignment` is `null` if no
agent was available at request time — the order is still re-queued
(`FAILED → CREATED`) and can be assigned later.

### `GET /orders/:id/reschedules`
Auth required. Full reschedule history for an order.

---

## Agents — `/agents`

All routes require role `AGENT`.

### `GET /agents/me`
Returns the calling agent's own profile (availability, current location,
home zone, capacity).

### `GET /agents/me/orders`
Every order currently assigned to the calling agent.

### `PATCH /agents/me/availability`
```json
{ "isAvailable": false }
```
Toggles whether the agent is considered for new auto-assignments.

### `PATCH /agents/me/location`
```json
{ "lat": 13.09, "lng": 80.21 }
```
Updates the agent's live position, used by the assignment engine's distance
scoring for future assignments.

---

## Admin — `/admin`

All routes require role `ADMIN`.

### Zones & Areas
- `POST /admin/zones` — `{ name, code }` → `201`
- `GET /admin/zones` — list, each with its `areas`
- `POST /admin/areas` — `{ name, pincode, zoneId, centroidLat?, centroidLng? }` → `201` (409 if pincode already mapped)
- `GET /admin/areas` — list, each with its `zone`

### Rate cards & COD rules
- `POST /admin/rate-cards` — creates a new rate card and **atomically
  deactivates** the previous active card for the same
  `(orderType, zoneRelation)` pair (old card is preserved, not deleted —
  see `docs/database-schema.md`).
  ```json
  {
    "name": "B2C Intra-zone Standard",
    "orderType": "B2C", "zoneRelation": "INTRA_ZONE",
    "baseWeightKg": 0.5, "baseCharge": 40,
    "additionalWeightStepKg": 0.5, "additionalCharge": 15
  }
  ```
- `GET /admin/rate-cards` — all rate cards, newest first (includes inactive/historical)
- `POST /admin/cod-rules` — `{ name, surchargeType, value, minCharge, maxCharge? }`
- `GET /admin/cod-rules` — all COD rules, newest first

### Users
- `POST /admin/users` — provisions an `AGENT` or `ADMIN` account.
  ```json
  { "name": "Ravi Kumar", "email": "ravi@delivery.local", "password": "...", "role": "AGENT", "homeZoneId": "uuid" }
  ```
- `GET /admin/users?role=AGENT` — list, optional role filter
- `PATCH /admin/users/:id/active` — `{ "isActive": false }` — soft-disable an account

### Agent monitoring
- `GET /admin/agents` — every agent profile with user + home zone details, for
  operational monitoring of availability/location/workload.

### Assignment control
- `POST /admin/orders/:id/assign` — trigger auto-assignment for a specific
  order (same engine as order-creation auto-assign). `409` if the order
  already has an active agent; `422` if no agent is currently available.
- `POST /admin/orders/:id/assign-manual` — `{ "agentId": "uuid" }` — force a
  specific agent regardless of what the auto-strategy would pick. Still
  writes the same `assignments`/`delivery_attempts` bookkeeping (with
  `method: "MANUAL"`) so history stays consistent.

---

## Health check

### `GET /health`
Public, unauthenticated. `{ "status": "ok", "timestamp": "..." }`. Use this
for uptime monitoring / load balancer health checks.
