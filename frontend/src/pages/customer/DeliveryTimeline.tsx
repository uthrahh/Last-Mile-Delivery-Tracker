import type { OrderStatus, TrackingEvent } from "../../lib/apiClient";
import { describeTrackingEvent, formatDate } from "./customer.utils";
import "./DeliveryTimeline.css";

const STEP_ORDER: OrderStatus[] = ["CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED"];

function stepTone(status: OrderStatus): "done" | "current" | "upcoming" | "failed" | "cancelled" {
  if (status === "FAILED") return "failed";
  if (status === "CANCELLED") return "cancelled";
  return "done";
}

/**
 * Renders the append-only tracking ledger as a story, oldest first, with
 * the most recent event visually emphasized as "current". Non-status
 * events (assignment, reschedule requests) are interleaved in place —
 * this is the customer's narrative of the delivery, not a raw table.
 */
export function DeliveryTimeline({ events, currentStatus }: { events: TrackingEvent[]; currentStatus: OrderStatus }) {
  if (events.length === 0) {
    return <p className="delivery-timeline__empty">No tracking updates yet.</p>;
  }

  const lastIndex = events.length - 1;

  return (
    <ol className="delivery-timeline">
      {events.map((event, idx) => {
        const { title, description } = describeTrackingEvent(event);
        const isLast = idx === lastIndex;
        const tone = isLast ? stepTone(currentStatus) : "done";
        return (
          <li key={event.id} className={`delivery-timeline__item delivery-timeline__item--${tone}`}>
            <span className="delivery-timeline__marker" aria-hidden="true" />
            <div className="delivery-timeline__content">
              <div className="delivery-timeline__row">
                <p className="delivery-timeline__title">{title}</p>
                <time className="delivery-timeline__time" dateTime={event.createdAt}>
                  {formatDate(event.createdAt)}
                </time>
              </div>
              {description && <p className="delivery-timeline__description">{description}</p>}
              {(event.lat != null && event.lng != null) && (
                <p className="delivery-timeline__meta">
                  Logged at {event.lat.toFixed(4)}, {event.lng.toFixed(4)}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const STATUS_LABEL: Record<OrderStatus, string> = {
  CREATED: "Created",
  PICKED_UP: "Picked up",
  IN_TRANSIT: "In transit",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  FAILED: "Delivery attempt failed",
  CANCELLED: "Cancelled",
};

/** Compact horizontal progress strip for order-list rows / summaries. */
export function DeliveryProgress({ status }: { status: OrderStatus }) {
  if (status === "CANCELLED") {
    return (
      <div className="delivery-progress delivery-progress--cancelled">
        <span>Order cancelled</span>
      </div>
    );
  }

  const failedAt = status === "FAILED";
  const activeIndex = failedAt ? STEP_ORDER.length : STEP_ORDER.indexOf(status);

  return (
    <div
      className="delivery-progress"
      role="img"
      aria-label={`Delivery progress: ${STATUS_LABEL[status]}`}
    >
      {STEP_ORDER.map((step, idx) => {
        const done = idx < activeIndex || (idx === activeIndex && !failedAt);
        const isCurrent = idx === activeIndex && !failedAt;
        return (
          <span
            key={step}
            aria-hidden="true"
            className={[
              "delivery-progress__step",
              done && "delivery-progress__step--done",
              isCurrent && "delivery-progress__step--current",
            ]
              .filter(Boolean)
              .join(" ")}
          />
        );
      })}
      {failedAt && (
        <span className="delivery-progress__flag" aria-hidden="true">
          Attempt failed
        </span>
      )}
    </div>
  );
}
