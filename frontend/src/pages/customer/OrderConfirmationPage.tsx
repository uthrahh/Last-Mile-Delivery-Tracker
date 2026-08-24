import { useEffect, useState } from "react";
import { Alert, Badge, Button, Card, CardBody, CardHeader, PageContainer } from "../../components/ui";
import { ApiError } from "../../context/AuthContext";
import { OrderDetailResponse, ordersApi } from "../../lib/apiClient";
import { Link } from "../../router/Router";
import { customerOrderPaths, paths } from "../../router/routes";
import { formatCurrency } from "./customer.utils";
import "./OrderConfirmationPage.css";

export function OrderConfirmationPage({ orderId }: { orderId: string }) {
  const [data, setData] = useState<OrderDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    ordersApi
      .get(orderId)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load this order.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [orderId, reloadToken]);

  if (loading) {
    return (
      <PageContainer>
        <p className="order-confirmation__loading" role="status" aria-live="polite">
          Loading your order…
        </p>
      </PageContainer>
    );
  }

  if (error || !data) {
    return (
      <PageContainer>
        <Alert tone="danger" title="Couldn't load order confirmation">
          {error ?? "Unknown error"}
        </Alert>
        <div className="order-confirmation__retry">
          <Button onClick={() => setReloadToken((t) => t + 1)}>Retry</Button>
          <Link to={paths.customerOrders}>
            <Button variant="secondary">Go to your orders</Button>
          </Link>
        </div>
      </PageContainer>
    );
  }

  const { order } = data;
  const currentPricing = order.pricings?.find((p) => p.isCurrent) ?? order.pricings?.[0];

  return (
    <PageContainer>
      <div className="order-confirmation">
        <div className="order-confirmation__badge" aria-hidden="true">
          ✓
        </div>
        <h1 className="order-confirmation__title">Delivery booked</h1>
        <p className="order-confirmation__subtitle">
          Order <strong>{order.orderNumber}</strong> has been created and is on record with the backend as{" "}
          <Badge tone="neutral">{order.status.replace(/_/g, " ")}</Badge>.
        </p>

        <Card className="order-confirmation__card">
          <CardHeader title="Route" />
          <CardBody className="order-confirmation__route">
            <div>
              <p className="order-confirmation__label">Pickup</p>
              <p>{order.pickupAddress}</p>
              <p className="order-confirmation__meta">
                {order.pickupArea.name} · {order.pickupArea.zone.name}
              </p>
            </div>
            <div className="order-confirmation__arrow" aria-hidden="true">
              →
            </div>
            <div>
              <p className="order-confirmation__label">Drop</p>
              <p>{order.dropAddress}</p>
              <p className="order-confirmation__meta">
                {order.dropArea.name} · {order.dropArea.zone.name}
              </p>
            </div>
          </CardBody>
        </Card>

        {currentPricing && (
          <Card className="order-confirmation__card">
            <CardHeader title="Charge" subtitle="As calculated by the pricing engine at booking time" />
            <CardBody>
              <div className="order-confirmation__total">
                <span>Total charge</span>
                <strong>{formatCurrency(currentPricing.totalCharge)}</strong>
              </div>
              <p className="order-confirmation__payment">
                {order.paymentType === "COD" ? "Payable on delivery (COD)" : "Prepaid"}
              </p>
            </CardBody>
          </Card>
        )}

        <p className="order-confirmation__assignment" role="status">
          {order.currentAgentId
            ? "A delivery agent has already been assigned to this order."
            : "We're finding a delivery agent for this order — you'll see it move to \"Picked up\" once one is assigned."}
        </p>

        <div className="order-confirmation__actions">
          <Link to={customerOrderPaths.detail(order.id)}>
            <Button variant="primary">View order details</Button>
          </Link>
          <Link to={customerOrderPaths.tracking(order.id)}>
            <Button variant="secondary">Track this delivery</Button>
          </Link>
          <Link to={paths.customerOrderNew}>
            <Button variant="ghost">Book another delivery</Button>
          </Link>
        </div>
      </div>
    </PageContainer>
  );
}
