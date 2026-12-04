// Organization Hierarchy (HR Admin, one organization). Answers "who reviews each person?".
// Chart = the structure at a glance (provinces, branches, departments, heads). Table = every person and their reviewer.
// Rules and coverage: analytics/calc.ts (reviews, coverage). State lives in the URL: view, net (ho), sel, q, gaps, def (default rules only).
import { useMemo, useState, type ReactNode } from "react";
import * as api from "./analytics/service";
import type { Org, OrgProvince, OrgUnit } from "./analytics/service";
import { coverage, fmtNum, reviews, type OrgPeople } from "./analytics/calc";
import { Arrow, Card, CountUp, DataTable, Explain, Info, Seg, Txt, useAsync, type Async, type Col } from "./ui";
import type { Put } from "./main";

type Row = OrgPeople[number];
type Step = { role: string; who: string; note?: string; miss?: boolean; up?: boolean };

const svg = (d: ReactNode, s = 16) => <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
const Ico = {
  chart: () => svg(<><rect x="9" y="3" width="6" height="5" rx="1.5" /><rect x="3" y="16" width="6" height="5" rx="1.5" /><rect x="15" y="16" width="6" height="5" rx="1.5" /><path d="M12 8v4M6 16v-2h12v2" /></>),
  profile: () => svg(<><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 7h6M9 11h6M9 15h4" /></>),
  chartS: () => <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="9" y="3" width="6" height="5" rx="1.5" /><rect x="3" y="16" width="6" height="5" rx="1.5" /><rect x="15" y="16" width="6" height="5" rx="1.5" /><path d="M12 8v4M6 16v-2h12v2" /></svg>,
  tableS: () => <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3.5" y="4" width="17" height="16" rx="2" /><path d="M3.5 9.5h17M3.5 15h17M9.5 9.5V20" /></svg>,
  table: () => svg(<><rect x="3.5" y="4" width="17" height="16" rx="2" /><path d="M3.5 9.5h17M3.5 15h17M9.5 9.5V20" /></>),
  bank: () => svg(<path d="M3 21h18M5 21V10M19 21V10M9.5 21V10M14.5 21V10M2.5 10 12 3.5l9.5 6.5z" />, 20),
  upload: () => svg(<path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 15v4.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V15" />),
  plus: () => svg(<path d="M12 5v14M5 12h14" />),
  warn: () => svg(<><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5M12 16h.01" /></>, 13),
  chev: () => svg(<path d="m9 6 6 6-6 6" />),
  map: () => svg(<path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6zM9 4v14M15 6v14" />, 14),
  store: () => svg(<path d="M4 9.5V20h16V9.5M3 9.5 5 4h14l2 5.5zM9.5 20v-5h5v5" />, 14),
  building: () => svg(<path d="M5 21V4h10v17M15 9h4v12M3 21h18M8.5 8h3M8.5 12h3M8.5 16h3" />, 14),
  people: () => svg(<><circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M17.5 14a5.5 5.5 0 0 1 3.5 6" /></>, 14),
  check: () => svg(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 11-4.7M15 18l2 2 4-4.5" /></>, 14),
  net: () => svg(<><circle cx="12" cy="5" r="2" /><circle cx="5" cy="19" r="2" /><circle cx="19" cy="19" r="2" /><path d="M12 7v5M5 17v-2.5h14V17M12 12v2.5" /></>, 14),
  ho: () => svg(<path d="M4 21V5l8-2 8 2v16M3 21h18M9 21v-4h6v4M8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01" />, 14),
  fold: (open: boolean) => svg(open ? <path d="m7 11 5-5 5 5M7 18l5-5 5 5" /> : <path d="m7 6 5 5 5-5M7 13l5 5 5-5" />, 14),
  search: () => svg(<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>),
};

const size = (u: OrgUnit) => u.members.length + (u.head ? 1 : 0);
const headTitle = (u: OrgUnit) => (u.kind === "branch" ? "Branch Manager" : "Department Head");
const initials = (n: string) => n.split(" ").map(w => w[0]).slice(0, 2).join("");
const Miss = ({ children }: { children: ReactNode }) => <span className="org-miss"><Ico.warn />{children}</span>;

// ======================= page =======================
export function OrgPage({ qs, put }: { qs: URLSearchParams; put: Put }) {
  const q = useAsync(api.getOrg, []);
  const org = q.data, useUp = qs.get("def") !== "1", view = qs.get("view") === "table" ? "table" : "chart";
  const people = useMemo(() => (org ? reviews(org, useUp) : []), [org, useUp]);
  const cov = org ? coverage(org, people) : null;
  const open = (sel: string, gaps = false) => { put({ view: "table", net: sel.startsWith("d-") ? "ho" : "", sel, gaps: gaps ? "1" : "", q: "" }, true); scrollTo({ top: 0 }); };

  const branches = org?.units.filter(u => u.kind === "branch") ?? [], depts = org?.units.filter(u => u.kind === "dept") ?? [];
  const brStaff = people.filter(p => p.province).length;
  const kpis: [string, ReactNode, number | null, (v: number) => string, () => ReactNode][] = [
    ["Provinces", <Explain what="Regions of the branch network. Each has a Cluster Head who reviews its Branch Managers." />, org?.provinces.length ?? null, fmtNum, Ico.map],
    ["Branches", <Explain what="Branches across all provinces. Each Branch Manager reviews their own team." />, branches.length, fmtNum, Ico.store],
    ["HO departments", <Explain what="Departments at Head Office. Each Department Head reviews their department." />, depts.length, fmtNum, Ico.building],
    ["Total staff", <Explain what="Everyone in the hierarchy, heads included." how={`Branch network ${fmtNum(brStaff)} + Head Office ${fmtNum(people.length - brStaff)}`} />, people.length, fmtNum, Ico.people],
  ];
  const firstGap = org && [...org.provinces.filter(p => !p.head), ...org.units.filter(u => !u.head)][0];

  const tab = qs.get("tab") === "profile" ? "profile" : "hierarchy";
  const TABS = [["profile", "Organization Profile", Ico.profile], ["hierarchy", "Organization Hierarchy", Ico.chart]] as const;

  return <div className="org-page">
    <div className="page-head">
      <div><h1><Txt text="Organization Info" /></h1><p><Txt text="Manage your organization's information, profile, and hierarchy settings" delay={200} /></p></div>
      {tab === "hierarchy" && <div className="head-actions">
        <button className="btn-ghost org-btn" aria-label="Upload reviewer list"><Ico.upload /><span className="org-btn-l" aria-hidden><span>Upload reviewer list</span><span>Upload reviewer list</span></span></button>
        <button className="btn-primary" data-burst><Ico.plus />Add unit</button>
      </div>}
    </div>
    <div className="tabs" role="tablist" aria-label="Organization info">
      {TABS.map(([k, l, I]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => put({ tab: k === "hierarchy" ? "" : k })}><I />{l}</button>)}
    </div>
    {/* ponytail: Organization Profile not built yet (out of scope); blank on purpose */}
    {tab === "hierarchy" && <>
    <div className="kpi-row" style={{ gridTemplateColumns: "repeat(5, minmax(0, 1fr))" }}>
      {kpis.map(([label, info, v, fmt, I], i) => <div key={label}><div className="kpi org-kpi" style={{ ["--i" as string]: i }}>
        <span className="org-kpi-ico"><I /></span>
        <span className="org-kpi-main"><Value q={q} v={v} fmt={fmt} /><span className="kpi-label"><Txt text={label} delay={i * 90 + 150} /></span></span>
        <Info label={label}>{info}</Info>
      </div></div>)}
      <div><div className="kpi org-kpi" style={{ ["--i" as string]: 4 }}>
        <span className="org-kpi-ico"><Ico.check /></span>
        <span className="org-kpi-main"><span className="org-cov"><Value q={q} v={cov?.pct ?? null} fmt={v => `${Math.round(v)}%`} />
          {cov && cov.missingHeads > 0 && <button className="btn-text org-cap-warn" title={`${fmtNum(cov.without)} people without a reviewer`} onClick={() => firstGap && open(firstGap.id, true)}>· {cov.missingHeads} {cov.missingHeads === 1 ? "gap" : "gaps"}<Arrow /></button>}</span>
          <span className="kpi-label"><Txt text="Reviewer coverage" delay={510} /></span></span>
        <Info label="Reviewer coverage"><Explain what="Share of staff who have someone assigned to review them." how="Staff with a reviewer ÷ Total staff × 100"
          note="A missing head (Cluster Head, Branch Manager or Department Head) leaves everyone they would review without a reviewer." /></Info>
      </div></div>
    </div>

    <div className="org-bar">
      <Seg value={view} options={[["chart", <><Ico.chartS /><span className="nosplit">Chart</span></>], ["table", <><Ico.tableS /><span className="nosplit">Table</span></>]]} onChange={k => put({ view: k === "chart" ? "" : k })} label="Hierarchy view" />
      <div className="org-src">
        <Info label="Uploaded reviewer list"><Explain what="The uploaded list names a reviewer for some people. It replaces the default rule for them, and they are tagged Uploaded."
          how="Turn it off to see reviewers from the default rules only, for comparison." note={org ? `Last upload ${org.uploadedAt}: ${org.upload.length} people.` : undefined} /></Info>
        <button className="switch" role="switch" aria-checked={useUp} onClick={() => put({ def: useUp ? "1" : "" })}>Uploaded reviewer list<span className="switch-track" aria-hidden /></button>
      </div>
    </div>

    {view === "table" ? <TableView q={q} org={org} people={people} qs={qs} put={put} useUp={useUp} />
      : <div className="grid"><Card className="c12" title="Structure" sub="Click a node to open the next level. Click a branch or department to see its team and who reviews them" info={<Rules />} q={q} skeleton={560}>
        {o => <Chart org={o} open={open} qs={qs} put={put} />}</Card></div>}
    </>}
  </div>;
}

function Value({ q, v, fmt }: { q: Async<Org>; v: number | null; fmt: (v: number) => string }) {
  return q.status === "loading" ? <span className="skel" style={{ height: 28, width: 90, marginTop: 8 }} />
    : q.status === "error" ? <span className="btn-text" role="button" tabIndex={0} onClick={e => { e.stopPropagation(); q.retry(); }}>Couldn't load · Retry</span>
    : <span className="kpi-value">{v === null ? "—" : <CountUp value={v} format={fmt} />}</span>;
}

const Rules = () => <>
  <span className="ex-label">Default review rules</span>
  <ul className="org-rules"><li>HR Head reviews every Cluster Head and Department Head</li><li>Cluster Head reviews the Branch Managers in their province</li><li>Branch Manager or Department Head reviews their team</li></ul>
  <span className="ex-note">The uploaded reviewer list replaces these rules for the people it names. A missing head leaves the people below them without a reviewer.</span>
</>;


// ======================= chart =======================
// Client (Miro "Mind Map Curved Down"): one tree, curved lines, default shows the bank, Head Office and Branch Network; clicks expand.
// Laid out in % of the card width so it never scrolls sideways: each row's nodes share the full width.
// One province open at a time. Branches and departments are leaves: clicking one opens its team in the Table view.
// Open nodes live in the URL: tree = "ho", "br" or both, prov = open province id.
type MNode = { id: string; x: number; w?: number; row: number; px?: number; name: string; title: string; miss?: boolean; exp?: boolean; go: () => void };
const ROW = 92, NODE = 36, ROOT = 52;

function Chart({ org, open, qs, put }: { org: Org; open: (id: string) => void; qs: URLSearchParams; put: Put }) {
  const brs = (p: OrgProvince) => org.units.filter(u => u.province === p.id);
  const depts = org.units.filter(u => u.kind === "dept"), nBr = org.units.length - depts.length;
  const tree = new Set((qs.get("tree") ?? "").split(".").filter(Boolean)), prov = qs.get("prov") ?? "";
  const flip = (k: string) => { tree.has(k) ? tree.delete(k) : tree.add(k); put({ tree: [...tree].join("."), ...(k === "br" && !tree.has(k) ? { prov: "" } : {}) }); };
  const head = (u: OrgUnit) => u.head ? `${headTitle(u)}: ${u.head.name} · ${size(u)} staff` : `No ${headTitle(u)}`;

  const ns: MNode[] = [
    { id: "ho", x: 25, row: 1, px: 50, name: "Head Office", title: `${depts.length} departments`, exp: tree.has("ho"), go: () => flip("ho") },
    { id: "br", x: 75, row: 1, px: 50, name: "Branch Network", title: `${org.provinces.length} provinces · ${nBr} branches`, exp: tree.has("br"), go: () => flip("br") },
  ];
  const r2: Omit<MNode, "x" | "row">[] = [
    ...(tree.has("ho") ? depts.map(d => ({ id: d.id, px: 25, name: d.name, title: head(d), miss: !d.head, go: () => open(d.id) })) : []),
    ...(tree.has("br") ? org.provinces.map(p => ({ id: p.id, px: 75, name: p.name, title: p.head ? `Cluster Head: ${p.head.name} · ${brs(p).length} branches` : "No Cluster Head",
      miss: !p.head, exp: prov === p.id, go: () => put({ prov: prov === p.id ? "" : p.id }) })) : []),
  ];
  // Slot width follows label length (wrapped names count by their longest word), so long single words like "Sudurpashchim" still fit.
  const wt = r2.map(n => Math.max(10, ...n.name.split(" ").map(w => w.length)) + 2 + (n.exp !== undefined ? 2 : 0)), tot = wt.reduce((a, b) => a + b, 0);
  let acc = 0;
  r2.forEach((n, i) => { const w = wt[i] / tot * 100; ns.push({ ...n, row: 2, x: acc + w / 2, w }); acc += w; });
  const op = ns.find(n => n.id === prov && n.row === 2), kids = op ? brs(org.provinces.find(p => p.id === prov)!) : [];
  const step = 11, x0 = op ? Math.min(Math.max(op.x - step * (kids.length - 1) / 2, 6), 94 - step * (kids.length - 1)) : 0;
  kids.forEach((b, i) => ns.push({ id: b.id, row: 3, x: x0 + i * step, px: op!.x, name: b.name, title: head(b), miss: !b.head, go: () => open(b.id) }));

  const rows = Math.max(...ns.map(n => n.row)) + 1, h = (rows - 1) * ROW + NODE;
  const top = (r: number) => r * ROW + (r ? ROOT - NODE : 0);
  return <div className="org-mm" style={{ height: h + ROOT - NODE }}>
    <svg className="org-mm-lines" viewBox={`0 0 100 ${h + ROOT - NODE}`} preserveAspectRatio="none" aria-hidden>
      {ns.map(n => { const y1 = n.row === 1 ? ROOT : top(n.row - 1) + NODE, y2 = top(n.row), m = (y1 + y2) / 2;
        return <path key={n.id} d={`M${n.px} ${y1}C${n.px} ${m} ${n.x} ${m} ${n.x} ${y2}`} vectorEffect="non-scaling-stroke" />; })}
    </svg>
    <div className="org-root org-mm-root"><Ico.bank /><div><b>{org.bank}</b><small>HR Head · {org.hrHead}</small></div></div>
    {ns.map((n, i) => <button key={n.id} className={`org-mm-n${n.miss ? " miss" : ""}`} style={{ left: `${n.x}%`, top: top(n.row), ["--i" as string]: i, ...(n.w ? { ["--w" as string]: n.w } : {}) }}
      title={n.title} aria-expanded={n.exp} aria-label={`${n.name}. ${n.title}`} onClick={n.go}>
      {n.miss && <Ico.warn />}<span>{n.name}</span>{n.exp !== undefined && <span className="org-tchev" aria-hidden><Ico.chev /></span>}
    </button>)}
  </div>;
}

// ======================= table =======================
function TableView({ q, org, people, qs, put, useUp }: { q: Async<Org>; org: Org | null; people: OrgPeople; qs: URLSearchParams; put: Put; useUp: boolean }) {
  const ho = qs.get("net") === "ho", gaps = qs.get("gaps") === "1", search = qs.get("q") ?? "", t = search.trim().toLowerCase();
  const hit = (...xs: (string | null | undefined)[]) => !t || xs.some(x => x?.toLowerCase().includes(t));
  // Client: table view always starts fully collapsed, also with search or "Show gaps only"; null = every province shut.
  const [shut, setShut] = useState<Set<string> | null>(null);

  const prov = (id: string | null) => org?.provinces.find(p => p.id === id);
  // gap = someone in that unit (or a province's missing Cluster Head) has no reviewer
  const lost = people.filter(p => !p.review.name), noRev = new Set(lost.map(p => p.unit?.id ?? p.province));
  const isGap = (id: string) => noRev.has(id) || (id.startsWith("p-") && !prov(id)?.head);
  const tree = (org?.provinces ?? []).map(p => {
    let brs = org!.units.filter(u => u.province === p.id).filter(b => hit(p.name, b.name, b.code, b.head?.name, p.head?.name));
    if (gaps) brs = brs.filter(b => isGap(b.id));
    return { p, brs, show: brs.length > 0 || (hit(p.name, p.head?.name) && (!gaps || isGap(p.id))) };
  }).filter(x => x.show);
  const depts = (org?.units ?? []).filter(u => u.kind === "dept" && hit(u.name, u.code, u.head?.name) && (!gaps || isGap(u.id)));
  const ids = ho ? depts.map(d => d.id) : tree.flatMap(x => [x.p.id, ...x.brs.map(b => b.id)]);
  const sel = qs.get("sel") ?? "", cur = ids.includes(sel) ? sel : (gaps && ids.find(isGap)) || ids[0] || "";
  const nGaps = lost.filter(p => !p.province === ho).length; // people without a reviewer in this network
  const pick = (id: string) => put({ sel: id });

  const detailQ: Async<string> = { ...q, data: org && cur ? cur : null, status: q.status === "ready" && !cur ? "empty" : q.status };
  return <>
    <div className="filters org-filters">
      <span className="gap-search"><Ico.search />
        <input className="sel search" type="search" value={search} placeholder={ho ? "Search department, code or head" : "Search province, branch, code or manager"} aria-label="Search units" onChange={e => put({ q: e.target.value })} /></span>
      <span className="push" />
      <Seg value={ho ? "ho" : "br"} options={[["br", "Branch network"], ["ho", "Head Office"]]} onChange={v => put({ net: v === "ho" ? "ho" : "", sel: "" })} label="Unit type" />
      <button className="switch" role="switch" aria-checked={gaps} onClick={() => put({ gaps: gaps ? "" : "1" })}>Show gaps only <span className="org-n" title={`${nGaps} people without a reviewer`}>{nGaps}</span><span className="switch-track" aria-hidden /></button>
    </div>
    <div className="grid">
      <Card className="c3 org-tree" title={ho ? "HOD Departments" : "Provinces & Branches"} q={q} skeleton={420}
        tools={!ho && !t && !gaps ? <span className="org-alls">
          <button className="icon-btn org-all has-tip" aria-label="Expand all" onClick={() => setShut(new Set())}>{Ico.fold(false)}<span className="tip" aria-hidden>Expand all</span></button>
          <button className="icon-btn org-all has-tip" aria-label="Collapse all" onClick={() => setShut(new Set(org?.provinces.map(p => p.id)))}>{Ico.fold(true)}<span className="tip" aria-hidden>Collapse all</span></button></span> : undefined}>
        {() => ids.length ? <div className="org-list" role="list">
          {ho ? depts.map(d => <Item key={d.id} on={cur === d.id} onClick={() => pick(d.id)} name={d.name} sub={d.head ? `Head · ${d.head.name}` : null} miss="No Department Head" n={size(d)} />)
            : tree.map(({ p, brs }) => { const exp = !(shut ?? new Set(org?.provinces.map(q => q.id))).has(p.id); return <div key={p.id} role="listitem">
              <div className="org-trow">
                <button className="org-chev" aria-expanded={exp} aria-label={`${exp ? "Hide" : "Show"} ${p.name} branches`} onClick={() => { const s = new Set(shut ?? org?.provinces.map(q => q.id)); s.has(p.id) ? s.delete(p.id) : s.add(p.id); setShut(s); }}><Ico.chev /></button>
                <Item on={cur === p.id} onClick={() => pick(p.id)} name={p.name} sub={p.head ? `Cluster Head · ${p.head.name}` : null} miss="No Cluster Head" bold />
              </div>
              {exp && <div className="org-tkids">{brs.map(b => <Item key={b.id} on={cur === b.id} onClick={() => pick(b.id)} name={b.name} sub={b.head ? `BM · ${b.head.name}` : null} miss="No Branch Manager" n={size(b)} />)}</div>}
            </div>; })}
        </div> : <div className="state" style={{ minHeight: 200 }}><strong>{gaps && !t ? "No gaps here" : `Nothing matches '${search}'`}</strong>
          <button className="btn-ghost" onClick={() => put({ q: "", gaps: "" })}>Clear</button></div>}
      </Card>
      {org && cur && (cur.startsWith("p-") ? <ProvinceDetail org={org} p={prov(cur)!} pick={pick} q={detailQ} />
        : <UnitDetail org={org} u={org.units.find(u => u.id === cur)!} people={people} useUp={useUp} q={detailQ} />)}
      {(!org || !cur) && <Card className="c9" title="Details" q={detailQ} skeleton={420}>{() => null}</Card>}
    </div>
  </>;
}

function Item({ on, onClick, name, sub, miss, n, bold }: { on: boolean; onClick: () => void; name: string; sub: string | null; miss: string; n?: number; bold?: boolean }) {
  return <button className={`org-item${bold ? " bold" : ""}`} aria-current={on || undefined} onClick={onClick}>
    <span><b>{name}</b>{sub ? <small>{sub}</small> : <Miss>{miss}</Miss>}</span>{n !== undefined && <small>{n} staff</small>}
  </button>;
}

/** Detail header stats, chain strip, then the table. */
function Detail({ title, crumb, stats, chain, hot, q, children }: { title: string; crumb: string; stats: [string, ReactNode][]; chain: Step[]; hot: string; q: Async<string>; children: ReactNode }) {
  return <Card className="c9 org-detail" title={title} sub={crumb} q={q} skeleton={420}
    tools={q.status === "ready" ? <div className="gap-stats spread org-stats">{stats.map(([k, v]) => <div key={k}><b>{v}</b><span className="muted">{k}</span></div>)}</div> : undefined}>
    {() => <>
      <div className="org-chain-wrap">
        <span className="org-label">Who reviews whom<Info label="Who reviews whom"><Explain what="Each arrow points from the reviewer to the people they review." how="Hover a row in the table to highlight that person's reviewer here." /></Info></span>
        <ol className="org-chain">{chain.map((s, i) => <li key={`${s.role}${i}`} className={[s.miss && "miss", s.up && "up", hot && hot === s.who && "hot"].filter(Boolean).join(" ")} style={{ ["--i" as string]: i }}>
          {i > 0 && <Arrow />}<div><small>{s.role}{s.up && <span className="org-up">Uploaded</span>}</small><b>{s.who}</b>{s.note && <p className="org-note">{s.note}</p>}</div></li>)}</ol>
      </div>
      {children}
    </>}
  </Card>;
}

function ProvinceDetail({ org, p, pick, q }: { org: Org; p: OrgProvince; pick: (id: string) => void; q: Async<string> }) {
  const brs = org.units.filter(u => u.province === p.id), [hot, setHot] = useState("");
  const missing = (p.head ? 0 : 1) + brs.filter(b => !b.head).length;
  const cols: Col<OrgUnit>[] = [
    { h: "Branch", v: b => b.name, cell: b => <><button className="btn-text org-link" onClick={() => pick(b.id)}>{b.name}</button><small className="org-sub">{b.code}</small></>, sort: true },
    { h: "Branch Manager", v: b => b.head?.name ?? "", cell: b => b.head ? b.head.name : <Miss>Not assigned</Miss>, sort: true },
    { h: "Staff", v: b => size(b), sort: true },
    { h: "BM reviewed by", v: () => p.head?.name ?? "", cell: b => !b.head ? <span className="muted">—</span> : p.head ? <span data-rev={p.head.name}>{p.head.name}<small className="org-sub">Cluster Head</small></span> : <Miss>No reviewer</Miss> },
    { h: "Status", v: b => (b.head && p.head ? 1 : 0), cell: b => !b.head ? <span className="chip warn">No Branch Manager</span> : !p.head ? <span className="chip warn">No Cluster Head</span> : <span className="chip success">All reviewed</span>, sort: true },
  ];
  const chain: Step[] = [
    { role: "HR Head", who: org.hrHead, note: "Reviews the Cluster Head" },
    { role: "Cluster Head", who: p.head?.name ?? "Not assigned", note: p.head ? `Reviews ${brs.filter(b => b.head).length} Branch Managers` : "Branch Managers have no reviewer", miss: !p.head },
    { role: "Branch Managers", who: `${brs.length} ${brs.length === 1 ? "branch" : "branches"}`, note: "Each reviews their own team" },
  ];
  return <Detail title={p.name} crumb="Branch network · Province" chain={chain} hot={hot} q={q}
    stats={[["Branches", brs.length], ["Staff", brs.reduce((s, b) => s + size(b), p.head ? 1 : 0)], ["Missing heads", missing ? <span className="org-warn">{missing}</span> : 0]]}>
    <div onMouseOver={e => setHot((e.target as HTMLElement).closest("tr")?.querySelector<HTMLElement>("[data-rev]")?.dataset.rev ?? "")} onMouseLeave={() => setHot("")}>
      <DataTable key={p.id} rows={brs} cols={cols} size={10} query="" label={`${p.name} branches`} />
    </div>
  </Detail>;
}

function UnitDetail({ org, u, people, useUp, q }: { org: Org; u: OrgUnit; people: OrgPeople; useUp: boolean; q: Async<string> }) {
  const [hot, setHot] = useState("");
  const rows = people.filter(r => r.unit?.id === u.id), head = rows.find(r => r.person === u.head);
  const p = org.provinces.find(x => x.id === u.province), ht = headTitle(u);
  const cnt = (n?: string) => rows.filter(r => n && r.review.name === n).length;
  const reason = (r: Row) => r.person !== u.head ? `No ${ht}` : u.kind === "branch" ? `No Cluster Head in ${p?.name}` : useUp ? "Not in the uploaded list" : "No default rule: set it in the uploaded list";

  const chain: Step[] = [];
  if (u.kind === "branch") chain.push({ role: "HR Head", who: org.hrHead, note: "Reviews the Cluster Head" },
    { role: "Cluster Head", who: p?.head?.name ?? "Not assigned", note: p?.head ? "Reviews the Branch Manager" : "Branch Manager has no reviewer", miss: !p?.head });
  else { const r = head?.review ?? { name: org.hrHead, role: "HR Head", source: "Default" as const };
    chain.push(r.name ? { role: r.role, who: r.name, note: "Reviews the Department Head", up: r.source === "Uploaded" } : { role: "Reviewer", who: "Not assigned", note: "Department Head has no reviewer", miss: true }); }
  chain.push({ role: ht, who: u.head?.name ?? "Not assigned", note: u.head ? `Reviews ${cnt(u.head.name)} staff` : "Team has no reviewer", miss: !u.head });
  const lead = u.members[0];
  if (lead && cnt(lead.name)) chain.push({ role: lead.title, who: lead.name, note: `Reviews ${cnt(lead.name)} staff`, up: true });
  chain.push({ role: "Team", who: `${u.members.length} staff` });

  const ups = rows.filter(r => r.review.source === "Uploaded").length, withRev = rows.filter(r => r.review.name).length;
  const src = !withRev ? "—" : !ups ? "Default" : ups === withRev ? "Uploaded" : "Mixed";
  const cols: Col<Row>[] = [
    { h: "Staff", v: r => r.person.name, cell: r => <span className="org-person"><span className="gap-avatar">{initials(r.person.name)}</span><span>{r.person.name}{r.person === u.head && <small className="org-sub">Unit head</small>}</span></span>, sort: true },
    { h: "Job position", v: r => r.person.position, sort: true },
    { h: "Functional title", v: r => r.person.title, sort: true },
    { h: "Reviewed by", v: r => r.review.name ?? "", cell: r => r.review.name ? <span data-rev={r.review.name}>{r.review.name}<small className="org-sub">{r.review.role}</small></span> : <span><Miss>No reviewer</Miss><small className="org-sub">{reason(r)}</small></span>, sort: true },
    { h: "Source", v: r => (r.review.name ? r.review.source : "Gap"), cell: r => !r.review.name ? <span className="chip warn">Gap</span> : r.review.source === "Uploaded" ? <span className="chip org-chip-up">Uploaded</span> : <span className="chip neutral">Default</span>, sort: true },
  ];
  return <Detail title={u.name} crumb={`${u.kind === "branch" ? `Branch network · ${p?.name} Province` : "Head Office · Department"} · ${u.code}`} chain={chain} hot={hot} q={q}
    stats={[["Staff", size(u)], [ht, u.head ? "Assigned" : <span className="org-warn">Missing</span>], ["Reviewer source", src]]}>
    <div onMouseOver={e => setHot((e.target as HTMLElement).closest("tr")?.querySelector<HTMLElement>("[data-rev]")?.dataset.rev ?? "")} onMouseLeave={() => setHot("")}>
      <DataTable key={u.id} rows={rows} cols={cols} size={10} query="" label={`${u.name} staff`} />
    </div>
  </Detail>;
}
