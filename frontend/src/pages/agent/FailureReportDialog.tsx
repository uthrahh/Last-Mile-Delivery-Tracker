import { useRef, useState } from "react";
import { Alert, Button, Dialog } from "../../components/ui";
import { ApiError } from "../../context/AuthContext";
import { OrderRecord, ordersApi } from "../../lib/apiClient";
import { getCurrentPosition } from "./geolocation";
import "./agent-shared.css";

/**
 * The Failed-delivery workflow: agent reports why an attempt couldn't be
 * completed. Requires a reason (mirrors the backend's own validation for
 * the `FAILED` transition) and best-effort attaches the device's current
 * GPS fix — never a fabricated one.
 */
export function FailureReportDialog({
  order,
  open,
  onClose,
  onReported,
}: {
  order: OrderRecord;
  open: boolean;
  onClose: () => void;
  onReported: () => void;
}) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  async function handleSubmit() {
    if (inFlight.current || submitting) return;
    if (reason.trim().length < 3) {
      setError("Give a short reason (at least 3 characters) so the customer knows what happened.");
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const fix = await getCurrentPosition();
      await ordersApi.updateStatus(order.id, {
        status: "FAILED",
        failureReason: reason.trim(),
        ...(fix ? { lat: fix.lat, lng: fix.lng } : {}),
      });
      setReason("");
      onReported();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't report this delivery as failed. Try again.");
    } finally {
      setSubmitting(false);
      inFlight.current = false;
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={`Report failed delivery — ${order.orderNumber}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Never mind
          </Button>
          <Button variant="danger" onClick={handleSubmit} loading={submitting} disabled={submitting}>
            Confirm failed attempt
          </Button>
        </>
      }
    >
      <div className="agent-failure-form">
        {error && (
          <Alert tone="danger" title="Couldn't submit">
            {error}
          </Alert>
        )}
        <label className="agent-failure-form__label" htmlFor="failure-reason">
          What went wrong?
        </label>
        <textarea
          id="failure-reason"
          className="agent-failure-form__textarea"
          placeholder="e.g. Customer not available at address, gate locked, wrong address…"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          autoFocus
          aria-required="true"
          aria-invalid={!!error}
        />
      </div>
    </Dialog>
  );
}
