import type { OrderStatus, OrderType, PaymentType, ZoneRelation } from "../../lib/apiClient";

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
  B2B: "B2B",
  B2C: "B2C",
};

export const PAYMENT_TYPE_LABEL: Record<PaymentType, string> = {
  PREPAID: "Prepaid",
  COD: "Cash on delivery",
};

export const ZONE_RELATION_LABEL: Record<ZoneRelation, string> = {
  INTRA_ZONE: "Intra-zone",
  INTER_ZONE: "Inter-zone",
};

/**
 * Mirrors the backend's status machine (src/modules/tracking/statusMachine.ts)
 * so the override-status form only ever offers transitions the server will
 * actually accept. Kept in lockstep with that file by hand — if the backend
 * graph changes, update this too.
 */
export const STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  CREATED: ["PICKED_UP", "CANCELLED"],
  PICKED_UP: ["IN_TRANSIT", "FAILED", "CANCELLED"],
  IN_TRANSIT: ["OUT_FOR_DELIVERY", "FAILED"],
  OUT_FOR_DELIVERY: ["DELIVERED", "FAILED"],
  DELIVERED: [],
  FAILED: ["CREATED"],
  CANCELLED: [],
};

export function isTerminalStatus(status: OrderStatus): boolean {
  return STATUS_TRANSITIONS[status].length === 0;
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  CREATED: "Created",
  PICKED_UP: "Picked up",
  IN_TRANSIT: "In transit",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
};
