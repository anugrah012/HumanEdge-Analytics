// BRD acceptance test: the LMS must reproduce the workbook's DEMO results.
import { test } from "node:test";
import assert from "node:assert/strict";
import { norms, result, devAreas, DEPTS, SETTINGS0, TRAINEES, MAP0 } from "./psy.ts";

const n = norms(TRAINEES, SETTINGS0), all = [1, 1, 1, 1, 1, 1, 1];
const r2 = (v: number) => Math.round(v * 100) / 100;

test("DEMO-01, all departments open", () => {
  assert.equal(n.batch, false); // 9 fully tested < 10: placeholder norms
  assert.equal(n.kind, "placeholder");
  const r = result(TRAINEES[0].scores!, n, all, SETTINGS0);
  assert.deepEqual(r.fits.map(f => r2(f.fit)), [1.08, 0.8, 0.98, 0.61, 0.85, 1.36, 1.17]);
  assert.equal(r2(r.overall), 1.07);
  assert.deepEqual(r.readiness.map(x => [x.code, r2(x.z), x.met]), [["CHK", 1.08, true], ["PRC", 1.42, true], ["DEP", 1.67, true], ["JDG", 0.42, true]]);
  assert.deepEqual(r.top.map(t => t.dept), ["Credit Officer", "Operation inCharge", "Teller"]);
  assert.deepEqual(r.top.map(t => r2(t.gap!)), [0.19, 0.08, 0.1]); // Teller's gap is to Remittance (#4), not shown
  assert.deepEqual(r.top.map(t => t.close), [true, true, true]);
  assert.equal(r.best!.dept, "Credit Officer");
  assert.match(r.top[0].strong, /^Vigilance \(\+2\.1 SD, weight 3\) and Numerical reasoning \(\+1\.9 SD, weight 3\)/);
  assert.match(r.top[0].weak, /^Service orientation \(−0\.8 SD, weight 1\)/);
});

test("Credit Officer with 0 open positions", () => {
  const vac = [1, 1, 1, 1, 1, 0, 1];
  const r1 = result(TRAINEES[0].scores!, n, vac, SETTINGS0);
  assert.deepEqual(r1.top.map(t => [t.dept, r2(t.fit)]), [["Operation inCharge", 1.17], ["Teller", 1.08], ["Remittance", 0.98]]);
  assert.equal(r1.best!.dept, "Credit Officer"); // best overall ignores vacancies
  const r = result(TRAINEES[1].scores!, n, vac, SETTINGS0);
  assert.deepEqual(r.top.map(t => [t.dept, r2(t.fit)]), [["Marketing", 0.14], ["CSD", -0.15], ["Admin and General Service", -0.21]]);
  assert.equal(r2(r.top[0].gap!), 0.29);
  assert.equal(r.top[0].close, false);
});

test("vacancy edge cases", () => {
  assert.equal(result(TRAINEES[0].scores!, n, [0, 0, 0, 0, 0, 0, 0], SETTINGS0).top.length, 0);
  const r = result(TRAINEES[0].scores!, n, [0, 1, 0, 0, 1, 0, 0], SETTINGS0);
  assert.deepEqual(r.top.map(t => t.dept), ["Admin and General Service", "CSD"]);
  assert.equal(r.top[1].gap, null);
});

test("exact tie: later department ranks higher", () => {
  const twins = [DEPTS[0], { ...DEPTS[0], name: "Teller 2" }];
  assert.deepEqual(result(TRAINEES[0].scores!, n, [1, 1], SETTINGS0, twins).top.map(t => t.dept), ["Teller 2", "Teller"]);
});

test("inactive department is left out", () => {
  const ds = DEPTS.map(d => d.name === "Credit Officer" ? { ...d, active: false } : d);
  const r = result(TRAINEES[0].scores!, n, all, SETTINGS0, ds);
  assert.equal(r.fits.length, 6);
  assert.equal(r.top[0].dept, "Operation inCharge");
});

test("incomplete scores", () => {
  const r = result(TRAINEES[9].scores!, n, all, SETTINGS0);
  assert.equal(r.fitOk, false); assert.equal(r.top.length, 0);
  assert.equal(r.commonOk, false); assert.equal(r.readiness.length, 0);
  assert.equal(norms(TRAINEES, SETTINGS0).n, 9); // partial rows don't enter the batch norms
});

test("batch and pooled norms", () => {
  assert.equal(norms(TRAINEES, { ...SETTINGS0, minBatch: 9 }).kind, "batch");
  const p = norms(TRAINEES, SETTINGS0, { on: true, m: Array(9).fill(70), sd: Array(9).fill(10) });
  assert.equal(p.kind, "pooled"); assert.equal(p.m[0], 70);
});

test("development areas", () => {
  const s = TRAINEES[1].scores!, r = result(s, n, all, SETTINGS0);
  assert.deepEqual(devAreas(s, r.z, DEPTS[5], SETTINGS0).map(d => d.code), ["JDG", "NUM", "VIG", "CMP"]);
});

test("course map drafts", () => {
  assert.equal(MAP0["AML/CFT, STR/SAR and TTR awareness"], "AML/CFT Fundamentals");
  assert.equal(MAP0["Letter of credit (LC) basics"], "Trade Finance: LC and BG");
});
