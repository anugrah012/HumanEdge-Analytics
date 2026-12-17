// AI insight layer on the Analytics page (spec "AI suggestions for LMS analytics", 17 Dec 2026). Admin role.
// Each card gets a strip under its title: headline, then on "Show more" what it means, why, and suggested actions.
// The AI never changes a number and never acts alone: every action opens a confirm listing who it reaches.
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import * as api from "./analytics/service";
import type { AnalyticsFilters } from "./analytics/service";
import { engagement, progress, rank, EARLY, type Action, type Insight, type Severity } from "./analytics/insights";
import { Arrow, Card, Overlay, toast, useAsync, type Async } from "./ui";
import { Orb } from "./bt";

// ---------- data: the same service calls the cards make ----------
const days = (f: AnalyticsFilters) => Math.round((+new Date(f.to) - +new Date(f.from)) / 864e5) + 1;
export async function loadEngagement(f: AnalyticsFilters) {
  const [au, lf, dv, ts, pk, sc, fn, fa, co, low] = await Promise.all([api.getActiveUsers(f), api.getLoginFrequency(f), api.getDeviceSplit(f), api.getTimeSpent(f), api.getPeakUsage(f),
    api.getStartCompletion(f), api.getFunnel(f), api.getFirstActivity(f), api.getCompliance(f), api.getLearners(f, "low")]);
  if (!au || !fn || !fa || !co) return null;
  return engagement({ au, lf, dv, ts, pk, sc, fn, fa: { ...fa, notStarted: fn.assigned - fn.inProgress }, co, low, days: days(f), today: f.to });
}
export async function loadProgress(f: AnalyticsFilters) {
  const [rs, all] = await Promise.all([api.getSkillRecords(f), api.getSkillRecords({ ...f, from: "2000-01-01" })]);
  return rs && all ? progress(rs, all, f.to) : null;
}
/** CSV block appended to the Analytics export while insights are on; each row marked AI-generated. */
export const insightRows = (xs: Insight[]) => [[], ["AI insights (AI-generated; numbers from the dashboard, wording from rules)"],
  ["Card", "Priority", "Headline", "What it means", "Why", "Suggested actions", "Confidence", "Generated on", "Label"],
  ...xs.map(x => [x.title, SEV[x.severity][0], x.headline, x.explain, x.diagnose, x.actions.map(a => a.label).join("; "), x.lowData ? "Not enough data" : x.confidence.toFixed(2), x.generatedAt, "AI-generated"])];

// ---------- per-user preference: show or hide insights ----------
const KEY = "he-ai-insights";
export function useAiPref() {
  const [on, set] = useState(() => localStorage.getItem(KEY) !== "off");
  return [on, (v: boolean) => { localStorage.setItem(KEY, v ? "on" : "off"); set(v); }] as const;
}

// Severity: the spec's red is the Analytics warning orange (no red on Analytics), amber, then grey.
const SEV: Record<Severity, [string, string]> = { high: ["High priority", "var(--st-warn)"], medium: ["Medium priority", "var(--c-amber)"], low: ["Low priority", "var(--st-none)"], info: ["For information", "var(--st-none)"] };
type Fb = "up" | "down" | "irrelevant" | "done";
type Store = { q: Async<Insight[] | null>; open: string[]; flip: (card: string, open?: boolean) => void; fb: Record<string, Fb>; give: (card: string, v?: Fb) => void };
const Ctx = createContext<Store | null>(null);

export function AiProvider({ tab, f, fk, on, children }: { tab: string; f: AnalyticsFilters; fk: string; on: boolean; children: ReactNode }) {
  const q = useAsync(() => (on ? (tab === "progress" ? loadProgress(f) : loadEngagement(f)) : Promise.resolve(null)), [fk, tab, on]);
  const [open, setOpen] = useState<string[]>([]), [fb, setFb] = useState<Record<string, Fb>>({});
  useEffect(() => setOpen([]), [tab]);
  const store: Store = {
    q, open, fb,
    flip: (card, to) => setOpen(o => ((to ?? !o.includes(card)) ? [...o.filter(c => c !== card), card] : o.filter(c => c !== card))),
    give: (card, v) => setFb(s => { const n = { ...s }; if (v) n[card] = v; else delete n[card]; return n; }),
  };
  return <Ctx.Provider value={on ? store : null}>{children}</Ctx.Provider>;
}

const day = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const Dot = ({ s }: { s: Severity }) => <i className="ai-dot" style={{ background: SEV[s][1] }} role="img" aria-label={SEV[s][0]} title={SEV[s][0]} />;
const Roll = ({ t }: { t: string }) => <span className="org-btn-l" aria-hidden><span>{t}</span><span>{t}</span></span>;
const go = (page: string) => { const n = new URLSearchParams(location.search); for (const k of [...n.keys()]) if (k !== "from" && k !== "to") n.delete(k); n.set("page", page); history.pushState(null, "", `?${n}`); dispatchEvent(new PopStateEvent("popstate")); };
const thumb = (down?: boolean) => <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={down ? { rotate: "180deg" } : undefined}><path d="M7 10v12M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" /></svg>;

// ---------- the strip inside each card ----------
export function Ai({ card }: { card: string }) {
  const s = useContext(Ctx);
  const [act, setAct] = useState<Action | null>(null), [why, setWhy] = useState(false);
  const x = s?.q.data?.find(i => i.card === card);
  if (!s) return null;
  if (s.q.status === "loading") return <div className="ai-strip ai-wait" aria-hidden><Orb size={18} state="think" /><span className="skel" style={{ height: 14, width: "60%" }} /></div>;
  if (!x) return null;
  const fb = s.fb[card], open = s.open.includes(card) && fb !== "irrelevant" && fb !== "done", id = `ai-${card}`;
  if (fb === "irrelevant") return <div className="ai-strip ai-off" id={id}><span className="muted">Insight hidden for this card.</span><button className="btn-text" onClick={() => s.give(card)}>Show it again</button></div>;
  const rate = (v: Fb) => { s.give(card, fb === v ? undefined : v); if (fb !== v) toast("Thanks, your feedback helps tune these insights"); };
  return <div className={`ai-strip${open ? " open" : ""}`} id={id}>
    <div className="ai-head">
      <Orb size={18} />
      <Dot s={x.severity} />
      <span className="ai-line">{x.headline}</span>
      {fb === "done" ? <span className="chip success">Done</span> : !x.lowData && x.confidence < EARLY && <span className="chip neutral" title="Based on little data so far">Early signal</span>}
      <button className="btn-text ai-more" aria-expanded={open} aria-controls={`${id}-b`} onClick={() => (fb === "done" ? s.give(card) : s.flip(card))}>{fb === "done" ? "Undo" : open ? "Show less" : "Show more"}</button>
    </div>
    {open && <div className="ai-body" id={`${id}-b`}>
      <dl className="ai-dl">
        <dt>{x.lowData ? "What we see" : "What it means"}</dt><dd>{x.explain}</dd>
        <dt>{x.lowData ? "What to do" : "Why"}</dt><dd>{x.diagnose}</dd>
      </dl>
      {x.actions.length > 0 && <div className="ai-acts" role="group" aria-label="Suggested actions">
        {x.actions.map(a => <button key={a.label} className="btn-ghost org-btn" aria-label={a.label} onClick={() => setAct(a)}><Roll t={a.label} /></button>)}
      </div>}
      <div className="ai-foot">
        <span className="ai-tag">AI-generated · {day(x.generatedAt)}</span>
        <button className="btn-text" onClick={() => setWhy(true)}>Why this?</button>
        <span className="ai-fb">
          <button className={`icon-btn has-tip${fb === "up" ? " on" : ""}`} aria-pressed={fb === "up"} aria-label="Helpful" onClick={() => rate("up")}>{thumb()}<span className="tip" aria-hidden>Helpful</span></button>
          <button className={`icon-btn has-tip${fb === "down" ? " on" : ""}`} aria-pressed={fb === "down"} aria-label="Not helpful" onClick={() => rate("down")}>{thumb(true)}<span className="tip" aria-hidden>Not helpful</span></button>
          <button className="btn-text" onClick={() => s.give(card, "irrelevant")}>Not relevant</button>
          <button className="btn-text" onClick={() => { s.give(card, "done"); toast(`Marked as done: ${x.title}`); }}>Already done</button>
        </span>
      </div>
    </div>}
    {act && <Confirm a={act} onClose={() => setAct(null)} />}
    {why && <Why x={x} onClose={() => setWhy(false)} />}
  </div>;
}

// What each action does once confirmed. "go" actions continue on another screen instead.
const VERB: Record<Action["id"], [string, string, (n: number) => string]> = {
  send_reminder: ["Send reminder", "The reminder goes to", n => `Reminder sent to ${n === 1 ? "1 person" : `${n} people`}`],
  escalate: ["Send escalation", "The escalation goes to", n => `Escalation sent to ${n === 1 ? "1 manager" : `${n} managers`}`],
  schedule_session: ["Schedule session", "The session is set for", () => "Live session scheduled; invites go out with the next reminder"],
  flag_review: ["Flag for review", "Content team reviews", () => "Flagged for content review"],
  extend_due: ["", "", () => ""], assign_course: ["", "", () => ""], recommend_course: ["", "", () => ""],
};
function Confirm({ a, onClose }: { a: Action; onClose: () => void }) {
  const [verb, lead, done] = VERB[a.id], n = Math.max(a.total ?? 0, a.targets.length), more = n - a.targets.length;
  return <Overlay title={a.label} onClose={onClose} xClose>
    <div className="ps-dec">
      <p className="muted">{a.go ? <>Continue in <b>{a.go.label}</b> for {n === 1 ? "this one" : `these ${n.toLocaleString("en-US")}`}:</> : <>{lead} {n === 1 ? "this one" : `these ${n.toLocaleString("en-US")}`}:</>}</p>
      <ul className="ai-targets">{a.targets.map((t, i) => <li key={`${t.name}${i}`}><b>{t.name}</b><span>{t.detail}</span></li>)}{more > 0 && <li className="ai-more-n">and {more.toLocaleString("en-US")} more</li>}</ul>
      <p className="ai-tag">Suggested by AI. Nothing happens until you confirm.</p>
      <div className="modal-actions"><button className="btn-ghost" onClick={onClose}>Cancel</button>
        {a.go ? <button className="btn-primary" onClick={() => { onClose(); go(a.go!.page); }}>Open {a.go.label} <Arrow /></button>
          : <button className="btn-primary" onClick={() => { toast(done(n)); onClose(); }}>{verb}</button>}</div>
    </div>
  </Overlay>;
}

function Why({ x, onClose }: { x: Insight; onClose: () => void }) {
  return <Overlay title="Why this insight?" onClose={onClose} xClose>
    <div className="ps-dec">
      <p className="muted">{x.title}: {x.headline}</p>
      <dl className="ai-facts">{x.facts.map(f => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>
      <dl className="ai-dl"><dt>How it's calculated</dt><dd>{x.formula}</dd>
        <dt>Confidence</dt><dd>{x.lowData ? "Not enough data for a reliable read" : `${Math.round(x.confidence * 100)}%${x.confidence < EARLY ? " (early signal)" : ""}, based on how much data the card holds`}</dd></dl>
      <p className="ai-tag">AI-generated on {day(x.generatedAt)} · rules v1. Numbers come from the dashboard; AI only writes the words.</p>
    </div>
  </Overlay>;
}

// ---------- Top 3 this period ----------
export function AiTop() {
  const s = useContext(Ctx);
  const [shut, setShut] = useState(false);
  if (!s) return null;
  const q: Async<Insight[]> = { ...s.q, status: s.q.status === "ready" && s.q.data ? "ready" : s.q.status === "ready" ? "empty" : s.q.status };
  const view = (card: string) => { s.flip(card, true); requestAnimationFrame(() => document.getElementById(`ai-${card}`)?.scrollIntoView({ behavior: "smooth", block: "center" })); };
  return <Card className="c12 ai-top" q={q} skeleton={120} title={<><Orb size={22} />Top 3 this period</>}
    sub="Ranked by risk: compliance first, then completion, then engagement"
    tools={<button className="btn-text" aria-expanded={!shut} onClick={() => setShut(v => !v)}>{shut ? "Show" : "Hide"}</button>}>
    {xs => {
      if (shut) return null;
      const top = rank(xs).filter(x => s.fb[x.card] !== "irrelevant" && s.fb[x.card] !== "done").slice(0, 3);
      if (!top.length) return <p className="muted">Nothing needs attention this period.</p>;
      return <ol className="ai-list">{top.map((x, i) => <li key={x.card}>
        <span className="rank">{i + 1}</span><Dot s={x.severity} />
        <span className="ai-card">{x.title}</span>
        <span className="ai-line">{x.headline}</span>
        <button className="btn-text" onClick={() => view(x.card)}>View <Arrow /></button>
      </li>)}</ol>;
    }}
  </Card>;
}
