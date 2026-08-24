import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Dialog,
  ErrorState,
  PageContainer,
  PageHeader,
  Select,
  StatusBadge,
} from "../../components/ui";
import { ApiError } from "../../context/AuthContext";
import {
  AgentWithWorkload,
  OrderDetailResponse,
  OrderStatus,
  adminApi,
  ordersApi,
} from "../../lib/apiClient";
import { DeliveryTimeline } from "../customer/DeliveryTimeline";
import {
  formatCurrency,
  formatDate,
  ORDER_TYPE_LABEL,
  PAYMENT_TYPE_LABEL,
  STATUS_LABEL,
  STATUS_TRANSITIONS,
  ZONE_RELATION_LABEL,
} from "./admin.utils";
import "./AdminOrderDetailPage.css";

export function AdminOrderDetailPage({ orderId }: { orderId: string }) {
  const [data, setData] = useState<OrderDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const [agents, setAgents] = useState<AgentWithWorkload[] | null>(null);
  const [agentsError, setAgentsError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    return ordersApi
      .get(orderId)
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load this order."))
      .finally(() => setLoading(false));
  }, [orderId]);

  const loadAgents = useCallback(() => {
    adminApi
      .listAgents()
      .then((res) => setAgents(res.data))
      .catch((err) => setAgentsError(err instanceof ApiError ? err.message : "Could not load agents."));
  }, []);

  useEffect(() => {
    load();
    loadAgents();
  }, [load, loadAgents]);

  useEffect(() => {
    setNotice(null);
  }, [orderId]);

  if (loading) {
    return (
      <PageContainer>
        <p className="admin-loading" role="status" aria-live="polite">
          Loading order…
        </p>
      </PageContainer>
    );
  }

  if (error || !data) {
    return (
      <PageContainer>
        <ErrorState
          title="Couldn't load this order"
          description={error ?? undefined}
          action={<Button onClick={() => load()}>Retry</Button>}
        />
      </PageContainer>
    );
  }

  const { order, timeline } = data;
  const currentPricing = order.pricings?.find((p) => p.isCurrent) ?? order.pricings?.[0];

  return (
    <PageContainer>
      <PageHeader
        title={order.orderNumber}
        description={`Placed ${formatDate(order.createdAt)}`}
        action={<StatusBadge status={order.status} />}
      />

      {notice && <Alert tone="success" title={notice} />}

      <div className="admin-order-detail">
        <div className="admin-order-detail__main">
          <Card>
            <CardHeader title="Route" />
            <CardBody className="admin-order-detail__route">
              <div>
                <p className="admin-order-detail__label">Pickup</p>
                <p>{order.pickupAddress}</p>
                <p className="admin-order-detail__meta">
                  {order.pickupArea.name} · {order.pickupArea.zone.name}
                </p>
              </div>
              <div className="admin-order-detail__arrow" aria-hidden="true">
                →
              </div>
              <div>
                <p className="admin-order-detail__label">Drop</p>
                <p>{order.dropAddress}</p>
                <p className="admin-order-detail__meta">
                  {order.dropArea.name} · {order.dropArea.zone.name}
                </p>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Package" />
            <CardBody className="admin-order-detail__grid">
              <div>
                <p className="admin-order-detail__label">Dimensions</p>
                <p>
                  {order.lengthCm} × {order.breadthCm} × {order.heightCm} cm
                </p>
              </div>
              <div>
                <p className="admin-order-detail__label">Actual weight</p>
                <p>{order.actualWeightKg} kg</p>
              </div>
              <div>
                <p className="admin-order-detail__label">Chargeable weight</p>
                <p>{order.chargeableWeightKg.toFixed(2)} kg</p>
              </div>
              <div>
                <p className="admin-order-detail__label">Order type</p>
                <p>{ORDER_TYPE_LABEL[order.orderType]}</p>
              </div>
              <div>
                <p className="admin-order-detail__label">Payment</p>
                <p>{PAYMENT_TYPE_LABEL[order.paymentType]}</p>
              </div>
              <div>
                <p className="admin-order-detail__label">Zone relation</p>
                <p>
                  <Badge tone={order.zoneRelation === "INTRA_ZONE" ? "info" : "primary"}>
                    {ZONE_RELATION_LABEL[order.zoneRelation]}
                  </Badge>
                </p>
              </div>
              <div>
                <p className="admin-order-detail__label">Customer ID</p>
                <p className="mono admin-order-detail__mono-id">{order.customerId}</p>
              </div>
              <div>
                <p className="admin-order-detail__label">Current agent</p>
                <p className="mono admin-order-detail__mono-id">{order.currentAgentId ?? "Unassigned"}</p>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Delivery timeline" />
            <CardBody>
              <DeliveryTimeline events={timeline} currentStatus={order.status} />
            </CardBody>
          </Card>
        </div>

        <aside className="admin-order-detail__side">
          {currentPricing && (
            <Card>
              <CardHeader title="Charge" />
              <CardBody>
                <div className="admin-order-detail__total">
                  <span>Total charge</span>
                  <strong>{formatCurrency(currentPricing.totalCharge)}</strong>
                </div>
                <dl className="admin-order-detail__breakdown">
                  <div>
                    <dt>Base charge</dt>
                    <dd>{formatCurrency(currentPricing.baseCharge)}</dd>
                  </div>
                  <div>
                    <dt>Weight charge</dt>
                    <dd>{formatCurrency(currentPricing.weightCharge)}</dd>
                  </div>
                  <div>
                    <dt>COD surcharge</dt>
                    <dd>{formatCurrency(currentPricing.codSurcharge)}</dd>
                  </div>
                </dl>
                {currentPricing.rateCardSnapshot?.name != null && (
                  <p className="admin-order-detail__ratecard">
                    Rate card: {String(currentPricing.rateCardSnapshot.name)}
                  </p>
                )}
              </CardBody>
            </Card>
          )}

          {order.status === "CANCELLED" && order.cancelReason && (
            <Alert tone="warning" title="This order was cancelled">
              {order.cancelReason}
            </Alert>
          )}

          <AssignmentPanel
            orderId={order.id}
            currentAgentId={order.currentAgentId}
            orderStatus={order.status}
            agents={agents}
            agentsError={agentsError}
            onAssigned={(message) => {
              setNotice(message);
              load();
              loadAgents();
            }}
          />

          <StatusOverridePanel
            orderId={order.id}
            currentStatus={order.status}
            onOverridden={(message) => {
              setNotice(message);
              load();
            }}
          />
        </aside>
      </div>
    </PageContainer>
  );
}

function AssignmentPanel({
  orderId,
  currentAgentId,
  orderStatus,
  agents,
  agentsError,
  onAssigned,
}: {
  orderId: string;
  currentAgentId: string | null;
  orderStatus: OrderStatus;
  agents: AgentWithWorkload[] | null;
  agentsError: string | null;
  onAssigned: (message: string) => void;
}) {
  const [selectedAgentId, setSelectedAgentId] = useState("");
  const [assigning, setAssigning] = useState<"auto" | "manual" | null>(null);
  const [assignError, setAssignError] = useState<string | null>(null);

  const availableAgents = useMemo(
    () => (agents ?? []).filter((a) => a.isAvailable && a.user.isActive),
    [agents]
  );

  const terminal = orderStatus === "DELIVERED" || orderStatus === "CANCELLED";
  const alreadyAssigned = !!currentAgentId;
  const disabledReason = terminal
    ? `Order is ${STATUS_LABEL[orderStatus].toLowerCase()} — no agent needed`
    : alreadyAssigned
      ? "Order already has an active agent"
      : null;

  async function handleAutoAssign() {
    setAssigning("auto");
    setAssignError(null);
    try {
      const result = await adminApi.autoAssign(orderId);
      onAssigned(`Auto-assigned to agent ${result.agentId.slice(0, 8)}… — ${result.reason}`);
    } catch (err) {
      setAssignError(err instanceof ApiError ? err.message : "Auto-assignment failed.");
    } finally {
      setAssigning(null);
    }
  }

  async function handleManualAssign() {
    if (!selectedAgentId) {
      setAssignError("Choose an agent first.");
      return;
    }
    setAssigning("manual");
    setAssignError(null);
    try {
      await adminApi.manualAssign(orderId, selectedAgentId);
      onAssigned("Agent manually assigned.");
      setSelectedAgentId("");
    } catch (err) {
      setAssignError(err instanceof ApiError ? err.message : "Manual assignment failed.");
    } finally {
      setAssigning(null);
    }
  }

  return (
    <Card>
      <CardHeader title="Agent assignment" subtitle="Trigger auto-assignment or pick an agent yourself" />
      <CardBody>
        {disabledReason && <p className="admin-order-detail__meta">{disabledReason}</p>}

        {assignError && (
          <Alert tone="danger" title="Assignment failed">
            {assignError}
          </Alert>
        )}
        {agentsError && (
          <Alert tone="warning" title="Couldn't load agent roster">
            {agentsError}
          </Alert>
        )}

        {!disabledReason && (
          <div className="admin-assign-panel">
            <Button
              variant="secondary"
              onClick={handleAutoAssign}
              loading={assigning === "auto"}
              disabled={assigning !== null}
            >
              Trigger auto-assignment
            </Button>

            <div className="admin-assign-panel__divider">or assign manually</div>

            <Select
              aria-label="Choose an agent"
              value={selectedAgentId}
              onChange={(e) => setSelectedAgentId(e.target.value)}
              disabled={assigning !== null}
            >
              <option value="">
                {agents === null
                  ? "Loading agents…"
                  : availableAgents.length === 0
                    ? "No available agents"
                    : "Select an agent"}
              </option>
              {availableAgents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.user.name} — {a.homeZone?.name ?? "no home zone"} ({a.user.email})
                </option>
              ))}
            </Select>
            <Button
              variant="primary"
              onClick={handleManualAssign}
              loading={assigning === "manual"}
              disabled={assigning !== null || !selectedAgentId}
            >
              Assign selected agent
            </Button>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

function StatusOverridePanel({
  orderId,
  currentStatus,
  onOverridden,
}: {
  orderId: string;
  currentStatus: OrderStatus;
  onOverridden: (message: string) => void;
}) {
  const [nextStatus, setNextStatus] = useState<OrderStatus | "">("");
  const [reason, setReason] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const validNextStatuses = STATUS_TRANSITIONS[currentStatus];

  function openConfirm() {
    setFormError(null);
    if (!nextStatus) {
      setFormError("Choose a status to override to.");
      return;
    }
    if (reason.trim().length < 3) {
      setFormError("Give a reason (at least 3 characters) — it's recorded on the order timeline.");
      return;
    }
    setConfirmOpen(true);
  }

  async function handleConfirm() {
    if (!nextStatus) return;
    setSubmitting(true);
    setFormError(null);
    try {
      await ordersApi.overrideStatus(orderId, { status: nextStatus, reason: reason.trim() });
      setConfirmOpen(false);
      onOverridden(`Status overridden to ${STATUS_LABEL[nextStatus]}.`);
      setNextStatus("");
      setReason("");
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not override status.");
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  }

  if (validNextStatuses.length === 0) {
    return (
      <Card>
        <CardHeader title="Status override" />
        <CardBody>
          <p className="admin-order-detail__meta">
            {STATUS_LABEL[currentStatus]} is a terminal state — no further transitions are possible.
          </p>
        </CardBody>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader title="Status override" subtitle="Force a status change with a recorded reason" />
      <CardBody>
        {formError && (
          <Alert tone="danger" title="Can't override yet">
            {formError}
          </Alert>
        )}

        <label className="admin-order-detail__field-label" htmlFor="override-status">
          New status
        </label>
        <Select
          id="override-status"
          value={nextStatus}
          onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
        >
          <option value="">Select a status</option>
          {validNextStatuses.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </Select>

        <label className="admin-order-detail__field-label" htmlFor="override-reason">
          Reason
        </label>
        <textarea
          id="override-reason"
          className="admin-order-detail__textarea"
          placeholder="e.g. Confirmed delivered over phone with customer"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
        />

        <div className="admin-form-actions">
          <Button variant="danger" onClick={openConfirm} disabled={submitting}>
            Override status
          </Button>
        </div>
      </CardBody>

      <Dialog
        open={confirmOpen}
        onClose={() => !submitting && setConfirmOpen(false)}
        title="Confirm status override"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleConfirm} loading={submitting} disabled={submitting}>
              Yes, override status
            </Button>
          </>
        }
      >
        <p>
          This will force the order from <strong>{STATUS_LABEL[currentStatus]}</strong> to{" "}
          <strong>{nextStatus ? STATUS_LABEL[nextStatus] : ""}</strong>, bypassing the normal delivery
          workflow. This action is recorded on the order's timeline and cannot be undone.
        </p>
        <p className="admin-order-detail__meta">Reason: {reason.trim()}</p>
      </Dialog>
    </Card>
  );
}
