import { pgEnum } from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["CUSTOMER", "AGENT", "ADMIN"]);

export const orderTypeEnum = pgEnum("order_type", ["B2B", "B2C"]);

export const paymentTypeEnum = pgEnum("payment_type", ["PREPAID", "COD"]);

export const zoneRelationEnum = pgEnum("zone_relation", [
  "INTRA_ZONE",
  "INTER_ZONE",
]);

export const orderStatusEnum = pgEnum("order_status", [
  "CREATED",
  "PICKED_UP",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "FAILED",
  "CANCELLED",
]);

export const assignmentStatusEnum = pgEnum("assignment_status", [
  "ACTIVE",
  "REASSIGNED",
  "COMPLETED",
  "CANCELLED",
]);

export const assignmentMethodEnum = pgEnum("assignment_method", [
  "AUTO",
  "MANUAL",
]);

export const deliveryAttemptStatusEnum = pgEnum("delivery_attempt_status", [
  "IN_PROGRESS",
  "SUCCEEDED",
  "FAILED",
]);

export const codSurchargeTypeEnum = pgEnum("cod_surcharge_type", [
  "FLAT",
  "PERCENTAGE",
]);

export const notificationTypeEnum = pgEnum("notification_type", [
  "ORDER_CREATED",
  "AGENT_ASSIGNED",
  "STATUS_CHANGED",
  "DELIVERY_FAILED",
  "RESCHEDULED",
  "DELIVERED",
]);

export const notificationChannelEnum = pgEnum("notification_channel", [
  "EMAIL",
  "SMS",
  "IN_APP",
]);

export const notificationStatusEnum = pgEnum("notification_status", [
  "PENDING",
  "SENT",
  "FAILED",
]);

export const rescheduleStatusEnum = pgEnum("reschedule_status", [
  "PENDING",
  "SCHEDULED",
  "COMPLETED",
  "CANCELLED",
]);
