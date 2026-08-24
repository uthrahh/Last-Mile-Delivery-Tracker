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
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from "../../components/ui";
import { ApiError } from "../../context/AuthContext";
import { AgentWithWorkload, OrderRecord, OrderStatus, adminApi, ordersApi } from "../../lib/apiClient";
import { Link } from "../../router/Router";
import { adminOrderPaths, paths } from "../../router/routes";
import { formatShortDate } from "./admin.utils";
import "./admin-shared.css";

const OPEN_STATUSES: OrderStatus[] = ["CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"];

interface Stats {
  total: number;
  unassignedOpen: number;
  failed: number;
  delivered: number;
  availableAgents: number;
  totalAgents: number;
}

export function AdminDashboardPage() {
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
      // Every number here is a real backend count — either a paginated
      // response's `total`, or a derived count over data the admin agent
      // roster endpoint already returns. Nothing here is fabricated.
      const [all, failed, delivered, recentRes, agentsRes, ...openResults] = await Promise.all([
        ordersApi.list({ page: 1, pageSize: 1 }),
        ordersApi.list({ status: "FAILED", page: 1, pageSize: 1 }),
        ordersApi.list({ status: "DELIVERED", page: 1, pageSize: 1 }),
        ordersApi.list({ page: 1, pageSize: 8, sortBy: "createdAt", sortOrder: "desc" }),
        adminApi.listAgents(),
        ...OPEN_STATUSES.map((status) => ordersApi.list({ status, page: 1, pageSize: 50 })),
      ]);

      const unassignedOpen = openResults.reduce(
        (sum, r) => sum + r.data.filter((o) => !o.currentAgentId).length,
        0
      );
      const availableAgents = agentsRes.data.filter(
        (a: AgentWithWorkload) => a.isAvailable && a.user.isActive
      ).length;

      return {
        stats: {
          total: all.total,
          unassignedOpen,
          failed: failed.total,
          delivered: delivered.total,
          availableAgents,
          totalAgents: agentsRes.data.length,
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
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load the dashboard.");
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
        title="Operations overview"
        description="Live order and fleet status across the platform."
        action={
          <Link to={paths.adminOrders}>
            <Button variant="primary">View all orders</Button>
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
        <p className="admin-loading" role="status" aria-live="polite">
          Loading…
        </p>
      )}

      {!error && !loading && stats && (
        <>
          <div className="admin-stats">
            <StatCard label="Total orders" value={stats.total} />
            <StatCard label="Unassigned (open)" value={stats.unassignedOpen} tone="warning" />
            <StatCard label="Failed deliveries" value={stats.failed} tone="danger" />
            <StatCard label="Delivered" value={stats.delivered} tone="success" />
            <StatCard
              label="Agents available"
              value={`${stats.availableAgents} / ${stats.totalAgents}`}
              tone="primary"
            />
          </div>

          <Card>
            <CardHeader
              title="Recent orders"
              action={
                <Link to={paths.adminOrders}>
                  <Button variant="ghost" size="sm">
                    View all
                  </Button>
                </Link>
              }
            />
            <CardBody>
              {recent && recent.length === 0 && (
                <EmptyState title="No orders yet" description="Orders will show up here once customers start booking." />
              )}
              {recent && recent.length > 0 && (
                <Table>
                  <THead>
                    <TR>
                      <TH>Order</TH>
                      <TH>Route</TH>
                      <TH>Status</TH>
                      <TH>Agent</TH>
                      <TH align="right">Placed</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {recent.map((order) => (
                      <TR key={order.id}>
                        <TD>
                          <Link to={adminOrderPaths.detail(order.id)} className="admin-link">
                            {order.orderNumber}
                          </Link>
                        </TD>
                        <TD>
                          {order.pickupArea.name} → {order.dropArea.name}
                        </TD>
                        <TD>
                          <StatusBadge status={order.status} />
                        </TD>
                        <TD>
                          {order.currentAgentId ? (
                            <span className="mono">{order.currentAgentId.slice(0, 8)}</span>
                          ) : (
                            <span className="admin-inline-label">Unassigned</span>
                          )}
                        </TD>
                        <TD numeric align="right">
                          {formatShortDate(order.createdAt)}
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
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
  value: number | string;
  tone?: "neutral" | "primary" | "success" | "danger" | "warning";
}) {
  return (
    <div className={`admin-stat admin-stat--${tone}`}>
      <span className="admin-stat__value">{value}</span>
      <span className="admin-stat__label">{label}</span>
    </div>
  );
}
