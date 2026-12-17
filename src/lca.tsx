// Learning Curves (HR Admin / L&D, one organization). BRD "Learning Curve Analytics" v0.1; fit logic in analytics/lca.ts.
//   Overview        cohort curve per skill family, learning-rate split, comparison by department and across skill families
//   Team progress   per employee: learning rate, latest score, fit quality, "behind the group" and plateau flags
//   Readiness       assessments typically needed to reach a target accuracy, from each cohort curve
//   Employee curve  observed points, fitted curve, projection (≤ 1.5 × observed, never above L), cohort curve, plain-language summary
// For development and support only (BR-06). State lives in the URL: view, fam, lr, q, dp, st, tg.
import { useMemo, useState, type ReactNode } from "react";
import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";
import type { Put } from "./main";
import { Bars, Card, CountUp, DataTable, downloadCsv, Explain, Icon, Info, Overlay, Seg, toast, Txt, type Async, type Col } from "./ui";
import { AddCourse, useIdp, withEmp } from "./idp";
import { axis, ChartTip } from "./sections";
import { burst } from "./burst";
import * as L from "./analytics/lca";
import { addDays, course, DEPARTMENTS, EMPLOYEES, POSITIONS, TODAY, type Employee } from "./analytics/idp";
import type { Fit, Series } from "./analytics/lca";

const ready = <T,>(data: T): Async<T> => ({ status: "ready", data, retry: () => {} });
const pc = (v: number) => `${Math.round(v)}%`;
const rate = (b: number) => `${Math.round(L.perDoubling(b) * 100)}%`;
const date = (s: string) => new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const photo = (e: Employee) => `https://i.pravatar.cc/120?u=idp${e.id}`;
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : NaN; };
const short = (f: string) => f.split(/[,(&]/)[0].trim();
const BAND: Record<string, string> = { Slow: "warn", Typical: "neutral", Fast: "success" };
const GUIDE = "For development and support only, not for promotion, pay or discipline";
const Guide = () => <span className="ps-guide"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 3 4.5 6v6c0 4.5 3.2 7.6 7.5 9 4.3-1.4 7.5-4.5 7.5-9V6z" /><path d="m9 12 2 2 4-4" /></svg>{GUIDE}</span>;

type Row = { e: Employee; s: Series; acc: number[]; f: Fit | null; latest: number; behind: boolean; plateau: boolean; band: string };
/** One family: each employee's fit, flags and band, plus the cohort curve. */
function family(fam: string) {
  const ss = L.SERIES.filter(s => s.family === fam), c = L.cohort(ss.map(s => s.attempts.map(a => a.acc)));
  const rows = ss.map(s => { const acc = s.attempts.map(a => a.acc), f = acc.length >= L.MIN_POINTS ? L.fit(acc) : null; return { e: EMPLOYEES.find(e => e.id === s.learnerId)!, s, acc, f, latest: acc[acc.length - 1] }; });
  const bs = rows.flatMap(r => (r.f ? [r.f.b] : []));
  return { cohort: c, rows: rows.map((r): Row => ({ ...r, behind: L.behind(r.acc, c.fit), plateau: !!r.f && L.plateau(r.f, r.acc.length), band: r.f ? L.band(r.f.b, bs) : "" })) };
}
const DRILL: [string, string, (r: Row) => boolean][] = [["behind", "Behind the group", r => r.behind], ["plateau", "Reached a plateau", r => r.plateau]];

// ======================= page =======================
export function LcaPage({ qs, put }: { qs: URLSearchParams; put: Put }) {
  const fam = L.FAMILIES.includes(qs.get("fam") ?? "") ? qs.get("fam")! : L.FAMILIES[0];
  const view = qs.get("view") ?? "", lr = qs.get("lr"), q = qs.get("q") ?? "", dp = qs.get("dp") ?? "", st = qs.get("st") ?? "";
  const data = useMemo(() => family(fam), [fam]);
  const scoped = data.rows.filter(r => (!dp || r.e.department === dp) && (!q || r.e.name.toLowerCase().includes(q.toLowerCase())));
  const drill = DRILL.find(d => d[0] === st), shown = drill ? scoped.filter(drill[2]) : scoped;
  const fitted = scoped.filter(r => r.f);
  const learner = lr ? EMPLOYEES.find(e => String(e.id) === lr) : undefined;
  if (learner) return <div className="gap-page lca-page"><Curve e={learner} fam={fam} put={put} /></div>;

  const kpis: [string, ReactNode, number, (v: number) => string, string | null][] = [
    ["Employees with a curve", <Explain what={`Employees with at least ${L.MIN_POINTS} scored assessments in this skill family. Fewer points give unstable curves.`} how={`Labelled low confidence below ${L.LOW_CONF} assessments`} />, fitted.length, v => `${Math.round(v)}`, null],
    ["Typical shrink per doubling", <Explain what="How much of the gap to 100% closes each time an employee's practice doubles. Median of this group." how={<>Fit Accuracy(N) = L − A × N<sup>−b</sup>; shrink = 1 − 2<sup>−b</sup></>} />, fitted.length ? L.perDoubling(median(fitted.map(r => r.f!.b))) * 100 : 0, v => `${Math.round(v)}%`, null],
    ["Behind the group", <Explain what="Employees whose last two assessments both sit more than 10 points below the group's curve. Worth a check-in." how="Margin of 10 points; calibrate on your own data" />, scoped.filter(r => r.behind).length, v => `${Math.round(v)}`, "behind"],
    ["Reached a plateau", <Explain what="Employees whose curve projects less than 1 point of gain from the next assessment." how="Fitted accuracy at N + 1 − fitted accuracy at N < 1 point" />, scoped.filter(r => r.plateau).length, v => `${Math.round(v)}`, "plateau"],
  ];
  const kOn = (k: string | null) => !!k && view === "team" && st === k;
  const kClick = (k: string | null) => k && put(kOn(k) ? { st: "" } : { view: "team", st: k }, true);
  const csv = () => downloadCsv(`learning-curves-${short(fam)}.csv`, [["Employee", "Department", "Position", "Skill family", "Assessments", "Latest %", "A (starting gap)", "b (learning rate)", "L (ceiling)", "R²", "Gap shrink per doubling %", "Confidence", "Behind the group", "Plateau"],
    ...shown.map(r => [r.e.name, r.e.department, r.e.position, fam, r.acc.length, r.latest, r.f?.A.toFixed(1) ?? "", r.f?.b.toFixed(3) ?? "", r.f?.L ?? "", r.f?.r2.toFixed(3) ?? "", r.f ? (L.perDoubling(r.f.b) * 100).toFixed(0) : "", L.confidence(r.acc.length, r.f?.r2) || "OK", r.behind ? "Yes" : "", r.plateau ? "Yes" : ""])]);

  return <div className="gap-page lca-page">
    <div className="page-head">
      <div><h1><Txt text="Learning Curves" /></h1><p><Txt text="How quickly employees improve across repeated assessments in a skill family" delay={200} /></p></div>
      <div className="head-actions">
        <select className="sel" aria-label="Skill family" value={fam} onChange={e => put({ fam: e.target.value })}>{L.FAMILIES.map(f => <option key={f}>{f}</option>)}</select>
        <button className="btn-primary" data-burst onClick={e => burst(e.currentTarget, e).then(csv)}>Export <Icon.download /></button>
      </div>
    </div>
    <div className="filters">
      <span className="gap-search"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input className="sel search" type="search" placeholder="Search employee" aria-label="Search employee" value={q} onChange={e => put({ q: e.target.value })} /></span>
      <select className="sel" aria-label="Department" value={dp} onChange={e => put({ dp: e.target.value })}><option value="">All departments</option>{DEPARTMENTS.map(d => <option key={d}>{d}</option>)}</select>
      {(dp || q) && <button className="btn-text" onClick={() => put({ dp: "", q: "" })}>Clear filters</button>}
      <span className="lca-guide"><Guide /></span>
    </div>
    <div className="kpi-row" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
      {kpis.map(([label, info, v, fmt, k], i) => <div key={label}><div className={`kpi org-kpi${k ? " kpi-click" : ""}`} style={{ ["--i" as string]: i }} {...(k ? { role: "button", tabIndex: 0, "aria-pressed": kOn(k), onClick: () => kClick(k), onKeyDown: (e: { key: string }) => e.key === "Enter" && kClick(k) } : {})}>
        <span className="org-kpi-ico">{[<Icon.users />, <Icon.chart />, <Icon.target />, <Icon.trophy />][i]}</span>
        <span className="org-kpi-main"><span className="kpi-value"><CountUp value={v} format={fmt} /></span><span className="kpi-label"><Txt text={label} delay={i * 90 + 150} /></span></span>
        <Info label={label}>{info}</Info>
      </div></div>)}
    </div>
    <div className="tabs" role="tablist" aria-label="Learning curve views">
      {([["", "Overview", Icon.chart], ["team", "Team progress", Icon.users], ["ready", "Readiness", Icon.target]] as const).map(([k, l, Ico]) =>
        <button key={k} role="tab" aria-selected={view === k} onClick={() => put({ view: k, st: "" }, true)}><Ico />{l}</button>)}
    </div>
    <div className="grid">
      {view === "team" ? <Card className="c12" q={ready(shown)} title={drill ? drill[1] : "Team progress"}
          sub={drill ? <>{shown.length} of {scoped.length} employees · <button className="btn-text" style={{ padding: 0, fontSize: "inherit" }} onClick={() => put({ st: "" })}>Show all</button></> : `${scoped.length} employees with assessments in ${fam} · select one to see their curve`}>
          {d => <DataTable label="Team progress" rows={d} size={10} sort0={7} desc0 query={q} cols={cols} onRow={r => put({ lr: String(r.e.id) }, true)} />}
        </Card>
        : view === "ready" ? <Readiness tg={+(qs.get("tg") ?? 80)} fam={fam} put={put} />
        : <Overview fam={fam} data={{ ...data, rows: scoped }} open={id => put({ lr: String(id) }, true)} />}
    </div>
  </div>;
}

const cols: Col<Row>[] = [
  { h: "Employee", v: r => r.e.name, cell: r => <span className="idp-who"><img className="gap-avatar" src={photo(r.e)} alt="" /><b>{r.e.name}</b></span>, sort: true },
  { h: "Department", v: r => r.e.department, sort: true },
  { h: "Position", v: r => r.e.position, sort: true },
  { h: "Assessments", v: r => r.acc.length, sort: true },
  { h: "Latest score", v: r => r.latest, cell: r => pc(r.latest), sort: true },
  { h: "Gap shrink per doubling", v: r => r.f?.b ?? -1, cell: r => (r.f ? <>{rate(r.f.b)} <span className={`chip ${BAND[r.band]}`}>{r.band}</span></> : <span className="muted">—</span>), sort: true },
  { h: "Fit", v: r => r.f?.r2 ?? -1, cell: r => (r.f ? <>{`R² ${r.f.r2.toFixed(2)}`}{L.confidence(r.acc.length, r.f.r2) && <span className="muted">{` · ${L.confidence(r.acc.length, r.f.r2)}`}</span>}</> : <span className="muted">{`${r.acc.length} of ${L.MIN_POINTS} needed`}</span>), sort: true },
  { h: "Flags", v: r => (r.behind ? 2 : 0) + (r.plateau ? 1 : 0), cell: r => (r.behind || r.plateau ? <span className="stat-line">{r.behind && <span className="chip warn">Behind the group</span>}{r.plateau && <span className="chip neutral">Plateau</span>}</span> : <span className="muted">—</span>), sort: true },
];

// ======================= overview =======================
function Overview({ fam, data, open }: { fam: string; data: ReturnType<typeof family>; open: (id: number) => void }) {
  const c = data.cohort, f = c.fit, n = c.means.length;
  const pts = Array.from({ length: f ? L.horizon(n) : n }, (_, i) => { const N = i + 1, m = c.means[i]; return { N, mean: m?.mean, k: m?.k, fit: f && N <= n ? L.at(f, N) : undefined, proj: f && N >= n ? L.at(f, N) : undefined }; });
  const fitted = data.rows.filter(r => r.f);
  const bands = ["Slow", "Typical", "Fast"].map(b => ({ label: b, value: fitted.filter(r => r.band === b).length }));
  const slow = [...fitted].sort((a, b) => a.f!.b - b.f!.b).slice(0, 4);
  const byDept = DEPARTMENTS.map(d => ({ d, bs: fitted.filter(r => r.e.department === d).map(r => r.f!.b) })).filter(x => x.bs.length >= 3).map(x => ({ label: x.d, value: L.perDoubling(median(x.bs)) * 100, n: x.bs.length })).sort((a, b) => b.value - a.value);
  const fams = L.FAMILIES.map(fm => { const bs = family(fm).rows.flatMap(r => (r.f ? [r.f.b] : [])); return { label: fm, value: L.perDoubling(median(bs)) * 100, n: bs.length }; }).sort((a, b) => b.value - a.value);
  const max = Math.max(...fams.map(x => x.value), ...byDept.map(x => x.value));
  return <>
    <Card className="c8" q={ready(pts)} title="Group curve" sub={`Mean accuracy at each assessment in ${fam}, where at least ${L.MIN_COHORT} employees contribute`}
      info={<Explain what="The typical path: fast gains early, smaller gains as practice builds up." how={<>Accuracy(N) = L − A × N<sup>−b</sup>, fitted by straight-line regression on ln N and ln(100 − accuracy). A is the starting gap, b the learning rate, L the ceiling (100%).</>} note="Group averages can look smoother than individuals, so each employee also gets their own curve." />}
      tools={<div className="chart-key"><span><i className="lca-key dot" />Group mean</span><span><i className="lca-key line" />Fitted curve</span><span><i className="lca-key proj" />Projection</span></div>}>
      {() => f ? <>
        <p className="lca-read">Employees start about <b>{Math.round(f.A)} points</b> below 100%. The gap shrinks <b>{rate(f.b)}</b> each time practice doubles, reaching about <b>{pc(L.at(f, L.horizon(n)))}</b> by assessment {L.horizon(n)}. <span className="muted">{`Fit R² ${f.r2.toFixed(2)} · ${n} assessments with ${L.MIN_COHORT}+ employees`}</span></p>
        <CurveChart pts={pts} height={260} tip={p => <>
          <div className="tip-muted tip-date">Assessment {p.N}</div>
          {p.mean !== undefined && <div><b style={{ fontSize: 20 }}>{pc(+p.mean)}</b> mean · {p.k} employees</div>}
          {(p.fit ?? p.proj) !== undefined && <div className="tip-muted">{p.proj !== undefined && p.mean === undefined ? "Projected" : "Fitted"} {pc(+(p.fit ?? p.proj)!)}</div>}</>} />
      </> : <div className="state" style={{ minHeight: 260 }}><strong>Not enough employees yet</strong><span>{`A group curve needs ${L.MIN_COHORT} employees at ${L.MIN_POINTS} or more assessments.`}</span></div>}
    </Card>
    <Card className="c4" q={ready(bands)} title="Learning rate" sub="Compared within this group: slowest 20%, middle 60%, fastest 20%"
      info={<Explain what="Speed of improvement relative to colleagues in the same skill family, not a fixed standard." how="Rank each employee's b within the group" />}>
      {d => <>
        <div className="gap-stats spread">{d.map(x => <div key={x.label}><span className="muted">{x.label}</span><b>{x.value}</b></div>)}</div>
        <div className="lca-slow">
          <span className="ex-label">Slowest improvement</span>
          {slow.length ? slow.map(r => <button key={r.e.id} className="lca-slow-row" onClick={() => open(r.e.id)}>
            <img className="gap-avatar" src={photo(r.e)} alt="" /><span><b>{r.e.name}</b><small className="muted">{`${r.e.department} · ${r.acc.length} assessments`}</small></span><span className="lca-slow-v">{rate(r.f!.b)}</span></button>)
            : <span className="muted">No employees in this group yet.</span>}
        </div>
        <p className="muted lca-foot">Slow learners may need support, not judgement.</p></>}
    </Card>
    <Card className="c6" q={ready(byDept)} title="By department" sub={`Median gap shrink per doubling in ${short(fam)} (employees with a curve)`}>
      {d => d.length ? <Bars rows={d.map(x => ({ label: x.label, value: x.value, text: `${Math.round(x.value)}%`, sub: `${x.n}` }))} color="var(--secondary-500)" max={max} /> : <div className="state" style={{ minHeight: 160 }}><strong>Too few curves per department</strong><span>A department needs 3 employees with a curve.</span></div>}
    </Card>
    <Card className="c6" q={ready(fams)} title="Skill families compared" sub="Median gap shrink per doubling (employees with a curve)"
      info={<Explain what="Compare course sequences: a faster rate means assessments in that family build skill more efficiently." note="Only fair when assessments within a family are of similar difficulty." />}>
      {d => <Bars rows={d.map(x => ({ label: short(x.label), value: x.value, text: `${Math.round(x.value)}%`, sub: `${x.n}` }))} color="var(--secondary-500)" max={max} />}
    </Card>
  </>;
}

type Pt = { N: number; mean?: number; k?: number; acc?: number; fit?: number; proj?: number; cohort?: number; dip?: number; on?: string; gapDays?: number; reused?: boolean };
/** Observed points, fitted line, dashed projection and an optional dashed group curve. Single hue; dips in the attention colour. */
function CurveChart({ pts, height, tip }: { pts: Pt[]; height: number; tip: (p: Record<string, number | string>) => ReactNode }) {
  const key = pts.some(p => p.acc !== undefined) ? "acc" : "mean";
  return <div className="lca-chart" style={{ minHeight: height }} role="img" aria-label="Learning curve">
    <ResponsiveContainer>
      <ComposedChart data={pts} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--neutral-200)" strokeDasharray="4 4" />
        <XAxis dataKey="N" type="number" domain={[1, "dataMax"]} allowDecimals={false} tickCount={pts.length} {...axis} tickMargin={10} tickFormatter={v => `#${v}`} />
        <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} {...axis} width={40} tickFormatter={v => `${v}%`} />
        <Tooltip cursor={{ stroke: "var(--neutral-300)", strokeDasharray: "3 3" }} content={<ChartTip render={tip} />} />
        <Line isAnimationActive={false} dataKey="cohort" stroke="var(--neutral-300)" strokeDasharray="4 4" strokeWidth={1.5} dot={false} activeDot={false} connectNulls />
        <Line isAnimationActive={false} dataKey="fit" stroke="var(--secondary-500)" strokeWidth={2} dot={false} activeDot={false} connectNulls />
        <Line isAnimationActive={false} dataKey="proj" stroke="var(--secondary-300)" strokeDasharray="5 4" strokeWidth={2} dot={false} activeDot={false} connectNulls />
        <Scatter isAnimationActive={false} dataKey={key} fill="var(--secondary-700)" />
        <Scatter isAnimationActive={false} dataKey="dip" fill="var(--st-warn)" />
      </ComposedChart>
    </ResponsiveContainer>
  </div>;
}

// ======================= readiness =======================
function Readiness({ tg, fam, put }: { tg: number; fam: string; put: Put }) {
  const rows = L.FAMILIES.map(fam => { const d = family(fam), f = d.cohort.fit; return { fam, f, n: d.cohort.means.length, curves: d.rows.filter(r => r.f).length, need: f ? L.needed(f, tg) : null }; });
  return <Card className="c12" q={ready(rows)} title="Readiness estimate" sub={`All skill families, all departments · assessments a typical employee needs to reach ${tg}% · select a family to see its curve`}
    tools={<Seg label="Target accuracy" value={String(tg)} onChange={v => put({ tg: v === "80" ? "" : v })} options={[["70", "70%"], ["80", "80%"], ["90", "90%"]]} />}
    info={<Explain what="How much practice a typical employee needs before reaching the target." how={<>Smallest N with L − A × N<sup>−b</sup> ≥ target, from the group curve</>} note="Beyond 1.5 × the assessments observed, the estimate is a rough guide." />}>
    {d => <DataTable label="Readiness estimate" rows={d} size={10} query="" sort0={4} onRow={r => put({ fam: r.fam, view: "" }, true)} cols={[
      { h: "Skill family", v: r => r.fam, cell: r => <><b>{r.fam}</b>{r.fam === fam && <span className="muted"> · selected</span>}</>, sort: true },
      { h: "Employees with a curve", v: r => r.curves, sort: true },
      { h: "Group starts at", v: r => (r.f ? L.at(r.f, 1) : -1), cell: r => (r.f ? pc(L.at(r.f, 1)) : "—"), sort: true },
      { h: "Gap shrink per doubling", v: r => r.f?.b ?? -1, cell: r => (r.f ? rate(r.f.b) : "—"), sort: true },
      { h: `Assessments to ${tg}%`, v: r => r.need ?? 999, cell: r => (!r.f ? <span className="muted">Not enough data</span> : r.need === null ? <span className="muted">Not reachable</span>
        : <><b>{r.need}</b>{r.need > L.horizon(r.n) && <span className="muted">{` · beyond observed range`}</span>}</>), sort: true },
    ]} />}
  </Card>;
}

// ======================= one employee =======================
function Curve({ e, fam, put }: { e: Employee; fam: string; put: Put }) {
  const mine = L.SERIES.filter(s => s.learnerId === e.id), s = mine.find(x => x.family === fam) ?? mine[0];
  const [st, save] = useIdp(), [modal, setModal] = useState<"" | "refresher" | "checkin">("");
  const ie = st.emps.find(x => x.id === e.id)!, first = e.name.split(" ")[0];
  const inPlan = s ? ie.assignments.filter(a => a.reason === "hr" && a.status !== "Completed" && course(a.course).domain === s.family) : [];
  const toPlan = () => put({ page: "idp", e: String(e.id), lr: "", fam: "", view: "", q: "", dp: "", st: "", tg: "" }, true);
  const back = <div className="idp-bar">
    <button className="btn-text back gap-back" onClick={() => put({ lr: "" }, true)}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m15 18-6-6 6-6" /></svg>Learning Curves</button>
    {s && <span className="stat-line">
      {inPlan.length > 0 && <span className="muted">{`In plan: ${course(inPlan[inPlan.length - 1].course).title}`}</span>}
      {ie.checkIn && <span className="muted">{`Check-in ${date(ie.checkIn.on)}`}</span>}
      <button className="btn-ghost" onClick={() => setModal("checkin")}>{ie.checkIn ? "Change check-in" : "Plan check-in"}</button>
      <button className="btn-primary" onClick={() => setModal("refresher")}>Assign refresher</button>
    </span>}
    {modal === "refresher" && s && <AddCourse e={ie} domain={s.family} title={`Assign a refresher to ${first}`} onClose={() => setModal("")}
      note={<p className="muted">{`Goes into ${first}'s development plan, marked Added by HR.`}</p>}
      onDone={(n, t) => { save(withEmp(st, n)); toast(`${t} added to ${first}'s development plan`); setModal(""); }} />}
    {modal === "checkin" && <CheckIn e={ie} onClose={() => setModal("")} onSave={c => { save(withEmp(st, { ...ie, checkIn: c })); toast(`Check-in with ${first} on ${date(c.on)}`); setModal(""); }} />}
  </div>;
  if (!s) return <>{back}<div className="grid"><section className="card c12" data-seen=""><div className="state"><strong>No scored assessments yet</strong><span>{e.name} has no assessments in any skill family.</span></div></section></div></>;
  const d = family(s.family), row = d.rows.find(r => r.e.id === e.id)!, f = row.f, c = d.cohort.fit, n = row.acc.length;
  const pts: Pt[] = Array.from({ length: f ? L.horizon(n) : n }, (_, i) => {
    const N = i + 1, a = s.attempts[i], dip = a && i > 0 && a.gapDays > L.LONG_GAP && a.acc < s.attempts[i - 1].acc;
    return { N, acc: a && !dip ? a.acc : undefined, dip: dip ? a.acc : undefined, on: a?.on, gapDays: a?.gapDays, reused: a?.reused, fit: f && N <= n ? L.at(f, N) : undefined, proj: f && N >= n ? L.at(f, N) : undefined, cohort: c ? L.at(c, N) : undefined };
  });
  const dips = pts.filter(p => p.dip !== undefined).length, conf = L.confidence(n, f?.r2);
  const counts: [string, ReactNode, string][] = [["Assessments", n, "var(--text-muted)"], ["Latest score", pc(row.latest), "var(--text-muted)"], ["Shrink per doubling", f ? rate(f.b) : "—", "var(--text-muted)"], ["Fit quality", f ? `R² ${f.r2.toFixed(2)}` : "—", "var(--text-muted)"]];
  return <>
    {back}
    <div className="grid">
      <section className="card c12 gap-who" data-seen="">
        <div className="gap-who-id">
          <span className="gap-who-ring"><img className="gap-avatar" src={photo(e)} alt={e.name} /></span>
          <div className="gap-who-name"><h2><Txt text={e.name} /></h2><p className="muted">{e.position} (L{POSITIONS.find(p => p.name === e.position)!.level}) · {e.department} · <button className="btn-text lca-link" onClick={toPlan}>Development plan</button></p></div>
        </div>
        <div className="gap-who-counts">{counts.map(([l, v, col]) => <div key={l}><b>{v}</b><span style={{ color: col }}>{l}</span></div>)}</div>
      </section>
      <Card className="c8" i={1} q={ready(pts)} title="Learning curve" sub={mine.length > 1 ? undefined : s.family}
        tools={mine.length > 1 ? <select className="sel" aria-label="Skill family" value={s.family} onChange={ev => put({ fam: ev.target.value })}>{mine.map(m => <option key={m.family}>{m.family}</option>)}</select> : undefined}>
        {() => <>
          <CurveChart pts={pts} height={300} tip={p => <>
            <div className="tip-muted tip-date">{p.on ? `Assessment ${p.N} · ${date(String(p.on))}` : `Assessment ${p.N} · projected`}</div>
            {(p.acc ?? p.dip) !== undefined && <div><b style={{ fontSize: 20 }}>{pc(+(p.acc ?? p.dip)!)}</b> score</div>}
            {(p.fit ?? p.proj) !== undefined && <div className="tip-muted">{`${p.on ? "Fitted" : "Projected"} ${pc(+(p.fit ?? p.proj)!)}`}{p.cohort !== undefined ? ` · group ${pc(+p.cohort)}` : ""}</div>}
            {p.dip !== undefined && <div className="tip-muted">{`${p.gapDays} days since the previous assessment`}</div>}
            {p.reused && <div className="tip-muted">Same question set as a previous attempt</div>}</>} />
          <div className="chart-key"><span><i className="lca-key dot" />Score</span>{f && <><span><i className="lca-key line" />Fitted curve</span><span><i className="lca-key proj" />Projection</span></>}{c && <span><i className="lca-key group" />Group curve</span>}{dips > 0 && <span><i className="lca-key dip" />Dip after a long break</span>}</div>
        </>}
      </Card>
      <Card className="c4" i={2} q={ready(row)} title="Summary" tools={conf ? <span className={`chip ${f ? "neutral" : "outline"}`}>{conf}</span> : undefined}>
        {() => f ? <>
          <ul className="lca-sum">
            <li>Started <b>{Math.round(f.A)} points</b> below 100%{f.A > (c?.A ?? 0) + 10 ? ", more than most, so prior knowledge was low" : ""}.</li>
            <li>The gap shrinks <b>{rate(f.b)}</b> each time practice doubles: <b>{row.band.toLowerCase()}</b> for this group.</li>
            <li>{row.plateau ? <>Gains have levelled off: the next assessment is projected to add under 1 point.</> : <>Projected about <b>{pc(L.at(f, L.horizon(n)))}</b> by assessment {L.horizon(n)}.</>}</li>
            {row.behind && <li className="lca-warn">The last two scores sit more than {L.MARGIN} points below the group curve. Worth a check-in.</li>}
            {dips > 0 && <li>{dips === 1 ? "One dip follows" : `${dips} dips follow`} a break of over {L.LONG_GAP} days.</li>}
            {f.r2 < L.LOW_R2 + 0.2 && <li>{`The curve fits loosely (R² ${f.r2.toFixed(2)}), so read it as a rough guide.`}</li>}
          </ul>
          <dl className="lca-params">
            <div><dt>Starting gap (A)</dt><dd>{f.A.toFixed(1)}</dd></div>
            <div><dt>Learning rate (b)</dt><dd>{f.b.toFixed(2)}</dd></div>
            <div><dt>Ceiling (L)</dt><dd>{`${f.L}%`}</dd></div>
            <div><dt>Fit quality (R²)</dt><dd>{f.r2.toFixed(2)}</dd></div>
            <div><dt>Points used</dt><dd>{n}{f.zeroFilled ? " · perfect score adjusted" : ""}</dd></div>
          </dl>
        </> : <div className="state" style={{ minHeight: 200 }}><strong>Not enough data yet</strong><span>{`A curve needs ${L.MIN_POINTS} assessments in this skill family; ${e.name.split(" ")[0]} has ${n}.`}</span></div>}
      </Card>
    </div>
  </>;
}

/** A support conversation with the employee: date and what to talk about. Shown on their development plan. */
function CheckIn({ e, onSave, onClose }: { e: Employee; onSave: (c: { on: string; note: string }) => void; onClose: () => void }) {
  const [on, setOn] = useState(e.checkIn?.on ?? addDays(TODAY, 7)), [note, setNote] = useState(e.checkIn?.note ?? "");
  return <Overlay title={`Plan a check-in with ${e.name}`} xClose onClose={onClose}>
    <div className="ps-dec idp-form">
      <label className="bt-lab" htmlFor="lca-on">Date</label>
      <input id="lca-on" className="sel idp-date" type="date" min={TODAY} value={on} onChange={ev => setOn(ev.target.value)} />
      <label className="bt-lab" htmlFor="lca-note">What to talk about (optional)</label>
      <textarea id="lca-note" className="bt-in bt-area" placeholder="For example, the dip after the long break, or what would help next" value={note} onChange={ev => setNote(ev.target.value)} />
      <Guide />
      <div className="modal-actions"><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!on} onClick={() => onSave({ on, note: note.trim() })}>Save check-in</button></div>
    </div>
  </Overlay>;
}
