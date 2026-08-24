import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateVolumetricWeightKg,
  calculateChargeableWeightKg,
  calculateWeightCharge,
  calculateCodSurcharge,
  determineZoneRelation,
  computeFullQuote,
} from "../pricing.engine";

test("volumetric weight uses the /5000 divisor", () => {
  const kg = calculateVolumetricWeightKg({ lengthCm: 20, breadthCm: 15, heightCm: 10 });
  assert.equal(kg, 0.6); // 20*15*10/5000 = 3000/5000 = 0.6
});

test("chargeable weight is the greater of actual vs volumetric", () => {
  assert.equal(calculateChargeableWeightKg(1, 0.6), 1);
  assert.equal(calculateChargeableWeightKg(0.3, 0.6), 0.6);
});

test("zone relation: same zone is intra, different zones is inter", () => {
  assert.equal(determineZoneRelation("z1", "z1"), "INTRA_ZONE");
  assert.equal(determineZoneRelation("z1", "z2"), "INTER_ZONE");
});

test("weight charge: exactly at base weight incurs no extra charge", () => {
  const result = calculateWeightCharge(0.5, {
    baseWeightKg: 0.5,
    baseCharge: 40,
    additionalWeightStepKg: 0.5,
    additionalCharge: 15,
  });
  assert.equal(result.weightCharge, 0);
  assert.equal(result.subtotal, 40);
});

test("weight charge: partial step beyond base rounds up to a full step", () => {
  // 1.7kg chargeable, 0.5kg base, 0.5kg steps -> extra 1.2kg -> ceil(1.2/0.5)=3 steps
  const result = calculateWeightCharge(1.7, {
    baseWeightKg: 0.5,
    baseCharge: 40,
    additionalWeightStepKg: 0.5,
    additionalCharge: 20,
  });
  assert.equal(result.weightCharge, 60);
  assert.equal(result.subtotal, 100);
});

test("COD surcharge: percentage surcharge respects minCharge floor", () => {
  // 2% of 255 = 5.10, floor is 10 -> clamped to 10
  const surcharge = calculateCodSurcharge(255, {
    surchargeType: "PERCENTAGE",
    value: 2,
    minCharge: 10,
    maxCharge: 100,
  });
  assert.equal(surcharge, 10);
});

test("COD surcharge: percentage surcharge respects maxCharge ceiling", () => {
  // 2% of 10000 = 200, ceiling 100 -> clamped to 100
  const surcharge = calculateCodSurcharge(10000, {
    surchargeType: "PERCENTAGE",
    value: 2,
    minCharge: 10,
    maxCharge: 100,
  });
  assert.equal(surcharge, 100);
});

test("COD surcharge: flat type ignores subtotal entirely", () => {
  const surcharge = calculateCodSurcharge(9999, {
    surchargeType: "FLAT",
    value: 25,
    minCharge: 0,
    maxCharge: null,
  });
  assert.equal(surcharge, 25);
});

test("COD surcharge: prepaid orders never call this (codRule null -> 0)", () => {
  assert.equal(calculateCodSurcharge(500, null), 0);
});

test("full quote: intra-zone B2C prepaid end-to-end matches manual calculation", () => {
  const quote = computeFullQuote({
    dimensions: { lengthCm: 20, breadthCm: 15, heightCm: 10 },
    actualWeightKg: 1,
    pickupZoneId: "z1",
    dropZoneId: "z1",
    rateCard: {
      baseWeightKg: 0.5,
      baseCharge: 40,
      additionalWeightStepKg: 0.5,
      additionalCharge: 15,
    },
    codRule: null,
    paymentType: "PREPAID",
  });

  assert.equal(quote.volumetricWeightKg, 0.6);
  assert.equal(quote.chargeableWeightKg, 1); // max(1, 0.6)
  assert.equal(quote.zoneRelation, "INTRA_ZONE");
  assert.equal(quote.baseCharge, 40);
  assert.equal(quote.weightCharge, 15); // 1 step beyond 0.5kg base
  assert.equal(quote.codSurcharge, 0);
  assert.equal(quote.totalCharge, 55);
});

test("full quote: inter-zone B2B COD end-to-end matches manual calculation", () => {
  const quote = computeFullQuote({
    dimensions: { lengthCm: 40, breadthCm: 30, heightCm: 30 },
    actualWeightKg: 6,
    pickupZoneId: "z1",
    dropZoneId: "z2",
    rateCard: {
      baseWeightKg: 5,
      baseCharge: 180,
      additionalWeightStepKg: 1,
      additionalCharge: 25,
    },
    codRule: { surchargeType: "PERCENTAGE", value: 2, minCharge: 10, maxCharge: 100 },
    paymentType: "COD",
  });

  // volumetric = 40*30*30/5000 = 36000/5000 = 7.2
  assert.equal(quote.volumetricWeightKg, 7.2);
  assert.equal(quote.chargeableWeightKg, 7.2); // max(6, 7.2)
  assert.equal(quote.zoneRelation, "INTER_ZONE");
  assert.equal(quote.baseCharge, 180);
  // extra = 7.2 - 5 = 2.2 -> ceil(2.2/1) = 3 steps * 25 = 75
  assert.equal(quote.weightCharge, 75);
  // subtotal 255, 2% = 5.10 -> clamped to min 10
  assert.equal(quote.codSurcharge, 10);
  assert.equal(quote.totalCharge, 265);
});
