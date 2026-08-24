import { Request, Response } from "express";
import { resolveAreaByPincode } from "../zones/geography.service";
import { quoteOrder } from "./pricing.service";

/**
 * Public-facing (authenticated) quote preview. This lets a customer or
 * admin see the exact charge BEFORE an order is created, using the same
 * pricing engine that will later run at order-creation time — so the quote
 * shown here and the amount actually charged can never drift apart.
 */
export async function getQuoteHandler(req: Request, res: Response) {
  const input = req.body as {
    pickupPincode: string;
    dropPincode: string;
    lengthCm: number;
    breadthCm: number;
    heightCm: number;
    actualWeightKg: number;
    orderType: "B2B" | "B2C";
    paymentType: "PREPAID" | "COD";
  };

  const [pickupArea, dropArea] = await Promise.all([
    resolveAreaByPincode(input.pickupPincode),
    resolveAreaByPincode(input.dropPincode),
  ]);

  const quote = await quoteOrder({
    dimensions: {
      lengthCm: input.lengthCm,
      breadthCm: input.breadthCm,
      heightCm: input.heightCm,
    },
    actualWeightKg: input.actualWeightKg,
    pickupZoneId: pickupArea.zoneId,
    dropZoneId: dropArea.zoneId,
    orderType: input.orderType,
    paymentType: input.paymentType,
  });

  res.status(200).json({
    pickup: { area: pickupArea.name, zone: pickupArea.zone.name },
    drop: { area: dropArea.name, zone: dropArea.zone.name },
    volumetricWeightKg: quote.volumetricWeightKg,
    chargeableWeightKg: quote.chargeableWeightKg,
    zoneRelation: quote.zoneRelation,
    breakdown: {
      baseCharge: quote.baseCharge,
      weightCharge: quote.weightCharge,
      codSurcharge: quote.codSurcharge,
    },
    totalCharge: quote.totalCharge,
    rateCardName: quote.rateCard.name,
  });
}
