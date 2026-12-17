// Development Plans (HR Admin, one organization). Spec "LMS Learning Path Logic" (9 Dec 2026); engine in analytics/idp.ts.
//   Plans            every employee's plan status, filters, KPI drill-downs
//   Employee plan    required domains (current vs required level), courses per domain, mandatory, not-required leftovers.
//                    HR reviews the generated plan: add, replace or remove a course, set due dates, close leftovers, remind
//   Missing courses  live courses per domain and level, how many employees each catalog gap holds up; HR requests the course
//   Requirements     drawer: the domains each department needs; saving re-runs the engine for that department
// State lives in the URL: view, e (employee), dm (plan row), q, dp, jp, st.
import { useMemo, useState, type ReactNode } from "react";
import type { Put } from "./main";
import { Card, CountUp, DataTable, downloadCsv, Explain, Icon, Info, Overlay, toast, Txt, type Async, type Col } from "./ui";
import { burst } from "./burst";
import * as I from "./analytics/idp";
import type { Assignment, Employee, Path } from "./analytics/idp";
import { SERIES } from "./analytics/lca";

const ready = <T,>(data: T): Async<T> => ({ status: "ready", data, retry: () => {} });
const date = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
const photo = (e: Employee) => `https://i.pravatar.cc/120?u=idp${e.id}`;
const lvl = (l: I.Lvl | -1 | undefined) => (l === undefined ? "Not assessed" : l === -1 ? "Below Beginner" : I.LEVELS[l]);
const posLevel = (p: string) => I.POSITIONS.find(x => x.name === p)!.level;
const T = I.TODAY;
const late = (a: Assignment) => !a.notRequired && I.overdue(a, T);
const REASON: Record<I.Reason, [string, string]> = { gap: ["Skill gap", "ps-chip-blue"], mandatory: ["Mandatory", "neutral"], baseline: ["Baseline", "outline"], self: ["Self-enrolled", "outline"], hr: ["Added by HR", "outline"] };

// ======================= HR changes =======================
// ponytail: module-level store so HR changes survive switching pages (Learning Curves writes here too). The real API replaces it.
type Store = { emps: Employee[]; req: I.DeptReq; asked: Record<string, string> };
let store: Store = { emps: I.EMPLOYEES, req: I.DEPT_REQ, asked: {} };
export function useIdp() {
  const [s, setS] = useState(store);
  return [s, (next: Store) => setS(store = next)] as const;
}
export const withEmp = (s: Store, e: Employee): Store => ({ ...s, emps: s.emps.map(x => (x.id === e.id ? e : x)) });
/** HR adds a course, or replaces one: marked "Added by HR"; a replaced or removed course is never re-added by the engine. */
export const addCourse = (e: Employee, course: string, dueBy: string | null, replace?: Assignment): Employee => ({
  ...e, skip: [...(e.skip ?? []).filter(c => c !== course), ...(replace ? [replace.course] : [])],
  assignments: [...e.assignments.filter(a => a !== replace), { course, reason: "hr", assignedOn: T, startBy: I.addDays(T, I.START_DAYS), dueBy, status: "Not started" }],
});
const removeCourse = (e: Employee, a: Assignment): Employee => ({ ...e, skip: [...(e.skip ?? []), a.course], assignments: e.assignments.filter(x => x !== a) });
/** New department requirements: re-run the engine for its employees (adds only; courses no longer needed become leftovers). */
function applyReq(s: Store, dept: string, domains: string[]) {
  const req = { ...s.req, [dept]: domains }, r = { n: 0, added: 0, base: 0, dropped: 0 };
  const emps = s.emps.map(e => {
    if (e.department !== dept) return e;
    const x = { ...e, assignments: e.assignments.map(a => ({ ...a })) }, before = e.assignments.length;
    const p = I.recompute(x, T, I.requirements(dept, e.position, req));
    r.n++; r.added += x.assignments.length - before;
    r.base += p.baseline.length - I.pathOf(e, I.requirements(dept, e.position, s.req)).baseline.length;
    r.dropped += x.assignments.filter((a, i) => a.notRequired && !e.assignments[i]?.notRequired).length;
    return x;
  });
  return { ...r, s: { ...s, req, emps } };
}

// Plan status, worst first. Colour rule: needs attention orange, on track blue, achieved green, none grey.
type St = "Overdue" | "Baseline pending" | "On track" | "No course yet" | "Plan complete";
const ST: Record<St, string> = { Overdue: "warn", "Baseline pending": "outline", "On track": "ps-chip-blue", "No course yet": "neutral", "Plan complete": "success" };
const ORDER = Object.keys(ST) as St[];
type Row = { e: Employee; p: Path; met: number; open: Assignment[]; late: number; next: string | null; st: St };
function summarize(e: Employee, req: I.DeptReq): Row {
  const p = I.pathOf(e, I.requirements(e.department, e.position, req)), open = e.assignments.filter(a => a.status !== "Completed" && !a.notRequired), n = open.filter(late).length;
  const next = open.map(a => a.dueBy).filter((d): d is string => !!d).sort()[0] ?? null;
  const st: St = n ? "Overdue" : p.baseline.length ? "Baseline pending" : open.length ? "On track" : p.gaps.length ? "No course yet" : "Plan complete";
  return { e, p, met: p.domains.filter(d => d.met).length, open, late: n, next, st };
}
const DRILL: [string, string, (r: Row) => boolean][] = [["gaps", "Employees with open gaps", r => r.met < r.p.domains.length], ["overdue", "Employees with overdue courses", r => r.late > 0], ["baseline", "Baseline tests pending", r => r.p.baseline.length > 0]];

// ======================= page =======================
export function IdpPage({ qs, put }: { qs: URLSearchParams; put: Put }) {
  const [s, save] = useIdp(), [modal, setModal] = useState<"" | "req" | "remind">("");
  const rows = useMemo(() => s.emps.map(e => summarize(e, s.req)), [s.emps, s.req]);
  const view = qs.get("view") === "catalog" ? "catalog" : "plans", eid = qs.get("e"), dp = qs.get("dp") ?? "", jp = qs.get("jp") ?? "", q = qs.get("q") ?? "", st = qs.get("st") ?? "";
  const filtered = !!(dp || jp || q);
  const scoped = rows.filter(r => (!dp || r.e.department === dp) && (!jp || r.e.position === jp) && (!q || r.e.name.toLowerCase().includes(q.toLowerCase())));
  const drill = DRILL.find(d => d[0] === st);
  const shown = drill ? scoped.filter(drill[2]) : scoped;
  const gaps = matrix(scoped);
  const edit = (e: Employee) => save(withEmp(s, e));
  const unreminded = shown.filter(r => r.e.remindedOn !== T);
  const emp = eid ? rows.find(r => String(r.e.id) === eid) : undefined;
  const clear = () => put({ dp: "", jp: "", q: "" });

  const kpis: [string, ReactNode, number, string | null][] = [
    ["Employees with open gaps", <Explain what="Employees with at least one required domain below the level their position needs." how="Required level comes from the position level: L4 Beginner, L3 Intermediate, L2 and L1 Advanced" />, scoped.filter(DRILL[0][2]).length, "gaps"],
    ["Overdue courses", <Explain what="Assigned courses not started within 30 days, or not finished by the due date HR set." how="Not started and today > assigned + 30 days, or not completed and today > due date" />, scoped.reduce((s, r) => s + r.late, 0), "overdue"],
    ["Baseline tests pending", <Explain what="Employees with a required domain that has no assessment result yet." how="Gap courses for that domain are assigned once the baseline result is in." />, scoped.filter(DRILL[2][2]).length, "baseline"],
    ["Missing courses", <Explain what="Domain and level pairs your employees need but the catalog has no live course for." how="Each is a course to commission. Passing that level's assessment still meets the domain." />, gaps.filter(g => g.waiting).length, null],
  ];
  const kOn = (k: string | null) => (k ? view === "plans" && st === k : view === "catalog");
  const kClick = (k: string | null) => put(k ? (kOn(k) ? { st: "" } : { st: k, view: "", e: "" }) : (kOn(k) ? { view: "" } : { view: "catalog", st: "", e: "" }), true);

  const csv = () => downloadCsv(`development-plans-${T}.csv`, [["Employee", "Department", "Position", "Course", "Domain", "Level", "Reason", "Assigned", "Start by", "Due by", "Status", "Overdue", "Not required"],
    ...shown.flatMap(({ e }) => e.assignments.map(a => { const c = I.course(a.course); return [e.name, e.department, e.position, c.title, c.domain, I.LEVELS[c.level], REASON[a.reason][0], a.assignedOn, a.startBy, a.dueBy ?? "", a.status, late(a) ? "Yes" : "", a.notRequired ? "Yes" : ""]; }))]);

  if (emp) return <div className="gap-page idp-page"><Plan r={emp} dm={qs.get("dm") ?? ""} put={put} edit={edit} /></div>;
  if (eid) return <div className="grid"><section className="card c12" data-seen=""><div className="state"><strong>Employee not found</strong><button className="btn-ghost" onClick={() => put({ e: "" }, true)}>Back</button></div></section></div>;

  return <div className="gap-page idp-page">
    <div className="page-head">
      <div><h1><Txt text="Development Plans" /></h1><p><Txt text="Courses assigned to close each employee's skill gaps for their role" delay={200} /></p></div>
      <div className="head-actions">
        <button className="btn-ghost" onClick={() => setModal("req")}>Role requirements</button>
        <button className="btn-primary" data-burst onClick={e => burst(e.currentTarget, e).then(csv)}>Export <Icon.download /></button>
      </div>
    </div>
    <div className="filters">
      <span className="gap-search"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input className="sel search" type="search" placeholder="Search employee" aria-label="Search employee" value={q} onChange={e => put({ q: e.target.value })} /></span>
      <select className="sel" aria-label="Department" value={dp} onChange={e => put({ dp: e.target.value })}><option value="">All departments</option>{I.DEPARTMENTS.map(d => <option key={d}>{d}</option>)}</select>
      <select className="sel" aria-label="Position" value={jp} onChange={e => put({ jp: e.target.value })}><option value="">All positions</option>{I.POSITIONS.map(p => <option key={p.name} value={p.name}>{p.name} (L{p.level})</option>)}</select>
      {filtered && <button className="btn-text" onClick={clear}>Clear filters</button>}
      <span className="muted gap-count">Showing {scoped.length} of {rows.length} employees</span>
    </div>
    <div className="kpi-row" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
      {kpis.map(([label, info, v, k], i) => <div key={label}><div className="kpi org-kpi kpi-click" style={{ ["--i" as string]: i }} role="button" tabIndex={0} aria-pressed={kOn(k)} onClick={() => kClick(k)} onKeyDown={e => e.key === "Enter" && kClick(k)}>
        <span className="org-kpi-ico">{[<Icon.users />, <Icon.calendar />, <Icon.test />, <Icon.book />][i]}</span>
        <span className="org-kpi-main"><span className="kpi-value"><CountUp value={v} /></span><span className="kpi-label"><Txt text={label} delay={i * 90 + 150} /></span></span>
        <Info label={label}>{info}</Info>
      </div></div>)}
    </div>
    <div className="tabs" role="tablist" aria-label="Development plan views">
      {([["plans", "Plans", Icon.users], ["catalog", "Missing courses", Icon.book]] as const).map(([k, l, Ico]) =>
        <button key={k} role="tab" aria-selected={view === k} onClick={() => put({ view: k === "plans" ? "" : k, st: "" }, true)}><Ico />{l}</button>)}
    </div>
    <div className="grid">
      {view === "catalog" ? <Catalog gaps={gaps} n={scoped.length} asked={s.asked} ask={(k, note) => { save({ ...s, asked: { ...s.asked, [k]: T } }); toast(`Course request sent${note ? " with your note" : ""}`); }} />
        : <Card className="c12" q={ready(shown)} title={drill ? drill[1] : "Employees"}
          tools={st === "overdue" || st === "baseline" ? <button className="btn-ghost" disabled={!unreminded.length} onClick={() => setModal("remind")}>{unreminded.length ? `Send reminder to ${unreminded.length}` : "All reminded today"}</button> : undefined} sub={drill ? <>{shown.length} of {scoped.length} employees · <button className="btn-text" style={{ padding: 0, fontSize: "inherit" }} onClick={() => put({ st: "" })}>Show all</button></> : "Worst status first · select an employee to open their plan"}>
          {d => <DataTable label="Employees" rows={d} size={10} sort0={7} cols={cols} onRow={r => put({ e: String(r.e.id), dm: "" }, true)} query={q} />}
        </Card>}
    </div>
    {modal === "req" && <Requirements s={s} save={save} dept0={dp} onClose={() => setModal("")} />}
    {modal === "remind" && <Remind who={unreminded.map(r => r.e)} baseline={st === "baseline"} late={st === "overdue"} onClose={() => setModal("")}
      onSend={() => { const ids = new Set(unreminded.map(r => r.e.id)); save({ ...s, emps: s.emps.map(e => (ids.has(e.id) ? { ...e, remindedOn: T } : e)) }); toast(`Reminder sent to ${ids.size} employees`); setModal(""); }} />}
  </div>;
}

/** Reminder to one or many employees: an editable message, then send. */
function Remind({ who, baseline, late, onSend, onClose }: { who: Employee[]; baseline: boolean; late?: boolean; onSend: () => void; onClose: () => void }) {
  const name = who.length === 1 ? who[0].name.split(" ")[0] : "[first name]";
  const [msg, setMsg] = useState(baseline ? `Hi ${name}, your baseline assessment is waiting. Its result decides which courses your development plan needs.` : `Hi ${name}, you have open courses in your development plan${late ? " and some are overdue" : ""}. Please start or finish them by their due dates.`);
  return <Overlay title={who.length === 1 ? `Send reminder to ${who[0].name}` : `Send reminder to ${who.length} employees`} xClose onClose={onClose}>
    <div className="ps-dec idp-form">
      <label className="bt-lab" htmlFor="idp-msg">Message</label>
      <textarea id="idp-msg" className="bt-in bt-area" value={msg} onChange={e => setMsg(e.target.value)} />
      {who.length > 1 && <p className="muted">[first name] is filled in for each employee. Employees already reminded today are left out.</p>}
      <div className="modal-actions"><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!msg.trim()} onClick={onSend}>Send reminder</button></div>
    </div>
  </Overlay>;
}

/** HR picks a live course for a domain (add, replace, or a refresher from Learning Curves). */
export function AddCourse({ e, domain, replace, title, note, onDone, onClose }: { e: Employee; domain: string; replace?: Assignment; title: string; note?: ReactNode; onDone: (e: Employee, title: string) => void; onClose: () => void }) {
  const open = (id: string) => e.assignments.some(a => a.course === id && a.status !== "Completed");
  const done = (id: string) => e.assignments.some(a => a.course === id && a.status === "Completed");
  const opts = (d: string) => I.COURSES.filter(c => c.status === "live" && c.domain === d).sort((a, b) => a.level - b.level || a.seq - b.seq);
  const first = (d: string) => opts(d).find(c => !open(c.id))?.id ?? "";
  const [dm, setDm] = useState(domain), [c, setC] = useState(() => first(domain)), [due, setDue] = useState("");
  return <Overlay title={title} xClose onClose={onClose}>
    <div className="ps-dec idp-form">
      {replace && <p className="muted">Replacing <b>{I.course(replace.course).title}</b>. The plan won't add it back on its own.</p>}
      <label className="bt-lab" htmlFor="idp-dm">Domain</label>
      <select id="idp-dm" className="sel" value={dm} onChange={ev => { setDm(ev.target.value); setC(first(ev.target.value)); }}>{I.DOMAINS.map(d => <option key={d}>{d}</option>)}</select>
      <label className="bt-lab" htmlFor="idp-c">Course</label>
      {opts(dm).length ? <select id="idp-c" className="sel" value={c} onChange={ev => setC(ev.target.value)}>
        {!c && <option value="">Every course is already in the plan</option>}
        {opts(dm).map(o => <option key={o.id} value={o.id} disabled={open(o.id)}>{`${o.title} · ${I.LEVELS[o.level]}${open(o.id) ? " · in plan" : done(o.id) ? " · completed, retake" : ""}`}</option>)}</select>
        : <p className="ps-dec-w"><Icon.info />No live course in this domain yet. Request one under Missing courses.</p>}
      <label className="bt-lab" htmlFor="idp-due">Due date (optional)</label>
      <input id="idp-due" className="sel idp-date" type="date" min={T} value={due} onChange={ev => setDue(ev.target.value)} />
      {note}
      <div className="modal-actions"><button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={!c} onClick={() => onDone(addCourse(e, c, due || null, replace), I.course(c).title)}>{replace ? "Replace course" : "Assign course"}</button></div>
    </div>
  </Overlay>;
}

/** Department requirements: which domains each department needs; the level follows the position. Shows the effect before saving. */
function Requirements({ s, save, dept0, onClose }: { s: Store; save: (s: Store) => void; dept0: string; onClose: () => void }) {
  const [dp, setDp] = useState(dept0 || I.DEPARTMENTS[0]), [sel, setSel] = useState(s.req[dp]);
  const dirty = [...sel].sort().join() !== [...s.req[dp]].sort().join();
  const fx = useMemo(() => (dirty ? applyReq(s, dp, sel) : null), [s, dp, sel, dirty]);
  const say = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return <Overlay side xClose onClose={onClose} title={<Txt text="Role requirements" />}>
    <div className="bt-body idp-form">
      <p className="muted">The domains each department needs. The level comes from the position: L4 Beginner, L3 Intermediate, L2 and L1 Advanced.</p>
      <label className="bt-lab" htmlFor="idp-rdp">Department</label>
      <select id="idp-rdp" className="sel" value={dp} onChange={e => { setDp(e.target.value); setSel(s.req[e.target.value]); }}>{I.DEPARTMENTS.map(d => <option key={d}>{d}</option>)}</select>
      <div className="idp-reqs">{I.DOMAINS.map(d => { const core = I.CORE.includes(d), on = core || sel.includes(d);
        return <button key={d} className="switch idp-req" role="switch" aria-checked={on} disabled={core} onClick={() => setSel(on ? sel.filter(x => x !== d) : [...sel, d])}>
          <span>{d}{core && <small className="muted">Every department</small>}</span><span className="switch-track" aria-hidden /></button>; })}</div>
    </div>
    <div className="bt-foot">
      <span className="muted idp-impact">{fx ? `${say(fx.n, "employee", "employees")} in ${dp}: ${[fx.added && `${say(fx.added, "course", "courses")} added`, fx.base > 0 && `${say(fx.base, "baseline test", "baseline tests")} to take`, fx.base < 0 && `${say(-fx.base, "baseline test", "baseline tests")} no longer needed`, fx.dropped && `${fx.dropped} no longer required`].filter(Boolean).join(", ") || "no course changes"}` : "No changes yet"}</span>
      <button className="btn-ghost" onClick={onClose}>Cancel</button>
      <button className="btn-primary" disabled={!fx} onClick={() => { save(fx!.s); toast(`${dp} requirements saved`); onClose(); }}>Save</button>
    </div>
  </Overlay>;
}

const cols: Col<Row>[] = [
  { h: "Employee", v: r => r.e.name, cell: r => <span className="idp-who"><img className="gap-avatar" src={photo(r.e)} alt="" /><b>{r.e.name}</b></span>, sort: true },
  { h: "Department", v: r => r.e.department, sort: true },
  { h: "Position", v: r => r.e.position, cell: r => <>{r.e.position} <span className="muted">L{posLevel(r.e.position)}</span></>, sort: true },
  { h: "Domains met", v: r => r.met / r.p.domains.length, cell: r => <span className="idp-met"><span className="idp-met-bar"><i style={{ width: `${(r.met / r.p.domains.length) * 100}%` }} /></span>{r.met} of {r.p.domains.length}</span>, sort: true },
  { h: "Open courses", v: r => r.open.length, sort: true },
  { h: "Overdue", v: r => r.late, cell: r => (r.late ? <b className="idp-late">{r.late}</b> : <span className="muted">—</span>), sort: true },
  { h: "Next due", v: r => r.next ?? "9", cell: r => (r.next && r.next < T ? <span className="idp-late">{date(r.next)}</span> : date(r.next)), sort: true },
  { h: "Status", v: r => ORDER.indexOf(r.st), cell: r => <span className={`chip ${ST[r.st]}`}>{r.st}</span>, sort: true },
];

// ======================= missing courses =======================
/** Every domain × level: live and coming courses, and how many employees wait on a catalog gap there. */
function matrix(rows: Row[]) {
  const out: { domain: string; level: I.Lvl; waiting: number; live: number; dev: number }[] = [];
  for (const domain of I.DOMAINS) for (const level of [0, 1, 2] as I.Lvl[]) {
    const cs = I.COURSES.filter(c => c.domain === domain && c.level === level);
    out.push({ domain, level, live: cs.filter(c => c.status === "live").length, dev: cs.filter(c => c.status !== "live").length, waiting: rows.filter(r => r.p.gaps.some(g => g.domain === domain && g.need === level)).length });
  }
  return out;
}
type Cell = ReturnType<typeof matrix>[number];
function Catalog({ gaps, n, asked, ask }: { gaps: Cell[]; n: number; asked: Record<string, string>; ask: (key: string, note: string) => void }) {
  const [req, setReq] = useState<Cell[] | null>(null);
  const byDomain = I.DOMAINS.map(domain => ({ domain, cells: gaps.filter(g => g.domain === domain) })).map(x => ({ ...x, waiting: x.cells.reduce((s, c) => s + c.waiting, 0) }))
    .sort((a, b) => b.waiting - a.waiting || a.domain.localeCompare(b.domain));
  const cell = (c: Cell) => c.live ? <span className="idp-cell">{`${c.live} live`}</span>
    : c.waiting ? <span className="chip warn" title={`${c.waiting} employees need ${I.LEVELS[c.level]} in this domain`}>{`None · ${c.waiting} waiting`}</span>
    : <span className="muted">None</span>;
  return <><Card className="c12" q={ready(byDomain)} title="Missing courses" sub={`Live courses per domain and level, for the ${n} employees in scope · a gap with employees waiting is a course to commission next`}
    info={<Explain what="Where the catalog can't close a required gap. The engine assigns any lower-level course that exists and records the gap here." how="Only live courses count; courses in development or upcoming can't be assigned yet." />}>
    {d => <DataTable label="Missing courses" rows={d} size={19} sort0={4} desc0 query="" cols={[
      { h: "Domain", v: r => r.domain, cell: r => <b>{r.domain}</b>, sort: true },
      ...I.LEVELS.map((l, i): Col<typeof d[number]> => ({ h: l, v: r => r.cells[i].live || -r.cells[i].waiting, cell: r => <>{cell(r.cells[i])}{r.cells[i].dev ? <small className="muted idp-dev">{`+${r.cells[i].dev} coming`}</small> : null}</> })),
      { h: "Employees waiting", v: r => r.waiting, cell: r => (r.waiting ? <b>{r.waiting}</b> : <span className="muted">—</span>), sort: true },
      { h: "", v: () => "", cell: r => { const need = r.cells.filter(c => !c.live && c.waiting), todo = need.filter(c => !asked[`${c.domain}|${c.level}`]);
        return !need.length ? null : todo.length ? <span className="stat-line">{todo.length < need.length && <span className="chip neutral">{`${need.length - todo.length} requested`}</span>}<button className="btn-ghost" onClick={() => setReq(todo)}>Request course</button></span>
          : <span className="chip neutral">{`Requested ${date(asked[`${need[0].domain}|${need[0].level}`])}`}</span>; } },
    ]} />}
  </Card>
    {req && <Request cells={req} onClose={() => setReq(null)} onSend={(c, note) => { ask(`${c.domain}|${c.level}`, note); setReq(null); }} />}
  </>;
}

/** Ask for a course the catalog is missing: level, an optional note. */
function Request({ cells, onSend, onClose }: { cells: Cell[]; onSend: (c: Cell, note: string) => void; onClose: () => void }) {
  const [i, setI] = useState(0), [note, setNote] = useState(""), c = cells[i];
  return <Overlay title={`Request a course · ${c.domain}`} xClose onClose={onClose}>
    <div className="ps-dec idp-form">
      <label className="bt-lab" htmlFor="idp-rl">Level</label>
      <select id="idp-rl" className="sel" value={i} onChange={e => setI(+e.target.value)}>{cells.map((x, k) => <option key={x.level} value={k}>{`${I.LEVELS[x.level]} · ${x.waiting} employees waiting`}</option>)}</select>
      <label className="bt-lab" htmlFor="idp-rn">Note (optional)</label>
      <textarea id="idp-rn" className="bt-in bt-area" placeholder="Topics to cover, or when it's needed" value={note} onChange={e => setNote(e.target.value)} />
      <p className="muted">Goes to the content team. The engine assigns it to waiting employees once it's live.</p>
      <div className="modal-actions"><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={() => onSend(c, note.trim())}>Send request</button></div>
    </div>
  </Overlay>;
}

// ======================= employee plan =======================
type Item = { key: string; label: string; chip: [string, string]; sub: string; list: Assignment[]; d?: I.DomainState };
function Plan({ r, dm, put, edit }: { r: Row; dm: string; put: Put; edit: (e: Employee) => void }) {
  const { e, p } = r, [remind, setRemind] = useState(false), [adding, setAdding] = useState(false);
  const fresh = e.reviewedOn ? e.assignments.filter(a => a.assignedOn > e.reviewedOn!).length : -1;
  const inDomain = (d: string) => e.assignments.filter(a => !a.notRequired && I.course(a.course).domain === d);
  const items: Item[] = [
    ...p.domains.map((d): Item => {
      const list = inDomain(d.domain), openL = list.filter(a => a.status !== "Completed");
      const chip: [string, string] = d.baseline ? ["Baseline pending", "outline"] : d.met ? ["Met", "success"] : openL.some(late) ? ["Overdue", "warn"] : openL.length ? ["In training", "ps-chip-blue"] : ["No course yet", "neutral"];
      return { key: d.domain, label: d.domain, chip, sub: d.baseline ? `Baseline assessment assigned · needs ${I.LEVELS[d.need]}` : `${lvl(d.level)} · needs ${I.LEVELS[d.need]}`, list, d };
    }).sort((a, b) => ["Overdue", "In training", "No course yet", "Baseline pending", "Met"].indexOf(a.chip[0]) - ["Overdue", "In training", "No course yet", "Baseline pending", "Met"].indexOf(b.chip[0])),
  ];
  const mand = e.assignments.filter(a => a.reason === "mandatory" && !a.notRequired), mandOpen = mand.filter(a => a.status !== "Completed");
  items.push({ key: "mandatory", label: "Mandatory courses", chip: mandOpen.some(late) ? ["Overdue", "warn"] : mandOpen.length ? [`${mandOpen.length} open`, "ps-chip-blue"] : ["Done", "success"], sub: `For everyone · ${mand.length - mandOpen.length} of ${mand.length} done`, list: mand });
  const left = e.assignments.filter(a => a.notRequired);
  if (left.length) items.push({ key: "left", label: "No longer required", chip: [`${left.length} to close`, "neutral"], sub: "Open from a previous role", list: left });
  const sel = items.find(x => x.key === dm) ?? items[0];
  const last = e.history[e.history.length - 1], prev = e.history[e.history.length - 2];
  const done = e.assignments.filter(a => a.status === "Completed").length;
  const counts: [string, ReactNode, string][] = [["Domains met", <>{r.met}<small> of {p.domains.length}</small></>, "var(--success)"], ["Open courses", r.open.length, "var(--primary-500)"], ["Overdue", r.late, r.late ? "var(--c-orange)" : "var(--text-muted)"], ["Completed", done, "var(--text-muted)"]];

  return <>
    <div className="idp-bar">
      <button className="btn-text back gap-back" onClick={() => put({ e: "", dm: "" }, true)}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m15 18-6-6 6-6" /></svg>Development Plans</button>
      <span className="stat-line">
        {e.checkIn && <span className="muted" title={e.checkIn.note || undefined}>{`Check-in ${date(e.checkIn.on)}`}</span>}
        {e.remindedOn && <span className="muted">{`Reminded ${date(e.remindedOn)}`}</span>}
        {r.open.length > 0 && <button className="btn-ghost org-btn" aria-label="Send reminder" onClick={() => setRemind(true)}><span className="org-btn-l" aria-hidden><span>Send reminder</span><span>Send reminder</span></span></button>}
        <button className="btn-ghost org-btn" aria-label="Add course" onClick={() => setAdding(true)}><span className="org-btn-l" aria-hidden><span>Add course</span><span>Add course</span></span></button>
        {fresh === 0 ? <span className="chip success">{`Reviewed ${date(e.reviewedOn)}`}</span>
          : <button className="btn-primary" onClick={() => { edit({ ...e, reviewedOn: T }); toast("Plan marked as reviewed"); }}>{fresh > 0 ? `Mark reviewed · ${fresh} new` : "Mark plan reviewed"}</button>}
      </span>
    </div>
    <div className="grid">
      <section className="card c12 gap-who" data-seen="">
        <div className="gap-who-id">
          <span className="gap-who-ring"><img className="gap-avatar" src={photo(e)} alt={e.name} /></span>
          <div className="gap-who-name"><h2><Txt text={e.name} /></h2>
            <p className="muted">{e.position} (L{posLevel(e.position)}) · {e.department} · Joined {date(e.joinedOn)}{last.event !== "Joined" && prev ? ` · ${last.event === "Promotion" ? `Promoted from ${prev.position}` : `Transferred from ${prev.department}`} on ${date(last.on)}` : ""}</p></div>
        </div>
        <div className="gap-who-counts">{counts.map(([l, v, c]) => <div key={l}><b>{v}</b><span style={{ color: c }}>{l}</span></div>)}</div>
      </section>
      <Card className="c4 idp-plan" i={1} q={ready(items)} title="Plan" sub={`${p.domains.length} required domains for ${e.position} in ${e.department}`}>
        {() => <div className="gap-pdoms">{items.map(x => <button key={x.key} className="gap-pdom" aria-pressed={x === sel} onClick={() => put({ dm: x.key })}>
          <span className="gap-pdom-top"><b>{x.label}</b><span className={`chip ${x.chip[1]}`}>{x.chip[0]}</span></span>
          {x.d && <Steps d={x.d} />}
          <small className="muted">{x.sub}</small>
        </button>)}</div>}
      </Card>
      <div className="c8"><Detail key={sel.key} x={sel} e={e} edit={edit} put={put} /></div>
    </div>
    {adding && <AddCourse e={e} domain={sel.d?.domain ?? p.domains[0]?.domain ?? I.DOMAINS[0]} title={`Add a course for ${e.name.split(" ")[0]}`} onClose={() => setAdding(false)}
      onDone={(n, t) => { edit(n); toast(`${t} added`); setAdding(false); put({ dm: I.course(n.assignments[n.assignments.length - 1].course).domain }); }} />}
    {remind && <Remind who={[e]} baseline={!r.open.length && p.baseline.length > 0} late={r.late > 0} onClose={() => setRemind(false)} onSend={() => { edit({ ...e, remindedOn: T }); toast(`Reminder sent to ${e.name}`); setRemind(false); }} />}
  </>;
}

/** Three-step level track: dark up to the current level, light for the levels still to reach. */
const Steps = ({ d }: { d: I.DomainState }) => <span className="idp-steps" role="img" aria-label={`${lvl(d.level)}, needs ${I.LEVELS[d.need]}`}>
  {I.LEVELS.map((l, i) => <i key={l} className={(d.level ?? -1) >= i ? "on" : i <= d.need ? "todo" : ""} />)}</span>;

function Detail({ x, e, edit, put }: { x: Item; e: Employee; edit: (e: Employee) => void; put: Put }) {
  const d = x.d, list = x.list, done = list.filter(a => a.status === "Completed").length;
  const left = x.key === "left";
  const [add, setAdd] = useState<{ replace?: Assignment } | null>(null), [drop, setDrop] = useState<Assignment | null>(null);
  const setDue = (a: Assignment, v: string) => { edit({ ...e, assignments: e.assignments.map(y => y === a ? { ...y, dueBy: v || null } : y) }); toast(v ? `Due date set to ${date(v)}` : "Due date cleared"); };
  const close = (a: Assignment) => { edit({ ...e, assignments: e.assignments.filter(y => y !== a) }); toast(`${I.course(a.course).title} closed`); if (list.length === 1) put({ dm: "" }); };
  const editable = (a: Assignment) => !left && a.status === "Not started" && a.reason !== "mandatory";
  const missing = d && !d.met && !d.baseline && d.catalogGap;
  const curve = d && SERIES.some(s => s.learnerId === e.id && s.family === d.domain);
  return <><Card i={2} q={ready(list)} title={x.label} tools={<span className="stat-line">{curve && <button className="btn-text lca-link" onClick={() => put({ page: "lca", lr: String(e.id), fam: d.domain, e: "", dm: "", q: "", dp: "", jp: "", st: "", view: "" }, true)}>Learning curve</button>}<span className={`chip ${x.chip[1]}`}>{x.chip[0]}</span></span>}
    sub={left ? "The new role doesn't need these. They stay open until you close them." : x.key === "mandatory" ? "Apply to every employee. Never repeated once completed." : undefined}>
    {() => <>
      {d && <div className="gap-stats spread">
        <div><span className="muted">Current level</span><b>{lvl(d.level)}</b></div>
        <div><span className="muted">Required level</span><b>{I.LEVELS[d.need]}</b></div>
        <div><span className="muted">Courses done</span><b>{done}<small> of {list.length}</small></b></div>
        <div><span className="muted">Met through</span><b>{d.met ? (e.have[d.domain] ?? -1) >= d.need ? "Assessment" : "Courses" : "—"}</b></div>
      </div>}
      {d?.baseline && <p className="idp-note">The baseline assessment for this domain is assigned. Courses follow once the result is in.</p>}
      {missing && <p className="idp-note warn">No live {I.LEVELS[d.need]} course in this domain yet{list.some(a => a.reason === "gap" && a.status !== "Completed" && I.course(a.course).level < d.need) ? ", so lower-level courses are assigned" : ""}. Passing the {I.LEVELS[d.need]} assessment also meets it. Listed under Missing courses.</p>}
      {list.length ? <DataTable label={`${x.label} courses`} rows={list} size={20} query="" cols={[
        { h: "Course", v: a => I.course(a.course).title, cell: a => <span className="idp-course"><b>{I.course(a.course).title}</b><small className="muted">{I.LEVELS[I.course(a.course).level]}
          {editable(a) && <span className="idp-acts"><button className="btn-text" onClick={() => setAdd({ replace: a })}>Replace</button><button className="btn-text" onClick={() => setDrop(a)}>Remove</button></span>}</small></span> },
        { h: "Reason", v: a => a.reason, cell: a => <span className={`chip ${REASON[a.reason][1]}`}>{REASON[a.reason][0]}</span> },
        { h: "Start by", v: a => a.startBy, cell: a => a.status === "Not started" ? <span title={`Assigned ${date(a.assignedOn)}`}>{date(a.startBy)}</span> : <span className="muted">{`Started ${date(a.startedOn)}`}</span> },
        { h: "Due by", v: a => a.dueBy ?? "", cell: a => a.status === "Completed" ? <span className="muted">{`Done ${date(a.completedOn)}`}</span>
          : <input className="sel idp-date" type="date" aria-label={`Due date for ${I.course(a.course).title}`} value={a.dueBy ?? ""} min={a.assignedOn} onChange={ev => setDue(a, ev.target.value)} /> },
        { h: "Status", v: a => a.status, cell: a => late(a) ? <span className="chip warn">Overdue</span> : <span className={`chip ${a.status === "Completed" ? "success" : a.status === "In progress" ? "ps-chip-blue" : "outline"}`}>{a.status}</span> },
        ...(left ? [{ h: "", v: () => "", cell: (a: Assignment) => <button className="btn-ghost" onClick={() => close(a)}>Close</button> }]
          : []),
      ]} /> : <div className="state" style={{ minHeight: 120 }}><strong>{d?.baseline ? "No courses yet" : "No courses to assign"}</strong><span>{d?.baseline ? "Waiting for the baseline result." : d?.met ? "This domain is met." : "The catalog has no live course for this domain."}</span></div>}
    </>}
  </Card>
    {add && <AddCourse e={e} domain={d?.domain ?? I.DOMAINS[0]} replace={add.replace} title={add.replace ? "Replace course" : `Add a course for ${e.name.split(" ")[0]}`} onClose={() => setAdd(null)}
      onDone={(n, t) => { edit(n); toast(add.replace ? `Replaced with ${t}` : `${t} added`); setAdd(null); }} />}
    {drop && <Overlay title="Remove this course?" xClose onClose={() => setDrop(null)}>
      <div className="ps-dec">
        <p className="muted"><b>{I.course(drop.course).title}</b> leaves {e.name.split(" ")[0]}'s plan and won't be added back on its own. {drop.reason === "gap" ? "The domain stays open until another course or the assessment meets it." : ""}</p>
        <div className="modal-actions"><button className="btn-ghost" onClick={() => setDrop(null)}>Cancel</button>
          <button className="btn-primary" onClick={() => { edit(removeCourse(e, drop)); toast(`${I.course(drop.course).title} removed`); setDrop(null); }}>Remove course</button></div>
      </div>
    </Overlay>}
  </>;
}
