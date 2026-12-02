import test from "node:test";
import assert from "node:assert/strict";
import {
  deliveryFee,
  estimate,
  initialPlan,
  machineFor,
  validSlot,
} from "../lib/rental.ts";

test("A deep pit requires a backhoe only when the entrance permits it", () => {
  for (const gate of [1.8, 2, 2.4]) {
    const result = machineFor({ ...initialPlan, job: "pit", depth: 4, gate });
    assert.equal(result.machine, "mini");
    assert.ok(result.note);
  }
  assert.equal(
    machineFor({ ...initialPlan, job: "pit", depth: 4, gate: 2.5 }).machine,
    "backhoe",
  );
  assert.equal(machineFor({ ...initialPlan, depth: 2 }).machine, "mini");
});
test("Attachments and round-trip delivery are separate from operator-inclusive rent", () => {
  assert.equal(deliveryFee(true, 18), 1500);
  assert.equal(deliveryFee(false, 18), 2400);
  const bill = estimate(
    { ...initialPlan, shift: "multi", days: 2, hammer: true, auger: true },
    2400,
  );
  assert.deepEqual(bill, {
    hours: 16,
    rental: 16000,
    hammer: 4800,
    auger: 1600,
    delivery: 2400,
    total: 24800,
  });
  const half = estimate({ ...initialPlan, shift: "half", auger: true }, 1500);
  assert.equal(half.total, 6900);
  assert.equal(estimate(initialPlan, 1500).total, 9500);
});
test("Invalid dates, past bookings and impossible hours are rejected", () => {
  assert.equal(validSlot("2001-03-20", "09:00"), false);
  assert.equal(validSlot("2099-02-31", "09:00"), false);
  assert.equal(validSlot("2099-03-20", "24:00"), false);
  assert.equal(validSlot("2099-03-20", "09:00"), true);
});
