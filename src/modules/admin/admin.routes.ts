import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../middleware/errorHandler";
import { authenticate, requireRole } from "../../middleware/auth";
import { validateBody, validateParams, validateQuery } from "../../middleware/validate";
import * as adminService from "./admin.service";
import * as assignmentService from "../assignment/assignment.service";
import {
  createZoneSchema,
  createAreaSchema,
  createRateCardSchema,
  createCodRuleSchema,
  createStaffUserSchema,
  manualAssignSchema,
} from "./admin.schemas";

const router = Router();
router.use(authenticate, requireRole("ADMIN"));
const idParamSchema = z.object({ id: z.string().uuid() });

// --- Zones & Areas ---

router.post(
  "/zones",
  validateBody(createZoneSchema),
  asyncHandler(async (req, res) => {
    const zone = await adminService.createZone(req.body);
    res.status(201).json(zone);
  })
);

router.get(
  "/zones",
  asyncHandler(async (_req, res) => {
    res.status(200).json({ data: await adminService.listZones() });
  })
);

router.post(
  "/areas",
  validateBody(createAreaSchema),
  asyncHandler(async (req, res) => {
    const area = await adminService.createArea(req.body);
    res.status(201).json(area);
  })
);

router.get(
  "/areas",
  asyncHandler(async (_req, res) => {
    res.status(200).json({ data: await adminService.listAreas() });
  })
);

// --- Rate cards & COD rules ---

router.post(
  "/rate-cards",
  validateBody(createRateCardSchema),
  asyncHandler(async (req, res) => {
    const card = await adminService.createRateCard(req.body);
    res.status(201).json(card);
  })
);

router.get(
  "/rate-cards",
  asyncHandler(async (_req, res) => {
    res.status(200).json({ data: await adminService.listRateCards() });
  })
);

router.post(
  "/cod-rules",
  validateBody(createCodRuleSchema),
  asyncHandler(async (req, res) => {
    const rule = await adminService.createCodRule(req.body);
    res.status(201).json(rule);
  })
);

router.get(
  "/cod-rules",
  asyncHandler(async (_req, res) => {
    res.status(200).json({ data: await adminService.listCodRules() });
  })
);

// --- Users ---

router.post(
  "/users",
  validateBody(createStaffUserSchema),
  asyncHandler(async (req, res) => {
    const user = await adminService.createStaffUser(req.body);
    res.status(201).json(user);
  })
);

const listUsersQuerySchema = z.object({
  role: z.enum(["CUSTOMER", "AGENT", "ADMIN"]).optional(),
});
router.get(
  "/users",
  validateQuery(listUsersQuerySchema),
  asyncHandler(async (req, res) => {
    const data = await adminService.listUsers((req.query as any).role);
    res.status(200).json({ data });
  })
);

const setActiveSchema = z.object({ isActive: z.boolean() });
router.patch(
  "/users/:id/active",
  validateParams(idParamSchema),
  validateBody(setActiveSchema),
  asyncHandler(async (req, res) => {
    const user = await adminService.setUserActive(req.params.id, req.body.isActive);
    res.status(200).json(user);
  })
);

// --- Agent monitoring ---

router.get(
  "/agents",
  asyncHandler(async (_req, res) => {
    res.status(200).json({ data: await adminService.listAgentsWithWorkload() });
  })
);

// --- Assignment control ---

router.post(
  "/orders/:id/assign",
  validateParams(idParamSchema),
  asyncHandler(async (req, res) => {
    const result = await assignmentService.autoAssignOrder(
      req.params.id,
      req.user!.id,
      req.user!.role
    );
    res.status(200).json(result);
  })
);

router.post(
  "/orders/:id/assign-manual",
  validateParams(idParamSchema),
  validateBody(manualAssignSchema),
  asyncHandler(async (req, res) => {
    const result = await assignmentService.manualAssignOrder(
      req.params.id,
      req.body.agentId,
      req.user!.id
    );
    res.status(200).json(result);
  })
);

export default router;
