import { Router } from "express";
import { asyncHandler } from "../../middleware/errorHandler";
import { authenticate, requireRole } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import { quoteRequestSchema } from "./pricing.schemas";
import { getQuoteHandler } from "./pricing.controller";

const router = Router();

// Customers and admins both need this to preview a charge before an order
// is confirmed. Agents have no reason to price orders.
router.post(
  "/quote",
  authenticate,
  requireRole("CUSTOMER", "ADMIN"),
  validateBody(quoteRequestSchema),
  asyncHandler(getQuoteHandler)
);

export default router;
