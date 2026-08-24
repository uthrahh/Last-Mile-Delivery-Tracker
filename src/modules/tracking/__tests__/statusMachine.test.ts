import test from "node:test";
import assert from "node:assert/strict";
import { assertValidTransition, isTerminal } from "../statusMachine";

test("allows the standard happy-path lifecycle", () => {
  assert.doesNotThrow(() => assertValidTransition("CREATED", "PICKED_UP"));
  assert.doesNotThrow(() => assertValidTransition("PICKED_UP", "IN_TRANSIT"));
  assert.doesNotThrow(() => assertValidTransition("IN_TRANSIT", "OUT_FOR_DELIVERY"));
  assert.doesNotThrow(() => assertValidTransition("OUT_FOR_DELIVERY", "DELIVERED"));
});

test("rejects skipping states", () => {
  assert.throws(() => assertValidTransition("CREATED", "DELIVERED"));
  assert.throws(() => assertValidTransition("CREATED", "OUT_FOR_DELIVERY"));
});

test("rejects transitions out of terminal states", () => {
  assert.throws(() => assertValidTransition("DELIVERED", "CREATED"));
  assert.throws(() => assertValidTransition("CANCELLED", "PICKED_UP"));
});

test("allows FAILED -> CREATED as the reschedule re-queue path", () => {
  assert.doesNotThrow(() => assertValidTransition("FAILED", "CREATED"));
});

test("rejects FAILED -> anything other than CREATED", () => {
  assert.throws(() => assertValidTransition("FAILED", "DELIVERED"));
  assert.throws(() => assertValidTransition("FAILED", "OUT_FOR_DELIVERY"));
});

test("DELIVERED and CANCELLED are terminal", () => {
  assert.equal(isTerminal("DELIVERED"), true);
  assert.equal(isTerminal("CANCELLED"), true);
  assert.equal(isTerminal("CREATED"), false);
});
