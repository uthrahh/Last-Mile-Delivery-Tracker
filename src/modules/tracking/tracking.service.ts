import { eq } from "drizzle-orm";
import { db } from "../../db/client";
import { trackingHistory, orders } from "../../db/schema";
import { OrderStatus } from "./statusMachine";
import type { Role } from "../auth/jwt";

export interface RecordTrackingEventInput {
  orderId: string;
  previousStatus: OrderStatus;
  newStatus: OrderStatus;
  actorId: string;
  actorRole: Role;
  reason?: string;
  metadata?: Record<string, unknown>;
  deliveryAttemptId?: string;
  lat?: number;
  lng?: number;
}

/**
 * Appends one immutable row to tracking_history. This function NEVER
 * updates or deletes existing rows — every call is a pure INSERT, which is
 * what makes the resulting timeline trustworthy as an audit trail. Even
 * "non-status-changing" events (like an assignment) are recorded here with
 * previousStatus === newStatus so they show up in the customer-facing
 * timeline.
 */
export async function recordTrackingEvent(input: RecordTrackingEventInput) {
  const [row] = await db
    .insert(trackingHistory)
    .values({
      orderId: input.orderId,
      deliveryAttemptId: input.deliveryAttemptId,
      previousStatus: input.previousStatus,
      newStatus: input.newStatus,
      actorId: input.actorId,
      actorRole: input.actorRole,
      reason: input.reason,
      metadata: input.metadata ?? null,
      lat: input.lat,
      lng: input.lng,
    })
    .returning();
  return row;
}

export async function getOrderTimeline(orderId: string) {
  return db.query.trackingHistory.findMany({
    where: eq(trackingHistory.orderId, orderId),
    orderBy: (t, { asc }) => [asc(t.createdAt)],
  });
}
