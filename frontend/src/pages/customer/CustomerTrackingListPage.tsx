import { useEffect, useState } from "react";
import { Button, Card, CardBody, EmptyState, ErrorState, PageContainer, PageHeader, StatusBadge } from "../../components/ui";
import { ApiError } from "../../context/AuthContext";
import { OrderRecord, ordersApi } from "../../lib/apiClient";
import { Link } from "../../router/Router";
import { customerOrderPaths, paths } from "../../router/routes";
import { DeliveryProgress } from "./DeliveryTimeline";
import { formatShortDate } from "./customer.utils";
import "./CustomerTrackingListPage.css";

/** Orders worth actively tracking — created through out-for-delivery. Delivered/
 * cancelled/failed orders are still viewable via order detail, just not
 * surfaced on the "what's moving right now" tracking screen. */
const TRACKABLE = ["CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"] as const;

export function CustomerTrackingListPage() {
  const [orders, setOrders] = useState<OrderRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all(TRACKABLE.map((status) => ordersApi.list({ status, page: 1, pageSize: 50, sortBy: "updatedAt", sortOrder: "desc" })))
      .then((results) => {
        if (cancelled) return;
        const merged = results.flatMap((r) => r.data);
        merged.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
        setOrders(merged);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load your active deliveries.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  return (
    <PageContainer>
      <PageHeader title="Tracking" description="Deliveries currently in motion, most recently updated first." />

      {error && (
        <ErrorState
          title="Couldn't load tracking"
          description={error}
          action={<Button onClick={() => setReloadToken((t) => t + 1)}>Retry</Button>}
        />
      )}
      {!error && loading && (
        <p className="tracking-list__loading" role="status" aria-live="polite">
          Loading…
        </p>
      )}

      {!error && !loading && orders && orders.length === 0 && (
        <EmptyState
          title="Nothing in transit right now"
          description="Once a delivery is created, picked up, or on its way, you'll be able to follow it here."
          action={
            <Link to={paths.customerOrderNew}>
              <Button variant="primary">Create a delivery</Button>
            </Link>
          }
        />
      )}

      {!error && !loading && orders && orders.length > 0 && (
        <div className="tracking-list">
          {orders.map((order) => (
            <Link key={order.id} to={customerOrderPaths.tracking(order.id)} className="tracking-list__card-link">
              <Card>
                <CardBody className="tracking-list__card-body">
                  <div className="tracking-list__top">
                    <span className="tracking-list__number">{order.orderNumber}</span>
                    <StatusBadge status={order.status} />
                  </div>
                  <p className="tracking-list__route">
                    {order.pickupArea.name} → {order.dropArea.name}
                  </p>
                  <DeliveryProgress status={order.status} />
                  <p className="tracking-list__updated">Updated {formatShortDate(order.updatedAt)}</p>
                </CardBody>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
