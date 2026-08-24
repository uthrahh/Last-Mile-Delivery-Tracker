import { Router } from "express";
import { asyncHandler } from "../../middleware/errorHandler";
import { authenticate, requireRole } from "../../middleware/auth";
import { validateBody, validateQuery, validateParams } from "../../middleware/validate";
import { z } from "zod";
import {
  createOrderSchema,
  listOrdersQuerySchema,
  updateStatusSchema,
  overrideStatusSchema,
  cancelOrderSchema,
} from "./orders.schemas";
import {
  createOrderHandler,
  getOrderHandler,
  listOrdersHandler,
  updateStatusHandler,
  overrideStatusHandler,
  cancelOrderHandler,
  requestRescheduleHandler,
  listReschedulesHandler,
} from "./orders.controller";

const router = Router();
const idParamSchema = z.object({ id: z.string().uuid() });

router.use(authenticate);

// Customers create their own orders; admins may create on a customer's
// behalf by supplying customerId in the body (enforced in the service).
router.post(
  "/",
  requireRole("CUSTOMER", "ADMIN"),
  validateBody(createOrderSchema),
  asyncHandler(createOrderHandler)
);

router.get(
  "/",
  validateQuery(listOrdersQuerySchema),
  asyncHandler(listOrdersHandler)
);

router.get(
  "/:id",
  validateParams(idParamSchema),
  asyncHandler(getOrderHandler)
);

// Agent updates their own delivery progress.
router.patch(
  "/:id/status",
  requireRole("AGENT"),
  validateParams(idParamSchema),
  validateBody(updateStatusSchema),
  asyncHandler(updateStatusHandler)
);

// Admin supervisory override — can force any valid transition with a reason.
router.post(
  "/:id/override-status",
  requireRole("ADMIN"),
  validateParams(idParamSchema),
  validateBody(overrideStatusSchema),
  asyncHandler(overrideStatusHandler)
);

router.post(
  "/:id/cancel",
  requireRole("CUSTOMER", "ADMIN"),
  validateParams(idParamSchema),
  validateBody(cancelOrderSchema),
  asyncHandler(cancelOrderHandler)
);

router.post(
  "/:id/reschedule",
  requireRole("CUSTOMER", "ADMIN"),
  validateParams(idParamSchema),
  asyncHandler(requestRescheduleHandler)
);

router.get(
  "/:id/reschedules",
  validateParams(idParamSchema),
  asyncHandler(listReschedulesHandler)
);

export default router;
