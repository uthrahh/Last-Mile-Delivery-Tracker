import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../middleware/errorHandler";
import { authenticate, requireRole } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import * as agentsService from "./agents.service";

const router = Router();
router.use(authenticate, requireRole("AGENT"));

router.get(
  "/me",
  asyncHandler(async (req, res) => {
    const profile = await agentsService.getAgentProfileByUserId(req.user!.id);
    res.status(200).json(profile);
  })
);

router.get(
  "/me/orders",
  asyncHandler(async (req, res) => {
    const orders = await agentsService.getAssignedOrders(req.user!.id);
    res.status(200).json({ data: orders });
  })
);

const availabilitySchema = z.object({ isAvailable: z.boolean() });
router.patch(
  "/me/availability",
  validateBody(availabilitySchema),
  asyncHandler(async (req, res) => {
    const updated = await agentsService.updateAvailability(
      req.user!.id,
      req.body.isAvailable
    );
    res.status(200).json(updated);
  })
);

const locationSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});
router.patch(
  "/me/location",
  validateBody(locationSchema),
  asyncHandler(async (req, res) => {
    const updated = await agentsService.updateLocation(
      req.user!.id,
      req.body.lat,
      req.body.lng
    );
    res.status(200).json(updated);
  })
);

export default router;
