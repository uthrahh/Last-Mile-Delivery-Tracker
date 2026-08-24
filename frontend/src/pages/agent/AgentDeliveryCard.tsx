import { useRef, useState } from "react";
import { Alert, Badge, Button, StatusBadge } from "../../components/ui";
import { ApiError } from "../../context/AuthContext";
import { OrderRecord, ordersApi } from "../../lib/apiClient";
import { Link } from "../../router/Router";
import { agentOrderPaths } from "../../router/routes";
import { FailureReportDialog } from "./FailureReportDialog";
import { canReportFailure, getNextActionLabel, getNextStatus } from "./agent.utils";
import { getCurrentPosition } from "./geolocation";
import "./agent-shared.css";

/**
 * One assigned delivery, shown as a tappable card. Tapping the top area
 * opens the full delivery detail; the action row underneath lets an agent
 * advance (or fail) the delivery right from the list — no detour required
 * for the common case of just moving a parcel to its next stage.
 */
export function AgentDeliveryCard({ order, onChanged }: { order: OrderRecord; onChanged: () => void }) {
  const [advancing, setAdvancing] = useState(false);
  const [showFailDialog, setShowFailDialog] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const nextStatus = getNextStatus(order.status);
  const nextLabel = getNextActionLabel(order.status);
  const canFail = canReportFailure(order.status);

  async function handleAdvance() {
    if (!nextStatus || inFlight.current || advancing) return;
    inFlight.current = true;
    setAdvancing(true);
    setError(null);
    try {
      const fix = await getCurrentPosition();
      await ordersApi.updateStatus(order.id, {
        status: nextStatus,
        ...(fix ? { lat: fix.lat, lng: fix.lng } : {}),
      });
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't update this delivery. Try again.");
    } finally {
      setAdvancing(false);
      inFlight.current = false;
    }
  }

  return (
    <div className="delivery-card">
      <Link to={agentOrderPaths.detail(order.id)} className="delivery-card__top-link">
        <div className="delivery-card__top">
          <div>
            <div className="delivery-card__number">{order.orderNumber}</div>
            <div className="delivery-card__route">
              {order.pickupArea.name} → {order.dropArea.name}
            </div>
            {order.paymentType === "COD" && (
              <span className="delivery-card__cod">
                <Badge tone="warning">Collect COD</Badge>
              </span>
            )}
          </div>
          <StatusBadge status={order.status} />
        </div>
      </Link>

      {error && (
        <div className="delivery-card__error">
          <Alert tone="danger" title="Couldn't update this delivery">
            {error}
          </Alert>
        </div>
      )}

      {(nextStatus || canFail) && (
        <div className="delivery-card__actions">
          {nextStatus && nextLabel && (
            <Button variant="primary" size="sm" onClick={handleAdvance} loading={advancing} disabled={advancing}>
              {nextLabel}
            </Button>
          )}
          {canFail && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowFailDialog(true)}
              disabled={advancing}
            >
              Report failed
            </Button>
          )}
        </div>
      )}

      {canFail && (
        <FailureReportDialog
          order={order}
          open={showFailDialog}
          onClose={() => setShowFailDialog(false)}
          onReported={() => {
            setShowFailDialog(false);
            onChanged();
          }}
        />
      )}
    </div>
  );
}
