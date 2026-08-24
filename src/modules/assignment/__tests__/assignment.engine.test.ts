import test from "node:test";
import assert from "node:assert/strict";
import {
  NearestAvailableAgentStrategy,
  haversineDistanceKm,
  CandidateAgent,
  AssignmentTarget,
} from "../assignment.engine";

const strategy = new NearestAvailableAgentStrategy();

test("haversine distance between identical points is zero", () => {
  assert.equal(haversineDistanceKm(13.08, 80.21, 13.08, 80.21), 0);
});

test("haversine distance is symmetric", () => {
  const a = haversineDistanceKm(13.08, 80.21, 13.1, 80.25);
  const b = haversineDistanceKm(13.1, 80.25, 13.08, 80.21);
  assert.equal(a, b);
});

test("selects the nearest same-zone agent over a farther same-zone agent", () => {
  const target: AssignmentTarget = { zoneId: "north", lat: 13.08, lng: 80.21 };
  const candidates: CandidateAgent[] = [
    { agentId: "near", zoneId: "north", lat: 13.081, lng: 80.211, activeOrderCount: 0, maxActiveOrders: 10 },
    { agentId: "far", zoneId: "north", lat: 13.3, lng: 80.5, activeOrderCount: 0, maxActiveOrders: 10 },
  ];
  const result = strategy.select(target, candidates);
  assert.equal(result.chosen?.agentId, "near");
});

test("prefers an in-zone agent over an out-of-zone agent even if slightly farther", () => {
  const target: AssignmentTarget = { zoneId: "north", lat: 13.08, lng: 80.21 };
  const candidates: CandidateAgent[] = [
    // same zone, ~2km away
    { agentId: "in-zone", zoneId: "north", lat: 13.1, lng: 80.21, activeOrderCount: 0, maxActiveOrders: 10 },
    // different zone, closer physically (~0.1km) but pays the out-of-zone penalty
    { agentId: "out-of-zone", zoneId: "south", lat: 13.081, lng: 80.211, activeOrderCount: 0, maxActiveOrders: 10 },
  ];
  const result = strategy.select(target, candidates);
  assert.equal(result.chosen?.agentId, "in-zone");
});

test("excludes agents who are already at maximum workload capacity", () => {
  const target: AssignmentTarget = { zoneId: "north", lat: 13.08, lng: 80.21 };
  const candidates: CandidateAgent[] = [
    { agentId: "full", zoneId: "north", lat: 13.081, lng: 80.211, activeOrderCount: 10, maxActiveOrders: 10 },
  ];
  const result = strategy.select(target, candidates);
  assert.equal(result.chosen, null);
  assert.match(result.reason, /maximum workload/i);
});

test("returns a clear reason when there are no candidates at all", () => {
  const result = strategy.select({ zoneId: "north", lat: null, lng: null }, []);
  assert.equal(result.chosen, null);
  assert.match(result.reason, /no available agents/i);
});

test("breaks ties between equally-distant same-zone agents using workload", () => {
  const target: AssignmentTarget = { zoneId: "north", lat: 13.08, lng: 80.21 };
  const candidates: CandidateAgent[] = [
    { agentId: "busy", zoneId: "north", lat: 13.081, lng: 80.211, activeOrderCount: 8, maxActiveOrders: 10 },
    { agentId: "idle", zoneId: "north", lat: 13.081, lng: 80.211, activeOrderCount: 0, maxActiveOrders: 10 },
  ];
  const result = strategy.select(target, candidates);
  assert.equal(result.chosen?.agentId, "idle");
});

test("falls back to an out-of-zone agent when no in-zone agent is eligible", () => {
  const target: AssignmentTarget = { zoneId: "north", lat: 13.08, lng: 80.21 };
  const candidates: CandidateAgent[] = [
    { agentId: "south-agent", zoneId: "south", lat: 13.081, lng: 80.211, activeOrderCount: 0, maxActiveOrders: 10 },
  ];
  const result = strategy.select(target, candidates);
  assert.equal(result.chosen?.agentId, "south-agent");
  assert.match(result.reason, /cross-zone/i);
});
