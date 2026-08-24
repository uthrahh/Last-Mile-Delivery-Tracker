import { useEffect, useMemo, useState } from "react";
import {
  Button,
  EmptyState,
  ErrorState,
  Input,
  PageContainer,
  PageHeader,
  Select,
  StatusBadge,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from "../../components/ui";
import { ApiError } from "../../context/AuthContext";
import {
  ListOrdersResponse,
  OrderStatus,
  OrderType,
  PaymentType,
  ZoneRecord,
  adminApi,
  ordersApi,
} from "../../lib/apiClient";
import { Link } from "../../router/Router";
import { adminOrderPaths } from "../../router/routes";
import { formatShortDate } from "./admin.utils";
import "./admin-shared.css";

const STATUS_FILTERS: { key: string; label: string; status?: OrderStatus }[] = [
  { key: "ALL", label: "All" },
  { key: "CREATED", label: "Created", status: "CREATED" },
  { key: "PICKED_UP", label: "Picked up", status: "PICKED_UP" },
  { key: "IN_TRANSIT", label: "In transit", status: "IN_TRANSIT" },
  { key: "OUT_FOR_DELIVERY", label: "Out for delivery", status: "OUT_FOR_DELIVERY" },
  { key: "DELIVERED", label: "Delivered", status: "DELIVERED" },
  { key: "FAILED", label: "Failed", status: "FAILED" },
  { key: "CANCELLED", label: "Cancelled", status: "CANCELLED" },
];

const PAGE_SIZE = 20;

export function AdminOrdersListPage() {
  const [activeFilter, setActiveFilter] = useState("ALL");
  const [orderType, setOrderType] = useState<"" | OrderType>("");
  const [paymentType, setPaymentType] = useState<"" | PaymentType>("");
  const [zoneId, setZoneId] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [reloadToken, setReloadToken] = useState(0);

  const [zones, setZones] = useState<ZoneRecord[]>([]);
  const [result, setResult] = useState<ListOrdersResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminApi
      .listZones()
      .then((res) => setZones(res.data))
      .catch(() => {
        // Zone filter is a nice-to-have — a failure here shouldn't block the order list.
      });
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const status = STATUS_FILTERS.find((f) => f.key === activeFilter)?.status;
    ordersApi
      .list({
        status,
        orderType: orderType || undefined,
        paymentType: paymentType || undefined,
        zoneId: zoneId || undefined,
        page,
        pageSize: PAGE_SIZE,
        sortBy: "createdAt",
        sortOrder: "desc",
      })
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load orders.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeFilter, orderType, paymentType, zoneId, page, reloadToken]);

  const totalPages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;

  // Search narrows the current page of already-fetched orders by order
  // number or address — a lightweight client-side refinement, not a
  // separate backend query the API doesn't offer.
  const visibleData = useMemo(() => {
    if (!result) return [];
    const q = search.trim().toLowerCase();
    if (!q) return result.data;
    return result.data.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        o.pickupAddress.toLowerCase().includes(q) ||
        o.dropAddress.toLowerCase().includes(q) ||
        o.pickupArea.name.toLowerCase().includes(q) ||
        o.dropArea.name.toLowerCase().includes(q)
    );
  }, [result, search]);

  return (
    <PageContainer>
      <PageHeader title="Orders" description="Every order in the system, with live filtering and search." />

      <div className="admin-filter-bar" role="tablist" aria-label="Filter orders by status">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.key}
            role="tab"
            aria-selected={activeFilter === f.key}
            className={`admin-filter-bar__chip${activeFilter === f.key ? " admin-filter-bar__chip--active" : ""}`}
            onClick={() => {
              setActiveFilter(f.key);
              setPage(1);
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="admin-toolbar">
        <Input
          className="admin-toolbar__search"
          placeholder="Search order #, address, or area on this page…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search orders on this page"
        />
        <div className="admin-toolbar__filters">
          <Select
            aria-label="Filter by order type"
            value={orderType}
            onChange={(e) => {
              setOrderType(e.target.value as "" | OrderType);
              setPage(1);
            }}
          >
            <option value="">All order types</option>
            <option value="B2B">B2B</option>
            <option value="B2C">B2C</option>
          </Select>
          <Select
            aria-label="Filter by payment type"
            value={paymentType}
            onChange={(e) => {
              setPaymentType(e.target.value as "" | PaymentType);
              setPage(1);
            }}
          >
            <option value="">All payment types</option>
            <option value="PREPAID">Prepaid</option>
            <option value="COD">Cash on delivery</option>
          </Select>
          <Select
            aria-label="Filter by zone"
            value={zoneId}
            onChange={(e) => {
              setZoneId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All zones</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {error && (
        <ErrorState
          title="Couldn't load orders"
          description={error}
          action={<Button onClick={() => setReloadToken((t) => t + 1)}>Retry</Button>}
        />
      )}

      {!error && loading && (
        <p className="admin-loading" role="status" aria-live="polite">
          Loading orders…
        </p>
      )}

      {!error && !loading && result && result.data.length === 0 && (
        <EmptyState title="No orders match these filters" description="Try a different status, type, or zone." />
      )}

      {!error && !loading && result && result.data.length > 0 && visibleData.length === 0 && (
        <EmptyState title="No orders match your search" description="Nothing on this page matches that text." />
      )}

      {!error && !loading && result && visibleData.length > 0 && (
        <>
          <Table>
            <THead>
              <TR>
                <TH>Order</TH>
                <TH>Route</TH>
                <TH>Status</TH>
                <TH>Type</TH>
                <TH>Payment</TH>
                <TH>Agent</TH>
                <TH align="right">Placed</TH>
              </TR>
            </THead>
            <TBody>
              {visibleData.map((order) => (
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
                  <TD>{order.orderType}</TD>
                  <TD>{order.paymentType}</TD>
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

          {totalPages > 1 && (
            <div className="admin-pagination">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <span className="admin-pagination__label">
                Page {result.page} of {totalPages} · {result.total} orders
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
