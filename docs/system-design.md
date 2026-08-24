# System Design

## Overview

The platform connects three roles — customer, delivery agent, admin —
around one core object, the **order**, as it moves through a fixed
lifecycle: created, priced, assigned to an agent, moved through delivery
states, and either delivered or failed-and-rescheduled. A single Express +
PostgreSQL backend exposes a versioned REST API (`/api/v1`); a React SPA
provides three role-scoped front ends against that same API. There is no
separate service per role and no microservice split — at this scale a
modular monolith keeps transactions (e.g. "create order + snapshot its
price + record a tracking event" as one atomic unit) simple and correct,
which matters more here than independent deployability.

## Request flow

Every request passes through a fixed middleware chain: `helmet` (security
headers) → `cors` (scoped to `CORS_ORIGIN`) → rate limiting (tighter on
`/auth/*`) → `authenticate` (verifies the JWT, attaches `req.user`) →
`requireRole(...)` (rejects roles that shouldn't reach this route) →
Zod `validateBody`/`validateQuery`/`validateParams` (422 with field errors
on failure) → a thin controller → a service function that holds the actual
business logic and is the only layer that talks to the database.

Two modules — pricing and assignment — go one layer deeper and separate a
**pure engine** (no database calls, fully unit-testable) from the
**service** that loads real rows and calls into it. This is what makes the
core algorithms swappable and testable without a running Postgres
instance: 25 unit tests cover pricing, assignment scoring, and the status
state machine this way.

## Data model

Fourteen tables span five domain areas: identity (`users`,
`customer_profiles`, `agent_profiles`), geography (`zones`, `areas`, with
pincode→area→zone resolution), pricing (`rate_cards`, `cod_rules`), orders
(`orders`, `order_pricings`), and delivery (`assignments`,
`delivery_attempts`, `tracking_history`, `reschedules`, `notifications`).
Every status-bearing entity uses a Postgres enum rather than a free-text
column, so invalid states are rejected by the database itself as a second
line of defense behind the application-level state machine.

The append-only pattern is the main structural decision here:
`tracking_history` has no update or delete path in the codebase — one
function, `recordTrackingEvent()`, is the only writer — so an order's full
history (every assignment, status change, failure, reschedule) is
reconstructed purely by reading rows in order, never by trusting a mutable
"current state" field to have been updated correctly everywhere. Pricing
follows the same philosophy: `order_pricings` stores a JSONB snapshot of
the rate card used at the moment of charge, so changing prices later never
rewrites what a past order actually cost.

## Pricing

Chargeable weight is `max(actual weight, volumetric weight)`, where
volumetric weight is `(L×B×H in cm) / 5000`. The applicable rate card
(keyed by order type × intra/inter-zone) supplies a base charge plus a
slab-based per-kg rate above a threshold; COD orders add a surcharge
(flat or percentage) clamped to a configured min/max. Every number is
admin-configured, not hardcoded, and the same `quoteOrder()` function
backs both the pre-booking preview and the actual charge — so the two can
never disagree.

## Assignment

On order creation (or reschedule), each available agent under their active
order cap is scored as `distance × weight + (out-of-zone ? penalty : 0) +
workload × weight`, using haversine distance from the agent's last GPS fix
and a live count of active assignments (never a cached counter). The
lowest score wins. The algorithm sits behind an `AssignmentStrategy`
interface so a smarter implementation — e.g. real routing-API distance —
can replace it without changing the service layer that calls it.

## Failure and reschedule

A failed delivery closes out the current attempt and assignment (marked,
never deleted) and clears the order's current agent, making it eligible
for reassignment. A customer-initiated reschedule references that specific
failed attempt, flips the order `FAILED → CREATED`, and immediately
re-runs auto-assignment as a new attempt. Nothing from the failed attempt
is overwritten — an order that failed and was redelivered three times has
three full attempt/assignment/tracking records, all queryable.

## Security

Passwords are bcrypt-hashed (cost 12); JWT access tokens are short-lived
(15m) with a separate longer-lived refresh token (7d), both HMAC-signed
with independent secrets validated at boot (the app refuses to start with
a missing or weak secret). Authorization is enforced at two levels: role
gating on routes, and row-level ownership checks in services (a customer
only ever sees their own orders; an agent only ever sees orders currently
assigned to them).

## What's deliberately out of scope

No WebSockets (polling is sufficient at this data-change rate), no
microservices (a modular monolith fits the transactional needs better at
this scale), no real payment gateway or SMS/email provider integration
(both are behind swappable interfaces so adding them later is additive,
not a rewrite).
