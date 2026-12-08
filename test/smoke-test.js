/*
 * Smoke test for the scheduling logic. Run with: node test/smoke-test.js
 *
 * app.js is written for the browser, so we load it into a minimal VM context
 * with stubbed DOM/localStorage, then exercise buildSchedule() directly.
 */
"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ctx = {
  localStorage: { getItem: () => null, setItem: () => {} },
  document: { addEventListener: () => {} },
  console,
};
vm.createContext(ctx);
const src = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
vm.runInContext(
  src + "\n;globalThis.__t = { buildSchedule, state, startOfToday, addDays, dateKey };",
  ctx
);
const t = ctx.__t;
const today = t.startOfToday();
const dayKey = (n) => t.dateKey(t.addDays(today, n));

// Empty state: no days scheduled, no warnings.
let result = t.buildSchedule();
assert.strictEqual(result.byDay.size, 0);
assert.strictEqual(result.warnings.length, 0, "expected no warnings");

// One assignment due in 6 days with a 1-day buffer: 6 work days
// (today through deadline-1), 12 h / 6 days = 2 h per day.
t.state.assignments.push({
  id: "a",
  name: "PS4",
  course: "CS 4140",
  deadline: dayKey(6),
  hours: 12,
});
result = t.buildSchedule();
assert.strictEqual(result.byDay.size, 6);
for (const slot of result.byDay.values()) {
  assert.ok(Math.abs(slot.total - 2) < 1e-9, `expected 2 h/day, got ${slot.total}`);
}
assert.strictEqual(result.warnings.length, 0, "expected no warnings");

// A second 30 h assignment in the same week trips the weekly cap (20 h).
t.state.assignments.push({
  id: "b",
  name: "Essay",
  course: "WRIT",
  deadline: dayKey(6),
  hours: 30,
});
result = t.buildSchedule();
assert.ok(
  result.warnings.some((w) => w.includes("overloaded")),
  "expected an overload warning"
);

// An assignment past its deadline is flagged and adds no scheduled days.
t.state.assignments.push({
  id: "c",
  name: "Late thing",
  course: "X",
  deadline: dayKey(-2),
  hours: 3,
});
result = t.buildSchedule();
assert.ok(result.warnings.some((w) => w.includes("past its deadline")));
assert.strictEqual(result.byDay.size, 6);

console.log("All smoke tests passed.");
