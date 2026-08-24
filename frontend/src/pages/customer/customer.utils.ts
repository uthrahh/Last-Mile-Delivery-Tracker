import type { OrderStatus, OrderType, PaymentType, TrackingEvent, ZoneRelation } from "../../lib/apiClient";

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

export function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export const ORDER_TYPE_LABEL: Record<OrderType, string> = {
  B2B: "Business to business (B2B)",
  B2C: "Business to customer (B2C)",
};

export const PAYMENT_TYPE_LABEL: Record<PaymentType, string> = {
  PREPAID: "Prepaid",
  COD: "Cash on delivery",
};

export const ZONE_RELATION_LABEL: Record<ZoneRelation, string> = {
  INTRA_ZONE: "Within the same zone",
  INTER_ZONE: "Across zones",
};

/** Terminal states from which no further customer action or motion happens. */
export function isTerminalStatus(status: OrderStatus): boolean {
  return status === "DELIVERED" || status === "CANCELLED";
}

export function isCancellable(status: OrderStatus): boolean {
  return status === "CREATED";
}

/**
 * Turns one raw tracking_history row into a human delivery-story moment.
 * The backend logs every event with a status pair + optional reason; here
 * we translate that into a title/description a customer would actually
 * want to read, rather than surfacing raw enum values and actor ids.
 */
export function describeTrackingEvent(event: TrackingEvent): { title: string; description?: string } {
  const sameStatus = event.previousStatus === event.newStatus;

  // Non-status-changing events (assignment, reschedule) are logged with
  // previousStatus === newStatus; their story comes entirely from `reason`.
  if (sameStatus && event.reason) {
    return { title: event.reason };
  }

  switch (event.newStatus) {
    case "CREATED":
      return { title: "Order placed", description: event.reason ?? "Your delivery request was received." };
    case "PICKED_UP":
      return { title: "Package picked up", description: "Your package was collected from the pickup address." };
    case "IN_TRANSIT":
      return { title: "In transit", description: "Your package is on its way to the drop location." };
    case "OUT_FOR_DELIVERY":
      return { title: "Out for delivery", description: "A delivery agent is on the way with your package." };
    case "DELIVERED":
      return { title: "Delivered", description: "Your package was delivered successfully." };
    case "FAILED":
      return { title: "Delivery attempt failed", description: event.reason ?? "The delivery could not be completed." };
    case "CANCELLED":
      return { title: "Order cancelled", description: event.reason ?? undefined };
    default:
      return { title: event.newStatus };
  }
}
