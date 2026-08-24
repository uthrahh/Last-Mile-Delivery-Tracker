import { z } from "zod";

export const createZoneSchema = z.object({
  name: z.string().min(2).max(100),
  code: z.string().min(2).max(20),
});

export const createAreaSchema = z.object({
  name: z.string().min(2).max(150),
  pincode: z.string().min(3).max(15),
  zoneId: z.string().uuid(),
  centroidLat: z.coerce.number().min(-90).max(90).optional(),
  centroidLng: z.coerce.number().min(-180).max(180).optional(),
});

export const createRateCardSchema = z.object({
  name: z.string().min(3).max(150),
  orderType: z.enum(["B2B", "B2C"]),
  zoneRelation: z.enum(["INTRA_ZONE", "INTER_ZONE"]),
  baseWeightKg: z.coerce.number().positive(),
  baseCharge: z.coerce.number().nonnegative(),
  additionalWeightStepKg: z.coerce.number().positive(),
  additionalCharge: z.coerce.number().nonnegative(),
  effectiveFrom: z.coerce.date().optional(),
  effectiveTo: z.coerce.date().optional(),
});

export const createCodRuleSchema = z.object({
  name: z.string().min(3).max(150),
  surchargeType: z.enum(["FLAT", "PERCENTAGE"]),
  value: z.coerce.number().nonnegative(),
  minCharge: z.coerce.number().nonnegative().default(0),
  maxCharge: z.coerce.number().nonnegative().optional(),
});

export const createStaffUserSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(["AGENT", "ADMIN"]),
  phone: z.string().min(7).max(20).optional(),
  homeZoneId: z.string().uuid().optional(),
});

export const manualAssignSchema = z.object({
  agentId: z.string().uuid(),
});
