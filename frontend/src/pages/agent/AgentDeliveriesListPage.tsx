import { useEffect, useState } from "react";
import { Button, EmptyState, ErrorState, PageContainer, PageHeader, Tabs } from "../../components/ui";
import { ApiError } from "../../context/AuthContext";
import { OrderRecord, agentsApi } from "../../lib/apiClient";
import { AgentDeliveryCard } from "./AgentDeliveryCard";
import { isActiveForAgent, sortActiveFirst } from "./agent.utils";
import "./agent-shared.css";

const POLL_INTERVAL_MS = 20000;

type Filter = "active" | "completed" | "all";

/**
 * The agent's assigned deliveries. Note a deliberate backend behavior this
 * page has to live with: once an agent reports a delivery FAILED, the
 * server immediately clears `currentAgentId` so the order is re-queued for
 * assignment — it disappears from `/agents/me/orders` right away rather
 * than lingering here as a "failed" row.
 */
export function AgentDeliveriesListPage() {
  const [orders, setOrders] = useState<OrderRecord[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);
  const [filter, setFilter] = useState<Filter>("active");

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function fetchOnce(isInitial: boolean) {
      if (isInitial) setLoading(true);
      try {
        const res = await agentsApi.myOrders();
        if (cancelled) return;
        setOrders(res.data);
        setLoadError(null);
        setRefreshError(null);
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof ApiError ? err.message : "Could not load your deliveries.";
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

  const active = orders ? sortActiveFirst(orders.filter((o) => isActiveForAgent(o.status))) : [];
  const completed = orders
    ? [...orders.filter((o) => o.status === "DELIVERED")].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      )
    : [];
  const visible = filter === "active" ? active : filter === "completed" ? completed : orders ?? [];

  return (
    <PageContainer>
      <PageHeader title="My deliveries" description="Everything currently assigned to you." />

      {refreshError && (
        <p className="agent-empty-note" role="status" aria-live="polite">
          Couldn't refresh just now — showing the last update. Retrying…
        </p>
      )}

      {loadError && (
        <ErrorState
          title="Couldn't load your deliveries"
          description={loadError}
          action={<Button onClick={() => setReloadToken((t) => t + 1)}>Retry</Button>}
        />
      )}

      {!loadError && loading && (
        <p className="agent-empty-note" role="status" aria-live="polite">
          Loading deliveries…
        </p>
      )}

      {!loadError && !loading && orders && (
        <>
          <Tabs
            items={[
              { key: "active", label: "Active", count: active.length },
              { key: "completed", label: "Delivered", count: completed.length },
              { key: "all", label: "All", count: orders.length },
            ]}
            activeKey={filter}
            onChange={(key) => setFilter(key as Filter)}
          />

          {visible.length === 0 && (
            <EmptyState
              title={filter === "active" ? "No active deliveries" : "Nothing here yet"}
              description={
                filter === "active"
                  ? "New deliveries assigned to you will show up here."
                  : "Deliveries matching this filter will show up here once they exist."
              }
            />
          )}

          {visible.length > 0 && (
            <div className="delivery-card-list">
              {visible.map((order) => (
                <AgentDeliveryCard key={order.id} order={order} onChanged={() => setReloadToken((t) => t + 1)} />
              ))}
            </div>
          )}
        </>
      )}
    </PageContainer>
  );
}
