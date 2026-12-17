// Learning Progress & Skill Growth tab.
// Reads the same learner × course records (pre-test, required level, post-test) — see client sheet.
import { useState, type ReactNode } from "react";
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import * as api from "./analytics/service";
import type { AnalyticsFilters, SkillRecord } from "./analytics/service";
import { avg, fmtNum, fmtPct, gaps, rate, type Gaps } from "./analytics/calc";
import { Arrow, Bars, Card, Explain, Levels, CountUp, Txt, useAsync, type Async } from "./ui";
import { ChartTip, Gauge, axis, shortDate } from "./sections";
import { Ai, AiTop } from "./ai";

type P = { f: AnalyticsFilters; fk: string };
type Row = SkillRecord & Gaps;
type Done = Row & { postL: number; gain: number; after: number; closed: number };

const signed = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}`;
const isDone = (r: Row): r is Done => r.postL !== null;
const mean = <T,>(rs: T[], fn: (r: T) => number) => avg(rs.map(fn)) ?? 0;
/** Group rows by key; a row with several keys (e.g. competencies) lands in each group. */
function group<T>(rows: T[], key: (r: T) => string | string[]): [string, T[]][] {
  const m = new Map<string, T[]>();
  for (const r of rows) for (const k of [key(r)].flat()) { const a = m.get(k); if (a) a.push(r); else m.set(k, [r]); }
  return [...m];
}
const weekOf = (d: string) => { const x = new Date(d); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
const useRows = (f: AnalyticsFilters, fk: string, allTime = false) =>
  useAsync(() => api.getSkillRecords(allTime ? { ...f, from: "2000-01-01" } : f).then(rs => rs && rs.map(r => ({ ...r, ...gaps(r) }))), [fk, allTime]);
const None = ({ children }: { children: ReactNode }) => <div className="state" style={{ minHeight: 200 }}><strong>{children}</strong><span>Try a wider date range.</span></div>;
const Key = ({ items }: { items: [string, string][] }) => <div className="chart-key">{items.map(([l, c]) => <span key={l}><i style={{ background: c }} />{l}</span>)}</div>;
/** KPI header: label / value (+unit) / caption. `aside` sits to the right of the value. */
const Kpi = ({ label, value, unit, caption, aside }: { label: string; value: ReactNode; unit?: string; caption?: ReactNode; aside?: ReactNode }) => (
  <div className="kpi-h">
    <span className="kpi-h-label"><Txt text={label} delay={150} /></span>
    <div className="kpi-h-row"><span className="kpi-h-value">{value}{unit && <small>{unit}</small>}</span>{aside}</div>
    {caption && <span className="kpi-h-cap">{caption}</span>}
  </div>
);
// "View by" grouping shared by Learning Gain and Competency Level Movement
type By = "course" | "department" | "cluster" | "branch" | "role" | "position" | "learner";
const VIEWS: [By, string][] = [["course", "Course"], ["department", "Department"], ["cluster", "Cluster"], ["branch", "Branch"], ["role", "Functional title"], ["position", "Job position"], ["learner", "Individual learner"]];
function useViewBy(q: Async<Row[]>) {
  const [by, setBy] = useState<By>("course");
  const [who, setWho] = useState("");
  const names = [...new Set((q.data ?? []).map(r => r.learner))].sort();
  const tools = <>
    <select className="sel" aria-label="View by" value={by} onChange={e => setBy(e.target.value as By)}>{VIEWS.map(([v, l]) => <option key={v} value={v}>By {l}</option>)}</select>
    {by === "learner" && <><input className="sel" list="learner-names" placeholder="Search learner" aria-label="Learner" value={who} onChange={e => setWho(e.target.value)} /><datalist id="learner-names">{names.map(n => <option key={n} value={n} />)}</datalist></>}
  </>;
  // individual view: one learner's courses; otherwise group by the chosen field
  const pick = <T extends Row>(rs: T[]): [string, T[]][] => by === "learner" ? group(rs.filter(r => r.learner === who), r => r.course) : group(rs, r => r[by]);
  return { by, who, tools, pick };
}
const PickLearner = () => <div className="state" style={{ minHeight: 200 }}><strong>Select a learner</strong><span>Search by name to see their results.</span></div>;

const pctFmt = (v: number) => `${v.toFixed(1)}%`;
export const TARGET_COVERAGE = 80; // % of staff at required level; client-configurable

// ======================= Learning Progress & Skill Growth =======================
export function ProgressTab({ f, fk }: P) {
  const q = useRows(f, fk);
  return <div className="grid"><AiTop /><LearningGain q={q} f={f} /><GapClosure q={q} /><LevelMovement q={q} /><CriticalCoverage f={f} fk={fk} /></div>;
}

const LOW_SAMPLE = 5; // completions per bucket below which a trend point is flagged
const tick = (v: number) => (v === 0 ? "0" : signed(v));
const monthOf = (d: string) => `${d.slice(0, 7)}-01`;
const monthName = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

function LearningGain({ q, f }: { q: Async<Row[]>; f: AnalyticsFilters }) {
  const view = useViewBy(q);
  const [trendOn, setTrend] = useState(false);
  const [course, setCourse] = useState("");
  const monthly = (+new Date(f.to) - +new Date(f.from)) / 864e5 > 56; // > 8 weeks → monthly buckets
  const bucketName = monthly ? "Month" : "Week of";
  return (
    <Card className="c8" i={0} q={q} skeleton={320} title="Learning Gain"
      info={<Explain what="Average skill-level improvement after training." how="Post-test level − Pre-test level, averaged across learners who took the post-test this period." note={<>Test scores map to levels:<Levels /></>} />}
      tools={<>{trendOn
        ? <select className="sel sel-pill" aria-label="Course" value={course} onChange={e => setCourse(e.target.value)}><option value="">All courses</option>{api.COURSES.map(c => <option key={c}>{c}</option>)}</select>
        : view.tools}
        <button className="switch switch-pill" role="switch" aria-checked={trendOn} onClick={() => setTrend(v => !v)}>Trend<span className="switch-track" aria-hidden /></button></>}>
      {rows => {
        const all = rows.filter(isDone);
        // trend view is scoped to the selected course; headline and average line follow the same rows
        const done = trendOn && course ? all.filter(r => r.course === course) : all;
        if (!done.length) return <None>No post-tests in this period</None>;
        const avgGain = mean(done, r => r.gain), pre = mean(done, r => r.preL), post = mean(done, r => r.postL);
        if (!trendOn && view.by === "learner" && !view.who) return <PickLearner />;
        if (!trendOn && view.by === "learner" && !done.some(r => r.learner === view.who)) return <None>{view.who} has no completed post-tests in this period</None>;
        const bars = view.pick(done).map(([k, rs]) => ({ k, pre: mean(rs, r => r.preL), post: mean(rs, r => r.postL), n: rs.length })).sort((a, b) => b.post - b.pre - (a.post - a.pre));
        // each point = mean gain of post-tests completed in that bucket, so the completion-weighted mean of points = avgGain
        const trend = group(done, r => (monthly ? monthOf : weekOf)(r.completedAt!)).map(([date, rs]) => ({ date, gain: mean(rs, r => r.gain), pre: mean(rs, r => r.preL), post: mean(rs, r => r.postL), n: rs.length })).sort((a, b) => a.date.localeCompare(b.date));
        const gains = trend.map(t => t.gain), lo = Math.floor((Math.min(...gains) - 0.5) / 0.5) * 0.5, hi = Math.ceil((Math.max(...gains) + 0.5) / 0.5) * 0.5;
        const ticks = Array.from({ length: Math.round((hi - lo) / 0.5) + 1 }, (_, i) => lo + i * 0.5);
        const label = (d: string) => (monthly ? monthName(d) : shortDate(d));
        return <>
          <Ai card="learning_gain" />
          {trendOn
            ? <Kpi label="Period average gain" value={<CountUp value={avgGain} format={signed} />} unit="levels"
              caption={<>Period average · L{pre.toFixed(1)} before to L{post.toFixed(1)} after · {fmtNum(done.length)} completions</>} />
            : <div className="kpi-line"><Kpi label="Average gain" value={<CountUp value={avgGain} format={signed} />} unit="levels"
              aside={<div className="lv">
                <div className="lv-chips"><span className="lv-chip"><i style={{ background: "var(--st-track)" }} />L{pre.toFixed(1)}</span><Arrow /><span className="lv-chip"><i style={{ background: "var(--st-done)" }} />L{post.toFixed(1)}</span></div>
                <span className="kpi-h-cap">{fmtNum(done.length)} completions</span>
              </div>} />
              <Key items={[["Pre-test", "var(--st-track)"], ["Post-test", "var(--st-done)"]]} /></div>}
          {trendOn && trend.length < 2
            ? <div className="trend-empty" style={{ height: 260 }}>Not enough data to show a trend. Try a longer date range.</div>
            : <>{trendOn && <span className="axis-cap">Avg levels gained</span>}
          <div style={{ height: trendOn ? 260 : 220 }} role="img" aria-label={trendOn ? `Average gain per ${monthly ? "month" : "week"}, period average ${signed(avgGain)} levels` : "Average level before and after training"}>
            <ResponsiveContainer>
              {trendOn
                ? <ComposedChart data={trend} margin={{ top: 24, right: 12, left: 0, bottom: 0 }}>
                  <defs><linearGradient id="lgFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--st-track)" stopOpacity={0.22} /><stop offset="100%" stopColor="var(--st-track)" stopOpacity={0} /></linearGradient></defs>
                  <CartesianGrid vertical={false} stroke="var(--neutral-200)" strokeDasharray="4 4" />
                  <XAxis dataKey="date" {...axis} tickFormatter={label} tickMargin={10} padding={{ left: 16, right: 16 }}
                    label={{ value: bucketName, position: "insideBottomRight", offset: -2, fontSize: 11, fill: "var(--tx-cap)" }} height={44} />
                  <YAxis {...axis} width={40} domain={[lo, hi]} ticks={ticks} tickFormatter={v => tick(+v)} />
                  <ReferenceLine y={avgGain} stroke="var(--tx-label)" strokeDasharray="4 4" label={{ value: `Avg ${signed(avgGain)}`, position: "insideBottomRight", offset: 6, fontSize: 11, fill: "var(--tx-label)" }} />
                  <Tooltip cursor={{ stroke: "var(--neutral-300)", strokeDasharray: "3 3" }} content={<ChartTip render={p => <div className="tip-card">
                    <div className="tip-muted">{bucketName} {label(String(p.date))}</div>
                    <div>Avg gain <b>{(+p.gain >= 0 ? "+" : "") + (+p.gain).toFixed(2)} levels</b></div>
                    <div>Pre L{(+p.pre).toFixed(1)} <Arrow /> Post L{(+p.post).toFixed(1)}</div>
                    <div className="tip-muted">{fmtNum(+p.n)} completions</div>
                    {+p.n < LOW_SAMPLE && <div className="low">Low sample</div>}
                  </div>} />} />
                  <Area isAnimationActive={false} type="monotone" dataKey="gain" stroke="var(--st-track)" strokeWidth={2} fill="url(#lgFill)"
                    dot={(d: { cx: number; cy: number; index: number; payload: { n: number; gain: number } }) => {
                      const last = d.index === trend.length - 1, hollow = d.payload.n < LOW_SAMPLE;
                      return <g key={d.index}>
                        <circle cx={d.cx} cy={d.cy} r={4} fill={hollow ? "var(--neutral-0)" : "var(--st-track)"} stroke="var(--st-track)" strokeWidth={hollow ? 1.5 : 0} />
                        {last && <text x={d.cx} y={d.cy - 10} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--tx-value)">{signed(d.payload.gain)}</text>}
                      </g>;
                    }}
                    activeDot={{ r: 5, fill: "var(--st-track)", stroke: "var(--neutral-0)", strokeWidth: 2 }} />
                </ComposedChart>
                : <BarChart data={bars} layout="vertical" margin={{ top: 0, right: 8, left: 0, bottom: 0 }} barGap={3}>
                  <CartesianGrid horizontal={false} stroke="var(--neutral-200)" strokeDasharray="4 4" />
                  <XAxis type="number" {...axis} domain={[0, 5]} ticks={[1, 2, 3, 4, 5]} tickFormatter={v => `L${v}`} />
                  <YAxis type="category" dataKey="k" {...axis} width={180} tick={{ fill: "var(--neutral-600)", fontSize: 12 }} />
                  <Tooltip cursor={{ fill: "var(--neutral-50)" }} content={<ChartTip render={p => <><div className="tip-muted">{p.k}</div><div>L{(+p.pre).toFixed(1)} <Arrow /> <b>L{(+p.post).toFixed(1)}</b> ({signed(+p.post - +p.pre)} levels)</div><div className="tip-muted">{fmtNum(+p.n)} completions</div></>} />} />
                  <Bar isAnimationActive={false} dataKey="pre" fill="var(--st-track)" radius={5} barSize={10} />
                  <Bar isAnimationActive={false} dataKey="post" fill="var(--st-done)" radius={5} barSize={10} />
                </BarChart>}
            </ResponsiveContainer>
          </div></>}
        </>;
      }}
    </Card>
  );
}

function GapClosure({ q }: { q: Async<Row[]> }) {
  return (
    <Card className="c4 narrow" i={1} q={q} skeleton={320} title="Skill Gap Closure Rate"
      info={<Explain what="Share of skill gaps that training has fully closed." how="Gaps closed ÷ Gaps found at pre-test × 100. A gap is closed when the post-test reaches the required level." note="High-priority gaps are still 2 or more levels below required." />}>
      {rows => {
        const had = rows.filter(isDone).filter(r => r.before > 0), closed = had.filter(r => r.after === 0).length, pct = rate(closed, had.length);
        // ponytail: "high-priority" = 2+ levels below required; client to confirm the definition
        const high = rows.filter(isDone).filter(r => r.after >= 2);
        const byComp = group(high, r => r.course).map(([k, rs]) => ({ k, n: rs.length })).sort((a, b) => b.n - a.n);
        if (!had.length) return <None>No closed assessments in this period</None>;
        return <>
          <Ai card="gap_closure" />
          <div className="ring-wrap kpi-ring" role="img" aria-label={`${fmtPct(pct)} of gaps fully closed: ${fmtNum(closed)} of ${fmtNum(had.length)}`}>
            <Gauge pct={pct ?? 0} color="var(--st-done)" track="var(--st-rail)" size={168} />
            <div className="center"><div className="kpi-h-value"><CountUp value={pct ?? 0} format={pctFmt} /></div><div className="kpi-h-cap">gaps fully closed</div></div>
          </div>
          <div className="hp"><b>{fmtNum(high.length)}</b> high-priority gaps remaining</div>
          <Bars color="var(--st-warn)"max={Math.max(1, ...byComp.map(c => c.n))} rows={byComp.map(c => ({ label: c.k, value: c.n, text: fmtNum(c.n) }))} />
        </>;
      }}
    </Card>
  );
}

const MOVE: [string, string, (g: number) => boolean][] = [
  ["No change", "var(--st-none)", g => g <= 0], ["+1 level", "var(--st-warn)", g => g === 1],
  ["+2 levels", "var(--st-track)", g => g === 2], ["+3 or more", "var(--st-done)", g => g >= 3],
];
function LevelMovement({ q }: { q: Async<Row[]> }) {
  const view = useViewBy(q);
  return (
    <Card className="c6" i={2} q={q} skeleton={300} title="Competency Level Movement"
      info={<Explain what="How many levels learners moved up (or down) in each course." how="Post-test level − Pre-test level, for each completed course." note={<>Test scores map to levels:<Levels /></>} />}
      tools={view.tools}>
      {rows => {
        if (view.by === "learner" && !view.who) return <PickLearner />;
        const done = rows.filter(isDone).filter(r => view.by !== "learner" || r.learner === view.who);
        if (!done.length) return <None>{view.by === "learner" ? `${view.who} has no completed post-tests in this period` : "No post-tests in this period"}</None>;
        // one entry per learner × completed course, so legend totals equal the per-row totals
        const count = (rs: Done[]) => MOVE.map(([, , t]) => rs.filter(r => t(r.gain)).length);
        const groups = view.pick(done).map(([k, rs]) => ({ k, c: count(rs), n: rs.length })).sort((a, b) => a.c[0] / a.n - b.c[0] / b.n);
        const all = count(done);
        return <>
          <Ai card="level_movement" />
          <div className="stack-rows">
            {groups.map((g, gi) => <div key={g.k} className="stack-row" style={{ ["--i" as string]: gi }}>
              <span className="label" title={g.k}>{g.k}</span>
              <div className="stack-bar" role="img" aria-label={`${g.k}: ${MOVE.map(([l], i) => `${l} ${g.c[i]}`).join(", ")}`}>
                {MOVE.map(([l, c], i) => g.c[i] > 0 && <span key={l} className="has-tip" style={{ width: `${(g.c[i] / g.n) * 100}%`, background: c }}>
                  <span className="tip"><span className="tip-muted">{g.k}</span><span><b>{fmtNum(g.c[i])}</b> moved {l === "No change" ? "no levels" : l}</span><span className="tip-muted">{fmtPct(rate(g.c[i], g.n))} of {fmtNum(g.n)}</span></span>
                </span>)}
              </div>
              <span className="muted">{fmtNum(g.n)}</span>
            </div>)}
          </div>
          <div className="move-key">{MOVE.map(([l, c], i) => <span key={l}><i style={{ background: c }} />{l} <b>{fmtNum(all[i])}</b><small>({fmtPct(rate(all[i], done.length), 0)})</small></span>)}</div>
        </>;
      }}
    </Card>
  );
}

// 4 soft bands: needs attention / on track (2 steps) / at target
// one green ramp, light → dark as coverage climbs: the same tokens as the Peak Usage heat map, so both tabs read alike
// capped at green-500: 100 → 300 → 400 (mix) → 500
export const COVER: [string, string, number][] = [["<50%", "var(--secondary-100)", 0], ["50-69%", "var(--secondary-300)", 50], ["70-79%", "color-mix(in srgb, var(--secondary-300), var(--secondary-500))", 70], ["80%+", "var(--secondary-500)", TARGET_COVERAGE]];
export const band = (pct: number | null) => (pct === null ? "var(--neutral-100)" : COVER.filter(b => pct >= b[2]).pop()![1]);
function CriticalCoverage({ f, fk }: P) {
  const q = useRows(f, fk, true); // current state, not just this period
  return (
    <Card className="c6" i={3} q={q} skeleton={300} title="Critical Skill Coverage"
      info={<Explain what={<>Share of staff already at the required level in priority skills: {api.CRITICAL_SKILLS.join(", ")}.</>} how="Staff at or above required level ÷ All staff × 100, using each person's latest test." note="Shows today's position, so the date range doesn't apply." />}>
      {rows => {
        const pairs = new Map<string, { skill: string; dept: string; cur: number; req: number }>();
        for (const r of rows) for (const skill of r.competencies.filter(s => api.CRITICAL_SKILLS.includes(s))) {
          const k = `${r.learnerId}|${skill}`, p = pairs.get(k), cur = r.postL ?? r.preL;
          pairs.set(k, { skill, dept: r.department, cur: Math.max(p?.cur ?? 0, cur), req: Math.max(p?.req ?? 0, r.required) });
        }
        const list = [...pairs.values()], depts = api.DEPARTMENTS.filter(d => list.some(p => p.dept === d));
        const cell = (skill: string, dept?: string) => { const ps = list.filter(p => p.skill === skill && (!dept || p.dept === dept)); return { met: ps.filter(p => p.cur >= p.req).length, n: ps.length }; };
        const overall = rate(list.filter(p => p.cur >= p.req).length, list.length);
        return <>
          <Ai card="critical_coverage" />
          <div className="kpi-line"><Kpi label="Staff at required level" value={<CountUp value={overall ?? 0} format={pctFmt} />} caption={`Across ${api.CRITICAL_SKILLS.length} critical skills`}
            aside={<div className="target" role="img" aria-label={`${fmtPct(overall)} of target ${TARGET_COVERAGE}%`}>
              <span className="target-bar"><span style={{ width: `${overall ?? 0}%` }} /><i style={{ left: `${TARGET_COVERAGE}%` }} /></span>
              <span className="kpi-h-cap">Target {TARGET_COVERAGE}%</span>
            </div>} />
            <div className="cover-legend">{COVER.map(([l, c]) => <span key={l}><i style={{ background: c }} />{l}</span>)}</div></div>
          <div className="cover" style={{ gridTemplateColumns: `110px repeat(${depts.length + 1}, minmax(0, 1fr))` }}>
            <span />{[...depts, "All"].map(d => <span key={`h${d}`} className={`cover-x${d === "All" ? " all" : ""}`}>{d}</span>)}
            {api.CRITICAL_SKILLS.map((s, si) => [<span key={`y${s}`} className="cover-y">{s}</span>, ...[...depts, ""].map((d, di) => {
              const c = cell(s, d || undefined), pct = rate(c.met, c.n);
              return <div key={`${s}|${d}`} tabIndex={0} className={`cover-cell has-tip${d ? "" : " all"}${di >= depts.length - 1 ? " tip-left" : ""}`} style={{ background: band(pct), ["--d" as string]: `${(si + di) * 40}ms` }} aria-label={`${s}, ${d || "all departments"}: ${fmtPct(pct, 0)}`}>
                <span className="tip" aria-hidden><span className="tip-muted tip-date">{s} · {d || "All departments"}</span><span><b style={{ fontSize: 22 }}>{fmtPct(pct, 0)}</b> at required level</span><span className="tip-muted" style={{ fontSize: 11 }}>{fmtNum(c.met)} of {fmtNum(c.n)} staff</span></span>
              </div>;
            })])}
          </div>
        </>;
      }}
    </Card>
  );
}
