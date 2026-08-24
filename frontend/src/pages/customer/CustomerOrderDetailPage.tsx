import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  ErrorState,
  PageContainer,
  PageHeader,
  StatusBadge,
} from "../../components/ui";
import { ApiError } from "../../context/AuthContext";
import { OrderDetailResponse, ordersApi } from "../../lib/apiClient";
import { Link } from "../../router/Router";
import { customerOrderPaths } from "../../router/routes";
import { DeliveryTimeline } from "./DeliveryTimeline";
import {
  formatCurrency,
  formatDate,
  isCancellable,
  ORDER_TYPE_LABEL,
  PAYMENT_TYPE_LABEL,
  ZONE_RELATION_LABEL,
} from "./customer.utils";
import "./CustomerOrderDetailPage.css";

function todayISODate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function CustomerOrderDetailPage({ orderId }: { orderId: string }) {
  const [data, setData] = useState<OrderDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const [cancelling, setCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const cancelInFlight = useRef(false);

  const [rescheduling, setRescheduling] = useState(false);
  const [showRescheduleForm, setShowRescheduleForm] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleReason, setRescheduleReason] = useState("");
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const rescheduleInFlight = useRef(false);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    return ordersApi
      .get(orderId)
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load this order."))
      .finally(() => setLoading(false));
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  // Clear any stale confirmation banner whenever the viewed order changes.
  useEffect(() => {
    setNotice(null);
  }, [orderId]);

  async function handleCancel() {
    if (cancelInFlight.current || cancelling) return;
    if (cancelReason.trim().length < 3) {
      setCancelError("Give a short reason (at least 3 characters).");
      return;
    }
    cancelInFlight.current = true;
    setCancelling(true);
    setCancelError(null);
    try {
      await ordersApi.cancel(orderId, cancelReason.trim());
      setShowCancelForm(false);
      setCancelReason("");
      setNotice("Order cancelled successfully.");
      await load();
    } catch (err) {
      setCancelError(err instanceof ApiError ? err.message : "Could not cancel this order.");
    } finally {
      setCancelling(false);
      cancelInFlight.current = false;
    }
  }

  async function handleReschedule() {
    if (rescheduleInFlight.current || rescheduling) return;
    if (!rescheduleDate) {
      setRescheduleError("Choose a date to reschedule to.");
      return;
    }
    const requestedDate = new Date(rescheduleDate);
    if (Number.isNaN(requestedDate.getTime())) {
      setRescheduleError("That date doesn't look valid.");
      return;
    }
    if (requestedDate.getTime() < Date.now() - 24 * 60 * 60 * 1000) {
      setRescheduleError("Pick a date that isn't in the past.");
      return;
    }

    rescheduleInFlight.current = true;
    setRescheduling(true);
    setRescheduleError(null);
    try {
      const result = await ordersApi.reschedule(orderId, {
        requestedDate: requestedDate.toISOString(),
        reason: rescheduleReason.trim() || undefined,
      });
      setShowRescheduleForm(false);
      setRescheduleDate("");
      setRescheduleReason("");
      setNotice(
        result.newAssignment
          ? "Delivery rescheduled and a new agent has been assigned."
          : "Delivery rescheduled. We'll assign an agent as soon as one is available."
      );
      await load();
    } catch (err) {
      setRescheduleError(
        err instanceof ApiError ? err.message : "Could not reschedule this delivery. Please try again."
      );
    } finally {
      setRescheduling(false);
      rescheduleInFlight.current = false;
    }
  }

  if (loading) {
    return (
      <PageContainer>
        <p className="order-detail__loading" role="status" aria-live="polite">
          Loading order…
        </p>
      </PageContainer>
    );
  }

  if (error || !data) {
    return (
      <PageContainer>
        <ErrorState
          title="Couldn't load this order"
          description={error ?? undefined}
          action={<Button onClick={() => load()}>Retry</Button>}
        />
      </PageContainer>
    );
  }

  const { order, timeline } = data;
  const currentPricing = order.pricings?.find((p) => p.isCurrent) ?? order.pricings?.[0];
  const isFailed = order.status === "FAILED";

  return (
    <PageContainer>
      <PageHeader
        title={order.orderNumber}
        description={`Placed ${formatDate(order.createdAt)}`}
        action={
          <div className="order-detail__header-actions">
            <StatusBadge status={order.status} />
            <Link to={customerOrderPaths.tracking(order.id)}>
              <Button variant="secondary">Track delivery</Button>
            </Link>
          </div>
        }
      />

      {notice && <Alert tone="success" title={notice} />}

      <div className="order-detail">
        <div className="order-detail__main">
          <Card>
            <CardHeader title="Route" />
            <CardBody className="order-detail__route">
              <div>
                <p className="order-detail__label">Pickup</p>
                <p>{order.pickupAddress}</p>
                <p className="order-detail__meta">
                  {order.pickupArea.name} · {order.pickupArea.zone.name}
                </p>
              </div>
              <div className="order-detail__arrow" aria-hidden="true">
                →
              </div>
              <div>
                <p className="order-detail__label">Drop</p>
                <p>{order.dropAddress}</p>
                <p className="order-detail__meta">
                  {order.dropArea.name} · {order.dropArea.zone.name}
                </p>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Package" />
            <CardBody className="order-detail__grid">
              <div>
                <p className="order-detail__label">Dimensions</p>
                <p>
                  {order.lengthCm} × {order.breadthCm} × {order.heightCm} cm
                </p>
              </div>
              <div>
                <p className="order-detail__label">Actual weight</p>
                <p>{order.actualWeightKg} kg</p>
              </div>
              <div>
                <p className="order-detail__label">Volumetric weight</p>
                <p>{order.volumetricWeightKg.toFixed(2)} kg</p>
              </div>
              <div>
                <p className="order-detail__label">Chargeable weight</p>
                <p>{order.chargeableWeightKg.toFixed(2)} kg</p>
              </div>
              <div>
                <p className="order-detail__label">Order type</p>
                <p>{ORDER_TYPE_LABEL[order.orderType]}</p>
              </div>
              <div>
                <p className="order-detail__label">Payment</p>
                <p>{PAYMENT_TYPE_LABEL[order.paymentType]}</p>
              </div>
              <div>
                <p className="order-detail__label">Zone relation</p>
                <p>
                  <Badge tone={order.zoneRelation === "INTRA_ZONE" ? "info" : "primary"}>
                    {ZONE_RELATION_LABEL[order.zoneRelation]}
                  </Badge>
                </p>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Delivery timeline" />
            <CardBody>
              <DeliveryTimeline events={timeline} currentStatus={order.status} />
            </CardBody>
          </Card>
        </div>

        <aside className="order-detail__side">
          {currentPricing && (
            <Card>
              <CardHeader title="Charge" />
              <CardBody>
                <div className="order-detail__total">
                  <span>Total charge</span>
                  <strong>{formatCurrency(currentPricing.totalCharge)}</strong>
                </div>
                <dl className="order-detail__breakdown">
                  <div>
                    <dt>Base charge</dt>
                    <dd>{formatCurrency(currentPricing.baseCharge)}</dd>
                  </div>
                  <div>
                    <dt>Weight charge</dt>
                    <dd>{formatCurrency(currentPricing.weightCharge)}</dd>
                  </div>
                  <div>
                    <dt>COD surcharge</dt>
                    <dd>{formatCurrency(currentPricing.codSurcharge)}</dd>
                  </div>
                </dl>
                {currentPricing.rateCardSnapshot?.name != null && (
                  <p className="order-detail__ratecard">
                    Rate card: {String(currentPricing.rateCardSnapshot.name)}
                  </p>
                )}
              </CardBody>
            </Card>
          )}

          {order.status === "CANCELLED" && order.cancelReason && (
            <Alert tone="warning" title="This order was cancelled">
              {order.cancelReason}
            </Alert>
          )}

          {isCancellable(order.status) && (
            <Card>
              <CardHeader title="Cancel this order" subtitle="Only possible before pickup" />
              <CardBody>
                {!showCancelForm ? (
                  <Button variant="danger" onClick={() => setShowCancelForm(true)}>
                    Cancel order
                  </Button>
                ) : (
                  <div className="order-detail__cancel-form">
                    {cancelError && (
                      <Alert tone="danger" title="Couldn't cancel">
                        {cancelError}
                      </Alert>
                    )}
                    <label className="order-detail__field-label" htmlFor="cancel-reason">
                      Reason for cancelling
                    </label>
                    <textarea
                      id="cancel-reason"
                      className="order-detail__cancel-textarea"
                      placeholder="e.g. Ordered by mistake"
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      rows={3}
                      aria-required="true"
                      aria-invalid={!!cancelError}
                    />
                    <div className="order-detail__cancel-actions">
                      <Button variant="ghost" onClick={() => setShowCancelForm(false)} disabled={cancelling}>
                        Never mind
                      </Button>
                      <Button variant="danger" onClick={handleCancel} loading={cancelling} disabled={cancelling}>
                        Confirm cancellation
                      </Button>
                    </div>
                  </div>
                )}
              </CardBody>
            </Card>
          )}

          {isFailed && (
            <Card>
              <CardHeader title="Reschedule this delivery" subtitle="Pick a new date for another delivery attempt" />
              <CardBody>
                {!showRescheduleForm ? (
                  <Button variant="primary" onClick={() => setShowRescheduleForm(true)}>
                    Reschedule delivery
                  </Button>
                ) : (
                  <div className="order-detail__cancel-form">
                    {rescheduleError && (
                      <Alert tone="danger" title="Couldn't reschedule">
                        {rescheduleError}
                      </Alert>
                    )}
                    <label className="order-detail__field-label" htmlFor="reschedule-date">
                      New delivery date
                    </label>
                    <input
                      id="reschedule-date"
                      type="date"
                      className="order-detail__cancel-textarea"
                      value={rescheduleDate}
                      min={todayISODate()}
                      onChange={(e) => setRescheduleDate(e.target.value)}
                      aria-required="true"
                      aria-invalid={!!rescheduleError}
                    />
                    <label className="order-detail__field-label" htmlFor="reschedule-reason">
                      Reason (optional)
                    </label>
                    <textarea
                      id="reschedule-reason"
                      className="order-detail__cancel-textarea"
                      placeholder="e.g. Will be home after 6pm"
                      value={rescheduleReason}
                      onChange={(e) => setRescheduleReason(e.target.value)}
                      rows={2}
                    />
                    <div className="order-detail__cancel-actions">
                      <Button
                        variant="ghost"
                        onClick={() => setShowRescheduleForm(false)}
                        disabled={rescheduling}
                      >
                        Never mind
                      </Button>
                      <Button
                        variant="primary"
                        onClick={handleReschedule}
                        loading={rescheduling}
                        disabled={rescheduling}
                      >
                        Confirm reschedule
                      </Button>
                    </div>
                  </div>
                )}
              </CardBody>
            </Card>
          )}
        </aside>
      </div>
    </PageContainer>
  );
}
