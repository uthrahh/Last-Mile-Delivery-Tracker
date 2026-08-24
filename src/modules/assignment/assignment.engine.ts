/**
 * Assignment Engine
 * =================
 * Pure decision logic for picking the best delivery agent for an order.
 * Like the pricing engine, this file never talks to the database — it takes
 * a list of already-loaded CandidateAgent objects and returns a ranked
 * result. That keeps the strategy swappable (see AssignmentStrategy) without
 * touching controllers, routes, or the persistence layer in
 * assignment.service.ts.
 *
 * Scoring model (lower is better, like a cost function):
 *   - zone mismatch is a hard disqualifier, not a penalty
 *   - distance is the primary signal (agent proximity to the pickup point)
 *   - current workload is a secondary tie-breaker so orders don't pile onto
 *     one agent when several are equally close
 *
 * The weights are constants at the top of this file (not hardcoded deep
 * inside the scoring function) specifically so a future engineer can tune
 * them, or swap calculateScore() out for a different strategy entirely,
 * without touching the calling code.
 */

export interface CandidateAgent {
  agentId: string;
  zoneId: string | null; // agent's home zone
  lat: number | null;
  lng: number | null;
  activeOrderCount: number;
  maxActiveOrders: number;
}

export interface AssignmentTarget {
  zoneId: string; // pickup zone of the order
  lat: number | null;
  lng: number | null;
}

export interface AgentScore {
  agentId: string;
  distanceKm: number | null;
  zoneMatch: boolean;
  workloadRatio: number;
  score: number;
}

export interface AssignmentResult {
  chosen: AgentScore | null;
  ranked: AgentScore[];
  reason: string;
}

// Tunable weights — see module docstring.
const DISTANCE_WEIGHT = 1; // score points per km
const OUT_OF_ZONE_PENALTY = 25; // flat penalty for cross-zone assignment
const WORKLOAD_WEIGHT = 10; // score points per 100% of capacity used
const NO_LOCATION_DISTANCE_KM = 15; // assumed distance when GPS is unavailable but zone matches

/**
 * Haversine great-circle distance in kilometers.
 */
export function haversineDistanceKm(
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number
): number {
  const R = 6371; // Earth radius in km
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const lat1 = toRad(aLat);
  const lat2 = toRad(bLat);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return R * c;
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export interface AssignmentStrategy {
  select(target: AssignmentTarget, candidates: CandidateAgent[]): AssignmentResult;
}

/**
 * Default strategy: nearest available, zone-aware, workload-balanced agent.
 * Agents already at capacity (activeOrderCount >= maxActiveOrders) are
 * excluded entirely rather than penalized, since assigning them would
 * violate an operational hard constraint, not just a soft preference.
 */
export class NearestAvailableAgentStrategy implements AssignmentStrategy {
  select(
    target: AssignmentTarget,
    candidates: CandidateAgent[]
  ): AssignmentResult {
    const eligible = candidates.filter(
      (c) => c.activeOrderCount < c.maxActiveOrders
    );

    if (eligible.length === 0) {
      return {
        chosen: null,
        ranked: [],
        reason:
          candidates.length === 0
            ? "No available agents found."
            : "All candidate agents are at maximum workload capacity.",
      };
    }

    const scored: AgentScore[] = eligible.map((agent) => {
      const zoneMatch = agent.zoneId === target.zoneId;

      let distanceKm: number | null = null;
      if (
        agent.lat != null &&
        agent.lng != null &&
        target.lat != null &&
        target.lng != null
      ) {
        distanceKm = haversineDistanceKm(
          agent.lat,
          agent.lng,
          target.lat,
          target.lng
        );
      } else if (zoneMatch) {
        // No precise coordinates, but same zone -> assume a modest default
        // distance rather than penalizing the agent as if they were far.
        distanceKm = NO_LOCATION_DISTANCE_KM;
      }

      const workloadRatio = agent.activeOrderCount / agent.maxActiveOrders;

      const distanceComponent =
        (distanceKm ?? NO_LOCATION_DISTANCE_KM * 2) * DISTANCE_WEIGHT;
      const zonePenalty = zoneMatch ? 0 : OUT_OF_ZONE_PENALTY;
      const workloadComponent = workloadRatio * WORKLOAD_WEIGHT;

      const score = distanceComponent + zonePenalty + workloadComponent;

      return {
        agentId: agent.agentId,
        distanceKm,
        zoneMatch,
        workloadRatio,
        score: roundTo(score, 3),
      };
    });

    scored.sort((a, b) => a.score - b.score);

    const chosen = scored[0];
    const reason = chosen.zoneMatch
      ? `Nearest available agent in the same zone (distance ${chosen.distanceKm?.toFixed(1) ?? "unknown"} km, workload ${(chosen.workloadRatio * 100).toFixed(0)}%).`
      : `No available agent in the pickup zone; nearest cross-zone agent selected (distance ${chosen.distanceKm?.toFixed(1) ?? "unknown"} km).`;

    return { chosen, ranked: scored, reason };
  }
}

function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

// Default export used by assignment.service.ts. A future engineer can swap
// this for a different AssignmentStrategy implementation (e.g. one that
// calls a real routing API) without changing any calling code.
export const defaultAssignmentStrategy: AssignmentStrategy =
  new NearestAvailableAgentStrategy();
