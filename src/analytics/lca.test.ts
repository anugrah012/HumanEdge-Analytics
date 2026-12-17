// BRD "Learning Curve Analytics" 11.5 tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { at, behind, cohort, confidence, fit, horizon, needed, perDoubling, plateau } from "./lca.ts";

const EX = [42, 56, 59, 67, 70, 76, 74, 79, 81, 80]; // BRD 6.5
const near = (a: number, b: number, d: number) => assert.ok(Math.abs(a - b) <= d, `${a} not within ${d} of ${b}`);

test("reproduces the worked example", () => {
  const f = fit(EX);
  near(f.A, 62.9, 0.05); near(f.b, 0.499, 0.001);
  near(f.r2, 0.955, 0.001); // accuracy scale, as in the reference implementation (11.3)
  near(perDoubling(f.b), 0.29, 0.005);
  near(at(f, 1), 37.1, 0.1); near(at(f, 10), 80.1, 0.1);
  near(at(f, 11), 81, 0.5); near(at(f, 20), 86, 0.5);
});

test("zero gap: a perfect score still fits, and the substitution is recorded", () => {
  const f = fit([60, 75, 85, 92, 100]);
  assert.equal(f.zeroFilled, true);
  assert.ok(Number.isFinite(f.A) && Number.isFinite(f.b));
});

test("minimum data and confidence label", () => {
  assert.equal(confidence(4), "Not enough data");
  assert.equal(confidence(5), "Low confidence");
  assert.equal(confidence(7), "Low confidence");
  assert.equal(confidence(8), "");
});

test("projection limit: never above L, never past 1.5 × observed", () => {
  const f = fit(EX);
  assert.equal(horizon(10), 15);
  for (let N = 1; N <= 1000; N *= 2) assert.ok(at(f, N) <= 100);
  assert.ok(at({ ...f, A: -5 }, 3) <= 100);
});

test("readiness, plateau, cohort minimum, support flag", () => {
  const f = fit(EX);
  assert.equal(needed(f, 80), 10); // 100 − 62.9·N^−0.499 ≥ 80
  assert.equal(needed(f, 100), null);
  assert.equal(plateau(f, 10), true); // about 1 point between 9 and 10, less after
  assert.equal(plateau(f, 2), false);
  assert.equal(cohort(Array.from({ length: 29 }, () => EX)).means.length, 0);
  const c = cohort(Array.from({ length: 30 }, () => EX));
  assert.equal(c.means.length, 10); near(c.fit!.b, 0.499, 0.001);
  assert.equal(behind([42, 56, 59, 50, 52], c.fit), true);
  assert.equal(behind([42, 56, 59, 50, 70], c.fit), false); // only one point behind
});
