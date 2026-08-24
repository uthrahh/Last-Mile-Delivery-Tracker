import { useEffect, useState } from "react";
import { Alert, Button, Card, CardBody, CardHeader, ErrorState, PageContainer, PageHeader } from "../../components/ui";
import { ApiError } from "../../context/AuthContext";
import { AgentProfile, agentsApi } from "../../lib/apiClient";
import { AvailabilityToggle } from "./AvailabilityToggle";
import { formatRelativeTime } from "./agent.utils";
import { getCurrentPosition, isGeolocationSupported } from "./geolocation";
import "./agent-shared.css";

/**
 * Where an agent goes online/offline for new assignments and pushes a real
 * GPS fix to the assignment engine. Both writes go straight through to the
 * backend — nothing here is simulated or cached client-side.
 */
export function AgentAvailabilityPage() {
  const [profile, setProfile] = useState<AgentProfile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);

  const [updatingLocation, setUpdatingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    agentsApi
      .me()
      .then((p) => {
        if (!cancelled) setProfile(p);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof ApiError ? err.message : "Couldn't load your profile.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  async function handleUpdateLocation() {
    if (updatingLocation) return;
    setUpdatingLocation(true);
    setLocationError(null);
    setLocationNotice(null);
    try {
      const fix = await getCurrentPosition();
      if (!fix) {
        setLocationError(
          "Couldn't get a GPS fix. Make sure location access is allowed for this site and try again."
        );
        return;
      }
      const updated = await agentsApi.updateLocation(fix.lat, fix.lng);
      setProfile(updated);
      setLocationNotice("Location updated.");
    } catch (err) {
      setLocationError(err instanceof ApiError ? err.message : "Couldn't update your location. Try again.");
    } finally {
      setUpdatingLocation(false);
    }
  }

  if (loadError) {
    return (
      <PageContainer>
        <PageHeader title="Availability" />
        <ErrorState
          title="Couldn't load your profile"
          description={loadError}
          action={<Button onClick={() => setReloadToken((t) => t + 1)}>Retry</Button>}
        />
      </PageContainer>
    );
  }

  if (loading || !profile) {
    return (
      <PageContainer>
        <PageHeader title="Availability" />
        <p className="agent-empty-note" role="status" aria-live="polite">
          Loading…
        </p>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader title="Availability" description="Control whether you're eligible for new deliveries." />

      <Card>
        <CardBody>
          <AvailabilityToggle profile={profile} onChanged={setProfile} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Current location"
          subtitle="Used by the assignment engine to route nearby deliveries to you."
        />
        <CardBody>
          {!isGeolocationSupported() && (
            <Alert tone="warning" title="Location isn't available on this device">
              Your browser doesn't support location — new deliveries can still reach you, but distance-based
              assignment won't account for where you are.
            </Alert>
          )}

          {locationError && (
            <Alert tone="danger" title="Couldn't update location">
              {locationError}
            </Alert>
          )}
          {locationNotice && <Alert tone="success" title={locationNotice} />}

          <dl className="agent-location__grid">
            <div>
              <dt className="order-detail__label">Latitude</dt>
              <dd>{profile.currentLat != null ? profile.currentLat.toFixed(5) : "Not set"}</dd>
            </div>
            <div>
              <dt className="order-detail__label">Longitude</dt>
              <dd>{profile.currentLng != null ? profile.currentLng.toFixed(5) : "Not set"}</dd>
            </div>
            <div>
              <dt className="order-detail__label">Last updated</dt>
              <dd>{profile.lastLocationAt ? formatRelativeTime(profile.lastLocationAt) : "Never"}</dd>
            </div>
          </dl>

          <Button
            variant="primary"
            onClick={handleUpdateLocation}
            loading={updatingLocation}
            disabled={updatingLocation || !isGeolocationSupported()}
          >
            Update to my current location
          </Button>
        </CardBody>
      </Card>
    </PageContainer>
  );
}
