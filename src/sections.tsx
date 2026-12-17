import { useEffect, useRef, useState, type ReactNode } from "react";
import { Area, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import * as api from "./analytics/service";
import type { AnalyticsFilters, Granularity, RateRow } from "./analytics/service";
import { fmtDuration, fmtNum, fmtPct, rate, weightedAvg } from "./analytics/calc";
import { Ai, AiTop } from "./ai";
import { Arrow, Bars, Card, Explain, Icon, CountUp, DataTable, Delta, Overlay, Seg, toast, Txt, useAsync, type Async, type Col } from "./ui";

type P = { f: AnalyticsFilters; fk: string };
// multi-colour palette (tokens in styles.css)
const PAL = ["var(--c-blue)", "var(--c-violet)", "var(--c-teal)", "var(--c-orange)", "var(--c-pink)", "var(--c-amber)", "var(--c-sky)", "var(--c-green)"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_FULL = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
export const shortDate = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
export const axis = { stroke: "var(--neutral-400)", fontSize: 11, tickLine: false, axisLine: false } as const;
const sum = (rows: RateRow[]) => rows.reduce((s, r) => ({ a: s.a + r.assigned, r: s.r + r.reached }), { a: 0, r: 0 });

export function ChartTip({ active, payload, render }: { active?: boolean; payload?: { payload: Record<string, number | string> }[]; render: (p: Record<string, number | string>) => ReactNode }) {
  if (!active || !payload?.length) return null;
  return <div className="tip">{render(payload[0].payload)}</div>;
}

export function Dashboard({ f, fk }: P) {
  return (
    <div className="grid">
      <AiTop /><ActiveUsers f={f} fk={fk} /><LoginFreq f={f} fk={fk} /><Devices f={f} fk={fk} /><TimeSpent f={f} fk={fk} /><Heatmap f={f} fk={fk} />
      <RateCards f={f} fk={fk} /><Funnel f={f} fk={fk} /><FirstActivity f={f} fk={fk} /><Compliance f={f} fk={fk} />
    </div>
  );
}

// ---------- 1. Active users ----------
function MiniStat<T>({ q, label, pick, i, color, icon: Ico }: { q: Async<T>; label: string; i: number; color: string; icon: () => ReactNode; pick: (d: T) => { v: number; total: number; delta?: number; dl?: string } }) {
  const p = q.status === "ready" && q.data ? pick(q.data) : null;
  return (
    <div className="kpi static" style={{ ["--i" as string]: i, ["--c" as string]: color }}>
      <span className="kpi-top"><span className="kpi-icon"><Ico /></span><span className="kpi-label"><Txt text={label} delay={i * 90 + 150} /></span></span>
      {p ? <span className="kpi-value"><CountUp value={p.v} /><span className="kpi-side">{p.delta !== undefined && <Delta pct={p.delta} label={p.dl} />}<span className="kpi-sub">{fmtPct(rate(p.v, p.total))} of all learners</span></span></span>
        : q.status === "error" ? <button className="btn-text" onClick={q.retry}>Couldn't load · Retry</button>
        : q.status === "empty" ? <span className="kpi-value">—</span> : <span className="skel" style={{ height: 28, width: 110 }} />}
    </div>
  );
}

function ActiveUsers({ f, fk }: P) {
  const q = useAsync(() => api.getActiveUsers(f), [fk]);
  const [g, setG] = useState<Granularity>("daily");
  const tr = useAsync(() => api.getActiveUsers(f, g), [fk, g]);
  const note = (label: string, d: api.DeltaPct, prev: string) => <span className="note" title={`${fmtNum(d.current)} this ${label} vs ${fmtNum(d.previous)} last ${label}`}>{label === "week" ? "Weekly" : "Monthly"} <Delta pct={d.pct} label={prev} /></span>;
  return <>
    <div className="c12 kpi-row">
    <MiniStat i={0} color="var(--c-blue)" icon={Icon.users} q={q} label="Daily Active Users" pick={d => ({ v: d.dau, total: d.totalLearners })} />
    <MiniStat i={1} color="var(--c-violet)" icon={Icon.users} q={q} label="Weekly Active Users" pick={d => ({ v: d.wau.current, total: d.totalLearners, delta: d.wau.pct, dl: "vs last week" })} />
    <MiniStat i={2} color="var(--c-teal)" icon={Icon.users} q={q} label="Monthly Active Users" pick={d => ({ v: d.mau.current, total: d.totalLearners, delta: d.mau.pct, dl: "vs last month" })} />
    </div>
    <Card id="usage-active" className="c12" q={tr} skeleton={260} title="Active Users"
      info={<Explain what="How many learners actively used the platform each day, week and month."
        how={<>A learner counts as active if they did at least one of these:<ul>{api.MEANINGFUL_ACTIONS.map(a => <li key={a}>{a}</li>)}</ul></>} />}
      sub={q.data && <span className="notes">{note("week", q.data.wau, "vs last week")}{note("month", q.data.mau, "vs last month")}</span>}
      tools={<Seg label="Granularity" value={g} onChange={setG} options={[["daily", "Daily"], ["weekly", "Weekly"], ["monthly", "Monthly"]]} />}>
      {d => <>
        <Ai card="active_users" />
        <div style={{ height: 260 }} role="img" aria-label={`Active users, ${fmtNum(d.series[d.series.length - 1].users)} in the latest period`}>
          <ResponsiveContainer>
            <ComposedChart data={d.series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs><linearGradient id="auFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--primary-500)" stopOpacity={0.22} /><stop offset="100%" stopColor="var(--primary-500)" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid vertical={false} stroke="var(--neutral-200)" strokeDasharray="4 4" />
              <XAxis dataKey="date" {...axis} tickFormatter={shortDate} minTickGap={32} tickMargin={10} />
              <YAxis {...axis} width={40} tickCount={5} tickFormatter={v => fmtNum(v)} />
              <Tooltip cursor={{ stroke: "var(--neutral-300)", strokeDasharray: "3 3" }} content={<ChartTip render={p => <>
                <div className="tip-muted tip-date">{shortDate(String(p.date))}</div>
                <div><b style={{ fontSize: 22 }}>{fmtNum(+p.users)}</b> active users</div>
                <div className="tip-muted" style={{ fontSize: 11 }}>Previous period: {fmtNum(+p.previous)}</div></>} />} />
              <Line isAnimationActive={false} type="monotone" dataKey="previous" stroke="var(--neutral-300)" strokeDasharray="4 4" strokeWidth={1.5} dot={false} activeDot={false} />
              <Area isAnimationActive={false} type="monotone" dataKey="users" stroke="var(--primary-500)" strokeWidth={2} fill="url(#auFill)" dot={false}
                activeDot={{ r: 4, fill: "var(--primary-500)", stroke: "var(--neutral-0)", strokeWidth: 2 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </>}
    </Card>
  </>;
}

// ---------- 2. Login frequency (+ drill-down drawer) ----------
type Learner = api.Learner;
const learnerCols: Col<Learner>[] = [
  { h: "Learner Name", v: r => r.name, sort: true }, { h: "Job Position", v: r => r.position, sort: true }, { h: "Department", v: r => r.department, sort: true },
  { h: "Last Login Time", v: r => r.lastLogin, sort: true }, { h: "Avg Logins / Week", v: r => r.avgLogins, sort: true },
];
function LearnerDrawer({ f, title, seg, onClose }: { f: AnalyticsFilters; title: string; seg: keyof api.LoginFrequency; onClose: () => void }) {
  const q = useAsync(() => api.getLearners(f, seg), [JSON.stringify(f), seg]);
  return (
    <Overlay side title={title} onClose={onClose}>
      {q.status === "loading" ? <div className="skel" style={{ height: 280 }} /> : q.status === "ready" && q.data ? <DataTable label={title} rows={q.data} cols={learnerCols} size={8} />
        : <div className="state"><strong>{q.status === "error" ? "Couldn't load this data" : "No learners in this segment"}</strong>{q.status === "error" && <button className="btn-ghost" onClick={q.retry}>Retry</button>}</div>}
    </Overlay>
  );
}

// Donut + legend rows: "● Name ...... 18,420 unit (38.4%)". Rows are clickable when onPick is given.
function DonutLegend({ data, unit, center, onPick }: { data: { name: string; v: number; c: string }[]; unit: string; center: string; onPick?: (i: number) => void }) {
  const total = data.reduce((s, x) => s + x.v, 0);
  const Row = onPick ? "button" : "div";
  return <div className="donut-row">
    <div className="donut" role="img" aria-label={data.map(x => `${x.name} ${fmtPct(rate(x.v, total))}`).join(", ")}>
      <ResponsiveContainer>
        <PieChart><Pie data={data} dataKey="v" innerRadius={49} outerRadius={88} paddingAngle={2} cornerRadius={6} startAngle={90} endAngle={-270} stroke="none" isAnimationActive={false}
          onClick={onPick ? (_, i) => onPick(i) : undefined} style={onPick ? { cursor: "pointer" } : undefined}>
          {data.map(x => <Cell key={x.name} fill={x.c} />)}</Pie></PieChart>
      </ResponsiveContainer>
      <div className="donut-center"><b><CountUp value={total} /></b><span className="muted">{center}</span></div>
    </div>
    <div className="legend">
      {data.map((x, i) => <Row key={x.name} onClick={onPick && (() => onPick(i))}>
        <span className="swatch" style={{ background: x.c }} /><span>{x.name}</span>
        <span className="legend-n">{fmtNum(x.v)}</span>
        <span className="bar-track" role="img" aria-label={`${fmtNum(x.v)} ${unit}`}><span className="bar-fill" style={{ width: `${rate(x.v, total) ?? 0}%`, background: x.c }} /></span>
        <span className="legend-n">{fmtPct(rate(x.v, total))}</span>
      </Row>)}
    </div>
  </div>;
}

function LoginFreq({ f, fk }: P) {
  const q = useAsync(() => api.getLoginFrequency(f), [fk]);
  const [open, setOpen] = useState<null | "high" | "medium" | "low">(null);
  const t = api.LOGIN_FREQUENCY_THRESHOLDS;
  const meta = [
    { k: "high", label: "High frequency", color: "var(--st-done)" },
    { k: "medium", label: "Medium frequency", color: "var(--st-track)" },
    { k: "low", label: "Low frequency", color: "var(--st-warn)" },
  ] as const;
  const m = meta.find(x => x.k === open);
  return (
    <Card className="c6" q={q} skeleton={200} title="Login Frequency"
      sub={`High ≥ ${t.high} · Medium ${t.mediumMin}–${t.mediumMax} · Low ≤ ${t.low} logins / week`}
      info={<Explain what="How often learners log in, grouped into frequency bands." how="Average logins per week for each learner over the selected period." note="Select a segment to see its learners." />}>
      {d => <>
        <Ai card="login_frequency" />
        <DonutLegend unit="learners" center="learners" data={meta.map(x => ({ name: x.label, v: d[x.k], c: x.color }))} onPick={i => setOpen(meta[i].k)} />
        {m && <LearnerDrawer f={f} seg={m.k} title={`${m.label} learners`} onClose={() => setOpen(null)} />}
      </>}
    </Card>
  );
}

// ---------- 4. Mobile vs desktop ----------
function Devices({ f, fk }: P) {
  const q = useAsync(() => api.getDeviceSplit(f), [fk]);
  return (
    <Card className="c6" q={q} skeleton={200} title="Mobile vs Desktop" sub="Share of sessions by device"
      info={<Explain what="Which devices learners use to access training." how="Share of sessions by device. iOS and Android count as Mobile; Windows, macOS and Linux count as Desktop." />}>
      {d => <><Ai card="device_split" /><DonutLegend unit="sessions" center="sessions" data={[{ name: "Mobile", v: d.mobileSessions, c: "var(--primary-500)" }, { name: "Desktop", v: d.desktopSessions, c: "var(--secondary-500)" }]} /></>}
    </Card>
  );
}

// ---------- 3. Time spent ----------
function TimeSpent({ f, fk }: P) {
  const [g, setG] = useState<"daily" | "weekly">("daily"), [course, setCourse] = useState(""), [metric, setMetric] = useState<"total" | "avg">("total"), [byCourse, setByCourse] = useState(false);
  const q = useAsync(() => api.getTimeSpent(f, g, course), [fk, g, course]);
  return (
    <Card className="c12" q={q} skeleton={300} title="Time Spent on Learning"
      info={<Explain what="How much time a typical learner spends learning." how={`Total ${api.TIME_SPENT_MODE === "active" ? "active learning time" : "session time"} ÷ number of learners, for the selected period.`} />}
      tools={<><Seg label="Granularity" value={g} onChange={setG} options={[["daily", "Daily"], ["weekly", "Weekly"]]} />
        <select className="sel" aria-label="Course" value={course} onChange={e => setCourse(e.target.value)}><option value="">All courses</option>{api.COURSES.map(c => <option key={c}>{c}</option>)}</select>
        <button className="switch" role="switch" aria-checked={byCourse} onClick={() => setByCourse(v => !v)}>View by course<span className="switch-track" aria-hidden /></button></>}>
      {d => {
        const key = metric === "total" ? "totalHours" : "avgHours";
        const list = [...d.byCourse].sort((a, b) => b[key] - a[key]).slice(0, 5);
        const max = Math.max(...list.map(c => c[key])), tot = list.reduce((s, c) => s + c[key], 0);
        return <><Ai card="time_spent" /><div className={byCourse ? "split" : "panel"}>
          <div className="panel">
            <div className="stat-line">
              <span className="big"><CountUp value={d.avgHoursPerLearner.current} format={v => v.toFixed(1)} /></span>
              <div><div className="muted">Avg hours per learner</div><Delta pct={d.avgHoursPerLearner.pct} label="vs previous period" /></div>
            </div>
            <div className="chart-fill" role="img" aria-label={`Average ${d.avgHoursPerLearner.current} hours per learner`}>
              <ResponsiveContainer>
                <ComposedChart data={d.series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs><linearGradient id="tsFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--c-violet)" stopOpacity={0.22} /><stop offset="100%" stopColor="var(--c-violet)" stopOpacity={0} /></linearGradient></defs>
                  <CartesianGrid vertical={false} stroke="var(--neutral-200)" strokeDasharray="4 4" />
                  <XAxis dataKey="date" {...axis} tickFormatter={shortDate} minTickGap={32} tickMargin={10} />
                  <YAxis {...axis} width={40} tickCount={5} tickFormatter={v => (+v).toFixed(2)} />
                  <Tooltip cursor={{ stroke: "var(--neutral-300)", strokeDasharray: "3 3" }} content={<ChartTip render={p => <><div className="tip-muted tip-date">{shortDate(String(p.date))}</div><b>{(+p.hours).toFixed(2)} hrs</b> per learner</>} />} />
                  <Area isAnimationActive={false} type="monotone" dataKey="hours" stroke="var(--c-violet)" strokeWidth={2.5} fill="url(#tsFill)" dot={false}
                    activeDot={{ r: 5, fill: "var(--c-violet)", stroke: "var(--neutral-0)", strokeWidth: 2 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
          {byCourse && <div className="panel">
            <div className="card-head"><b>By course</b>
              <select className="sel" aria-label="Metric" value={metric} onChange={e => setMetric(e.target.value as "total" | "avg")}><option value="total">Total hours</option><option value="avg">Avg hours per learner</option></select></div>
            <div className="course-list">
              {list.map((c, i) => <div key={c.course} className="course" style={{ ["--c" as string]: PAL[i], ["--i" as string]: i }}>
                <span className="rank">{i + 1}</span>
                <span className="course-name" title={c.course}>{c.course}</span>
                <span className="course-val"><b>{fmtNum(c[key])}</b> hrs<small>({fmtPct(rate(c[key], tot), 0)})</small></span>
                <div className="bar-track"><div className="bar-fill" style={{ width: `${(c[key] / max) * 100}%`, background: "var(--c)" }} /></div>
              </div>)}
            </div>
          </div>}
        </div></>;
      }}
    </Card>
  );
}

// ---------- 5. Peak usage heatmap ----------
// one hue: HumanEdge green, light → dark as load climbs
const HEAT = ["var(--neutral-100)", "var(--secondary-100)", "var(--secondary-300)", "var(--secondary-500)", "var(--secondary-700)"];
function Heatmap({ f, fk }: P) {
  const q = useAsync(() => api.getPeakUsage(f), [fk]);
  return (
    <Card className="c12" q={q} skeleton={260} title="Peak Usage Times"
      info={<Explain what="The times of day learners are most active." how="Active learners in each hour of the day, added up across the selected period." />}
      tools={q.data && (() => { const pk = q.data.reduce((a, b) => (b.activeUsers > a.activeUsers ? b : a)); return <span className="peak-text">Peak usage: {DAY_FULL[pk.day]}, {hourLabel(pk.hour)} to {hourLabel((pk.hour + 1) % 24)}</span>; })()}>
      {d => {
        const max = Math.max(...d.map(c => c.activeUsers));
        const peak = d.findIndex(c => c.activeUsers === max);
        const step = (v: number) => (v === 0 ? 0 : Math.min(4, 1 + Math.floor((v / max) * 4 - 1e-9)));
        return <>
          <Ai card="peak_usage" />
          <div className="heat" role="img" aria-label={`Peak usage ${DAY_FULL[d[peak].day]} ${hourLabel(d[peak].hour)}`}>
            {DAYS.map((day, r) => [
              <span key={day} className="heat-y">{day}</span>,
              ...d.slice(r * 24, r * 24 + 24).map((c, h) => {
                const tip = `${DAY_FULL[c.day]}, ${hourLabel(c.hour)}–${hourLabel((c.hour + 1) % 24)}: ${fmtNum(c.activeUsers)} active users`;
                return <div key={h} tabIndex={0} aria-label={tip} className={`heat-cell${r * 24 + h === peak ? " peak" : ""}${h >= 18 ? " tip-left" : ""}`} style={{ background: HEAT[step(c.activeUsers)], ["--d" as string]: `${(r + h) * 19}ms` }}>
                  <span className="tip heat-tip" aria-hidden>
                    <span className="tip-muted tip-date">{DAY_FULL[c.day]} · {hourLabel(c.hour)}–{hourLabel((c.hour + 1) % 24)}</span>
                    <span><b style={{ fontSize: 22 }}>{fmtNum(c.activeUsers)}</b> active users</span>
                    <span className="tip-muted" style={{ fontSize: 11 }}>{r * 24 + h === peak ? "Peak hour" : `${fmtPct(rate(c.activeUsers, max), 0)} of peak`}</span>
                  </span>
                </div>;
              }),
            ])}
            <span />
            {Array.from({ length: 24 }, (_, h) => <span key={h} className="heat-x">{h % 3 === 0 ? hourLabel(h) : ""}</span>)}
          </div>
          <div className="heat-legend" aria-hidden>Low {HEAT.map(c => <span key={c} className="s" style={{ background: c }} />)} Peak</div>
        </>;
      }}
    </Card>
  );
}

// ---------- 6 + 7. Course start / completion rate ----------
function RateCard({ ai, q, id, title, what, formula, toggle, color, dept }: { ai: string; q: Async<api.StartCompletion>; id: string; title: string; what: string; formula: string; toggle: [string, string, (d: api.StartCompletion) => RateRow[]][]; color: string; dept: (d: api.StartCompletion) => RateRow[] }) {
  const [by, setBy] = useState(toggle[0][0]);
  return (
    <Card id={id} className="c6 rate-card" q={q} skeleton={340} title={title} info={<Explain what={what} how={formula} />}
      tools={<Seg label={`${title} grouping`} value={by} onChange={setBy} options={toggle.map(([k, l]) => [k, l] as [string, string])} />}>
      {d => {
        const tot = sum(dept(d)), overall = rate(tot.r, tot.a);
        const rows = toggle.find(t => t[0] === by)![2](d).map(r => ({ ...r, pct: rate(r.reached, r.assigned) })).sort((a, b) => (a.pct ?? -1) - (b.pct ?? -1));
        return <>
          <Ai card={ai} />
          <div className="hero" style={{ ["--c" as string]: color }}>
            <Gauge pct={overall ?? 0} color={color} />
            <div><div className="big"><CountUp value={overall ?? 0} format={v => (tot.a ? `${v.toFixed(1)}%` : "—")} /></div><div className="muted">{fmtNum(tot.r)} of {fmtNum(tot.a)} assigned learners</div></div>
          </div>
          <Bars color={color} max={100} rows={rows.map((r, j) => ({ label: r.group, value: r.pct, text: fmtPct(r.pct), sub: `${fmtNum(r.reached)} / ${fmtNum(r.assigned)}`, ...(j === 0 && rows.length > 1 ? { highlight: "Lowest" } : {}) }))} />
        </>;
      }}
    </Card>
  );
}

const RING_PX = 18; // on-screen ring thickness, the same at every gauge size
export function Gauge({ pct, color, track = "var(--neutral-100)", size = 132 }: { pct: number; color: string; track?: string; size?: number }) {
  const r = 54, c = 2 * Math.PI * r, sw = (RING_PX * 132) / size;
  return <svg width={size} height={size} viewBox="0 0 132 132" aria-hidden>
    <circle cx="66" cy="66" r={r} fill="none" stroke={track} strokeWidth={sw} />
    <circle className="ring-arc" cx="66" cy="66" r={r} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} style={{ ["--from" as string]: c }} transform="rotate(-90 66 66)" />
  </svg>;
}

function RateCards({ f, fk }: P) {
  const q = useAsync(() => api.getStartCompletion(f), [fk]);
  return <>
    <RateCard ai="course_start_rate" id="funnel-start" q={q} title="Course Start Rate" color="var(--primary-500)" what="Share of assigned learners who have started their course." formula="Learners who started ÷ Learners assigned × 100"
      dept={d => d.byDepartment.start} toggle={[["dept", "By Department", d => d.byDepartment.start], ["role", "By Role", d => d.byRole.start]]} />
    <RateCard ai="course_completion_rate" id="funnel-completion" q={q} title="Course Completion Rate" color="var(--secondary-500)" what="Share of assigned learners who have finished their course." formula="Learners who completed ÷ Learners assigned × 100"
      dept={d => d.byDepartment.completion} toggle={[["course", "By Course", d => d.byCourse.completion], ["role", "By Role", d => d.byRole.completion]]} />
  </>;
}

// ---------- 8. Drop-off funnel ----------
function Funnel({ f, fk }: P) {
  const [course, setCourse] = useState(""), [open, setOpen] = useState<string | null>(null);
  const q = useAsync(() => api.getFunnel(f, course), [fk, course]);
  return (
    <Card className="c6" q={q} skeleton={320} title="Drop-off Points"
      info={<Explain what="Where learners drop off between being assigned a course and completing it." how="Each stage counts learners who reached at least that stage. Drop-off is compared with the stage before." note="Select a stage to see who stopped there." />}
      tools={<select className="sel" aria-label="Course" value={course} onChange={e => setCourse(e.target.value)}><option value="">All courses</option>{api.COURSES.map(c => <option key={c}>{c}</option>)}</select>}>
      {d => {
        const st = [["Course Assigned", d.assigned], ["Course Enrolled", d.enrolled], ["Course In Progress", d.inProgress], ["Course Completed", d.completed]] as const;
        // stage width ∝ learners, floored so the label always fits; each band tapers into the next stage's width
        const w = st.map(([, v]) => Math.max(30, (v / d.assigned) * 100));
        // colour rule per stage: none (gray) → partial (orange) → on track (blue) → achieved (green); white text
        const shade = ["#B5BAC4", "var(--st-warn)", "var(--st-track)", "var(--st-done)"];
        return <>
          <Ai card="drop_off" />
          <div className="funnel" role="group" aria-label={`Funnel: ${fmtPct(rate(d.completed, d.assigned))} of assigned learners completed`}>
            {st.map(([label, v], i) => {
              const top = w[i], bot = w[i + 1] ?? w[i] /* last band: straight neck */, lost = i > 0 ? st[i - 1][1] - v : 0;
              return <div key={label} className="f-row" style={{ ["--i" as string]: i }}>
                <button disabled={i === 3} className="f-stage" onClick={() => setOpen(label)} aria-label={`${label}: ${fmtNum(v)} learners`}
                  style={{ background: shade[i], clipPath: `polygon(${50 - top / 2}% 0, ${50 + top / 2}% 0, ${50 + bot / 2}% 100%, ${50 - bot / 2}% 100%)` }}>
                  <b>{fmtNum(v)}</b><small>({fmtPct(rate(v, d.assigned), 0)})</small>
                </button>
                <div className="f-info">
                  <span className="f-label">{label}</span>
                  {i > 0 ? <span className="f-loss">▼ {fmtNum(lost)} exited ({fmtPct(rate(lost, st[i - 1][1]))})</span> : <span className="muted">Starting point</span>}
                </div>
              </div>;
            })}
            {/* ponytail: mock reuses the medium-frequency learner list for every stage. Real API returns learners per stage. */}
            {open && <LearnerDrawer f={f} seg="medium" title={`Learners who stopped at ${open}`} onClose={() => setOpen(null)} />}
          </div>
        </>;
      }}
    </Card>
  );
}

// ---------- 9. Time to first activity ----------
function FirstActivity({ f, fk }: P) {
  const q = useAsync(() => Promise.all([api.getFirstActivity(f), api.getFunnel(f)]).then(([a, b]) => (a && b ? { ...a, notStarted: b.assigned - b.inProgress } : null)), [fk]);
  const [by, setBy] = useState<"dept" | "branch" | "person">("dept");
  const date = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—");
  const hrs = (r: { assignedAt: string; startedAt: string | null }) => (r.startedAt ? (+new Date(r.startedAt) - +new Date(r.assignedAt)) / 36e5 : -1);
  return (
    <Card className="c6 rate-card" q={q} skeleton={320} title="Time to First Activity"
      info={<Explain what="How quickly learners begin a course after it's assigned. Lower is better." how="Time of first start − Time assigned, averaged across learners." note="Learners who haven't started yet aren't included." />}
      tools={<Seg label="Grouping" value={by} onChange={setBy} options={[["dept", "Department"], ["branch", "Branch"], ["person", "Individual"]]} />}>
      {d => {
        const overall = weightedAvg(d.byDepartment, r => r.avgHours, r => r.started);
        const groups = [...(by === "branch" ? d.byBranch : d.byDepartment)].sort((a, b) => b.avgHours - a.avgHours);
        const max = Math.max(...groups.map(g => g.avgHours));
        return <>
          <Ai card="first_activity" />
          <div className="hero" style={{ ["--c" as string]: "var(--c-orange)" }}>
            <span className="hero-icon"><Icon.calendar /></span>
            <div><div className="big">{fmtDuration(overall)}</div><div className="muted">avg across learners who started</div></div>
          </div>
          {by === "person"
            ? <DataTable label="Time to first activity" rows={d.individuals} size={5} cols={[
              { h: "Learner", v: r => r.learner, sort: true }, { h: "Department", v: r => r.department, sort: true }, { h: "Course", v: r => r.course, sort: true },
              { h: "Assigned On", v: r => r.assignedAt, cell: r => date(r.assignedAt), sort: true }, { h: "Started On", v: r => r.startedAt ?? "", cell: r => date(r.startedAt), sort: true },
              { h: "Time to Start", v: hrs, cell: r => (r.startedAt ? fmtDuration(hrs(r)) : "—"), sort: true }]} />
            : <Bars color="var(--c-orange)" max={max} rows={groups.map((g, j) => ({ label: g.group, value: g.avgHours, text: fmtDuration(g.avgHours), sub: `${fmtNum(g.started)} started`, ...(j === 0 ? { highlight: "Slowest" } : {}) }))} />}
          <p className="muted">{fmtNum(d.notStarted)} learners have not started</p>
        </>;
      }}
    </Card>
  );
}

// ---------- 10. Compliance ----------
const MAX_COURSES = 4; // per-course rows shown in the card; the rest open in the glass panel
function CoursePop({ rows }: { rows: { label: string; value: number | null; text: string }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", out); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", esc); };
  }, [open]);
  return <div className="pop-wrap" ref={ref}>
    <button className="btn-text" aria-expanded={open} onClick={() => setOpen(v => !v)}>View all {rows.length} <Arrow /></button>
    {open && <div className="glass-pop" role="dialog" aria-label="All mandatory courses">
      <div className="glass-pop-head">All mandatory courses <span>{rows.length}</span></div>
      <Bars color="var(--st-done)" max={100} rows={rows} />
    </div>}
  </div>;
}
function Compliance({ f, fk }: P) {
  const q = useAsync(() => api.getCompliance(f), [fk]);
  const [dept, setDept] = useState(""), [search, setSearch] = useState(""), [ask, setAsk] = useState<api.Compliance["overdue"][number] | null>(null);
  return <>
    <Card id="compliance-rate" className="c4 narrow" q={q} skeleton={380} title="Compliance Rate"
      info={<Explain what="Share of learners who have completed their mandatory training." how="Learners who completed mandatory courses ÷ Learners assigned mandatory courses × 100" note="Only mandatory courses count. In progress means not yet completed, but still before the due date." />}>
      {d => {
        const pct = rate(d.completed, d.assigned), overdue = d.overdue.length, inProgress = Math.max(0, d.assigned - d.completed - overdue);
        // lowest completion first: the courses an auditor asks about
        const courses = d.byCourse.map(c => ({ label: c.course, value: rate(c.completed, c.assigned), text: fmtPct(rate(c.completed, c.assigned)) })).sort((a, b) => (a.value ?? 0) - (b.value ?? 0));
        return <>
          <Ai card="compliance_rate" />
          <div className="ring-wrap kpi-ring" role="img" aria-label={`${fmtPct(pct)} compliant: ${fmtNum(d.completed)} of ${fmtNum(d.assigned)}`}>
            <Gauge pct={pct ?? 0} color="var(--st-done)" track="var(--st-rail)" size={168} />
            <div className="center"><div className="kpi-h-value"><CountUp value={pct ?? 0} format={v => `${v.toFixed(1)}%`} /></div><div className="kpi-h-cap">compliant</div></div>
          </div>
          <div className="status-line">
            <span><i style={{ background: "var(--st-done)" }} /><b>{fmtNum(d.completed)}</b> completed</span>
            <span><i style={{ background: "var(--st-track)" }} /><b>{fmtNum(inProgress)}</b> in progress</span>
            <span><i style={{ background: "var(--st-warn)" }} /><b className="warn">{fmtNum(overdue)}</b> overdue</span>
          </div>
          <div className="cert"><span>Certificates issued</span><span><b>{fmtNum(d.certificatesIssued)}</b> of {fmtNum(d.completed)} completed <small>({fmtPct(rate(d.certificatesIssued, d.completed), 0)})</small></span></div>
          <div className="od-head"><span>By mandatory course · lowest first</span>
            {courses.length > MAX_COURSES && <CoursePop rows={courses} />}</div>
          <Bars color="var(--st-done)" max={100} rows={courses.slice(0, MAX_COURSES)} />
        </>;
      }}
    </Card>
    <Card id="overdue-staff" className="c8" q={q} skeleton={380} title="Overdue Staff" sub={q.data ? `${fmtNum(q.data.overdue.length)} learners past their mandatory due date` : undefined}
      tools={<><input className="sel search" type="search" placeholder="Search" aria-label="Search overdue staff" value={search} onChange={e => setSearch(e.target.value)} />
        <select className="sel" aria-label="Department" value={dept} onChange={e => setDept(e.target.value)}><option value="">All departments</option>{api.DEPARTMENTS.map(x => <option key={x}>{x}</option>)}</select></>}>
      {d => <>
        <Ai card="overdue_staff" />
        <DataTable label="Overdue staff" size={7} sort0={4} desc0 query={search} rows={d.overdue.filter(r => !dept || r.department === dept)}
          cols={[
            { h: "Learner", v: r => r.learner, cell: r => <b>{r.learner}</b>, sort: true }, { h: "Department", v: r => r.department, sort: true }, { h: "Mandatory Course", v: r => r.course, sort: true },
            { h: "Due Date", v: r => r.dueDate, sort: true },
            { h: "Days Overdue", v: r => r.daysOverdue, cell: r => <span className={`chip ${r.daysOverdue > 7 ? "danger" : "warn"}`}>{r.daysOverdue} days</span>, sort: true },
            { h: "Action", v: () => "", cell: r => <button className="icon-btn has-tip tip-left" aria-label={`Send reminder to ${r.learner}`} onClick={() => setAsk(r)}><Icon.bell /><span className="tip" aria-hidden>Send reminder</span></button> }]} />
        {ask && <Overlay title="Send reminder" onClose={() => setAsk(null)}>
          <p>Send a reminder to {ask.learner} about {ask.course}?</p>
          <div className="modal-actions"><button className="btn-ghost" onClick={() => setAsk(null)}>Cancel</button><button className="btn-primary" onClick={() => { toast(`Reminder sent to ${ask.learner}`); setAsk(null); }}>Send reminder</button></div>
        </Overlay>}
      </>}
    </Card>
  </>;
}

