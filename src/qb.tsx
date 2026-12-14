// Assessments › Create test: one builder for benchmarking, psychometric and combined tests. The quiz builder from "HumanEdge Quiz Generation System – Architecture" (11 Dec 2026). Role: Admin (HR, one bank).
// Six steps, a running summary on the right, each Continue saves a draft:
//   1 Target  2 Skill domains  3 Categories  4 Questions & difficulty  5 Settings  6 Generate & review (pool first, AI drafts the rest)
// Publish unlocks only when every slot holds an approved question. Generation, pool and PDF are mocked; the real ones live on the server.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import * as Z from "./analytics/quiz";
import type { Cat, Diff, Mix } from "./analytics/quiz";
import { Arrow, Overlay, Seg, toast, Txt } from "./ui";
import { Ico, Orb, Pop } from "./bt";
import { burst } from "./burst";
import chime from "./assets/generate.mp3";
import * as sfx from "./sfx";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const STEPS = ["Target", "Skill domains", "Categories", "Questions", "Settings", "Generate & review"];
const svg = (d: ReactNode, s = 18) => <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
const CAT_ICO: Record<Cat, () => ReactNode> = {
  NUM: () => svg(<path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16" />),
  LOG: () => svg(<><circle cx="6" cy="6" r="2.5" /><circle cx="18" cy="12" r="2.5" /><circle cx="6" cy="18" r="2.5" /><path d="M8.3 7.2 15.7 11M8.3 16.8l7.4-3.8" /></>),
  COM: () => svg(<path d="M4 5h16v11H9l-5 4z" />),
  JKP: () => svg(<><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" /><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" /></>),
  ACC: () => svg(<><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.3-4.3M8.5 11l2 2 3.5-3.5" /></>),
  SJT: () => svg(<><path d="M12 3v6M12 9l-6 5v6M12 9l6 5v6" /></>),
  BEH: () => svg(<><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>),
  OTH: () => svg(<path d="M12 5v14M5 12h14" />),
};
const ding = () => { sfx.unlock(); sfx.select(); };
const mins = (m: number) => `${Math.round(m)} min`;
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const short = (r: Z.JobRole) => r[0].split(" / ")[0];

// ---------- builder state ----------
type Row = { n: number; diff: Diff | "Simple" | "Complex"; mix: Mix; w: Record<string, number>; subs: number[] };
type Settings = { title: string; total: number; per: boolean; sec: Partial<Record<Cat, number>>; shQ: boolean; shO: boolean; pass: string; from: string; to: string; who: string[] };
export type Made = { name: string; title: string; level: string; kind: Z.Kind; cats: string; n: number; status: "Draft" | "In review" | "Published" };
const KIND_KEYS = Object.keys(Z.KINDS) as Z.Kind[];
const KIND_ICO: Record<Z.Kind, () => ReactNode> = { bench: CAT_ICO.JKP, psy: CAT_ICO.BEH, both: () => svg(<path d="m12 3 9 5-9 5-9-5zM3 13l9 5 9-5" />) };
const LABEL = ["Continue", "Continue", "Continue", "Continue", "Generate Questions", "Publish Test"];
const NEXT = ["Pick the skill domains", "Pick what the test measures", "Set questions and difficulty", "Title, time and who sees results", "Pool questions first, AI drafts the rest", "Assign it or download the PDF"];
const chev = (d: 1 | -1) => svg(<path d={d < 0 ? "m14.5 6-6 6 6 6" : "m9.5 6 6 6-6 6"} />, 14);
const lock = () => svg(<><rect x="5.5" y="11" width="13" height="9" rx="2" /><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" /></>, 10);

/** count for a category: BEH is the sum of its sub-scales */
const count = (c: Cat, r: Row, subs: boolean[]) => c === "BEH" ? sum(r.subs.filter((_, i) => subs[i])) : r.n;

export function Builder({ onExit, onFull }: { onExit: (m: Made | null) => void; onFull: () => void }) {
  const [intro, setIntro] = useState(true);
  const [step, setStep] = useState(0), [reach, setReach] = useState(0), [saved, setSaved] = useState<Date | null>(null);
  const [kind, setKind] = useState<Z.Kind>("bench");
  const [dept, setDept] = useState("CRD"), [role, setRole] = useState("Credit Analyst / Credit Officer"), [level, setLevel] = useState(6), [generic, setGeneric] = useState(false);
  const R = generic ? null : Z.JOB_ROLES.find(r => r[0] === role) ?? null, L = generic ? 0 : level;
  const sug = useMemo(() => Z.suggest(dept, R, L), [dept, R, L]);
  const [doms, setDoms] = useState<string[]>([]), [domKey, setDomKey] = useState("");
  const [cats, setCats] = useState<Cat[]>([]), [subs, setSubs] = useState([true, true, true]), [oth, setOth] = useState({ name: "", desc: "" }), [validity, setValidity] = useState(true);
  const [rows, setRows] = useState<Partial<Record<Cat, Row>>>({});
  const [set, setSet] = useState<Settings | null>(null);
  const [review, setReview] = useState<Item[] | null>(null), [revKey, setRevKey] = useState(""), [fresh, setFresh] = useState(false), [published, setPublished] = useState(false);
  const mix0 = Z.LEVELS[(L || 5) - 1][1];
  // a kind only offers its own categories (plus Other), so switching drops the ones it doesn't offer
  const pickKind = (k: Z.Kind) => { ding(); setKind(k); setCats(cs => cs.filter(c => c === "OTH" || Z.KINDS[k][2].includes(c))); };

  // entering a step fills its defaults from the earlier ones (kept if the user already changed them)
  const enter = (s: number) => {
    const key = `${dept}|${R?.[0]}|${L}`;
    if (s === 1 && key !== domKey) { setDomKey(key); setDoms(Object.keys(Z.DOMAINS).filter(d => sug[d].score >= .6)); }
    if (s === 3) setRows(rs => { const n = { ...rs }; for (const c of cats) n[c] ??= { n: Z.CATS[c][3], diff: c === "BEH" ? "Mixed" : c === "SJT" ? "Simple" : "Mixed", mix: [...mix0] as Mix, w: {}, subs: [10, 10, 10] }; return n; });
    if (s === 4 && !set) setSet({ title: generic ? `${Z.DEPTS[dept][0]} ${Z.KINDS[kind][0].toLowerCase()} test` : `${short(R!)} · L${L} ${Z.KINDS[kind][0].toLowerCase()} test`, total: Math.ceil(est / 5) * 5, per: false, sec: {}, shQ: true, shO: true, pass: "", from: today(0), to: today(14), who: ["Employee", "HR"] });
    const bp = JSON.stringify([cats, rows, doms, subs, validity && hasVal, oth.name]); // blueprint changed since the last draft: draft again
    if (s === 5 && bp !== revKey) { setRevKey(bp); setFresh(true); setReview(draftItems(cats, rows, doms, subs, validity && hasVal, oth.name)); }
  };
  const go = (s: number) => { ding(); enter(s); setStep(s); setReach(r => Math.max(r, s)); if (s > step) setSaved(new Date()); scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }); };

  const hasVal = cats.includes("BEH") || cats.includes("SJT");
  const live = cats.filter(c => rows[c]);
  const counts = live.map(c => count(c, rows[c]!, subs));
  const est = sum(live.map((c, i) => counts[i] * Z.CATS[c][2])) + (validity && hasVal ? Z.VALIDITY_ITEMS * .25 : 0);
  const total = sum(counts);
  const mixBad = live.filter(c => c !== "BEH" && c !== "SJT" && rows[c]!.diff === "Mixed" && sum(rows[c]!.mix) !== 100);
  const warns = [
    ...live.filter((c, i) => counts[i] > 50).map(c => `${Z.CATS[c][0]} asks for ${count(c, rows[c]!, subs)} questions. Over 50 may not fill in one run.`),
    ...doms.filter(d => Z.unusual(d, L)).map(d => `${Z.DOMAINS[d]} is unusual at L${L}.`),
  ];
  const ok = [
    !!dept && (generic || (!!R && level >= R[3] && level <= R[4])),
    doms.length > 0,
    cats.length > 0 && (!cats.includes("OTH") || !!oth.name.trim()) && (!cats.includes("BEH") || subs.some(Boolean)),
    live.length === cats.length && mixBad.length === 0 && counts.every(n => n > 0),
    !!set?.title.trim() && !!set && set.total > 0 && set.from <= set.to && set.who.length > 0,
    !!review && review.every(q => q.st === "ok"),
  ];
  const why = ["Pick a department, role and level", "Pick at least one skill domain", cats.includes("OTH") && !oth.name.trim() ? "Name your Other category" : "Pick at least one category",
    mixBad.length ? `${Z.CATS[mixBad[0]][0]}: the mix must total 100%` : "Every category needs at least one question", "Add a title, time limit, dates and who sees results", "Approve every question first"][step];
  const target = generic ? `Anyone in ${Z.DEPTS[dept][0]}` : `${short(R!)} · L${L}`;
  const heads: [string, ReactNode][] = [
    ["What kind of test, and who is it for?", "Roles are filtered to the department, levels to the role's range."],
    ["Which skill domains should it cover?", <>Suggested for {R ? `${short(R)} at L${L}` : `a generic ${Z.DEPTS[dept][0]} test`}, marked {Ico.spark(11)}. Hover a chip to see why.</>],
    ["What should the test measure?", kind === "psy" ? "Judgement and behaviour. Validity checks are added for you." : kind === "bench" ? "Knowledge and skills for the role. Add your own under Other." : "Pick from both groups. Validity checks are added when you pick judgement or behaviour."],
    ["How many questions, and how hard?", `Mixed starts from the ${L ? `L${L}` : "default"} mix (${mix0.join(" / ")}). Counts round so they always add up.`],
    ["Test settings", "Employees see these when they open the test."],
    [fresh ? "Building your test" : "Review the questions", "Pool questions arrive approved. Approve, edit, replace or reject the AI drafts."],
  ];

  const made = (status: Made["status"]): Made => ({ name: set?.title || (R ? `${short(R)} test` : "Untitled test"), title: R ? short(R) : `${Z.DEPTS[dept][0]} (generic)`, level: L ? `L${L}` : "Any", kind, cats: cats.join(" · ") || "—", n: total, status });
  const exit = () => { if (published) return onExit(made("Published")); if (step === 0 && reach === 0) return onExit(null); if (confirm("Leave the builder? Your draft is saved.")) onExit(made(step === 5 ? "In review" : "Draft")); };
  const next = () => step === 5 ? (sfx.unlock(), sfx.applied(), setPublished(true), scrollTo({ top: 0 })) : (step === 4 && (sfx.unlock(), sfx.play(chime)), go(step + 1));

  // step 1 starts as a side drawer (like New Video); Continue opens the full builder at step 2
  if (intro) return <Overlay side xClose onClose={() => onExit(null)} title={<Txt text="Create test" />}>
    <div className="bt-body vc-nv qb">
      <div className="bt-hero"><Orb size={32} /><div><h4>What kind of test, and who is it for?</h4><p>AI suggests the skill domains from this. You review every question before it goes live.</p></div></div>
      <Target {...{ kind, pickKind, dept, setDept, role, setRole, level, setLevel, generic, setGeneric }} R={R} />
      <div className="bt-foot"><button className="btn-ghost push" onClick={() => onExit(null)}>Cancel</button>
        <button className="bt-accept vc-gob" data-burst disabled={!ok[0]} onClick={e => burst(e.currentTarget, e).then(() => { onFull(); setIntro(false); go(1); })}>{Ico.spark(14)}Continue<Arrow /></button></div>
    </div></Overlay>;
  return <div className="vc-page qb">
    <div className="vc-head">
      <nav className="vc-crumb" aria-label="Breadcrumb"><button className="btn-text" onClick={exit}>{Ico.back()}Assessments</button></nav>
      <div className="vc-title"><h1><Txt text={published ? made("Published").name : "Create test"} /></h1><span className={`chip ${published ? "success" : "neutral"} vc-chip`}>{published ? "Published" : "Draft"}</span></div>
      <p className="vc-meta">{[Z.KINDS[kind][0], target, published ? "" : saved ? `Draft saved at ${saved.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : "Not saved yet"].filter(Boolean).join(" · ")}</p>
    </div>

    {!published && <ol className="vc-stepper" aria-label="Steps">{STEPS.map((s, i) => {
      const can = i <= reach && (i <= step || ok.slice(step, i).every(Boolean)), st = i < step ? "done" : i === step ? "now" : "next";
      return <li key={s} data-s={st} style={{ ["--i" as string]: i }}>
        <button disabled={!can} aria-current={i === step ? "step" : undefined} onClick={() => go(i)} title={can ? undefined : "Finish the earlier steps first"}>
          <span className="vc-num">{st === "done" ? Ico.check(12) : i + 1}</span>
          <span className="vc-sl"><b>{s}</b><small>{!can && lock()}{st === "done" ? "Saved" : st === "now" ? "In progress" : can ? "Ready" : "Locked"}</small></span>
        </button>{i < STEPS.length - 1 && <i className="vc-con" aria-hidden />}</li>; })}</ol>}

    {published ? <Done m={made("Published")} est={est} back={() => onExit(made("Published"))} /> : <>
    <div className="grid qb-grid">
      <section className="card c8 qb-main" key={step} data-seen="">
        <header className="vc-sh"><div>
          <div className="vc-eb">
            {step > 0 && <button className="vc-nb" onClick={() => go(step - 1)} aria-label={`Back to ${STEPS[step - 1]}`} title={`Back to ${STEPS[step - 1]}`}>{chev(-1)}</button>}
            <span className="vc-eyebrow">Step {step + 1} of {STEPS.length}</span>
            {step < reach && ok[step] && <button className="vc-nb" onClick={() => go(step + 1)} aria-label={`Forward to ${STEPS[step + 1]}`} title={`Forward to ${STEPS[step + 1]}`}>{chev(1)}</button>}
          </div>
          <h2><Txt text={heads[step][0]} /></h2><p>{heads[step][1]}</p></div></header>
        {step === 0 && <Target {...{ kind, pickKind, dept, setDept, role, setRole, level, setLevel, generic, setGeneric }} R={R} />}
        {step === 1 && <Domains doms={doms} setDoms={setDoms} sug={sug} L={L} />}
        {step === 2 && <Cats {...{ kind, cats, setCats, subs, setSubs, oth, setOth, validity, setValidity, hasVal }} />}
        {step === 3 && <Questions cats={live} rows={rows} setRows={setRows} subs={subs} doms={doms} />}
        {step === 4 && set && <SettingsStep s={set} set={setSet} cats={live} rows={rows} subs={subs} beh={cats.includes("BEH")} />}
        {step === 5 && review && <Review items={review} setItems={setReview} n={total} fresh={fresh} loaded={() => setFresh(false)} />}
      </section>
      <Summary {...{ step, kind, target, dept, generic, doms, cats, live, counts, est, total, validity: validity && hasVal, warns, review: fresh ? null : review }} />
    </div>
    {!(step === 5 && fresh) && <div className="vc-dock done"><div className="vc-go">
      {!ok[step] && step !== 5 && <span className="vc-next">{why}</span>}
      <span className="vc-gow"><button className="bt-accept vc-gob" data-burst disabled={!ok[step] && step !== 5} onClick={e => {
        // Publish stays clickable: with questions left, it takes you to the first one instead (PDF: publish only when every slot is approved)
        if (!ok[step]) { const left = review!.filter(q => q.st !== "ok").length; toast(`Approve the ${left} remaining question${left > 1 ? "s" : ""} first`); return document.querySelector(".qb-q:not(.done)")?.scrollIntoView({ behavior: "smooth", block: "center" }); }
        burst(e.currentTarget, e).then(next); }}>{Ico.spark(14)}{LABEL[step]}<Arrow /></button>
        {ok[step] && <span className="tip vc-go-tip" role="tooltip">Next: {NEXT[step]}</span>}</span>
    </div></div>}
    </>}
  </div>;
}
const today = (d: number) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
// switch with a title and one line under it (Video Courses compliance switch)
const Sw = ({ on, flip, t, d }: { on: boolean; flip: () => void; t: string; d: string }) =>
  <button type="button" role="switch" aria-checked={on} className="vc-comp qb-sw" onClick={() => { ding(); flip(); }}><span className="switch-track" aria-hidden /><span><b>{t}</b><small>{d}</small></span></button>;

// ---------- 1. kind + target ----------
function Target({ kind, pickKind, dept, setDept, role, setRole, level, setLevel, generic, setGeneric, R }: { kind: Z.Kind; pickKind: (k: Z.Kind) => void; dept: string; setDept: (s: string) => void; role: string; setRole: (s: string) => void; level: number; setLevel: (n: number) => void; generic: boolean; setGeneric: (b: boolean) => void; R: Z.JobRole | null }) {
  const roles = Z.rolesFor(dept), r = Z.JOB_ROLES.find(x => x[0] === role);
  const pickDept = (d: string) => { setDept(d); const first = Z.rolesFor(d)[0]; if (!Z.rolesFor(d).some(x => x[0] === role)) { setRole(first[0]); setLevel(Math.min(Math.max(level, first[3]), first[4])); } };
  const pickRole = (n: string) => { setRole(n); const x = Z.JOB_ROLES.find(y => y[0] === n)!; setLevel(Math.min(Math.max(level, x[3]), x[4])); };
  return <div className="qb-body">
    <div className="qb-grp"><h3 className="vc-eyebrow">Kind of test</h3>
      <div className="rep-grid" role="radiogroup" aria-label="Kind of test">{KIND_KEYS.map((k, i) => { const I = KIND_ICO[k];
        return <button key={k} type="button" role="radio" className="rep-opt qb-cat" style={{ ["--i" as string]: i }} aria-checked={kind === k} onClick={() => pickKind(k)}>
          <span className="rep-ico"><I /></span><span className="rep-txt"><b>{Z.KINDS[k][0]}</b><small>{Z.KINDS[k][1]}</small></span><i className="rep-radio" /></button>; })}</div></div>
    <div className="qb-grp"><h3 className="vc-eyebrow">Who it's for</h3>
      <div className="bt-field"><label className="bt-lab" htmlFor="qb-d">Department<i>*</i></label>
        <select id="qb-d" className="sel bt-in" value={dept} onChange={e => pickDept(e.target.value)}>{Object.entries(Z.DEPTS).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select></div>
      <Sw on={generic} flip={() => setGeneric(!generic)} t="Generic test" d={`Skip role and level. For anyone in ${Z.DEPTS[dept][0]}.`} />
      <div className={`bt-two qb-two${generic ? " off" : ""}`}>
        <div className="bt-field"><label className="bt-lab" htmlFor="qb-r">Role<i>*</i></label>
          <select id="qb-r" className="sel bt-in" disabled={generic} value={role} onChange={e => pickRole(e.target.value)}>{roles.map(x => <option key={x[0]}>{x[0]}</option>)}</select>
          <span className="bt-hint">{roles.length} roles in {Z.DEPTS[dept][0]}</span></div>
        <div className="bt-field"><label className="bt-lab" htmlFor="qb-l">Level<i>*</i></label>
          <select id="qb-l" className="sel bt-in" disabled={generic} value={level} onChange={e => setLevel(+e.target.value)}>
            {Z.LEVELS.map(([p], i) => r && (i + 1 < r[3] || i + 1 > r[4]) ? null : <option key={p} value={i + 1}>L{i + 1} · {p}</option>)}</select>
          {R && <span className="bt-hint">This role runs L{R[3]}–L{R[4]}. Default mix {Z.LEVELS[level - 1][1].join(" / ")} (Easy / Medium / Hard)</span>}</div>
      </div></div>
  </div>;
}

// ---------- 2. skill domains ----------
function Domains({ doms, setDoms, sug, L }: { doms: string[]; setDoms: (f: (d: string[]) => string[]) => void; sug: Record<string, Z.Suggestion>; L: number }) {
  const keys = Object.keys(Z.DOMAINS), top = keys.filter(d => sug[d].score >= .35).sort((a, b) => sug[b].score - sug[a].score), rest = keys.filter(d => sug[d].score < .35);
  const flip = (d: string) => { ding(); setDoms(ds => ds.includes(d) ? ds.filter(x => x !== d) : [...ds, d]); };
  const chip = (d: string, i: number) => { const s = sug[d], on = doms.includes(d);
    return <button key={d} type="button" role="checkbox" aria-checked={on} className={`bt-chip qb-dom has-tip${Z.unusual(d, L) ? " odd" : ""}`} style={{ ["--i" as string]: i }} onClick={() => flip(d)}>
      {on && <span className="qb-dom-tick">{Ico.check(12)}</span>}{Z.DOMAINS[d]}
      {s.conf ? <em className={`qb-conf ${s.conf === "High" ? "hi" : ""}`}>{s.conf}</em> : s.score >= .35 && <span className="bt-chip-ai" aria-label="Suggested">{Ico.spark(12)}</span>}
      {s.reason && <span className="tip" role="tooltip">{s.reason}</span>}</button>; };
  return <div className="qb-body">
    <div className="qb-grp"><h3 className="vc-eyebrow">Suggested · {top.length}</h3><div className="bt-chips">{top.map(chip)}</div></div>
    <div className="qb-grp"><h3 className="vc-eyebrow">All other domains</h3><div className="bt-chips">{rest.map((d, i) => chip(d, top.length + i))}</div></div>
    <p className="bt-hint">Your picks teach future suggestions for this role and level.</p>
  </div>;
}

// ---------- 3. categories ----------
function Cats({ kind, cats, setCats, subs, setSubs, oth, setOth, validity, setValidity, hasVal }: { kind: Z.Kind; cats: Cat[]; setCats: (f: (c: Cat[]) => Cat[]) => void; subs: boolean[]; setSubs: (s: boolean[]) => void; oth: { name: string; desc: string }; setOth: (o: { name: string; desc: string }) => void; validity: boolean; setValidity: (b: boolean) => void; hasVal: boolean }) {
  const groups: [string, Cat[]][] = [...(kind !== "psy" ? [["Knowledge and skills · Benchmarking", Z.KINDS.bench[2]] as [string, Cat[]]] : []),
    ...(kind !== "bench" ? [["Judgement and behaviour · Psychometric", Z.KINDS.psy[2]] as [string, Cat[]]] : []), ["Your own", ["OTH"]]];
  let i = 0;
  return <div className="qb-body">
    {groups.map(([g, cs]) => <div key={g} className="qb-grp" role="group" aria-label={g}><h3 className="vc-eyebrow">{g}</h3>
      <div className="rep-grid qb-cats">{cs.map(c => { const I = CAT_ICO[c], on = cats.includes(c);
        return <button key={c} type="button" role="checkbox" aria-checked={on} className="rep-opt qb-cat" style={{ ["--i" as string]: i++ }} onClick={() => { ding(); setCats(x => on ? x.filter(y => y !== c) : Z.CAT_KEYS.filter(y => y === c || x.includes(y))); }}>
          <span className="rep-ico"><I /></span><span className="rep-txt"><b>{Z.CATS[c][0]}</b><small>{Z.CATS[c][1]}</small></span><i className="qb-box">{on && Ico.check(11)}</i></button>; })}</div>
      {cs.includes("BEH") && cats.includes("BEH") && <div className="qb-more"><span className="bt-lab">Behaviour & Personality sub-scales</span>
        <div className="bt-chips">{Z.SUBSCALES.map((x, k) => <button key={x} type="button" role="checkbox" aria-checked={subs[k]} className="bt-chip" onClick={() => { ding(); setSubs(subs.map((y, j) => j === k ? !y : y)); }}>{subs[k] && Ico.check(12)}{x}</button>)}</div>
        <span className="bt-hint">No right answers and no difficulty. Results show as Low / Typical / High.</span></div>}
      {cs.includes("OTH") && cats.includes("OTH") && <div className="qb-more"><div className="bt-two qb-two">
        <div className="bt-field"><label className="bt-lab" htmlFor="qb-on">Category name<i>*</i></label><input id="qb-on" className="bt-in" placeholder="e.g. Digital Literacy" value={oth.name} onChange={e => setOth({ ...oth, name: e.target.value })} /></div>
        <div className="bt-field"><label className="bt-lab" htmlFor="qb-od">What should it measure?</label><input id="qb-od" className="bt-in" placeholder="One line" value={oth.desc} onChange={e => setOth({ ...oth, desc: e.target.value })} /></div></div>
        <span className="bt-hint">HumanEdge reviews new categories before they become standard.</span></div>}
    </div>)}
    {hasVal && <Sw on={validity} flip={() => setValidity(!validity)} t="Validity checks" d={`Adds ${Z.VALIDITY_ITEMS} consistency, attention and over-positive items. Never scored.`} />}
  </div>;
}

// ---------- 4. questions and difficulty ----------
function Questions({ cats, rows, setRows, subs, doms }: { cats: Cat[]; rows: Partial<Record<Cat, Row>>; setRows: (f: (r: Partial<Record<Cat, Row>>) => Partial<Record<Cat, Row>>) => void; subs: boolean[]; doms: string[] }) {
  const put = (c: Cat, p: Partial<Row>) => setRows(r => ({ ...r, [c]: { ...r[c]!, ...p } }));
  return <div className="qb-body">
    {cats.map((c, ci) => { const r = rows[c]!, n = count(c, r, subs), I = CAT_ICO[c];
      const mixed = r.diff === "Mixed" && c !== "BEH" && c !== "SJT", mixSum = sum(r.mix), parts = Z.split(r.n, r.mix);
      const wd = doms.map(d => r.w[d] ?? 1), byDom = Z.split(r.n, wd);
      return <section key={c} className="qb-row" style={{ ["--i" as string]: ci }}>
        <header><span className="qb-row-ico"><I /></span><b>{Z.CATS[c][0]}</b><span className="vc-count">{n} questions · {mins(n * Z.CATS[c][2])}</span></header>
        {c === "BEH" ? <div className="qb-subs">{Z.SUBSCALES.map((s, i) => subs[i] && <label key={s} className="bt-field"><span className="bt-hint">{s}</span>
          <input type="number" min={1} max={50} className="bt-in bt-num" value={r.subs[i]} onChange={e => put(c, { subs: r.subs.map((x, j) => j === i ? Math.max(0, +e.target.value) : x) })} /></label>)}</div>
        : <div className="qb-line">
          <label className="bt-field"><span className="bt-hint">Questions</span><input type="number" min={1} max={100} className="bt-in bt-num" value={r.n} onChange={e => put(c, { n: Math.max(0, Math.round(+e.target.value)) })} aria-label={`${Z.CATS[c][0]} questions`} /></label>
          <div className="bt-field"><span className="bt-hint">{c === "SJT" ? "Scenarios" : "Difficulty"}</span>
            {c === "SJT" ? <Seg label="Scenario type" value={r.diff as "Simple" | "Complex"} onChange={v => { ding(); put(c, { diff: v }); }} options={[["Simple", "Simple"], ["Complex", "Complex"]] as ["Simple" | "Complex", string][]} />
              : <Seg label={`${Z.CATS[c][0]} difficulty`} value={r.diff as Diff} onChange={v => { ding(); put(c, { diff: v }); }} options={(["Easy", "Medium", "Hard", "Mixed"] as Diff[]).map(d => [d, d] as [Diff, string])} />}</div>
        </div>}
        {mixed && <div className="qb-mix">{(["Easy", "Medium", "Hard"] as const).map((d, i) => <label key={d} className="qb-pct"><span>{d}</span>
          <input type="number" min={0} max={100} className="bt-in" value={r.mix[i]} onChange={e => put(c, { mix: r.mix.map((x, j) => j === i ? Math.max(0, Math.min(100, Math.round(+e.target.value))) : x) as Mix })} aria-label={`${Z.CATS[c][0]} ${d} %`} /><i>%</i>
          <small>{mixSum === 100 ? `${parts[i]} q` : ""}</small></label>)}
          <span className={`qb-total${mixSum === 100 ? " ok" : ""}`}>{mixSum === 100 ? <>{Ico.check(12)}100%</> : `${mixSum}% · must total 100%`}</span></div>}
        {(c === "JKP" || c === "SJT") && doms.length > 1 && <div className="qb-split"><span className="bt-hint">Split across domains (weight)</span>
          <div className="qb-split-g">{doms.map((d, i) => <label key={d}><span title={Z.DOMAINS[d]}>{Z.DOMAINS[d]}</span>
            <input type="number" min={0} max={9} className="bt-in" value={wd[i]} onChange={e => put(c, { w: { ...r.w, [d]: Math.max(0, Math.round(+e.target.value)) } })} aria-label={`${Z.DOMAINS[d]} weight`} /><small>{byDom[i]} q</small></label>)}</div></div>}
        {n > 50 && <p className="qb-warn">{Ico.info()}Over 50 questions may not fill in one run.</p>}
      </section>; })}
  </div>;
}

// ---------- 5. settings ----------
function SettingsStep({ s, set, cats, rows, subs, beh }: { s: Settings; set: (s: Settings) => void; cats: Cat[]; rows: Partial<Record<Cat, Row>>; subs: boolean[]; beh: boolean }) {
  const put = (p: Partial<Settings>) => set({ ...s, ...p });
  const sw = (k: "per" | "shQ" | "shO", t: string, d: string) => <Sw on={s[k]} flip={() => put({ [k]: !s[k] })} t={t} d={d} />;
  return <div className="qb-body">
    <div className="qb-grp"><h3 className="vc-eyebrow">Basics</h3>
      <div className="bt-field"><label className="bt-lab" htmlFor="qb-t">Title<i>*</i></label><input id="qb-t" className="bt-in" value={s.title} onChange={e => put({ title: e.target.value })} /></div>
      <div className="bt-three">
        <div className="bt-field"><label className="bt-lab" htmlFor="qb-tl">Time limit (min)<i>*</i></label><input id="qb-tl" type="number" min={1} className="bt-in" value={s.total} onChange={e => put({ total: +e.target.value })} /></div>
        <div className="bt-field"><label className="bt-lab" htmlFor="qb-pm">Pass mark (%)</label><input id="qb-pm" type="number" min={0} max={100} className="bt-in" placeholder="Optional" value={s.pass} onChange={e => put({ pass: e.target.value })} /></div>
      </div></div>
    <div className="qb-grp"><h3 className="vc-eyebrow">Attempt window</h3>
      <div className="bt-three">
        <div className="bt-field"><label className="bt-lab" htmlFor="qb-f">Opens<i>*</i></label><input id="qb-f" type="date" className="bt-in" value={s.from} onChange={e => put({ from: e.target.value })} /></div>
        <div className="bt-field"><label className="bt-lab" htmlFor="qb-to">Closes<i>*</i></label><input id="qb-to" type="date" className="bt-in" value={s.to} onChange={e => put({ to: e.target.value })} />
          {s.from > s.to && <span className="qb-warn">Closes before it opens</span>}</div>
      </div></div>
    <div className="qb-grp"><h3 className="vc-eyebrow">Delivery</h3>
      <div className="qb-sws">{sw("per", "Time per section", "Each category gets its own timer too")}{sw("shQ", "Shuffle questions", "A different order for each employee")}{sw("shO", "Shuffle options", "Answers appear in a different order")}</div>
      {s.per && <div className="qb-split-g qb-sec">{cats.map(c => <label key={c}><span>{Z.CATS[c][0]}</span>
        <input type="number" min={1} className="bt-in" value={s.sec[c] ?? Math.ceil(count(c, rows[c]!, subs) * Z.CATS[c][2])} onChange={e => put({ sec: { ...s.sec, [c]: +e.target.value } })} aria-label={`${Z.CATS[c][0]} minutes`} /><small>min</small></label>)}</div>}</div>
    <div className="qb-grp"><h3 className="vc-eyebrow">Who sees results<i className="qb-req">*</i></h3>
      <div className="bt-chips">{["Employee", "Manager", "HR"].map(w => { const on = s.who.includes(w);
        return <button key={w} type="button" role="checkbox" aria-checked={on} className="bt-chip" onClick={() => { ding(); put({ who: on ? s.who.filter(x => x !== w) : [...s.who, w] }); }}>{on && Ico.check(12)}{w}</button>; })}</div>
      {beh && <span className="bt-hint">Behaviour & Personality results go to the employee and HR only, and employees see a consent screen first.</span>}</div>
  </div>;
}

// ---------- 6. generate and review ----------
type Src = "verified" | "bank" | "ai" | "own";
type Item = { id: number; cat: Cat | "VAL"; sec: string; dom?: string; tag: string; stem: string; opts: string[]; key: number; scores?: number[]; rev?: boolean; src: Src; st: "ok" | "review" | "open"; flags: string[]; reason?: string };
const SRC: Record<Src, string> = { verified: "Pool · HumanEdge-verified", bank: "Pool · bank-approved", ai: "AI draft", own: "Written by you" };
const LIKERT = ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"];
const REASONS = ["Wrong key", "Unclear", "Off-topic", "Too easy", "Too hard", "Not Nepal-relevant", "Other"];

// [stem, options, key, effectiveness scores (SJT)]
type T = [string, string[], number, number[]?];
const TPL: Record<Exclude<Cat, "BEH" | "OTH">, ((d: string) => T)[]> = {
  NUM: [
    () => ["A customer borrows NPR 5,00,000 at 12% simple interest a year. What interest is due after 9 months?", ["NPR 40,000", "NPR 45,000", "NPR 50,000", "NPR 60,000"], 1],
    () => ["A branch opens with NPR 18,40,000. Deposits are NPR 6,25,000 and withdrawals NPR 9,10,000. What is the closing cash?", ["NPR 15,55,000", "NPR 15,45,000", "NPR 16,55,000", "NPR 21,25,000"], 0],
    () => ["A loan of NPR 2,40,000 is repaid in 24 equal monthly instalments with no interest. What is each instalment?", ["NPR 8,000", "NPR 10,000", "NPR 12,000", "NPR 24,000"], 1],
  ],
  LOG: [
    () => ["Find the next number: 3, 6, 12, 24, …", ["30", "36", "48", "42"], 2],
    () => ["All tellers are trained in KYC. Ram is a teller. Which must be true?", ["Ram is trained in KYC", "Ram is a manager", "All KYC-trained staff are tellers", "Ram works in Credit"], 0],
    () => ["Five files are filed in a row. C is first, E is last and B comes after A. Which file could be second?", ["A", "B", "E", "C"], 0],
  ],
  COM: [
    () => ["A customer asks about a delayed transfer. Which reply is clearest?", ["Your transfer is processing and will reach the beneficiary by 3 pm today.", "It's in the system somewhere.", "Processing depends on various factors.", "Please contact the relevant department."], 0],
    () => ["Choose the correctly written sentence.", ["The documents was submitted yesterday.", "The documents were submitted yesterday.", "The documents is submitted yesterday.", "The documents submitted was yesterday."], 1],
    () => ["A circular says new KYC forms apply \"with immediate effect\". When do they apply?", ["From next month", "From today", "After training", "From the next audit"], 1],
  ],
  JKP: [
    d => [`${d}: a customer's request breaks a written procedure. What should you do first?`, ["Do it to keep the customer happy", "Check the procedure and explain what is allowed", "Ask a colleague to process it", "Process it and tell your supervisor later"], 1],
    d => [`Which sets the rules you apply in ${d} at a Nepali bank?`, ["NRB directives and the bank's own policy", "A competitor's brochure", "Social media guidance", "The customer's request"], 0],
    d => [`${d} case: a file reaches approval missing one signature. What is the right action?`, ["Approve it and collect the signature later", "Return the file for the missing signature", "Sign on the customer's behalf", "Reject the customer permanently"], 1],
  ],
  ACC: [
    () => ["KYC form: Sita Sharma · 98XXXXXX21 · DOB 2052-04-11 · Ward 7. System: Sita Sharma · 98XXXXXX12 · DOB 2052-04-11 · Ward 7. How many fields differ?", ["0", "1", "2", "3"], 1],
    () => ["Cheque: NPR 48,750 dated 2083-08-15. Ledger: NPR 48,570 dated 2083-08-15. What differs?", ["Date", "Amount", "Both", "Neither"], 1],
    () => ["Account 0012-334-5567 against 0012-334-5576. Are they the same?", ["Same", "Different in the last two digits", "Different in the first four digits", "Different branch code"], 1],
  ],
  SJT: [
    () => ["A customer shouts at the counter because a remittance hasn't arrived. Rate each response.", ["Stay calm, listen and check the transfer status with them", "Say it isn't your department", "Ask them to wait until the queue clears", "Call security straight away"], 0, [3, 0, 1, 0]],
    () => ["Your supervisor asks you to skip a KYC step to meet a target. Rate each response.", ["Politely refuse and explain the rule", "Do it this once", "Do it and report it later", "Ask a colleague to do it"], 0, [3, 0, 1, 0]],
    () => ["A colleague's cash drawer is open while they are away. Rate each response.", ["Lock it or alert them right away", "Ignore it", "Count the cash yourself", "Mention it at month end"], 0, [3, 0, 1, 0]],
  ],
};
// per sub-scale: three statements, then two reverse-keyed
const BEH_ST = [
  ["I finish my work properly even when no one is checking.", "I do what I said I would do, on time.", "I report my own mistakes straight away.", "I sometimes cut corners when I'm busy.", "Small rules don't matter if the result is right."],
  ["I enjoy helping customers solve their problems.", "I explain things until the customer understands.", "I follow up when I promise a customer something.", "Customer complaints are mostly not my concern.", "I find it hard to be patient with slow customers."],
  ["I stay calm when the queue gets long.", "I think clearly when something goes wrong.", "I can switch tasks quickly without getting flustered.", "Pressure makes me lose focus easily.", "I get irritated when work piles up."]];
const VAL_ST = ["For this statement, please choose Agree.", "I have never made a mistake at work.", "I keep the promises I make to colleagues.", "I always tell the truth, in every situation.", "For this statement, please choose Disagree.", "I usually keep my promises to colleagues."];

// ponytail: mock pool + AI. Deterministic by slot: ~3 in 5 come from the pool (already approved), the rest are AI drafts to review, a few with check flags.
let uid = 0;
function draftItems(cats: Cat[], rows: Partial<Record<Cat, Row>>, doms: string[], subs: boolean[], val: boolean, othName: string): Item[] {
  const out: Item[] = [];
  const pool = (i: number): Src => i % 5 < 3 ? (i % 2 ? "verified" : "bank") : "ai";
  for (const c of cats) {
    const r = rows[c]!, sec = c === "OTH" ? othName || "Other" : Z.CATS[c][0];
    if (c === "BEH") { Z.SUBSCALES.forEach((s, si) => { if (!subs[si]) return; for (let k = 0; k < r.subs[si]; k++) { const id = ++uid, src = pool(id), rev = k % 3 === 2;
      out.push({ id, cat: c, sec, tag: s, stem: BEH_ST[si][rev ? 3 + k % 2 : k % 3], opts: LIKERT, key: -1, rev, src, st: src === "ai" ? "review" : "ok", flags: [] }); } }); continue; }
    const byDom = Z.split(r.n, doms.map(d => c === "JKP" || c === "SJT" ? r.w[d] ?? 1 : 1));
    const diffs = r.diff === "Mixed" ? Z.split(r.n, r.mix).flatMap((x, i) => Array(x).fill(["Easy", "Medium", "Hard"][i])) : Array(r.n).fill(r.diff);
    let k = 0;
    doms.forEach((d, di) => { for (let j = 0; j < byDom[di]; j++, k++) {
      const id = ++uid, src = c === "OTH" ? "ai" : pool(id), dn = Z.DOMAINS[d];
      const [stem, opts, key, scores] = c === "OTH" ? [`${othName}: question ${k + 1} for ${dn}, drafted from your description.`, ["Option A", "Option B", "Option C", "Option D"], 0] as T : TPL[c][k % 3](dn);
      const flags = src !== "ai" ? [] : [...(id % 7 === 3 ? ["Answer check didn't match the key"] : []), ...(id % 11 === 4 ? ["Close to a pool question (91%)"] : []), ...(c === "OTH" ? ["Also goes to HumanEdge review"] : [])];
      out.push({ id, cat: c, sec, dom: d, tag: diffs[k] ?? "Medium", stem, opts, key, scores, src, st: src === "ai" ? "review" : "ok", flags });
    } });
  }
  if (val) VAL_ST.forEach(s => out.push({ id: ++uid, cat: "VAL", sec: "Validity checks · not scored", tag: "Validity", stem: s, opts: LIKERT, key: -1, src: "verified", st: "ok", flags: [] }));
  return out;
}

function Review({ items, setItems, n, fresh, loaded }: { items: Item[]; setItems: (f: (x: Item[] | null) => Item[] | null) => void; n: number; fresh: boolean; loaded: () => void }) {
  const [loading, setLoading] = useState(fresh), [at, setAt] = useState(0), [f, setF] = useState<"all" | "todo" | "flag">("todo");
  const pooled = items.filter(q => q.src !== "ai").length, ai = items.length - pooled;
  const steps = [`Matching ${pooled} questions from the HumanEdge pool`, `Drafting ${ai} more with AI`, "Checking answers, duplicates and names", "Ready for your review"];
  useEffect(() => {
    if (!loading) return;
    if (at) sfx.tick();
    const t = setTimeout(() => at === steps.length ? (setLoading(false), loaded()) : setAt(at + 1), reduce ? 60 : at === steps.length ? 350 : 700 + at * 80);
    return () => clearTimeout(t);
  }, [at, loading]); // eslint-disable-line react-hooks/exhaustive-deps
  if (loading) return <div className="vc-working qb-load" aria-busy="true"><Orb size={64} state="think" /><h4><Txt text="AI is building your test" /></h4>
    <ol className="bt-steps nosplit">{steps.map((s, i) => <li key={s} data-s={i < at ? "done" : i === at ? "now" : "next"} style={{ ["--i" as string]: i }}>
      <span className="bt-st">{i === at && <span className="bt-spin" />}{i < at && <svg viewBox="0 0 10 10" aria-hidden><path d="M2.4 5.2 4.2 7l3.4-3.8" /></svg>}</span><span className={i <= at ? "bt-sl" : undefined}>{s}</span></li>)}</ol></div>;

  const put = (id: number, p: Partial<Item>) => setItems(x => x && x.map(q => q.id === id ? { ...q, ...p } : q));
  const todo = items.filter(q => q.st !== "ok"), flagged = items.filter(q => q.flags.length && q.st !== "ok");
  const shown = f === "todo" ? todo : f === "flag" ? flagged : items;
  const secs = [...new Set(shown.map(q => q.sec))];
  const approveAll = () => { sfx.unlock(); sfx.applied(); setItems(x => x && x.map(q => q.st === "review" && !q.flags.length ? { ...q, st: "ok" } : q)); };
  return <div className="qb-body">
    <div className="bt-banner qb-banner" role="status"><Orb size={28} />
      <p><b>{pooled}</b> from the pool, <b>{ai}</b> drafted by AI. {todo.length ? <>{todo.length} of {n + items.filter(q => q.cat === "VAL").length} still need you.</> : "Every question is approved. Ready to publish."}</p>
      {todo.some(q => q.st === "review" && !q.flags.length) && <button className="vc-btn push" onClick={approveAll}>{Ico.check(14)}Approve Unflagged</button>}</div>
    <div className="vc-filter qb-filter" role="tablist" aria-label="Show">{([["todo", `To review · ${todo.length}`], ["flag", `Flagged · ${flagged.length}`], ["all", `All · ${items.length}`]] as const).map(([k, l]) =>
      <button key={k} role="tab" aria-selected={f === k} onClick={() => { ding(); setF(k); }}>{l}</button>)}</div>
    {!shown.length && <div className="state qb-empty"><strong>{f === "flag" ? "No flagged questions left" : "Nothing left to review"}</strong><span>{f === "all" ? "" : "Switch to All to see every question."}</span></div>}
    {secs.map(s => <div key={s} className="qb-sec-list"><h3 className="vc-eyebrow">{s} · {shown.filter(q => q.sec === s).length}</h3>
      {shown.filter(q => q.sec === s).map(q => <QCard key={q.id} q={q} n={items.indexOf(q) + 1} put={p => put(q.id, p)} />)}</div>)}
  </div>;
}

function QCard({ q, n, put }: { q: Item; n: number; put: (p: Partial<Item>) => void }) {
  const [mode, setMode] = useState<"" | "edit" | "reject" | "work">(""), [ed, setEd] = useState(q), [why, setWhy] = useState({ r: "", t: "" });
  const likert = q.key < 0;
  const replace = (own = false) => {
    sfx.unlock(); sfx.pop();
    if (own) { setEd({ ...q, stem: "", opts: likert ? q.opts : ["", "", "", ""], key: likert ? -1 : 0, src: "own", flags: [] }); return setMode("edit"); }
    setMode("work");
    setTimeout(() => { const tpl = q.cat !== "VAL" && q.cat !== "BEH" && q.cat !== "OTH" ? TPL[q.cat][(q.id + 1) % 3](q.dom ? Z.DOMAINS[q.dom] : "") : null;
      sfx.tick(); put({ ...(tpl ? { stem: tpl[0], opts: tpl[1], key: tpl[2], scores: tpl[3] } : { stem: q.stem.replace(/\.$/, "") + " (reworded)." }), src: "ai", st: "review", flags: [], reason: undefined }); setMode(""); }, reduce ? 100 : 1400);
  };
  const okEdit = ed.stem.trim() && (likert || ed.opts.every(o => o.trim()));
  return <section className={`bt-qcard qb-q${q.st === "ok" ? " done" : ""}${q.st === "open" ? " open" : ""}${mode === "work" ? " rf-on rf-work" : ""}`} aria-label={`Question ${n}`} aria-busy={mode === "work"}>
    {mode === "work" && <i className="bt-scan" aria-hidden />}
    <header><span>Q{n}</span>
      <span className="qb-tags">{q.dom && <span className="chip neutral">{q.dom}</span>}<span className="chip neutral">{q.tag}</span>{q.rev && <span className="chip neutral">Reverse-keyed</span>}
        <span className={`chip ${q.src === "ai" ? "org-chip-up" : "outline"}`}>{q.src === "ai" && Ico.spark(11)}{SRC[q.src]}</span>{q.flags.map(x => <span key={x} className="chip warn">{x}</span>)}</span>
      {q.st === "ok" && <span className="chip success qb-ok">{Ico.check(12)}Approved</span>}</header>

    {q.st === "open" && mode !== "edit" ? <div className="qb-open"><p><b>Slot open.</b> Rejected: {q.reason}</p>
      <div className="qb-acts"><button className="bt-rfb" onClick={() => replace()}><Orb size={18} />Draft Another with AI</button><button className="vc-btn" onClick={() => replace(true)}>{Ico.edit()}Write Your Own</button></div></div>
    : mode === "edit" ? <div className="qb-edit">
      <textarea className="bt-in bt-area" aria-label="Question" placeholder="Write the question…" value={ed.stem} onChange={e => setEd({ ...ed, stem: e.target.value })} />
      {!likert && <div className="bt-opts" role="radiogroup" aria-label="Correct answer">{ed.opts.map((o, j) => <div key={j} className={`bt-opt${ed.key === j ? " ok" : ""}`}>
        <input className="bt-in" placeholder={`Option ${j + 1}`} aria-label={`Option ${j + 1}`} value={o} onChange={e => setEd({ ...ed, opts: ed.opts.map((x, m) => m === j ? e.target.value : x) })} />
        <input type="radio" className="bt-radio" name={`k${q.id}`} checked={ed.key === j} aria-label={`Option ${j + 1} is correct`} onChange={() => setEd({ ...ed, key: j })} />
        {ed.key === j ? <span className="bt-tick">{Ico.check(16)}</span> : <span />}</div>)}</div>}
      <div className="qb-acts"><button className="btn-text" onClick={() => { setEd(q); setMode(""); }}>Cancel</button>
        <button className="btn-primary push" disabled={!okEdit} onClick={() => { sfx.unlock(); sfx.applied(); put({ stem: ed.stem, opts: ed.opts, key: ed.key, src: ed.src === "own" ? "own" : q.src, st: "ok", flags: [] }); setMode(""); }}>{ed.src === "own" ? "Save, Check and Approve" : "Save and Approve"}</button></div></div>
    : <>
      <p className="qb-stem">{q.stem}</p>
      {likert ? <div className="qb-likert">{q.opts.map(o => <span key={o}>{o}</span>)}</div>
        : <ol className="qb-opts">{q.opts.map((o, j) => <li key={j} className={q.scores ? "" : j === q.key ? "ok" : ""}>{q.scores ? <em className={`qb-sc s${q.scores[j]}`}>{q.scores[j]}</em> : j === q.key && Ico.check(14)}{o}</li>)}</ol>}
      {q.scores && <p className="bt-hint">Effectiveness score per response, 0 to 3. Confirm it before approving.</p>}
      {mode === "reject" ? <div className="qb-rej"><span className="bt-lab">Why reject it?<i>*</i></span>
        <div className="bt-chips">{REASONS.map(r => <button key={r} type="button" role="radio" aria-checked={why.r === r} className="bt-chip" onClick={() => { ding(); setWhy({ ...why, r }); }}>{r}</button>)}</div>
        <input className="bt-in" placeholder="Add a note (optional)" value={why.t} onChange={e => setWhy({ ...why, t: e.target.value })} aria-label="Reject note" />
        <div className="qb-acts"><button className="btn-text" onClick={() => setMode("")}>Cancel</button>
          <button className="btn-primary push" disabled={!why.r || (why.r === "Other" && !why.t.trim())} onClick={() => { sfx.unlock(); sfx.pop(); put({ st: "open", reason: why.t.trim() ? `${why.r}. ${why.t.trim()}` : why.r }); setMode(""); }}>Reject and Reopen Slot</button></div></div>
      : <div className="qb-acts">
        {q.st === "review" && <button className="vc-btn qb-approve" onClick={() => { sfx.unlock(); sfx.applied(); put({ st: "ok" }); }}>{Ico.check(14)}Approve<Pop /></button>}
        <button className="vc-btn" onClick={() => { setEd(q); setMode("edit"); }}>{Ico.edit()}Edit</button>
        {q.cat !== "VAL" && <button className="vc-btn" onClick={() => setMode("reject")}>{Ico.x()}Reject</button>}
        {q.cat !== "VAL" && <button className="bt-rfb" disabled={mode === "work"} onClick={() => replace()}><Orb size={18} state={mode === "work" ? "think" : undefined} />{mode === "work" ? "AI is drafting…" : "Replace with AI"}</button>}
      </div>}
    </>}
  </section>;
}

// ---------- summary panel ----------
function Summary({ step, kind, target, dept, generic, doms, cats, live, counts, est, total, validity, warns, review }: { step: number; kind: Z.Kind; target: string; dept: string; generic: boolean; doms: string[]; cats: Cat[]; live: Cat[]; counts: number[]; est: number; total: number; validity: boolean; warns: string[]; review: Item[] | null }) {
  const okN = review?.filter(q => q.st === "ok").length ?? 0, all = review?.length ?? 0;
  return <aside className="card c4 qb-sum" data-seen="">
    <header className="vc-sh vc-side"><div><span className="vc-eyebrow">Running total</span><h2>Summary</h2></div></header>
    <ul className="qb-sl">
      <li><span>Kind</span><b>{Z.KINDS[kind][0]}</b></li>
      <li><span>For</span><b>{target}{!generic && <small>{Z.DEPTS[dept][0]}</small>}</b></li>
      {step >= 1 && <li><span>Domains · {doms.length}</span><b className="qb-codes">{doms.map(d => <span key={d} className="chip neutral" title={Z.DOMAINS[d]}>{d}</span>)}</b></li>}
      {step >= 2 && cats.length > 0 && <li><span>Categories · {cats.length}</span><ul className="qb-cl">{cats.map(c => { const i = live.indexOf(c);
        return <li key={c}><span>{Z.CATS[c][0]}</span>{i >= 0 && <b>{counts[i]}</b>}</li>; })}{validity && <li className="muted"><span>Validity checks, not scored</span><b>{Z.VALIDITY_ITEMS}</b></li>}</ul></li>}
    </ul>
    {step >= 3 && <div className="vc-facts-r qb-big"><span><b>{total}</b>questions</span><span><b>{Math.round(est)}</b>est. minutes</span></div>}
    {review && step === 5 && <div className="qb-prog"><div><span>Approved</span><b>{okN} / {all}</b></div><i style={{ ["--p" as string]: `${all ? okN / all * 100 : 0}%` }} /></div>}
    {warns.length > 0 && <ul className="qb-warns">{warns.map(w => <li key={w}>{Ico.info()}{w}</li>)}</ul>}
  </aside>;
}

// ---------- after publishing ----------
function Done({ m, est, back }: { m: Made; est: number; back: () => void }) {
  const [pdf, setPdf] = useState(false), [kind, setKind] = useState<"paper" | "key">("paper");
  return <div className="grid">
    <section className="card c12 vc-working qb-done" data-seen="">
      <span className="qb-done-ico">{Ico.check(28)}<Pop /></span>
      <h4><Txt text={m.name} /></h4>
      <p>{Z.KINDS[m.kind][0]} · {m.title} · {m.level} · {m.n} questions · about {Math.round(est)} minutes · {m.cats}</p>
      <div className="qb-acts">
        <button className="btn-text" onClick={back}>Back to Assessments</button>
        <button className="vc-btn" onClick={() => { ding(); setPdf(true); }}>{Ico.file()}Download PDF</button>
        <button className="bt-accept vc-gob" data-burst onClick={e => burst(e.currentTarget, e).then(() => toast("Assigning employees isn't built yet"))}>{Ico.spark(14)}Assign Employees<Arrow /></button></div>
    </section>
    {pdf && <Overlay xClose onClose={() => setPdf(false)} title={<span className="rep-title">Download PDF<small>Every page carries the HumanEdge watermark and a traceable footer.</small></span>}>
      <div className="rep qb-pdf"><div className="rep-body">
        <fieldset><legend className="rep-label">Version</legend><div className="rep-grid qb-pdf-g" role="radiogroup" aria-label="PDF version">
          {([["paper", "Question paper", "No answers", Ico.file], ["key", "Answer key", "Confidential, admin and reviewer only", Ico.check]] as const).map(([k, l, s, I]) =>
            <button key={k} type="button" role="radio" className="rep-opt" aria-checked={kind === k} onClick={() => { ding(); setKind(k); }}><span className="rep-ico">{I()}</span><span className="rep-txt"><b>{l}</b><small>{s}</small></span><i className="rep-radio" /></button>)}</div></fieldset>
        <div className="qb-wm"><span>PROPERTY OF HUMANEDGE NEPAL</span><p>{m.name}{kind === "key" ? " · Confidential – answer key" : ""}</p><small>Your bank · John Doe · {new Date().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })} · Export ID shown on every page · Page 1 of {Math.max(1, Math.ceil(m.n / 6))}</small></div>
        <p className="rep-note">Editing and copying are blocked in the file. Every download is logged.</p>
      </div>
      <footer className="rep-foot"><span className="muted">PDF · A4</span><div className="rep-actions"><button className="bt-accept vc-gob" data-burst onClick={e => burst(e.currentTarget, e).then(() => { toast("PDFs are made on the server. Not connected yet"); setPdf(false); })}>{Ico.file()}Download</button></div></footer></div>
    </Overlay>}
  </div>;
}
