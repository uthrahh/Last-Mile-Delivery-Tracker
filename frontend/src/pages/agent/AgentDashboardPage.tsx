import { useEffect, useState } from "react";
import { Button, Card, CardBody, CardHeader, EmptyState, ErrorState, PageContainer, PageHeader } from "../../components/ui";
import { ApiError } from "../../context/AuthContext";
import { AgentProfile, OrderRecord, agentsApi } from "../../lib/apiClient";
import { Link } from "../../router/Router";
import { paths } from "../../router/routes";
import { AgentDeliveryCard } from "./AgentDeliveryCard";
import { AvailabilityToggle } from "./AvailabilityToggle";
import { isActiveForAgent, sortActiveFirst } from "./agent.utils";
import "./agent-shared.css";

const POLL_INTERVAL_MS = 20000;
const UP_NEXT_COUNT = 3;

interface DashboardData {
  profile: AgentProfile;
  orders: OrderRecord[];
}

export function AgentDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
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
        const [profile, ordersRes] = await Promise.all([agentsApi.me(), agentsApi.myOrders()]);
        if (cancelled) return;
        setData({ profile, orders: ordersRes.data });
        setLoadError(null);
        setRefreshError(null);
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof ApiError ? err.message : "Could not load your dashboard.";
        if (isInitial) {
          setLoadError(message);
        } else {
          setRefreshError(message);
        }
      } finally {
        if (!cancelled && isInitial) setLoading(false);
        if (!cancelled) timer = setTimeout(() => fetchOnce(false), POLL_INTERVAL_MS);
      }
    }

    fetchOnce(true);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [reloadToken]);

  if (loadError) {
    return (
      <PageContainer>
        <PageHeader title="Overview" />
        <ErrorState
          title="Couldn't load your dashboard"
          description={loadError}
          action={<Button onClick={() => setReloadToken((t) => t + 1)}>Retry</Button>}
        />
      </PageContainer>
    );
  }

  if (loading || !data) {
    return (
      <PageContainer>
        <PageHeader title="Overview" />
        <p className="agent-empty-note" role="status" aria-live="polite">
          Loading…
        </p>
      </PageContainer>
    );
  }

  const { profile, orders } = data;
  const active = sortActiveFirst(orders.filter((o) => isActiveForAgent(o.status)));
  const delivered = orders.filter((o) => o.status === "DELIVERED").length;
  const outForDelivery = orders.filter((o) => o.status === "OUT_FOR_DELIVERY").length;
  const upNext = active.slice(0, UP_NEXT_COUNT);

  return (
    <PageContainer>
      <PageHeader title="Overview" description="Your deliveries at a glance." />

      {refreshError && (
        <p className="agent-empty-note" role="status" aria-live="polite">
          Couldn't refresh just now — showing the last update. Retrying…
        </p>
      )}

      <Card>
        <CardBody>
          <AvailabilityToggle profile={profile} onChanged={(updated) => setData({ ...data, profile: updated })} />
        </CardBody>
      </Card>

      <div className="agent-stats">
        <div className="agent-stat agent-stat--primary">
          <span className="agent-stat__value">{active.length}</span>
          <span className="agent-stat__label">Active</span>
        </div>
        <div className="agent-stat">
          <span className="agent-stat__value">{outForDelivery}</span>
          <span className="agent-stat__label">Out for delivery</span>
        </div>
        <div className="agent-stat agent-stat--success">
          <span className="agent-stat__value">{delivered}</span>
          <span className="agent-stat__label">Delivered</span>
        </div>
      </div>

      <Card>
        <CardHeader
          title="Up next"
          action={
            <Link to={paths.agentDeliveries}>
              <Button variant="ghost" size="sm">
                View all
              </Button>
            </Link>
          }
        />
        <CardBody>
          {upNext.length === 0 && (
            <EmptyState
              title="No active deliveries"
              description={
                profile.isAvailable
                  ? "New deliveries assigned to you will show up here."
                  : "You're offline — go online to be assigned new deliveries."
              }
            />
          )}
          {upNext.length > 0 && (
            <div className="delivery-card-list">
              {upNext.map((order) => (
                <AgentDeliveryCard key={order.id} order={order} onChanged={() => setReloadToken((t) => t + 1)} />
              ))}
            </div>
          )}
        </CardBody>
      </Card>
    </PageContainer>
  );
}
