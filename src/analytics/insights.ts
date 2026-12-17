// AI insights for the Analytics page: spec "AI suggestions for LMS analytics" (17 Dec 2026).
// This is the fact layer plus rule-based templates (spec rollout phase 1): every number is computed here from the
// same data the cards use; the words are templates. An LLM narrator would replace only the text fields later.
// Shape follows the spec's output contract (card, severity, headline, explain, diagnose, actions, confidence, evidence).
import type { ActiveUsers, Compliance, DeviceSplit, FirstActivity, Funnel, Learner, LoginFrequency, PeakUsage, SkillRecord, StartCompletion, TimeSpent } from "./service.ts";
import { CRITICAL_SKILLS, DEPARTMENTS } from "./service.ts";
import { avg, fmtNum, gaps, rate, type Gaps } from "./calc.ts";

export type Severity = "high" | "medium" | "low" | "info";
/** Action catalogue v1. "go" actions open another screen; the rest are confirmed and sent from here. */
export type ActionId = "send_reminder" | "escalate" | "extend_due" | "assign_course" | "recommend_course" | "schedule_session" | "flag_review";
export type Target = { name: string; detail: string };
/** targets: who the confirm lists; total: how many it reaches when the list is a sample (the rest show as "and N more"). */
export type Action = { id: ActionId; label: string; impact: "high" | "medium" | "low"; targets: Target[]; total?: number; go?: { page: string; label: string; view?: string } };
export type Fact = { label: string; value: string };
export type Category = "compliance" | "completion" | "engagement";
export type Insight = {
  card: string; title: string; category: Category; severity: Severity;
  headline: string; explain: string; diagnose: string; actions: Action[];
  confidence: number; facts: Fact[]; formula: string; lowData: boolean; generatedAt: string;
  /** Cards that describe the same problem share a topic, so the page summary names it once. */
  topic?: string;
};

export const MIN_LEARNERS = 20, MIN_DAYS = 14; // low-data mode thresholds (spec suggestion; open question)
export const EARLY = 0.5; // below this confidence the insight is labelled "Early signal"
/** Confidence from data volume, not from the model: 40 records = 0.5. */
export const confidence = (n: number, k = 40) => Math.min(0.99, Math.round((n / (n + k)) * 100) / 100);
const pct = (v: number | null, d = 1) => (v === null ? "—" : `${v.toFixed(d)}%`);
const plural = (n: number, one: string, many = `${one}s`) => `${fmtNum(n)} ${n === 1 ? one : many}`;
const lowest = <T,>(xs: T[], v: (x: T) => number) => xs.reduce((a, b) => (v(b) < v(a) ? b : a));
const highest = <T,>(xs: T[], v: (x: T) => number) => xs.reduce((a, b) => (v(b) > v(a) ? b : a));
const DAY = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const hour = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
const DEPT_GO = { page: "idp", label: "Development Plans" };
const byDue = <T extends { daysOverdue: number }>(xs: T[]) => [...xs].sort((a, b) => b.daysOverdue - a.daysOverdue); // most overdue first
const head = (dept: string): Target => ({ name: `Head of ${dept}`, detail: dept });

/** Ranking for the page summary: compliance and regulatory risk first, then completion, then engagement (spec). */
const SEV: Severity[] = ["high", "medium", "low", "info"], CAT: Category[] = ["compliance", "completion", "engagement"];
export const rank = (xs: Insight[]) => [...xs].filter(x => !x.lowData).sort((a, b) => SEV.indexOf(a.severity) - SEV.indexOf(b.severity) || CAT.indexOf(a.category) - CAT.indexOf(b.category))
  .filter((x, i, a) => a.findIndex(y => (y.topic ?? y.card) === (x.topic ?? x.card)) === i);

type Base = Pick<Insight, "card" | "title" | "category" | "formula">;
const make = (b: Base, x: Omit<Insight, keyof Base | "generatedAt">, at: string): Insight => ({ ...b, ...x, actions: x.actions.slice(0, 3), generatedAt: at });
/** Low-data mode: say so and give setup advice instead of a trend claim. */
const thin = (b: Base, at: string, why: string, advice: string, facts: Fact[]): Insight =>
  make(b, { severity: "info", headline: "Not enough data yet for a reliable read", explain: why, diagnose: advice, actions: [], confidence: 0, facts, lowData: true }, at);

// ======================= Engagement & Activity =======================
export type EngagementData = { au: ActiveUsers; lf: LoginFrequency; dv: DeviceSplit; ts: TimeSpent; pk: PeakUsage; sc: StartCompletion; fn: Funnel; fa: FirstActivity & { notStarted: number }; co: Compliance; low: Learner[]; days: number; today: string };

export function engagement(d: EngagementData): Insight[] {
  const at = d.today, out: Insight[] = [];
  const lowTargets = d.low.map(l => ({ name: l.name, detail: `${l.department} · ${l.avgLogins} logins a week` }));

  // 1. Active users
  {
    const b: Base = { card: "active_users", title: "Active Users", category: "engagement", formula: "A learner counts as active after at least one meaningful action (lesson, video, quiz, resource, discussion)." };
    const s = d.au.series, wd = s.filter(p => ![0, 6].includes(new Date(p.date).getDay())), we = s.filter(p => [0, 6].includes(new Date(p.date).getDay()));
    const wdAvg = avg(wd.map(p => p.users)) ?? 0, weAvg = avg(we.map(p => p.users)) ?? 0, idle = d.au.totalLearners - d.au.mau.current;
    out.push(d.days < MIN_DAYS ? thin(b, at, `The range covers ${plural(d.days, "day")}. A trend needs at least ${MIN_DAYS} days.`, "Widen the date range to see whether activity is rising or falling.", [{ label: "Days in range", value: fmtNum(d.days) }])
      : make(b, {
        severity: (rate(idle, d.au.totalLearners) ?? 0) >= 25 ? "medium" : "low",
        headline: `${plural(idle, "learner")} not active in the last month`,
        explain: `Weekly active users are ${d.au.wau.pct >= 0 ? "up" : "down"} ${Math.abs(d.au.wau.pct).toFixed(1)}%, and ${pct(rate(d.au.mau.current, d.au.totalLearners))} of learners were active this month. The rest have not opened a lesson, video or quiz.`,
        diagnose: weAvg ? `Weekdays average ${fmtNum(wdAvg)} active learners against ${fmtNum(weAvg)} at weekends, so activity follows office days.` : "Activity follows office days.",
        actions: idle > 0 ? [{ id: "send_reminder", label: `Remind ${fmtNum(idle)} inactive learners`, impact: "medium", targets: lowTargets, total: idle }] : [],
        confidence: confidence(d.days, 14), facts: [{ label: "Weekly active", value: fmtNum(d.au.wau.current) }, { label: "Change vs last week", value: `${d.au.wau.pct}%` }, { label: "Monthly active", value: `${fmtNum(d.au.mau.current)} of ${fmtNum(d.au.totalLearners)}` }, { label: "Weekday average", value: fmtNum(wdAvg) }, { label: "Weekend average", value: fmtNum(weAvg) }],
        lowData: false,
      }, at));
  }

  // 2. Login frequency
  {
    const b: Base = { card: "login_frequency", title: "Login Frequency", category: "engagement", formula: "Average logins per week per learner: High 5 or more, Medium 2 to 4, Low 1 or fewer." };
    const tot = d.lf.high + d.lf.medium + d.lf.low, share = rate(d.lf.low, tot) ?? 0;
    const byDept = DEPARTMENTS.map(x => [x, d.low.filter(l => l.department === x).length] as const), top = highest(byDept, x => x[1]);
    out.push(make(b, {
      severity: share >= 50 ? "high" : share >= 25 ? "medium" : "low",
      headline: `${pct(share)} of learners log in once a week or less`,
      explain: `${fmtNum(d.lf.low)} of ${fmtNum(tot)} learners are low-frequency. ${share >= 25 ? "That is high: learning is happening in bursts, not habits." : "That is within a normal range."}`,
      diagnose: `${top[0]} has the most low-frequency learners in the sample (${top[1]} of ${d.low.length}).`,
      actions: [{ id: "send_reminder", label: `Nudge ${fmtNum(d.lf.low)} low-frequency learners`, impact: "medium", targets: lowTargets, total: d.lf.low }, { id: "escalate", label: `Ask Head of ${top[0]} to follow up`, impact: "low", targets: [head(top[0])] }],
      confidence: confidence(tot), facts: [{ label: "Low frequency", value: fmtNum(d.lf.low) }, { label: "All learners", value: fmtNum(tot) }, { label: "Low share", value: pct(share) }, { label: `Low-frequency in ${top[0]} (sample)`, value: `${top[1]} of ${d.low.length}` }],
      lowData: false,
    }, at));
  }

  // 3. Mobile vs desktop
  {
    const b: Base = { card: "device_split", title: "Mobile vs Desktop", category: "engagement", formula: "Share of sessions by device. iOS and Android count as Mobile; Windows, macOS and Linux as Desktop." };
    const tot = d.dv.mobileSessions + d.dv.desktopSessions, m = rate(d.dv.mobileSessions, tot) ?? 0;
    out.push(make(b, {
      severity: "info",
      headline: m < 50 ? `${pct(100 - m)} of sessions are on desktop` : `${pct(m)} of sessions are on mobile`,
      explain: m < 50 ? "Most learning happens at a desk, which fits office-based staff." : "Most learning happens on phones, common for branch and field staff.",
      diagnose: `${fmtNum(d.dv.mobileSessions)} mobile sessions still need courses that work on small screens.`,
      actions: [{ id: "flag_review", label: "Check courses play well on mobile", impact: "low", targets: [{ name: "All video courses", detail: "Mobile playback and text size" }] }],
      confidence: confidence(tot, 400), facts: [{ label: "Mobile sessions", value: fmtNum(d.dv.mobileSessions) }, { label: "Desktop sessions", value: fmtNum(d.dv.desktopSessions) }, { label: "Mobile share", value: pct(m) }],
      lowData: false,
    }, at));
  }

  // 4. Time spent
  {
    const b: Base = { card: "time_spent", title: "Time Spent on Learning", category: "engagement", formula: "Total session time ÷ number of learners, for the selected period." };
    const c = highest(d.ts.byCourse, x => x.avgHours), others = avg(d.ts.byCourse.filter(x => x !== c).map(x => x.avgHours)) ?? c.avgHours, x = c.avgHours / others;
    out.push(d.days < MIN_DAYS ? thin(b, at, `The range covers ${plural(d.days, "day")}, too short to compare time spent.`, `Widen the range to at least ${MIN_DAYS} days before reading changes as a trend.`, [{ label: "Days in range", value: fmtNum(d.days) }])
      : make(b, {
        severity: x >= 1.5 ? "medium" : "low",
        headline: `${d.ts.avgHoursPerLearner.current.toFixed(1)} hours per learner, ${d.ts.avgHoursPerLearner.pct >= 0 ? "up" : "down"} ${Math.abs(d.ts.avgHoursPerLearner.pct).toFixed(1)}%`,
        explain: `Each learner spent ${d.ts.avgHoursPerLearner.current.toFixed(1)} hours on average this period, against ${d.ts.avgHoursPerLearner.previous.toFixed(1)} in the period before.`,
        diagnose: `${c.course} takes ${c.avgHours.toFixed(1)} hours per learner, ${x.toFixed(1)}x the other courses.`,
        actions: x >= 1.5 ? [{ id: "flag_review", label: `Review the length of ${c.course}`, impact: "medium", targets: [{ name: c.course, detail: `${c.avgHours.toFixed(1)} hrs per learner` }] }] : [],
        confidence: confidence(d.days, 14), facts: [{ label: "Hours per learner", value: d.ts.avgHoursPerLearner.current.toFixed(1) }, { label: "Change vs previous period", value: `${d.ts.avgHoursPerLearner.pct}%` }, { label: `${c.course}, hrs per learner`, value: c.avgHours.toFixed(1) }, { label: "Other courses, hrs per learner", value: others.toFixed(1) }],
        lowData: false,
      }, at));
  }

  // 5. Peak usage
  {
    const b: Base = { card: "peak_usage", title: "Peak Usage Times", category: "engagement", formula: "Active learners in each hour of the day, added up across the selected period." };
    const pk = highest(d.pk, c => c.activeUsers), tot = d.pk.reduce((s, c) => s + c.activeUsers, 0);
    const after = d.pk.filter(c => c.hour < 9 || c.hour >= 18 || c.day >= 5).reduce((s, c) => s + c.activeUsers, 0), afterShare = rate(after, tot) ?? 0;
    const slot = highest(d.pk.filter(c => c.day !== pk.day && c.day < 5 && c.hour >= 10 && c.hour <= 15), c => c.activeUsers);
    out.push(make(b, {
      severity: "info",
      headline: `Usage peaks ${DAY[pk.day]}, ${hour(pk.hour)} to ${hour((pk.hour + 1) % 24)}`,
      explain: `${pct(afterShare)} of activity is outside office hours (before 9 AM, after 6 PM or at weekends).`,
      diagnose: `Reminders land best just before the peak. ${DAY[slot.day]} ${hour(slot.hour)} is the busiest slot on another day, good for a live session.`,
      actions: [{ id: "schedule_session", label: `Schedule live session ${DAY[slot.day].slice(0, 3)} ${hour(slot.hour)}`, impact: "low", targets: [{ name: `${DAY[slot.day]}, ${hour(slot.hour)}`, detail: `${fmtNum(slot.activeUsers)} learners usually online` }] }],
      confidence: confidence(tot, 2000), facts: [{ label: "Peak hour", value: `${DAY[pk.day]} ${hour(pk.hour)} · ${fmtNum(pk.activeUsers)} active` }, { label: "Outside office hours", value: pct(afterShare) }, { label: "Suggested slot", value: `${DAY[slot.day]} ${hour(slot.hour)} · ${fmtNum(slot.activeUsers)} active` }],
      lowData: false,
    }, at));
  }

  // 6. Course start rate
  {
    const b: Base = { card: "course_start_rate", title: "Course Start Rate", category: "completion", formula: "Learners who started ÷ Learners assigned × 100" };
    const rs = d.sc.byDepartment.start, a = rs.reduce((s, r) => s + r.assigned, 0), st = rs.reduce((s, r) => s + r.reached, 0), all = rate(st, a) ?? 0;
    const lo = lowest(rs, r => rate(r.reached, r.assigned) ?? 0), lp = rate(lo.reached, lo.assigned) ?? 0, role = lowest(d.sc.byRole.start, r => rate(r.reached, r.assigned) ?? 0);
    const waiting = d.fa.individuals.filter(x => !x.startedAt && x.department === lo.group).map(x => ({ name: x.learner, detail: `${x.course} · assigned ${x.assignedAt.slice(0, 10)}` }));
    out.push(make(b, {
      severity: lp < 50 ? "high" : lp < 70 ? "medium" : "low",
      headline: `${lo.group} starts at ${pct(lp)}, the lowest department`,
      explain: `${pct(all)} of assigned learners have started a course. ${all < 70 ? "Fewer than 7 in 10 have begun, so many assignments are sitting untouched." : "Most assigned learners have begun."}`,
      diagnose: `${fmtNum(lo.assigned - lo.reached)} of ${fmtNum(lo.assigned)} in ${lo.group} have not started. By role, ${role.group} lags most (${pct(rate(role.reached, role.assigned))}).`,
      actions: [...(waiting.length ? [{ id: "send_reminder" as const, label: `Remind ${plural(lo.assigned - lo.reached, "learner")} in ${lo.group}`, impact: "high" as const, targets: waiting, total: lo.assigned - lo.reached }] : []), { id: "escalate", label: `Escalate to Head of ${lo.group}`, impact: "medium", targets: [head(lo.group)] }],
      confidence: confidence(a), facts: [{ label: "Overall start rate", value: pct(all) }, { label: `${lo.group} start rate`, value: `${pct(lp)} (${fmtNum(lo.reached)} of ${fmtNum(lo.assigned)})` }, { label: `${role.group} start rate`, value: pct(rate(role.reached, role.assigned)) }],
      lowData: a < MIN_LEARNERS,
    }, at));
  }

  // 7. Course completion rate
  {
    const b: Base = { card: "course_completion_rate", title: "Course Completion Rate", category: "completion", formula: "Learners who completed ÷ Learners assigned × 100" };
    const rs = d.sc.byCourse.completion, lo = lowest(rs, r => rate(r.reached, r.assigned) ?? 0), lp = rate(lo.reached, lo.assigned) ?? 0;
    const hrs = d.ts.byCourse.find(c => c.course === lo.group)?.avgHours ?? 0, others = avg(d.ts.byCourse.filter(c => c.course !== lo.group).map(c => c.avgHours)) ?? hrs;
    out.push(make(b, {
      severity: lp < 10 ? "high" : lp < 50 ? "medium" : "low",
      headline: `${lo.group} completes at ${pct(lp)}, the lowest course`,
      explain: `Only ${fmtNum(lo.reached)} of ${fmtNum(lo.assigned)} assigned learners have finished it.`,
      diagnose: hrs > others * 1.2 ? `It takes ${hrs.toFixed(1)} hours per learner, ${(hrs / others).toFixed(1)}x the other courses, so learners stall partway.` : "Its length is similar to other courses, so check due dates and reminders first.",
      actions: [{ id: "flag_review", label: hrs > others * 1.2 ? "Flag for splitting into modules" : "Flag for content review", impact: "high", targets: [{ name: lo.group, detail: `${pct(lp)} completion` }] }, { id: "extend_due", label: "Extend due dates", impact: "medium", targets: [{ name: lo.group, detail: `${fmtNum(lo.assigned - lo.reached)} learners not finished` }], go: DEPT_GO }],
      confidence: confidence(lo.assigned), facts: [{ label: `${lo.group} completion`, value: `${pct(lp)} (${fmtNum(lo.reached)} of ${fmtNum(lo.assigned)})` }, { label: "Hours per learner", value: hrs.toFixed(1) }, { label: "Other courses, hours per learner", value: others.toFixed(1) }],
      lowData: lo.assigned < MIN_LEARNERS,
    }, at));
  }

  // 8. Drop-off points
  {
    const b: Base = { card: "drop_off", title: "Drop-off Points", category: "completion", formula: "Each stage counts learners who reached at least that stage; drop-off is compared with the stage before." };
    const st = [["Assigned", d.fn.assigned], ["Enrolled", d.fn.enrolled], ["In Progress", d.fn.inProgress], ["Completed", d.fn.completed]] as const;
    const steps = st.slice(1).map(([l, v], i) => ({ from: st[i][0], to: l, lost: st[i][1] - v, share: rate(st[i][1] - v, st[i][1]) ?? 0 })), w = highest(steps, s => s.lost);
    out.push(make(b, {
      severity: w.share >= 40 ? "high" : "medium",
      headline: `Most learners drop between ${w.from} and ${w.to}`,
      explain: `${fmtNum(w.lost)} learners (${pct(w.share)}) left at this step, the largest loss in the funnel.`,
      diagnose: w.to === "In Progress" ? "They enrol but never open the first lesson, which points to access or awareness, not difficulty." : w.to === "Completed" ? "They start but stop before the end, which points to course length or a hard assessment." : "They are assigned but never enrol, so the assignment notice may not be reaching them.",
      actions: [{ id: "send_reminder", label: `Remind ${fmtNum(w.lost)} who stopped at ${w.from}`, impact: "high", targets: lowTargets, total: w.lost }, { id: "flag_review", label: "Flag the first module for review", impact: "medium", targets: [{ name: "First module of each course", detail: `Drop at ${w.from} to ${w.to}` }] }],
      confidence: confidence(d.fn.assigned), facts: steps.map(s => ({ label: `${s.from} to ${s.to}`, value: `${fmtNum(s.lost)} left (${pct(s.share)})` })),
      lowData: d.fn.assigned < MIN_LEARNERS,
    }, at));
  }

  // 9. Time to first activity
  {
    const b: Base = { card: "first_activity", title: "Time to First Activity", category: "completion", formula: "Time of first start − Time assigned, averaged across learners who started." };
    const slow = highest(d.fa.byDepartment, g => g.avgHours), waiting = d.fa.individuals.filter(x => !x.startedAt);
    const oldest = waiting.length ? Math.max(...waiting.map(x => (new Date(d.today).getTime() - new Date(x.assignedAt).getTime()) / 864e5)) : 0;
    out.push(make(b, {
      severity: waiting.length ? (oldest > 30 ? "high" : "medium") : "low",
      headline: waiting.length ? `${plural(d.fa.notStarted, "learner")} have not started yet` : "Every assigned learner has started",
      explain: `${slow.group} is slowest to begin, taking ${(slow.avgHours / 24).toFixed(1)} days on average.`,
      diagnose: waiting.length ? `The longest wait since assignment is ${plural(Math.round(oldest), "day")}.` : "No action needed.",
      actions: waiting.length ? [{ id: "send_reminder", label: `Remind ${plural(d.fa.notStarted, "learner")} now`, impact: "high", total: d.fa.notStarted, targets: waiting.map(x => ({ name: x.learner, detail: `${x.department} · ${x.course}` })) }, { id: "escalate", label: `Escalate to Head of ${slow.group}`, impact: "medium", targets: [head(slow.group)] }] : [],
      confidence: confidence(d.fa.individuals.length), facts: [{ label: "Not started", value: fmtNum(d.fa.notStarted) }, { label: `${slow.group}, avg days to start`, value: (slow.avgHours / 24).toFixed(1) }, { label: "Longest wait (sample)", value: `${Math.round(oldest)} days` }],
      lowData: false,
    }, at));
  }

  // 10. Compliance rate
  {
    const b: Base = { card: "compliance_rate", title: "Compliance Rate", category: "compliance", formula: "Learners who completed mandatory courses ÷ Learners assigned mandatory courses × 100" };
    const c = d.co, now = rate(c.completed, c.assigned) ?? 0, od = c.overdue.length, prog = Math.max(0, c.assigned - c.completed - od), best = rate(c.completed + prog, c.assigned) ?? 0;
    const lo = lowest(c.byCourse, x => rate(x.completed, x.assigned) ?? 0);
    out.push(make(b, {
      severity: od > 0 || now < 90 ? "high" : now < 100 ? "medium" : "low",
      headline: `${fmtNum(od)} overdue; ${pct(best)} reachable if the ${fmtNum(prog)} in progress finish on time`,
      explain: `${pct(now)} are compliant today. ${plural(od, "learner")} ${od === 1 ? "is" : "are"} overdue, and each is an audit finding because mandatory training is a regulatory requirement.`,
      diagnose: `${lo.course} is the main risk at ${pct(rate(lo.completed, lo.assigned))} completed.`,
      actions: [{ id: "send_reminder", label: `Remind ${plural(od, "overdue learner")}`, impact: "high", targets: byDue(c.overdue).map(r => ({ name: r.learner, detail: `${r.course} · ${plural(r.daysOverdue, "day")} overdue` })) },
        { id: "escalate", label: "Escalate to department heads", impact: "medium", targets: [...new Set(c.overdue.map(r => r.department))].map(head) },
        { id: "extend_due", label: "Extend due dates", impact: "low", targets: [{ name: lo.course, detail: `${fmtNum(lo.assigned - lo.completed)} not completed` }], go: DEPT_GO }],
      topic: "overdue", confidence: confidence(c.assigned), facts: [{ label: "Compliant", value: `${pct(now)} (${fmtNum(c.completed)} of ${fmtNum(c.assigned)})` }, { label: "Overdue", value: fmtNum(od) }, { label: "In progress", value: fmtNum(prog) }, { label: "If in-progress finish", value: pct(best) }, { label: `${lo.course} completion`, value: pct(rate(lo.completed, lo.assigned)) }],
      lowData: c.assigned < MIN_LEARNERS,
    }, at));
  }

  // 11. Overdue staff
  {
    const b: Base = { card: "overdue_staff", title: "Overdue Staff", category: "compliance", formula: "Learners past the due date of a mandatory course they have not completed." };
    const od = d.co.overdue, groups = DEPARTMENTS.map(x => ({ dept: x, rs: od.filter(r => r.department === x) })).filter(g => g.rs.length).sort((a, b) => b.rs.reduce((s, r) => s + r.daysOverdue, 0) - a.rs.reduce((s, r) => s + r.daysOverdue, 0));
    const long = od.filter(r => r.daysOverdue > 7).length;
    out.push(!od.length ? make(b, { severity: "low", headline: "No one is overdue today", explain: "Every learner with a mandatory course is within the due date.", diagnose: "Keep reminders running before due dates.", actions: [], confidence: 1, facts: [{ label: "Overdue", value: "0" }], lowData: false }, at)
      : make(b, {
        severity: long ? "high" : "medium",
        headline: `${plural(od.length, "learner")} overdue, ${fmtNum(long)} by more than a week`,
        explain: "Overdue mandatory training is visible to auditors. The longer it runs, the harder it is to explain.",
        diagnose: `Escalate in this order, by total days overdue: ${groups.slice(0, 3).map(g => `${g.dept} (${g.rs.length})`).join(", ")}.`,
        actions: [{ id: "send_reminder", label: `Send reminder to all ${fmtNum(od.length)}`, impact: "high", targets: byDue(od).map(r => ({ name: r.learner, detail: `${r.course} · ${plural(r.daysOverdue, "day")} overdue` })) },
          { id: "escalate", label: `Escalate to Head of ${groups[0].dept}`, impact: "medium", targets: [head(groups[0].dept)] }],
        topic: "overdue", confidence: confidence(od.length, 20), facts: [{ label: "Overdue", value: fmtNum(od.length) }, { label: "More than 7 days", value: fmtNum(long) }, ...groups.slice(0, 3).map(g => ({ label: `${g.dept} overdue`, value: fmtNum(g.rs.length) }))],
        lowData: false,
      }, at));
  }
  return out;
}

// ======================= Learning Progress & Skill Growth =======================
type Row = SkillRecord & Gaps;
const TARGET = 80;
export function progress(records: SkillRecord[], all: SkillRecord[], today: string): Insight[] {
  const at = today, rows: Row[] = records.map(r => ({ ...r, ...gaps(r) })), done = rows.filter(r => r.postL !== null);
  const by = <T,>(xs: T[], k: (x: T) => string) => [...new Set(xs.map(k))].map(v => [v, xs.filter(x => k(x) === v)] as const);
  const out: Insight[] = [];
  const advice = "Run a pre-test and a post-test on your next course to measure learning gain.";

  // 12. Learning gain
  {
    const b: Base = { card: "learning_gain", title: "Learning Gain", category: "completion", formula: "Post-test level − Pre-test level, averaged across learners who took the post-test." };
    if (done.length < MIN_LEARNERS) out.push(thin(b, at, `Only ${plural(done.length, "post-test")} in this period.`, advice, [{ label: "Post-tests", value: fmtNum(done.length) }]));
    else {
      const g = avg(done.map(r => r.gain!))!, cs = by(done, r => r.course).map(([c, rs]) => ({ c, g: avg(rs.map(r => r.gain!))!, n: rs.length })), lo = lowest(cs, x => x.g);
      const flat = g - lo.g < 0.3; // every course within 0.3 levels of the average: nothing to single out
      out.push(make(b, {
        severity: lo.g < 0.5 ? "medium" : "low",
        headline: flat ? `Every course gains close to the ${g.toFixed(1)}-level average` : `${lo.c} gains least: ${lo.g.toFixed(1)} levels against ${g.toFixed(1)} on average`,
        explain: `Post-tests are ${g.toFixed(1)} levels above pre-tests across ${plural(done.length, "completion")}${g >= 1 ? ", so training is working" : ", a small effect"}.`,
        diagnose: flat ? `The lowest, ${lo.c}, gains ${lo.g.toFixed(1)} levels, so no course stands out as weak.` : `Measured across ${plural(lo.n, "completion")}, so its content may not match what the test checks.`,
        actions: flat ? [] : [{ id: "flag_review", label: `Flag ${lo.c} for review`, impact: "medium", targets: [{ name: lo.c, detail: `${lo.g.toFixed(1)} levels gained` }] }],
        confidence: confidence(done.length), facts: [{ label: "Average gain", value: `${g.toFixed(1)} levels` }, { label: "Completions", value: fmtNum(done.length) }, { label: `${lo.c} gain`, value: `${lo.g.toFixed(1)} levels` }],
        lowData: false,
      }, at));
    }
  }

  // 13. Skill gap closure
  {
    const b: Base = { card: "gap_closure", title: "Skill Gap Closure Rate", category: "completion", formula: "Gaps closed ÷ Gaps found at pre-test × 100. A gap is closed when the post-test reaches the required level." };
    const had = done.filter(r => r.before > 0), closed = had.filter(r => r.after === 0).length, p = rate(closed, had.length) ?? 0, high = done.filter(r => (r.after ?? 0) >= 2);
    if (had.length < MIN_LEARNERS) out.push(thin(b, at, `Only ${plural(had.length, "gap")} measured in this period.`, advice, [{ label: "Gaps measured", value: fmtNum(had.length) }]));
    else {
      const top = highest(by(high.length ? high : had, r => r.course), x => x[1].length);
      out.push(make(b, {
        severity: high.length >= 20 ? "high" : high.length ? "medium" : "low",
        headline: high.length ? `${top[0]} holds ${fmtNum(top[1].length)} of ${fmtNum(high.length)} open high-priority gaps` : "No high-priority gaps left open",
        explain: `${pct(p)} of gaps are fully closed: ${fmtNum(closed)} of ${fmtNum(had.length)} found at pre-test now meet the required level.`,
        diagnose: high.length ? "These learners are still 2 or more levels below required after the post-test, so one course was not enough." : "Remaining gaps are within one level of required.",
        actions: [{ id: "assign_course", label: `Assign follow-up to ${plural(top[1].length, "learner")}`, impact: "high", targets: top[1].map(r => ({ name: r.learner, detail: `${r.course} · ${r.after} levels below` })), go: DEPT_GO },
          { id: "recommend_course", label: "Find courses for open gaps", impact: "medium", targets: [{ name: top[0], detail: `${top[1].length} high-priority gaps` }], go: { ...DEPT_GO, view: "catalog" } }],
        confidence: confidence(had.length), facts: [{ label: "Closed", value: `${fmtNum(closed)} of ${fmtNum(had.length)}` }, { label: "High-priority remaining", value: fmtNum(high.length) }, { label: `${top[0]} high-priority`, value: fmtNum(top[1].length) }],
        lowData: false,
      }, at));
    }
  }

  // 14. Competency level movement
  {
    const b: Base = { card: "level_movement", title: "Competency Level Movement", category: "completion", formula: "Post-test level − Pre-test level, for each completed course." };
    if (done.length < MIN_LEARNERS) out.push(thin(b, at, `Only ${plural(done.length, "completed course")} in this period.`, advice, [{ label: "Completions", value: fmtNum(done.length) }]));
    else {
      const stuck = done.filter(r => r.gain! <= 0), up2 = done.filter(r => r.gain! >= 2);
      const worst = highest(by(stuck.length ? stuck : done, r => r.course), x => x[1].length);
      out.push(make(b, {
        severity: rate(stuck.length, done.length)! >= 20 ? "medium" : "low",
        headline: stuck.length ? `${plural(worst[1].length, "learner")} in ${worst[0]} did not move up a level` : "Every learner moved up at least one level",
        explain: `${pct(rate(up2.length, done.length))} of completions moved up 2 or more levels and ${pct(rate(stuck.length, done.length))} did not move.`,
        diagnose: stuck.length ? `${worst[0]} accounts for ${pct(rate(worst[1].length, stuck.length))} of everyone who did not move.` : "No action needed.",
        actions: stuck.length ? [{ id: "assign_course", label: `Assign a refresher to ${plural(worst[1].length, "learner")}`, impact: "medium", targets: worst[1].map(r => ({ name: r.learner, detail: `${r.course} · L${r.preL} to L${r.postL}` })), go: DEPT_GO }] : [],
        confidence: confidence(done.length), facts: [{ label: "Moved 2+ levels", value: fmtNum(up2.length) }, { label: "No change", value: fmtNum(stuck.length) }, { label: `${worst[0]} no change`, value: fmtNum(stuck.length ? worst[1].length : 0) }],
        lowData: false,
      }, at));
    }
  }

  // 15. Critical skill coverage (today's position, so it reads every record)
  {
    const b: Base = { card: "critical_coverage", title: "Critical Skill Coverage", category: "compliance", formula: "Staff at or above required level ÷ All staff × 100, using each person's latest test." };
    const m = new Map<string, { skill: string; dept: string; name: string; cur: number; req: number }>();
    for (const r of all.map(r => ({ ...r, ...gaps(r) }))) for (const skill of r.competencies.filter(s => CRITICAL_SKILLS.includes(s))) {
      const k = `${r.learnerId}|${skill}`, p = m.get(k), cur = r.postL ?? r.preL;
      m.set(k, { skill, dept: r.department, name: r.learner, cur: Math.max(p?.cur ?? 0, cur), req: Math.max(p?.req ?? 0, r.required) });
    }
    const ps = [...m.values()], cov = (xs: typeof ps) => rate(xs.filter(p => p.cur >= p.req).length, xs.length) ?? 0, all2 = cov(ps);
    const skills = CRITICAL_SKILLS.map(s => ({ s, c: cov(ps.filter(p => p.skill === s)), n: ps.filter(p => p.skill === s).length })).filter(x => x.n), far = lowest(skills, x => x.c);
    const depts = by(ps.filter(p => p.skill === far.s), p => p.dept).map(([d, xs]) => ({ d, c: cov(xs), below: xs.filter(p => p.cur < p.req) })), dl = lowest(depts, x => x.c);
    out.push(make(b, {
      severity: all2 < TARGET - 20 ? "high" : all2 < TARGET ? "medium" : "low",
      headline: `${far.s} is furthest from target at ${pct(far.c)}`,
      explain: `${pct(all2)} of staff are at the required level against a ${TARGET}% target. Critical skills such as ${CRITICAL_SKILLS.slice(0, 2).join(" and ")} are regulatory focus areas, so the gap carries compliance risk.`,
      diagnose: `${dl.d} is lowest on ${far.s} at ${pct(dl.c)}, so start there.`,
      actions: [{ id: "assign_course", label: `Train ${plural(dl.below.length, "person", "people")} in ${dl.d} on ${far.s}`, impact: "high", targets: dl.below.map(p => ({ name: p.name, detail: `${far.s} · L${p.cur} of L${p.req}` })), go: DEPT_GO }],
      confidence: confidence(ps.length), facts: [{ label: "Overall coverage", value: pct(all2) }, { label: "Target", value: `${TARGET}%` }, ...skills.map(x => ({ label: `${x.s} coverage`, value: pct(x.c) })), { label: `${dl.d} on ${far.s}`, value: pct(dl.c) }],
      lowData: ps.length < MIN_LEARNERS,
    }, at));
  }
  return out;
}
