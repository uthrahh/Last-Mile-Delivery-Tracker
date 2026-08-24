import { z } from "zod";

export const quoteRequestSchema = z.object({
  pickupPincode: z.string().min(3),
  dropPincode: z.string().min(3),
  lengthCm: z.coerce.number().positive(),
  breadthCm: z.coerce.number().positive(),
  heightCm: z.coerce.number().positive(),
  actualWeightKg: z.coerce.number().positive(),
  orderType: z.enum(["B2B", "B2C"]),
  paymentType: z.enum(["PREPAID", "COD"]),
});
export type QuoteRequestInput = z.infer<typeof quoteRequestSchema>;
