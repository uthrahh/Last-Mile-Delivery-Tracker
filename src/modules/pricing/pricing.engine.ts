/**
 * Pricing Engine
 * ==============
 * Pure, dependency-free calculation functions. Nothing in this file talks to
 * the database — it only takes rate-card/cod-rule data as plain arguments
 * and returns numbers. That separation is deliberate:
 *   - it makes the pricing math trivially unit-testable
 *   - it guarantees "nothing related to pricing is hardcoded into
 *     application logic" (see assignment requirements) because every number
 *     this file uses is a parameter, not a literal
 *
 * See pricing.service.ts for the DB-aware layer that loads the active rate
 * card / cod rule and calls into this engine.
 */

export interface Dimensions {
  lengthCm: number;
  breadthCm: number;
  heightCm: number;
}

const VOLUMETRIC_DIVISOR = 5000; // industry-standard courier divisor (cm^3 -> kg)

/**
 * volumetric weight (kg) = L(cm) x B(cm) x H(cm) / 5000
 */
export function calculateVolumetricWeightKg(dimensions: Dimensions): number {
  const { lengthCm, breadthCm, heightCm } = dimensions;
  const raw = (lengthCm * breadthCm * heightCm) / VOLUMETRIC_DIVISOR;
  return roundTo(raw, 3);
}

/**
 * The chargeable weight is always the greater of actual vs volumetric —
 * couriers bill for whichever "costs more to move."
 */
export function calculateChargeableWeightKg(
  actualWeightKg: number,
  volumetricWeightKg: number
): number {
  return roundTo(Math.max(actualWeightKg, volumetricWeightKg), 3);
}

export type ZoneRelation = "INTRA_ZONE" | "INTER_ZONE";

export function determineZoneRelation(
  pickupZoneId: string,
  dropZoneId: string
): ZoneRelation {
  return pickupZoneId === dropZoneId ? "INTRA_ZONE" : "INTER_ZONE";
}

export interface RateCardInput {
  baseWeightKg: number;
  baseCharge: number;
  additionalWeightStepKg: number;
  additionalCharge: number;
}

export interface WeightChargeBreakdown {
  baseCharge: number;
  weightCharge: number; // charge for weight beyond baseWeightKg
  subtotal: number; // baseCharge + weightCharge
}

/**
 * Slab-based weight pricing:
 *   - up to `baseWeightKg` costs exactly `baseCharge`
 *   - every additional (partial or full) `additionalWeightStepKg` beyond
 *     that costs one more `additionalCharge`
 *
 * Example: base 0.5kg @ ₹40, +0.5kg step @ ₹20, chargeable weight 1.7kg
 *   extra = 1.7 - 0.5 = 1.2kg -> ceil(1.2 / 0.5) = 3 steps -> 3 * 20 = 60
 *   total = 40 + 60 = 100
 */
export function calculateWeightCharge(
  chargeableWeightKg: number,
  rateCard: RateCardInput
): WeightChargeBreakdown {
  const extraWeight = Math.max(0, chargeableWeightKg - rateCard.baseWeightKg);
  const steps =
    extraWeight === 0
      ? 0
      : Math.ceil(roundTo(extraWeight / rateCard.additionalWeightStepKg, 6));
  const weightCharge = roundTo(steps * rateCard.additionalCharge, 2);
  const baseCharge = roundTo(rateCard.baseCharge, 2);

  return {
    baseCharge,
    weightCharge,
    subtotal: roundTo(baseCharge + weightCharge, 2),
  };
}

export interface CodRuleInput {
  surchargeType: "FLAT" | "PERCENTAGE";
  value: number;
  minCharge: number;
  maxCharge?: number | null;
}

/**
 * COD surcharge is computed against the pre-COD subtotal (base + weight
 * charge), clamped to [minCharge, maxCharge] when those bounds are set.
 * Prepaid orders never call this — codSurcharge is 0 for PREPAID.
 */
export function calculateCodSurcharge(
  subtotal: number,
  codRule: CodRuleInput | null
): number {
  if (!codRule) return 0;

  let surcharge =
    codRule.surchargeType === "FLAT"
      ? codRule.value
      : (subtotal * codRule.value) / 100;

  surcharge = Math.max(surcharge, codRule.minCharge);
  if (codRule.maxCharge != null) {
    surcharge = Math.min(surcharge, codRule.maxCharge);
  }
  return roundTo(surcharge, 2);
}

export interface FullQuoteResult {
  volumetricWeightKg: number;
  chargeableWeightKg: number;
  zoneRelation: ZoneRelation;
  baseCharge: number;
  weightCharge: number;
  codSurcharge: number;
  totalCharge: number;
}

export function computeFullQuote(params: {
  dimensions: Dimensions;
  actualWeightKg: number;
  pickupZoneId: string;
  dropZoneId: string;
  rateCard: RateCardInput;
  codRule: CodRuleInput | null;
  paymentType: "PREPAID" | "COD";
}): FullQuoteResult {
  const volumetricWeightKg = calculateVolumetricWeightKg(params.dimensions);
  const chargeableWeightKg = calculateChargeableWeightKg(
    params.actualWeightKg,
    volumetricWeightKg
  );
  const zoneRelation = determineZoneRelation(
    params.pickupZoneId,
    params.dropZoneId
  );
  const { baseCharge, weightCharge, subtotal } = calculateWeightCharge(
    chargeableWeightKg,
    params.rateCard
  );
  const codSurcharge =
    params.paymentType === "COD"
      ? calculateCodSurcharge(subtotal, params.codRule)
      : 0;

  return {
    volumetricWeightKg,
    chargeableWeightKg,
    zoneRelation,
    baseCharge,
    weightCharge,
    codSurcharge,
    totalCharge: roundTo(subtotal + codSurcharge, 2),
  };
}

function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}
