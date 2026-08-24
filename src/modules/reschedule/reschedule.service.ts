import { and, eq } from "drizzle-orm";
import { db } from "../../db/client";
import {
  orders,
  reschedules,
  deliveryAttempts,
  customerProfiles,
  assignments,
} from "../../db/schema";
import {
  ForbiddenError,
  NotFoundError,
  UnprocessableStateError,
} from "../../common/errors/AppError";
import { assertValidTransition } from "../tracking/statusMachine";
import { recordTrackingEvent } from "../tracking/tracking.service";
import { autoAssignOrder } from "../assignment/assignment.service";
import { notify } from "../notifications/notifications.service";
import type { AuthUser } from "../../middleware/auth";

/**
 * Customer requests redelivery after a FAILED attempt. This:
 *   1. validates the order is actually FAILED and the caller owns it
 *   2. records a Reschedule row referencing the specific failed attempt
 *      (never overwriting the original attempt's failure record)
 *   3. transitions the order FAILED -> CREATED (re-queued)
 *   4. immediately tries auto-assignment for the new attempt
 *
 * The complete history of the previous attempt (its DeliveryAttempt row,
 * its Assignment row, and every TrackingHistory row) is left untouched —
 * only new rows are added for the next attempt.
 */
export async function requestReschedule(
  orderId: string,
  requestedDate: Date,
  reason: string | undefined,
  actor: AuthUser
) {
  const order = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
  if (!order) throw new NotFoundError("Order");

  if (actor.role === "CUSTOMER") {
    const profile = await db.query.customerProfiles.findFirst({
      where: eq(customerProfiles.userId, actor.id),
    });
    if (!profile || profile.id !== order.customerId) {
      throw new ForbiddenError("You do not have access to this order");
    }
  }

  if (order.status !== "FAILED") {
    throw new UnprocessableStateError(
      "Rescheduling is only available for orders currently in FAILED status"
    );
  }

  if (requestedDate.getTime() < Date.now() - 60_000) {
    throw new UnprocessableStateError("Requested delivery date must be in the future");
  }

  const failedAttempt = await db.query.deliveryAttempts.findFirst({
    where: and(eq(deliveryAttempts.orderId, orderId), eq(deliveryAttempts.status, "FAILED")),
    orderBy: (da, { desc }) => [desc(da.attemptNumber)],
  });
  if (!failedAttempt) {
    throw new UnprocessableStateError(
      "No failed delivery attempt found to reschedule against"
    );
  }

  const existingReschedule = await db.query.reschedules.findFirst({
    where: eq(reschedules.failedAttemptId, failedAttempt.id),
  });
  if (existingReschedule) {
    throw new UnprocessableStateError(
      "A reschedule request already exists for this failed attempt"
    );
  }

  assertValidTransition(order.status as any, "CREATED");

  const [rescheduleRow] = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(reschedules)
      .values({
        orderId,
        failedAttemptId: failedAttempt.id,
        requestedById: actor.id,
        requestedDate,
        reason,
        status: "SCHEDULED",
      })
      .returning();

    await tx
      .update(orders)
      .set({ status: "CREATED", updatedAt: new Date() })
      .where(eq(orders.id, orderId));

    return [created];
  });

  await recordTrackingEvent({
    orderId,
    previousStatus: "FAILED",
    newStatus: "CREATED",
    actorId: actor.id,
    actorRole: actor.role,
    reason: reason ? `Reschedule requested: ${reason}` : "Reschedule requested",
    metadata: { rescheduleId: rescheduleRow.id, requestedDate: requestedDate.toISOString() },
    deliveryAttemptId: failedAttempt.id,
  });

  let newAssignment: { agentId: string } | null = null;
  try {
    const result = await autoAssignOrder(orderId, actor.id, actor.role);
    newAssignment = { agentId: result.agentId };
    await db
      .update(reschedules)
      .set({ newAssignmentId: result.assignmentId })
      .where(eq(reschedules.id, rescheduleRow.id));
  } catch {
    // No agent available right now — order stays CREATED and eligible for
    // manual or later automatic assignment; the reschedule request itself
    // is still valid and recorded.
    newAssignment = null;
  }

  const customerUser = await db.query.customerProfiles.findFirst({
    where: eq(customerProfiles.id, order.customerId),
    with: { user: true },
  });
  if (customerUser) {
    await notify({
      userId: customerUser.user.id,
      orderId,
      type: "RESCHEDULED",
      channel: "IN_APP",
      to: { email: customerUser.user.email, phone: customerUser.user.phone ?? undefined },
      message: `Redelivery for order ${order.orderNumber} has been scheduled for ${requestedDate.toDateString()}.`,
    });
  }

  return { reschedule: rescheduleRow, newAssignment };
}

export async function listReschedulesForOrder(orderId: string) {
  return db.query.reschedules.findMany({
    where: eq(reschedules.orderId, orderId),
    orderBy: (r, { asc }) => [asc(r.createdAt)],
  });
}
