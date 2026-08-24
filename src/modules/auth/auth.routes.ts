import { Router } from "express";
import { asyncHandler } from "../../middleware/errorHandler";
import { authenticate } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import {
  registerCustomerSchema,
  loginSchema,
  refreshSchema,
} from "./auth.schemas";
import {
  registerCustomerHandler,
  loginHandler,
  refreshHandler,
  meHandler,
} from "./auth.controller";

const router = Router();

// Public: only customers self-register. Agents and admins are provisioned
// by an existing admin (see /admin/users) since granting delivery or
// operational access shouldn't be self-serve.
router.post(
  "/register",
  validateBody(registerCustomerSchema),
  asyncHandler(registerCustomerHandler)
);

router.post("/login", validateBody(loginSchema), asyncHandler(loginHandler));

router.post(
  "/refresh",
  validateBody(refreshSchema),
  asyncHandler(refreshHandler)
);

router.get("/me", authenticate, asyncHandler(meHandler));

export default router;
