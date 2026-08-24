import { z } from "zod";

export const createOrderSchema = z.object({
  pickupAddress: z.string().min(5).max(500),
  dropAddress: z.string().min(5).max(500),
  pickupPincode: z.string().min(3),
  dropPincode: z.string().min(3),
  lengthCm: z.coerce.number().positive(),
  breadthCm: z.coerce.number().positive(),
  heightCm: z.coerce.number().positive(),
  actualWeightKg: z.coerce.number().positive(),
  orderType: z.enum(["B2B", "B2C"]),
  paymentType: z.enum(["PREPAID", "COD"]),
  // Only used by admins creating an order on a customer's behalf.
  customerId: z.string().uuid().optional(),
  autoAssign: z.boolean().default(true),
});
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const listOrdersQuerySchema = z.object({
  status: z
    .enum([
      "CREATED",
      "PICKED_UP",
      "IN_TRANSIT",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
      "FAILED",
      "CANCELLED",
    ])
    .optional(),
  orderType: z.enum(["B2B", "B2C"]).optional(),
  paymentType: z.enum(["PREPAID", "COD"]).optional(),
  zoneId: z.string().uuid().optional(),
  agentId: z.string().uuid().optional(),
  customerId: z.string().uuid().optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
  sortBy: z.enum(["createdAt", "updatedAt"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;

export const updateStatusSchema = z.object({
  status: z.enum([
    "PICKED_UP",
    "IN_TRANSIT",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "FAILED",
  ]),
  reason: z.string().max(500).optional(),
  failureReason: z.string().max(500).optional(),
  lat: z.coerce.number().optional(),
  lng: z.coerce.number().optional(),
});
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;

export const overrideStatusSchema = z.object({
  status: z.enum([
    "CREATED",
    "PICKED_UP",
    "IN_TRANSIT",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "FAILED",
    "CANCELLED",
  ]),
  reason: z.string().min(3).max(500),
});
export type OverrideStatusInput = z.infer<typeof overrideStatusSchema>;

export const cancelOrderSchema = z.object({
  reason: z.string().min(3).max(500),
});
