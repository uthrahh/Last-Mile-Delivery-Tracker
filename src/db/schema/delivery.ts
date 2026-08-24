import {
  pgTable,
  uuid,
  text,
  timestamp,
  real,
  integer,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import {
  assignmentStatusEnum,
  assignmentMethodEnum,
  deliveryAttemptStatusEnum,
  orderStatusEnum,
  roleEnum,
  rescheduleStatusEnum,
  notificationTypeEnum,
  notificationChannelEnum,
  notificationStatusEnum,
} from "./enums";
import { orders } from "./orders";
import { agentProfiles, users } from "./identity";

// One row per agent<->order linkage. A failed delivery never mutates this
// row into "reassigned" silently and reuses it — it is marked REASSIGNED and
// a brand-new Assignment row is created for the next attempt. This keeps the
// full chain of "who was responsible for this parcel, and when" intact.
export const assignments = pgTable(
  "assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => agentProfiles.id),

    status: assignmentStatusEnum("status").notNull().default("ACTIVE"),
    method: assignmentMethodEnum("method").notNull(),
    assignedById: uuid("assigned_by_id").references(() => users.id),

    distanceKm: real("distance_km"),
    score: real("score"),
    reason: text("reason"),

    assignedAt: timestamp("assigned_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    unassignedAt: timestamp("unassigned_at", { withTimezone: true }),
  },
  (table) => ({
    orderIdx: index("assignments_order_idx").on(table.orderId),
    agentIdx: index("assignments_agent_idx").on(table.agentId),
    statusIdx: index("assignments_status_idx").on(table.status),
  })
);

// One row per physical delivery attempt. attemptNumber increases per order
// so "attempt 2" after a failure is a genuinely new row, not an overwrite.
export const deliveryAttempts = pgTable(
  "delivery_attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    attemptNumber: integer("attempt_number").notNull(),

    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => assignments.id),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => agentProfiles.id),

    status: deliveryAttemptStatusEnum("status")
      .notNull()
      .default("IN_PROGRESS"),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    failureReason: text("failure_reason"),
    failureNotes: text("failure_notes"),
  },
  (table) => ({
    orderIdx: index("delivery_attempts_order_idx").on(table.orderId),
    assignmentIdx: uniqueIndex("delivery_attempts_assignment_idx").on(
      table.assignmentId
    ),
    orderAttemptIdx: uniqueIndex("delivery_attempts_order_attempt_idx").on(
      table.orderId,
      table.attemptNumber
    ),
  })
);

// Append-only ledger. Application code must only INSERT here, never
// UPDATE/DELETE — this is the audit trail surfaced to customers and support.
export const trackingHistory = pgTable(
  "tracking_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    deliveryAttemptId: uuid("delivery_attempt_id").references(
      () => deliveryAttempts.id
    ),

    previousStatus: orderStatusEnum("previous_status"),
    newStatus: orderStatusEnum("new_status").notNull(),

    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id),
    actorRole: roleEnum("actor_role").notNull(),

    reason: text("reason"),
    metadata: jsonb("metadata"),

    lat: real("lat"),
    lng: real("lng"),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    orderCreatedIdx: index("tracking_history_order_created_idx").on(
      table.orderId,
      table.createdAt
    ),
  })
);

export const reschedules = pgTable(
  "reschedules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    failedAttemptId: uuid("failed_attempt_id")
      .notNull()
      .references(() => deliveryAttempts.id),

    requestedById: uuid("requested_by_id")
      .notNull()
      .references(() => users.id),

    requestedDate: timestamp("requested_date", { withTimezone: true }).notNull(),
    reason: text("reason"),
    status: rescheduleStatusEnum("status").notNull().default("PENDING"),

    newAssignmentId: uuid("new_assignment_id"),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    orderIdx: index("reschedules_order_idx").on(table.orderId),
    failedAttemptIdx: uniqueIndex("reschedules_failed_attempt_idx").on(
      table.failedAttemptId
    ),
  })
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    orderId: uuid("order_id").references(() => orders.id),

    type: notificationTypeEnum("type").notNull(),
    channel: notificationChannelEnum("channel").notNull(),
    message: text("message").notNull(),

    status: notificationStatusEnum("status").notNull().default("PENDING"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    error: text("error"),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    userIdx: index("notifications_user_idx").on(table.userId),
    orderIdx: index("notifications_order_idx").on(table.orderId),
  })
);

export const assignmentsRelations = relations(assignments, ({ one }) => ({
  order: one(orders, { fields: [assignments.orderId], references: [orders.id] }),
  agent: one(agentProfiles, {
    fields: [assignments.agentId],
    references: [agentProfiles.id],
  }),
  deliveryAttempt: one(deliveryAttempts, {
    fields: [assignments.id],
    references: [deliveryAttempts.assignmentId],
  }),
}));

export const deliveryAttemptsRelations = relations(
  deliveryAttempts,
  ({ one }) => ({
    order: one(orders, {
      fields: [deliveryAttempts.orderId],
      references: [orders.id],
    }),
    assignment: one(assignments, {
      fields: [deliveryAttempts.assignmentId],
      references: [assignments.id],
    }),
    agent: one(agentProfiles, {
      fields: [deliveryAttempts.agentId],
      references: [agentProfiles.id],
    }),
  })
);
