import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "../../db/client";
import {
  agentProfiles,
  assignments,
  deliveryAttempts,
  orders,
  areas,
  users,
} from "../../db/schema";
import {
  defaultAssignmentStrategy,
  CandidateAgent,
  AssignmentTarget,
} from "./assignment.engine";
import {
  ConflictError,
  NotFoundError,
  UnprocessableStateError,
} from "../../common/errors/AppError";
import { recordTrackingEvent } from "../tracking/tracking.service";

/**
 * Loads every agent eligible to be considered for an assignment: active
 * account, marked available, plus their current in-flight order count
 * (workload) computed from ACTIVE assignments — never trusted as a cached
 * counter, always derived live from the assignments table.
 */
async function loadCandidateAgents(): Promise<CandidateAgent[]> {
  const rows = await db
    .select({
      agentId: agentProfiles.id,
      zoneId: agentProfiles.homeZoneId,
      lat: agentProfiles.currentLat,
      lng: agentProfiles.currentLng,
      maxActiveOrders: agentProfiles.maxActiveOrders,
      userIsActive: users.isActive,
      isAvailable: agentProfiles.isAvailable,
      activeOrderCount: sql<number>`(
        select count(*)::int from ${assignments}
        where ${assignments.agentId} = ${agentProfiles.id}
          and ${assignments.status} = 'ACTIVE'
      )`,
    })
    .from(agentProfiles)
    .innerJoin(users, eq(agentProfiles.userId, users.id))
    .where(and(eq(agentProfiles.isAvailable, true), eq(users.isActive, true)));

  return rows.map((r) => ({
    agentId: r.agentId,
    zoneId: r.zoneId,
    lat: r.lat,
    lng: r.lng,
    activeOrderCount: r.activeOrderCount,
    maxActiveOrders: r.maxActiveOrders,
  }));
}

async function buildAssignmentTarget(orderId: string): Promise<{
  target: AssignmentTarget;
  order: typeof orders.$inferSelect;
}> {
  const order = await db.query.orders.findFirst({
    where: eq(orders.id, orderId),
  });
  if (!order) throw new NotFoundError("Order");

  const pickupArea = await db.query.areas.findFirst({
    where: eq(areas.id, order.pickupAreaId),
  });

  return {
    order,
    target: {
      zoneId: order.pickupZoneId,
      lat: pickupArea?.centroidLat ?? null,
      lng: pickupArea?.centroidLng ?? null,
    },
  };
}

export interface AutoAssignResult {
  assignmentId: string;
  agentId: string;
  distanceKm: number | null;
  reason: string;
}

/**
 * Runs the auto-assignment strategy for a single order and, if a suitable
 * agent is found, persists an Assignment + first DeliveryAttempt row and
 * points order.currentAgentId at the chosen agent. Throws
 * UnprocessableStateError if no agent is currently available — the caller
 * (order creation flow, or the admin "trigger auto-assignment" endpoint)
 * decides how to surface that to the user.
 */
export async function autoAssignOrder(
  orderId: string,
  actorId: string,
  actorRole: "CUSTOMER" | "AGENT" | "ADMIN" = "ADMIN"
): Promise<AutoAssignResult> {
  const { order, target } = await buildAssignmentTarget(orderId);

  if (order.currentAgentId) {
    throw new ConflictError("Order already has an active agent assignment");
  }
  if (order.status === "DELIVERED" || order.status === "CANCELLED") {
    throw new UnprocessableStateError(
      `Cannot assign an agent to an order in ${order.status} status`
    );
  }

  const candidates = await loadCandidateAgents();
  const result = defaultAssignmentStrategy.select(target, candidates);

  if (!result.chosen) {
    throw new UnprocessableStateError(
      `Auto-assignment failed: ${result.reason}`
    );
  }

  const attemptNumber = await nextAttemptNumber(orderId);

  const created = await db.transaction(async (tx) => {
    const [assignment] = await tx
      .insert(assignments)
      .values({
        orderId,
        agentId: result.chosen!.agentId,
        method: "AUTO",
        distanceKm: result.chosen!.distanceKm,
        score: result.chosen!.score,
        reason: result.reason,
      })
      .returning();

    await tx.insert(deliveryAttempts).values({
      orderId,
      attemptNumber,
      assignmentId: assignment.id,
      agentId: result.chosen!.agentId,
    });

    await tx
      .update(orders)
      .set({ currentAgentId: result.chosen!.agentId, updatedAt: new Date() })
      .where(eq(orders.id, orderId));

    return assignment;
  });

  await recordTrackingEvent({
    orderId,
    previousStatus: order.status,
    newStatus: order.status, // assignment itself doesn't change delivery status
    actorId,
    actorRole,
    reason: `Auto-assigned to agent (attempt #${attemptNumber}). ${result.reason}`,
    metadata: { assignmentId: created.id, method: "AUTO" },
  });

  return {
    assignmentId: created.id,
    agentId: created.agentId,
    distanceKm: created.distanceKm,
    reason: result.reason,
  };
}

/**
 * Admin-triggered manual override: assign a specific agent regardless of
 * what the auto-strategy would have chosen. Still goes through the same
 * Assignment/DeliveryAttempt bookkeeping so history stays consistent.
 */
export async function manualAssignOrder(
  orderId: string,
  agentId: string,
  assignedByAdminId: string
): Promise<AutoAssignResult> {
  const { order } = await buildAssignmentTarget(orderId);

  if (order.currentAgentId) {
    throw new ConflictError("Order already has an active agent assignment");
  }

  const agent = await db.query.agentProfiles.findFirst({
    where: eq(agentProfiles.id, agentId),
  });
  if (!agent) throw new NotFoundError("Delivery agent");

  const attemptNumber = await nextAttemptNumber(orderId);

  const created = await db.transaction(async (tx) => {
    const [assignment] = await tx
      .insert(assignments)
      .values({
        orderId,
        agentId,
        method: "MANUAL",
        assignedById: assignedByAdminId,
        reason: "Manually assigned by admin",
      })
      .returning();

    await tx.insert(deliveryAttempts).values({
      orderId,
      attemptNumber,
      assignmentId: assignment.id,
      agentId,
    });

    await tx
      .update(orders)
      .set({ currentAgentId: agentId, updatedAt: new Date() })
      .where(eq(orders.id, orderId));

    return assignment;
  });

  await recordTrackingEvent({
    orderId,
    previousStatus: order.status,
    newStatus: order.status,
    actorId: assignedByAdminId,
    actorRole: "ADMIN",
    reason: `Manually assigned to agent (attempt #${attemptNumber}).`,
    metadata: { assignmentId: created.id, method: "MANUAL" },
  });

  return {
    assignmentId: created.id,
    agentId,
    distanceKm: null,
    reason: "Manually assigned by admin",
  };
}

async function nextAttemptNumber(orderId: string): Promise<number> {
  const existing = await db.query.deliveryAttempts.findMany({
    where: eq(deliveryAttempts.orderId, orderId),
  });
  return existing.length + 1;
}

/**
 * Closes out the current active assignment (marks it REASSIGNED) without
 * creating a replacement — used internally by the reschedule flow, which
 * creates the *new* assignment itself once the customer picks a date.
 */
export async function closeActiveAssignment(orderId: string) {
  const active = await db.query.assignments.findFirst({
    where: and(eq(assignments.orderId, orderId), eq(assignments.status, "ACTIVE")),
  });
  if (!active) return;

  await db
    .update(assignments)
    .set({ status: "REASSIGNED", unassignedAt: new Date() })
    .where(eq(assignments.id, active.id));

  await db
    .update(orders)
    .set({ currentAgentId: null, updatedAt: new Date() })
    .where(eq(orders.id, orderId));
}
