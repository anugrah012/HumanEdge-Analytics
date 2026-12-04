// Knowledge Gap Analysis (HR Admin, one organization). Calculation spec 29 Nov 2026; approved flow redesign/knowledge-gap-analysis/02-flow.md.
// State lives in the URL: view, dom (domain detail), dim + grp (group scope), lr (learner profile), pd (profile domain), course, st (status filter), filters br/dp/jp/ft/q.
import { burst } from "./burst";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as api from "./analytics/service";
import type { AnalyticsFilters, GapCourse, GapData, GapLearner, GapResult } from "./analytics/service";
import { areaScore, avg, courseGap, domainGap, fmtNum, fmtPct, groupGap, level, STATUS_ORDER, type CourseGap, type DomainGap, type GapStatus } from "./analytics/calc";
import { Arrow, Card, CountUp, DataTable, downloadCsv, Explain, Icon, Info, Levels, Overlay, Seg, toast, Txt, useAsync, type Async, type Col } from "./ui";
import { band, COVER } from "./growth";
import type { Put } from "./main";

type CourseRow = GapResult & { course: GapCourse; g: CourseGap };
/** One learner × domain result. */
type LD = { learner: GapLearner; domain: string; courses: CourseRow[]; g: DomainGap; flags: string[]; notPassed: number };
type Dim = "branch" | "department" | "position" | "title";
const DIMS: [Dim, string, string][] = [["branch", "Branch", "br"], ["department", "Department", "dp"], ["position", "Job position", "jp"], ["title", "Functional title", "ft"]];
const OPTS: Record<Dim, string[]> = { branch: api.BRANCHES, department: api.DEPARTMENTS, position: api.GRADES, title: api.ROLES };
const VIEWS: [string, string, () => ReactNode][] = [["domains", "Domains", Icon.target], ["groups", "Compare Groups", Icon.grid], ["learners", "Learners", Icon.users]];
const FLAGS = ["Already proficient", "Regressed"];

// Not passed = amber; Passed, gap remains = neutral + its label; In training neutral; No data = outline. No red.
const CHIP: Record<GapStatus, string> = { "No data": "outline", "In training": "neutral", "Not passed": "warn", "Passed, gap remains": "neutral", Proficient: "success" };
const Chip = ({ s }: { s: GapStatus }) => <span className={`chip ${CHIP[s]}`}>{s}</span>;
const sc = (v: number | null) => (v === null ? "—" : `${Math.round(v)}%`);
const scL = (v: number | null) => (v === null ? "—" : `${Math.round(v)}% (L${level(v)})`);
const pts = (v: number | null) => (v === null ? "—" : v === 0 ? "Met" : `${v.toFixed(1)} pts`);
const pct0 = (v: number | null) => fmtPct(v, 0);
const range = (xs: number[]) => { const lo = Math.min(...xs), hi = Math.max(...xs); return !xs.length ? "—" : lo === hi ? `${lo}` : `${lo}-${hi}`; };
const signed = (v: number | null) => (v === null ? "—" : `${v > 0 ? "+" : ""}${Math.round(v)} pts`);

/** Learner × domain results for the given learners. */
function build(d: GapData, learners: GapLearner[]): LD[] {
  const byId = new Map(learners.map(l => [l.id, l])), course = new Map(d.courses.map(c => [c.id, c])), m = new Map<string, CourseRow[]>();
  for (const r of d.results) {
    if (!byId.has(r.learnerId)) continue;
    const c = course.get(r.courseId)!, k = `${r.learnerId}|${c.domain}`;
    m.set(k, [...(m.get(k) ?? []), { ...r, course: c, g: courseGap(r) }]);
  }
  return [...m].map(([k, courses]) => ({
    learner: byId.get(+k.split("|")[0])!, domain: courses[0].course.domain, courses, g: domainGap(courses),
    flags: FLAGS.filter((_, i) => courses.some(c => (i ? c.g.regressed : c.g.alreadyProficient))), notPassed: courses.filter(c => c.g.status === "Not passed").length,
  }));
}
// KPI drill-down: "Proficient in all" shows only learners whose every domain with results is Proficient.
const ALLP = "Proficient in all";
const matches = (x: LD, st: string) => !st || st === x.g.status || x.flags.includes(st) || (st === ALLP && x.g.status === "Proficient");
/** Learner rows for the Compare › Learners grid: learners with a result matching the status filter, sorted by total gap left. */
function learnerRows(rows: LD[], st: string) {
  const m = new Map<number, LD[]>();
  for (const r of rows) m.set(r.learner.id, [...(m.get(r.learner.id) ?? []), r]);
  const gap = (rs: LD[]) => rs.reduce((t, r) => t + (r.g.after ?? 0), 0);
  return [...m.values()].filter(rs => rs.some(r => r.g.status !== "No data" && matches(r, st)) && (st !== ALLP || rs.every(r => !r.g.n || r.g.status === "Proficient")))
    .sort((a, b) => gap(b) - gap(a) || a[0].learner.name.localeCompare(b[0].learner.name));
}

// ---------- shared columns for learner × domain tables ----------
const ldCols = (open: (l: GapLearner) => void, withDomain: boolean): Col<LD>[] => [
  { h: "Learner", v: r => r.learner.name, cell: r => <button className="btn-text" style={{ padding: 0 }} onClick={e => { e.stopPropagation(); open(r.learner); }}>{r.learner.name}</button>, sort: true },
  { h: "Job position", v: r => r.learner.position, sort: true },
  { h: "Branch", v: r => r.learner.branch, sort: true },
  ...(withDomain ? [{ h: "Department", v: (r: LD) => r.learner.department, sort: true }, { h: "Domain", v: (r: LD) => r.domain, sort: true }] : []),
  { h: "Score", v: r => r.g.post ?? -1, cell: r => (r.g.post === null ? <span className="muted">In training</span> : <><b>{sc(r.g.post)}</b> <span className="muted">of {sc(r.g.R)}</span></>), sort: true },
  { h: "Gap left", v: r => r.g.after ?? -1, cell: r => pts(r.g.after), sort: true },
  { h: "Gap closed", v: r => r.g.closure ?? -1, cell: r => (r.g.n && r.g.closure === null ? <span className="muted" title="No starting gap">—</span> : pct0(r.g.closure)), sort: true },
  { h: "Status", v: r => STATUS_ORDER.indexOf(r.g.status), cell: r => <><Chip s={r.g.status} />{r.notPassed > 0 && r.g.status !== "Not passed" && <div className="muted">{r.notPassed} course not passed: must retake</div>}</>, sort: true },
  { h: "Flags", v: r => r.flags.join(", "), cell: r => r.flags.join(", ") || <span className="muted">—</span>, sort: true },
  { h: "Confidence", v: r => (r.g.lowConfidence ? "Low" : ""), cell: r => (r.g.lowConfidence ? "Low" : <span className="muted">—</span>), sort: true },
];
const ldCsv = (rows: LD[]) => [["Learner", "Job position", "Functional title", "Branch", "Department", "Domain", "Score %", "Required %", "Gap left (pts)", "Gap closed %", "Status", "Courses not passed", "Flags", "Confidence"],
  ...rows.map(r => [r.learner.name, r.learner.position, r.learner.title, r.learner.branch, r.learner.department, r.domain, r.g.post?.toFixed(1) ?? "", r.g.R?.toFixed(1) ?? "", r.g.after?.toFixed(1) ?? "", r.g.closure?.toFixed(1) ?? "", r.g.status, r.notPassed, r.flags.join("; "), r.g.lowConfidence ? "Low" : ""])];

/** KPI numbers for a set of learner × domain results (page KPIs and the report summary). */
function summary(rows: LD[]) {
  const learnersWith = new Set(rows.filter(r => r.g.n).map(r => r.learner.id));
  const profAll = [...learnersWith].filter(id => rows.every(r => r.learner.id !== id || !r.g.n || r.g.status === "Proficient")).length;
  const coaching = new Set(rows.filter(r => r.g.status === "Passed, gap remains").map(r => r.learner.id)).size;
  const done = rows.flatMap(r => r.courses).filter(c => c.post !== null), sb = done.reduce((s, c) => s + c.g.before, 0);
  const closure = sb ? (done.reduce((s, c) => s + c.g.closed!, 0) / sb) * 100 : null;
  return { learnersWith, profAll, coaching, done, closure };
}
/** Per-domain group numbers for one set of learners; all domains. */
const domainRows = (rows: LD[], size: number) => api.DOMAINS.map(domain => ({ domain, ...groupGap(rows.filter(r => r.domain === domain).map(r => r.g), size) }));

// ======================= page =======================
export function GapPage({ qs, put, f, fk }: { qs: URLSearchParams; put: Put; f: AnalyticsFilters; fk: string }) {
  const q = useAsync(() => api.getGapData(f), [fk]);
  const v0 = qs.get("view") ?? "", view = VIEWS.some(v => v[0] === v0) ? v0 : "domains", dom = qs.get("dom") ?? "", lr = qs.get("lr"), st = qs.get("st") ?? "";
  const dim = (qs.get("dim") ?? "branch") as Dim, grp = qs.get("grp") ?? "", search = qs.get("q") ?? "";
  const filt = Object.fromEntries(DIMS.map(([k, , p]) => [k, qs.get(p) ?? ""])) as Record<Dim, string>;
  const filtered = DIMS.some(([k]) => filt[k]) || !!search;

  const all = q.data?.learners ?? [];
  const scoped = all.filter(l => DIMS.every(([k]) => !filt[k] || l[k] === filt[k]) && (!search || l.name.toLowerCase().includes(search.toLowerCase())));
  const rows = q.data ? build(q.data, scoped) : [];
  const dq: Async<LD[]> = { ...q, data: q.data ? rows : null };
  const M = scoped.length;
  const openLearner = (l: GapLearner) => put({ lr: String(l.id), pd: "" }, true);
  const clear = () => put(Object.fromEntries([...DIMS.map(([, , p]) => [p, ""]), ["q", ""]]));

  const { learnersWith, profAll, coaching, done, closure } = summary(rows);

  const learner = lr ? all.find(l => String(l.id) === lr) : undefined;
  // Learner queue for the profile's ‹ n of N › arrows: the list the profile was opened from.
  const mx = qs.get("tv") !== "1";
  // ponytail: list mode mirrors the table's default sort (column 6, desc), not a user re-sort.
  const sortV = ldCols(openLearner, true)[6].v;
  const queue = view !== "learners" ? scoped : mx ? learnerRows(rows, st).map(rs => rs[0].learner)
    : [...new Map(rows.filter(r => r.g.status !== "No data" && matches(r, st)).sort((a, b) => { const x = sortV(a), y = sortV(b); return x < y ? 1 : x > y ? -1 : 0; }).map(r => [r.learner.id, r.learner])).values()];
  const qLabel = view === "learners" ? (st || "Learner results") : filtered ? "Filtered learners" : "All learners";
  const source = VIEWS.find(v => v[0] === view)![1];

  const [rep, setRep] = useState(false);

  const kpis: [string, ReactNode, number | null, (v: number) => string, ReactNode][] = [
    ["Learners with results", <Explain what="Learners in scope with at least one completed course result in the period." how="Learners with a final assessment ÷ Learners in scope" />, learnersWith.size, v => fmtNum(v), `of ${fmtNum(M)} learners (${pct0(M ? (learnersWith.size / M) * 100 : null)} coverage)`],
    ["Proficient in all their domains", <Explain what="Learners whose every domain with results is Proficient." how="Domain current level ≥ domain required level, in every domain they have results in" note="Levels are for display only; statuses use exact scores." />, profAll, v => fmtNum(v), `learners, of ${fmtNum(learnersWith.size)} with results`],
    ["Gap closure rate", <Explain what="Of the starting gap to the benchmark, how much training closed." how={<>Sum of Gap Closed ÷ Sum of Gap Before × 100, over all completed course results<br />Gap Before = max(0, R − Pre), Gap After = max(0, R − Post)</>} note="Ratio of sums, not an average of rates. Blank when nobody had a starting gap." />, closure, v => `${v.toFixed(1)}%`, closure === null ? "No starting gap" : `${fmtNum(done.length)} completed course results`],
    ["Learners needing coaching", <Explain what="Learners with at least one domain in “Passed, gap remains”." how="Pass mark ≤ domain current level < required level" />, coaching, v => fmtNum(v), `learners, of ${fmtNum(learnersWith.size)} with results`],
  ];

  // Client: KPI boxes 2 and 4 open the Learners view filtered to those learners and their domains.
  // Selected = Learners view filtered by that KPI. Clicking it again clears the filter and returns to Domains.
  const kSt = (i: number) => (i === 1 ? ALLP : "Passed, gap remains"), kOn = (i: number) => view === "learners" && st === kSt(i);
  const drill = (i: number) => put(kOn(i) ? { view: "", st: "" } : { view: "learners", st: kSt(i), tv: "", dom: "", grp: "", course: "", lr: "", pd: "" }, true);
  return <div className="gap-page">
    <div className="page-head">
      <div><h1><Txt text="Knowledge Gap Analysis" /></h1><p><Txt text="Gap to each course's benchmark, by core skill domain" delay={200} /></p></div>
      <div className="head-actions">
        <Period f={f} put={put} />
        <button className="btn-primary" data-burst disabled={q.status !== "ready"} onClick={e => burst(e.currentTarget, e).then(() => setRep(true))}>Download Report <Icon.download /></button>
      </div>
    </div>
    <div className="filters" style={{ flexWrap: "wrap" }}>
      <Search value={search} hits={scoped} onChange={v => put({ q: v })} onPick={l => put({ q: "", lr: String(l.id), pd: "" }, true)} />
      {DIMS.map(([k, l, p]) => <select key={k} className="sel" aria-label={l} value={filt[k]} onChange={e => put({ [p]: e.target.value })}>
        <option value="">All {l === "Branch" ? "branches" : `${l.toLowerCase()}s`}</option>{OPTS[k].map(o => <option key={o}>{o}</option>)}</select>)}
      {filtered && <button className="btn-text" onClick={clear}>Clear filters</button>}
      {q.status === "ready" && <span className="muted gap-count">Showing {fmtNum(M)} of {fmtNum(all.length)} learners</span>}
    </div>
    <div className="kpi-row" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
      {kpis.map(([label, info, v, fmt], i) => <div key={label}><div className={`kpi org-kpi${i % 2 ? " kpi-click" : ""}`} style={{ ["--i" as string]: i }} {...(i % 2 ? { role: "button", tabIndex: 0, "aria-pressed": kOn(i), onClick: () => drill(i), onKeyDown: (e: { key: string }) => e.key === "Enter" && drill(i) } : {})}>
        <span className="org-kpi-ico">{[<Icon.users />, <Icon.trophy />, <Icon.target />, <Icon.book />][i]}</span>
        <span className="org-kpi-main">
          {q.status === "loading" ? <span className="skel" style={{ height: 28, width: 110 }} />
            : q.status === "error" ? <button className="btn-text" onClick={q.retry}>Couldn't load · Retry</button>
            : <span className="kpi-value">{v === null ? "—" : <CountUp value={v} format={fmt} />}</span>}
          <span className="kpi-label"><Txt text={label} delay={i * 90 + 150} /></span></span>
        <Info label={label}>{info}</Info>
      </div></div>)}
    </div>
    <div className="tabs" role="tablist" aria-label="Knowledge gap views">
      {VIEWS.map(([k, l, Ico]) => <button key={k} role="tab" aria-selected={view === k} onClick={() => put({ view: k === "domains" ? "" : k, dom: "", grp: "", course: "", lr: "", pd: "" }, true)}><Ico />{l}</button>)}
    </div>
    {q.status === "ready" && search && !M
      ? <div className="grid"><section className="card c12" data-seen=""><div className="state" style={{ minHeight: 200 }}><strong>No learner matches '{search}'</strong><button className="btn-ghost" onClick={clear}>Clear filters</button></div></section></div>
      : learner ? <Profile d={q.data!} learner={learner} all={all} queue={queue.some(l => l.id === learner.id) ? queue : all} qLabel={queue.some(l => l.id === learner.id) ? qLabel : "All learners"} pd={qs.get("pd") ?? ""} pc={qs.get("pc") ?? ""} put={put} back={source} q={dq} />
      : lr && q.status === "ready" ? <div className="grid"><section className="card c12" data-seen=""><div className="state"><strong>Learner not found</strong><button className="btn-ghost" onClick={() => put({ lr: "" }, true)}>Back</button></div></section></div>
      : dom ? <DomainDetail q={dq} d={q.data} scoped={scoped} domain={dom} dim={grp ? dim : undefined} grp={grp} course={qs.get("course") ?? ""} put={put} open={openLearner} back={source} />
      : view === "groups" ? <Compare q={dq} scoped={scoped} dim={dim} put={put} />
      : view === "learners" ? <Learners q={dq} st={st} mx={mx} put={put} open={openLearner} />
      : <Domains q={dq} M={M} put={put} open={openLearner} empty={filtered ? <button className="btn-ghost" onClick={clear}>Clear filters</button> : null} />}
    {rep && q.data && <Report d={q.data} rows={rows} scoped={scoped} dim={dim} dom={dom} grp={grp} learner={learner} st={st} f={f} onClose={() => setRep(false)}
      type0={learner ? "learner" : dom ? "domain" : view === "groups" ? "groups" : view === "learners" ? "list" : "org"}
      scope={[...DIMS.filter(([k]) => filt[k]).map(([k, l]) => `${l}: ${filt[k]}`), ...(search ? [`Name: “${search}”`] : [])]} />}
  </div>;
}

// Date presets in a glass dropdown (same pop as Search learner); "Custom" shows native From/To date fields inline.
const iso = (d: Date) => d.toISOString().slice(0, 10);
export function Period({ f, put }: { f: AnalyticsFilters; put: Put }) {
  const now = new Date(), today = iso(now);
  const back = (fn: (d: Date) => void) => { const d = new Date(now); fn(d); return iso(d); };
  const presets: [string, string][] = [
    ["This week", back(d => d.setDate(d.getDate() - ((d.getDay() + 6) % 7)))],
    ["This month", back(d => d.setDate(1))],
    ["Last 3 months", back(d => d.setMonth(d.getMonth() - 3))],
    ["Last 6 months", back(d => d.setMonth(d.getMonth() - 6))],
  ];
  const cur = f.to === today ? presets.find(p => p[1] === f.from)?.[0] : undefined;
  const [open, setOpen] = useState(false), [draft, setDraft] = useState<{ from: string; to: string } | null>(null);
  const close = () => { setOpen(false); setDraft(null); };
  const label = cur ?? "Custom";
  return <span className="date-wrap"><span className="date-lbl"><Icon.calendar />Date:</span><span className="date-dd" onBlur={e => !e.currentTarget.contains(e.relatedTarget) && close()} onKeyDown={e => e.key === "Escape" && close()}>
    <button className="btn-ghost org-btn date-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={`Date: ${label}`} onClick={() => open ? close() : setOpen(true)}>
      <span className="org-btn-l" aria-hidden><span>{label}</span><span>{label}</span></span><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg></button>
    {open && !draft && <div className="ms-pop date-pop" role="listbox" aria-label="Date">
      <span className="gap-search-head">Date</span>
      <div className="date-list">
      {presets.map(([l, from], i) => <button key={l} role="option" aria-selected={cur === l} style={{ ["--n" as string]: i + 1 }} onClick={() => { put({ from, to: today }); close(); }}>{l}</button>)}
      <button role="option" aria-selected={!cur} style={{ ["--n" as string]: 5 }} onClick={() => setDraft({ from: f.from, to: f.to })}><Icon.calendar />Custom</button></div>
    </div>}
    {open && draft && <Cal draft={draft} setDraft={setDraft} max={today} back={() => setDraft(null)} apply={() => { put(draft); close(); }} />}
  </span></span>;
}

// Custom range calendar: first click = start, second = end (an earlier click restarts). Sat/Sun shown in red as holidays.
const ymd = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function Cal({ draft, setDraft, max, back, apply }: { draft: { from: string; to: string }; setDraft: (d: { from: string; to: string }) => void; max: string; back: () => void; apply: () => void }) {
  const [vm, setVm] = useState(() => { const [y, m] = (draft.to || max).split("-").map(Number); return { y, m: m - 1 }; });
  const first = new Date(vm.y, vm.m, 1).getDay(), days = new Date(vm.y, vm.m + 1, 0).getDate(), thisY = Number(max.slice(0, 4));
  const shift = (n: number) => setVm(({ y, m }) => ({ y: y + Math.floor((m + n) / 12), m: (m + n + 12) % 12 }));
  const pick = (d: string) => setDraft(!draft.from || draft.to || d < draft.from ? { from: d, to: "" } : { from: draft.from, to: d });
  const fmt = (d: string) => new Date(d + "T00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const arrow = (d: string) => <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
  return <div className="ms-pop date-pop cal" role="dialog" aria-label="Custom date range">
    <div className="cal-top"><button className="btn-text cal-back" onClick={back}>{arrow("m15 18-6-6 6-6")}Presets</button>
      <b>{draft.from ? `${fmt(draft.from)} – ${draft.to ? fmt(draft.to) : "…"}` : "Pick a start date"}</b></div>
    <div className="cal-head">
      <button className="icon-btn cal-nav" aria-label="Previous month" onClick={() => shift(-1)}>{arrow("m15 18-6-6 6-6")}</button>
      <span className="cal-pick">
        <select aria-label="Month" value={vm.m} onChange={e => setVm({ ...vm, m: Number(e.target.value) })}>{MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}</select>
        <select aria-label="Year" value={vm.y} onChange={e => setVm({ ...vm, y: Number(e.target.value) })}>{Array.from({ length: 11 }, (_, i) => thisY - 5 + i).map(y => <option key={y}>{y}</option>)}</select>
      </span>
      <button className="icon-btn cal-nav" aria-label="Next month" onClick={() => shift(1)}>{arrow("m9 6 6 6-6 6")}</button>
    </div>
    <div className="cal-grid">
      {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d, i) => <span key={d} className="cal-dow" data-off={i % 6 === 0 || undefined}>{d}</span>)}
      {Array.from({ length: first }, (_, i) => <span key={`e${i}`} />)}
      {Array.from({ length: days }, (_, i) => { const d = ymd(vm.y, vm.m, i + 1), dow = (first + i) % 7, ranged = !!draft.to && draft.from !== draft.to;
        return <button key={d} className="cal-day" data-off={dow % 6 === 0 || undefined} data-today={d === max || undefined}
          data-start={(ranged && d === draft.from) || undefined} data-end={(ranged && d === draft.to) || undefined}
          data-sel={d === draft.from || d === draft.to || undefined} data-in={(draft.to && d > draft.from && d < draft.to) || undefined}
          data-row={dow === 0 ? "s" : dow === 6 ? "e" : undefined} onClick={() => pick(d)}><span>{i + 1}</span></button>; })}
    </div>
    <div className="cal-foot">
      <button className="btn-text cal-reset" onClick={() => setDraft({ from: "", to: "" })}>Reset</button>
      <span className="push" />
      <button className="btn-ghost org-btn cal-cancel" onClick={back}>Cancel</button>
      <button className="btn-primary" disabled={!draft.from || !draft.to} onClick={apply}>Apply</button>
    </div>
  </div>;
}

const Back = ({ to, onClick }: { to: string; onClick: () => void }) => <button className="btn-text back gap-back" onClick={onClick}>
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m15 18-6-6 6-6" /></svg>{to}</button>;

/** Learner search with a glass results card. */
function Search({ value, hits, onChange, onPick }: { value: string; hits: GapLearner[]; onChange: (v: string) => void; onPick: (l: GapLearner) => void }) {
  const [open, setOpen] = useState(false);
  const t = value.trim().toLowerCase(), list = hits.filter(l => !t || l.name.toLowerCase().includes(t)).slice(0, 6);
  return <span className="gap-search">
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
    <input className="sel search" type="search" placeholder="Search learner" aria-label="Search learner" value={value} aria-expanded={open}
      onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onChange={e => { onChange(e.target.value); setOpen(true); }}
      onKeyDown={e => { if (e.key === "Enter" && list[0]) { onPick(list[0]); setOpen(false); } if (e.key === "Escape") setOpen(false); }} />
    {open && <div className="ms-pop gap-search-pop" role="listbox" aria-label="Learners">
      <span className="gap-search-head">{t ? `${fmtNum(hits.filter(l => l.name.toLowerCase().includes(t)).length)} matching learners` : "Learners"}</span>
      {list.length ? list.map((l, i) => <button key={l.id} role="option" aria-selected={false} style={{ ["--n" as string]: i + 1 }} onMouseDown={e => e.preventDefault()} onClick={() => { onPick(l); setOpen(false); }}>
        <img className="gap-avatar" src={photo(l)} alt="" />
        <span><b>{l.name}</b><small>{l.position} · {l.branch}</small></span>
      </button>) : <span className="muted" style={{ padding: 8 }}>No learner matches</span>}
    </div>}
  </span>;
}
const None = ({ children, action }: { children: ReactNode; action?: ReactNode }) => <div className="state" style={{ minHeight: 160 }}><strong>{children}</strong>{action}</div>;

// ======================= A. Domains =======================
const x = (v: number) => `${Math.min(100, Math.max(0, v))}%`;
function Domains({ q, M, put, open, empty }: { q: Async<LD[]>; M: number; put: Put; open: (l: GapLearner) => void; empty: ReactNode }) {
  const go = (domain: string) => put({ dom: domain, grp: "", course: "" }, true);
  const LISTS: [GapStatus, string][] = [["Not passed", "must retake"], ["Passed, gap remains", "coaching or refresher"], ["In training", "no final yet"]];
  return <div className="grid">
    <Card className="c12" i={0} q={q} skeleton={520} title="Gap by domain" sub={`All ${api.DOMAINS.length} domains · sorted by gap left · coverage counts learners`}
      info={<Explain what="Where the biggest remaining gap is, and how far training moved it." how={<>Before / after = average starting and current level of learners with results<br />Gap left = average of learners' domain Gap After<br />Gap closed = Sum of Gap Closed ÷ Sum of Gap Before × 100<br />Proficient = learners with current ≥ required ÷ learners with results</>} note={<>Completed results count by the date of the latest final; In training by enrollment date. Levels for display only:<Levels /></>} />}
      tools={<div className="chart-key"><span><i className="gap-key pre" />Before</span><span><i className="gap-key post" />After</span><span><i className="gap-key req" />Benchmark</span></div>}>
      {rows => {
        const ds = domainRows(rows, M).sort((a, b) => (b.withData ? 2 : b.inTraining ? 1 : 0) - (a.withData ? 2 : a.inTraining ? 1 : 0) || (b.avgAfter ?? 0) - (a.avgAfter ?? 0));
        if (!ds.some(d => d.withData || d.inTraining)) return <None action={empty}>No completed results for these filters</None>;
        return <div className="db gap-db">
          <div className="db-lines" aria-hidden style={{ ["--rows" as string]: ds.filter(d => d.withData).length }}>{[0, 20, 40, 60, 80, 100].map(v => <i key={v} style={{ left: x(v) }} />)}</div>
          <span /><div className="db-axis">{[0, 20, 40, 60, 80, 100].map(v => <span key={v} style={{ left: x(v) }}>{v}</span>)}</div>
          <span className="db-h">Gap left</span><span className="db-h">Gap closed</span><span className="db-h">Proficient</span>
          {ds.map((d, i) => {
            const live = d.withData > 0, muted = !live ? { color: "var(--text-muted)" } : undefined;
            return <div key={d.domain} className="gap-row">{[
              <span key={`${d.domain}l`} className="db-label" style={muted}><button className="btn-text" style={{ padding: 0, textAlign: "left" }} onClick={() => go(d.domain)}>{d.domain}</button><small>{fmtNum(d.withData)} of {fmtNum(M)} learners</small></span>,
              live ? <div key={`${d.domain}t`} className="db-track has-tip" role="button" style={{ ["--i" as string]: i, ["--c" as string]: "var(--secondary-600)", cursor: "pointer" }} tabIndex={0} onClick={() => go(d.domain)} onKeyDown={e => e.key === "Enter" && go(d.domain)}
                aria-label={`${d.domain}: before ${sc(d.pre)}, after ${sc(d.post)}, benchmark ${sc(d.R)}`}>
                <span className="db-bar" style={{ left: x(Math.min(d.pre!, d.post!)), width: `${Math.abs(d.post! - d.pre!)}%` }} />
                {d.R! > d.post! && <span className="db-rest" style={{ left: x(d.post!), width: `${d.R! - d.post!}%` }} />}
                <span className="db-dot pre" style={{ left: x(d.pre!) }} /><span className="db-dot post" style={{ left: x(d.post!) }} /><span className="db-req" style={{ left: x(d.R!) }} />
                <span className="tip"><span className="tip-muted">{d.domain}</span>
                  <span>Before <b>{scL(d.pre)}</b> · After <b>{scL(d.post)}</b> · Benchmark <b>{scL(d.R)}</b></span>
                  <span className="tip-muted">{fmtNum(d.withData)} of {fmtNum(M)} learners with results{d.inTraining ? ` · ${fmtNum(d.inTraining)} in training` : ""}</span></span>
              </div>
                : <span key={`${d.domain}t`} className="muted" style={{ margin: "0 8px" }}>{d.inTraining ? `In training: ${fmtNum(d.inTraining)} results, no final yet` : "No results in this period"}</span>,
              <span key={`${d.domain}a`} className="db-val"><b style={muted}>{pts(d.avgAfter)}</b></span>,
              <span key={`${d.domain}c`} className="db-val num" title={live && d.closure === null ? "No starting gap" : undefined}>{pct0(d.closure)}</span>,
              <span key={`${d.domain}p`} className="db-val num">{pct0(d.proficientPct)}{live && <small> ({fmtNum(d.proficient)})</small>}</span>,
            ]}</div>;
          })}
        </div>;
      }}
    </Card>
    {LISTS.map(([s, why], i) => { const n = q.data?.filter(r => r.g.status === s).length ?? 0; return <Card key={s} className="c4 gap-list" i={i + 1} q={q} skeleton={220} title={s === "In training" ? "Course in Progress" : s} sub={`Learner × domain · ${why}`}
      tools={n > 0 && <button className="btn-text gap-viewall" onClick={() => put({ view: "learners", st: s }, true)}>View all ({fmtNum(n)}) <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m9 18 6-6-6-6" /></svg></button>}>
      {rows => {
        const list = rows.filter(r => r.g.status === s).sort((a, b) => (b.g.after ?? b.g.before ?? 0) - (a.g.after ?? a.g.before ?? 0));
        if (!list.length) return <None>No results in this group</None>;
        return <div className="course-list">{list.slice(0, 5).map((r, k) => <div key={`${r.learner.id}${r.domain}`} className="course" style={{ ["--i" as string]: k }}>
          <span className="course-name"><button className="btn-text" onClick={() => open(r.learner)}>{r.learner.name}</button><span className="muted">{r.domain}</span></span>
          <span className="course-val">{s === "In training" ? <>Gap before <b>{pts(r.g.before)}</b></> : <><b>{sc(r.g.post)}</b> (of {sc(r.g.R)})</>}</span>
        </div>)}</div>;
      }}
    </Card>; })}
  </div>;
}

// ======================= B. Domain detail =======================
/** Before → after → required on one 0-100 scale. */
function GapStrip({ g }: { g: ReturnType<typeof groupGap> }) {
  if (g.pre === null || g.post === null || g.R === null) return null;
  return <div className="gap-strip">
    <div className="db-axis">{[0, 20, 40, 60, 80, 100].map(v => <span key={v} style={{ left: x(v) }}>{v}</span>)}</div>
    <div className="db-track" style={{ ["--c" as string]: "var(--secondary-600)" }} role="img" aria-label={`Before ${sc(g.pre)}, after ${sc(g.post)}, required ${sc(g.R)}`}>
      <span className="db-base" />
      <span className="db-bar" style={{ left: x(Math.min(g.pre, g.post)), width: `${Math.abs(g.post - g.pre)}%` }} />
      {g.R > g.post && <span className="db-rest" style={{ left: x(g.post), width: `${g.R - g.post}%` }} />}
      <span className="db-dot pre" style={{ left: x(g.pre) }} /><span className="db-dot post" style={{ left: x(g.post) }} /><span className="db-req" style={{ left: x(g.R) }} />
    </div>
  </div>;
}

function DomainDetail({ q, d, scoped, domain, dim, grp, course, put, open, back }: { q: Async<LD[]>; d: GapData | null; scoped: GapLearner[]; domain: string; dim?: Dim; grp: string; course: string; put: Put; open: (l: GapLearner) => void; back: string }) {
  const inGroup = (l: GapLearner) => !dim || l[dim] === grp;
  const title = `${domain}${dim ? ` · ${grp}` : ""}`;
  return <>
    <Back to={back} onClick={() => put({ dom: "", grp: "", course: "" }, true)} />
    <div className="grid">
      <Card className="c12 gap-detail" i={0} q={q} skeleton={90} title={title} tools={q.data && <GapStrip g={groupGap(q.data.filter(r => r.domain === domain && inGroup(r.learner)).map(r => r.g), scoped.filter(inGroup).length)} />}>
        {all => {
          const rows = all.filter(r => r.domain === domain && inGroup(r.learner)), N = scoped.filter(inGroup).length, g = groupGap(rows.map(r => r.g), N);
          const bms = [...new Set(rows.flatMap(r => r.courses.map(c => c.benchmark)))];
          return <>
            <div className="gap-stats spread">
              <div><span className="muted">Learners with results</span><b>{fmtNum(g.withData)} <small>of {fmtNum(N)}</small></b></div>
              <div><span className="muted"><i className="gap-key req" />Required</span><b>{sc(g.R)} <small>{g.R === null ? "" : `L${level(g.R)}`}</small></b></div>
              <div><span className="muted"><i className="gap-key pre" />Before</span><b>{sc(g.pre)}</b></div>
              <div><span className="muted"><i className="gap-key post" />After</span><b>{sc(g.post)}</b></div>
              <div><span className="muted">Gap left</span><b>{pts(g.avgAfter)}</b></div>
              <div><span className="muted">Gap closed</span><b>{pct0(g.closure)}</b></div>
              <div><span className="muted">Proficient</span><b>{pct0(g.proficientPct)} <small>{fmtNum(g.proficient)} learners</small></b></div>
              <div><span className="muted">In training</span><b>{fmtNum(rows.filter(r => r.g.inTraining).length)} <small>results</small></b></div>
            </div>
            {bms.length > 1 && <span className="muted">Benchmarks {range(bms)} by course</span>}
          </>;
        }}
      </Card>
      <CourseAreas q={q} d={d} domain={domain} inGroup={inGroup} course={course} put={put} />
      <Card className="c12" i={3} q={q} skeleton={260} title="Learners" sub="Learner × domain results in this domain">
        {all => <DataTable label="Learners in domain" query="" size={8} sort0={4} desc0 rows={all.filter(r => r.domain === domain && inGroup(r.learner))} cols={ldCols(open, false)} />}
      </Card>
    </div>
  </>;
}

/** Domain detail: Courses drive Knowledge areas below. Same interaction as the learner profile:
 *  active row = filled dot + spinning ring, hover = dashed preview in the areas card, line + ripple joins the two cards. */
function CourseAreas({ q, d, domain, inGroup, course, put }: { q: Async<LD[]>; d: GapData | null; domain: string; inGroup: (l: GapLearner) => boolean; course: string; put: Put }) {
  const [hov, setHov] = useState("");
  const res = (q.data ?? []).filter(r => r.domain === domain && inGroup(r.learner)).flatMap(r => r.courses);
  const courses = (d?.courses ?? []).filter(c => c.domain === domain).map(c => {
    const rs = res.filter(r => r.courseId === c.id), dn = rs.filter(r => r.post !== null), sb = dn.reduce((t, r) => t + r.g.before, 0);
    return { c, rs, dn, train: rs.length - dn.length, pre: avg(dn.map(r => r.pre)), post: avg(dn.map(r => r.post!)), after: avg(dn.map(r => r.g.after!)),
      notPassed: dn.filter(r => r.g.status === "Not passed").length, prof: dn.length ? (dn.filter(r => r.g.status === "Proficient").length / dn.length) * 100 : null, closure: sb ? (dn.reduce((t, r) => t + r.g.closed!, 0) / sb) * 100 : null,
      areas: dn.filter(r => r.areaFinal) };
  });
  type CR = (typeof courses)[number];
  const sel = courses.find(x => x.c.id === course) ?? [...courses].sort((a, b) => (b.after ?? -1) - (a.after ?? -1))[0];
  const hp = sel && hov !== sel.c.id ? courses.find(x => x.c.id === hov) : undefined;
  const ghost = hp?.areas.length ? hp.c.areas.map((_, i) => avg(hp.areas.map(r => areaScore(r.areaFinal![i])))!) : undefined;
  return <div className="c12 gap-pright" style={{ ["--s" as string]: "var(--primary-500)", ["--d" as string]: "var(--primary-500)" }}>
    <Card className="gap-courses" i={1} q={q} skeleton={200} title="Courses" sub="Benchmark and pass mark are the values stored with each attempt (read-only). Select a course to see its knowledge areas.">
      {() => !courses.length ? <None>No courses are tagged to this domain</None>
        : <div onMouseOver={e => setHov((e.target as HTMLElement).closest("tr")?.querySelector<HTMLElement>("[data-pc]")?.dataset.pc ?? "")} onMouseLeave={() => setHov("")}>
          <DataTable label="Courses" query="" rows={courses} size={6} onRow={r => put({ course: r.c.id })} cols={[
            { h: "Course", v: r => r.c.name, cell: r => <span data-pc={r.c.id} className={`gap-pc${r === sel ? " on" : ""}`}><i className="gap-pc-dot" />{r.c.name}</span>, sort: true },
            { h: "Benchmark / pass mark", v: r => range(r.rs.map(x => x.benchmark)), cell: r => r.rs.length ? `${range(r.rs.map(x => x.benchmark))}% / ${range(r.rs.map(x => x.passMark))}%` : "—" },
            { h: "Completed", v: r => r.dn.length, sort: true },
            { h: "In training", v: r => r.train, sort: true },
            { h: "Avg pre", v: r => r.pre ?? -1, cell: r => sc(r.pre), sort: true },
            { h: "Avg final", v: r => r.post ?? -1, cell: r => sc(r.post), sort: true },
            { h: "Gap left", v: r => r.after ?? -1, cell: r => pts(r.after), sort: true },
            { h: "Proficient", v: r => r.prof ?? -1, cell: r => pct0(r.prof), sort: true },
            { h: "Gap closed", v: r => r.closure ?? -1, cell: r => pct0(r.closure), sort: true },
            { h: "Not passed", v: r => r.notPassed, sort: true },
            { h: "", v: () => "", cell: r => <span className="gap-pc-go">{r === sel ? "Showing below" : "View areas ↓"}</span> },
          ] as Col<CR>[]} /></div>}
    </Card>
    {sel && <span key={`l${sel.c.id}`} className="gap-link" aria-hidden />}
    <Card className={`gap-areas${ghost ? " previewing" : ""}`} i={2} q={q} skeleton={200}
      title={sel ? <>Knowledge areas: <span key={sel.c.id} className="gap-wipe"><i className="gap-sdot" />{sel.c.name}</span></> : "Knowledge areas"}
      info={<Explain what="Which part of the course is weak, averaged across learners." how="Area score = correct answers in that area ÷ 5 × 100 (final). Weak = below the course benchmark." note="The pre-test has 1 question per area, so it is shown as a count of correct answers, never as a percentage." />}>
      {() => !sel || !sel.areas.length ? <None>No completed results for {sel ? sel.c.name : "this domain"}</None>
        : <div key={sel.c.id}><KnowledgeAreas course={sel.c} rs={sel.areas} ghost={ghost} /></div>}
    </Card>
  </div>;
}

function KnowledgeAreas({ course, rs, ghost }: { course: GapCourse; rs: CourseRow[]; ghost?: number[] }) {
  const bm = avg(rs.map(r => r.benchmark))!;
  return <>
    <div className="bars">{course.areas.map((a, i) => {
      const s = avg(rs.map(r => areaScore(r.areaFinal![i])))!, pre = rs.filter(r => r.areaPre[i]).length;
      return <div key={a} className="bar-row" style={{ ["--c" as string]: s < bm ? "var(--c-orange)" : "var(--secondary-500)", gridTemplateColumns: "170px 1fr 190px" }}>
        <span className="label">{a}{s < bm && <span className="chip warn">Weak</span>}</span>
        <div className="bar-track bench-track" role="img" aria-label={`${a}: ${(s / 20).toFixed(1)} of 5, benchmark ${Math.round(bm)}%`}>
          <div className="bar-fill" style={{ width: `${s}%`, background: "var(--c)", ["--i" as string]: i }} /><i style={{ left: `${bm}%` }} />
          {ghost && <span className="ka-ghost" style={{ width: `${ghost[i]}%` }} />}
        </div>
        <span className="bar-val">{ghost && ghost[i] !== s ? <><s className="muted">{(s / 20).toFixed(1)}</s> <b className="ka-new">→ {(ghost[i] / 20).toFixed(1)} / 5</b></> : <b>{(s / 20).toFixed(1)} / 5</b>}<small>{rs.length === 1 ? `Pre: ${pre ? "correct" : "wrong"}` : `(${pre} of ${rs.length} correct before)`}</small></span>
      </div>;
    })}</div>
  </>;
}

// ======================= C. Compare groups =======================
function Compare({ q, scoped, dim, put }: { q: Async<LD[]>; scoped: GapLearner[]; dim: Dim; put: Put }) {
  const p = DIMS.find(x => x[0] === dim)![2];
  return <div className="grid">
    <Card className="c12" i={0} q={q} skeleton={420} title="Compare Groups" sub="% of learners with results who are proficient. Hover a cell for details, select it to open that domain and group."
      info={<Explain what="Which group is weak in which domain." how={<>Proficient = learners with current ≥ required ÷ learners with results<br />Gap left = average of learners' domain Gap After<br />Coverage = learners with results ÷ learners in the group</>} note="All domains: share of the group's learner × domain results that are proficient." />}
      tools={<Seg label="Group by" value={dim} onChange={v => put({ dim: v })} options={DIMS.map(([k, l]) => [k, l])} />}>
      {rows => {
        const groups = OPTS[dim].map(g => ({ g, ls: scoped.filter(l => l[dim] === g), rs: rows.filter(r => r.learner[dim] === g) })).filter(x => x.ls.length);
        const n = groups.length;
        return <>
          <div className="cover gap-cover" style={{ gridTemplateColumns: `minmax(220px, 1fr) repeat(${n + 1}, 112px)` }}>
            <span />
            {groups.map(({ g, ls }) => <button key={g} className="cover-x gap-cover-x" onClick={() => put({ view: "learners", [p]: g }, true)}>{g}<small>{fmtNum(ls.length)} learners</small></button>)}
            <span className="cover-x gap-cover-x all">All {DIMS.find(x => x[0] === dim)![1] === "Branch" ? "Branches" : "Groups"}</span>
            {[...api.DOMAINS, ""].map((dn, di) => [
              ...(dn ? [] : [<i key="rule" className="gap-cover-rule" />]),
              <span key={`y${dn}`} className={`cover-y${dn ? "" : " gap-cover-total"}`}>{dn || "All Domains"}</span>,
              ...[...groups, null].map((grp, gi) => {
                const rs = grp ? grp.rs : rows, size = grp ? grp.ls.length : scoped.length;
                const sub = dn ? rs.filter(r => r.domain === dn) : rs, gg = groupGap(sub.map(r => r.g), size);
                const learners = dn ? gg.withData : new Set(sub.filter(r => r.g.n).map(r => r.learner.id)).size;
                const name = grp?.g ?? "All", cls = `cover-cell has-tip${grp ? "" : " all"}${dn ? "" : " gap-cover-total"}${gi >= n - 1 ? " tip-left" : ""}`, d = { ["--d" as string]: `${(di + gi) * 25}ms` };
                if (!gg.withData) return <div key={`${dn}|${name}`} className={cls} style={{ ...d, background: "var(--neutral-100)" }} tabIndex={0} aria-label={`${name}, ${dn || "all domains"}: no results`}>
                                    <span className="tip" aria-hidden><span className="tip-muted">{name} · {dn || "All domains"}</span><span>No results in this period</span></span></div>;
                const go = () => grp && put(dn ? { dom: dn, dim, grp: grp.g, course: "" } : { view: "learners", [p]: grp.g }, true);
                return <div key={`${dn}|${name}`} className={cls} style={{ ...d, background: band(gg.proficientPct), cursor: grp ? "pointer" : "default" }} tabIndex={0} role={grp ? "button" : undefined}
                  aria-label={`${name}, ${dn || "all domains"}: ${pct0(gg.proficientPct)} proficient, ${pts(gg.avgAfter)} short, ${learners} of ${size} learners`}
                  onClick={go} onKeyDown={e => e.key === "Enter" && go()}>
                                    <span className="tip" aria-hidden><span className="tip-muted">{name} · {dn || "All domains"}</span>
                    <span><b style={{ fontSize: 22 }}>{pct0(gg.proficientPct)}</b> proficient</span>
                    <span>{gg.avgAfter ? <><b>{gg.avgAfter.toFixed(1)} pts</b> short of benchmark</> : "Benchmark met"}</span>
                    <span className="tip-muted" style={{ fontSize: 11 }}>{fmtNum(learners)} of {fmtNum(size)} learners with results</span></span>
                </div>;
              }),
            ])}
          </div>
          <div className="cover-legend gap-legend">{COVER.map(([l, c]) => <span key={l}><i style={{ background: c }} />{l} proficient</span>)}<span><i style={{ background: "var(--neutral-100)" }} />No results</span></div>
        </>;
      }}
    </Card>
  </div>;
}

// ======================= D. Learners: matrix (default) or flat list =======================
const CELL: Record<GapStatus, string> = { "No data": "none", "In training": "train", "Not passed": "warn", "Passed, gap remains": "gap", Proficient: "ok" };
const PAGE = 15;

function Learners({ q, st, mx, put, open }: { q: Async<LD[]>; st: string; mx: boolean; put: Put; open: (l: GapLearner) => void }) {
  const [cell, setCell] = useState<LD | null>(null), [page, setPage] = useState(0), [find, setFind] = useState("");
  useEffect(() => setPage(0), [st]);
  return <div className="grid">
    <Card className="c12" i={0} q={q} skeleton={420} title="Learners by Domain" sub={mx ? "Hover a cell for the score and gap, select it for its courses." : "One row per learner and domain. Select a row for its courses."}
      info={<Explain what="Who is short where." how={<>Score = learner's current domain level<br />Pts short = Gap After = max(0, Required − Current)</>} note="Learners are sorted by total gap left across their domains." />}
      tools={<div className="gap-tools">
        <button className="switch" role="switch" aria-checked={!mx} onClick={() => put({ tv: mx ? "1" : "" })}>Table view<span className="switch-track" aria-hidden /></button></div>}>
      {rows => {
        const live = rows.filter(r => r.g.status !== "No data"), ls = learnerRows(rows, st);
        const last = Math.max(0, Math.ceil(ls.length / PAGE) - 1), p = Math.min(page, last), shown = ls.slice(p * PAGE, p * PAGE + PAGE);
        const bench = (dn: string) => range([...new Set(rows.filter(r => r.domain === dn && r.g.R !== null).map(r => Math.round(r.g.R!)))]);
        return <>
          <div className="gap-st-row"><div className="seg gap-st" role="group" aria-label="Filter by status">{["", "Not passed", "Passed, gap remains", "Proficient", "In training", ...(st === ALLP ? [ALLP] : [])].map(s =>
            <button key={s} data-s={s ? CELL[s as GapStatus] ?? "flag" : "all"} aria-pressed={s === st} onClick={() => put({ st: s })}><i />{s === "In training" ? "Course in Progress" : s || "All results"} <b>({fmtNum(live.filter(r => matches(r, s)).length)})</b></button>)}</div>
            {!mx && <span className="gap-search"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              <input className="sel search" type="search" placeholder="Search learner" aria-label="Search learner" value={find} onChange={e => setFind(e.target.value)} /></span>}</div>
          {!mx ? <DataTable label="Learner results" query="" size={10} sort0={6} desc0 rows={live.filter(r => matches(r, st) && (st !== ALLP || ls.some(rs => rs[0].learner.id === r.learner.id)) && r.learner.name.toLowerCase().includes(find.trim().toLowerCase()))} cols={ldCols(open, true)} onRow={setCell} /> : <>
          <div className="scroll-grid gap-matrix"><table>
            <thead><tr><th>Learner</th>{api.DOMAINS.map(dn => <th key={dn}>{dn}<small>Benchmark {bench(dn)}</small></th>)}</tr></thead>
            <tbody>{shown.map((rs, li) => <tr key={rs[0].learner.id}>
              <td><button className="btn-text" onClick={() => open(rs[0].learner)}>{rs[0].learner.name}</button><small>{rs[0].learner.position} · {rs[0].learner.branch}</small></td>
              {api.DOMAINS.map((dn, di) => {
                const r = rs.find(x => x.domain === dn), s = r?.g.status ?? "No data", dim = !!st && (!r || !matches(r, st));
                const label = s === "No data" ? "No data" : s === "In training" ? "In training" : s === "Not passed" ? "Not passed" : r!.g.after ? `${r!.g.after.toFixed(1)} pts short` : "Met";
                const val = s === "No data" || s === "In training" || r!.g.post === null ? null : Math.round(r!.g.post);
                const tip = <span className="tip" aria-hidden><span className="tip-muted">{rs[0].learner.name} · {dn}</span>{val !== null ? <span><b style={{ fontSize: 22 }}>{val}%</b> of {sc(r!.g.R)}</span> : <b className={`gap-tip-ico ${CELL[s]}`}>{s === "In training" ? "•••" : "—"}</b>}<span>{label}</span></span>;
                const cls = `cover-cell gap-mx has-tip ${CELL[s]}${dim ? " dim" : ""}${di >= api.DOMAINS.length - 2 ? " tip-left" : ""}`;
                return <td key={dn}>{r && s !== "No data"
                  ? <button className={cls} style={{ ["--d" as string]: `${(li + di) * 15}ms` }} onClick={() => setCell(r)} aria-label={`${rs[0].learner.name}, ${dn}: ${val ?? ""} ${label}`}>{tip}</button>
                  : <span className={cls} tabIndex={0} aria-label={`${rs[0].learner.name}, ${dn}: no data`}>{tip}</span>}</td>;
              })}
            </tr>)}</tbody>
          </table></div>
          {!ls.length && <None>No learners match this filter</None>}
          <div className="pager"><span className="muted">{ls.length ? `${p * PAGE + 1}–${Math.min(ls.length, p * PAGE + PAGE)} of ${fmtNum(ls.length)} learners` : "0 learners"}</span>
            {last > 0 && <nav className="pages" aria-label="Learner pages">
              <button disabled={p === 0} onClick={() => setPage(p - 1)} aria-label="Previous page">‹</button>
              {Array.from({ length: last + 1 }, (_, n) => n).filter(n => Math.abs(n - p) <= 2).map(n => <button key={n} aria-current={n === p ? "page" : undefined} onClick={() => setPage(n)}>{n + 1}</button>)}
              <button disabled={p >= last} onClick={() => setPage(p + 1)} aria-label="Next page">›</button>
            </nav>}</div>
        </>}</>;
      }}
    </Card>
    {cell && <CellDrawer r={cell} onClose={() => setCell(null)} open={open} />}
  </div>;
}

function CellDrawer({ r, onClose, open }: { r: LD; onClose: () => void; open: (l: GapLearner) => void }) {
  return <Overlay side xClose title={<span className="gap-dr-title">{r.learner.name}<small>{r.learner.position} · {r.learner.branch}</small></span>} onClose={onClose}>
    <div className="gap-dr-band"><span className={`gap-dr-st ${CELL[r.g.status]}`}><i />{r.g.status}</span><span className="muted">{r.g.post !== null && <>Score {Math.round(r.g.post)}{r.g.R !== null && ` of ${Math.round(r.g.R)}`} · </>}{r.g.pre !== null && <>started at {Math.round(r.g.pre)} · </>} {r.courses.length} course{r.courses.length === 1 ? "" : "s"}</span></div>
    <div className="gap-stats spread">
      <div><span className="muted">Current</span><b>{sc(r.g.post)}</b></div>
      <div><span className="muted">Required</span><b>{sc(r.g.R)}</b></div>
      <div><span className="muted">Starting</span><b>{sc(r.g.pre)}</b></div>
      <div><span className="muted">Gap closed</span><b>{pct0(r.g.closure)}</b></div>
    </div>
    <CourseTable rows={r.courses} slim />
    <button className="btn-primary gap-dr-cta" onClick={() => { onClose(); open(r.learner); }}>View Learner Profile <Arrow /></button>
  </Overlay>;
}

const SLIM = ["Course", "Pre", "Final", "Gap after", "Status"];
const CourseTable = ({ rows, slim }: { rows: CourseRow[]; slim?: boolean }) => <DataTable label="Courses" query="" size={slim ? 50 : 6} rows={rows} cols={([
  { h: "Course", v: r => r.course.name, cell: r => <>{r.course.name}{r.retention !== null && <div className="muted">Retention check (retake pre-test): {r.retention}%</div>}</>, sort: true },
  { h: "Pre", v: r => r.pre, cell: r => `${r.pre}%`, sort: true },
  { h: "Final", v: r => r.post ?? -1, cell: r => sc(r.post), sort: true },
  { h: "Gain", v: r => r.g.gain ?? -999, cell: r => signed(r.g.gain), sort: true },
  { h: "Gap after", v: r => r.g.after ?? -1, cell: r => pts(r.g.after), sort: true },
  { h: "Gap closed", v: r => r.g.closure ?? -1, cell: r => (r.post !== null && r.g.closure === null ? <span className="muted" title="No starting gap">—</span> : pct0(r.g.closure)), sort: true },
  { h: "Attempts", v: r => r.attempts, sort: true },
  { h: "Enrolled", v: r => r.enrolledAt, sort: true },
  { h: "Benchmark / pass", v: r => r.benchmark, cell: r => `${r.benchmark}% / ${r.passMark}%` },
  { h: "Status", v: r => STATUS_ORDER.indexOf(r.g.status), cell: r => <Chip s={r.g.status} />, sort: true },
  { h: "Flags", v: r => "", cell: r => [r.g.alreadyProficient && "Already proficient", r.g.regressed && "Regressed"].filter(Boolean).join(", ") || <span className="muted">—</span> },
] as Col<CourseRow>[]).filter(c => !slim || SLIM.includes(c.h))} />;

// ======================= E. Learner profile =======================
// Client layout: all domains on the left; selected domain, its courses and the selected course's knowledge areas on the right.
type PCourse = { course: GapCourse; r?: CourseRow };
const COUNTS: GapStatus[] = ["Proficient", "Passed, gap remains", "Not passed", "In training"];
const COUNT_C: Partial<Record<GapStatus, string>> = { Proficient: "var(--success)", "Passed, gap remains": "var(--c-amber)", "Not passed": "var(--c-orange)", "In training": "var(--primary-500)" };
const photo = (l: GapLearner) => `https://i.pravatar.cc/120?u=${l.id}`;
type Counts = Record<string, number>;
const countsOf = (rows: LD[]): Counts => Object.fromEntries(COUNTS.map(s => [s, rows.filter(r => r.g.status === s).length]));
function Profile({ d, learner, all, queue, qLabel, pd, pc, put, back, q }: { d: GapData; learner: GapLearner; all: GapLearner[]; queue: GapLearner[]; qLabel: string; pd: string; pc: string; put: Put; back: string; q: Async<LD[]> }) {
  const lq: Async<LD[]> = { ...q, data: q.data ? build(d, [learner]) : null };
  const rows = lq.data ?? [];
  const counts = useMemo(() => { const m = new Map<number, Counts>(); const b = build(d, all); for (const l of all) m.set(l.id, countsOf(b.filter(r => r.learner.id === l.id))); return m; }, [d, all]);
  const i = queue.findIndex(l => l.id === learner.id);
  const [dir, setDir] = useState<"l" | "r" | "">(""), [pick, setPick] = useState(false), [peek, setPeek] = useState<GapLearner | null>(null);
  const go = (l: GapLearner | undefined, dr: "l" | "r" | "") => { if (!l) return; setDir(dr); setPick(false); setPeek(null); put({ lr: String(l.id), pd: "", pc: "" }); };
  const shown = peek ? counts.get(peek.id)! : countsOf(rows);
  const mine = countsOf(rows);
  return <>
    <Back to={back} onClick={() => put({ lr: "", pd: "", pc: "" }, true)} />
    <div className="grid gap-profile">
      <section className="card c12 gap-who" data-seen="">
        <div key={learner.id} className={`gap-who-id slide-${dir || "n"}`}>
          <span className="gap-who-ring"><img className="gap-avatar" src={photo(learner)} alt={learner.name} /></span>
          <div className="gap-who-name">
            <span className="gap-who-pickwrap">
              <button className="gap-who-pick" aria-haspopup="listbox" aria-expanded={pick} onClick={() => setPick(v => !v)}><h2><Txt text={learner.name} /></h2>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg></button>
              {pick && <Picker learner={learner} all={all} queue={queue} qLabel={qLabel} counts={counts} onPeek={setPeek} onPick={l => go(l, queue.indexOf(l) < i ? "l" : "r")} onClose={() => { setPick(false); setPeek(null); }} />}
            </span>
            <p className="muted">{learner.position} · {learner.title} · {learner.branch} · {learner.department}</p>
          </div>
        </div>
        <div className="gap-who-counts">{COUNTS.map(s => <div key={s}><b>{q.status !== "ready" ? "—" : peek && shown[s] !== mine[s] ? <><s className="muted">{mine[s]}</s> <span className="ka-new" style={{ ["--d" as string]: COUNT_C[s] }}>→ {shown[s]}</span></> : mine[s]}</b><span style={{ color: COUNT_C[s] }}>{s}</span></div>)}</div>
      </section>
      <ProfileBody key={learner.id} q={lq} courses={d.courses} pd={pd} pc={pc} put={put} />
    </div>
  </>;
}

/** Status strip: share of a learner's domains per status. */
const Strip = ({ c }: { c: Counts }) => { const t = COUNTS.reduce((a, s) => a + c[s], 0); return <span className="gap-strip-mini" aria-hidden>{t ? COUNTS.map(s => c[s] ? <i key={s} style={{ flex: c[s], background: COUNT_C[s] }} /> : null) : <i style={{ flex: 1, background: "var(--neutral-100)" }} />}</span>; };

function Picker({ learner, all, queue, qLabel, counts, onPeek, onPick, onClose }: { learner: GapLearner; all: GapLearner[]; queue: GapLearner[]; qLabel: string; counts: Map<number, Counts>; onPeek: (l: GapLearner | null) => void; onPick: (l: GapLearner) => void; onClose: () => void }) {
  const [t, setT] = useState(""), ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const h = (e: MouseEvent) => { if (!ref.current?.parentElement?.contains(e.target as Node)) onClose(); }; document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h); });
  const f = (ls: GapLearner[]) => ls.filter(l => l.id !== learner.id && l.name.toLowerCase().includes(t.trim().toLowerCase()));
  const inQ = new Set(queue.map(l => l.id)), groups: [string, GapLearner[]][] = queue === all ? [["All learners", f(all)]] : [[qLabel, f(queue)], ["All learners", f(all.filter(l => !inQ.has(l.id)))]];
  const row = (l: GapLearner, i: number) => <button key={l.id} role="option" aria-selected={false} style={{ ["--n" as string]: Math.min(i, 8) + 1 }} onMouseEnter={() => onPeek(l)} onFocus={() => onPeek(l)} onClick={() => onPick(l)}>
    <img className="gap-avatar" src={photo(l)} alt="" /><span><b>{l.name}</b><small>{l.position} · {l.branch}</small></span><Strip c={counts.get(l.id)!} /></button>;
  return <div ref={ref} className="ms-pop gap-search-pop gap-picker" role="listbox" aria-label="Switch learner" onMouseLeave={() => onPeek(null)} onKeyDown={e => e.key === "Escape" && onClose()}>
    <span className="gap-search"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input className="sel search" type="search" autoFocus placeholder="Search learner" aria-label="Search learner" value={t} onChange={e => setT(e.target.value)} /></span>
    <div className="gap-picker-list">{groups.map(([h, ls]) => ls.length ? <div key={h}><span className="gap-search-head">{h} · {fmtNum(ls.length)}</span>{ls.slice(0, 50).map(row)}</div> : null)}
      {groups.every(([, ls]) => !ls.length) && <span className="muted" style={{ padding: 8 }}>No learner matches</span>}</div>
  </div>;
}

const byNeed = (a: LD, b: LD) => STATUS_ORDER.indexOf(a.g.status) - STATUS_ORDER.indexOf(b.g.status) || (b.g.after ?? 0) - (a.g.after ?? 0);
function ProfileBody({ q, courses, pd, pc, put }: { q: Async<LD[]>; courses: GapCourse[]; pd: string; pc: string; put: Put }) {
  const res = q.data ?? [], sel = api.DOMAINS.includes(pd) ? pd : [...res].sort(byNeed)[0]?.domain ?? api.DOMAINS[0];
  const r = res.find(x => x.domain === sel), g = r?.g;
  const pcs: PCourse[] = courses.filter(c => c.domain === sel).map(course => ({ course, r: r?.courses.find(x => x.courseId === course.id) }));
  const cur = pcs.find(x => x.course.id === pc) ?? pcs.find(x => x.r?.areaFinal) ?? pcs.find(x => x.r) ?? pcs[0];
  const [hov, setHov] = useState("");
  const hp = cur && hov !== cur.course.id ? pcs.find(x => x.course.id === hov) : undefined;
  const ghost = hp?.r?.areaFinal?.map(areaScore);
  const list = api.DOMAINS.map(dn => ({ dn, r: res.find(x => x.domain === dn) })).sort((a, b) => (a.r ? 0 : 1) - (b.r ? 0 : 1) || (b.r?.g.after ?? 0) - (a.r?.g.after ?? 0));
  return <>
    <Card className="c4 gap-pdom-card" i={1} q={q} skeleton={600} title="Domains" sub={`All ${api.DOMAINS.length} domains · largest gap first`}>
      {() => <div className="gap-pdoms">{list.map(({ dn, r: x }, i) => {
        const has = !!x?.g.n, xg = x?.g;
        return <button key={dn} className="gap-pdom" aria-pressed={dn === sel} onClick={() => put({ pd: dn, pc: "" })}>
          <span className="gap-pdom-top"><b>{dn}</b>{x ? <Chip s={x.g.status} /> : <span className="chip outline">Not enrolled</span>}</span>
          {has && <span className="db-track" style={{ ["--i" as string]: i, ["--c" as string]: x!.g.status === "Not passed" ? "var(--c-orange)" : "var(--secondary-600)" }} aria-label={`Before ${sc(xg!.pre)}, now ${sc(xg!.post)}, required ${sc(xg!.R)}`}>
            <span className="db-base" />
            <span className="db-bar" style={{ left: x_(Math.min(xg!.pre!, xg!.post!)), width: `${Math.abs(xg!.post! - xg!.pre!)}%` }} />
            {xg!.R! > xg!.post! && <span className="db-rest" style={{ left: x_(xg!.post!), width: `${xg!.R! - xg!.post!}%` }} />}
            <span className="db-dot pre" style={{ left: x_(xg!.pre!) }} /><span className="db-dot post" style={{ left: x_(xg!.post!) }} /><span className="db-req" style={{ left: x_(xg!.R!) }} />
          </span>}
          <small className="muted">{!x ? "No course taken in this domain" : !has ? `${x.courses.map(c => c.course.name).join(", ")} · pre-test ${sc(avg(x.courses.map(c => c.pre)))}` : `${x.courses.map(c => c.course.name).join(", ")} · ${xg!.after ? `${pts(xg!.after)} short` : "met"}`}</small>
        </button>;
      })}</div>}
    </Card>
    <div className="c8 gap-pright" style={{ ["--s" as string]: (cur?.r && COUNT_C[cur.r.g.status]) || "var(--neutral-400)" }}>
      <Card i={2} q={q} skeleton={320} title={sel}
        tools={<div className="stat-line">{r?.flags.map(f => <span key={f} className="chip neutral">{f}</span>)}<span className="muted">Domain · benchmark {sc(g?.R ?? avg(pcs.map(x => x.r?.benchmark ?? NaN).filter(v => !isNaN(v))))}</span></div>}>
        {() => <>
          {g?.n ? <div className="gap-stats spread">
            <div><span className="muted">Starting level</span><b>{sc(g.pre)} <small className="muted">(Level {level(g.pre!)})</small></b></div>
            <div><span className="muted">Current level</span><b>{sc(g.post)} <small className="muted">(Level {level(g.post!)})</small></b></div>
            <div><span className="muted">Required level</span><b>{sc(g.R)} <small className="muted">(Level {level(g.R!)})</small></b></div>
            <div><span className="muted">Gap closed</span><b>{g.closure === null ? "—" : pct0(g.closure)} <small className="muted">({pts(g.before)} → {pts(g.after)})</small></b></div>
          </div> : null}
          {pcs.length ? <div onMouseOver={e => setHov((e.target as HTMLElement).closest("tr")?.querySelector<HTMLElement>("[data-pc]")?.dataset.pc ?? "")} onMouseLeave={() => setHov("")}><DataTable label="Courses in this domain" query="" size={50} rows={pcs} onRow={x => { put({ pc: x.course.id }); requestAnimationFrame(() => document.getElementById("gap-areas")?.scrollIntoView({ behavior: "smooth", block: "nearest" })); }} cols={[
            { h: "Course", v: x => x.course.name, cell: x => <span data-pc={x.course.id} className={`gap-pc${x === cur ? " on" : ""}`} style={{ ["--d" as string]: (x.r && COUNT_C[x.r.g.status]) || "var(--neutral-400)" }}><i className="gap-pc-dot" />{x.course.name}</span> },
            { h: "Pre", v: x => x.r?.pre ?? -1, cell: x => (x.r ? `${x.r.pre}%` : "—") },
            { h: "Final", v: x => x.r?.post ?? -1, cell: x => sc(x.r?.post ?? null) },
            { h: "Gap after", v: x => x.r?.g.after ?? -1, cell: x => (x.r?.post != null ? pts(x.r.g.after) : "—") },
            { h: "Closed", v: x => x.r?.g.closure ?? -1, cell: x => (x.r?.post != null ? pct0(x.r.g.closure) : "—") },
            { h: "Attempts", v: x => x.r?.attempts ?? 0, cell: x => (x.r?.post != null ? x.r.attempts : "—") },
            { h: "Status", v: x => (x.r ? STATUS_ORDER.indexOf(x.r.g.status) : 99), cell: x => (x.r ? <Chip s={x.r.g.status} /> : <span className="chip outline">Not enrolled</span>) },
            { h: "", v: () => "", cell: x => <span className="gap-pc-go">{x === cur ? "Showing below" : "View areas ↓"}</span> },
          ] as Col<PCourse>[]} /></div> : <None>No courses in this domain</None>}
        </>}
      </Card>
      {cur && <span key={`l${cur.course.id}`} className="gap-link" aria-hidden />}
      {cur && <Card id="gap-areas" className={`gap-areas${hp ? " previewing" : ""}`} i={3} q={q} skeleton={260} title={<>Knowledge areas: <span key={cur.course.id} className="gap-wipe"><i className="gap-sdot" />{cur.course.name}</span></>}
        sub={cur.r?.areaFinal ? `Latest final attempt · ${cur.r.areaFinal.reduce((t, v) => t + v, 0)} of ${cur.course.areas.length * 5} correct · 5 questions per area, 1 in the pre-test` : cur.r ? "In training" : "Not enrolled"}>
        {() => {
          const c = cur.r;
          if (!c) return <None>This learner has not taken this course</None>;
          if (!c.areaFinal) return <None>Pre-test score {c.pre}%. Knowledge areas appear after the final assessment.</None>;
          const weak = cur.course.areas.filter((_, i) => areaScore(c.areaFinal![i]) < c.benchmark);
          return <>
            <div key={cur.course.id} style={hp ? { ["--d" as string]: (hp.r && COUNT_C[hp.r.g.status]) || "var(--neutral-400)" } : undefined}><KnowledgeAreas course={cur.course} rs={[c]} ghost={ghost} /></div>
            <p className="gap-focus"><Icon.info />{weak.length ? `Suggested focus: ${weak.join(", ")}. ${weak.length === 1 ? "This area is" : "These areas are"} below the benchmark. Assign a refresher or coaching.` : "All knowledge areas are at or above the benchmark. No action needed."}</p>
          </>;
        }}
      </Card>}
    </div>
  </>;
}
const x_ = x;

// ======================= Download report (modal → optional A4 preview) =======================
type RType = "org" | "groups" | "domain" | "list" | "learner";
type Sec = "kpis" | "domains" | "groups" | "actions" | "learners" | "areas";
type Fmt = "pdf" | "xls" | "csv";
type Table = { key: Sec; title: string; head: string[]; rows: (string | number)[][] };
const SECS: [Sec, string][] = [["kpis", "Summary KPIs"], ["domains", "Gap by domain"], ["groups", "Group comparison"], ["actions", "Priority actions"], ["learners", "Learner details"], ["areas", "Knowledge areas"]];
const DEF: Record<RType, Sec[]> = { org: ["kpis", "domains", "groups", "actions"], groups: ["kpis", "groups"], domain: ["kpis", "actions", "learners", "areas"], list: ["learners"], learner: ["kpis", "domains", "actions", "areas"] };
const FMTS: [Fmt, string, string, string][] = [
  ["pdf", "PDF", "var(--c-orange)", "A4 report with the logo, scope, date, tables and a short guide to reading it."],
  ["xls", "Excel", "var(--success)", "One sheet per selected section. Raw rows, ready for pivot tables."],
  ["csv", "CSV", "var(--primary-500)", "One flat file, one row per learner per domain, with all scores and statuses."],
];
const FileIco = ({ t, c }: { t: string; c: string }) => <svg className="rep-file" viewBox="0 0 34 40" width="14" height="17" aria-hidden>
  <path d="M5 1.5h16.5L31 11v25.5a2.5 2.5 0 0 1-2.5 2.5h-23A2.5 2.5 0 0 1 3 36.5V4a2.5 2.5 0 0 1 2-2.5z" fill="var(--neutral-0)" stroke="var(--neutral-300)" strokeWidth="1.5" />
  <path d="M21.5 1.5V9a2 2 0 0 0 2 2H31" fill="none" stroke="var(--neutral-300)" strokeWidth="1.5" />
  <rect x="0" y="19" width="25" height="13" rx="3.5" fill={c} /><text x="12.5" y="28.6" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#fff" fontFamily="Outfit, sans-serif">{t}</text></svg>;
const UserIco = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>;
// right-align the number columns
const NUM = (h: string, j: number) => (j && /^(Learners|Results|Required|Before|After|Gap left|Closed|Proficient|Score|Avg|Benchmark)/.test(h) ? "n" : undefined);
const EyeIco = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>;
const day = (s: string | Date) => new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** Report tables for the chosen sections; the same tables feed the PDF sheet and the Excel workbook. */
function tables(secs: Sec[], rs: LD[], size: number, dim: Dim, scoped: GapLearner[]): Table[] {
  const s = summary(rs), dl = DIMS.find(x => x[0] === dim)![1];
  const need = rs.filter(r => r.g.status === "Not passed" || r.g.status === "Passed, gap remains").sort(byNeed);
  const areas = new Map<string, CourseRow[]>();
  for (const c of rs.flatMap(r => r.courses)) if (c.areaFinal) areas.set(c.course.id, [...(areas.get(c.course.id) ?? []), c]);
  const T: Record<Sec, () => Omit<Table, "key">> = {
    kpis: () => ({ title: "Summary", head: ["Measure", "Value"], rows: [["Learners with results", `${s.learnersWith.size} of ${size}`], ["Results at or above benchmark", s.profAll], ["Starting gap closed", pct0(s.closure)], ["Learners needing coaching", s.coaching], ["Results below pass mark", rs.filter(r => r.g.status === "Not passed").length]] }),
    domains: () => ({ title: "Gap by domain", head: ["Domain", "Learners", "Required", "Before", "After", "Gap left", "Closed", "Proficient"],
      rows: domainRows(rs, size).filter(x => x.withData).sort((a, b) => (b.avgAfter ?? 0) - (a.avgAfter ?? 0)).map(x => [x.domain, x.withData, sc(x.R), sc(x.pre), sc(x.post), pts(x.avgAfter), pct0(x.closure), pct0(x.proficientPct)]) }),
    groups: () => ({ title: `Group comparison by ${dl.toLowerCase()}`, head: [dl, "Learners", "Results", "Proficient", "Avg gap left", "Closed"],
      rows: OPTS[dim].map(g => { const x = groupGap(rs.filter(r => r.learner[dim] === g).map(r => r.g), scoped.filter(l => l[dim] === g).length); return [g, x.groupSize, x.withData, pct0(x.proficientPct), pts(x.avgAfter), pct0(x.closure)]; }) }),
    actions: () => ({ title: need.length > 10 ? `Priority actions: top 10 of ${need.length}` : "Priority actions", head: ["Learner", "Branch", "Domain", "Score", "Status"],
      rows: need.slice(0, 10).map(r => [r.learner.name, r.learner.branch, r.domain, sc(r.g.post), r.g.status === "Not passed" ? "Not passed" : `Passed, gap ${pts(r.g.after)}`]) }),
    learners: () => ({ title: "Learner details", head: ["Learner", "Job position", "Branch", "Domain", "Score", "Required", "Gap left", "Status"],
      rows: rs.filter(r => r.g.status !== "No data").sort(byNeed).map(r => [r.learner.name, r.learner.position, r.learner.branch, r.domain, sc(r.g.post), sc(r.g.R), pts(r.g.after), r.g.status]) }),
    areas: () => ({ title: "Knowledge areas", head: ["Course", "Knowledge area", "Avg score", "Benchmark", "Flag"],
      rows: [...areas.values()].flatMap(cs => { const bm = avg(cs.map(c => c.benchmark))!; return cs[0].course.areas.map((a, i) => { const v = avg(cs.map(c => areaScore(c.areaFinal![i])))!; return [cs[0].course.name, a, `${(v / 20).toFixed(1)} / 5`, sc(bm), v < bm ? "Weak" : ""]; }); }) }),
  };
  return SECS.filter(([k]) => secs.includes(k)).map(([k]) => ({ key: k, ...T[k]() }));
}

function save(file: string, body: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type })); a.download = file; a.click();
}
// ponytail: SpreadsheetML 2003 (.xls), opens in Excel with one sheet per section; real .xlsx comes from the API.
function downloadXls(file: string, ts: Table[]) {
  const e = (v: unknown) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const row = (r: (string | number)[]) => `<Row>${r.map(c => `<Cell><Data ss:Type="${typeof c === "number" ? "Number" : "String"}">${e(c)}</Data></Cell>`).join("")}</Row>`;
  save(file, `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">${ts.map(t =>
    `<Worksheet ss:Name="${e(t.title.replace(/[:\\/?*[\]]/g, "").slice(0, 31))}"><Table>${[t.head, ...t.rows].map(row).join("")}</Table></Worksheet>`).join("")}</Workbook>`, "application/vnd.ms-excel");
}

function Report({ d, rows, scoped, dim, dom, grp, learner, st, f, type0, scope, onClose }: { d: GapData; rows: LD[]; scoped: GapLearner[]; dim: Dim; dom: string; grp: string; learner?: GapLearner; st: string; f: AnalyticsFilters; type0: RType; scope: string[]; onClose: () => void }) {
  const [type, setType] = useState<RType>(type0), [fmt, setFmt] = useState<Fmt>("pdf"), [secs, setSecs] = useState<Sec[]>(DEF[type0]), [preview, setPreview] = useState(false);
  const dl = DIMS.find(x => x[0] === dim)![1];
  const TYPES: [RType, string, string, () => ReactNode, boolean][] = [
    ["org", "Organisation summary", "KPIs, gap by domain, priority actions", Icon.chart, true],
    ["groups", "Group comparison", `By ${dl.toLowerCase()}, all domains`, Icon.grid, true],
    ["domain", "Domain report", dom ? `${dom}: courses, areas, learners` : "Open a domain to report on it", Icon.target, !!dom],
    ["list", "Learner list", "One row per learner per domain", Icon.test, true],
    ["learner", "Individual learner", learner ? `${learner.name}: full profile` : "Open a learner profile first", UserIco, !!learner],
  ];
  const rs = type === "learner" && learner ? build(d, [learner]) : type === "domain" ? rows.filter(r => r.domain === dom && (!grp || r.learner[dim] === grp)) : type === "list" ? rows.filter(r => matches(r, st)) : rows;
  const size = type === "learner" ? 1 : scoped.length;
  const ts = tables(secs, rs, size, dim, scoped);
  const who = type === "learner" ? learner!.name : type === "domain" ? `${dom}${grp ? ` · ${grp}` : ""}` : scope.join(" · ") || "All learners";
  const period = `${day(f.from)} – ${day(f.to)}`;
  const file = `knowledge-gap-${type}-${(type === "learner" ? learner!.name : type === "domain" ? dom : "report").replace(/[^\w-]+/g, "-").toLowerCase()}-${f.from}_${f.to}`;
  const pick = (t: RType) => { setType(t); setSecs(DEF[t]); };

  function download() {
    if (fmt === "pdf") { const t = document.title; document.title = file; window.print(); document.title = t; return; }
    if (fmt === "xls") downloadXls(`${file}.xls`, ts);
    else downloadCsv(`${file}.csv`, type === "groups" ? [["Group", "Domain", "Proficient %", "Avg gap left (pts)", "Gap closed %", "Learners with results", "Learners in group"],
      ...OPTS[dim].flatMap(g => domainRows(rs.filter(r => r.learner[dim] === g), scoped.filter(l => l[dim] === g).length).map(x => [g, x.domain, x.proficientPct?.toFixed(1) ?? "", x.avgAfter?.toFixed(1) ?? "", x.closure?.toFixed(1) ?? "", x.withData, x.groupSize]))]
      : type === "org" ? [["Domain", "Learners with results", "Learners", "Required %", "Before %", "After %", "Gap left (pts)", "Gap closed %", "Proficient %", "Proficient learners", "In training"],
        ...domainRows(rs, size).map(x => [x.domain, x.withData, x.groupSize, x.R?.toFixed(1) ?? "", x.pre?.toFixed(1) ?? "", x.post?.toFixed(1) ?? "", x.avgAfter?.toFixed(1) ?? "", x.closure?.toFixed(1) ?? "", x.proficientPct?.toFixed(1) ?? "", x.proficient, x.inTraining])]
      : ldCsv(rs));
    toast("Report downloaded"); onClose();
  }
  const F = FMTS.find(x => x[0] === fmt)!, empty = fmt !== "csv" && !secs.length;

  const sheet = <article className="rep-sheet">
    <header className="rep-sheet-head">
      <div className="logo"><span className="logo-mark">h</span><span>human edge<i>.</i></span></div>
      <div className="rep-meta">Generated {day(new Date())}<br />by HR Admin · HumanEdge LMS</div>
    </header>
    <h1>Knowledge Gap Analysis Report</h1>
    <p className="rep-sub">{period} · {who} · {fmtNum(size)} learner{size === 1 ? "" : "s"}</p>
    {ts.map((t, i) => <section key={t.key}>
      <h2><span>{i + 1}</span>{t.title}</h2>
      {t.key === "kpis" ? <dl className="rep-kpis">{t.rows.map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl>
        : !t.rows.length ? <p className="muted">No results in this scope.</p>
        : <table><thead><tr>{t.head.map((h, j) => <th key={h} className={NUM(h, j)}>{h}</th>)}</tr></thead>
          <tbody>{t.rows.map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j} className={NUM(t.head[j], j)}>{t.head[j] === "Status" ? <span className={`chip ${c === "Not passed" ? "warn" : c === "Proficient" ? "success" : "neutral"}`}>{c}</span>
            : t.head[j] === "Flag" && c ? <span className="chip warn">{c}</span> : c}</td>)}</tr>)}</tbody></table>}
    </section>)}
    <aside className="rep-guide"><b><Icon.info />How to read this report</b>
      <p>Before = average pre-test score. After = average latest final score. Gap left = points still missing to the course benchmark. Closed = share of the starting gap closed by training. Proficient = learners at or above the benchmark.</p></aside>
    <footer className="rep-sheet-foot"><span>Confidential · For internal HR use</span><span>Knowledge Gap Analysis · {period}</span></footer>
  </article>;

  return <Overlay xClose onClose={onClose} title={<span className="rep-title">{preview ? "Report preview" : "Download report"}<small>{preview ? `A4 · ${ts.length} section${ts.length === 1 ? "" : "s"} · ${who}` : "The report uses the filters set on the page."}</small></span>}>
    <div className={`rep${preview ? " rep-preview" : ""}`}>
      {!preview && <div className="rep-body">
        <fieldset><legend className="rep-label">Report type</legend>
          <div className="rep-grid" role="radiogroup" aria-label="Report type">{TYPES.map(([k, l, sub, Ico, ok]) =>
            <button key={k} type="button" role="radio" className="rep-opt" aria-checked={type === k} disabled={!ok} onClick={() => pick(k)}>
              <span className="rep-ico"><Ico /></span><span className="rep-txt"><b>{l}</b><small>{sub}</small></span><i className="rep-radio" /></button>)}</div>
        </fieldset>
        <div><div className="rep-row"><span className="rep-label">Format</span><span className="rep-note">{F[3]}</span></div>
          <div className="seg rep-seg" role="radiogroup" aria-label="Format">{FMTS.map(([k, l, c]) =>
            <button key={k} type="button" role="radio" aria-checked={fmt === k} aria-pressed={fmt === k} onClick={() => setFmt(k)}><FileIco t={k === "xls" ? "XLS" : l} c={c} />{k === "xls" ? "Excel (.xlsx)" : l}</button>)}</div>
        </div>
        <fieldset><legend className="rep-label">Scope</legend>
          <div className="rep-scope"><span className="rep-scope-ico"><Icon.users /></span>
            <span className="rep-txt"><b>{who}</b><small>{period} · {fmtNum(size)} learner{size === 1 ? "" : "s"}</small></span>
            <span className="rep-lock"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>From page filters</span></div>
        </fieldset>
        <fieldset disabled={fmt === "csv"}><legend className="rep-label">Include</legend>
          <div className="rep-checks">{SECS.map(([k, l]) => <label key={k} className="rep-check"><input type="checkbox" checked={fmt === "csv" || secs.includes(k)} onChange={e => setSecs(e.target.checked ? [...secs, k] : secs.filter(x => x !== k))} />{l}</label>)}</div>
          {fmt === "csv" && <p className="rep-note">CSV is one flat table, so sections don't apply.</p>}
        </fieldset>
      </div>}
      {/* the A4 sheet: shown in preview, otherwise rendered for print only */}
      <div className={`rep-pages${preview ? "" : " rep-print"}`}>{sheet}</div>
      <footer className="rep-foot">
        {preview ? <button className="btn-text back" onClick={() => setPreview(false)}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m15 18-6-6 6-6" /></svg>Back to report options</button>
          : <span className="muted">{fmt === "csv" ? "1 table" : `${secs.length} section${secs.length === 1 ? "" : "s"}`} · {F[1]}</span>}
        <div className="rep-actions">
          {!preview && fmt === "pdf" && <button className="btn-ghost" disabled={empty} onClick={() => setPreview(true)}><EyeIco />Preview</button>}
          <button className="btn-primary" disabled={empty} onClick={download}><Icon.download /><Txt text={`Download ${F[1]}`} /></button>
        </div>
      </footer>
    </div>
  </Overlay>;
}
