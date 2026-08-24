import { useEffect, useState } from "react";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorState,
  PageContainer,
  PageHeader,
  StatusBadge,
} from "../../components/ui";
import { ApiError } from "../../context/AuthContext";
import { OrderRecord, OrderStatus, ordersApi } from "../../lib/apiClient";
import { Link } from "../../router/Router";
import { customerOrderPaths, paths } from "../../router/routes";
import { DeliveryProgress } from "./DeliveryTimeline";
import { formatShortDate } from "./customer.utils";
import "./CustomerDashboardPage.css";

const ACTIVE_STATUSES: OrderStatus[] = ["CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"];

interface Stats {
  total: number;
  active: number;
  delivered: number;
  failed: number;
  cancelled: number;
}

export function CustomerDashboardPage() {
  const [recent, setRecent] = useState<OrderRecord[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    async function load() {
      // Each of these is a real, separate backend query — counts come
      // from `total` on the paginated response, not client-side guessing.
      const [all, delivered, failed, cancelledRes, recentRes, ...activeResults] = await Promise.all([
        ordersApi.list({ page: 1, pageSize: 1 }),
        ordersApi.list({ status: "DELIVERED", page: 1, pageSize: 1 }),
        ordersApi.list({ status: "FAILED", page: 1, pageSize: 1 }),
        ordersApi.list({ status: "CANCELLED", page: 1, pageSize: 1 }),
        ordersApi.list({ page: 1, pageSize: 5, sortBy: "createdAt", sortOrder: "desc" }),
        ...ACTIVE_STATUSES.map((status) => ordersApi.list({ status, page: 1, pageSize: 1 })),
      ]);

      const active = activeResults.reduce((sum, r) => sum + r.total, 0);

      return {
        stats: {
          total: all.total,
          active,
          delivered: delivered.total,
          failed: failed.total,
          cancelled: cancelledRes.total,
        },
        recent: recentRes.data,
      };
    }

    load()
      .then((res) => {
        if (!cancelled) {
          setStats(res.stats);
          setRecent(res.recent);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load your dashboard.");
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
      <PageHeader
        title="Overview"
        description="Your deliveries at a glance."
        action={
          <Link to={paths.customerOrderNew}>
            <Button variant="primary">New delivery</Button>
          </Link>
        }
      />

      {error && (
        <ErrorState
          title="Couldn't load dashboard"
          description={error}
          action={<Button onClick={() => setReloadToken((t) => t + 1)}>Retry</Button>}
        />
      )}

      {!error && loading && (
        <p className="dashboard__loading" role="status" aria-live="polite">
          Loading…
        </p>
      )}

      {!error && !loading && stats && (
        <>
          <div className="dashboard__stats">
            <StatCard label="Total orders" value={stats.total} />
            <StatCard label="Active" value={stats.active} tone="primary" />
            <StatCard label="Delivered" value={stats.delivered} tone="success" />
            <StatCard label="Failed" value={stats.failed} tone="danger" />
            <StatCard label="Cancelled" value={stats.cancelled} tone="neutral" />
          </div>

          <Card>
            <CardHeader
              title="Recent orders"
              action={
                <Link to={paths.customerOrders}>
                  <Button variant="ghost" size="sm">
                    View all
                  </Button>
                </Link>
              }
            />
            <CardBody>
              {recent && recent.length === 0 && (
                <EmptyState
                  title="No deliveries yet"
                  description="Once you book a delivery, it'll show up here."
                  action={
                    <Link to={paths.customerOrderNew}>
                      <Button variant="primary">Create a delivery</Button>
                    </Link>
                  }
                />
              )}
              {recent && recent.length > 0 && (
                <ul className="dashboard__recent-list">
                  {recent.map((order) => (
                    <li key={order.id} className="dashboard__recent-item">
                      <Link to={customerOrderPaths.detail(order.id)} className="dashboard__recent-link">
                        <div className="dashboard__recent-main">
                          <span className="dashboard__recent-number">{order.orderNumber}</span>
                          <span className="dashboard__recent-route">
                            {order.pickupArea.name} → {order.dropArea.name}
                          </span>
                        </div>
                        <div className="dashboard__recent-progress">
                          <DeliveryProgress status={order.status} />
                        </div>
                        <div className="dashboard__recent-meta">
                          <StatusBadge status={order.status} />
                          <span>{formatShortDate(order.createdAt)}</span>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </>
      )}
    </PageContainer>
  );
}

function StatCard({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: number;
  tone?: "neutral" | "primary" | "success" | "danger";
}) {
  return (
    <div className={`dashboard-stat dashboard-stat--${tone}`}>
      <span className="dashboard-stat__value">{value}</span>
      <span className="dashboard-stat__label">{label}</span>
    </div>
  );
}
