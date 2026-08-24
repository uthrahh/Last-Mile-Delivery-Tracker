# Pricing Engine

Source: `src/modules/pricing/pricing.engine.ts` (pure calculation, unit
tested in `__tests__/pricing.engine.test.ts`) + `pricing.service.ts` (loads
live rate cards/COD rules from the database and calls into the engine).

**Nothing in this file is hardcoded.** Every number that affects a charge —
base weight threshold, base charge, weight-step size, per-step charge, COD
percentage/flat amount, min/max COD clamps — comes from a `rate_cards` or
`cod_rules` row an admin configured through `/api/v1/admin/rate-cards` or
`/api/v1/admin/cod-rules`. If no active rate card exists for a given
(`order_type`, `zone_relation`) pair, order creation and quoting both fail
loudly with a clear `422` rather than falling back to a guessed number.

## Step 1: Volumetric weight

```
volumetricWeightKg = (lengthCm × breadthCm × heightCm) / 5000
```

5000 is the standard courier-industry volumetric divisor for centimeters →
kilograms. Rounded to 3 decimal places.

## Step 2: Chargeable weight

```
chargeableWeightKg = max(actualWeightKg, volumetricWeightKg)
```

Couriers always bill for whichever weight "costs more to move" — a large,
light package (e.g. a lampshade) is billed by volume; a small, dense
package (e.g. a bag of tools) is billed by actual weight.

## Step 3: Zone relation

```
zoneRelation = (pickupZoneId === dropZoneId) ? INTRA_ZONE : INTER_ZONE
```

Determined by resolving both pincodes to their `areas` row and comparing
`zone_id` — never guessed from the address text.

## Step 4: Rate card selection

The engine loads the single active rate card matching
`(orderType, zoneRelation)` — one of four combinations:
`B2B×INTRA`, `B2B×INTER`, `B2C×INTRA`, `B2C×INTER`.

## Step 5: Weight-based (slab) pricing

A rate card defines:
- `baseWeightKg` — weight included in the base charge
- `baseCharge` — flat charge covering up to `baseWeightKg`
- `additionalWeightStepKg` — size of each additional slab
- `additionalCharge` — charge per additional slab

```
extraWeight = max(0, chargeableWeightKg − baseWeightKg)
steps       = extraWeight === 0 ? 0 : ceil(extraWeight / additionalWeightStepKg)
weightCharge = steps × additionalCharge
subtotal     = baseCharge + weightCharge
```

Partial slabs round **up** to a full slab — this matches how every major
courier actually bills (you can't buy 0.3 of a weight slab).

## Step 6: COD surcharge (COD orders only)

A COD rule defines `surchargeType` (`FLAT` or `PERCENTAGE`), `value`,
`minCharge`, and an optional `maxCharge`.

```
raw = surchargeType === FLAT ? value : (subtotal × value) / 100
codSurcharge = clamp(raw, minCharge, maxCharge ?? +Infinity)
```

Prepaid orders skip this step entirely — `codSurcharge = 0`, unconditionally,
never computed against a rule.

## Step 7: Total

```
totalCharge = subtotal + codSurcharge
```

## Worked examples (verified against the running API, not just unit tests)

### Example A — B2C, intra-zone, prepaid

Seed rate card: `baseWeightKg=0.5, baseCharge=₹40, step=0.5kg, additionalCharge=₹15`

Input: 20×15×10cm box, 1kg actual, pickup & drop both in North Chennai.

```
volumetricWeightKg = 20×15×10/5000 = 3000/5000 = 0.6
chargeableWeightKg = max(1, 0.6) = 1
extraWeight = 1 − 0.5 = 0.5 → steps = ceil(0.5/0.5) = 1
weightCharge = 1 × 15 = 15
baseCharge = 40
codSurcharge = 0 (prepaid)
totalCharge = 40 + 15 + 0 = ₹55
```
Confirmed via `POST /api/v1/pricing/quote` → `{"totalCharge": 55, ...}`. ✅

### Example B — B2B, inter-zone, COD

Seed rate card: `baseWeightKg=5, baseCharge=₹180, step=1kg, additionalCharge=₹25`
Seed COD rule: `PERCENTAGE, value=2, minCharge=₹10, maxCharge=₹100`

Input: 40×30×30cm box, 6kg actual, pickup in North Chennai, drop in South Chennai.

```
volumetricWeightKg = 40×30×30/5000 = 36000/5000 = 7.2
chargeableWeightKg = max(6, 7.2) = 7.2
extraWeight = 7.2 − 5 = 2.2 → steps = ceil(2.2/1) = 3
weightCharge = 3 × 25 = 75
baseCharge = 180
subtotal = 255
rawCod = 255 × 2 / 100 = 5.10 → clamped to minCharge=10
codSurcharge = 10
totalCharge = 180 + 75 + 10 = ₹265
```
Confirmed via `POST /api/v1/pricing/quote` → `{"totalCharge": 265, ...}`. ✅

### Example C — rate card versioning doesn't touch past orders

An admin creates a new "B2C Intra-zone Promo" rate card
(`baseCharge=₹35`, same step/additionalCharge). `admin.service.createRateCard`
atomically deactivates the old card and activates the new one. Re-quoting
Example A afterward returns `₹50` (35 + 15) using the new card — but the
`order_pricings` row created for the original order in Example A still shows
`totalCharge: 55` and a full `rateCardSnapshot` of the *old* card, because
`order_pricings` is written once, at order-creation time, and never updated.
Confirmed by direct testing: re-running the Example A quote after the new
card was activated returned `₹50`, while the original order's stored
pricing snapshot was unaffected.

## Where to look in code

| Concept | File |
|---|---|
| Pure math | `src/modules/pricing/pricing.engine.ts` |
| DB-aware quoting | `src/modules/pricing/pricing.service.ts` |
| Preview endpoint | `src/modules/pricing/pricing.controller.ts` (`POST /pricing/quote`) |
| Order-creation charge | `src/modules/orders/orders.service.ts` (`createOrder`, calls the same `quoteOrder()`) |
| Immutable snapshot | `order_pricings` table, see `docs/database-schema.md` |
| Admin rate-card CRUD | `src/modules/admin/admin.service.ts` |
| Unit tests | `src/modules/pricing/__tests__/pricing.engine.test.ts` |
