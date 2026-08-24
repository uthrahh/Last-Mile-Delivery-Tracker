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
import { Link, useNavigate } from "../../router/Router";
import { paths } from "../../router/routes";
import { FailureReportDialog } from "./FailureReportDialog";
import {
  canReportFailure,
  describeTrackingEvent,
  formatDate,
  getNextActionLabel,
  getNextStatus,
} from "./agent.utils";
import { getCurrentPosition } from "./geolocation";
import "./agent-shared.css";

export function AgentDeliveryDetailPage({ orderId }: { orderId: string }) {
  const navigate = useNavigate();
  const [data, setData] = useState<OrderDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [advancing, setAdvancing] = useState(false);
  const [advanceError, setAdvanceError] = useState<string | null>(null);
  const [showFailDialog, setShowFailDialog] = useState(false);
  const inFlight = useRef(false);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    return ordersApi
      .get(orderId)
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load this delivery."))
      .finally(() => setLoading(false));
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleAdvance(nextStatus: NonNullable<ReturnType<typeof getNextStatus>>) {
    if (inFlight.current || advancing) return;
    inFlight.current = true;
    setAdvancing(true);
    setAdvanceError(null);
    try {
      const fix = await getCurrentPosition();
      await ordersApi.updateStatus(orderId, {
        status: nextStatus,
        ...(fix ? { lat: fix.lat, lng: fix.lng } : {}),
      });
      await load();
    } catch (err) {
      setAdvanceError(err instanceof ApiError ? err.message : "Couldn't update this delivery. Try again.");
    } finally {
      setAdvancing(false);
      inFlight.current = false;
    }
  }

  if (loading) {
    return (
      <PageContainer>
        <p className="agent-empty-note" role="status" aria-live="polite">
          Loading delivery…
        </p>
      </PageContainer>
    );
  }

  if (error || !data) {
    return (
      <PageContainer>
        <ErrorState
          title="Couldn't load this delivery"
          description={error ?? undefined}
          action={
            <div style={{ display: "flex", gap: "var(--space-2)" }}>
              <Button onClick={() => load()}>Retry</Button>
              <Link to={paths.agentDeliveries}>
                <Button variant="secondary">Back to deliveries</Button>
              </Link>
            </div>
          }
        />
      </PageContainer>
    );
  }

  const { order, timeline } = data;
  const nextStatus = getNextStatus(order.status);
  const nextLabel = getNextActionLabel(order.status);
  const canFail = canReportFailure(order.status);
  const sortedTimeline = [...timeline].reverse(); // newest first — an agent wants the latest update at a glance

  return (
    <PageContainer>
      <PageHeader
        title={order.orderNumber}
        description={`${order.pickupArea.name} → ${order.dropArea.name}`}
        action={<StatusBadge status={order.status} />}
      />

      {order.paymentType === "COD" && order.status !== "DELIVERED" && (
        <Alert tone="warning" title="Collect COD on delivery">
          This is a cash-on-delivery order — collect payment when you hand it over.
        </Alert>
      )}

      {order.status === "DELIVERED" && <Alert tone="success" title="Delivered" />}

      {advanceError && (
        <Alert tone="danger" title="Couldn't update this delivery">
          {advanceError}
        </Alert>
      )}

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
            <p className="order-detail__label">Weight</p>
            <p>{order.chargeableWeightKg.toFixed(2)} kg</p>
          </div>
          <div>
            <p className="order-detail__label">Dimensions</p>
            <p>
              {order.lengthCm} × {order.breadthCm} × {order.heightCm} cm
            </p>
          </div>
          <div>
            <p className="order-detail__label">Payment</p>
            <p>
              <Badge tone={order.paymentType === "COD" ? "warning" : "neutral"}>
                {order.paymentType === "COD" ? "Cash on delivery" : "Prepaid"}
              </Badge>
            </p>
          </div>
          <div>
            <p className="order-detail__label">Order type</p>
            <p>{order.orderType}</p>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="History" />
        <CardBody>
          {sortedTimeline.length === 0 && <p className="agent-empty-note">No tracking updates yet.</p>}
          {sortedTimeline.length > 0 && (
            <ul className="agent-history">
              {sortedTimeline.map((event) => {
                const { title, description } = describeTrackingEvent(event);
                return (
                  <li key={event.id} className="agent-history__item">
                    <div>
                      <p className="agent-history__title">{title}</p>
                      {description && <p className="agent-history__description">{description}</p>}
                    </div>
                    <time className="agent-history__time" dateTime={event.createdAt}>
                      {formatDate(event.createdAt)}
                    </time>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>

      {(nextStatus || canFail) && (
        <div className="agent-action-bar agent-action-bar--sticky">
          <div className="agent-action-bar__row">
            {nextStatus && nextLabel && (
              <Button variant="primary" onClick={() => handleAdvance(nextStatus)} loading={advancing} disabled={advancing}>
                {nextLabel}
              </Button>
            )}
          </div>
          {canFail && (
            <div className="agent-action-bar__row">
              <Button variant="secondary" onClick={() => setShowFailDialog(true)} disabled={advancing}>
                Report failed delivery
              </Button>
            </div>
          )}
        </div>
      )}

      {canFail && (
        <FailureReportDialog
          order={order}
          open={showFailDialog}
          onClose={() => setShowFailDialog(false)}
          onReported={() => {
            // The backend clears currentAgentId the moment a delivery is
            // marked FAILED, so re-fetching this order would now 403 —
            // head back to the list instead of refetching a page we no
            // longer have access to.
            navigate(paths.agentDeliveries);
          }}
        />
      )}
    </PageContainer>
  );
}
