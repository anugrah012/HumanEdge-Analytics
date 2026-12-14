// Psychometric Assessment for management trainees. BRD "Placement Fit Calculation" and the Placement Fit UI/UX flow spec.
//   Placement round  (HR panel) round setup: batch, test week, open positions + note; trainees as a summary or the full batch fit table
//   Trainee report   (HR panel) overall strength, AI read-out, top three with close calls, contribution matrix, common requirements,
//                    placement decision (always entered by HR), learning path preview, "Preview as trainee" (what the trainee sees)
//   Validation log   (HR panel) 3- and 6-month ratings, fairness by degree and gender, log of every result view
//   Settings         (Admin / SME) thresholds, placeholder and pooled norms, department weights, every change logged with a reason
//   Course map       (Admin / SME) KSA statement → LMS course per department, development course per construct
//   Trainee test     "Preview trainee test": consent and the 7-module battery as the trainee sees it
// Fit logic and mock data: analytics/psy.ts (tested against the workbook's DEMO rows).
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Put } from "./main";
import { Card, CountUp, DataTable, downloadCsv, Icon, Overlay, Seg, toast, Txt, type Async, type Col } from "./ui";
import { Gauge } from "./sections";
import { Orb } from "./bt";
import { burst } from "./burst";
import * as P from "./analytics/psy";
import type { Dept, Norms, Settings, Trainee } from "./analytics/psy";

const svg = (d: ReactNode, s = 16) => <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
const Ico = {
  back: () => svg(<path d="m15 6-6 6 6 6" />),
  play: () => svg(<path d="M7 5v14l11-7z" />),
  users: () => svg(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5" /></>),
  clock: () => svg(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
  check: (s = 16) => svg(<path d="m5 12.5 4.5 4.5L19 7.5" />, s),
  flag: () => svg(<path d="M5 21V4h11l-1.5 4L16 12H5" />),
  shield: () => svg(<><path d="M12 3 4.5 6v6c0 4.5 3.2 7.6 7.5 9 4.3-1.4 7.5-4.5 7.5-9V6z" /><path d="m9 12 2 2 4-4" /></>),
  info: () => svg(<><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>, 14),
  minus: () => svg(<path d="M5 12h14" />, 14),
  plus: () => svg(<path d="M12 5v14M5 12h14" />, 14),
  spark: (s = 14) => svg(<path d="M12 3.5 13.8 9a2 2 0 0 0 1.2 1.2l5.5 1.8-5.5 1.8a2 2 0 0 0-1.2 1.2L12 20.5 10.2 15A2 2 0 0 0 9 13.8L3.5 12 9 10.2A2 2 0 0 0 10.2 9z" />, s),
  x: () => svg(<path d="M18 6 6 18M6 6l12 12" />, 18),
  book: () => svg(<><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" /><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" /></>, 14),
  target: () => svg(<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>, 14),
  layers: () => svg(<path d="m12 3 9 5-9 5-9-5zM3 13l9 5 9-5" />, 14),
  gear: () => svg(<><circle cx="12" cy="12" r="3" /><path d="M12 2.5v3M12 18.5v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2.5 12h3M18.5 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></>),
  arrow: () => svg(<path d="M5 12h14m-5-5 5 5-5 5" />),
  cam: () => svg(<><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h9A1.5 1.5 0 0 1 15 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 3 16.5z" /><path d="m15 10.5 6-3.5v10l-6-3.5" /></>, 22),
  user: () => svg(<><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>, 13),
  bang: () => svg(<path d="M12 6v8M12 18h.01" />, 12),
  list: () => svg(<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />),
  map: () => svg(<><path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6z" /><path d="M9 4v14M15 6v14" /></>),
  eye: () => svg(<><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></>),
};

const ready = <T,>(data: T): Async<T> => ({ status: "ready", data, retry: () => {} });
const sgn = (v: number, d = 2) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(d)}`;
const initials = (n: string) => n.split(" ").map(w => w[0]).slice(0, 2).join("");
const date = (s: string | Date) => new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const time = (d: Date) => `${date(d)}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const ST_CHIP: Record<P.Status, string> = { Placed: "success", "Awaiting decision": "ps-chip-blue", Testing: "warn", "Not started": "outline" };
const BATCH = "2083-A", VERSION = "v0.2", WEEKS = ["Week 1–2", "Week 24 re-check"];
const CODES = [...P.COMMON, ...P.DIFF]; // same order as Trainee.scores
const GUIDE = "Guidance for a placement panel, not a decision";
const short = (d: string) => ({ "Admin and General Service": "Admin & GS", "Operation inCharge": "Operations", "Credit Officer": "Credit" } as Record<string, string>)[d] ?? d;
const hue = (id: string) => (parseInt(id.slice(-2), 10) * 47) % 360;
const live = (d: Dept) => d.active !== false;
const normLabel = (n: Norms, s: Settings) => n.kind === "batch" ? `Batch norms (${n.n} tested)` : n.kind === "pooled" ? "Pooled norms (entered by Admin)" : `Placeholder norms (mean ${s.mean.toFixed(1)}, SD ${s.sd.toFixed(1)})`;
const Guide = () => <span className="ps-guide">{Ico.shield()}{GUIDE}</span>;

type Log = { id: number; at: Date; what: string; from: string; to: string; why: string };
type View = { at: Date; who: string; id: string };
const VIEWS0: View[] = [
  { at: new Date("2026-12-09T15:20"), who: "Sita Sharma", id: "MT-09" },
  { at: new Date("2026-12-09T11:05"), who: "Sita Sharma", id: "MT-04" },
  { at: new Date("2026-12-08T16:40"), who: "Ramesh Koirala", id: "MT-01" },
];
let logId = 0;

// ======================= page =======================
export function PsyPage({ qs, put }: { qs: URLSearchParams; put: Put }) {
  const [trainees, setTrainees] = useState(P.TRAINEES);
  const [vac, setVac] = useState(P.VACANCIES0);
  const [vnote, setVnote] = useState(() => P.DEPTS.map(() => ""));
  const [week, setWeek] = useState(WEEKS[0]);
  const [s, setS] = useState<Settings>(P.SETTINGS0);
  const [pool, setPool] = useState<P.Pooled>(P.POOLED0);
  const [depts, setDepts] = useState<Dept[]>(P.DEPTS);
  const [map, setMap] = useState(P.MAP0);
  const [dev, setDev] = useState(P.DEV_COURSE);
  const [log, setLog] = useState<Log[]>([]);
  const [views, setViews] = useState(VIEWS0);
  const [testing, setTesting] = useState(false);
  const tab = qs.get("tab") ?? "round", id = qs.get("t");

  const n = useMemo(() => P.norms(trainees, s, pool), [trainees, s, pool]);
  const res = useMemo(() => new Map(trainees.flatMap(t => t.scores ? [[t.id, P.result(t.scores, n, vac, s, depts)] as const] : [])), [trainees, n, vac, s, depts]);
  const note = (what: string, from: string, to: string) => setLog(l => [{ id: ++logId, at: new Date(), what, from, to, why: "" }, ...l]);
  const patch = (tid: string, p: Partial<Trainee>) => setTrainees(ts => ts.map(x => x.id === tid ? { ...x, ...p } : x));
  const t = trainees.find(x => x.id === id);
  // every view of a result is logged (BRD); the ref keeps StrictMode's second effect run from logging twice
  const seen = useRef("");
  useEffect(() => { if (t?.scores && seen.current !== t.id) setViews(v => [{ at: new Date(), who: "John Doe", id: t.id }, ...v]); seen.current = t?.id ?? ""; }, [t?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div className="ps-page">
    {t && t.scores ? <Report key={t.id} t={t} r={res.get(t.id)!} n={n} s={s} depts={depts} vac={vac} map={map} dev={dev} back={() => put({ t: "" }, true)}
      decide={(dept, nt) => {
        const snap = `${time(new Date())} · ${normLabel(n, s)} · threshold ${s.threshold}% · close-call margin ${s.margin.toFixed(2)} · cutoff ${sgn(s.cutoff, 1)} · min weight ${s.minWeight} · weights ${depts.filter(live).map(d => `${short(d.name)} ${d.w.join("")}`).join(", ")}`;
        patch(t.id, { placed: dept, note: nt, snap }); toast(`${t.name} placed in ${dept}. Learning path updated.`);
      }} /> : <>
      <div className="page-head">
        <div><nav className="vc-crumb" aria-label="Breadcrumb"><button className="btn-text" onClick={() => put({ page: "bt" }, true)}>{Ico.back()}Assessments</button></nav><h1><Txt text="Psychometric Assessment" /></h1><p><Txt text={`Placement fit for management trainees · Batch ${BATCH} · ${week}`} delay={200} /></p></div>
        <div className="head-actions">
          <select className="sel" aria-label="Batch" value={BATCH} onChange={() => {}}><option value={BATCH}>Batch {BATCH}</option></select>
          <select className="sel" aria-label="Test week" value={week} onChange={e => { note("Test week", week, e.target.value); setWeek(e.target.value); }}>{WEEKS.map(w => <option key={w}>{w}</option>)}</select>
          <button className="btn-primary" data-burst onClick={e => burst(e.currentTarget, e).then(() => setTesting(true))}>{Ico.play()}Preview trainee test</button>
        </div>
      </div>
      <div className="tabs" role="tablist" aria-label="Psychometric views">
        {([["round", "Placement round", Ico.users], ["log", "Validation log", Ico.list], ["settings", "Settings and weights", Ico.gear], ["map", "Course map", Ico.map]] as const).map(([k, l, I]) =>
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => put({ tab: k === "round" ? "" : k })}><I />{l}</button>)}
      </div>
      {tab === "settings" ? <SettingsTab s={s} setS={(k, v) => { note(SET_LABEL[k][0], fmtSet(k, s[k]), fmtSet(k, v)); setS(x => ({ ...x, [k]: v })); }}
        pool={pool} setPool={(p, what, from, to) => { note(what, from, to); setPool(p); }}
        depts={depts} setW={(d, k, w) => { note(`${depts[d].name} weight for ${P.ABILITY[P.DIFF[k]]}`, String(depts[d].w[k]), String(w)); setDepts(ds => ds.map((x, i) => i === d ? { ...x, w: x.w.map((y, j) => j === k ? w : y) } : x)); }}
        setDept={(d, p, what, from, to) => { note(what, from, to); setDepts(ds => ds.map((x, i) => i === d ? { ...x, ...p } : x)); }}
        addDept={name => { note("Department added", "—", name); setDepts(ds => [...ds, { name, w: [0, 0, 0, 0, 0], basis: "", active: true }]); setVac(v => [...v, 0]); setVnote(v => [...v, ""]); }}
        log={log} setWhy={(lid, why) => setLog(l => l.map(x => x.id === lid ? { ...x, why } : x))} n={n} />
        : tab === "map" ? <CourseMap depts={depts} map={map} dev={dev}
          setMap={(x, c) => { note(`Course map: ${x}`, map[x] || "Not mapped", c || "Not mapped"); setMap(m => ({ ...m, [x]: c })); }}
          setDev={(k, c) => { note(`Development course for ${P.ABILITY[k]}`, dev[k], c); setDev(d => ({ ...d, [k]: c })); }} />
        : tab === "log" ? <Validation trainees={trainees} res={res} patch={patch} views={views} open={x => put({ t: x }, true)} />
        : <Round trainees={trainees} res={res} vac={vac} setVac={(i, v) => { note(`Open positions, ${depts[i].name}`, String(vac[i]), String(v)); setVac(a => a.map((x, j) => j === i ? v : x)); }}
          vnote={vnote} setVnote={(i, v) => setVnote(a => a.map((x, j) => j === i ? v : x))} week={week}
          depts={depts} n={n} s={s} open={x => put({ t: x }, true)} />}
    </>}
    {testing && <TestFlow onClose={() => setTesting(false)} />}
  </div>;
}

// ======================= placement round (HR) =======================
type RRow = Trainee & { st: P.Status; r?: P.Result };
function Round({ trainees, res, vac, setVac, vnote, setVnote, week, depts, n, s, open }: { trainees: Trainee[]; res: Map<string, P.Result>; vac: number[]; setVac: (i: number, v: number) => void; vnote: string[]; setVnote: (i: number, v: string) => void; week: string; depts: Dept[]; n: Norms; s: Settings; open: (id: string) => void }) {
  const [view, setView] = useState<"sum" | "fit">("sum");
  const st = trainees.map(P.status), count = (x: P.Status) => st.filter(y => y === x).length;
  const flagged = trainees.filter(t => res.get(t.id)?.readiness.some(r => !r.met)).length;
  const tested = trainees.filter(P.complete).length;
  const on = depts.flatMap((d, i) => live(d) ? [{ d, i }] : []);
  const KPI: [string, number, ReactNode, string, string, ReactNode][] = [
    ["Tested", tested, <small>of {trainees.length}</small>, `${trainees.length - tested} still to finish the test`, "var(--primary-500)", <Ico.users />],
    ["Awaiting decision", count("Awaiting decision"), null, "Results ready for the panel", "var(--c-violet)", <Ico.clock />],
    ["Placed", count("Placed"), <small>of {tested}</small>, "Decision recorded by HR", "var(--st-done)", Ico.check()],
    ["Readiness flags", flagged, <small>trainees</small>, `A common score below ${s.threshold}%`, "var(--st-warn)", <Ico.flag />],
  ];
  const rows: RRow[] = trainees.map((t, i) => ({ ...t, st: st[i], r: res.get(t.id) }));
  const flags = (r: RRow) => r.r?.commonOk ? r.r.readiness.filter(x => !x.met).length : null;
  const sumCols: Col<RRow>[] = [
    { h: "Trainee", v: r => r.name, sort: true, cell: r => <span className="ps-who"><span className="ps-av" style={{ ["--h" as string]: hue(r.id) }}>{initials(r.name)}</span><span><b>{r.name}</b><small>{r.id} · {r.degree}</small></span></span> },
    { h: "Status", v: r => r.st, sort: true, cell: r => <span className={`chip ${ST_CHIP[r.st]}`}>{r.st === "Testing" ? `Testing · module ${r.part} of 7` : r.st}</span> },
    { h: "Top suggestion", v: r => r.placed ?? r.r?.top[0]?.dept ?? "", cell: r => !r.r ? <span className="muted">After the test</span> : r.placed ? <span className="ps-sug">{Ico.check(14)}{r.placed}</span>
      : !r.r.fitOk ? <span className="muted">Insufficient scores to calculate fit</span> : r.r.top[0] ? <span className="ps-sug" key={r.r.top[0].dept}><span title={r.r.top[0].dept}>{short(r.r.top[0].dept)}</span><em>{sgn(r.r.top[0].fit)}</em>{r.r.top[0].close && <span className="chip warn">Close call</span>}</span> : <span className="muted">No available department</span> },
    { h: "Overall strength", v: r => r.r?.fitOk ? r.r.overall : -9, sort: true, cell: r => r.r?.fitOk ? <Diverge v={r.r.overall} max={2} small /> : <span className="muted">—</span> },
    { h: "Readiness", v: r => flags(r) ?? -1, sort: true, cell: r => { const k = flags(r); return k === null ? <span className="muted">{r.r ? "Incomplete" : "—"}</span> : k ? <span className="ps-flag">{Ico.flag()}{k} below {s.threshold}%</span> : <span className="ps-met">{Ico.check(14)}All met</span>; } },
  ];
  const fitOf = (r: RRow, i: number) => r.r?.fits.find(f => f.i === i);
  const fitCols: Col<RRow>[] = [
    { h: "Trainee ID", v: r => r.id, sort: true, cell: r => <b title={r.name}>{r.id}</b> },
    ...CODES.map((k, i): Col<RRow> => ({ h: k, v: r => r.scores?.[i] ?? -1, sort: true, cell: r => r.scores?.[i] ?? <span className="muted">—</span> })),
    ...on.map(({ d, i }): Col<RRow> => ({ h: short(d.name), v: r => fitOf(r, i)?.fit ?? -99, sort: true,
      cell: r => { const f = fitOf(r, i); return f ? <span className={`ps-fc${f.rank === 1 ? " top" : ""}${f.open ? "" : " shut"}`} title={`${d.name}${f.open ? f.rank === 1 ? ": first suggestion" : "" : ": no open position"}`}>{sgn(f.fit)}</span> : <span className="muted">—</span>; } })),
    { h: "Flags", v: r => flags(r) ?? -1, sort: true, cell: r => { const k = flags(r); return k === null ? <span className="muted">—</span> : <span className={k ? "ps-flag" : "ps-met"}>{k}</span>; } },
    { h: "Overall", v: r => r.r?.fitOk ? r.r.overall : -9, sort: true, cell: r => r.r?.fitOk ? <b>{sgn(r.r.overall)}</b> : <span className="muted">—</span> },
    { h: "Placed function", v: r => r.placed ?? "", sort: true, cell: r => r.placed ? <span className="ps-sug">{Ico.check(14)}{short(r.placed)}</span> : <span className="muted">Not yet</span> },
  ];
  const csv = () => downloadCsv(`batch-fit-${BATCH}.csv`, [
    ["Trainee ID", "Name", ...CODES.map(k => `${k} %`), ...on.map(x => `Fit ${x.d.name}`), "Readiness flags", "Overall strength (mean z)", "Placed function"],
    ...rows.map(r => [r.id, r.name, ...CODES.map((_, i) => r.scores?.[i] ?? ""), ...on.map(x => fitOf(r, x.i)?.fit.toFixed(2) ?? ""), flags(r) ?? "", r.r?.fitOk ? r.r.overall.toFixed(2) : "", r.placed ?? ""])]);
  return <>
    <div className="grid">
      {KPI.map(([l, v, small, sub, c, icon], i) => <div className="c3" key={l}><div className="kpi" style={{ ["--i" as string]: i, ["--c" as string]: c }}>
        <div className="kpi-top"><span className="kpi-icon">{icon}</span><span className="ps-kl">{l}</span></div>
        <div className="kpi-value"><CountUp value={v} />{small}</div>
        {i === 0 ? <Pipeline st={st} /> : <span className="ps-ks">{sub}</span>}
      </div></div>)}
    </div>
    <Card i={1} q={ready(on)} title="Open positions" sub={`Placement round ${BATCH} · ${week}. How many trainees each department can take.`}
      tools={<span className="ps-vac-tot">Total open <b><CountUp value={on.reduce((a, x) => a + vac[x.i], 0)} ms={600} /></b></span>}>
      {xs => <>
        <p className="ps-hint">{Ico.info()}Departments with 0 open positions are skipped in Top-3 suggestions.</p>
        <div className="ps-vacs">{xs.map(({ d, i }, k) => <div key={d.name} className={`ps-vc${vac[i] ? "" : " off"}`} style={{ ["--i" as string]: k }}>
          <span className="ps-vac-n" title={d.name}>{d.name}</span>
          <Stepper v={vac[i]} min={0} max={9} label={`Open positions, ${d.name}`} set={v => setVac(i, v)} />
          <input className="ps-in" placeholder="Note (optional)" aria-label={`Note, ${d.name}`} value={vnote[i]} onChange={e => setVnote(i, e.target.value)} />
        </div>)}</div>
      </>}</Card>
    <Card i={2} q={ready(rows)} title={view === "fit" ? "Batch fit overview" : "Trainees"} sub="Click a trainee to open their placement report"
      info="Suggestions update as soon as open positions or settings change. Fit = weighted average of the five differentiating ability z-scores for each department."
      tools={<><Guide />{view === "fit" && <button className="btn-ghost" onClick={csv}>Export <Icon.download /></button>}<Seg label="Table view" value={view} onChange={setView} options={[["sum", "Summary"], ["fit", "All scores and fit"]]} /></>}>
      {rows => <>
        <NormBanner n={n} s={s} />
        <div className={view === "fit" ? "ps-fitt" : undefined}><DataTable key={view} rows={rows} cols={view === "fit" ? fitCols : sumCols} label="Trainees" size={view === "fit" ? 12 : 8}
          onRow={r => r.scores ? open(r.id) : toast(`${r.name} hasn't started the test yet`)} /></div>
      </>}</Card>
  </>;
}

/** Which norms the z-scores use. Placeholder or pooled until the batch reaches the minimum size. */
function NormBanner({ n, s }: { n: Norms; s: Settings }) {
  return <p className={`ps-norm${n.batch ? " on" : ""}`}>{Ico.info()}{n.batch ? <span><b>Batch norms in use</b> · mean and SD of the {n.n} fully tested trainees</span>
    : <><span className="chip warn">{`Using ${n.kind} norms`}</span><span>{n.kind === "pooled" ? "Pooled means and SDs entered by Admin" : `Mean ${s.mean.toFixed(1)}, SD ${s.sd.toFixed(1)} per ability`} · {n.n} of {s.minBatch} fully tested trainees needed for batch norms</span></>}</p>;
}

/** Batch pipeline: one dot per trainee, coloured by status. */
function Pipeline({ st }: { st: P.Status[] }) {
  const order: P.Status[] = ["Placed", "Awaiting decision", "Testing", "Not started"];
  return <span className="ps-pipe" aria-label={order.map(o => `${st.filter(x => x === o).length} ${o.toLowerCase()}`).join(", ")}>
    {[...st].sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((x, i) => <i key={i} data-s={x} style={{ ["--i" as string]: i }} title={x} />)}
  </span>;
}

function Stepper({ v, min, max, step = 1, set, label, fmt = String, off }: { v: number; min: number; max: number; step?: number; set: (v: number) => void; label: string; fmt?: (v: number) => string; off?: boolean }) {
  const go = (d: number) => set(Math.round(Math.min(max, Math.max(min, v + d)) * 100) / 100);
  return <span className="ps-step" role="group" aria-label={label}>
    <button type="button" aria-label="Decrease" disabled={off || v <= min} onClick={() => go(-step)}>{Ico.minus()}</button>
    <b key={v} aria-live="polite">{fmt(v)}</b>
    <button type="button" aria-label="Increase" disabled={off || v >= max} onClick={() => go(step)}>{Ico.plus()}</button>
  </span>;
}

/** Diverging bar around the batch average (centre). */
function Diverge({ v, max = 3, small, c }: { v: number; max?: number; small?: boolean; c?: string }) {
  const w = Math.min(1, Math.abs(v) / max) * 50;
  return <span className={`ps-div${small ? " sm" : ""}`} style={{ ["--c" as string]: c ?? (v >= 0 ? "var(--primary-500)" : "var(--st-warn)") }}>
    <span className="ps-div-t"><i className={v >= 0 ? "pos" : "neg"} style={{ width: `${w}%`, [v >= 0 ? "left" : "right"]: "50%" }} /></span>
    <b>{sgn(v)}</b>
  </span>;
}

// ======================= trainee report (HR) =======================
const CLOSE = (m: number) => `Close call: less than ${m.toFixed(2)} fit between this department and the next ranked one. Front-line roles have similar profiles, so lean on vacancies, the trainee's interests and rotation performance.`;

function Report({ t, r, n, s, depts, vac, map, dev, back, decide }: { t: Trainee; r: P.Result; n: Norms; s: Settings; depts: Dept[]; vac: number[]; map: Record<string, string>; dev: Record<P.Code, string>; back: () => void; decide: (dept: string, note: string) => void }) {
  const [hl, setHl] = useState(r.top[0]?.i ?? r.best?.i ?? 0);
  const [mx, setMx] = useState(false), [me, setMe] = useState(false);
  const first = t.name.split(" ")[0];
  const placedI = depts.findIndex(d => d.name === t.placed), pathI = placedI >= 0 ? placedI : r.top[0]?.i;
  const sorted = [...r.fits].sort((a, b) => b.fit - a.fit);
  const max = Math.max(1, ...r.fits.map(f => Math.abs(f.fit)));
  const fit = (i: number) => r.fits.find(f => f.i === i);
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  const nDiff = t.scores!.slice(4).filter(v => v != null).length;

  return <>
    <div className="page-head ps-head">
      <div className="ps-id">
        <button className="icon-btn" onClick={back} aria-label="Back to all trainees">{Ico.back()}</button>
        <span className="ps-av lg" style={{ ["--h" as string]: hue(t.id) }}>{initials(t.name)}</span>
        <div><h1><Txt text={t.name} /></h1>
          <p className="ps-meta"><span>{t.id}</span><span>Batch {BATCH}</span><span>{t.tested ? `Tested ${date(t.tested)}` : `Test in progress · module ${t.part} of 7`}</span><span>Test {VERSION}</span><span className={`chip ${ST_CHIP[P.status(t)]}`}>{t.placed ? `Placed · ${t.placed}` : P.status(t)}</span></p></div>
      </div>
      <div className="head-actions">
        <Guide />
        <button className="btn-ghost" onClick={() => setMe(true)}>{Ico.eye()}Preview as trainee</button>
        <button className="btn-primary" onClick={() => go("ps-decide")}>{t.placed ? "Change decision" : "Record decision"}</button>
      </div>
    </div>
    <p className="ps-logged">{Ico.eye()}Results are visible to named HR users only. This view is logged.</p>
    {t.val != null && t.val >= P.VAL_HIGH && <p className="ps-warn" role="status">{Ico.info()}<b>Work-style answers may be over-favourable; review alongside rotation evidence.</b><span>Average agreement on the 4 validity items: {t.val.toFixed(2)} of 5</span></p>}

    {r.fitOk ? <>
      <div className="grid">
        <Card className="c4" i={0} q={ready(r)} title="Overall strength" info="The plain average of the five differentiating ability z-scores. Shows how strong the trainee is against the batch, separately from which department suits them."
          sub={<>vs {normLabel(n, s)}</>} tools={!n.batch && <span className="chip warn">{`Using ${n.kind} norms`}</span>}>
          {r => <div className="ps-overall">
            <div className="kpi-ring ps-ring"><Gauge pct={Math.max(2, Math.min(100, (r.overall + 2) / 4 * 100))} color={r.overall >= 0 ? "var(--primary-500)" : "var(--st-warn)"} size={150} />
              <div className="center"><div className="kpi-h-value"><CountUp value={r.overall} format={v => sgn(v)} ms={1400} /></div><div className="kpi-h-cap">SD vs batch</div></div></div>
            <p className="ps-band">{band(r.overall)}</p>
          </div>}</Card>
        <Card className="c8 ps-ai-card" i={1} q={ready(r)} title={<span className="ps-ai-t"><Orb size={26} />AI read-out</span>} sub="Written from the scores below. Check it against rotation feedback.">
          {r => <>
            <Typed text={summary(t, r, s)} />
            <div className="ps-facts">
              <span><Ico.target />First fit <b>{r.top[0]?.dept ?? "None"}</b></span>
              <span><Ico.layers />{r.top[0]?.close ? <>Close call with <b>{r.top[1]?.dept ?? "the next department"}</b></> : <>Clear lead</>}</span>
              <span><Ico.flag />{((k: number) => `${k || "No"} readiness flag${k === 1 ? "" : "s"}`)(r.readiness.filter(x => !x.met).length)}</span>
            </div>
          </>}</Card>
      </div>

      <Card className="ps-top" i={2} q={ready(r)} title="Top three suggested departments" info={CLOSE(s.margin)}
        sub="Available vacancies only. Hover a suggestion to see what drives it.">
        {r => <>
          {r.top.length ? <div className="ps-podium" onMouseLeave={() => setHl(r.top[0].i)}>
            {r.top.map((f, k) => <div key={f.dept} className="ps-pod-wrap">
              <button type="button" className={`ps-pod${hl === f.i ? " on" : ""}`} style={{ ["--i" as string]: k }} onMouseEnter={() => setHl(f.i)} onFocus={() => setHl(f.i)} onClick={() => setHl(f.i)}>
                <span className="ps-rank-r"><span className="ps-rank">0{k + 1}</span>
                  {f.gap !== null && <span className={`ps-gap${f.close ? " close" : ""}`} title={f.close ? CLOSE(s.margin) : `More than ${s.margin.toFixed(2)} ahead of the next ranked department`}>{f.close ? "Close call with next" : "Clear of next"}<small>{f.gap.toFixed(2)}</small></span>}</span>
                <span className="ps-pod-n">{f.dept}{t.placed === f.dept && <span className="chip success">Placed</span>}</span>
                <span className="ps-fit"><CountUp value={f.fit} format={v => sgn(v)} ms={1200} /><small>fit</small></span>
                <span className="ps-meter"><i style={{ width: `${Math.max(4, (f.fit + max) / (2 * max) * 100)}%` }} /></span>
                <span className="ps-why"><b>Strongest match</b>{f.strong}</span>
                <span className="ps-why gap"><b>Main gap</b>{f.weak || "No notable gap"}</span>
              </button>
            </div>)}
          </div> : <div className="state"><strong>No available department</strong><span>Every department has 0 open positions this round.</span></div>}
          <button className="btn-text ps-mx-btn" aria-expanded={mx} onClick={() => setMx(v => !v)}><span className="ps-chev" aria-hidden>{Ico.back()}</span>{`${mx ? "Hide" : "Show"} the contribution matrix for all ${r.fits.length} departments and the best overall fit`}</button>
          {mx && <Matrix r={r} depts={depts} />}
        </>}
      </Card>

      <div className="grid">
        <Card className="c7" i={3} q={ready(r)} title="Ability profile" info="Each bar is how far the trainee sits from the batch average, in standard deviations. Dots are how much the selected department needs that ability (0 to 3)."
          sub="Differentiating abilities rank the departments"
          tools={<Seg label="Department weights" value={String(hl)} onChange={v => setHl(+v)} options={(r.top.length ? r.top : sorted.slice(0, 3)).map(f => [String(f.i), short(f.dept)] as [string, string])} />}>
          {r => <div className="ps-prof">
            <div className="ps-prof-h"><span>Ability</span><span>Score</span><span className="ps-axis"><i>below</i>batch average<i>above</i></span><span>{short(depts[hl].name)} weight</span><span>Adds</span></div>
            {P.DIFF.map((k, j) => { const w = depts[hl].w[j], c = fit(hl)?.c[j] ?? 0; return <div key={k} className={`ps-prof-r${w ? "" : " dim"}`} style={{ ["--i" as string]: j }}>
              <span className="ps-ab"><b>{P.ABILITY[k]}</b><small>{k}</small></span>
              <span className="ps-sc">{t.scores![4 + j]}%</span>
              <Diverge v={r.z[4 + j]!} />
              <span className="ps-pips" aria-label={`Weight ${w} of 3`}>{[1, 2, 3].map(p => <i key={`${hl}${p}`} className={p <= w ? "on" : ""} style={{ ["--p" as string]: p }} />)}</span>
              <span className={`ps-c ${c > 0.005 ? "pos" : c < -0.005 ? "neg" : ""}`} key={`${hl}${j}`}>{w ? sgn(c) : "—"}</span>
            </div>; })}
            <p className="ps-sum">{depts[hl].name} fit = sum of “Adds” = <b>{sgn(fit(hl)?.fit ?? 0)}</b></p>
          </div>}</Card>
        <Card className="c5" i={4} q={ready(sorted)} title="All departments" sub="Ranked by fit for this trainee">
          {fs => <ol className="ps-all">{fs.map((f, k) => <li key={f.dept} className={`${f.open ? "" : "shut"}${hl === f.i ? " on" : ""}`} style={{ ["--i" as string]: k }} onMouseEnter={() => f.open && setHl(f.i)}>
            <span className="ps-all-n">{f.rank ? <em>{f.rank}</em> : <em className="x">–</em>}{f.dept}</span>
            <Diverge v={f.fit} max={max} small c={f.open ? undefined : "var(--neutral-300)"} />
            {!f.open && <span className="chip outline">No vacancy</span>}
          </li>)}</ol>}</Card>
      </div>
    </> : <Card i={0} q={ready(r)} title="Department fit" sub="Top three suggestions and overall strength">
      {() => <div className="state"><strong>Insufficient scores to calculate fit.</strong><span>{first} has {nDiff} of 5 differentiating scores. Fit and suggestions appear once every module is scored.</span></div>}</Card>}

    <div className="grid">
      <Card className="c5" i={5} q={ready(r)} title="Common requirements" info={`Abilities every department needs. They don't change the ranking. A score below ${s.threshold}% is a development area.`} sub={`Readiness threshold ${s.threshold}%. Not used for ranking.`}>
        {r => r.commonOk ? <div className="ps-ready">{r.readiness.map((x, i) => <div key={x.code} className={`ps-rd${x.met ? "" : " low"}`} style={{ ["--i" as string]: i }}>
          <span className="ps-rd-h"><b>{P.ABILITY[x.code]} <small>{x.code}</small></b><span className="ps-rd-s"><em>{sgn(x.z)} SD</em>{x.met ? <span className="ps-met">{Ico.check(14)}Met</span> : <span className="ps-flag">{Ico.flag()}Development area</span>}</span></span>
          <span className="ps-rd-t"><i style={{ width: `${x.score}%` }} /><u style={{ left: `${s.threshold}%` }} title={`Threshold ${s.threshold}%`} /></span>
          <span className="ps-rd-v">{x.score}%</span>
        </div>)}
          <p className="muted ps-thr"><u />{`Readiness threshold ${s.threshold}%`}</p></div>
          : <div className="state"><strong>Incomplete common scores.</strong><span>Readiness shows once all four common modules are scored.</span></div>}</Card>
      <Card className="c7" id="ps-decide" i={6} q={ready(r)} title="HR placement decision" sub="The panel decides. Combine the suggestions with rotation and supervisor feedback.">
        {r => <Decide key={t.placed ?? ""} t={t} r={r} depts={depts} vac={vac} onPath={() => go("ps-path")} save={(d, nt) => decide(d, nt)} />}</Card>
    </div>

    {pathI === undefined ? <Card id="ps-path" i={7} q={ready(1)} title="Learning path">{() => <div className="state"><strong>No learning path yet</strong><span>It's drafted from the first suggestion, or built once HR records a placement.</span></div>}</Card>
      : <PathCard t={t} r={r} d={depts[pathI]} s={s} map={map} dev={dev} />}

    {me && <TraineeView t={t} r={r} d={depts[placedI]} s={s} map={map} dev={dev} onClose={() => setMe(false)} />}
  </>;
}

const band = (o: number) => o >= .75 ? "Well above the batch" : o >= .25 ? "Above the batch" : o > -.25 ? "In line with the batch" : o > -.75 ? "Below the batch" : "Well below the batch";

function summary(t: Trainee, r: P.Result, s: Settings) {
  const f = t.name.split(" ")[0], dz = r.z.slice(4) as number[];
  const by = P.DIFF.map((k, j) => ({ k, z: dz[j] })).sort((a, b) => b.z - a.z), lo = by[by.length - 1];
  const nm = (k: P.Code) => P.ABILITY[k].toLowerCase();
  const [a, b] = r.top, low = r.readiness.filter(x => !x.met);
  return [
    `${f} is ${band(r.overall).toLowerCase()} overall (${sgn(r.overall)} SD).`,
    `Strongest in ${nm(by[0].k)} and ${nm(by[1].k)}${a ? `, which is why ${a.dept}${b ? ` and ${b.dept}` : ""} rank highest` : ""}.`,
    a && b ? a.close ? `${a.dept} and ${b.dept} are a close call (${a.gap!.toFixed(2)} apart), so rotation feedback should settle it.` : `${a.dept} is a clear first choice, ${a.gap!.toFixed(2)} ahead of ${b.dept}.` : "",
    lo.z < -.25 ? `${P.ABILITY[lo.k]} is the main gap (${sgn(lo.z, 1)} SD).` : "",
    !r.commonOk ? "Common scores are incomplete." : low.length ? `${low.length} readiness score${low.length > 1 ? "s" : ""} below ${s.threshold}%: ${low.map(x => nm(x.code)).join(", ")}. These go on the learning path.` : "All four readiness scores are met.",
  ].filter(Boolean).join(" ");
}

/** AI text types itself in, then the caret fades. */
function Typed({ text }: { text: string }) {
  const [k, setK] = useState(reduce ? text.length : 0);
  useEffect(() => {
    if (reduce) return setK(text.length);
    setK(0); let i = 0;
    const id = setInterval(() => { i += 2; setK(i); if (i >= text.length) clearInterval(id); }, 14);
    return () => clearInterval(id);
  }, [text]);
  return <p className="ps-typed nosplit" aria-label={text}><span aria-hidden>{text.slice(0, k)}</span>{k < text.length && <span className="bt-caret" aria-hidden />}</p>;
}

/** Contribution of each differentiating ability to every active department: weight × z / total weight. */
function Matrix({ r, depts }: { r: P.Result; depts: Dept[] }) {
  const b = r.best!;
  return <div className="ps-mx">
    <div className="table-wrap"><table aria-label="Contribution matrix">
      <thead><tr><th>Ability</th><th>z</th>{r.fits.map(f => <th key={f.dept} title={f.dept} className={f.i === b.i ? "best" : undefined}>{short(f.dept)}{!f.open && <small>No vacancy</small>}</th>)}</tr></thead>
      <tbody>{P.DIFF.map((k, j) => <tr key={k}><td><b>{P.ABILITY[k]}</b></td><td>{sgn(r.z[4 + j]!)}</td>
        {r.fits.map(f => { const w = depts[f.i].w[j], c = f.c[j]; return <td key={f.dept} className={f.i === b.i ? "best" : undefined}>{w ? <span className={c > .005 ? "pos" : c < -.005 ? "neg" : ""}>{sgn(c)}</span> : <span className="muted">—</span>}<small>w {w}</small></td>; })}</tr>)}
        <tr className="tot"><td><b>Fit</b></td><td />{r.fits.map(f => <td key={f.dept} className={f.i === b.i ? "best" : undefined}><b>{sgn(f.fit)}</b></td>)}</tr></tbody>
    </table></div>
    <p className="ps-sum">Best overall fit, ignoring vacancies: <b>{b.dept} {sgn(b.fit)}</b>{!b.open && " · no open position this round"}</p>
  </div>;
}

function Decide({ t, r, depts, vac, save, onPath }: { t: Trainee; r: P.Result; depts: Dept[]; vac: number[]; save: (d: string, note: string) => void; onPath: () => void }) {
  const ai = r.top[0]?.dept;
  const [d, setD] = useState(t.placed ?? ""), [note, setNote] = useState(t.note ?? ""); // never pre-filled with a suggestion
  const dirty = d !== (t.placed ?? "") || note !== (t.note ?? "");
  return <div className="ps-dec">
    <label className="bt-lab" htmlFor="ps-dept">Placed function</label>
    <select id="ps-dept" className="sel ps-dsel" value={d} onChange={e => setD(e.target.value)}>
      <option value="" disabled>Select department</option>
      {depts.map((x, i) => { if (!live(x)) return null; const f = r.fits.find(y => y.i === i); return <option key={x.name} value={x.name} disabled={!vac[i] && t.placed !== x.name}>
        {x.name}{f ? ` · fit ${sgn(f.fit)}` : ""}{f?.rank === 1 ? " · first suggestion" : ""}{vac[i] ? "" : " · no open position"}</option>; })}
    </select>
    {d && ai && d !== ai && <p className="ps-dec-w">{Ico.info()}Not the first suggestion. Add a note on why, for the validation log.</p>}
    <label className="bt-lab" htmlFor="ps-note">Panel / rotation note <span className="muted">(optional)</span></label>
    <textarea id="ps-note" className="bt-in bt-area" placeholder="Panel discussion, rotation feedback…" value={note} onChange={e => setNote(e.target.value)} />
    <div className="modal-actions">
      <button className="btn-ghost" onClick={onPath}>View learning path{Ico.arrow()}</button>
      <button className="btn-primary" disabled={!d || !dirty} data-burst onClick={e => burst(e.currentTarget, e).then(() => save(d, note))}>Save placement decision</button>
    </div>
    {t.snap && <p className="ps-snap">{Ico.shield()}<span><b>Saved with this snapshot</b>{t.snap}</span></p>}
  </div>;
}

// ======================= learning path (HR preview) =======================
function PathCard({ t, r, d, s, map, dev }: { t: Trainee; r: P.Result; d: Dept; s: Settings; map: Record<string, string>; dev: Record<P.Code, string> }) {
  const [sec, setSec] = useState<"dev" | "tr" | "tp" | "sk">("dev");
  const rows = P.devRows(t.scores!, r.z, d, s), k = rows.filter(x => x.flagged).length;
  const course = (x: string) => map[x] ? map[x] : <span className="muted">Not mapped yet</span>;
  const list = (h: string, xs: string[], extra?: (x: string) => ReactNode) => xs.length ? <div className="table-wrap"><table className="ps-lp">
    <thead><tr><th>{h}</th><th>LMS course</th>{extra && <th>Priority</th>}</tr></thead>
    <tbody>{xs.map((x, i) => <tr key={x} style={{ ["--r" as string]: i }}><td><b>{x}</b></td><td>{course(x)}</td>{extra && <td>{extra(x)}</td>}</tr>)}</tbody></table></div>
    : <div className="state"><strong>Nothing mapped for {d.name} yet</strong><span>Admin adds these in the Course map.</span></div>;
  return <Card id="ps-path" i={7} q={ready(d)} title={<Txt text={`Learning path · ${d.name}`} />}
    sub={t.placed ? "For the placed function. Updates when the decision changes." : "Draft for the first suggestion. Final once HR records the decision."}
    tools={<Seg label="Learning path section" value={sec} onChange={setSec} options={[["dev", `A. Development areas · ${k}`], ["tr", "B. Required training"], ["tp", "C. Knowledge topics"], ["sk", "On-the-job skills"]]} />}>
    {() => sec === "dev" ? <>
      <div className="table-wrap"><table className="ps-lp">
        <thead><tr><th>Construct</th><th>Score</th><th>z vs batch</th><th>{short(d.name)} weight</th><th>Flagged?</th><th>Why flagged</th><th>Development course</th></tr></thead>
        <tbody>{rows.map((x, i) => <tr key={x.code} className={x.flagged ? "flag" : undefined} style={{ ["--r" as string]: i }}>
          <td><b>{P.ABILITY[x.code]}</b><small>{x.code} · {x.w === null ? "Common" : "Differentiating"}</small></td>
          <td>{x.score ?? "—"}{x.score != null && "%"}</td><td>{x.z == null ? "—" : sgn(x.z)}</td><td>{x.w ?? <span className="muted">—</span>}</td>
          <td>{x.flagged ? <span className="chip warn">Yes</span> : <span className="muted">No</span>}</td>
          <td>{x.why || <span className="muted">—</span>}</td><td>{x.flagged ? <b>{dev[x.code]}</b> : <span className="muted">{dev[x.code]}</span>}</td>
        </tr>)}</tbody></table></div>
      <p className="ps-foot">Common constructs are flagged below {s.threshold}%. Differentiating ones when {d.name} weights them {s.minWeight} or more and z is {sgn(s.cutoff, 1)} or lower.</p>
    </> : sec === "tr" ? list("Mandatory training", P.TRAINING[d.name] ?? [])
      : sec === "tp" ? <>{list("Knowledge topic", P.TOPICS[d.name] ?? [], x => t.diag?.includes(x) ? <span className="chip warn">Priority · low on diagnostic</span> : <span className="muted">—</span>)}
        <p className="ps-foot">{t.diag ? `Knowledge diagnostic taken: ${t.diag.length} topic${t.diag.length > 1 ? "s" : ""} scored low and moved up the path.` : "Optional knowledge diagnostic not taken yet (30 to 40 min, 2 questions per topic, once the department is known)."} It sets topic priority only, never the ranking.</p></>
      : list("On-the-job task", P.SKILLS[d.name] ?? [])}
  </Card>;
}

/** What the trainee sees: department and courses only. No scores, z-scores, comparisons or rankings. */
function TraineeView({ t, r, d, s, map, dev, onClose }: { t: Trainee; r: P.Result; d?: Dept; s: Settings; map: Record<string, string>; dev: Record<P.Code, string>; onClose: () => void }) {
  const first = t.name.split(" ")[0];
  const courses = (xs: string[]) => [...new Set(xs.map(x => map[x] || x))];
  const li = (x: ReactNode, i: number, k: string) => <li key={k} style={{ ["--i" as string]: i }}>{x}</li>;
  return <Overlay title="Trainee view · My learning path" onClose={onClose} xClose>
    <div className="ps-me">
      <p className="ps-hint">{Ico.eye()}{`What ${first} sees. No scores, comparisons or department rankings.`}</p>
      {!t.placed || !d ? <div className="state"><strong>Your department will appear here once HR places you.</strong><span>Keep going with your rotation in the meantime.</span></div> : <ol className="ps-path">
        <li style={{ ["--i" as string]: 0 }}><span className="ps-node">1</span><div><h5>Assigned department</h5><p className="ps-me-d">{d.name}</p></div></li>
        <li style={{ ["--i" as string]: 1 }}><span className="ps-node">2</span><div>{((xs: string[]) => <>
          <h5>Development courses <span className="chip neutral">{xs.length}</span></h5>
          {xs.length ? <ul>{xs.map((x, i) => li(x, i, x))}</ul> : <p className="muted">None for now.</p>}</>)(P.devAreas(t.scores!, r.z, d, s).map(x => dev[x.code]))}</div></li>
        <li style={{ ["--i" as string]: 2 }}><span className="ps-node">3</span><div>{((xs: string[]) => <>
          <h5>Required department training <span className="chip neutral">{xs.length}</span></h5><ul>{xs.map((x, i) => li(x, i, x))}</ul></>)(courses(P.TRAINING[d.name] ?? []))}</div></li>
        <li style={{ ["--i" as string]: 3 }}><span className="ps-node">4</span><div>
          <h5>Knowledge topics and on-the-job skills</h5>
          <p className="ps-me-l">Topics to cover</p>
          <ul>{(P.TOPICS[d.name] ?? []).map((x, i) => li(<>{t.diag?.includes(x) && <span className="ps-pri" title="Start here">{Ico.flag()}</span>}{x}</>, i, x))}</ul>
          <p className="ps-me-l">Tasks to practise on the job</p>
          <ul>{(P.SKILLS[d.name] ?? []).map((x, i) => li(x, i, x))}</ul>
          <p className="muted">{t.diag ? "Flagged topics come first, from your knowledge check." : "Optional: a 30 to 40 minute knowledge check helps put these topics in the right order for you."}</p>
        </div></li>
      </ol>}
    </div>
  </Overlay>;
}

// ======================= validation log (HR) =======================
type VRow = Trainee & { r: P.Result };
function Validation({ trainees, res, patch, views, open }: { trainees: Trainee[]; res: Map<string, P.Result>; patch: (id: string, p: Partial<Trainee>) => void; views: View[]; open: (id: string) => void }) {
  const rows: VRow[] = trainees.filter(P.complete).map(t => ({ ...t, r: res.get(t.id)! }));
  const rate = (r: VRow, k: "r3" | "r6") => <select className="sel ps-rate" aria-label={`${k === "r3" ? "3" : "6"}-month rating, ${r.id}`} value={r[k] ?? ""} disabled={!r.placed} title={r.placed ? undefined : "Rate after placement"}
    onChange={e => patch(r.id, { [k]: e.target.value ? +e.target.value : undefined })}><option value="">–</option>{[1, 2, 3, 4, 5].map(v => <option key={v} value={v}>{v}</option>)}</select>;
  const top3 = (r: VRow) => r.r.top.map(f => short(f.dept)).join(" · ");
  const cols: Col<VRow>[] = [
    { h: "Batch", v: () => BATCH },
    { h: "Trainee ID", v: r => r.id, sort: true, cell: r => <button className="btn-text ps-link" title={r.name} onClick={() => open(r.id)}>{r.id}</button> },
    { h: "Degree", v: r => r.degree, sort: true }, { h: "Months", v: r => r.months, sort: true }, { h: "Test week", v: r => r.week },
    { h: "Top 3 suggested", v: top3 }, { h: "HR placed", v: r => r.placed ?? "", sort: true, cell: r => r.placed ?? <span className="muted">Not yet</span> },
    // editable columns first so they stay in view; the scores scroll
    { h: "3-month rating", v: r => r.r3 ?? 0, sort: true, cell: r => rate(r, "r3") }, { h: "6-month rating", v: r => r.r6 ?? 0, sort: true, cell: r => rate(r, "r6") },
    { h: "Notes", v: r => r.vnote ?? "", cell: r => <input className="ps-in" aria-label={`Notes, ${r.id}`} placeholder="Add a note" value={r.vnote ?? ""} onChange={e => patch(r.id, { vnote: e.target.value })} /> },
    { h: "Rotation", v: r => r.rot.join(", "), cell: r => r.rot.map(short).join(", ") || <span className="muted">—</span> },
    ...CODES.map((k, i): Col<VRow> => ({ h: k, v: r => r.scores![i]!, sort: true })),
  ];
  const csv = () => downloadCsv(`validation-log-${BATCH}.csv`, [cols.map(c => c.h), ...rows.map(r => cols.map(c => c.h.endsWith("rating") ? c.v(r) || "" : c.v(r)))]); // unrated = blank, a score of 0 stays 0
  // fairness: mean score per construct for each group
  const G: [string, VRow[]][] = [["BBA", rows.filter(r => r.degree === "BBA")], ["MBA", rows.filter(r => r.degree === "MBA")], ["Female", rows.filter(r => r.gender === "F")], ["Male", rows.filter(r => r.gender === "M")]];
  const mean = (xs: VRow[], f: (r: VRow) => number) => xs.length ? xs.reduce((a, r) => a + f(r), 0) / xs.length : NaN;
  const lines: [string, (r: VRow) => number, (v: number) => string][] = [...CODES.map((k, i): [string, (r: VRow) => number, (v: number) => string] => [P.ABILITY[k], r => r.scores![i]!, v => v.toFixed(1)]), ["Overall strength (mean z)", r => r.r.overall, v => sgn(v)]];
  const gap = (a: number, b: number, f: (v: number) => string) => isNaN(a - b) ? "—" : <span className="ps-gp">{a - b >= 0 ? "+" : "−"}{f(Math.abs(a - b)).replace(/^[+−]/, "")}</span>;
  const who = (id: string) => trainees.find(t => t.id === id)?.name ?? id;
  return <>
    <Card i={0} q={ready(rows)} title="Validation log" sub={`${rows.length} of about 150 cases needed to check whether the test predicts performance (around 3 years at 50 trainees a year)`}
      info="Filled in automatically from each placement round. HR adds the 3- and 6-month performance ratings (1 to 5) once the trainee is placed."
      tools={<button className="btn-ghost" onClick={csv}>Export <Icon.download /></button>}>
      {rows => <div className="ps-fitt"><DataTable rows={rows} cols={cols} label="Validation log" size={10} /></div>}</Card>
    <div className="grid">
      <Card className="c7" i={1} q={ready(rows)} title="Fairness and gap report" sub="Average score by degree and gender" info="Gaps between groups are a prompt to look closer, not proof of bias. With groups this small, wait for more batches before drawing conclusions.">
        {() => <div className="table-wrap"><table className="ps-lp ps-fair">
          <thead><tr><th>Construct</th>{G.slice(0, 2).map(([g, xs]) => <th key={g}>{g} <small>n {xs.length}</small></th>)}<th>Gap <small>BBA − MBA</small></th>{G.slice(2).map(([g, xs]) => <th key={g}>{g} <small>n {xs.length}</small></th>)}<th>Gap <small>F − M</small></th></tr></thead>
          <tbody>{lines.map(([l, f, fmt], i) => { const m = G.map(([, xs]) => mean(xs, f)); return <tr key={l} style={{ ["--r" as string]: i }}>
            <td><b>{l}</b></td><td>{fmt(m[0])}</td><td>{fmt(m[1])}</td><td>{gap(m[0], m[1], fmt)}</td><td>{fmt(m[2])}</td><td>{fmt(m[3])}</td><td>{gap(m[2], m[3], fmt)}</td></tr>; })}</tbody>
        </table></div>}</Card>
      <Card className="c5" i={2} q={ready(views)} title="Result views" sub="Every opening of a trainee report, by named HR users">
        {vs => <ol className="ps-log">{vs.map((x, i) => <li key={vs.length - i} style={{ ["--i" as string]: i }}>
          <span className="ps-av sm" style={{ ["--h" as string]: x.who === "John Doe" ? 220 : 160 }}>{initials(x.who)}</span>
          <span><b>{x.who}</b><span className="muted">viewed {who(x.id)} · {x.id}</span></span>
          <span className="muted">{time(x.at)}</span>
        </li>)}</ol>}</Card>
    </div>
  </>;
}

// ======================= settings (Admin / SME) =======================
type SK = keyof Settings;
const SET_LABEL: Record<SK, [string, string, number, number, number]> = {
  threshold: ["Readiness threshold", "Below this, a common score is a development area", 40, 90, 5],
  margin: ["Close-call margin", "A smaller fit gap to the next department shows “Close call”", 0, 1, .05],
  cutoff: ["Development cutoff", "A department-relevant ability at or below this z-score is flagged", -2, 0, .1],
  minWeight: ["Minimum weight for a flag", "Only abilities this important to the department are flagged", 1, 3, 1],
  minBatch: ["Minimum batch size", "From this many tested trainees, batch figures replace the placeholders", 2, 30, 1],
  mean: ["Placeholder norm mean", "Per ability, used until the batch is big enough", 40, 90, 1],
  sd: ["Placeholder norm SD", "Per ability, used until the batch is big enough", 4, 25, 1],
};
const WHO: Record<SK, string> = { threshold: "Standard-setting panel", margin: "Psychometrician", cutoff: "Standard-setting panel", minWeight: "HR and SMEs", minBatch: "Psychometrician", mean: "SME panel", sd: "SME panel" };
const fmtSet = (k: SK, v: number) => k === "threshold" ? `${v}%` : k === "margin" ? v.toFixed(2) : k === "cutoff" ? sgn(v, 1) : String(v);

function SettingsTab({ s, setS, pool, setPool, depts, setW, setDept, addDept, log, setWhy, n }: {
  s: Settings; setS: (k: SK, v: number) => void; pool: P.Pooled; setPool: (p: P.Pooled, what: string, from: string, to: string) => void;
  depts: Dept[]; setW: (d: number, k: number, w: number) => void; setDept: (d: number, p: Partial<Dept>, what: string, from: string, to: string) => void; addDept: (name: string) => void;
  log: Log[]; setWhy: (id: number, why: string) => void; n: Norms;
}) {
  const [adding, setAdding] = useState(false), [nm, setNm] = useState("");
  const dup = depts.some(d => d.name.toLowerCase() === nm.trim().toLowerCase());
  const setP = (k: "m" | "sd", i: number, v: number) => setPool({ ...pool, [k]: pool[k].map((x, j) => j === i ? v : x) }, `Pooled norm ${k === "m" ? "mean" : "SD"}, ${CODES[i]}`, String(pool[k][i]), String(v));
  return <>
    <div className="grid">
      <div className="c5 stack">
        <Card i={0} q={ready(s)} title="Thresholds and norms" sub="Admin, SME and psychometrician only. Drafts until the named group confirms them. Changes recalculate every trainee.">
          {s => <div className="ps-set">{(Object.keys(SET_LABEL) as SK[]).map((k, i) => { const [l, h, lo, hi, st] = SET_LABEL[k]; return <div key={k} className="ps-set-r" style={{ ["--i" as string]: i }}>
            <div><b>{l}</b><small>{h}</small><span className="ps-own">{WHO[k]}{s[k] === P.SETTINGS0[k] && <span className="chip neutral">Draft</span>}</span></div>
            <Stepper v={s[k]} min={lo} max={hi} step={st} label={l} set={v => setS(k, v)} fmt={v => fmtSet(k, v)} />
          </div>; })}
            <NormBanner n={n} s={s} />
          </div>}</Card>
        <Card i={1} q={ready(pool)} title="Pooled norms" sub={`Enter after 2 or 3 batches. Replace the placeholders while a batch has fewer than ${s.minBatch} trainees.`}
          tools={<button className="switch" role="switch" aria-checked={pool.on} onClick={() => setPool({ ...pool, on: !pool.on }, "Use pooled norms", pool.on ? "On" : "Off", pool.on ? "Off" : "On")}>Use pooled norms<span className="switch-track" aria-hidden /></button>}>
          {p => <div className={`ps-pool${p.on ? "" : " off"}`}>
            <div className="ps-pool-r h"><span>Ability</span><span>Mean</span><span>SD</span></div>
            {CODES.map((k, i) => <div key={k} className="ps-pool-r" style={{ ["--i" as string]: i }}>
              <span className="ps-ab"><b>{P.ABILITY[k]}</b><small>{k}</small></span>
              <Stepper v={p.m[i]} min={0} max={100} label={`Pooled mean, ${k}`} set={v => setP("m", i, v)} off={!p.on} />
              <Stepper v={p.sd[i]} min={1} max={40} label={`Pooled SD, ${k}`} set={v => setP("sd", i, v)} off={!p.on} />
            </div>)}
          </div>}</Card>
      </div>
      <div className="c7 stack">
        <Card i={2} q={ready(depts)} title="Departments and weights" sub="How much each department needs each ability: 0 not needed, 1 minor, 2 important, 3 essential"
          info="Departments are data, not code: add one here and it joins the round, the ranking and the course map. SMEs record the basis for each department's weights."
          tools={<button className="btn-ghost" onClick={() => { setNm(""); setAdding(true); }}>{Ico.plus()}Add department</button>}>
          {ds => <div className="ps-w">
            <div className="ps-w-r h"><span>Department and basis for weights</span>{P.DIFF.map(k => <span key={k} title={P.ABILITY[k]}>{k}</span>)}<span>Active</span></div>
            {ds.map((d, i) => <div key={d.name} className={`ps-w-r${live(d) ? "" : " off"}`} style={{ ["--i" as string]: i }}>
              <span className="ps-w-n">{d.name}</span>
              {d.w.map((w, k) => <span key={k} className="ps-w-c">
                <span className="ps-pips big" role="radiogroup" aria-label={`${d.name}, ${P.ABILITY[P.DIFF[k]]}`}>
                  {[0, 1, 2, 3].map(p => <button key={p} type="button" role="radio" aria-checked={w === p} aria-label={`Weight ${p}`} className={`${p && p <= w ? "on" : ""}${p ? "" : " z"}`} onClick={() => w !== p && setW(i, k, p)} />)}
                </span><b>{w}</b></span>)}
              <button className="switch" role="switch" aria-checked={live(d)} aria-label={`${d.name} active`} onClick={() => setDept(i, { active: !live(d) }, `${d.name} active`, live(d) ? "Yes" : "No", live(d) ? "No" : "Yes")}><span className="switch-track" aria-hidden /></button>
              <Basis key={d.basis} d={d} save={v => setDept(i, { basis: v }, `Basis for ${d.name} weights`, d.basis || "—", v || "—")} />
            </div>)}
          </div>}</Card>
        <Card i={3} q={ready(log)} title="Change history" sub="Every change to a setting, weight, department, course mapping or open position: who, when, old and new value, and why">
          {l => <ol className="ps-log">{l.length ? l.map((x, i) => <li key={x.id} style={{ ["--i" as string]: i }}>
            <span className="ps-av sm" style={{ ["--h" as string]: 220 }}>JD</span>
            <span><b>{x.what}</b><span className="ps-ft"><s>{x.from}</s>{Ico.arrow()}<em>{x.to}</em></span>
              <input className="ps-in ps-why-in" aria-label={`Reason for: ${x.what}`} placeholder="Add the reason for this change" value={x.why} onChange={e => setWhy(x.id, e.target.value)} /></span>
            <span className="muted">John Doe · {x.at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>
          </li>) : <li className="ps-log-e"><span className="muted">No changes yet in this session.</span></li>}</ol>}
        </Card>
      </div>
    </div>
    {adding && <Overlay title="Add department" onClose={() => setAdding(false)} xClose>
      <div className="ps-dec">
        <label className="bt-lab" htmlFor="ps-dn">Department name</label>
        <input id="ps-dn" className="bt-in" value={nm} onChange={e => setNm(e.target.value)} autoFocus onKeyDown={e => e.key === "Enter" && nm.trim() && !dup && (addDept(nm.trim()), setAdding(false))} />
        {dup && <p className="ps-dec-w">{Ico.info()}A department with this name already exists.</p>}
        <p className="muted">Weights start at 0 and open positions at 0. Set the weights and their basis in the table, then map its courses in the Course map.</p>
        <div className="modal-actions"><button className="btn-ghost" onClick={() => setAdding(false)}>Cancel</button>
          <button className="btn-primary" disabled={!nm.trim() || dup} onClick={() => { addDept(nm.trim()); setAdding(false); }}>Add department</button></div>
      </div>
    </Overlay>}
  </>;
}

/** Basis text: edited in place, logged when focus leaves with a changed value. */
function Basis({ d, save }: { d: Dept; save: (v: string) => void }) {
  const [v, setV] = useState(d.basis);
  return <input className="ps-in ps-basis" aria-label={`Basis for ${d.name} weights`} placeholder="Basis for these weights" value={v} onChange={e => setV(e.target.value)} onBlur={() => v.trim() !== d.basis && save(v.trim())} />;
}

// ======================= course map (Admin / SME) =======================
type MRow = { dept: string; type: P.KType; x: string };
function CourseMap({ depts, map, dev, setMap, setDev }: { depts: Dept[]; map: Record<string, string>; dev: Record<P.Code, string>; setMap: (x: string, c: string) => void; setDev: (k: P.Code, c: string) => void }) {
  const [sub, setSub] = useState<"dept" | "dev">("dept"), [fd, setFd] = useState(""), [ft, setFt] = useState("");
  const all: MRow[] = depts.flatMap(d => P.KTYPES.flatMap(([type, by]) => (by[d.name] ?? []).map(x => ({ dept: d.name, type, x }))));
  const rows = all.filter(r => (!fd || r.dept === fd) && (!ft || r.type === ft));
  const pick = (v: string, set: (c: string) => void, label: string, none?: string) => <select className="sel ps-csel" aria-label={label} value={v} onChange={e => set(e.target.value)}>
    {none && <option value="">{none}</option>}{P.COURSES.map(c => <option key={c}>{c}</option>)}</select>;
  const cols: Col<MRow>[] = [
    { h: "Department", v: r => r.dept, sort: true }, { h: "Type", v: r => r.type, sort: true }, { h: "KSA statement", v: r => r.x, sort: true, cell: r => <b>{r.x}</b> },
    { h: "LMS course", v: r => map[r.x] ?? "", sort: true, cell: r => pick(map[r.x] ?? "", c => setMap(r.x, c), `LMS course for ${r.x}`, "Not mapped") },
  ];
  const mapped = all.filter(r => map[r.x]).length;
  return <Card i={0} q={ready(rows)} title={sub === "dept" ? "Department course map" : "Construct development courses"}
    sub={sub === "dept" ? `Admin and SMEs map each draft KSA statement to a real LMS course. ${mapped} of ${all.length} mapped. A statement used by several departments shares one course.` : "One LMS development course for each of the 9 constructs. Assigned when a construct is flagged on a learning path."}
    tools={<Seg label="Course map view" value={sub} onChange={setSub} options={[["dept", "Department course map"], ["dev", "Construct development courses"]]} />}>
    {rows => sub === "dept" ? <DataTable key={`${fd}${ft}`} rows={rows} cols={cols} label="Course map" size={10} extra={<span className="ps-filters">
      <select className="sel" aria-label="Department" value={fd} onChange={e => setFd(e.target.value)}><option value="">All departments</option>{depts.map(d => <option key={d.name}>{d.name}</option>)}</select>
      <select className="sel" aria-label="Type" value={ft} onChange={e => setFt(e.target.value)}><option value="">All types</option>{P.KTYPES.map(([t]) => <option key={t}>{t}</option>)}</select></span>} />
      : <div className="table-wrap"><table className="ps-lp">
        <thead><tr><th>Construct</th><th>Code</th><th>Group</th><th>Development course</th></tr></thead>
        <tbody>{CODES.map((k, i) => <tr key={k} style={{ ["--r" as string]: i }}><td><b>{P.ABILITY[k]}</b></td><td>{k}</td><td>{i < 4 ? "Common" : "Differentiating"}</td><td>{pick(dev[k], c => setDev(k, c), `Development course for ${P.ABILITY[k]}`)}</td></tr>)}</tbody>
      </table></div>}
  </Card>;
}

// ======================= trainee test (onboarding) =======================
type Item =
  | { k: "chk"; id: string; src: string[]; ent: string[] }
  | { k: "mcq"; id: string; q: string; rule?: string; opts: string[] }
  | { k: "likert"; id: string; items: string[] }
  | { k: "sjt"; id: string; q: string; opts: string[] };
type Part = { name: string; code: string; n: number; min: number; how: string; items: Item[] };
const FIELDS = ["Customer name", "Account no.", "Amount", "Date (BS)", "Branch code"];
const PARTS: Part[] = [
  { name: "Checking task", code: "CHK", n: 10, min: 6, how: "Compare the slip with the entered record and count how many fields differ.", items: [
    { k: "chk", id: "CHK-03", src: ["Binod Thapa Magar", "0098-7765-302", "NPR 32,750", "2083-08-15", "BRT-03"], ent: ["Binod Thapa Mager", "0098-7765-302", "NPR 32,570", "2083-08-15", "BRT-03"] },
    { k: "chk", id: "CHK-08", src: ["Kamala Poudel", "0066-1208-784", "NPR 73,200", "2083-08-18", "BRT-01"], ent: ["Kamala Paudel", "0066-1208-784", "NPR 73,200", "2083-08-19", "BRT-07"] }] },
  { name: "Numerical reasoning", code: "NUM", n: 14, min: 16, how: "Everyday banking arithmetic. You may use rough paper.", items: [
    { k: "mcq", id: "NUM-01", q: "A customer deposits NPR 250,000 at 9.2% per year simple interest for 6 months. How much interest is earned?", opts: ["NPR 2,300", "NPR 23,000", "NPR 5,750", "NPR 11,500"] },
    { k: "mcq", id: "NUM-07", q: "A loan of NPR 6,000,000 is secured by property valued at NPR 8,000,000. What is the loan-to-value ratio?", opts: ["25%", "60%", "133%", "75%"] }] },
  { name: "Vigilance cases", code: "VIG", n: 8, min: 10, how: "Short cases. Pick what matters most.", items: [
    { k: "mcq", id: "VIG-01", q: "A vegetable trader makes nine cash deposits of NPR 100,000 each into one account at three branches on the same day. The cash reporting threshold is NPR 1,000,000. What is the MOST important observation?", opts: ["The customer is a regular and well known to staff", "Cash deposits by traders are always unusual", "Nine deposits create extra paperwork for the branches", "The deposits look like one large amount split to stay under the reporting threshold"] },
    { k: "mcq", id: "VIG-07", q: "A caller says he is the sender of a remittance and asks for the beneficiary's secret key because “the beneficiary is ill and cannot come”. What is the correct response?", opts: ["Give half the key to be safe", "Ask him to call back later and give it then", "Refuse, advise that the beneficiary must collect with valid ID, and report the attempt", "Give the key since the sender knows the transaction"] }] },
  { name: "Procedure application", code: "PRC", n: 8, min: 8, how: "Each question gives you a rule. Apply it to the case.", items: [
    { k: "mcq", id: "PRC-01", rule: "Withdrawals above NPR 500,000 in total per customer per day need a supervisor's approval signature.", q: "A customer withdraws NPR 450,000 in the morning and asks for NPR 100,000 more in the afternoon from the same account. What do you do?", opts: ["Get the supervisor's approval before paying, since the total is NPR 550,000", "Refuse any further withdrawal", "Pay NPR 50,000 only", "Pay it, each withdrawal is under the limit"] },
    { k: "mcq", id: "PRC-02", rule: "To open an account, staff need an ID copy, a photo, and a proof of address dated within the last 3 months.", q: "The applicant has ID and photo, and a utility bill dated 5 months ago. What do you do?", opts: ["Open the account since the utility bill is a valid document type", "Open it with a note to your supervisor", "Open it and ask for a new bill later", "Do not open yet; ask for proof of address dated within 3 months"] }] },
  { name: "Communication clarity", code: "COM", n: 4, min: 4, how: "Choose the clearest, most useful message.", items: [
    { k: "mcq", id: "COM-02", q: "You must hand over a pending task to a colleague going on shift. Which note is best?", opts: ["Please finish the Gurung file.", "I did most of the Gurung work. See you tomorrow.", "Gurung loan file: the land valuation report is missing. I asked the customer to send it by Thursday. After it arrives, please send the file to the Credit Manager for review.", "Gurung file is pending, check my desk."] }] },
  { name: "Work style", code: "DEP · SVC · CMP", n: 34, min: 10, how: "How much does each statement describe you? There are no right or wrong answers.", items: [
    { k: "likert", id: "WS-1", items: ["I double-check my work before handing it over.", "I stay polite even when a customer is rude.", "I make more mistakes when I am rushed.", "I would refuse a request from a senior to skip a required control, and raise it."] }] },
  { name: "Situational judgment", code: "JDG", n: 8, min: 12, how: "Pick the MOST effective and the LEAST effective response.", items: [
    { k: "sjt", id: "SJT-01", q: "Three minutes before closing time, a long queue remains. An elderly customer asks you to help fill in a deposit slip.", opts: ["Help the customer fill the slip, then serve the next person in the queue", "Tell the customer you are closing and to come back tomorrow", "Ask a colleague to take over the queue and help the customer yourself", "Point to the sample slip on the wall and continue serving"] },
    { k: "sjt", id: "SJT-08", q: "A customer raises his voice because his ATM card has not arrived after three weeks.", opts: ["Raise your voice back", "Tell him it is not your department", "Listen calmly, apologise for the delay, check the status, and give him a clear next step", "Tell him to wait outside"] }] },
];
const sj = (a: unknown) => (a && typeof a === "object" && !Array.isArray(a) ? a : {}) as { most?: number; least?: number };
const LIKERT = ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"];
// one page per module; questions numbered across the whole test
const QS = PARTS.flatMap((p, pi) => p.items.map(it => ({ it, pi })));

type Ans = Record<string, number | number[] | { most?: number; least?: number }>;
type Val = Ans[string];
type Setter = (id: string, v: Val | ((old?: Val) => Val)) => void;
const isDone = (it: Item, a?: Val) => it.k === "likert" ? Array.isArray(a) && a.filter(x => x != null).length === it.items.length
  : it.k === "sjt" ? sj(a).most != null && sj(a).least != null : typeof a === "number";

function TestFlow({ onClose }: { onClose: () => void }) {
  const [pg, setPg] = useState(-1); // -1 welcome, 0..6 parts, 7 done
  const [ans, setAns] = useState<Ans>({}), [consent, setConsent] = useState(false), [confirm, setConfirm] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const set = useCallback<Setter>((id, v) => setAns(s => ({ ...s, [id]: typeof v === "function" ? v(s[id]) : v })), []);
  const testing = pg >= 0 && pg < PARTS.length;
  const ok = QS.map(q => isDone(q.it, ans[q.it.id])), done = ok.filter(Boolean).length;
  const base = QS.findIndex(q => q.pi === pg), items = testing ? PARTS[pg].items : [];
  const pageDone = ok.filter((x, i) => x && QS[i].pi === pg).length;

  const [jump, setJump] = useState<{ id?: string }>();
  const go = (p: number, id?: string) => { setPg(p); setJump({ id }); };
  // after the page renders: scroll to the picked question, or to the top of a new page
  useEffect(() => { if (jump) jump.id ? document.getElementById(`q-${jump.id}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }) : scroller.current?.scrollTo({ top: 0 }); }, [jump]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape" && !confirm) onClose(); };
    addEventListener("keydown", h); return () => removeEventListener("keydown", h);
  }, [confirm, onClose]);
  useEffect(() => { document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = ""; }; }, []);

  return createPortal(<div className="ps-test" data-mode={testing ? "test" : "card"} role="dialog" aria-modal="true" aria-label="Placement assessment">
    <header className="ps-t-top">
      <div className="logo"><span className="logo-mark">h</span><span className="lb">human edge<i>.</i></span></div>
      <span className="ps-t-tag">Placement assessment · Preview</span>
      {testing && <Timer key={pg} sec={PARTS[pg].min * 60} />}
      <button className="icon-btn" onClick={onClose} aria-label="Exit preview">{Ico.x()}</button>
    </header>
    {testing ? <div className="ps-t-body">
      <aside className="ps-t-rail" aria-label="Progress">
        <div className="ps-t-pg"><span>Progress</span><b>{done}/{QS.length}</b></div>
        <span className="ps-t-bar" data-full={done === QS.length || undefined}><i style={{ width: `${done / QS.length * 100}%` }} /></span>
        <small className="ps-t-left">{QS.length - done ? `${QS.length - done} question${QS.length - done > 1 ? "s" : ""} remaining` : "All questions answered"}</small>
        <span className="ps-t-rl">Questions</span>
        <div className="ps-t-grid">{QS.map((q, i) => <button key={q.it.id} data-s={ok[i] ? "done" : q.pi === pg ? "now" : undefined}
          aria-label={`Question ${i + 1}, ${ok[i] ? "answered" : "not answered"}`} onClick={() => go(q.pi, q.it.id)}>{i + 1}</button>)}</div>
        <ul className="ps-t-key"><li data-s="now">Current module</li><li data-s="done">Answered</li><li>Not answered</li></ul>
      </aside>
      <main className="ps-t-main">
        <div className="ps-t-sub"><b>Module {pg + 1} of {PARTS.length}</b><span>{PARTS[pg].name} · {PARTS[pg].n} questions · {PARTS[pg].min} min</span><em>{pageDone}/{items.length} sample questions answered</em></div>
        <div className="ps-t-scroll" ref={scroller}>
          <p className="ps-t-how">{PARTS[pg].how}</p>
          <div className="ps-t-qs" key={pg}>{items.map((it, j) => <Question key={it.id} n={base + j + 1} j={j} item={it} a={ans[it.id]} set={set} />)}</div>
        </div>
        <footer className="ps-t-foot">
          <div className="ps-t-dots">{PARTS.map((p, i) => <button key={p.code} aria-label={`Module ${i + 1}, ${p.name}`} aria-current={i === pg || undefined}
            data-done={QS.every((q, k) => q.pi !== i || ok[k]) || undefined} onClick={() => go(i)} />)}</div>
          {pg > 0 && <button className="btn-ghost" onClick={() => go(pg - 1)}>{Ico.back()}Previous</button>}
          {pg < PARTS.length - 1 ? <button className="btn-primary" onClick={() => go(pg + 1)}>Next{Ico.arrow()}</button>
            : <button className="btn-primary" onClick={() => setConfirm(true)}>Submit test{Ico.arrow()}</button>}
        </footer>
      </main>
      <Proctor />
    </div> : <div className="ps-t-solo">
      <div className="ps-t-card">
        {pg < 0 ? <><Welcome consent={consent} setConsent={setConsent} />
          <div className="ps-t-go"><button className="btn-primary" disabled={!consent} onClick={() => go(0)}>Start assessment{Ico.arrow()}</button></div></>
          : <Done onClose={onClose} />}
      </div>
    </div>}
    {confirm && <Overlay title="Submit the test?" xClose onClose={() => setConfirm(false)}>
      <p className="ps-t-conf">{QS.length - done ? `${QS.length - done} question${QS.length - done > 1 ? "s are" : " is"} still not answered.` : "You've answered every question."} You can't change your answers after you submit.</p>
      <div className="modal-actions">
        <button className="btn-ghost" onClick={() => { setConfirm(false); const k = ok.indexOf(false); if (k >= 0) go(QS[k].pi, QS[k].it.id); }}>Review answers</button>
        <button className="btn-primary" onClick={() => { setConfirm(false); setPg(PARTS.length); }}>Submit test</button>
      </div>
    </Overlay>}
  </div>, document.body);
}

// own component so the countdown re-renders only itself, not the questions
function Timer({ sec }: { sec: number }) {
  const [left, setLeft] = useState(sec);
  useEffect(() => { const id = setInterval(() => setLeft(l => Math.max(0, l - 1)), 1000); return () => clearInterval(id); }, []);
  return <span className="ps-t-time nosplit" data-low={left < 60 || undefined} role="timer" aria-label="Time left in this part">{Ico.clock()}{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>;
}

// camera preview and live checks (camera + window focus are real; face/room checks are mocked)
function Proctor() {
  const v = useRef<HTMLVideoElement>(null);
  const [cam, setCam] = useState<"wait" | "on" | "off">("wait"), [focus, setFocus] = useState(true);
  useEffect(() => {
    let s: MediaStream | undefined, dead = false;
    const md = navigator.mediaDevices;
    if (!md?.getUserMedia) setCam("off");
    else md.getUserMedia({ video: { width: 640, height: 480 }, audio: false })
      .then(m => { if (dead) return m.getTracks().forEach(t => t.stop()); s = m; if (v.current) v.current.srcObject = m; setCam("on"); })
      .catch(() => !dead && setCam("off"));
    const f = () => setFocus(!document.hidden && document.hasFocus());
    addEventListener("blur", f); addEventListener("focus", f); document.addEventListener("visibilitychange", f);
    return () => { dead = true; s?.getTracks().forEach(t => t.stop()); removeEventListener("blur", f); removeEventListener("focus", f); document.removeEventListener("visibilitychange", f); };
  }, []);
  const C: ["ok" | "warn" | "wait", string, string][] = [
    cam === "on" ? ["ok", "Face in frame", "One person, looking at the screen."] : cam === "off" ? ["warn", "Camera is off", "Allow camera access to continue the test."] : ["wait", "Starting camera", "Allow access when your browser asks."],
    cam === "on" ? ["ok", "Room clear", "No phones or other people in view."] : ["wait", "Room check", "Starts when the camera is on."],
    focus ? ["ok", "Test window in focus", "Keep this window open until you submit."] : ["warn", "You left the test window", "Switching tabs or apps is logged for HR."],
  ];
  const alerts = C.filter(c => c[0] === "warn").length;
  return <aside className="ps-t-side" aria-label="Monitoring">
    <div className="ps-cam" data-on={cam === "on" || undefined}>
      <video ref={v} autoPlay muted playsInline aria-label="Your camera" />
      {cam !== "on" && <span className="ps-cam-off">{Ico.cam()}{cam === "off" ? "Camera off" : "Starting camera…"}</span>}
      {cam === "on" && <span className="ps-cam-tag live"><i />Live</span>}
      <span className="ps-cam-tag who">{Ico.user()}Kriti Joshi</span>
    </div>
    <section className="ps-mon" aria-live="polite">
      <header>{Ico.shield()}Monitoring<em data-alert={alerts || undefined}>{alerts ? `${alerts} alert${alerts > 1 ? "s" : ""}` : "All clear"}</em></header>
      <ul>{C.map(([s, t, d]) => <li key={t} data-s={s}><i>{s === "ok" ? Ico.check(12) : s === "warn" ? Ico.bang() : null}</i><span><b>{t}</b><small>{d}</small></span></li>)}</ul>
    </section>
  </aside>;
}

function Welcome({ consent, setConsent }: { consent: boolean; setConsent: (c: boolean) => void }) {
  return <div className="ps-t-wel">
    <Orb size={64} />
    <span className="ps-t-eyebrow">Welcome to the bank, Kriti</span>
    <h2><Txt text="Let's find where you'll do your best work" /></h2>
    <p>This assessment takes about 66 minutes across 7 modules. It looks at how you check details, work with numbers, spot risks, follow procedures and deal with people. Your results help HR decide your placement and build your learning path, alongside how you do in your rotations.</p>
    <div className="ps-t-facts"><span>{Ico.layers()}<b>7 modules</b>Take a break between modules</span><span>{Ico.clock()}<b>About 66 minutes</b>Each module has its own timer</span><span>{Ico.shield()}<b>Some parts have no right answer</b>Answer honestly</span></div>
    <p className="ps-t-priv">{Ico.shield()}<span><b>Privacy notice.</b> Your results are visible only to authorised HR placement panel members, and every view is logged. You won't see scores or rankings; you'll see your learning path once you're placed.</span></p>
    <fieldset className="ps-t-consent"><legend>Before you start</legend>
      <label><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /><span className="ps-cb">{Ico.check(12)}</span>I have read the notice and consent to take the placement assessment.</label>
    </fieldset>
  </div>;
}

// memo + stable setter: picking an option re-renders only its own card
const Question = memo(function Question({ n, j, item, a, set }: { n: number; j: number; item: Item; a?: Val; set: Setter }) {
  const put = (x: Val | ((old?: Val) => Val)) => set(item.id, x), id = `q-${item.id}-t`;
  const opts = (o: string[]) => <div className="ps-opts" role="radiogroup" aria-labelledby={id}>{o.map((x, i) =>
    <button key={i} role="radio" aria-checked={a === i} className="ps-opt" onClick={() => put(i)}><i />{x}</button>)}</div>;
  const m = sj(a), lk = (Array.isArray(a) ? a : []) as number[];
  const title = item.k === "chk" ? "How many fields differ between the source slip and the entered record?" : item.k === "likert" ? "How much does each statement describe you?" : item.q;
  return <section className="ps-q" id={`q-${item.id}`} data-ok={isDone(item, a) || undefined} style={{ ["--i" as string]: j }}>
    <header><span className="ps-q-n">{isDone(item, a) ? Ico.check(14) : n}</span><h3 id={id}>{title}</h3></header>
    {item.k === "chk" && <><div className="ps-chk"><span />{FIELDS.map(f => <b key={f}>{f}</b>)}
      <em>Source slip</em>{item.src.map((v, i) => <span key={i}>{v}</span>)}
      <em>Entered</em>{item.ent.map((v, i) => <span key={i}>{v}</span>)}</div>{opts(["0", "1", "2", "3"])}</>}
    {item.k === "mcq" && <>{item.rule && <div className="ps-rule"><b>Rule</b>{item.rule}</div>}{opts(item.opts)}</>}
    {item.k === "likert" && <div className="ps-lk">{item.items.map((s, i) => <div key={s} className="ps-lk-r"><p>{s}</p>
      <div className="ps-lk-s" role="radiogroup" aria-label={s}>{LIKERT.map((l, k) => <button key={l} role="radio" aria-checked={lk[i] === k} title={l}
        onClick={() => put(o => { const x = [...(Array.isArray(o) ? o : [])]; x[i] = k; return x; })}><i />{k === 0 || k === 4 ? <small>{l}</small> : null}</button>)}</div></div>)}</div>}
    {item.k === "sjt" && <div className="ps-sjt" aria-label="Mark one most and one least effective">{item.opts.map((o, i) =>
      <div key={o} className={`ps-sj${m.most === i ? " most" : ""}${m.least === i ? " least" : ""}`}><span>{o}</span>
        <span className="ps-sj-b"><button aria-pressed={m.most === i} onClick={() => put(x => { const y = sj(x); return { most: i, least: y.least === i ? undefined : y.least }; })}>Most</button>
          <button aria-pressed={m.least === i} onClick={() => put(x => { const y = sj(x); return { least: i, most: y.most === i ? undefined : y.most }; })}>Least</button></span>
      </div>)}</div>}
  </section>;
});

function Done({ onClose }: { onClose: () => void }) {
  const N = [["Today", "Your answers go to HR, securely"], ["Next 2 weeks", "Rotation in two or three departments"], ["Placement panel", "HR decides your first department"], ["Then", "Your learning path appears in My Learning"]];
  return <div className="ps-t-done">
    <span className="ps-t-ok">{Ico.check(34)}<i /><i /><i /><i /><i /><i /><i /><i /></span>
    <h2><Txt text="All done, Kriti" /></h2>
    <p>Thank you. Your answers are saved. There's nothing else to do today.</p>
    <ol className="ps-t-next">{N.map(([a, b], i) => <li key={a} style={{ ["--i" as string]: i }}><b>{a}</b><span>{b}</span></li>)}</ol>
    <button className="btn-primary" onClick={onClose}>Back to dashboard</button>
  </div>;
}
