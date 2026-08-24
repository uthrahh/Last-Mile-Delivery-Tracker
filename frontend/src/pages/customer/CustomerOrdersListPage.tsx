import { useEffect, useState } from "react";
import {
  Button,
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
import { ListOrdersResponse, OrderStatus, ordersApi } from "../../lib/apiClient";
import { Link } from "../../router/Router";
import { customerOrderPaths, paths } from "../../router/routes";
import { DeliveryProgress } from "./DeliveryTimeline";
import { formatShortDate } from "./customer.utils";
import "./customer-shared.css";

const FILTERS: { key: string; label: string; status?: OrderStatus }[] = [
  { key: "ALL", label: "All" },
  { key: "CREATED", label: "Created", status: "CREATED" },
  { key: "PICKED_UP", label: "Picked up", status: "PICKED_UP" },
  { key: "IN_TRANSIT", label: "In transit", status: "IN_TRANSIT" },
  { key: "OUT_FOR_DELIVERY", label: "Out for delivery", status: "OUT_FOR_DELIVERY" },
  { key: "DELIVERED", label: "Delivered", status: "DELIVERED" },
  { key: "FAILED", label: "Failed", status: "FAILED" },
  { key: "CANCELLED", label: "Cancelled", status: "CANCELLED" },
];

const PAGE_SIZE = 10;

export function CustomerOrdersListPage() {
  const [activeFilter, setActiveFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [reloadToken, setReloadToken] = useState(0);
  const [result, setResult] = useState<ListOrdersResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const status = FILTERS.find((f) => f.key === activeFilter)?.status;
    ordersApi
      .list({ status, page, pageSize: PAGE_SIZE, sortBy: "createdAt", sortOrder: "desc" })
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load your orders.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeFilter, page, reloadToken]);

  const totalPages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;

  return (
    <PageContainer>
      <PageHeader
        title="Your orders"
        description="Every delivery you've booked, straight from the backend."
        action={
          <Link to={paths.customerOrderNew}>
            <Button variant="primary">New delivery</Button>
          </Link>
        }
      />

      <div className="orders-filter-bar" role="tablist" aria-label="Filter orders by status">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            role="tab"
            aria-selected={activeFilter === f.key}
            className={`orders-filter-bar__chip${activeFilter === f.key ? " orders-filter-bar__chip--active" : ""}`}
            onClick={() => {
              setActiveFilter(f.key);
              setPage(1);
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && (
        <ErrorState
          title="Couldn't load your orders"
          description={error}
          action={
            <Button onClick={() => setReloadToken((t) => t + 1)}>Retry</Button>
          }
        />
      )}

      {!error && loading && (
        <p className="orders-loading" role="status" aria-live="polite">
          Loading orders…
        </p>
      )}

      {!error && !loading && result && result.data.length === 0 && (
        <EmptyState
          title="No orders here yet"
          description="Orders matching this filter will show up here once they exist."
          action={
            <Link to={paths.customerOrderNew}>
              <Button variant="primary">Create your first delivery</Button>
            </Link>
          }
        />
      )}

      {!error && !loading && result && result.data.length > 0 && (
        <>
          <Table>
            <THead>
              <TR>
                <TH>Order</TH>
                <TH>Route</TH>
                <TH>Status</TH>
                <TH>Progress</TH>
                <TH>Placed</TH>
                <TH align="right">Type</TH>
              </TR>
            </THead>
            <TBody>
              {result.data.map((order) => (
                <TR key={order.id}>
                  <TD>
                    <Link to={customerOrderPaths.detail(order.id)} className="orders-list__link">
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
                    <div style={{ width: 140 }}>
                      <DeliveryProgress status={order.status} />
                    </div>
                  </TD>
                  <TD numeric>{formatShortDate(order.createdAt)}</TD>
                  <TD align="right">{order.orderType} · {order.paymentType}</TD>
                </TR>
              ))}
            </TBody>
          </Table>

          {totalPages > 1 && (
            <div className="orders-pagination">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <span className="orders-pagination__label">
                Page {result.page} of {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </PageContainer>
  );
}
