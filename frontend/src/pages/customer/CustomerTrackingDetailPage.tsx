import { useEffect, useState } from "react";
import { Button, Card, CardBody, CardHeader, ErrorState, PageContainer, PageHeader, StatusBadge } from "../../components/ui";
import { ApiError } from "../../context/AuthContext";
import { OrderDetailResponse, ordersApi } from "../../lib/apiClient";
import { Link } from "../../router/Router";
import { customerOrderPaths } from "../../router/routes";
import { DeliveryProgress, DeliveryTimeline } from "./DeliveryTimeline";
import { isTerminalStatus } from "./customer.utils";
import "./CustomerTrackingDetailPage.css";

const POLL_INTERVAL_MS = 20000;

export function CustomerTrackingDetailPage({ orderId }: { orderId: string }) {
  const [data, setData] = useState<OrderDetailResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function fetchOnce(isInitial: boolean) {
      if (isInitial) setLoading(true);
      try {
        const res = await ordersApi.get(orderId);
        if (cancelled) return;
        setData(res);
        setLoadError(null);
        setRefreshError(null);
        // Stop polling once the delivery story is over.
        if (!isTerminalStatus(res.order.status) && res.order.status !== "FAILED") {
          timer = setTimeout(() => fetchOnce(false), POLL_INTERVAL_MS);
        }
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof ApiError ? err.message : "Could not load tracking for this order.";
        if (isInitial) {
          // No data to fall back on yet — this is a real blocking error.
          setLoadError(message);
        } else {
          // A background refresh failed but we still have the last good
          // snapshot on screen — don't blow away the timeline, just note
          // it and keep trying rather than freezing the poll loop forever.
          setRefreshError(message);
          timer = setTimeout(() => fetchOnce(false), POLL_INTERVAL_MS);
        }
      } finally {
        if (!cancelled && isInitial) setLoading(false);
      }
    }

    fetchOnce(true);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [orderId, reloadToken]);

  if (loading) {
    return (
      <PageContainer>
        <p className="tracking-detail__loading" role="status" aria-live="polite">
          Loading tracking…
        </p>
      </PageContainer>
    );
  }

  if (loadError || !data) {
    return (
      <PageContainer>
        <ErrorState
          title="Couldn't load tracking"
          description={loadError ?? undefined}
          action={<Button onClick={() => setReloadToken((t) => t + 1)}>Retry</Button>}
        />
      </PageContainer>
    );
  }

  const { order, timeline } = data;

  return (
    <PageContainer>
      <PageHeader
        title={`Tracking ${order.orderNumber}`}
        description={`${order.pickupArea.name} → ${order.dropArea.name}`}
        action={
          <div className="tracking-detail__header-actions">
            <StatusBadge status={order.status} />
            <Link to={customerOrderPaths.detail(order.id)}>
              <Button variant="secondary">Order details</Button>
            </Link>
          </div>
        }
      />

      {refreshError && (
        <p className="tracking-detail__refresh-note" role="status" aria-live="polite">
          Couldn't refresh just now — showing the last known status. Retrying automatically.
        </p>
      )}

      <Card className="tracking-detail__progress-card">
        <CardBody>
          <DeliveryProgress status={order.status} />
          <div className="tracking-detail__stage-labels">
            <span>Created</span>
            <span>Picked up</span>
            <span>In transit</span>
            <span>Out for delivery</span>
            <span>Delivered</span>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Delivery story" subtitle="Every update, in order" />
        <CardBody>
          <DeliveryTimeline events={timeline} currentStatus={order.status} />
        </CardBody>
      </Card>

      {!isTerminalStatus(order.status) && order.status !== "FAILED" && (
        <p className="tracking-detail__live-note">This page refreshes automatically while your delivery is in progress.</p>
      )}
    </PageContainer>
  );
}
