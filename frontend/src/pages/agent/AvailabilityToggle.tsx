import { useState } from "react";
import { Alert } from "../../components/ui";
import { ApiError } from "../../context/AuthContext";
import { AgentProfile, agentsApi } from "../../lib/apiClient";
import "./agent-shared.css";

/**
 * Big, obvious online/offline switch. Writes straight through to
 * PATCH /agents/me/availability — no local-only state that could drift
 * from what the assignment engine actually sees.
 */
export function AvailabilityToggle({
  profile,
  onChanged,
  compact = false,
}: {
  profile: AgentProfile;
  onChanged: (updated: AgentProfile) => void;
  compact?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (pending) return;
    setPending(true);
    setError(null);
    const next = !profile.isAvailable;
    try {
      const updated = await agentsApi.updateAvailability(next);
      onChanged(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't update your availability. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={`availability-toggle${compact ? " availability-toggle--compact" : ""}`}>
      <div className="availability-toggle__row">
        <div className="availability-toggle__text">
          <p className="availability-toggle__label">
            {profile.isAvailable ? "You're online" : "You're offline"}
          </p>
          {!compact && (
            <p className="availability-toggle__hint">
              {profile.isAvailable
                ? "New deliveries can be assigned to you."
                : "You won't be assigned new deliveries."}
            </p>
          )}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={profile.isAvailable}
          aria-label="Toggle availability for new deliveries"
          className={`availability-toggle__switch${profile.isAvailable ? " availability-toggle__switch--on" : ""}`}
          onClick={toggle}
          disabled={pending}
        >
          <span className="availability-toggle__knob" aria-hidden="true" />
        </button>
      </div>
      {error && <Alert tone="danger" title="Couldn't update availability">{error}</Alert>}
    </div>
  );
}
