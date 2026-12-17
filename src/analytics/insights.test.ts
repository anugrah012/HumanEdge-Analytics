import { test } from "node:test";
import assert from "node:assert/strict";
import { confidence, engagement, progress, rank, EARLY, type EngagementData } from "./insights.ts";
import type { SkillRecord } from "./service.ts";

const rr = (group: string, assigned: number, reached: number) => ({ group, assigned, reached });
const data = (over: Partial<EngagementData> = {}): EngagementData => ({
  au: { totalLearners: 100, dau: 40, wau: { current: 70, previous: 60, pct: 16.7 }, mau: { current: 90, previous: 85, pct: 5.9 }, series: [{ date: "2026-12-14", users: 50, previous: 45 }, { date: "2026-12-13", users: 10, previous: 9 }] },
  lf: { high: 20, medium: 30, low: 50 }, dv: { mobileSessions: 30, desktopSessions: 70 },
  ts: { avgHoursPerLearner: { current: 4, previous: 3.7, pct: 8 }, series: [], byCourse: [{ course: "A", totalHours: 100, avgHours: 6 }, { course: "B", totalHours: 50, avgHours: 2 }] },
  pk: [{ day: 2, hour: 10, activeUsers: 300 }, { day: 1, hour: 11, activeUsers: 200 }, { day: 6, hour: 20, activeUsers: 10 }],
  sc: { byDepartment: { start: [rr("Legal", 40, 30), rr("HR", 60, 20)], completion: [rr("Legal", 40, 10), rr("HR", 60, 10)] }, byRole: { start: [rr("Teller", 100, 50)], completion: [rr("Teller", 100, 20)] }, byCourse: { completion: [rr("A", 50, 5), rr("B", 50, 40)] } },
  fn: { assigned: 100, enrolled: 90, inProgress: 50, completed: 20 },
  fa: { byDepartment: [{ group: "HR", avgHours: 72, started: 20 }], byBranch: [], individuals: [{ learner: "Sita Rai", department: "HR", course: "A", assignedAt: "2026-12-01", startedAt: null }], notStarted: 1 },
  co: { assigned: 100, completed: 80, mandatoryCourses: 1, certificatesIssued: 80, byCourse: [{ course: "KYC", assigned: 100, completed: 80 }], overdue: [{ learner: "Bibek KC", department: "HR", course: "KYC", dueDate: "2026-12-01", daysOverdue: 16 }] },
  low: [{ name: "Sita Rai", position: "HR Executive", department: "HR", lastLogin: "", avgLogins: 1 }], days: 30, today: "2026-12-17", ...over,
});

test("one insight per Engagement card, numbers come from the data", () => {
  const xs = engagement(data());
  assert.equal(xs.length, 11);
  const start = xs.find(x => x.card === "course_start_rate")!;
  assert.match(start.headline, /^HR starts at 33\.3%/); // 20 of 60, the lowest department
  assert.equal(start.severity, "high");
  const comp = xs.find(x => x.card === "compliance_rate")!;
  assert.match(comp.headline, /^1 overdue; 99\.0% reachable if the 19 in progress/); // 80 done + 19 in progress of 100
  assert.ok(comp.explain.startsWith("80.0% are compliant today. 1 learner is overdue"));
  assert.ok(xs.every(x => x.actions.length <= 3));
});

test("a short range switches time-based cards to low-data advice", () => {
  const xs = engagement(data({ days: 5 }));
  const au = xs.find(x => x.card === "active_users")!;
  assert.equal(au.lowData, true);
  assert.equal(au.actions.length, 0);
});

test("page summary puts compliance risk first and leaves out low-data cards", () => {
  const top = rank(engagement(data({ days: 5 })));
  assert.equal(top[0].category, "compliance");
  assert.equal(top[0].severity, "high");
  assert.ok(!top.some(x => x.lowData));
  assert.equal(top.filter(x => x.topic === "overdue").length, 1); // compliance and overdue staff describe one problem
});

test("confidence grows with data and stays under 1", () => {
  assert.equal(confidence(40), 0.5);
  assert.ok(confidence(10) < EARLY && confidence(400) > 0.9 && confidence(1e6) < 1);
});

test("too few post-tests gives setup guidance on Learning Progress", () => {
  const rec = (i: number): SkillRecord => ({ learnerId: i, learner: `L${i}`, department: "HR", role: "Teller", position: "Officer", branch: "Pokhara", cluster: "Western", course: "Anti-Money Laundering", competencies: ["AML", "KYC"], assignedAt: "2026-11-01", completedAt: "2026-12-01", pre: 30, required: 4, post: 70 });
  const xs = progress([rec(1), rec(2)], [rec(1), rec(2)], "2026-12-17");
  assert.equal(xs.find(x => x.card === "learning_gain")!.lowData, true);
  assert.match(xs.find(x => x.card === "learning_gain")!.diagnose, /pre-test and a post-test/);
  const many = Array.from({ length: 30 }, (_, i) => rec(i));
  const g = progress(many, many, "2026-12-17").find(x => x.card === "learning_gain")!;
  assert.equal(g.lowData, false);
  assert.match(g.explain, /^Post-tests are 2\.0 levels above/); // 30% is L2, 70% is L4
});
