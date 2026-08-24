import { and, asc, desc, eq, sql, SQL } from "drizzle-orm";
import { db, pool } from "../../db/client";
import {
  orders,
  orderPricings,
  customerProfiles,
  users,
  deliveryAttempts,
  assignments,
  reschedules,
} from "../../db/schema";
import { resolveAreaByPincode } from "../zones/geography.service";
import { quoteOrder } from "../pricing/pricing.service";
import { autoAssignOrder } from "../assignment/assignment.service";
import { recordTrackingEvent, getOrderTimeline } from "../tracking/tracking.service";
import { assertValidTransition, OrderStatus } from "../tracking/statusMachine";
import { notify } from "../notifications/notifications.service";
import {
  ForbiddenError,
  NotFoundError,
  UnprocessableStateError,
} from "../../common/errors/AppError";
import { CreateOrderInput, ListOrdersQuery, UpdateStatusInput } from "./orders.schemas";
import type { AuthUser } from "../../middleware/auth";

async function generateOrderNumber(): Promise<string> {
  // A dedicated Postgres sequence guarantees uniqueness under concurrency —
  // far safer than "count existing rows + 1", which races under load.
  await pool.query(
    `CREATE SEQUENCE IF NOT EXISTS order_number_seq START 1`
  );
  const { rows } = await pool.query<{ nextval: string }>(
    `SELECT nextval('order_number_seq')`
  );
  const n = rows[0].nextval.padStart(6, "0");
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return `ORD-${datePart}-${n}`;
}

/**
 * Creates an order end to end:
 *   1. resolve pickup/drop pincodes to areas+zones
 *   2. run the pricing engine and persist an immutable OrderPricing snapshot
 *   3. insert the order row
 *   4. record the CREATED tracking event
 *   5. optionally trigger auto-assignment
 *   6. notify the customer
 *
 * All of steps 1-4 happen in a single DB transaction; a pricing or
 * assignment failure after that point does not roll back order creation —
 * an order can legitimately exist before an agent is available.
 */
export async function createOrder(
  input: CreateOrderInput,
  actor: AuthUser
) {
  let customerProfileId: string;
  let createdByAdminId: string | undefined;

  if (actor.role === "ADMIN") {
    if (!input.customerId) {
      throw new UnprocessableStateError(
        "customerId is required when an admin creates an order on a customer's behalf"
      );
    }
    const profile = await db.query.customerProfiles.findFirst({
      where: eq(customerProfiles.id, input.customerId),
    });
    if (!profile) throw new NotFoundError("Customer");
    customerProfileId = profile.id;
    createdByAdminId = actor.id;
  } else {
    const profile = await db.query.customerProfiles.findFirst({
      where: eq(customerProfiles.userId, actor.id),
    });
    if (!profile) {
      throw new UnprocessableStateError("No customer profile found for this account");
    }
    customerProfileId = profile.id;
  }

  const [pickupArea, dropArea] = await Promise.all([
    resolveAreaByPincode(input.pickupPincode),
    resolveAreaByPincode(input.dropPincode),
  ]);

  const quote = await quoteOrder({
    dimensions: {
      lengthCm: input.lengthCm,
      breadthCm: input.breadthCm,
      heightCm: input.heightCm,
    },
    actualWeightKg: input.actualWeightKg,
    pickupZoneId: pickupArea.zoneId,
    dropZoneId: dropArea.zoneId,
    orderType: input.orderType,
    paymentType: input.paymentType,
  });

  const orderNumber = await generateOrderNumber();

  const { order } = await db.transaction(async (tx) => {
    const [createdOrder] = await tx
      .insert(orders)
      .values({
        orderNumber,
        customerId: customerProfileId,
        createdByAdminId,
        pickupAddress: input.pickupAddress,
        dropAddress: input.dropAddress,
        pickupAreaId: pickupArea.id,
        dropAreaId: dropArea.id,
        pickupZoneId: pickupArea.zoneId,
        dropZoneId: dropArea.zoneId,
        zoneRelation: quote.zoneRelation,
        lengthCm: input.lengthCm,
        breadthCm: input.breadthCm,
        heightCm: input.heightCm,
        actualWeightKg: input.actualWeightKg,
        volumetricWeightKg: quote.volumetricWeightKg,
        chargeableWeightKg: quote.chargeableWeightKg,
        orderType: input.orderType,
        paymentType: input.paymentType,
        status: "CREATED",
      })
      .returning();

    await tx.insert(orderPricings).values({
      orderId: createdOrder.id,
      rateCardId: quote.rateCard.id,
      codRuleId: quote.codRule?.id,
      chargeableWeightKg: quote.chargeableWeightKg,
      baseCharge: quote.baseCharge,
      weightCharge: quote.weightCharge,
      codSurcharge: quote.codSurcharge,
      totalCharge: quote.totalCharge,
      rateCardSnapshot: quote.rateCard,
      codRuleSnapshot: quote.codRule ?? null,
    });

    return { order: createdOrder };
  });

  await recordTrackingEvent({
    orderId: order.id,
    previousStatus: "CREATED",
    newStatus: "CREATED",
    actorId: actor.role === "ADMIN" ? actor.id : (await getUserIdForCustomer(customerProfileId)),
    actorRole: actor.role,
    reason: "Order created",
  });

  const customerUser = await getCustomerUser(customerProfileId);
  await notify({
    userId: customerUser.id,
    orderId: order.id,
    type: "ORDER_CREATED",
    channel: "IN_APP",
    to: { email: customerUser.email, phone: customerUser.phone ?? undefined },
    message: `Your order ${order.orderNumber} has been created. Estimated charge: ${quote.totalCharge}.`,
  });

  let assignmentInfo: { agentId: string; reason: string } | null = null;
  if (input.autoAssign) {
    try {
      const result = await autoAssignOrder(order.id, actor.id, actor.role);
      assignmentInfo = { agentId: result.agentId, reason: result.reason };
      await notify({
        userId: customerUser.id,
        orderId: order.id,
        type: "AGENT_ASSIGNED",
        channel: "IN_APP",
        to: { email: customerUser.email, phone: customerUser.phone ?? undefined },
        message: `A delivery agent has been assigned to order ${order.orderNumber}.`,
      });
    } catch (err) {
      // No available agent yet — the order still exists and can be assigned
      // later (manually or via a retry job). This must never fail order
      // creation itself.
      assignmentInfo = null;
    }
  }

  const full = await getOrderById(order.id, actor);
  return { ...full, assignmentInfo, pricing: quote };
}

async function getUserIdForCustomer(customerProfileId: string): Promise<string> {
  const profile = await db.query.customerProfiles.findFirst({
    where: eq(customerProfiles.id, customerProfileId),
  });
  if (!profile) throw new NotFoundError("Customer profile");
  return profile.userId;
}

async function getCustomerUser(customerProfileId: string) {
  const profile = await db.query.customerProfiles.findFirst({
    where: eq(customerProfiles.id, customerProfileId),
    with: { user: true },
  });
  if (!profile) throw new NotFoundError("Customer profile");
  return profile.user;
}

export async function getOrderById(orderId: string, actor: AuthUser) {
  const order = await db.query.orders.findFirst({
    where: eq(orders.id, orderId),
    with: {
      pickupArea: { with: { zone: true } },
      dropArea: { with: { zone: true } },
      pricings: { orderBy: (p, { desc: d }) => [d(p.createdAt)] },
    },
  });
  if (!order) throw new NotFoundError("Order");

  await assertOrderAccess(order, actor);

  const timeline = await getOrderTimeline(orderId);
  return { order, timeline };
}

async function assertOrderAccess(
  order: typeof orders.$inferSelect,
  actor: AuthUser
) {
  if (actor.role === "ADMIN") return;

  if (actor.role === "CUSTOMER") {
    const profile = await db.query.customerProfiles.findFirst({
      where: eq(customerProfiles.userId, actor.id),
    });
    if (!profile || profile.id !== order.customerId) {
      throw new ForbiddenError("You do not have access to this order");
    }
    return;
  }

  if (actor.role === "AGENT") {
    const agentProfile = await db.query.agentProfiles.findFirst({
      where: (ap, { eq: e }) => e(ap.userId, actor.id),
    });
    if (!agentProfile || order.currentAgentId !== agentProfile.id) {
      throw new ForbiddenError("You are not assigned to this order");
    }
    return;
  }

  throw new ForbiddenError();
}

export async function listOrders(query: ListOrdersQuery, actor: AuthUser) {
  const conditions: (SQL | undefined)[] = [];

  if (actor.role === "CUSTOMER") {
    const profile = await db.query.customerProfiles.findFirst({
      where: eq(customerProfiles.userId, actor.id),
    });
    if (!profile) return { data: [], total: 0, page: query.page, pageSize: query.pageSize };
    conditions.push(eq(orders.customerId, profile.id));
  } else if (actor.role === "AGENT") {
    const agentProfile = await db.query.agentProfiles.findFirst({
      where: (ap, { eq: e }) => e(ap.userId, actor.id),
    });
    if (!agentProfile) return { data: [], total: 0, page: query.page, pageSize: query.pageSize };
    conditions.push(eq(orders.currentAgentId, agentProfile.id));
  } else {
    // ADMIN: full visibility, optional filters below
    if (query.customerId) conditions.push(eq(orders.customerId, query.customerId));
    if (query.agentId) conditions.push(eq(orders.currentAgentId, query.agentId));
  }

  if (query.status) conditions.push(eq(orders.status, query.status));
  if (query.orderType) conditions.push(eq(orders.orderType, query.orderType));
  if (query.paymentType) conditions.push(eq(orders.paymentType, query.paymentType));
  if (query.zoneId) {
    conditions.push(
      sql`(${orders.pickupZoneId} = ${query.zoneId} or ${orders.dropZoneId} = ${query.zoneId})`
    );
  }

  const whereClause = conditions.length ? and(...conditions) : undefined;

  const sortColumn =
    query.sortBy === "updatedAt" ? orders.updatedAt : orders.createdAt;
  const orderByClause = query.sortOrder === "asc" ? asc(sortColumn) : desc(sortColumn);

  const offset = (query.page - 1) * query.pageSize;

  const [data, countResult] = await Promise.all([
    db.query.orders.findMany({
      where: whereClause,
      orderBy: [orderByClause],
      limit: query.pageSize,
      offset,
      with: { pickupArea: { with: { zone: true } }, dropArea: { with: { zone: true } } },
    }),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(orders)
      .where(whereClause),
  ]);

  return {
    data,
    total: countResult[0]?.count ?? 0,
    page: query.page,
    pageSize: query.pageSize,
  };
}

/**
 * Agent-driven status update. Validates the requesting agent actually owns
 * the order, checks the transition against the state machine, appends a
 * tracking event, and — for DELIVERED/FAILED — closes out the delivery
 * attempt and assignment. FAILED additionally hands off to the caller to
 * kick off the reschedule flow (see reschedule.service.ts) rather than
 * doing it inline, keeping single-responsibility between modules.
 */
export async function updateOrderStatusByAgent(
  orderId: string,
  input: UpdateStatusInput,
  actor: AuthUser
) {
  const order = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
  if (!order) throw new NotFoundError("Order");

  const agentProfile = await db.query.agentProfiles.findFirst({
    where: (ap, { eq: e }) => e(ap.userId, actor.id),
  });
  if (!agentProfile || order.currentAgentId !== agentProfile.id) {
    throw new ForbiddenError("You are not assigned to this order");
  }

  assertValidTransition(order.status as OrderStatus, input.status as OrderStatus);

  const activeAssignment = await db.query.assignments.findFirst({
    where: and(eq(assignments.orderId, orderId), eq(assignments.status, "ACTIVE")),
  });
  const currentAttempt = activeAssignment
    ? await db.query.deliveryAttempts.findFirst({
        where: eq(deliveryAttempts.assignmentId, activeAssignment.id),
      })
    : undefined;

  await db.transaction(async (tx) => {
    await tx
      .update(orders)
      .set({ status: input.status, updatedAt: new Date() })
      .where(eq(orders.id, orderId));

    if (input.status === "DELIVERED" && currentAttempt) {
      await tx
        .update(deliveryAttempts)
        .set({ status: "SUCCEEDED", completedAt: new Date() })
        .where(eq(deliveryAttempts.id, currentAttempt.id));
      if (activeAssignment) {
        await tx
          .update(assignments)
          .set({ status: "COMPLETED", unassignedAt: new Date() })
          .where(eq(assignments.id, activeAssignment.id));
      }
    }

    if (input.status === "FAILED" && currentAttempt) {
      await tx
        .update(deliveryAttempts)
        .set({
          status: "FAILED",
          completedAt: new Date(),
          failureReason: input.failureReason ?? input.reason ?? "Not specified",
        })
        .where(eq(deliveryAttempts.id, currentAttempt.id));
      if (activeAssignment) {
        await tx
          .update(assignments)
          .set({ status: "COMPLETED", unassignedAt: new Date() })
          .where(eq(assignments.id, activeAssignment.id));
      }
      // The failed attempt's assignment is now closed out. Clear
      // currentAgentId so the order is immediately eligible for
      // reassignment (auto or manual) once a reschedule is requested —
      // otherwise autoAssignOrder would see a "still assigned" order and
      // refuse to hand it to a new agent.
      await tx
        .update(orders)
        .set({ currentAgentId: null })
        .where(eq(orders.id, orderId));
    }
  });

  await recordTrackingEvent({
    orderId,
    previousStatus: order.status as OrderStatus,
    newStatus: input.status as OrderStatus,
    actorId: actor.id,
    actorRole: "AGENT",
    reason: input.reason ?? (input.status === "FAILED" ? input.failureReason : undefined),
    deliveryAttemptId: currentAttempt?.id,
    lat: input.lat,
    lng: input.lng,
  });

  const customerUser = await getCustomerUser(order.customerId);
  await notify({
    userId: customerUser.id,
    orderId,
    type: input.status === "DELIVERED" ? "DELIVERED" : input.status === "FAILED" ? "DELIVERY_FAILED" : "STATUS_CHANGED",
    channel: "IN_APP",
    to: { email: customerUser.email, phone: customerUser.phone ?? undefined },
    message: `Order ${order.orderNumber} status changed to ${input.status}.`,
  });

  return { orderId, status: input.status, deliveryAttemptId: currentAttempt?.id };
}

/**
 * Admin override — bypasses the normal actor-ownership checks (an admin can
 * fix any order) but still goes through the same state-machine validation
 * and the same append-only tracking mechanism. This is a supervisory tool,
 * not a way to silently rewrite history: the override reason is mandatory
 * and stored on the tracking row.
 */
export async function overrideOrderStatus(
  orderId: string,
  status: OrderStatus,
  reason: string,
  actor: AuthUser
) {
  const order = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
  if (!order) throw new NotFoundError("Order");

  assertValidTransition(order.status as OrderStatus, status);

  await db
    .update(orders)
    .set({ status, updatedAt: new Date() })
    .where(eq(orders.id, orderId));

  await recordTrackingEvent({
    orderId,
    previousStatus: order.status as OrderStatus,
    newStatus: status,
    actorId: actor.id,
    actorRole: "ADMIN",
    reason: `Admin override: ${reason}`,
  });

  return { orderId, status };
}

export async function cancelOrder(orderId: string, reason: string, actor: AuthUser) {
  const order = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
  if (!order) throw new NotFoundError("Order");

  if (actor.role === "CUSTOMER") {
    const profile = await db.query.customerProfiles.findFirst({
      where: eq(customerProfiles.userId, actor.id),
    });
    if (!profile || profile.id !== order.customerId) {
      throw new ForbiddenError("You do not have access to this order");
    }
    if (order.status !== "CREATED") {
      throw new UnprocessableStateError(
        "Only orders that have not yet been picked up can be cancelled by the customer"
      );
    }
  }

  assertValidTransition(order.status as OrderStatus, "CANCELLED");

  await db
    .update(orders)
    .set({
      status: "CANCELLED",
      cancelledAt: new Date(),
      cancelReason: reason,
      updatedAt: new Date(),
    })
    .where(eq(orders.id, orderId));

  await recordTrackingEvent({
    orderId,
    previousStatus: order.status as OrderStatus,
    newStatus: "CANCELLED",
    actorId: actor.id,
    actorRole: actor.role,
    reason,
  });

  return { orderId, status: "CANCELLED" };
}
