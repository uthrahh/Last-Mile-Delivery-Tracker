import { UnprocessableStateError } from "../../common/errors/AppError";

export type OrderStatus =
  | "CREATED"
  | "PICKED_UP"
  | "IN_TRANSIT"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "FAILED"
  | "CANCELLED";

/**
 * The full status lifecycle as a directed graph. Any transition not listed
 * here is rejected — this is the single source of truth so that an invalid
 * jump (e.g. CREATED -> DELIVERED, or DELIVERED -> anything) can never slip
 * through a controller that forgot to check.
 *
 * FAILED -> CREATED represents a successful reschedule: the parcel is
 * re-queued for a fresh delivery attempt. See reschedule.service.ts.
 */
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  CREATED: ["PICKED_UP", "CANCELLED"],
  PICKED_UP: ["IN_TRANSIT", "FAILED", "CANCELLED"],
  IN_TRANSIT: ["OUT_FOR_DELIVERY", "FAILED"],
  OUT_FOR_DELIVERY: ["DELIVERED", "FAILED"],
  DELIVERED: [],
  FAILED: ["CREATED"], // re-queued via reschedule
  CANCELLED: [],
};

export function assertValidTransition(
  from: OrderStatus,
  to: OrderStatus
): void {
  const allowed = TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new UnprocessableStateError(
      `Cannot transition order from ${from} to ${to}. Valid next states from ${from} are: ${
        allowed.length ? allowed.join(", ") : "(none — terminal state)"
      }.`
    );
  }
}

export function isTerminal(status: OrderStatus): boolean {
  return TRANSITIONS[status].length === 0;
}
