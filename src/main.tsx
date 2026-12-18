import { StrictMode, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { IconHandle } from "@animateicons/react";
import { BellIcon, BookOpenIcon, ChartLineIcon, ChartSplineIcon, ChevronsLeftIcon, DoorOpenIcon, LayoutGridIcon, ListChecksIcon, ClapperboardIcon, MenuIcon, MessageSquareIcon, NetworkIcon, SettingsIcon, TargetIcon } from "@animateicons/react/lucide";
import "./styles.css";
import * as api from "./analytics/service";
import type { AnalyticsFilters } from "./analytics/service";
import { Dashboard } from "./sections";
import { ProgressTab } from "./growth";
import { downloadCsv, Icon, Txt } from "./ui";
import { GapPage, Period } from "./gap";
import { OrgPage } from "./org";
import { BenchmarkPage } from "./bt";
import { PsyPage } from "./psy";
import { VideoPage } from "./vc";
import { IdpPage } from "./idp";
import { LcaPage } from "./lca";
import { OnboardPage } from "./onboard";
import { AiProvider, insightRows, loadEngagement, loadProgress, useAiPref } from "./ai";
import { startMotion } from "./motion";
import { burst, startBurst } from "./burst";

const TABS: [string, string, () => ReactNode][] = [["engagement", "Engagement & Activity", Icon.users], ["progress", "Learning Progress & Skill Growth", Icon.chart]];

const iso = (d: Date) => d.toISOString().slice(0, 10);

// Export = the overdue-staff list (audit-facing, spec §6). While AI insights are on, both tabs' insights follow it.
async function exportCsv(f: AnalyticsFilters, ai: boolean) {
  const [c, e, p] = await Promise.all([api.getCompliance(f), ai ? loadEngagement(f) : null, ai ? loadProgress(f) : null]);
  downloadCsv(`overdue-staff-${f.from}_${f.to}.csv`, [["Learner", "Department", "Mandatory Course", "Due Date", "Days Overdue"], ...(c?.overdue ?? []).sort((a, b) => b.daysOverdue - a.daysOverdue).map(r => [r.learner, r.department, r.course, r.dueDate, r.daysOverdue]),
    ...(ai ? insightRows([...(e ?? []), ...(p ?? [])]) : [])]);
}

type AIcon = typeof BellIcon;
const NAV: [string, AIcon][] = [["Dashboard", LayoutGridIcon], ["Video Courses", ClapperboardIcon], ["Assessments", BookOpenIcon], ["KSA", TargetIcon], ["Org Hierarchy", NetworkIcon], ["Analytics", ChartLineIcon], ["Development Plans", ListChecksIcon], ["Learning Curves", ChartSplineIcon], ["Onboarding", DoorOpenIcon], ["Config", SettingsIcon]];

/** Icon keeps playing while hovered; stops on leave, or when `off` (e.g. the row becomes the selected one). */
function useLoop(off?: boolean) {
  const ref = useRef<IconHandle>(null), loop = useRef(0);
  const stop = () => { clearInterval(loop.current); loop.current = 0; ref.current?.stopAnimation(); };
  const play = () => { if (off) return; ref.current?.startAnimation(); loop.current = window.setInterval(() => ref.current?.startAnimation(), 1100); };
  useEffect(() => { if (off) stop(); return () => clearInterval(loop.current); }, [off]);
  return { ref, play, stop };
}

/** Sidebar row: its icon plays on hover, except on the selected row. */
function NavItem({ label, Ico, current, onClick, expanded }: { label: string; Ico: AIcon; current?: boolean; onClick: (e: MouseEvent) => void; expanded?: boolean }) {
  const { ref, play, stop } = useLoop(current);
  return <a href="#" aria-current={current ? "page" : undefined} aria-expanded={expanded} onClick={onClick}
    onMouseEnter={play} onMouseLeave={stop}>
    <Ico ref={ref} size={18} className="ai" /><span className="lb">{label}</span></a>;
}

// Filters, date range and section live in the query string.
// push: a drill-down step, so browser back steps out of it; otherwise the entry is replaced.
export type Put = (patch: Record<string, string>, push?: boolean) => void;
function useQS() {
  const [qs, set] = useState(() => new URLSearchParams(location.search));
  useEffect(() => { const h = () => set(new URLSearchParams(location.search)); addEventListener("popstate", h); return () => removeEventListener("popstate", h); }, []);
  const put: Put = (patch, push = false) => {
    const n = new URLSearchParams(qs);
    for (const [k, v] of Object.entries(patch)) v ? n.set(k, v) : n.delete(k);
    history[push ? "pushState" : "replaceState"](null, "", n.size ? `?${n}` : location.pathname);
    set(n);
  };
  return [qs, put] as const;
}
// Sidebar items that have a screen; the others do nothing yet.
const PAGES: Record<string, string> = { Analytics: "", "Video Courses": "vc", Assessments: "bt", KSA: "gap", "Org Hierarchy": "org", "Development Plans": "idp", "Learning Curves": "lca", Onboarding: "ob" }
// Benchmarking and psychometric tests share one entry; the trainee placement round (psy) opens from its list.
const navPage = (p: string) => p === "psy" ? "bt" : p;

function App() {
  const [qs, put] = useQS();
  const [toastMsg, setToast] = useState("");
  // While scrolling, ignore hover: content sliding under a still cursor would fire chart tooltips
  // (full Recharts re-render) and the heatmap's blurred glass tips on every frame.
  useEffect(() => {
    let t = 0;
    const el = document.querySelector(".content")!;
    const h = () => { el.classList.add("scrolling"); clearTimeout(t); t = window.setTimeout(() => el.classList.remove("scrolling"), 150); };
    addEventListener("scroll", h, { passive: true }); return () => removeEventListener("scroll", h);
  }, []);
  useEffect(() => {
    let t = 0;
    const h = (e: Event) => { setToast((e as CustomEvent<string>).detail); clearTimeout(t); t = window.setTimeout(() => setToast(""), 3000); };
    window.addEventListener("toast", h); return () => window.removeEventListener("toast", h);
  }, []);

  const page = qs.get("page") ?? "";
  // Analytics defaults to the last 30 days; Knowledge Gap Analysis to the current year
  const from = qs.get("from") ?? (d => (d.setMonth(d.getMonth() - 6), iso(d)))(new Date()), to = qs.get("to") ?? iso(new Date());
  const f: AnalyticsFilters = useMemo(() => ({ from, to, departments: [], roles: [], branches: [] }), [from, to]);
  const fk = JSON.stringify(f);

  useEffect(() => { document.title = `${page === "gap" ? "Knowledge Gap Analysis" : page === "org" ? "Organization Info" : page === "bt" ? "Assessments" : page === "psy" ? "Psychometric Assessment" : page === "vc" ? "Video Courses" : page === "idp" ? "Development Plans" : page === "lca" ? "Learning Curves" : page === "ob" ? "Onboarding" : "Analytics"} · HumanEdge`; }, [page]);
  const tab = qs.get("tab") ?? "engagement";
  const [ai, setAi] = useAiPref();
  const [shut, setShut] = useState(false);
  const menu = useLoop();
  const flip = (e: MouseEvent) => { e.preventDefault(); setShut(v => !v); };
  // Collapsed rail: the row's name in a glass tip. Fixed-position, because the sidebar clips overflow.
  const [hint, setHint] = useState<{ t: string; y: number } | null>(null);
  const point = (e: { target: EventTarget }) => {
    const a = (e.target as HTMLElement).closest("a"), r = a?.getBoundingClientRect();
    setHint(a && r ? { t: a.textContent ?? "", y: r.top + r.height / 2 } : null);
  };

  // Onboarding takes the whole screen: no sidebar or top bar, a Dashboard button top left brings you back.
  if (page === "ob") return <><OnboardPage qs={qs} onExit={() => put({ page: "", name: "", team: "", join: "" }, true)} />{toastMsg && <div className="toast" role="status">{toastMsg}</div>}</>;

  return (
    <div className="shell" data-collapsed={shut || undefined}>
      <aside className="sidebar" onMouseOver={point} onFocus={point} onMouseLeave={() => setHint(null)} onBlur={() => setHint(null)}>
        <div className="logo"><span className="logo-mark">h</span><span className="lb">human edge<i>.</i></span></div>
        <nav className="nav" aria-label="Main">{NAV.map(([label, Ico]) => <NavItem key={label} label={label} Ico={Ico} current={label in PAGES && PAGES[label] === navPage(page)}
          onClick={e => { e.preventDefault(); if (label in PAGES && PAGES[label] !== page) { const n = new URLSearchParams(); for (const k of ["from", "to"]) { const v = qs.get(k); if (v) n.set(k, v); } if (PAGES[label]) n.set("page", PAGES[label]); history.pushState(null, "", `?${n}`); dispatchEvent(new PopStateEvent("popstate")); } }} />)}</nav>
        <div className="nav-foot"><NavItem label="Chat" Ico={MessageSquareIcon} onClick={e => e.preventDefault()} />
          <span className="collapse-ico"><NavItem label={shut ? "Expand" : "Collapse"} Ico={ChevronsLeftIcon} onClick={flip} expanded={!shut} /></span></div>
      </aside>
      {shut && hint && <div className="tip nav-tip" role="tooltip" style={{ top: hint.y }}>{hint.t}</div>}
      <div className="main">
        <header className="topbar">
          <div className="topbar-left"><button className="icon-btn menu-btn" aria-label={shut ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!shut} onClick={flip} onMouseEnter={menu.play} onMouseLeave={menu.stop}><MenuIcon ref={menu.ref} size={20} /></button><h2><Txt text="Welcome John 👋" /></h2></div>
          <div className="topbar-right"><BellIcon size={22} className="ai" /><span className="avatar">JD</span></div>
        </header>
        <main className="content">
          {page === "gap" ? <GapPage qs={qs} put={put} f={f} fk={fk} /> : page === "org" ? <OrgPage qs={qs} put={put} /> : page === "bt" ? <BenchmarkPage put={put} /> : page === "psy" ? <PsyPage qs={qs} put={put} /> : page === "vc" ? <VideoPage qs={qs} put={put} /> : page === "idp" ? <IdpPage qs={qs} put={put} /> : page === "lca" ? <LcaPage qs={qs} put={put} /> : <>
          <div className="page-head">
            <div><h1><Txt text="Analytics" /></h1><p><Txt text="Monitor engagement, course progress and compliance across your learners" delay={200} /></p></div>
            <div className="head-actions">
              <button className="switch" role="switch" aria-checked={ai} onClick={() => setAi(!ai)}>AI insights<span className="switch-track" aria-hidden /></button>
              <Period f={f} put={put} />
              <button className="btn-primary" data-burst onClick={e => burst(e.currentTarget, e).then(() => exportCsv(f, ai))}>Export <Icon.download /></button>
            </div>
          </div>
          <div className="tabs" role="tablist" aria-label="Analytics views">
            {TABS.map(([k, l, Ico]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => put({ tab: k === "engagement" ? "" : k })}><Ico />{l}</button>)}
          </div>
          <AiProvider tab={tab} f={f} fk={fk} on={ai}>{tab === "progress" ? <ProgressTab f={f} fk={fk} /> : <Dashboard f={f} fk={fk} />}</AiProvider>
          </>}
        </main>
      </div>
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </div>
  );
}

startMotion();
startBurst();
// create the root once: a hot reload re-runs this module
const el = document.getElementById("root")! as HTMLElement & { root?: Root };
(el.root ??= createRoot(el)).render(<StrictMode><App /></StrictMode>);
