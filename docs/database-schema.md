# Database Schema

PostgreSQL 16, managed with Drizzle ORM. Schema source of truth is
`src/db/schema/*.ts`; the generated, checked-in SQL migration is
`src/db/migrations/0000_faithful_joseph.sql`. This document explains the
*why* behind each table — the source files have the *what* in inline
comments.

## Entity overview

```
users ──┬── customer_profiles ──── orders ──┬── order_pricings (audit snapshot)
        │                                    ├── assignments ──── delivery_attempts
        └── agent_profiles ─┘                ├── tracking_history (append-only)
                                              ├── reschedules
                                              └── notifications

zones ──── areas (pincode → zone lookup)
rate_cards, cod_rules (admin-configured pricing inputs)
```

## Identity & roles

**`users`** — one row per human, regardless of role (`CUSTOMER` / `AGENT` /
`ADMIN`). Password is bcrypt-hashed (`password_hash`), never plaintext.
`is_active` is a soft-disable flag used instead of deleting accounts, since
an agent/customer with order history can never be safely hard-deleted.

**`customer_profiles`** / **`agent_profiles`** — role-specific data lives in
separate 1:1 tables rather than bolting nullable columns onto `users`. This
keeps `users` role-agnostic and makes it trivial to add a fourth role later
without touching existing tables. `agent_profiles` carries operational
state: `is_available`, `current_lat/lng`, `max_active_orders` — everything
the assignment engine needs to read live.

## Geography

**`zones`** / **`areas`** — `areas.pincode` is unique and is the only lookup
key the rest of the system uses (`geography.service.resolveAreaByPincode`).
Every area belongs to exactly one zone. `centroid_lat/lng` on `areas` gives
the assignment engine a location to measure distance against even when
there's no order-level GPS coordinate — documented as a deliberate proxy in
`assignment.engine.ts`, not a hidden assumption.

## Pricing configuration

**`rate_cards`** — one row per (`order_type` × `zone_relation`) pricing
curve, e.g. "B2C Intra-zone Standard". Multiple historical rows can exist
for the same combination; only one should have `is_active = true` at a time
(enforced in `admin.service.createRateCard`, which atomically deactivates
the previous active card in the same transaction that inserts the new one —
not a DB constraint, because the old row must remain queryable forever for
audit purposes).

**`cod_rules`** — same versioning pattern as rate cards, but there's a
single global active COD rule rather than one per order-type combination
(reflects how COD surcharges are typically operator-wide, not
service-tier-specific — see `docs/pricing-engine.md` if this needs to
change).

Both tables are optional-FK targets from `order_pricings` (below) rather
than something orders reference directly — orders never point at "the
current rate card," they point at whatever rate card was active *when they
were priced*.

## Orders & the audit snapshot

**`orders`** — the transactional core. Notably:
- `zone_relation`, `volumetric_weight_kg`, `chargeable_weight_kg` are
  **computed once at creation and stored**, not derived on every read. This
  is deliberate: if an admin later reclassifies a zone, historical orders
  must not silently reinterpret their own pricing basis.
- `current_agent_id` is a denormalized pointer for fast "who has this
  parcel right now" lookups. It is **not** the authoritative assignment
  history — that's `assignments`. It's cleared (`NULL`) whenever an
  assignment closes out (delivered, failed, or reassigned) so the order is
  never stuck looking "claimed" by an agent who's done with it.

**`order_pricings`** — this is the audit guarantee the assignment brief
asks for explicitly: *"Pricing information used for an order should remain
auditable even if an administrator later changes the rate card."*
Achieved by:
1. Storing the numeric breakdown (`base_charge`, `weight_charge`,
   `cod_surcharge`, `total_charge`) as plain columns for fast querying, **and**
2. Storing a full JSONB snapshot of the exact rate card / COD rule row used
   (`rate_card_snapshot`, `cod_rule_snapshot`) so the breakdown is
   reconstructable in full even after the referenced `rate_cards`/`cod_rules`
   row is edited or deactivated.

`is_current` exists for the (currently unused but schema-supported) case of
an admin correction: a correction inserts a *new* pricing row and flips the
old one to `is_current = false`, rather than editing the original — the
original charge a customer was actually shown is never rewritten.

## Assignment & delivery execution

**`assignments`** — one row per agent↔order linkage attempt.
`status ∈ {ACTIVE, REASSIGNED, COMPLETED, CANCELLED}`. A failed delivery
does **not** reuse this row for the next attempt — it's marked `COMPLETED`
(or `REASSIGNED` if closed without a terminal delivery attempt outcome) and
a brand-new row is inserted for the next attempt. `method` (`AUTO`/`MANUAL`)
and `assigned_by_id` (nullable, populated for manual assignments) give a
complete "who assigned this and how" trail. `distance_km`/`score`/`reason`
capture the assignment engine's reasoning at the moment of decision, useful
both for customer-facing "why this agent" context and for improving the
algorithm later.

**`delivery_attempts`** — one row per physical attempt.
`(order_id, attempt_number)` is unique, so "attempt 2" is a real, distinct,
queryable row — never an overwrite of attempt 1. `assignment_id` is a 1:1
FK (each assignment corresponds to exactly one delivery attempt), keeping
"who was assigned" and "what happened when they tried to deliver" as
clearly separated concerns that happen to be linked 1:1 in the current
model.

**`tracking_history`** — append-only. See `docs/architecture.md#status-transitions--the-append-only-ledger`
for the enforcement mechanism. Every row captures `previous_status →
new_status`, the actor and their role (so a customer can tell "the agent
marked this delivered" vs. "an admin overrode this"), and an optional
`lat/lng` for field-reported events. `metadata` (JSONB) carries structured
extras (e.g. `{ assignmentId, method: "AUTO" }`) without needing a new
column per event type.

**`reschedules`** — deliberately distinct from `tracking_history` because it
carries *scheduling intent* (`requested_date`), not just a status change.
`failed_attempt_id` is unique, preventing two simultaneous reschedule
requests against the same failure. `new_assignment_id` links forward to
whatever assignment resulted from the reschedule, once one exists.

## Notifications

**`notifications`** — every notification is persisted with a real lifecycle
(`PENDING → SENT` or `PENDING → FAILED`, with `error` populated on
failure) *before* attempting delivery through the provider abstraction, so
a failed console/email/SMS send is itself an auditable, queryable event
rather than a silent no-op. See
`src/modules/notifications/notifications.service.ts`.

## Indexes & constraints

Every FK relationship has a corresponding index (Drizzle generates these
inline in the migration). Additional indexes worth calling out:
- `orders.status`, `orders.current_agent_id` — the two highest-frequency
  filter columns for the admin order list and the agent's "my orders" view.
- `tracking_history(order_id, created_at)` — composite index supporting the
  timeline query's `WHERE order_id = ? ORDER BY created_at ASC` pattern
  directly.
- `assignments(order_id, agent_id, status)` are all indexed individually to
  support the workload-count subquery (`COUNT(*) WHERE agent_id = ? AND
  status = 'ACTIVE'`) the assignment engine runs on every auto-assignment.
- Uniqueness: `users.email`, `areas.pincode`, `zones.name`, `zones.code`,
  `orders.order_number`, `(delivery_attempts.order_id, attempt_number)`,
  `reschedules.failed_attempt_id`.

## Order numbers

`orders.order_number` (e.g. `ORD-20260823-000001`) is generated from a
dedicated Postgres sequence (`order_number_seq`), not a `COUNT(*) + 1`
query — the latter races under concurrent order creation and can produce
duplicates or gaps under load; a sequence is atomic by construction. See
`orders.service.generateOrderNumber`.
