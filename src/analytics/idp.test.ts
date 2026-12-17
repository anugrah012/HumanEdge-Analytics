// "LMS Learning Path Logic" worked examples 1-3 (made-up requirement rows from the spec, real catalog courses).
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPath, course, COURSES, DEPT_REQ, DOMAINS, EMPLOYEES, levelOf, MANDATORY, overdue, pathOf, recompute, requirements, TODAY, type Emp } from "./idp.ts";

const id = (t: string) => COURSES.find(c => c.title === t)!.id, title = (i: string) => COURSES.find(c => c.id === i)!.title;
const [CORE, CREDIT, RISK, HC] = [0, 8, 9, 18].map(i => DOMAINS[i]);
const MAND = ["AML CFT", "BAFIA", "Banking Offence & Punishment Act", "Labour Act", "Cybersecurity"];
const reqs = (need: 0 | 1 | 2, ...ds: string[]) => ds.map(domain => ({ domain, need }));
const titles = (p: ReturnType<typeof buildPath>, reason: string) => p.add.filter(a => a.reason === reason).map(a => title(a.course));

test("example 1, new Trainee Assistant: baseline first, mandatory on joining", () => {
  const e: Emp = { department: "Credit", position: "Trainee Assistant", have: {}, done: [], open: [] };
  const p = buildPath(e, COURSES, MANDATORY, reqs(0, CORE, CREDIT, HC));
  assert.deepEqual(p.baseline, [CORE, CREDIT, HC]);
  assert.deepEqual(titles(p, "gap"), []);
  assert.deepEqual(titles(p, "mandatory"), MAND);
});

test("example 1, after failing the baselines", () => {
  const e: Emp = { department: "Credit", position: "Trainee Assistant", have: { [CORE]: -1, [CREDIT]: -1, [HC]: -1 }, done: [], open: MAND.map(id) };
  const p = buildPath(e, COURSES, MANDATORY, reqs(0, CORE, CREDIT, HC));
  assert.deepEqual(titles(p, "gap"), ["Introduction to Banking", "Foundation of Banking Ethics", "Industry Culture & Skills", "Confident Communication for Bankers", "HRM (Foundations)"]);
  assert.deepEqual(p.gaps, [{ domain: CREDIT, need: 0 }]); // no live Beginner credit course
  assert.deepEqual(titles(p, "mandatory"), []); // already open: not added twice
});

test("example 2, promoted to Officer: nothing completed repeats", () => {
  const done = ["Introduction to Banking", "Foundation of Banking Ethics", "Industry Culture & Skills", "Confident Communication for Bankers", "HRM (Foundations)", ...MAND].map(id);
  const e: Emp = { department: "Credit", position: "Officer", have: { [CORE]: -1, [CREDIT]: -1, [HC]: -1 }, done, open: [] };
  assert.equal(levelOf(e, CORE), 0); // Beginner reached through courses
  const p = buildPath(e, COURSES, MANDATORY, reqs(1, CORE, CREDIT, HC));
  assert.deepEqual(titles(p, "gap"), ["Understanding Credit Management", "Credit: NRB Provisions", "Financial Planning & Analysis"]);
  assert.deepEqual(p.gaps.map(g => g.domain), [CORE, CREDIT, HC].filter(d => d !== CREDIT));
  assert.deepEqual(titles(p, "mandatory"), []);
});

test("example 3, Manager in Risk: lower-level fallback plus a catalog gap", () => {
  const e: Emp = { department: "Risk Management", position: "Manager", have: { [RISK]: -1 }, done: MAND.map(id), open: [] };
  const p = buildPath(e, COURSES, MANDATORY, reqs(2, RISK));
  assert.deepEqual(titles(p, "gap"), ["Risk Management"]);
  assert.deepEqual(p.gaps, [{ domain: RISK, need: 2 }]);
});

test("assessment passed meets the domain; mandatory wins a duplicate", () => {
  const LAWS = DOMAINS[1];
  const e: Emp = { department: "Credit", position: "Officer", have: { [LAWS]: -1, [CORE]: 1 }, done: [], open: [] };
  const p = buildPath(e, COURSES, MANDATORY, reqs(1, LAWS, CORE));
  assert.equal(p.domains.find(d => d.domain === CORE)!.met, true);
  assert.equal(p.add.find(a => a.course === id("AML CFT"))!.reason, "mandatory");
  assert.equal(p.add.filter(a => a.course === id("AML CFT")).length, 1);
});

test("overdue: start deadline and HR deadline", () => {
  const a = { course: "c1", reason: "gap" as const, assignedOn: "2026-01-01", startBy: "2026-01-31", dueBy: "2026-03-01", status: "Not started" as const };
  assert.equal(overdue(a, "2026-01-20"), false);
  assert.equal(overdue(a, "2026-02-01"), true);
  assert.equal(overdue({ ...a, status: "In progress" }, "2026-02-01"), false);
  assert.equal(overdue({ ...a, status: "In progress" }, "2026-03-02"), true);
  assert.equal(overdue({ ...a, status: "Completed" }, "2027-01-01"), false);
});

test("mock: no course assigned twice, nothing completed re-assigned", () => {
  for (const e of EMPLOYEES) {
    const ids = e.assignments.map(a => a.course);
    assert.equal(new Set(ids).size, ids.length, e.name);
  }
});

test("HR changes: removed courses stay out, HR courses survive a requirement change", () => {
  const e = structuredClone(EMPLOYEES.find(x => x.department === "Credit" && x.assignments.some(a => a.reason === "gap" && a.status === "Not started" && course(a.course).domain === "Credit Analysis, Operations & Management"))!);
  const gap = e.assignments.find(a => a.reason === "gap" && a.status === "Not started" && course(a.course).domain === "Credit Analysis, Operations & Management")!;
  e.assignments = e.assignments.filter(a => a !== gap); e.skip = [gap.course];
  assert.ok(!pathOf(e).add.some(x => x.course === gap.course), "skipped course is not re-added");
  e.assignments.push({ course: gap.course, reason: "hr", assignedOn: TODAY, startBy: TODAY, dueBy: null, status: "Not started" });
  recompute(e, TODAY, requirements("Credit", e.position, { ...DEPT_REQ, Credit: ["Risk Management (Operational, Credit & Market)"] }));
  assert.ok(!e.assignments.find(a => a.reason === "hr")!.notRequired, "HR course kept");
  assert.ok(e.assignments.filter(a => a.reason === "gap" && a.status !== "Completed" && course(a.course).domain === "Credit Analysis, Operations & Management").every(a => a.notRequired), "dropped domain's open courses become leftovers");
});
