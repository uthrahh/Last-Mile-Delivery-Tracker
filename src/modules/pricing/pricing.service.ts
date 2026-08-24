import { and, eq, isNull, or, gt } from "drizzle-orm";
import { db } from "../../db/client";
import { rateCards, codRules } from "../../db/schema";
import { UnprocessableStateError } from "../../common/errors/AppError";
import {
  computeFullQuote,
  Dimensions,
  FullQuoteResult,
} from "./pricing.engine";

type OrderType = "B2B" | "B2C";
type PaymentType = "PREPAID" | "COD";

/**
 * Finds the single active, currently-effective rate card for an
 * (orderType, zoneRelation) pair. Throws a clear operational error if an
 * admin hasn't configured one yet, rather than silently defaulting to some
 * hardcoded number — pricing must always be data-driven.
 */
export async function getActiveRateCard(
  orderType: OrderType,
  zoneRelation: "INTRA_ZONE" | "INTER_ZONE"
) {
  const now = new Date();
  const card = await db.query.rateCards.findFirst({
    where: and(
      eq(rateCards.orderType, orderType),
      eq(rateCards.zoneRelation, zoneRelation),
      eq(rateCards.isActive, true)
    ),
    orderBy: (rc, { desc }) => [desc(rc.effectiveFrom)],
  });

  if (!card) {
    throw new UnprocessableStateError(
      `No active rate card configured for ${orderType} / ${zoneRelation}. An admin must create one before orders of this type can be priced.`
    );
  }

  if (card.effectiveTo && card.effectiveTo < now) {
    throw new UnprocessableStateError(
      `The active rate card for ${orderType} / ${zoneRelation} has expired. An admin must configure a replacement.`
    );
  }

  return card;
}

export async function getActiveCodRule() {
  const now = new Date();
  const rule = await db.query.codRules.findFirst({
    where: eq(codRules.isActive, true),
    orderBy: (cr, { desc }) => [desc(cr.effectiveFrom)],
  });
  if (!rule) return null;
  if (rule.effectiveTo && rule.effectiveTo < now) return null;
  return rule;
}

export interface QuoteRequest {
  dimensions: Dimensions;
  actualWeightKg: number;
  pickupZoneId: string;
  dropZoneId: string;
  orderType: OrderType;
  paymentType: PaymentType;
}

export interface Quote extends FullQuoteResult {
  rateCard: Awaited<ReturnType<typeof getActiveRateCard>>;
  codRule: Awaited<ReturnType<typeof getActiveCodRule>>;
}

/**
 * Loads the currently active rate card / cod rule and produces a full quote.
 * This is what /orders/quote and order creation both call — guaranteeing the
 * "show the calculated charge before the customer confirms" preview and the
 * actual charged amount are always computed by the exact same code path.
 */
export async function quoteOrder(request: QuoteRequest): Promise<Quote> {
  const zoneRelation =
    request.pickupZoneId === request.dropZoneId ? "INTRA_ZONE" : "INTER_ZONE";

  const rateCard = await getActiveRateCard(request.orderType, zoneRelation);
  const codRule =
    request.paymentType === "COD" ? await getActiveCodRule() : null;

  const result = computeFullQuote({
    dimensions: request.dimensions,
    actualWeightKg: request.actualWeightKg,
    pickupZoneId: request.pickupZoneId,
    dropZoneId: request.dropZoneId,
    rateCard: {
      baseWeightKg: rateCard.baseWeightKg,
      baseCharge: rateCard.baseCharge,
      additionalWeightStepKg: rateCard.additionalWeightStepKg,
      additionalCharge: rateCard.additionalCharge,
    },
    codRule: codRule
      ? {
          surchargeType: codRule.surchargeType,
          value: codRule.value,
          minCharge: codRule.minCharge,
          maxCharge: codRule.maxCharge,
        }
      : null,
    paymentType: request.paymentType,
  });

  return { ...result, rateCard, codRule };
}
