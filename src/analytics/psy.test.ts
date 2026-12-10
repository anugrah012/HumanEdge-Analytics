// BRD acceptance test: the LMS must reproduce the workbook's DEMO results.
import { test } from "node:test";
import assert from "node:assert/strict";
import { norms, result, devAreas, DEPTS, SETTINGS0, TRAINEES } from "./psy.ts";

const n = norms(TRAINEES, SETTINGS0), all = [1, 1, 1, 1, 1, 1, 1];
const r2 = (v: number) => Math.round(v * 100) / 100;

test("DEMO-01, all departments open", () => {
  assert.equal(n.batch, false); // 9 tested < 10: placeholder norms
  const r = result(TRAINEES[0].scores!, n, all, SETTINGS0);
  assert.deepEqual(r.fits.map(f => r2(f.fit)), [1.08, 0.8, 0.98, 0.61, 0.85, 1.36, 1.17]);
  assert.deepEqual(r.top.map(t => t.dept), ["Credit Officer", "Operation inCharge", "Teller"]);
  assert.equal(r2(r.top[0].gap!), 0.19);
  assert.equal(r.top[0].close, true);
  assert.match(r.top[0].strong, /^Vigilance \(\+2\.1 SD, weight 3\) and Numerical reasoning \(\+1\.9 SD/);
  assert.match(r.top[0].weak, /^Service orientation \(−0\.8 SD, weight 1\)/);
});

test("Credit Officer with 0 open positions", () => {
  const vac = [1, 1, 1, 1, 1, 0, 1];
  assert.deepEqual(result(TRAINEES[0].scores!, n, vac, SETTINGS0).top.map(t => t.dept), ["Operation inCharge", "Teller", "Remittance"]);
  const r = result(TRAINEES[1].scores!, n, vac, SETTINGS0);
  assert.deepEqual(r.top.map(t => [t.dept, r2(t.fit)]), [["Marketing", 0.14], ["CSD", -0.15], ["Admin and General Service", -0.21]]);
  assert.equal(r.top[0].close, false); // gap 0.29
});

test("development areas", () => {
  const s = TRAINEES[1].scores!, r = result(s, n, all, SETTINGS0);
  assert.deepEqual(devAreas(s, r.z, DEPTS[5], SETTINGS0).map(d => d.code), ["JDG", "NUM", "VIG", "CMP"]);
});
