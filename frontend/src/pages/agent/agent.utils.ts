import type { OrderRecord, OrderStatus, TrackingEvent } from "../../lib/apiClient";

export function formatCurrency(amount: number): string {
  return `₹${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

/** "3 min ago" / "2 hr ago" — for last-location-fix and similar recency labels. */
export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/**
 * The statuses an agent can ever move an order *to*, keyed by the order's
 * *current* status. Mirrors `TRANSITIONS` in the backend's
 * `tracking/statusMachine.ts`, restricted to the subset an AGENT (rather
 * than a customer or admin) is allowed to trigger. Kept in sync manually —
 * the server is still the source of truth and re-validates every request.
 */
/** The subset of OrderStatus that's ever a legal PATCH /orders/:id/status body. */
export type AgentSettableStatus = Exclude<OrderStatus, "CREATED" | "CANCELLED">;

const AGENT_NEXT_STATUS: Partial<Record<OrderStatus, AgentSettableStatus>> = {
  CREATED: "PICKED_UP",
  PICKED_UP: "IN_TRANSIT",
  IN_TRANSIT: "OUT_FOR_DELIVERY",
  OUT_FOR_DELIVERY: "DELIVERED",
};

/** Statuses from which an agent may report a failed delivery attempt. */
const AGENT_CAN_FAIL: OrderStatus[] = ["PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"];

const NEXT_ACTION_LABEL: Partial<Record<OrderStatus, string>> = {
  CREATED: "Mark picked up",
  PICKED_UP: "Mark in transit",
  IN_TRANSIT: "Mark out for delivery",
  OUT_FOR_DELIVERY: "Mark delivered",
};

export function getNextStatus(status: OrderStatus): AgentSettableStatus | null {
  return AGENT_NEXT_STATUS[status] ?? null;
}

export function getNextActionLabel(status: OrderStatus): string | null {
  return NEXT_ACTION_LABEL[status] ?? null;
}

export function canReportFailure(status: OrderStatus): boolean {
  return AGENT_CAN_FAIL.includes(status);
}

/** True while the order is still somewhere in this agent's active workload. */
export function isActiveForAgent(status: OrderStatus): boolean {
  return status === "CREATED" || status === "PICKED_UP" || status === "IN_TRANSIT" || status === "OUT_FOR_DELIVERY";
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  CREATED: "Ready for pickup",
  PICKED_UP: "Picked up",
  IN_TRANSIT: "In transit",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
};

/** Sort order for the active-deliveries list: closest to completion (and therefore usually most time-pressured) first, oldest within a stage first. */
const STAGE_PRIORITY: Record<OrderStatus, number> = {
  OUT_FOR_DELIVERY: 0,
  IN_TRANSIT: 1,
  PICKED_UP: 2,
  CREATED: 3,
  FAILED: 4,
  DELIVERED: 5,
  CANCELLED: 6,
};

export function sortActiveFirst(orders: OrderRecord[]): OrderRecord[] {
  return [...orders].sort((a, b) => {
    const stage = STAGE_PRIORITY[a.status] - STAGE_PRIORITY[b.status];
    if (stage !== 0) return stage;
    return new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
  });
}

/**
 * One line of "what happened" for a tracking event, agent-facing. Similar
 * in spirit to the customer timeline's copy, but written for someone doing
 * the delivery rather than someone waiting for a parcel.
 */
export function describeTrackingEvent(event: TrackingEvent): { title: string; description?: string } {
  const sameStatus = event.previousStatus === event.newStatus;
  if (sameStatus && event.reason) {
    return { title: event.reason };
  }
  switch (event.newStatus) {
    case "CREATED":
      return { title: "Order created" };
    case "PICKED_UP":
      return { title: "Marked picked up" };
    case "IN_TRANSIT":
      return { title: "Marked in transit" };
    case "OUT_FOR_DELIVERY":
      return { title: "Marked out for delivery" };
    case "DELIVERED":
      return { title: "Marked delivered" };
    case "FAILED":
      return { title: "Delivery attempt failed", description: event.reason ?? undefined };
    case "CANCELLED":
      return { title: "Order cancelled", description: event.reason ?? undefined };
    default:
      return { title: event.newStatus };
  }
}
