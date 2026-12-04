// Typed mock analytics service. Swap this one file for the real API.

// ---------- config (open client decisions, spec §11) ----------
export const MEANINGFUL_ACTIONS = ["Opened a lesson", "Played a video", "Submitted a quiz", "Downloaded a resource", "Posted in discussion"]; // placeholder
export const LOGIN_FREQUENCY_THRESHOLDS = { high: 5, mediumMin: 2, mediumMax: 4, low: 1 }; // logins / week, placeholder
export const TIME_SPENT_MODE: "total-session" | "active" = "total-session";

export const DEPARTMENTS = ["Engineering", "Operations", "Legal", "Digital Banking", "HR"];
export const ROLES = ["Branch Manager", "Teller", "Relationship Officer", "Credit Analyst", "Software Engineer", "HR Executive"];
export const BRANCHES = ["Kathmandu HQ", "Pokhara", "Biratnagar", "Butwal", "Jhapa", "Dharan"];
export const CLUSTER: Record<string, string> = { "Kathmandu HQ": "Valley", Pokhara: "Western", Butwal: "Western", Biratnagar: "Eastern", Jhapa: "Eastern", "Dharan": "Eastern" };
export const GRADES = ["Assistant", "Officer", "Senior Officer", "Manager"];
export const COURSES = ["Anti-Money Laundering", "Cyber Security Awareness", "Customer Service Excellence", "Digital Banking Fundamentals", "Leadership Essentials"];

// ---------- types ----------
export type AnalyticsFilters = { from: string; to: string; departments: string[]; roles: string[]; branches: string[] };
export type DeltaPct = { current: number; previous: number; pct: number };
export type Granularity = "daily" | "weekly" | "monthly";
export type ActiveUsers = { totalLearners: number; dau: number; wau: DeltaPct; mau: DeltaPct; series: { date: string; users: number; previous: number }[] };
export type LoginFrequency = { high: number; medium: number; low: number };
export type TimeSpent = { avgHoursPerLearner: DeltaPct; series: { date: string; hours: number }[]; byCourse: { course: string; totalHours: number; avgHours: number }[] };
export type DeviceSplit = { mobileSessions: number; desktopSessions: number };
export type PeakUsage = { day: 0 | 1 | 2 | 3 | 4 | 5 | 6; hour: number; activeUsers: number }[];
export type RateRow = { group: string; assigned: number; reached: number };
export type StartCompletion = { byDepartment: { start: RateRow[]; completion: RateRow[] }; byRole: { start: RateRow[]; completion: RateRow[] }; byCourse: { completion: RateRow[] } };
export type Funnel = { assigned: number; enrolled: number; inProgress: number; completed: number };
export type FirstActivity = {
  byDepartment: { group: string; avgHours: number; started: number }[];
  byBranch: { group: string; avgHours: number; started: number }[];
  individuals: { learner: string; department: string; course: string; assignedAt: string; startedAt: string | null }[];
};
export type Compliance = { assigned: number; completed: number; mandatoryCourses: number; certificatesIssued: number; byCourse: { course: string; assigned: number; completed: number }[]; overdue: { learner: string; department: string; course: string; dueDate: string; daysOverdue: number }[] };
export type Learner = { name: string; position: string; department: string; lastLogin: string; avgLogins: number };

// ---------- base dataset (reconciles across the page) ----------
const TOTAL = 3468;
const DEPT = [ // assigned, started, completed, avg days to first activity
  { group: "Engineering", a: 820, s: 520, c: 340, d: 1.6 },
  { group: "Operations", a: 940, s: 470, c: 262, d: 3.8 },
  { group: "Legal", a: 310, s: 200, c: 128, d: 2.9 },
  { group: "Digital Banking", a: 760, s: 470, c: 300, d: 2.2 },
  { group: "HR", a: 638, s: 300, c: 184, d: 1.9 },
];
const ROLE = [
  { group: "Branch Manager", a: 312, s: 210, c: 150 }, { group: "Teller", a: 980, s: 450, c: 262 },
  { group: "Relationship Officer", a: 720, s: 400, c: 248 }, { group: "Credit Analyst", a: 540, s: 330, c: 200 },
  { group: "Software Engineer", a: 520, s: 360, c: 230 }, { group: "HR Executive", a: 396, s: 210, c: 124 },
];
const COURSE = [ // assigned, completed, total hours
  { group: COURSES[0], a: 720, c: 610, h: 4120 }, { group: COURSES[1], a: 520, c: 432, h: 3380 },
  { group: COURSES[2], a: 840, c: 96, h: 2840 }, { group: COURSES[3], a: 780, c: 52, h: 2510 },
  { group: COURSES[4], a: 608, c: 24, h: 1716 },
];
const BRANCH = [{ group: "Kathmandu HQ", d: 1.8, s: 820, share: .36 }, { group: "Pokhara", d: 2.6, s: 480, share: .2 }, { group: "Biratnagar", d: 3.4, s: 360, share: .16 }, { group: "Butwal", d: 2.9, s: 300, share: .12 }, { group: "Jhapa", d: 3.1, s: 240, share: .09 }, { group: "Dharan", d: 3.0, s: 200, share: .07 }];

const FIRST = ["Aarav", "Sita", "Bibek", "Prakriti", "Suman", "Anisha", "Rohan", "Kritika", "Nabin", "Pooja", "Saurav", "Asmita", "Bikash", "Sabina", "Dipesh", "Manisha", "Kiran", "Srijana", "Ramesh", "Shristi", "Ujjwal", "Rachana", "Pratik", "Nisha", "Sagar", "Barsha"];
const LAST = ["Shrestha", "Sharma", "Adhikari", "Gurung", "Thapa", "Karki", "Poudel", "Rai", "Tamang", "Maharjan", "Bhattarai", "KC", "Joshi", "Lama", "Basnet", "Khadka"];
const POSITIONS: Record<string, string> = { Engineering: "Software Engineer", Operations: "Teller", Legal: "Legal Officer", "Digital Banking": "Relationship Officer", HR: "HR Executive" };

// deterministic PRNG so the page is stable between reloads
const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const name = (r: () => number) => `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]}`;
const pick = <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length)];
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 864e5);

// ponytail: filters scale counts by the selected groups' share of learners. A real API filters rows server-side.
function scope(f: AnalyticsFilters) {
  const dept = f.departments.length ? DEPT.filter(d => f.departments.includes(d.group)).reduce((s, d) => s + d.a, 0) / TOTAL : 1;
  const role = f.roles.length ? ROLE.filter(d => f.roles.includes(d.group)).reduce((s, d) => s + d.a, 0) / TOTAL : 1;
  const branch = f.branches.length ? BRANCH.filter(b => f.branches.includes(b.group)).reduce((s, b) => s + b.share, 0) : 1;
  const days = Math.round((new Date(f.to).getTime() - new Date(f.from).getTime()) / 864e5) + 1;
  return { k: dept * role * branch, days: Number.isFinite(days) ? days : 0 };
}
const n = (v: number, k: number) => Math.round(v * k);

function respond<T>(f: AnalyticsFilters, make: (k: number, days: number) => T): Promise<T> {
  return new Promise((resolve, reject) => setTimeout(() => {
    if (new URLSearchParams(location.search).has("simulateError")) return reject(new Error("Mock failure"));
    const { k, days } = scope(f);
    resolve(days <= 0 ? (null as T) : make(k, days)); // null = empty state
  }, 380 + Math.random() * 120));
}
const delta = (current: number, previous: number): DeltaPct => ({ current, previous, pct: Math.round(((current - previous) / previous) * 1000) / 10 });

// ---------- service ----------
export const getActiveUsers = (f: AnalyticsFilters, g: Granularity = "daily") => respond<ActiveUsers>(f, (k, days) => {
  const r = rng(7);
  const end = new Date(f.to);
  const count = g === "daily" ? Math.min(days, 90) : g === "weekly" ? 12 : 6;
  const series = Array.from({ length: count }, (_, i) => {
    const date = g === "monthly" ? new Date(end.getFullYear(), end.getMonth() - (count - 1 - i), 1) : addDays(end, -(count - 1 - i) * (g === "weekly" ? 7 : 1));
    const base = g === "daily" ? ([0, 6].includes(date.getDay()) ? 900 + r() * 120 : 1220 + r() * 180) : g === "weekly" ? 2150 + i * 28 + r() * 90 : 2600 + i * 60 + r() * 60;
    const last = i === count - 1;
    const users = last ? (g === "daily" ? 1284 : g === "weekly" ? 2486 : 2940) : base;
    const previous = last ? (g === "daily" ? 1205 : g === "weekly" ? 2323 : 2801) : base * (0.9 + r() * 0.08);
    return { date: iso(date), users: n(users, k), previous: n(previous, k) };
  });
  return { totalLearners: n(TOTAL, k), dau: n(1284, k), wau: delta(n(2486, k), n(2323, k)), mau: delta(n(2940, k), n(2801, k)), series };
});

export const getLoginFrequency = (f: AnalyticsFilters) => respond<LoginFrequency>(f, k => ({ high: n(1180, k), medium: n(1420, k), low: n(TOTAL, k) - n(1180, k) - n(1420, k) }));

export const getLearners = (f: AnalyticsFilters, segment: keyof LoginFrequency) => respond<Learner[]>(f, () => {
  const r = rng(segment.length * 31);
  const [lo, hi] = segment === "high" ? [5, 9] : segment === "medium" ? [2, 4.9] : [0, 1];
  return Array.from({ length: 48 }, (_, i) => {
    const department = pick(r, f.departments.length ? f.departments : DEPARTMENTS);
    return { name: name(r), position: POSITIONS[department], department, lastLogin: `${iso(addDays(new Date(f.to), -Math.floor(i / 4)))} ${String(8 + Math.floor(r() * 10)).padStart(2, "0")}:${String(Math.floor(r() * 60)).padStart(2, "0")}`, avgLogins: Math.round((lo + r() * (hi - lo)) * 10) / 10 };
  });
});

export const getTimeSpent = (f: AnalyticsFilters, g: "daily" | "weekly" = "daily", course = "") => respond<TimeSpent>(f, (k, days) => {
  const r = rng(11 + course.length);
  const c = COURSE.find(x => x.group === course);
  const avg = c ? c.h / c.a : 4.2;
  const count = g === "daily" ? Math.min(days, 90) : Math.max(1, Math.ceil(days / 7));
  const per = avg / count;
  const series = Array.from({ length: count }, (_, i) => {
    const date = addDays(new Date(f.to), -(count - 1 - i) * (g === "weekly" ? 7 : 1));
    const wk = g === "daily" && [0, 6].includes(date.getDay()) ? 0.45 : 1.15;
    return { date: iso(date), hours: Math.round(per * wk * (0.85 + r() * 0.3) * 100) / 100 };
  });
  return {
    avgHoursPerLearner: delta(Math.round(avg * 10) / 10, Math.round(avg * 0.93 * 10) / 10),
    series,
    byCourse: COURSE.map(x => ({ course: x.group, totalHours: n(x.h, k), avgHours: Math.round((x.h / x.a) * 10) / 10 })),
  };
});

export const getDeviceSplit = (f: AnalyticsFilters) => respond<DeviceSplit>(f, k => {
  // Branch staff skew mobile: non-HQ branches shift the split.
  const mobileShare = f.branches.length && !f.branches.includes("Kathmandu HQ") ? 0.52 : 18420 / 48000;
  const total = n(48000, k);
  return { mobileSessions: Math.round(total * mobileShare), desktopSessions: total - Math.round(total * mobileShare) };
});

export const getPeakUsage = (f: AnalyticsFilters) => respond<PeakUsage>(f, k => {
  const r = rng(3);
  const cells: PeakUsage = [];
  for (let day = 0; day < 7; day++) for (let hour = 0; hour < 24; hour++) {
    const weekend = day >= 5;
    let v = hour < 6 ? 2 : hour < 8 ? 25 : hour < 18 ? 260 - Math.abs(hour - 11) * 18 : hour < 22 ? 70 : 12;
    if (hour === 13) v *= 0.7; // lunch dip
    if (weekend) v *= 0.12;
    if (day === 4) v *= 0.85;
    v *= 0.85 + r() * 0.2;
    if (day === 2 && hour === 10) v = 320; // peak: Wed 10 AM
    cells.push({ day: day as PeakUsage[number]["day"], hour, activeUsers: n(v, k) });
  }
  return cells;
});

const rows = (src: { group: string; a: number }[], key: "s" | "c", k: number, keep: string[]) =>
  src.filter(d => !keep.length || keep.includes(d.group)).map(d => ({ group: d.group, assigned: n(d.a, k), reached: n((d as never)[key], k) }));

export const getStartCompletion = (f: AnalyticsFilters) => respond<StartCompletion>(f, k => {
  // Department rows are already scoped by filtering; the scale factor applies the other filters.
  const kd = k / (f.departments.length ? scope({ ...f, roles: [], branches: [] }).k : 1);
  const kr = k / (f.roles.length ? scope({ ...f, departments: [], branches: [] }).k : 1);
  return {
    byDepartment: { start: rows(DEPT, "s", kd, f.departments), completion: rows(DEPT, "c", kd, f.departments) },
    byRole: { start: rows(ROLE, "s", kr, f.roles), completion: rows(ROLE, "c", kr, f.roles) },
    byCourse: { completion: rows(COURSE, "c", k, []) },
  };
});

export const getFunnel = (f: AnalyticsFilters, course = "") => respond<Funnel>(f, k => {
  const c = COURSE.find(x => x.group === course);
  if (c) return { assigned: n(c.a, k), enrolled: n(c.a * 0.86, k), inProgress: n(c.a * 0.62, k), completed: n(c.c, k) };
  // Same rows as Start/Completion rate, so In Progress == started and Completed == completed.
  const kd = k / (f.departments.length ? scope({ ...f, roles: [], branches: [] }).k : 1);
  const sum = (key: "s" | "c" | "a") => rows(DEPT, key as "s", kd, f.departments).reduce((s, r) => s + r.reached, 0);
  const assigned = sum("a");
  return { assigned, enrolled: Math.round(assigned * (2890 / TOTAL)), inProgress: sum("s"), completed: sum("c") };
});

export const getFirstActivity = (f: AnalyticsFilters) => respond<FirstActivity>(f, k => {
  const r = rng(19);
  const depts = DEPT.filter(d => !f.departments.length || f.departments.includes(d.group));
  return {
    byDepartment: depts.map(d => ({ group: d.group, avgHours: d.d * 24, started: n(d.s, k) })),
    byBranch: BRANCH.filter(b => !f.branches.length || f.branches.includes(b.group)).map(b => ({ group: b.group, avgHours: b.d * 24, started: n(b.s, k) })),
    individuals: Array.from({ length: 64 }, () => {
      const dept = pick(r, depts);
      const assigned = addDays(new Date(f.from), Math.floor(r() * 20));
      const startedAt = r() < 0.15 ? null : new Date(assigned.getTime() + dept.d * 864e5 * (0.3 + r() * 1.4)).toISOString();
      return { learner: name(r), department: dept.group, course: pick(r, COURSES), assignedAt: assigned.toISOString(), startedAt };
    }),
  };
});

export const getCompliance = (f: AnalyticsFilters) => respond<Compliance>(f, k => {
  const r = rng(23);
  const depts = f.departments.length ? f.departments : DEPARTMENTS;
  const overdue = Array.from({ length: n(61, k) }, () => {
    const daysOverdue = 1 + Math.floor(r() ** 1.6 * 40);
    return { learner: name(r), department: pick(r, depts), course: pick(r, COURSES.slice(0, 2)), dueDate: iso(addDays(new Date(f.to), -daysOverdue)), daysOverdue };
  });
  // placeholder list: the client has not confirmed which courses are mandatory, or how many
  const byCourse = ([[COURSES[0], 640, 562], [COURSES[1], 600, 480], ["KYC Essentials", 610, 571], ["Data Privacy & Protection", 590, 472],
    ["Code of Conduct", 620, 601], ["Fraud Awareness", 580, 441], ["Information Security Policy", 600, 534]] as const)
    .map(([course, a, c]) => ({ course, assigned: n(a, k), completed: n(c, k) }));
  return { assigned: n(1240, k), completed: n(1042, k), mandatoryCourses: byCourse.length, certificatesIssued: n(1018, k), byCourse, overdue };
});

// ---------- learning progress + knowledge gaps ----------
// Competencies are mapped to courses (client sheet); a learner's competency level comes from the courses they took.
export const COMPETENCIES: Record<string, string[]> = {
  [COURSES[0]]: ["AML", "KYC"], [COURSES[1]]: ["Cybersecurity"], [COURSES[2]]: ["Customer Service", "Communication"],
  [COURSES[3]]: ["Digital Banking", "KYC"], [COURSES[4]]: ["Leadership", "Communication"],
};
export const CRITICAL_SKILLS = ["KYC", "AML", "Digital Banking", "Cybersecurity"]; // placeholder, client to confirm the list

/** One learner × course. pre/post are test scores in %; required is the level (1–5) the learner set at course start. */
export type SkillRecord = { learnerId: number; learner: string; department: string; role: string; position: string; branch: string; cluster: string; course: string; competencies: string[]; assignedAt: string; completedAt: string | null; pre: number; required: number; post: number | null };

const DIFFICULTY = [8, 4, -6, 10, 2]; // per course: higher = learners start lower
export const getSkillRecords = (f: AnalyticsFilters) => respond<SkillRecord[]>(f, () => {
  const r = rng(41), end = new Date(f.to), out: SkillRecord[] = [];
  for (let id = 0; id < 420; id++) {
    const department = pick(r, DEPARTMENTS), role = pick(r, ROLES), branch = pick(r, BRANCHES), learner = name(r);
    const deptSkill = DEPARTMENTS.indexOf(department) * 3; // some departments start stronger
    for (const ci of [Math.floor(r() * 5), Math.floor(r() * 5)].filter((x, i, a) => a.indexOf(x) === i)) {
      const assigned = addDays(end, -Math.floor(r() * 180));
      const done = addDays(assigned, 10 + Math.floor(r() * 30));
      const pre = Math.round(Math.min(95, Math.max(5, 38 - DIFFICULTY[ci] + deptSkill + (r() - 0.5) * 40)));
      const finished = done <= end && r() < 0.85;
      out.push({
        learnerId: id, learner, department, role, position: GRADES[id % GRADES.length], branch, cluster: CLUSTER[branch], course: COURSES[ci], competencies: COMPETENCIES[COURSES[ci]],
        assignedAt: iso(assigned), completedAt: finished ? iso(done) : null,
        // Cyber Security Awareness asks for one level less, so its skill row reaches target in the mock
        pre, required: Math.min(5, 3 + Math.floor(r() * 2.6)) - (ci === 1 ? 1 : 0), post: finished ? Math.round(Math.min(100, pre + 8 + r() ** 0.8 * 45)) : null,
      });
    }
  }
  // ponytail: filters run over a generated list in the browser. A real API filters server-side.
  // In range = post-test taken in the period, or still awaiting the post-test.
  return out.filter(x => (x.completedAt ? x.completedAt >= f.from && x.completedAt <= f.to : x.assignedAt <= f.to)
    && (!f.departments.length || f.departments.includes(x.department)) && (!f.roles.length || f.roles.includes(x.role)) && (!f.branches.length || f.branches.includes(x.branch)));
});

// ---------- knowledge gap analysis (calculation spec, 29 Nov 2026) ----------
// ponytail: placeholder names. The BRD fixes 19 core skill domains but does not list them; client to supply.
export const DOMAINS = ["Core Banking", "Banking Laws", "Legal & Compliance", "Banking Operations", "Customer Experience", "Human Capital & Ethics", "Credit Analysis", "ESG & Inclusive"]; // client list (Learners by domain)
const AREAS = ["Core concepts", "Regulation", "Process", "Risk", "Application"]; // placeholder: 5 knowledge areas per course

/** HR group fields. position = Job position (= designation in the BRD); title = Functional title. Always the learner's current values. */
export type GapLearner = { id: number; name: string; position: string; title: string; branch: string; department: string };
/** Each course is tagged to exactly one domain (its current domain). */
export type GapCourse = { id: string; name: string; domain: string; areas: string[] };
/** One learner × course: the latest enrollment inside the time filter. passMark/benchmark are the values stored with the attempt.
 *  pre = first pre-test of the enrollment, post = latest final (null = In training). retention = pre-test taken on a retake (not used in gaps).
 *  areaPre: pre-test answer per knowledge area (1 question each). areaFinal: correct answers per area out of 5. */
export type GapResult = { learnerId: number; courseId: string; passMark: number; benchmark: number; pre: number; post: number | null; enrolledAt: string; finalAt: string | null; attempts: number; retention: number | null; areaPre: boolean[]; areaFinal: number[] | null };
export type GapData = { learners: GapLearner[]; courses: GapCourse[]; results: GapResult[] };

const GAP_COURSES: GapCourse[] = DOMAINS.flatMap((domain, d) => Array.from({ length: d === 7 ? 0 : 1 + (d % 3) }, (_, i) => ({ id: `c${d}-${i}`, name: i ? `${domain} ${["Advanced", "Refresher"][i - 1]}` : `${domain} Essentials`, domain, areas: AREAS })));
// stored thresholds: bank default 60 / 80; HR overrides on a few courses (AML/CFT Advanced 70 / 90, one Banking Laws course 85)
const THRESH: Record<string, [number, number]> = { "c2-1": [70, 90], "c1-1": [60, 85] };

export const getGapData = (f: AnalyticsFilters) => respond<GapData>(f, () => {
  const r = rng(53), end = new Date(f.to);
  const learners: GapLearner[] = Array.from({ length: 150 }, (_, id) => {
    const department = pick(r, DEPARTMENTS);
    return { id, name: name(r), position: pick(r, GRADES), title: pick(r, ROLES), branch: pick(r, BRANCHES), department };
  });
  const results: GapResult[] = [];
  const steps = (v: number, s: number) => Math.round(Math.min(100, Math.max(0, v)) / s) * s;
  for (const l of learners) {
    const skill = DEPARTMENTS.indexOf(l.department) * 4;
    for (const c of GAP_COURSES.filter(() => r() < 0.16)) {
      const [passMark, benchmark] = THRESH[c.id] ?? [60, 80];
      const enrolled = addDays(end, -Math.floor(r() ** 0.8 * 120));
      // each domain starts and grows differently: some from ~0, some near the benchmark, some never reach it
      const d = DOMAINS.indexOf(c.domain), base = [-60, -35, 0, 35, -45, 20, -15][d % 7], gain = [1.4, 0.5, 1.6, 0.7, 1.1][d % 5];
      const pre = steps(25 + skill + base + r() * 45, 20);
      const finalAt = addDays(enrolled, 5 + Math.floor(r() * 25));
      const done = finalAt <= end && r() < 0.85;
      const post = done ? steps(Math.max(8 + r() * 20, pre + ((r() - 0.2) * 70 + 6) * gain), 4) : null;
      const attempts = done ? (post! < passMark ? 1 + Math.floor(r() * 2) : r() < 0.2 ? 2 : 1) : 0;
      // spread correct answers over the 5 areas (max 5 each) so they add up to the score
      let areaFinal: number[] | null = null;
      if (post !== null) { areaFinal = [0, 0, 0, 0, 0]; for (let k = post / 4; k > 0;) { const a = Math.floor(r() * 5); if (areaFinal[a] < 5) { areaFinal[a]++; k--; } } }
      const preOk = Array.from({ length: 5 }, (_, i) => i < pre / 20).sort(() => r() - 0.5);
      results.push({ learnerId: l.id, courseId: c.id, passMark, benchmark, pre, post, enrolledAt: iso(enrolled), finalAt: done ? iso(finalAt) : null, attempts,
        retention: attempts > 1 ? steps(pre + r() * 30, 20) : null, areaPre: preOk, areaFinal });
    }
  }
  // ponytail: filtered in the browser; a real API filters server-side.
  // Completed results filter by the latest final date; In training by enrollment date.
  const inRange = (d: string) => d >= f.from && d <= f.to;
  return { learners, courses: GAP_COURSES, results: results.filter(x => inRange(x.finalAt ?? x.enrolledAt)) };
});

// ---------- organization hierarchy (client sample: Sample Bank Ltd.) ----------
/** junior = covered by the "junior staff" rows of an uploaded reviewer list. */
export type OrgPerson = { id: string; name: string; position: string; title: string; junior?: boolean };
export type OrgUnit = { id: string; kind: "branch" | "dept"; name: string; code: string; province: string | null; head: OrgPerson | null; members: OrgPerson[] };
export type OrgProvince = { id: string; name: string; head: OrgPerson | null };
/** One row of the uploaded reviewer list: `person` (id) is reviewed by `reviewer`, replacing the default rule. */
export type OrgUpload = { person: string; reviewer: string; role: string };
export type Org = { bank: string; hrHead: string; hrDept: string; provinces: OrgProvince[]; units: OrgUnit[]; upload: OrgUpload[]; uploadedAt: string };

export const getOrg = () => new Promise<Org>((resolve, reject) => setTimeout(() => {
  if (new URLSearchParams(location.search).has("simulateError")) return reject(new Error("Mock failure"));
  resolve(ORG);
}, 380 + Math.random() * 120));

const ORG: Org = (() => {
  const F = ["Sita", "Ramesh", "Anjali", "Bishal", "Pooja", "Sagar", "Nisha", "Kiran", "Sunita", "Rohan", "Manisha", "Dipesh", "Asmita", "Prabin", "Srijana", "Aayush", "Rupa", "Sandeep", "Kabita", "Nabin", "Shreya", "Bibek", "Sarita", "Ujjwal", "Laxmi", "Suraj", "Pratima", "Anil", "Rojina", "Milan"];
  const L = ["Sharma", "Shrestha", "Gurung", "Thapa", "Maharjan", "Adhikari", "Rai", "Tamang", "Karki", "Basnet", "Joshi", "Khadka", "Bhandari", "Lama", "Poudel", "Koirala", "Magar", "Bista", "Neupane", "Ghimire"];
  // branch team: [functional title, job position, junior]; HO team: [job position, junior]
  const BR: [string, string, boolean][] = [["Operations In-charge", "Senior Officer", false], ["Credit Officer", "Officer", false], ["Customer Service (CSD)", "Assistant", true], ["Teller", "Assistant", true], ["Credit Officer", "Officer", false], ["Teller", "Junior Assistant", true], ["Remittance", "Junior Assistant", true], ["Messenger", "Subordinate", true]];
  const HO: [string, boolean][] = [["Manager", false], ["Senior Officer", false], ["Officer", false], ["Assistant", true], ["Assistant", true], ["Junior Assistant", true], ["Officer", false]];
  let seq = 0;
  const nm = () => { const i = seq++; return `${F[i % 30]} ${L[(i * 7 + 3) % 20]}`; };
  const person = (id: string, name: string | null, position: string, title: string): OrgPerson | null => name ? { id, name, position, title } : null;
  const hrHead = "Nirmala Karki";
  const provinces: OrgProvince[] = [], units: OrgUnit[] = [], upload: OrgUpload[] = [];
  // uploaded list (client example): junior staff → the unit's lead (Operations In-charge / Unit In-charge); everyone else → the unit head
  const uploadFor = (u: OrgUnit) => u.members.forEach((m, i) => {
    const lead = u.members[0], toLead = m.junior && i > 0;
    if (toLead || u.head) upload.push({ person: m.id, reviewer: toLead ? lead.name : u.head!.name, role: toLead ? lead.title : u.kind === "branch" ? "Branch Manager" : "Department Head" });
  });

  const P: [string, string, string | null, [string, string, string | null, number, boolean?][]][] = [
    ["koshi", "Koshi", "Bikash Rai", [["Biratnagar", "B010_BRT_01", "Kamal Shrestha", 5], ["Dharan", "B011_DHR_02", "Gita Limbu", 4], ["Itahari", "B012_ITH_03", null, 3]]],
    ["madhesh", "Madhesh", null, [["Birgunj", "B020_BRG_01", "Manoj Yadav", 5], ["Janakpur", "B021_JNK_02", "Sushila Jha", 4]]],
    ["bagmati", "Bagmati", "Anita Shrestha", [["New Road", "B002_KTM_01", "Rajendra Pradhan", 8, true], ["Baneshwor", "B001_KTM_04", "Sujan Maharjan", 7], ["Lalitpur", "B003_LTP_02", "Bina Shakya", 5], ["Bhaktapur", "B004_BKT_03", "Hari Prajapati", 4]]],
    ["gandaki", "Gandaki", "Suman Gurung", [["Pokhara Lakeside", "B030_PKR_01", "Deepa Thapa", 6], ["Damauli", "B031_DML_02", "Ganesh Ranabhat", 3]]],
    ["lumbini", "Lumbini", "Prakash Thapa", [["Butwal", "B040_BTL_01", "Rekha Paudel", 5], ["Nepalgunj", "B041_NPJ_02", "Imran Ansari", 4]]],
    ["sudur", "Sudurpashchim", "Kamala Bhatt", [["Dhangadhi", "B050_DHN_01", "Narendra Joshi", 4]]],
  ];
  for (const [k, name, head, brs] of P) {
    const pid = `p-${k}`;
    provinces.push({ id: pid, name, head: person(`${pid}-h`, head, "Chief Manager", "Cluster Head") });
    for (const [bn, code, mgr, n, up] of brs) {
      const id = `b-${bn.toLowerCase().replace(/[^a-z]+/g, "")}`;
      const u: OrgUnit = { id, kind: "branch", name: bn, code, province: pid, head: person(`${id}-h`, mgr, "Manager", "Branch Manager"),
        members: Array.from({ length: n }, (_, i) => { const [title, position, junior] = BR[i % BR.length]; return { id: `${id}-${i}`, name: nm(), position, title, junior }; }) };
      units.push(u); if (up) uploadFor(u);
    }
  }
  const D: [string, string, string | null, number, string[], boolean?][] = [
    ["hr", "Human Resources", hrHead, 6, ["L&D", "Recruitment", "Payroll"]],
    ["credit", "Credit Administration", "Deepak Adhikari", 7, ["Credit Review", "Documentation", "Monitoring"], true],
    ["ops", "Central Operations", "Rajesh Maharjan", 5, ["Clearing", "Remittance", "Trade Finance"]],
    ["it", "Information Technology", null, 5, ["Core Banking", "Infrastructure", "Digital Channels"]],
    ["risk", "Risk & Compliance", "Sabina Pradhan", 4, ["AML/CFT", "Operational Risk", "Compliance"]],
    ["fin", "Finance & Accounts", "Umesh Poudel", 5, ["Reporting", "Treasury Back Office", "Tax"]],
  ];
  for (const [k, name, head, n, fn, up] of D) {
    const id = `d-${k}`;
    const u: OrgUnit = { id, kind: "dept", name, code: `HO_${k.toUpperCase()}`, province: null, head: person(`${id}-h`, head, "Chief Manager", "Department Head"),
      members: Array.from({ length: n }, (_, i) => { const [position, junior] = HO[i % HO.length]; return { id: `${id}-${i}`, name: nm(), position, title: i ? fn[i % fn.length] : `Unit In-charge, ${fn[0]}`, junior }; }) };
    units.push(u); if (up) uploadFor(u);
  }
  upload.push({ person: "d-hr-h", reviewer: "CEO", role: "Chief Executive Officer" }); // the HR Head's own reviewer only comes from the list
  return { bank: "Sample Bank Ltd.", hrHead, hrDept: "d-hr", provinces, units, upload, uploadedAt: "28 Nov 2026" };
})();
