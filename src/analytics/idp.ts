// Individual Development Planning: the learning-path engine from "LMS Learning Path Logic" (9 Dec 2026),
// plus mock employees for the prototype. Swap the mock for the real API; keep buildPath.
// Tested in idp.test.ts against the spec's three worked examples.

export const LEVELS = ["Beginner", "Intermediate", "Advanced"] as const;
export type Lvl = 0 | 1 | 2;
/** Assessed level per domain: undefined = no baseline yet, -1 = tested but no tier passed. */
export type Have = Partial<Record<string, Lvl | -1>>;

export const POSITIONS: { name: string; level: 1 | 2 | 3 | 4 }[] = [
  { name: "Executive", level: 1 }, { name: "Manager", level: 2 }, { name: "Assistant Manager", level: 2 },
  { name: "Officer", level: 3 }, { name: "Junior Officer", level: 3 }, { name: "Senior Assistant", level: 3 },
  { name: "Assistant", level: 4 }, { name: "Junior Assistant", level: 4 }, { name: "Trainee Assistant", level: 4 },
];
/** level_rule: L4 Beginner, L3 Intermediate, L2 and L1 Advanced. */
export const LEVEL_RULE: Record<number, Lvl> = { 1: 2, 2: 2, 3: 1, 4: 0 };
export const target = (position: string): Lvl => LEVEL_RULE[POSITIONS.find(p => p.name === position)!.level];

export const DEPARTMENTS = ["Remittance", "Branch Management", "Organization Management", "Cash", "Credit", "Operations", "Risk Management", "Customer Service", "Human Resource"];
export const DOMAINS = ["Core Banking Fundamentals", "Banking Laws, Regulation & Governance", "Legal, Compliance & Documentation", "Banking Operations Management", "Payment Systems & Remittances", "Retail & Consumer Banking", "Corporate & Institutional Banking", "Treasury, Global Markets & ALM", "Credit Analysis, Operations & Management", "Risk Management (Operational, Credit & Market)", "Banking Technology & Digital Transformation", "Data Analytics & Business Intelligence", "Customer Experience & Relationship Management", "Sales, Marketing & Distribution Excellence", "Trade Finance & International Banking", "ESG, Sustainable & Inclusive Banking", "Strategic Leadership & Change Management", "Product Innovation & Fintech Integration", "Human Capital, Ethics & Organizational Culture"];
const D = (i: number) => DOMAINS[i];

export type Course = { id: string; title: string; domain: string; level: Lvl; status: "live" | "in_development" | "upcoming"; seq: number; minutes: number };
// Live counts per domain and level match the spec's catalog table (21 live). Titles the spec doesn't name are placeholders.
const C: [string, number, Lvl, Course["status"]?][] = [
  ["Introduction to Banking", 0, 0],
  ["AML CFT", 1, 1], ["BAFIA", 1, 1], ["Banking Offence & Punishment Act", 1, 1], ["Unified Directive No. 5", 1, 1], ["NRB Directives Overview", 1, 1],
  ["Labour Act", 2, 1],
  ["Cash & Teller Management", 3, 0],
  ["Treasury Basics", 7, 0], ["Asset Liability Management", 7, 1],
  ["Understanding Credit Management", 8, 1], ["Credit: NRB Provisions", 8, 1], ["Financial Planning & Analysis", 8, 1],
  ["Risk Management", 9, 1],
  ["Cybersecurity", 10, 0],
  ["Trade Finance (Basic)", 14, 1],
  ["Sustainable Banking", 15, 1],
  ["Foundation of Banking Ethics", 18, 0], ["Industry Culture & Skills", 18, 0], ["Confident Communication for Bankers", 18, 0], ["HRM (Foundations)", 18, 0],
  ["Remittance Operations", 4, 0, "in_development"], ["Retail Lending Products", 5, 0, "in_development"], ["Advanced Credit Risk", 8, 2, "upcoming"],
  ["Customer Relationship Essentials", 12, 0, "upcoming"], ["Leading Change in Banks", 16, 2, "upcoming"], ["Data for Bankers", 11, 0, "upcoming"],
];
export const COURSES: Course[] = C.map(([title, d, level, status = "live"], i) => ({ id: `c${i + 1}`, title, domain: D(d), level, status, seq: i + 1, minutes: 45 + (i * 17) % 75 }));
const cid = (title: string) => COURSES.find(c => c.title === title)!.id;
export const course = (id: string) => COURSES.find(c => c.id === id)!;

export type Mandatory = { course: string; scope: "all" | "department" | "position" | "department_and_position"; department?: string; position?: string };
export const MANDATORY: Mandatory[] = ["AML CFT", "BAFIA", "Banking Offence & Punishment Act", "Labour Act", "Cybersecurity"].map(t => ({ course: cid(t), scope: "all" }));

// ponytail: placeholder requirement rows. The department/position document isn't loaded yet (spec open items 1-2):
// every position in a department needs the core domains plus the department's own, at level_rule's proficiency.
export const CORE = [0, 1, 18].map(D);
const DEPT_DOMAINS: Record<string, number[]> = {
  Remittance: [4, 12], "Branch Management": [3, 12, 16], "Organization Management": [16, 11], Cash: [3, 10], Credit: [8, 9],
  Operations: [3, 2, 10], "Risk Management": [9, 2], "Customer Service": [12, 5], "Human Resource": [2],
};
/** Department's own required domains (on top of CORE). HR edits these; the level comes from level_rule. */
export type DeptReq = Record<string, string[]>;
export const DEPT_REQ: DeptReq = Object.fromEntries(Object.entries(DEPT_DOMAINS).map(([d, is]) => [d, is.map(D)]));
export type Req = { domain: string; need: Lvl };
export const requirements = (dept: string, position: string, map = DEPT_REQ): Req[] => [...CORE, ...map[dept]].map(domain => ({ domain, need: target(position) }));

// ======================= engine =======================
export type Reason = "gap" | "mandatory" | "baseline" | "self" | "hr";
/** skip: courses HR removed from the plan, never re-added by the engine. */
export type Emp = { department: string; position: string; have: Have; done: string[]; open: string[]; skip?: string[] };
export type DomainState = { domain: string; need: Lvl; level: Lvl | -1 | undefined; met: boolean; baseline: boolean; catalogGap: boolean };
export type Path = { domains: DomainState[]; add: { course: string; reason: Reason }[]; baseline: string[]; gaps: Req[] };

const live = (cat: Course[], domain: string) => cat.filter(c => c.status === "live" && c.domain === domain);
/** Current level: the higher of the assessed tier and the highest level whose live courses are all done (never lowered). */
export function levelOf(e: Pick<Emp, "have" | "done">, domain: string, cat = COURSES): Lvl | -1 | undefined {
  const l = live(cat, domain);
  let byCourses: Lvl | -1 = -1;
  for (const v of [0, 1, 2] as Lvl[]) if (l.some(c => c.level === v) && l.every(c => c.level > v || e.done.includes(c.id))) byCourses = v;
  const a = e.have[domain];
  return a === undefined && byCourses === -1 ? undefined : Math.max(a ?? -1, byCourses) as Lvl | -1;
}

/** build_path for one employee (spec "Path generation rules", steps 1-7). Returns only what to add; never removes. */
export function buildPath(e: Emp, cat = COURSES, rules = MANDATORY, req = requirements(e.department, e.position)): Path {
  const add = new Map<string, Reason>(), baseline: string[] = [], gaps: Req[] = [], domains: DomainState[] = [];
  const free = (id: string) => !e.done.includes(id) && !e.open.includes(id) && !e.skip?.includes(id);
  for (const { domain, need } of req) {
    const l = live(cat, domain), level = levelOf(e, domain, cat);
    const catalogGap = !l.some(c => c.level === need);
    // no result yet: baseline assessment first, gap courses once the result is in
    if (e.have[domain] === undefined && level === undefined) { baseline.push(domain); domains.push({ domain, need, level, met: false, baseline: true, catalogGap }); continue; }
    const met = (level ?? -1) >= need;
    domains.push({ domain, need, level, met, baseline: false, catalogGap: !met && catalogGap });
    if (met) continue;
    if (catalogGap) gaps.push({ domain, need });
    for (const c of l.filter(c => c.level <= need && free(c.id)).sort((a, b) => a.level - b.level || a.seq - b.seq)) add.set(c.id, "gap");
  }
  for (const m of rules) {
    const hit = m.scope === "all" || (m.scope === "department" && m.department === e.department) || (m.scope === "position" && m.position === e.position) || (m.department === e.department && m.position === e.position);
    if (hit && free(m.course)) add.set(m.course, "mandatory"); // mandatory wins over gap
  }
  return { domains, add: [...add].map(([course, reason]) => ({ course, reason })), baseline, gaps };
}

// ======================= assignments, deadlines =======================
export type Status = "Not started" | "In progress" | "Completed";
export type Assignment = { course: string; reason: Reason; assignedOn: string; startBy: string; dueBy: string | null; status: Status; startedOn?: string; completedOn?: string; notRequired?: boolean };
export const addDays = (iso: string, n: number) => { const d = new Date(iso); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
export const START_DAYS = 30; // start_by = assigned_on + 30 days (spec open item 5)
/** Overdue: not started by start_by, or not completed by HR's due_by. */
export const overdue = (a: Assignment, today: string) => a.status !== "Completed" && ((a.status === "Not started" && today > a.startBy) || (!!a.dueBy && today > a.dueBy));

export type Event = { on: string; event: "Joined" | "Promotion" | "Transfer"; department: string; position: string };
export type Employee = Emp & { id: number; name: string; joinedOn: string; history: Event[]; assignments: Assignment[]; reviewedOn?: string; remindedOn?: string; checkIn?: { on: string; note: string } };

/** The path from the employee's current assignments (open and done read from them, not the stored lists). */
export const pathOf = (e: Employee, req = requirements(e.department, e.position)) =>
  buildPath({ ...e, open: e.assignments.filter(a => a.status !== "Completed").map(a => a.course), done: e.assignments.filter(a => a.status === "Completed").map(a => a.course) }, COURSES, MANDATORY, req);

/** Run the engine on an event (mutates e): add what the path needs, assigned on `on`; label open courses the role no longer needs. HR-added courses always stay. */
export function recompute(e: Employee, on: string, req = requirements(e.department, e.position), due: () => string | null = () => null) {
  const p = pathOf(e, req);
  const need = new Set([...p.add.map(x => x.course), ...req.flatMap(q => live(COURSES, q.domain).filter(c => c.level <= q.need).map(c => c.id)), ...MANDATORY.map(m => m.course)]);
  for (const a of e.assignments) if (a.status !== "Completed" && a.reason !== "hr") a.notRequired = !need.has(a.course) || undefined;
  for (const x of p.add) e.assignments.push({ course: x.course, reason: x.reason, assignedOn: on, startBy: addDays(on, START_DAYS), dueBy: due(), status: "Not started" });
  return p;
}

// ======================= mock employees =======================
const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const FIRST = ["Aarav", "Sita", "Bibek", "Prakriti", "Suman", "Anisha", "Rohan", "Kritika", "Nabin", "Pooja", "Saurav", "Asmita", "Bikash", "Sabina", "Dipesh", "Manisha", "Kiran", "Srijana", "Ramesh", "Shristi", "Ujjwal", "Rachana", "Pratik", "Nisha", "Sagar", "Barsha"];
const LAST = ["Shrestha", "Sharma", "Adhikari", "Gurung", "Thapa", "Karki", "Poudel", "Rai", "Tamang", "Maharjan", "Bhattarai", "KC", "Joshi", "Lama", "Basnet", "Khadka"];
export const TODAY = new Date().toISOString().slice(0, 10);

/** Walks each employee through join, a baseline result, progress and maybe a promotion or transfer, running the engine at every event. */
function simulate(): Employee[] {
  const r = rng(97), pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  return Array.from({ length: 150 }, (_, i) => {
    let department = pick(DEPARTMENTS), position = pick(r() < 0.2 ? POSITIONS.slice(0, 3) : POSITIONS.slice(3)).name;
    const joinedOn = addDays(TODAY, -Math.floor(40 + r() * 700)), history: Event[] = [{ on: joinedOn, event: "Joined", department, position }];
    const e: Employee = { id: i + 1, name: `${FIRST[(i * 7 + 3) % FIRST.length]} ${LAST[(i * 5 + 1) % LAST.length]}`, department, position, joinedOn, history, have: {}, done: [], open: [], assignments: [] };
    // a role change: open courses the new role no longer needs stay open, labelled not required, until HR closes them
    const run = (on: string) => { e.department = department; e.position = position; return recompute(e, on, undefined, () => (r() < 0.7 ? addDays(on, 60 + Math.floor(r() * 120)) : null)); };
    const keen = 0.55 + r() * 0.45; // how engaged this employee is
    const progress = (from: string, to: string) => {
      for (const a of e.assignments) {
        if (a.status !== "Not started" || a.notRequired || r() > keen) continue;
        const s = addDays(a.assignedOn > from ? a.assignedOn : from, Math.floor(r() * 45));
        if (s > to) continue;
        a.status = "In progress"; a.startedOn = s;
        const c = addDays(s, 5 + Math.floor(r() * 40));
        if (c <= to && r() < keen + 0.2) { a.status = "Completed"; a.completedOn = c; }
      }
    };
    // baseline results arrive a week after joining; some never sit it
    run(joinedOn);
    const sit = () => { for (const q of requirements(department, position)) if (e.have[q.domain] === undefined && r() > 0.06) e.have[q.domain] = r() < 0.55 ? -1 : r() < 0.8 ? 0 : 1; };
    if (r() > 0.08) sit();
    const mid = addDays(joinedOn, Math.floor((new Date(TODAY).getTime() - new Date(joinedOn).getTime()) / 864e5 * (0.4 + r() * 0.3)));
    run(addDays(joinedOn, 7)); progress(joinedOn, mid);
    // a promotion or transfer for about a third
    const m = r();
    if (m < 0.2 && POSITIONS.findIndex(p => p.name === position) > 3) { position = POSITIONS[POSITIONS.findIndex(p => p.name === position) - (r() < 0.5 ? 1 : 3)].name; history.push({ on: mid, event: "Promotion", department, position }); run(mid); }
    // a transfer brings new domains: their baselines follow a week later
    else if (m < 0.33) { department = pick(DEPARTMENTS.filter(d => d !== department)); history.push({ on: mid, event: "Transfer", department, position }); run(mid); if (r() > 0.3) { sit(); run(addDays(mid, 7)); } }
    progress(mid, TODAY);
    e.done = e.assignments.filter(a => a.status === "Completed").map(a => a.course);
    e.open = e.assignments.filter(a => a.status !== "Completed").map(a => a.course);
    return e;
  });
}
export const EMPLOYEES = simulate();
