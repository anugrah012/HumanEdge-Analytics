// Pure calculation rules (spec §7). Rates are always derived from counts.
import type { Org, OrgPerson, OrgUnit } from "./service";

/** reached ÷ assigned × 100; null when assigned is 0 (render "—"). */
export const rate = (reached: number, assigned: number): number | null =>
  assigned === 0 ? null : (reached / assigned) * 100;

/** (current − previous) ÷ previous × 100, one decimal; null when previous is 0. */
export const deltaPct = (current: number, previous: number): number | null =>
  previous === 0 ? null : Math.round(((current - previous) / previous) * 1000) / 10;

/** Mean of `value` weighted by `weight`; null when total weight is 0. */
export function weightedAvg<T>(rows: T[], value: (r: T) => number, weight: (r: T) => number): number | null {
  let sum = 0, w = 0;
  for (const r of rows) { sum += value(r) * weight(r); w += weight(r); }
  return w === 0 ? null : sum / w;
}

export const fmtPct = (v: number | null, digits = 1) => (v === null ? "—" : `${v.toFixed(digits)}%`);
export const fmtNum = (v: number) => Math.round(v).toLocaleString("en-US");

/** Hours under 48 → "N hrs", otherwise "N.N days". */
export const fmtDuration = (hours: number | null) =>
  hours === null ? "—" : hours < 48 ? `${hours.toFixed(1)} hrs` : `${(hours / 24).toFixed(1)} days`;

export const avg = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

// ---------- knowledge gap rules (client sheet "Knowledge Gap Analysis") ----------
/** Score % → proficiency level in 20% bands: 0–20 → 1, 21–40 → 2, 41–60 → 3, 61–80 → 4, 81–100 → 5. */
export const level = (pct: number) => Math.min(5, Math.max(1, Math.ceil(pct / 20)));

export type Gaps = { preL: number; postL: number | null; gain: number | null; before: number; after: number | null; closed: number | null };
/** pre/post are test scores in %, required is a level (1–5). post is null until the post-test is taken.
 *  Gaps never go below 0: a learner already above the required level has no gap. */
export function gaps({ pre, post, required }: { pre: number; post: number | null; required: number }): Gaps {
  const preL = level(pre), postL = post === null ? null : level(post);
  const before = Math.max(0, required - preL), after = postL === null ? null : Math.max(0, required - postL);
  return { preL, postL, gain: postL === null ? null : postL - preL, before, after, closed: after === null ? null : before - after };
}

// ---------- knowledge gap analysis (calculation spec, 29 Nov 2026) ----------
// All scores are 0–100. R = benchmark, Pre = first pre-test, Post = latest final (null = no final yet).
export type GapStatus = "No data" | "In training" | "Not passed" | "Passed, gap remains" | "Proficient";
export const STATUS_ORDER: GapStatus[] = ["Not passed", "Passed, gap remains", "In training", "Proficient", "No data"];
/** Zones, first match: below pass mark → Not passed; below R → Passed, gap remains; else Proficient. */
const zone = (score: number, pass: number, R: number): GapStatus => (score < pass ? "Not passed" : score < R ? "Passed, gap remains" : "Proficient");
/** Ratio of sums × 100; null (shown blank) when there was no gap to close. */
const closure = (closed: number, before: number) => (before === 0 ? null : (closed / before) * 100);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export type CourseIn = { benchmark: number; passMark: number; pre: number; post: number | null };
export type CourseGap = { before: number; after: number | null; closed: number | null; closure: number | null; gain: number | null; passed: boolean | null; status: GapStatus; alreadyProficient: boolean; regressed: boolean };
/** Layer 1: one learner, one course. */
export function courseGap({ benchmark: R, passMark, pre, post }: CourseIn): CourseGap {
  const before = Math.max(0, R - pre), alreadyProficient = pre >= R;
  if (post === null) return { before, after: null, closed: null, closure: null, gain: null, passed: null, status: "In training", alreadyProficient, regressed: false };
  const after = Math.max(0, R - post), closed = before - after;
  return { before, after, closed, closure: closure(closed, before), gain: post - pre, passed: post >= passMark, status: zone(post, passMark, R), alreadyProficient, regressed: post < pre };
}

export type DomainGap = { n: number; inTraining: number; R: number | null; pass: number | null; pre: number | null; post: number | null; before: number | null; after: number | null; sumBefore: number; sumClosed: number; closure: number | null; lowConfidence: boolean; status: GapStatus };
/** Layer 2: one learner, one domain. Completed courses only; courses without a final count as In training.
 *  Gaps are clamped per course before averaging; closure is a ratio of sums. */
export function domainGap(courses: CourseIn[]): DomainGap {
  const done = courses.filter(c => c.post !== null), g = done.map(courseGap), inTraining = courses.length - done.length;
  const m = (xs: number[]) => avg(xs);
  if (!done.length) {
    // In training only: the starting gap is already known
    const t = courses.map(courseGap);
    return { n: 0, inTraining, R: m(courses.map(c => c.benchmark)), pass: m(courses.map(c => c.passMark)), pre: m(courses.map(c => c.pre)), post: null, before: m(t.map(x => x.before)), after: null,
      sumBefore: 0, sumClosed: 0, closure: null, lowConfidence: false, status: courses.length ? "In training" : "No data" };
  }
  const R = m(done.map(c => c.benchmark))!, pass = m(done.map(c => c.passMark))!, post = m(done.map(c => c.post!))!;
  const sumBefore = sum(g.map(x => x.before)), sumClosed = sum(g.map(x => x.closed!));
  return { n: done.length, inTraining, R, pass, pre: m(done.map(c => c.pre)), post, before: sumBefore / done.length, after: m(g.map(x => x.after!)),
    sumBefore, sumClosed, closure: closure(sumClosed, sumBefore), lowConfidence: done.length === 1, status: zone(post, pass, R) };
}

export type GroupGap = { withData: number; groupSize: number; avgAfter: number | null; proficient: number; proficientPct: number | null; closure: number | null; R: number | null; pre: number | null; post: number | null; inTraining: number };
/** Layer 3: a group, one domain. `rows` = the group's learner × domain results; groupSize = learners in the group (coverage denominator). */
export function groupGap(rows: DomainGap[], groupSize: number): GroupGap {
  const d = rows.filter(r => r.n > 0), proficient = d.filter(r => r.post! >= r.R!).length;
  return { withData: d.length, groupSize, avgAfter: avg(d.map(r => r.after!)), proficient, proficientPct: rate(proficient, d.length), closure: closure(sum(d.map(r => r.sumClosed)), sum(d.map(r => r.sumBefore))),
    R: avg(d.map(r => r.R!)), pre: avg(d.map(r => r.pre!)), post: avg(d.map(r => r.post!)), inTraining: rows.filter(r => r.n === 0 && r.inTraining > 0).length };
}

/** Knowledge area score on the final: correct of 5 → 0–100. */
export const areaScore = (correct: number) => (correct / 5) * 100;

// ---------- organization hierarchy: who reviews whom ----------
export type Review = { name: string | null; role: string; source: "Default" | "Uploaded" };
export type OrgPeople = { person: OrgPerson; unit: OrgUnit | null; province: string | null; review: Review }[];

/** Default rules: HR Head reviews Cluster Heads and Dept Heads; Cluster Head reviews the province's Branch Managers;
 *  a unit head reviews their team. A row in the uploaded list replaces the default for that person.
 *  The HR Head's own reviewer has no default: it only comes from the list. */
export function reviews(org: Org, useUpload: boolean): OrgPeople {
  const up = new Map(useUpload ? org.upload.map(u => [u.person, u]) : []);
  const prov = new Map(org.provinces.map(p => [p.id, p]));
  const out: OrgPeople = [];
  const add = (person: OrgPerson, unit: OrgUnit | null, province: string | null, name: string | null, role: string) => {
    const u = up.get(person.id);
    out.push({ person, unit, province, review: u ? { name: u.reviewer, role: u.role, source: "Uploaded" } : { name, role, source: "Default" } });
  };
  for (const p of org.provinces) if (p.head) add(p.head, null, p.id, org.hrHead, "HR Head");
  for (const u of org.units) {
    const ph = u.province ? prov.get(u.province)?.head : null;
    if (u.head) u.kind === "branch" ? add(u.head, u, u.province, ph?.name ?? null, `Cluster Head, ${prov.get(u.province!)?.name}`)
      : add(u.head, u, null, u.id === org.hrDept ? null : org.hrHead, "HR Head");
    for (const m of u.members) add(m, u, u.province, u.head?.name ?? null, u.kind === "branch" ? "Branch Manager" : "Department Head");
  }
  return out;
}

/** Coverage = people with a reviewer ÷ all people. Missing heads = provinces and units with no head (each leaves a team unreviewed). */
export function coverage(org: Org, people: OrgPeople) {
  const reviewed = people.filter(p => p.review.name).length;
  const missingHeads = org.provinces.filter(p => !p.head).length + org.units.filter(u => !u.head).length;
  return { people: people.length, reviewed, without: people.length - reviewed, pct: people.length ? (reviewed / people.length) * 100 : null, missingHeads };
}
