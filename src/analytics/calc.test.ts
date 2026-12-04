import { test } from "node:test";
import assert from "node:assert/strict";
import { rate, deltaPct, weightedAvg, fmtPct, fmtDuration } from "./calc.ts";

test("rate", () => {
  assert.equal(fmtPct(rate(1960, 3468)), "56.5%");
  assert.equal(fmtPct(rate(1214, 3468)), "35.0%");
  assert.equal(fmtPct(rate(1042, 1240)), "84.0%");
  assert.equal(rate(5, 0), null);
  assert.equal(fmtPct(rate(5, 0)), "—");
});

test("deltaPct", () => {
  assert.equal(deltaPct(2486, 2323), 7.0);
  assert.equal(deltaPct(2940, 2801), 5.0);
  assert.equal(deltaPct(90, 100), -10.0);
  assert.equal(deltaPct(1, 0), null);
});

test("weightedAvg", () => {
  const rows = [{ v: 1.6, w: 520 }, { v: 3.8, w: 470 }, { v: 2.9, w: 200 }, { v: 2.2, w: 470 }, { v: 1.9, w: 300 }];
  const avg = weightedAvg(rows, r => r.v, r => r.w)!;
  assert.ok(Math.abs(avg - 4802 / 1960) < 1e-9);
  assert.equal(weightedAvg([], () => 1, () => 1), null);
});

test("fmtDuration", () => {
  assert.equal(fmtDuration(30), "30.0 hrs");
  assert.equal(fmtDuration(60), "2.5 days");
});

import { level, gaps } from "./calc.ts";
test("level bands", () => {
  assert.deepEqual([0, 20, 21, 40, 41, 60, 61, 80, 81, 100].map(level), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
});
test("gaps", () => {
  assert.deepEqual(gaps({ pre: 30, post: 85, required: 4 }), { preL: 2, postL: 5, gain: 3, before: 2, after: 0, closed: 2 });
  assert.deepEqual(gaps({ pre: 30, post: 50, required: 5 }), { preL: 2, postL: 3, gain: 1, before: 3, after: 2, closed: 1 });
  assert.deepEqual(gaps({ pre: 90, post: null, required: 4 }), { preL: 5, postL: null, gain: null, before: 0, after: null, closed: null });
});

import { courseGap, domainGap, groupGap, areaScore } from "./calc.ts";
// BRD worked example: Madhavi, Credit Analysis, two courses at pass 60 / benchmark 80
const A = { benchmark: 80, passMark: 60, pre: 40, post: 84 }, B = { benchmark: 80, passMark: 60, pre: 20, post: 68 };
test("courseGap (layer 1)", () => {
  assert.deepEqual(courseGap(A), { before: 40, after: 0, closed: 40, closure: 100, gain: 44, passed: true, status: "Proficient", alreadyProficient: false, regressed: false });
  assert.deepEqual(courseGap(B), { before: 60, after: 12, closed: 48, closure: 80, gain: 48, passed: true, status: "Passed, gap remains", alreadyProficient: false, regressed: false });
  const ap = courseGap({ benchmark: 80, passMark: 60, pre: 100, post: 92 });
  assert.equal(ap.closure, null); assert.equal(ap.alreadyProficient, true); assert.equal(ap.regressed, true); assert.equal(ap.status, "Proficient");
  assert.equal(courseGap({ benchmark: 80, passMark: 60, pre: 40, post: 56 }).status, "Not passed");
  assert.equal(courseGap({ benchmark: 80, passMark: 60, pre: 40, post: 60 }).status, "Passed, gap remains");
  const t = courseGap({ benchmark: 80, passMark: 60, pre: 40, post: null });
  assert.equal(t.status, "In training"); assert.equal(t.before, 40); assert.equal(t.after, null);
});
test("domainGap (layer 2)", () => {
  const d = domainGap([A, B]);
  assert.equal(d.R, 80); assert.equal(d.pre, 30); assert.equal(d.post, 76); assert.equal(d.before, 50); assert.equal(d.after, 6);
  assert.equal(d.closure, 88); assert.equal(d.status, "Passed, gap remains"); assert.equal(d.lowConfidence, false);
  // clamped per course: 20 above in one course does not cancel a 20-point gap in another
  assert.equal(domainGap([{ benchmark: 80, passMark: 60, pre: 80, post: 100 }, { benchmark: 80, passMark: 60, pre: 40, post: 60 }]).after, 10);
  assert.equal(domainGap([A]).lowConfidence, true);
  assert.equal(domainGap([{ benchmark: 80, passMark: 60, pre: 80, post: 88 }]).closure, null);
  const t = domainGap([{ ...A, post: null }, B]); assert.equal(t.n, 1); assert.equal(t.inTraining, 1);
  assert.equal(domainGap([{ ...A, post: null }]).status, "In training");
  assert.equal(domainGap([]).status, "No data");
});
test("groupGap (layer 3)", () => {
  const g = groupGap([domainGap([A, B]), domainGap([A]), domainGap([{ ...A, post: null }])], 42);
  assert.equal(g.withData, 2); assert.equal(g.groupSize, 42); assert.equal(g.proficient, 1); assert.equal(g.proficientPct, 50);
  assert.equal(g.avgAfter, 3); assert.equal(g.closure, (88 + 40) / (100 + 40) * 100); assert.equal(g.inTraining, 1);
  assert.equal(groupGap([], 10).proficientPct, null);
  assert.equal(areaScore(2), 40);
});

test("org reviews and coverage", async () => {
  const { reviews, coverage } = await import("./calc.ts");
  (globalThis as { location?: unknown }).location = { search: "" };
  const org = await (await import("./service.ts")).getOrg();
  const who = (rows: ReturnType<typeof reviews>, unit: string, title: string) => rows.find(r => r.unit?.name === unit && r.person.title === title)!.review;
  const up = reviews(org, true), def = reviews(org, false);
  assert.deepEqual({ ...coverage(org, up), pct: Math.round(coverage(org, up).pct!) }, { people: 122, reviewed: 112, without: 10, pct: 92, missingHeads: 3 });
  assert.equal(coverage(org, def).without, 11); // + the HR Head, whose reviewer only comes from the list
  const lead = up.find(r => r.unit?.name === "New Road" && r.person.title === "Operations In-charge")!.person.name;
  assert.deepEqual(who(up, "New Road", "Messenger"), { name: lead, role: "Operations In-charge", source: "Uploaded" });
  assert.deepEqual(who(def, "New Road", "Messenger"), { name: "Rajendra Pradhan", role: "Branch Manager", source: "Default" });
  assert.deepEqual(who(up, "Baneshwor", "Branch Manager"), { name: "Anita Shrestha", role: "Cluster Head, Bagmati", source: "Default" });
  assert.equal(who(up, "Birgunj", "Branch Manager").name, null); // Madhesh has no Cluster Head
  assert.equal(who(up, "Human Resources", "Department Head").name, "CEO");
});
