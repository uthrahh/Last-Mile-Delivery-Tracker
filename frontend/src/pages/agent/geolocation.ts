/**
 * Thin wrapper around the browser Geolocation API. Never invents
 * coordinates — every call either resolves with a real device GPS fix or
 * resolves `null` (permission denied, unsupported browser, timeout). The
 * caller decides whether `null` blocks the action or is simply omitted.
 */
export interface GeoFix {
  lat: number;
  lng: number;
}

export function getCurrentPosition(options?: PositionOptions): Promise<GeoFix | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000, ...options }
    );
  });
}

/** True only when the API exists — used to decide whether to show location UI at all. */
export function isGeolocationSupported(): boolean {
  return typeof navigator !== "undefined" && !!navigator.geolocation;
}
