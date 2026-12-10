// Psychometric Assessment for management trainees (HR Admin, one organization). BRD "Placement Fit Calculation".
//   Placement round  batch status, open positions per department (HR enters), trainee list with live top suggestion
//   Trainee report   overall strength, AI read-out, top three with reasons and close-call flag, ability profile,
//                    all departments, readiness, learning path, HR decision (guidance only, never automatic)
//   Settings         thresholds, placeholder norms and department weights, every change logged
//   Trainee test     "Preview trainee test": the onboarding test as the trainee sees it (sample items per part)
// Fit logic and mock data: analytics/psy.ts (tested against the workbook's DEMO rows).
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Put } from "./main";
import { Card, CountUp, DataTable, Info, Overlay, Seg, toast, Txt, type Async, type Col } from "./ui";
import { Gauge } from "./sections";
import { Orb } from "./bt";
import { burst } from "./burst";
import * as P from "./analytics/psy";
import type { Dept, Settings, Trainee } from "./analytics/psy";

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
};

const ready = <T,>(data: T): Async<T> => ({ status: "ready", data, retry: () => {} });
const sgn = (v: number, d = 2) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(d)}`;
const initials = (n: string) => n.split(" ").map(w => w[0]).slice(0, 2).join("");
const date = (s: string) => new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const ST_CHIP: Record<P.Status, string> = { Placed: "success", "Awaiting decision": "ps-chip-blue", Testing: "warn", "Not started": "outline" };

type Log = { at: Date; what: string; from: string; to: string };

// ======================= page =======================
export function PsyPage({ qs, put }: { qs: URLSearchParams; put: Put }) {
  const [trainees, setTrainees] = useState(P.TRAINEES);
  const [vac, setVac] = useState(P.VACANCIES0);
  const [s, setS] = useState<Settings>(P.SETTINGS0);
  const [depts, setDepts] = useState<Dept[]>(P.DEPTS);
  const [log, setLog] = useState<Log[]>([]);
  const [testing, setTesting] = useState(false);
  const tab = qs.get("tab") ?? "round", id = qs.get("t");

  const n = useMemo(() => P.norms(trainees, s), [trainees, s]);
  const res = useMemo(() => new Map(trainees.flatMap(t => t.scores ? [[t.id, P.result(t.scores, n, vac, s, depts)] as const] : [])), [trainees, n, vac, s, depts]);
  const note = (what: string, from: string, to: string) => setLog(l => [{ at: new Date(), what, from, to }, ...l]);
  const t = trainees.find(x => x.id === id);

  return <div className="ps-page">
    {t && t.scores ? <Report key={t.id} t={t} r={res.get(t.id)!} n={n} s={s} depts={depts} vac={vac} back={() => put({ t: "" }, true)}
      decide={(dept, nt) => { setTrainees(ts => ts.map(x => x.id === t.id ? { ...x, placed: dept, note: nt } : x)); toast(`${t.name} placed in ${dept}`); }} /> : <>
      <div className="page-head">
        <div><h1><Txt text="Psychometric Assessment" /></h1><p><Txt text="Placement fit for management trainees · Batch 2083-A" delay={200} /></p></div>
        <div className="head-actions">
          <button className="btn-primary" data-burst onClick={e => burst(e.currentTarget, e).then(() => setTesting(true))}>{Ico.play()}Preview trainee test</button>
        </div>
      </div>
      <div className="tabs" role="tablist" aria-label="Psychometric views">
        {([["round", "Placement round", Ico.users], ["settings", "Settings and weights", Ico.gear]] as const).map(([k, l, I]) =>
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => put({ tab: k === "round" ? "" : k })}><I />{l}</button>)}
      </div>
      {tab === "settings" ? <SettingsTab s={s} setS={(k, v) => { note(SET_LABEL[k][0], fmtSet(k, s[k]), fmtSet(k, v)); setS(x => ({ ...x, [k]: v })); }}
        depts={depts} setW={(d, k, w) => { note(`${depts[d].name} weight for ${P.ABILITY[P.DIFF[k]]}`, String(depts[d].w[k]), String(w)); setDepts(ds => ds.map((x, i) => i === d ? { ...x, w: x.w.map((y, j) => j === k ? w : y) } : x)); }}
        log={log} n={n} />
        : <Round trainees={trainees} res={res} vac={vac} setVac={(i, v) => { note(`Open positions, ${depts[i].name}`, String(vac[i]), String(v)); setVac(a => a.map((x, j) => j === i ? v : x)); }}
          depts={depts} n={n} s={s} open={x => put({ t: x }, true)} />}
    </>}
    {testing && <TestFlow onClose={() => setTesting(false)} />}
  </div>;
}

// ======================= placement round =======================
function Round({ trainees, res, vac, setVac, depts, n, s, open }: { trainees: Trainee[]; res: Map<string, P.Result>; vac: number[]; setVac: (i: number, v: number) => void; depts: Dept[]; n: ReturnType<typeof P.norms>; s: Settings; open: (id: string) => void }) {
  const st = trainees.map(P.status), count = (x: P.Status) => st.filter(y => y === x).length;
  const flagged = trainees.filter(t => res.get(t.id)?.readiness.some(r => !r.met)).length;
  const tested = trainees.filter(t => t.scores).length;
  const KPI: [string, number, ReactNode, string, string, ReactNode][] = [
    ["Tested", tested, <small>of {trainees.length}</small>, `${trainees.length - tested} still to finish the test`, "var(--primary-500)", <Ico.users />],
    ["Awaiting decision", count("Awaiting decision"), null, "Results ready for the panel", "var(--c-violet)", <Ico.clock />],
    ["Placed", count("Placed"), <small>of {tested}</small>, "Decision recorded by HR", "var(--st-done)", Ico.check()],
    ["Readiness flags", flagged, <small>trainees</small>, `A common score below ${s.threshold}%`, "var(--st-warn)", <Ico.flag />],
  ];
  type Row = Trainee & { st: P.Status; r?: P.Result };
  const rows: Row[] = trainees.map((t, i) => ({ ...t, st: st[i], r: res.get(t.id) }));
  const cols: Col<Row>[] = [
    { h: "Trainee", v: r => r.name, sort: true, cell: r => <span className="ps-who"><span className="ps-av" style={{ ["--h" as string]: hue(r.id) }}>{initials(r.name)}</span><span><b>{r.name}</b><small>{r.id} · {r.degree}</small></span></span> },
    { h: "Status", v: r => r.st, sort: true, cell: r => <span className={`chip ${ST_CHIP[r.st]}`}>{r.st === "Testing" ? `Testing · part ${r.part} of 7` : r.st}</span> },
    { h: "Top suggestion", v: r => r.placed ?? r.r?.top[0]?.dept ?? "", cell: r => r.r ? <span className="ps-sug" key={`${r.r.top[0]?.dept}${r.placed}`}>{r.placed ? <>{Ico.check(14)}{r.placed}</> : r.r.top[0] ? <><span title={r.r.top[0].dept}>{short(r.r.top[0].dept)}</span><em>{sgn(r.r.top[0].fit)}</em>{r.r.top[0].close && <span className="chip warn">Close call</span>}</> : <span className="muted">No available department</span>}</span> : <span className="muted">After the test</span> },
    { h: "Overall strength", v: r => r.r?.overall ?? -9, sort: true, cell: r => r.r ? <Diverge v={r.r.overall} max={2} small /> : <span className="muted">—</span> },
    { h: "Readiness", v: r => r.r ? r.r.readiness.filter(x => !x.met).length : -1, sort: true, cell: r => { if (!r.r) return <span className="muted">—</span>; const k = r.r.readiness.filter(x => !x.met).length; return k ? <span className="ps-flag">{Ico.flag()}{k} below {s.threshold}%</span> : <span className="ps-met">{Ico.check(14)}All met</span>; } },
  ];
  return <>
    <div className="grid">
      {KPI.map(([l, v, small, sub, c, icon], i) => <div className="c3" key={l}><div className="kpi" style={{ ["--i" as string]: i, ["--c" as string]: c }}>
        <div className="kpi-top"><span className="kpi-icon">{icon}</span><span className="ps-kl">{l}</span></div>
        <div className="kpi-value"><CountUp value={v} />{small}</div>
        {i === 0 ? <Pipeline st={st} /> : <span className="ps-ks">{sub}</span>}
      </div></div>)}
    </div>
    <div className="grid">
      <Card className="c8" i={1} q={ready(rows)} title="Trainees" sub={n.batch ? `Compared with the batch (${n.n} tested)` : `Placeholder norms in use: ${n.n} tested, batch figures start at ${s.minBatch}`}
        info="Click a trainee to see their report. Suggestions update as soon as open positions or settings change.">
        {rows => <DataTable rows={rows} cols={cols} label="Trainees" size={8} onRow={r => r.scores ? open(r.id) : toast(`${r.name} hasn't finished the test yet`)} />}</Card>
      <Card className="c4" i={2} q={ready(depts)} title="Open positions" sub="This placement round. A department with 0 is left out of the ranking.">
        {ds => <div className="ps-vac">
          {ds.map((d, i) => <div key={d.name} className={`ps-vac-r${vac[i] ? "" : " off"}`} style={{ ["--i" as string]: i }}>
            <span className="ps-vac-n">{d.name}{!vac[i] && <small>Skipped in ranking</small>}</span>
            <Stepper v={vac[i]} min={0} max={9} label={`Open positions, ${d.name}`} set={v => setVac(i, v)} />
          </div>)}
          <div className="ps-vac-t"><span>Total open</span><b><CountUp value={vac.reduce((a, b) => a + b, 0)} ms={600} /></b></div>
        </div>}</Card>
    </div>
  </>;
}

const hue = (id: string) => (parseInt(id.slice(-2), 10) * 47) % 360;

/** Batch pipeline: one dot per trainee, coloured by status. */
function Pipeline({ st }: { st: P.Status[] }) {
  const order: P.Status[] = ["Placed", "Awaiting decision", "Testing", "Not started"];
  return <span className="ps-pipe" aria-label={order.map(o => `${st.filter(x => x === o).length} ${o.toLowerCase()}`).join(", ")}>
    {[...st].sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((x, i) => <i key={i} data-s={x} style={{ ["--i" as string]: i }} title={x} />)}
  </span>;
}

function Stepper({ v, min, max, step = 1, set, label, fmt = String }: { v: number; min: number; max: number; step?: number; set: (v: number) => void; label: string; fmt?: (v: number) => string }) {
  const go = (d: number) => set(Math.round(Math.min(max, Math.max(min, v + d)) * 100) / 100);
  return <span className="ps-step" role="group" aria-label={label}>
    <button type="button" aria-label="Decrease" disabled={v <= min} onClick={() => go(-step)}>{Ico.minus()}</button>
    <b key={v} aria-live="polite">{fmt(v)}</b>
    <button type="button" aria-label="Increase" disabled={v >= max} onClick={() => go(step)}>{Ico.plus()}</button>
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

// ======================= trainee report =======================
function Report({ t, r, n, s, depts, vac, back, decide }: { t: Trainee; r: P.Result; n: ReturnType<typeof P.norms>; s: Settings; depts: Dept[]; vac: number[]; back: () => void; decide: (dept: string, note: string) => void }) {
  const [hl, setHl] = useState(r.top[0]?.i ?? 5);
  const [deciding, setDeciding] = useState(false);
  const first = t.name.split(" ")[0];
  const pathDept = depts.find(d => d.name === t.placed) ?? depts[r.top[0]?.i ?? 0];
  const sorted = [...r.fits].sort((a, b) => b.fit - a.fit);
  const max = Math.max(1, ...r.fits.map(f => Math.abs(f.fit)));

  return <>
    <div className="page-head ps-head">
      <div className="ps-id">
        <button className="icon-btn" onClick={back} aria-label="Back to all trainees">{Ico.back()}</button>
        <span className="ps-av lg" style={{ ["--h" as string]: hue(t.id) }}>{initials(t.name)}</span>
        <div><h1><Txt text={t.name} /></h1>
          <p className="ps-meta"><span>{t.id}</span><span>{t.degree}</span><span>Tested {date(t.tested!)}</span><span className={`chip ${ST_CHIP[P.status(t)]}`}>{t.placed ? `Placed · ${t.placed}` : "Awaiting decision"}</span></p></div>
      </div>
      <div className="head-actions">
        <span className="ps-guide">{Ico.shield()}Guidance for a placement panel, not a decision</span>
        <button className="btn-primary" data-burst onClick={e => burst(e.currentTarget, e).then(() => setDeciding(true))}>{t.placed ? "Change decision" : "Record decision"}</button>
      </div>
    </div>

    <div className="grid">
      <Card className="c4" i={0} q={ready(r)} title="Overall strength" info="The plain average of the five ability z-scores. Shows how strong the trainee is against the batch, separately from which department suits them."
        sub={n.batch ? `Against the batch of ${n.n}` : "Against placeholder norms (65 ± 12)"}>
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
            <span><Ico.layers />{r.top[0]?.close ? <>Close call with <b>{r.top[1]?.dept}</b></> : <>Clear lead</>}</span>
            <span><Ico.flag />{((k: number) => `${k || "No"} readiness flag${k === 1 ? "" : "s"}`)(r.readiness.filter(x => !x.met).length)}</span>
          </div>
        </>}</Card>
    </div>

    <Card className="ps-top" i={2} q={ready(r)} title="Top three suggested departments" sub={`Only departments with open positions are ranked. Hover a suggestion to see what drives it.`}>
      {r => r.top.length ? <div className="ps-podium" onMouseLeave={() => setHl(r.top[0].i)}>
        {r.top.map((f, k) => <div key={f.dept} className="ps-pod-wrap">
          <button type="button" className={`ps-pod${hl === f.i ? " on" : ""}`} style={{ ["--i" as string]: k }} onMouseEnter={() => setHl(f.i)} onFocus={() => setHl(f.i)} onClick={() => setHl(f.i)}>
            <span className="ps-rank-r"><span className="ps-rank">0{k + 1}</span>
              {k > 0 && <span className={`ps-gap${r.top[k - 1].close ? " close" : ""}`} title={`Fit gap to suggestion ${k}`}>{r.top[k - 1].close ? "Close call" : "Clear"}<small>{r.top[k - 1].gap!.toFixed(2)} behind</small></span>}</span>
            <span className="ps-pod-n">{f.dept}{t.placed === f.dept && <span className="chip success">Placed</span>}</span>
            <span className="ps-fit"><CountUp value={f.fit} format={v => sgn(v)} ms={1200} /><small>fit</small></span>
            <span className="ps-meter"><i style={{ width: `${Math.max(4, (f.fit + max) / (2 * max) * 100)}%` }} /></span>
            <span className="ps-why"><b>Strongest match</b>{f.strong}</span>
            <span className="ps-why gap"><b>Main gap</b>{f.weak || "No notable gap"}</span>
          </button>
        </div>)}
      </div> : <div className="state"><strong>No available department</strong><span>Every department has 0 open positions this round.</span></div>}
    </Card>

    <div className="grid">
      <Card className="c7" i={3} q={ready(r)} title="Ability profile" info="Each bar is how far the trainee sits from the batch average, in standard deviations. Dots are how much the selected department needs that ability (0 to 3)."
        sub="Differentiating abilities rank the departments"
        tools={<Seg label="Department weights" value={String(hl)} onChange={v => setHl(+v)} options={(r.top.length ? r.top : r.fits.slice(0, 3)).map(f => [String(f.i), short(f.dept)] as [string, string])} />}>
        {r => <div className="ps-prof">
          <div className="ps-prof-h"><span>Ability</span><span>Score</span><span className="ps-axis"><i>below</i>batch average<i>above</i></span><span>{short(depts[hl].name)} weight</span><span>Adds</span></div>
          {P.DIFF.map((k, j) => { const w = depts[hl].w[j], c = r.fits[hl].c[j]; return <div key={k} className={`ps-prof-r${w ? "" : " dim"}`} style={{ ["--i" as string]: j }}>
            <span className="ps-ab"><b>{P.ABILITY[k]}</b><small>{k}</small></span>
            <span className="ps-sc">{t.scores![4 + j]}%</span>
            <Diverge v={r.z[4 + j]} />
            <span className="ps-pips" aria-label={`Weight ${w} of 3`}>{[1, 2, 3].map(p => <i key={`${hl}${p}`} className={p <= w ? "on" : ""} style={{ ["--p" as string]: p }} />)}</span>
            <span className={`ps-c ${c > 0.005 ? "pos" : c < -0.005 ? "neg" : ""}`} key={`${hl}${j}`}>{w ? sgn(c) : "—"}</span>
          </div>; })}
          <p className="ps-sum">{depts[hl].name} fit = sum of “Adds” = <b>{sgn(r.fits[hl].fit)}</b></p>
        </div>}</Card>
      <Card className="c5" i={4} q={ready(sorted)} title="All departments" sub="Ranked by fit for this trainee">
        {fs => <ol className="ps-all">{fs.map((f, k) => <li key={f.dept} className={`${f.open ? "" : "shut"}${hl === f.i ? " on" : ""}`} style={{ ["--i" as string]: k }} onMouseEnter={() => f.open && setHl(f.i)}>
          <span className="ps-all-n">{f.rank ? <em>{f.rank}</em> : <em className="x">–</em>}{f.dept}</span>
          <Diverge v={f.fit} max={max} small c={f.open ? undefined : "var(--neutral-300)"} />
          {!f.open && <span className="chip outline">No vacancy</span>}
        </li>)}</ol>}</Card>
    </div>

    <div className="grid">
      <Card className="c5" i={5} q={ready(r)} title="Readiness" info={`Common abilities every department needs. They don't change the ranking. A score below ${s.threshold}% is a development area.`} sub="Common abilities, not used for ranking">
        {r => <div className="ps-ready">{r.readiness.map((x, i) => <div key={x.code} className={`ps-rd${x.met ? "" : " low"}`} style={{ ["--i" as string]: i }}>
          <span className="ps-rd-h"><b>{P.ABILITY[x.code]}</b>{x.met ? <span className="ps-met">{Ico.check(14)}Met</span> : <span className="ps-flag">{Ico.flag()}Development area</span>}</span>
          <span className="ps-rd-t"><i style={{ width: `${x.score}%` }} /><u style={{ left: `${s.threshold}%` }} title={`Threshold ${s.threshold}%`} /></span>
          <span className="ps-rd-v">{x.score}%</span>
        </div>)}
          <p className="muted ps-thr"><u />{`Readiness threshold ${s.threshold}%`}</p></div>}</Card>
      <Card className="c7" i={6} q={ready(pathDept)} title={<Txt text={`Learning path · ${pathDept.name}`} />}
        sub={t.placed ? "For the department HR placed this trainee in" : "Draft from the first suggestion. Final once HR records the decision."}>
        {d => <Path t={t} r={r} d={d} s={s} first={first} />}</Card>
    </div>

    {deciding && <Decide t={t} r={r} depts={depts} vac={vac} onClose={() => setDeciding(false)} save={(d, nt) => { decide(d, nt); setDeciding(false); }} />}
  </>;
}

const short = (d: string) => ({ "Admin and General Service": "Admin & GS", "Operation inCharge": "Operations", "Credit Officer": "Credit" } as Record<string, string>)[d] ?? d;
const band = (o: number) => o >= .75 ? "Well above the batch" : o >= .25 ? "Above the batch" : o > -.25 ? "In line with the batch" : o > -.75 ? "Below the batch" : "Well below the batch";

function summary(t: Trainee, r: P.Result, s: Settings) {
  const f = t.name.split(" ")[0], dz = r.z.slice(4);
  const by = P.DIFF.map((k, j) => ({ k, z: dz[j] })).sort((a, b) => b.z - a.z), lo = by[by.length - 1];
  const nm = (k: P.Code) => P.ABILITY[k].toLowerCase();
  const [a, b] = r.top, low = r.readiness.filter(x => !x.met);
  return [
    `${f} is ${band(r.overall).toLowerCase().replace("in line with", "in line with")} overall (${sgn(r.overall)} SD).`,
    `Strongest in ${nm(by[0].k)} and ${nm(by[1].k)}${a ? `, which is why ${a.dept}${b ? ` and ${b.dept}` : ""} rank highest` : ""}.`,
    a && b ? a.close ? `${a.dept} and ${b.dept} are a close call (${a.gap!.toFixed(2)} apart), so rotation feedback should settle it.` : `${a.dept} is a clear first choice, ${a.gap!.toFixed(2)} ahead of ${b.dept}.` : "",
    lo.z < -.25 ? `${P.ABILITY[lo.k]} is the main gap (${sgn(lo.z, 1)} SD).` : "",
    low.length ? `${low.length} readiness score${low.length > 1 ? "s" : ""} below ${s.threshold}%: ${low.map(x => nm(x.code)).join(", ")}. These go on the learning path.` : "All four readiness scores are met.",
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

function Path({ t, r, d, s, first }: { t: Trainee; r: P.Result; d: Dept; s: Settings; first: string }) {
  const dev = P.devAreas(t.scores!, r.z, d, s), tr = P.TRAINING[d.name] ?? [], tp = P.TOPICS[d.name] ?? [];
  const [more, setMore] = useState<Record<string, boolean>>({});
  const list = (k: string, xs: string[], cap = 4) => <>
    <ul>{(more[k] ? xs : xs.slice(0, cap)).map((x, i) => <li key={x} style={{ ["--i" as string]: i }}>{x}</li>)}</ul>
    {xs.length > cap && <button className="btn-text" onClick={() => setMore(m => ({ ...m, [k]: !m[k] }))}>{more[k] ? "Show less" : `+${xs.length - cap} more`}</button>}
  </>;
  return <ol className="ps-path" key={d.name}>
    <li style={{ ["--i" as string]: 0 }}><span className="ps-node">1</span><div>
      <h5>Development areas <span className="chip neutral">{dev.length}</span></h5>
      {dev.length ? <ul className="ps-dev">{dev.map(x => <li key={x.code}><b>{P.DEV_COURSE[x.code]}</b><small>{P.ABILITY[x.code]}: {x.why}</small></li>)}</ul>
        : <p className="muted">None. {first} meets every readiness score and has no weak ability that {d.name} relies on.</p>}
    </div></li>
    <li style={{ ["--i" as string]: 1 }}><span className="ps-node">2</span><div>
      <h5>Required training <span className="chip neutral">{tr.length}</span></h5>{list("tr", tr)}</div></li>
    <li style={{ ["--i" as string]: 2 }}><span className="ps-node">3</span><div>
      <h5>Knowledge topics <span className="chip neutral">{tp.length}</span></h5>{list("tp", tp, 3)}
      <p className="muted">Checked by a separate knowledge diagnostic (30 to 40 min) once the department is known.</p></div></li>
  </ol>;
}

function Decide({ t, r, depts, vac, onClose, save }: { t: Trainee; r: P.Result; depts: Dept[]; vac: number[]; onClose: () => void; save: (d: string, note: string) => void }) {
  const ai = r.top[0]?.dept;
  const [d, setD] = useState(t.placed ?? ai ?? ""), [note, setNote] = useState(t.note ?? "");
  return <Overlay title="Record placement decision" onClose={onClose} xClose>
    <div className="ps-dec">
      <p className="muted">The suggestions are guidance only. Choose the department the panel agreed on for <b>{t.name}</b>.</p>
      <div className="bt-chips" role="radiogroup" aria-label="Department">
        {depts.map((x, i) => { const f = r.fits[i]; return <button key={x.name} role="radio" aria-checked={d === x.name} className="bt-chip" style={{ ["--i" as string]: i }} disabled={!vac[i] && t.placed !== x.name} onClick={() => setD(x.name)}>
          {x.name === ai && <span className="bt-chip-ai" title="First suggestion">{Ico.spark(12)}</span>}{x.name}<small>{sgn(f.fit)}</small></button>; })}
      </div>
      {d && d !== ai && <p className="ps-dec-w">{Ico.info()}Not the first suggestion. Add a note on why, for the validation log.</p>}
      <label className="bt-lab" htmlFor="ps-note">Note <span className="muted">(optional)</span></label>
      <textarea id="ps-note" className="bt-in bt-area" placeholder="Panel discussion, rotation feedback…" value={note} onChange={e => setNote(e.target.value)} />
      <div className="modal-actions"><button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={!d} data-burst onClick={e => burst(e.currentTarget, e).then(() => save(d, note))}>Confirm placement</button></div>
    </div>
  </Overlay>;
}

// ======================= settings =======================
type SK = keyof Settings;
const SET_LABEL: Record<SK, [string, string, number, number, number]> = {
  threshold: ["Readiness threshold", "Below this, a common score is a development area", 40, 90, 5],
  margin: ["Close-call margin", "A smaller gap between two suggestions shows “Close call”", 0, 1, .05],
  cutoff: ["Development cutoff", "A department-relevant ability at or below this z-score is flagged", -2, 0, .1],
  minWeight: ["Minimum weight for a flag", "Only abilities this important to the department are flagged", 1, 3, 1],
  minBatch: ["Minimum batch size", "From this many tested trainees, batch figures replace the placeholders", 2, 30, 1],
  mean: ["Placeholder norm average", "Used until the batch is big enough", 40, 90, 1],
  sd: ["Placeholder norm SD", "Used until the batch is big enough", 4, 25, 1],
};
const WHO: Record<SK, string> = { threshold: "Standard-setting panel", margin: "Psychometrician", cutoff: "Standard-setting panel", minWeight: "HR and SMEs", minBatch: "Psychometrician", mean: "SME panel", sd: "SME panel" };
const fmtSet = (k: SK, v: number) => k === "threshold" ? `${v}%` : k === "margin" ? v.toFixed(2) : k === "cutoff" ? sgn(v, 1) : String(v);

function SettingsTab({ s, setS, depts, setW, log, n }: { s: Settings; setS: (k: SK, v: number) => void; depts: Dept[]; setW: (d: number, k: number, w: number) => void; log: Log[]; n: ReturnType<typeof P.norms> }) {
  return <>
    <div className="grid">
      <Card className="c5" i={0} q={ready(s)} title="Thresholds and norms" sub="Drafts until the named group confirms them. Changes recalculate every trainee.">
        {s => <div className="ps-set">{(Object.keys(SET_LABEL) as SK[]).map((k, i) => { const [l, h, lo, hi, st] = SET_LABEL[k]; return <div key={k} className="ps-set-r" style={{ ["--i" as string]: i }}>
          <div><b>{l}</b><small>{h}</small><span className="ps-own">{WHO[k]}{s[k] === P.SETTINGS0[k] && <span className="chip neutral">Draft</span>}</span></div>
          <Stepper v={s[k]} min={lo} max={hi} step={st} label={l} set={v => setS(k, v)} fmt={v => fmtSet(k, v)} />
        </div>; })}
          <p className={`ps-norm${n.batch ? " on" : ""}`}>{Ico.info()}{n.batch ? `Batch figures in use (${n.n} tested).` : `Placeholder norms in use: ${n.n} tested, below the minimum of ${s.minBatch}.`}</p>
        </div>}</Card>
      <div className="c7 stack">
      <Card i={1} q={ready(depts)} title="Department weights" sub="How much each department needs each ability: 0 not needed, 3 essential. Click the dots to change."
        info="A new department needs only a name and five weights. SMEs confirm the weights, with a reason for each change.">
        {ds => <div className="ps-w">
          <div className="ps-w-r h"><span>Department</span>{P.DIFF.map(k => <span key={k} title={P.ABILITY[k]}>{P.ABILITY[k].split(" ")[0]}</span>)}</div>
          {ds.map((d, i) => <div key={d.name} className="ps-w-r" style={{ ["--i" as string]: i }}>
            <span className="ps-w-n">{d.name}<Info label={d.name}><b>Basis</b><br />{d.basis}</Info></span>
            {d.w.map((w, k) => <span key={k} className="ps-w-c">
              <span className="ps-pips big" role="radiogroup" aria-label={`${d.name}, ${P.ABILITY[P.DIFF[k]]}`}>
                {[0, 1, 2, 3].map(p => <button key={p} type="button" role="radio" aria-checked={w === p} aria-label={`Weight ${p}`} className={`${p && p <= w ? "on" : ""}${p ? "" : " z"}`} onClick={() => w !== p && setW(i, k, p)} />)}
              </span><b>{w}</b></span>)}
          </div>)}
        </div>}</Card>
    <Card i={2} q={ready(log)} title="Change history" sub="Every change to a setting, weight or open position, with the old and new value">
      {l => <ol className="ps-log">{l.length ? l.map((x, i) => <li key={l.length - i} style={{ ["--i" as string]: i }}>
        <span className="ps-av sm" style={{ ["--h" as string]: 220 }}>JD</span>
        <span><b>{x.what}</b><span className="ps-ft"><s>{x.from}</s>{Ico.arrow()}<em>{x.to}</em></span></span>
        <span className="muted">John Doe · {x.at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>
      </li>) : <li className="ps-log-e"><span className="muted">No changes yet in this session.</span></li>}</ol>}
    </Card>
      </div>
    </div>
  </>;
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
// flat steps: welcome, then per part an intro and its items, then done
type Step = { k: "welcome" } | { k: "intro"; p: number } | { k: "item"; p: number; j: number } | { k: "done" };
const STEPS: Step[] = [{ k: "welcome" }, ...PARTS.flatMap((p, i) => [{ k: "intro", p: i } as Step, ...p.items.map((_, j) => ({ k: "item", p: i, j }) as Step)]), { k: "done" }];

type Ans = Record<string, number | number[] | { most?: number; least?: number }>;

function TestFlow({ onClose }: { onClose: () => void }) {
  const [at, setAt] = useState(0), [ans, setAns] = useState<Ans>({}), [consent, setConsent] = useState([false, false, false]);
  const step = STEPS[at], part = "p" in step ? step.p : step.k === "done" ? PARTS.length : -1;
  const item = step.k === "item" ? PARTS[step.p].items[step.j] : null;
  const a = item ? ans[item.id] : undefined;
  const answered = !item ? true : item.k === "likert" ? Array.isArray(a) && a.filter(x => x != null).length === item.items.length
    : item.k === "sjt" ? !!a && typeof a === "object" && !Array.isArray(a) && a.most != null && a.least != null : typeof a === "number";
  const can = step.k === "welcome" ? consent.every(Boolean) : answered;
  const next = () => can && setAt(x => Math.min(STEPS.length - 1, x + 1));
  const set = (v: Ans[string] | ((old?: Ans[string]) => Ans[string])) => item && setAns(s => ({ ...s, [item.id]: typeof v === "function" ? v(s[item.id]) : v }));

  // keys: 1–4 / A–D pick an option, Enter continues, Esc closes
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) next();
      else if (item?.k === "mcq" || item?.k === "chk") { const i = "1234".indexOf(e.key) + 1 || "abcd".indexOf(e.key.toLowerCase()) + 1; if (i) set(i - 1); }
    };
    addEventListener("keydown", h); return () => removeEventListener("keydown", h);
  });
  useEffect(() => { document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = ""; }; }, []);

  const timer = useTimer(part >= 0 && part < PARTS.length ? PARTS[part].min * 60 : 0, part);
  const doneItems = STEPS.slice(0, at).filter(x => x.k === "item").length, total = STEPS.filter(x => x.k === "item").length;

  return createPortal(<div className="ps-test" role="dialog" aria-modal="true" aria-label="Placement assessment">
    <header className="ps-t-top">
      <div className="logo"><span className="logo-mark">h</span><span className="lb">human edge<i>.</i></span></div>
      <span className="ps-t-tag">Onboarding · Placement assessment</span>
      {part >= 0 && part < PARTS.length && <span className="ps-t-time nosplit" key={part}>{Ico.clock()}{timer}</span>}
      <span className="ps-t-prog" aria-label={`${doneItems} of ${total} preview questions done`}><i style={{ width: `${doneItems / total * 100}%` }} /></span>
      <button className="icon-btn" onClick={onClose} aria-label="Exit preview">{Ico.x()}</button>
    </header>
    <div className="ps-t-body">
      <aside className="ps-t-rail" aria-label="Parts">
        <span className="ps-t-rl">7 parts · 86 questions · 66 min</span>
        {PARTS.map((p, i) => <div key={p.name} className="ps-t-pt" data-s={i < part ? "done" : i === part ? "now" : "next"}>
          <span className="ps-t-dot">{i < part ? Ico.check(12) : i + 1}</span><span><b>{p.name}</b><small>{p.n} questions · {p.min} min</small></span></div>)}
        <p className="ps-t-note">Preview shows sample questions from the draft item bank.</p>
      </aside>
      <main className="ps-t-main">
        <div className="ps-t-card" key={at}>
          {step.k === "welcome" && <Welcome consent={consent} setConsent={setConsent} />}
          {step.k === "intro" && <div className="ps-t-intro">
            <span className="ps-t-eyebrow">Part {step.p + 1} of 7 · {PARTS[step.p].code}</span>
            <h2><Txt text={PARTS[step.p].name} /></h2>
            <p>{PARTS[step.p].how}</p>
            <div className="ps-t-stats"><span><b>{PARTS[step.p].n}</b>questions</span><span><b>{PARTS[step.p].min}</b>minutes</span><span><b>{PARTS[step.p].items.length}</b>in this preview</span></div>
          </div>}
          {item && <ItemView item={item} p={PARTS[(step as { p: number }).p]} j={(step as { j: number }).j} a={a} set={set} />}
          {step.k === "done" && <Done onClose={onClose} />}
        </div>
        {step.k !== "done" && <footer className="ps-t-foot">
          {at > 0 && <button className="btn-text" onClick={() => setAt(at - 1)}>{Ico.back()}Back</button>}
          {item && <span className="ps-t-hint">{item.k === "mcq" || item.k === "chk" ? "Press 1–4 to choose, Enter to continue" : item.k === "sjt" ? "Mark one as most and one as least effective" : "Rate every statement"}</span>}
          <button className="btn-primary push" disabled={!can} onClick={next}>{step.k === "welcome" ? "Start the assessment" : step.k === "intro" ? `Start part ${step.p + 1}` : STEPS[at + 1]?.k === "done" ? "Submit" : "Next"}{Ico.arrow()}</button>
        </footer>}
      </main>
    </div>
  </div>, document.body);
}

function useTimer(sec: number, key: number) {
  const [left, setLeft] = useState(sec);
  useEffect(() => { setLeft(sec); if (!sec) return; const id = setInterval(() => setLeft(l => Math.max(0, l - 1)), 1000); return () => clearInterval(id); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}

function Welcome({ consent, setConsent }: { consent: boolean[]; setConsent: (c: boolean[]) => void }) {
  const C = ["I agree to take the placement assessment as part of my onboarding.", "I understand my results are seen only by named HR users, and every view is logged.", "I understand the results guide a placement panel. HR makes the final decision."];
  return <div className="ps-t-wel">
    <Orb size={64} />
    <span className="ps-t-eyebrow">Welcome to the bank, Kriti</span>
    <h2><Txt text="Let's find where you'll do your best work" /></h2>
    <p>This assessment is part of your onboarding. It looks at how you check details, work with numbers, spot risks, follow procedures and deal with people. HR uses it, with your rotation feedback, to suggest a first department and build your learning path.</p>
    <div className="ps-t-facts"><span>{Ico.layers()}<b>7 short parts</b>Take a break between parts</span><span>{Ico.clock()}<b>About 66 minutes</b>Each part has its own timer</span><span>{Ico.shield()}<b>Some parts have no right answer</b>Answer honestly</span></div>
    <fieldset className="ps-t-consent"><legend>Before you start</legend>
      {C.map((c, i) => <label key={i}><input type="checkbox" checked={consent[i]} onChange={e => setConsent(consent.map((x, j) => j === i ? e.target.checked : x))} /><span className="ps-cb">{Ico.check(12)}</span>{c}</label>)}
    </fieldset>
  </div>;
}

function ItemView({ item, p, j, a, set }: { item: Item; p: Part; j: number; a: Ans[string] | undefined; set: (v: Ans[string] | ((old?: Ans[string]) => Ans[string])) => void }) {
  const head = <span className="ps-t-eyebrow">{`${p.name} · Question ${j + 1} of ${p.n}`}<em>{item.id}</em></span>;
  const Opts = ({ opts }: { opts: string[] }) => <div className="ps-opts" role="radiogroup">{opts.map((o, i) =>
    <button key={o} role="radio" aria-checked={a === i} className="ps-opt" style={{ ["--i" as string]: i }} onClick={() => set(i)}><kbd>{"ABCD"[i]}</kbd><span>{o}</span></button>)}</div>;
  if (item.k === "chk") return <>{head}<h3>How many fields differ between the source slip and the entered record?</h3>
    <div className="ps-chk"><span />{FIELDS.map(f => <b key={f}>{f}</b>)}
      <em>Source slip</em>{item.src.map((v, i) => <span key={i}>{v}</span>)}
      <em>Entered</em>{item.ent.map((v, i) => <span key={i}>{v}</span>)}</div>
    <Opts opts={["0", "1", "2", "3"]} /></>;
  if (item.k === "mcq") return <>{head}{item.rule && <div className="ps-rule"><b>Rule</b>{item.rule}</div>}<h3>{item.q}</h3><Opts opts={item.opts} /></>;
  if (item.k === "likert") { const v = (Array.isArray(a) ? a : []) as number[]; return <><span className="ps-t-eyebrow">{`${p.name} · Statements 1–4 of ${p.n}`}</span><h3>How much does each statement describe you?</h3>
    <div className="ps-lk">{item.items.map((s, i) => <div key={s} className="ps-lk-r" style={{ ["--i" as string]: i }}><p>{s}</p>
      <div className="ps-lk-s" role="radiogroup" aria-label={s}>{LIKERT.map((l, k) => <button key={l} role="radio" aria-checked={v[i] === k} title={l} onClick={() => set(o => { const n = [...(Array.isArray(o) ? o : [])]; n[i] = k; return n; })}><i />{k === 0 || k === 4 ? <small>{l}</small> : null}</button>)}</div></div>)}</div></>; }
  const m = sj(a);
  return <>{head}<div className="ps-rule ps-scn"><b>Scenario</b>{item.q}</div>
    <div className="ps-sjt">{item.opts.map((o, i) => <div key={o} className={`ps-sj${m.most === i ? " most" : ""}${m.least === i ? " least" : ""}`} style={{ ["--i" as string]: i }}>
      <kbd>{"ABCD"[i]}</kbd><span>{o}</span>
      <span className="ps-sj-b"><button aria-pressed={m.most === i} onClick={() => set(o => { const x = sj(o); return { most: i, least: x.least === i ? undefined : x.least }; })}>Most</button>
        <button aria-pressed={m.least === i} onClick={() => set(o => { const x = sj(o); return { least: i, most: x.most === i ? undefined : x.most }; })}>Least</button></span>
    </div>)}</div></>;
}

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
