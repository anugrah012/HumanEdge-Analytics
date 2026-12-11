// Video Courses (Content Manager): make a training video with AI, approving it step by step, then add it to a course lesson.
// List of video jobs, a "New video" brief drawer, and the job workspace: Brief, Questions, Script (one raw draft), Review script (by scene), Voice, Preview, Final video.
// Each step: AI works in the background (you can leave the page), then waits for your review. Later steps stay locked until
// you approve. Feedback is typed or spoken in the bar at the bottom, which also takes voice commands. Same AI language as
// Benchmarking Test (bt.tsx): orb, wave, live words, refine box, checklist, sounds. Data and generation are mocked (vc-data.ts).
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Card, DataTable, Overlay, Seg, toast, Txt, Arrow, type Col } from "./ui";
import { Ico, Orb, Wave, Words, useVoice, Pop, Fl } from "./bt";
import { burst } from "./burst";
import * as sfx from "./sfx";
import chime from "./assets/generate.mp3";
import previewMp4 from "./assets/vc/preview.mp4";
import thumb from "./assets/vc/thumb.jpg";
import { STEPS, STATUS, JOBS, KYC, QUESTIONS, FACTS, SOURCES, SCRIPT, REVISED, VOICES, PASSAGE, FULL_WORDS, CUES, COURSES,
  type Job, type Brief, type Status, type Scene, type Voice, type Cue, type Fact } from "./vc-data";
import type { Put } from "./main";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const svg = (d: ReactNode, s = 16) => <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
const I = {
  play: (s = 16) => <svg viewBox="0 0 24 24" width={s} height={s} aria-hidden><path fill="currentColor" transform="translate(-1.3 0)" d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.6-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6z" /></svg>,
  pause: (s = 16) => <svg viewBox="0 0 24 24" width={s} height={s} aria-hidden><rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" /><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" /></svg>,
  screen: () => svg(<><rect x="3" y="4.5" width="18" height="12" rx="2" /><path d="M9 20h6M12 16.5V20" /></>, 12),
  film: () => svg(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" /></>),
  cc: () => svg(<><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M10.5 10.2a2.3 2.3 0 1 0 0 3.6M17 10.2a2.3 2.3 0 1 0 0 3.6" /></>),
  img: () => svg(<><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="9.5" r="1.6" /><path d="m21 16-5-5-9 9" /></>),
  shield: () => svg(<><path d="M12 3 5 6v5.5c0 4.4 3 8 7 9.5 4-1.5 7-5.1 7-9.5V6z" /><path d="m9 12 2.2 2.2L15.5 10" /></>),
  down: () => svg(<path d="M12 4v12m0 0-4.5-4.5M12 16l4.5-4.5M5 20h14" />, 14),
  lesson: () => svg(<><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5zM13 4h5.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H13z" /></>),
  warn: () => svg(<><path d="M12 4 2.8 19.5h18.4z" /><path d="M12 10v4.5M12 17.2h.01" /></>, 18),
  search: () => svg(<><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>, 14),
  chev: (dir: 1 | -1) => svg(<path d={dir < 0 ? "m14.5 6-6 6 6 6" : "m9.5 6 6 6-6 6"} />, 14),
  lock: () => svg(<><rect x="5.5" y="11" width="13" height="9" rx="2" /><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" /></>, 10),
};
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const mins = (s: number) => `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - +new Date(iso)) / 6e4)); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} day${Math.round(m / 1440) > 1 ? "s" : ""} ago`; };
const clock = () => new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const WPS = 1.94; // words a second in the samples (66 words in ~34 s)
// Render settings for the final video. Size sets the shape; resolution is the short side, so 1080p is 1920 × 1080 or 1080 × 1920.
type Vid = { fmt: string; ar: string; res: string; fps: number; q: string; p?: number }; // p: render progress 0–1, absent once rendered
const SIZES: [string, string, string, number][] = [["16:9", "Landscape", "16:9 · Laptop and LMS", 16 / 9], ["9:16", "Vertical", "9:16 · Reels, Stories", 9 / 16],
  ["4:5", "Portrait", "4:5 · Instagram feed", 4 / 5], ["1:1", "Square", "1:1 · Instagram post", 1]];
const FORMATS = ["MP4", "WebM", "MOV"], RES: [string, number][] = [["720p", 720], ["1080p", 1080], ["4K", 2160]], FPS = [24, 25, 30, 60], QUALITY = ["Draft", "Standard", "High"];
const V0: Vid = { fmt: "MP4", ar: "16:9", res: "1080p", fps: 30, q: "Standard" };
const ratio = (ar: string) => SIZES.find(x => x[0] === ar)![3];
const dims = (ar: string, res: string) => { const s = RES.find(x => x[0] === res)![1], r = ratio(ar); return r >= 1 ? [Math.round(s * r), s] : [s, Math.round(s / r)]; };
const px = (ar: string, res: string) => dims(ar, res).join(" × ");
const same = (a: Vid, b: Vid) => a.fmt === b.fmt && a.ar === b.ar && a.res === b.res && a.fps === b.fps && a.q === b.q;
const Shape = ({ r }: { r: number }) => { const w = r >= 1 ? 18 : 18 * r, h = r >= 1 ? 18 / r : 18; return svg(<rect x={12 - w / 2} y={12 - h / 2} width={w} height={h} rx="2" />, 18); };
const focusDock = () => { const el = document.querySelector<HTMLInputElement>(".vc-in"); el?.focus(); el?.scrollIntoView({ block: "nearest" }); };

// ======================= background work =======================
type Kind = "research" | "draft" | "redraft" | "script" | "revise" | "voice" | "preview" | "final";
const WORK: Record<Kind, { step: number; title: string; list: string[]; done: string }> = {
  research: { step: 1, title: "Researching your topic", list: ["Reading your brief and documents", "Finding the official sources", "Pulling out 25 facts", "Writing 12 questions, each with a suggested answer"], done: "Questions are ready" },
  draft: { step: 2, title: "Writing your script", list: ["Using your 12 answers", "Writing the narration in Nepali", "Checking it against the facts"], done: "Script is ready" },
  redraft: { step: 2, title: "Rewriting your script", list: ["Reading your note", "Rewriting the whole script", "Checking every fact still holds"], done: "Script updated" },
  script: { step: 3, title: "Breaking your script into scenes", list: ["Splitting it into scenes", "Planning what's on screen", "Linking every line to a fact"], done: "Scenes are ready" },
  revise: { step: 3, title: "Making your changes", list: ["Reading your note", "Rewriting the lines", "Checking every fact still holds"], done: "Script updated" },
  voice: { step: 4, title: "Recording voice samples", list: ["Picking the opening lines", "Recording three voices", "Matching their loudness"], done: "Voice samples are ready" },
  preview: { step: 5, title: "Making the preview", list: ["Recording the narration", "Drawing the scenes", "Adding captions", "Rendering the first 43 seconds"], done: "Preview is ready" },
  final: { step: 6, title: "Making the full video", list: ["Recording the full narration", "Rendering every scene", "Writing the captions file", "Making the thumbnail", "Listing every source"], done: "Your video is ready" },
};
type Work = { kind: Kind; at: number; title?: string; list?: string[] };

// Per-job review state (only demo jobs have it)
type Rnd = { scenes: Scene[]; changed: string[]; note?: string; scene?: number }; // scene: refined from that scene's own box
type Demo = {
  ans: (number | string)[]; drop: string[]; added: Fact[]; raw: string; rawNote?: string;
  rounds: Rnd[]; edited: string[];
  vr: { voices: Voice[]; note?: string }[]; pick: string;
  pr: { note: string }[]; checks: number[]; ok: boolean; cues: Cue[]; set: Vid; vids: Vid[];
  at: Record<number, string>;
};
const fresh = (): Demo => ({ ans: QUESTIONS.map(() => 0), drop: [], added: [], raw: RAW, rounds: [{ scenes: SCRIPT, changed: [] }], edited: [],
  vr: [{ voices: VOICES }], pick: "", pr: [{ note: "" }], checks: [0, 0, 0], ok: false, cues: CUES, set: V0, vids: [V0], at: { 0: clock() } });

type J = Job & { work?: Work; d?: Demo; hold?: boolean };

// ======================= page =======================
export function VideoPage({ qs, put }: { qs: URLSearchParams; put: Put }) {
  const [jobs, setJobs] = useState<J[]>(() => JOBS.map(j => ({ ...j, d: j.demo ? fresh() : undefined, work: j.status === "work" ? { kind: "research", at: 2 } : undefined, hold: !j.demo })));
  const [brief, setBrief] = useState<{ b: Brief; id?: string } | null>(null);
  const [attach, setAttach] = useState<string | null>(null);
  const upd = (id: string, f: (j: J) => J) => setJobs(js => js.map(j => j.id === id ? f(j) : j));
  const open = (id: string, s?: number) => put({ job: id, s: s === undefined ? "" : String(s) }, true);

  // Every click on this page: audio unlocks inside the gesture (so sounds that play after a burst animation aren't muted),
  // choices (chips, radios, toggles) blip, other buttons pop. data-quiet opts out (play buttons, which make their own sound).
  useEffect(() => {
    const down = () => sfx.unlock();
    const click = (e: MouseEvent) => {
      const b = (e.target as Element).closest?.("button") as HTMLButtonElement | null;
      if (!b || b.disabled || b.closest("[data-quiet]")) return;
      if (b.matches("[role=radio], [role=switch], [role=tab], [aria-pressed], .bt-chip")) sfx.select(); else sfx.pop();
    };
    addEventListener("pointerdown", down, true); addEventListener("click", click, true);
    return () => { removeEventListener("pointerdown", down, true); removeEventListener("click", click, true); };
  }, []);

  // background work: one checklist item every ~0.8s; done = the step waits for review
  useEffect(() => {
    const ts = jobs.filter(j => j.work && !j.hold).map(j => setTimeout(() => {
      const w = j.work!, list = w.list ?? WORK[w.kind].list;
      if (w.at < list.length) { sfx.tick(); return upd(j.id, x => ({ ...x, work: { ...w, at: w.at + 1 } })); }
      sfx.applied(); toast(`${WORK[w.kind].done} · ${j.brief.title}`);
      upd(j.id, x => ({ ...x, work: undefined, step: WORK[w.kind].step, status: "review", updated: new Date().toISOString() }));
    }, reduce ? 80 : w8(j.work!.at)));
    return () => ts.forEach(clearTimeout);
  }, [jobs]);

  const start = (id: string, kind: Kind, extra?: Partial<Work>, status: Status = "work") => {
    sfx.play(chime);
    upd(id, j => ({ ...j, status, work: { kind, at: 0, ...extra }, step: Math.max(j.step, WORK[kind].step), updated: new Date().toISOString() }));
  };

  const id = qs.get("job"), job = jobs.find(j => j.id === id);
  const submit = (b: Brief, draft: boolean, was?: string) => {
    const nid = was ?? `PILOT-${String(jobs.length + 1).padStart(3, "0")}`;
    const j: J = { id: nid, brief: b, step: draft ? 0 : 1, status: draft ? "draft" : "work", updated: new Date().toISOString(), demo: true, d: fresh(), work: draft ? undefined : { kind: "research", at: 0 } };
    setJobs(js => was ? js.map(x => x.id === was ? j : x) : [j, ...js]);
    setBrief(null);
    if (draft) return toast("Saved as a draft");
    sfx.play(chime); open(nid);
  };
  const publish = (jid: string, where: string) => {
    sfx.applied();
    upd(jid, j => ({ ...j, status: "published", lesson: where, step: 6, updated: new Date().toISOString() }));
    setAttach(null); toast(`Published to ${where.split(" › ").pop()}`);
  };

  return <div className="vc-page">
    {job ? <Workspace job={job} view={qs.get("s")} put={put} upd={f => upd(job.id, f)} start={(k, e, s) => start(job.id, k, e, s)} attach={() => setAttach(job.id)} />
      : <List jobs={jobs} open={j => {
          if (j.status === "draft") return setBrief({ b: j.brief, id: j.id });
          if (j.status === "ready") return setAttach(j.id);
          if (j.status === "published" && !j.d) return toast("Opens the lesson in the course builder. That screen isn't built yet");
          open(j.id);
        }} create={() => setBrief({ b: { ...KYC, ext: `LMS-${Math.random().toString(36).slice(2, 7).toUpperCase()}`, title: "", position: "", module: "", desc: "", skill: "", dept: "", length: "120", lang: "Nepali + English terms", docs: [] } })} />}
    {brief && <NewVideo init={brief.b} editing={!!brief.id} onClose={() => setBrief(null)} onSubmit={(b, draft) => submit(b, draft, brief.id)} />}
    {attach && (() => { const j = jobs.find(x => x.id === attach)!; return <Attach job={j} onClose={() => setAttach(null)} onDone={w => publish(j.id, w)} />; })()}
  </div>;
}
const w8 = (at: number) => 750 + at * 90;

// ======================= list =======================
const FILTERS: [string, string][] = [["", "All videos"], ["review", "Needs your review"], ["work", "AI is working"], ["ready", "Ready to add"], ["published", "Published"], ["draft", "Drafts"]];

function List({ jobs, open, create }: { jobs: J[]; open: (j: J) => void; create: () => void }) {
  const [f, setF] = useState("");
  const rows = f ? jobs.filter(j => j.status === f || (f === "work" && j.status === "changes") || (f === "review" && j.status === "failed")) : jobs;
  const need = jobs.filter(j => j.status === "review" || j.status === "failed").length;
  const cols: Col<J>[] = [
    { h: "Video", v: j => `${j.brief.title} ${j.brief.module} ${j.id} ${j.brief.ext}`, cell: j => <div className="vc-t"><b>{j.brief.title}</b><span>{j.brief.module} · {j.brief.position}</span><small className="nosplit">{j.id} · {j.brief.ext}</small></div> },
    { h: "Progress", v: j => j.step, sort: true, cell: j => <Progress j={j} /> },
    { h: "Status", v: j => STATUS[j.status][0], sort: true, cell: j => <StatusChip s={j.status} /> },
    { h: "Lesson", v: j => j.lesson ?? "", cell: j => j.lesson ? <span className="vc-lesson">{I.lesson()}{j.lesson.split(" › ").pop()}</span> : <span className="muted">Not added yet</span> },
    { h: "Updated", v: j => j.updated, sort: true, cell: j => <span className="muted nosplit">{ago(j.updated)}</span> },
    { h: "", v: () => "", cell: j => <button className="btn-text vc-act" onClick={e => { e.stopPropagation(); open(j); }}>{ACT[j.status]}</button> },
  ];
  return <>
    <div className="page-head">
      <div><h1><Txt text="Video Courses" /></h1><p><Txt text="Make training videos with AI. You approve every step, then add the video to a course." delay={200} /></p></div>
      <div className="head-actions"><button className="bt-accept vc-new" data-burst onClick={e => burst(e.currentTarget, e).then(create)}><Orb size={22} />New Video</button></div>
    </div>
    <div className="grid"><Card className="c12" title="All videos" sub={need ? `${need} waiting for you` : "Nothing waiting for you"} q={{ status: "ready", data: rows, retry: () => {} }}
      tools={<div className="vc-filter" role="tablist" aria-label="Filter videos">{FILTERS.map(([k, l]) => <button key={k} role="tab" aria-selected={f === k} onClick={() => setF(k)}>{l}</button>)}</div>}>
      {r => <DataTable rows={r} cols={cols} label="Videos" size={8} sort0={4} desc0 onRow={open} />}</Card></div>
  </>;
}
const ACT: Record<Status, string> = { draft: "Continue", work: "View", review: "Review", changes: "View", failed: "Retry", ready: "Add to course", published: "Open" };

function StatusChip({ s }: { s: Status }) { const [l, c] = STATUS[s]; return <span className={`chip ${c} vc-chip`}>{(s === "work" || s === "changes") && <i className="vc-pulse" />}{l}</span>; }
function Progress({ j }: { j: J }) {
  const N = STEPS.length, done = j.status === "published" || j.status === "ready" ? N : j.step;
  return <div className="vc-prog"><span className="vc-dots" aria-hidden>{STEPS.map((_, i) => <i key={i} data-s={i < done ? "done" : i === done ? (j.status === "failed" ? "fail" : "now") : undefined} />)}</span>
    <span className="nosplit">{done === N ? "Done" : `${STEPS[j.step]} · ${j.step + 1} of ${N}`}</span></div>;
}

// ======================= shared: text box with a mic (type or speak) =======================
function Ask({ value, set, sample, ph, rows = 1, onSend, send = "Send", id, cls = "" }: { value: string; set: (s: string) => void; sample: string; ph: string; rows?: number; onSend?: () => void; send?: string; id?: string; cls?: string }) {
  const v = useVoice(value, set, sample);
  const go = () => { v.stop(); if (value.trim()) onSend?.(); };
  return <div className="vc-askf">
    {v.live && <div className="bt-rf-wave"><Wave /></div>}
    <div className={`bt-tr ${cls}${v.live ? " live" : ""}`}>
      {v.live ? <div className="bt-in bt-pill bt-live nosplit" aria-live="polite"><Words text={v.interim ? `${value} ${v.interim}` : value} /><span className="bt-caret" /></div>
        : <textarea id={id} className="bt-in bt-pill" rows={rows} placeholder={ph} value={value} onChange={e => set(e.target.value)}
            onKeyDown={e => { if (onSend && e.key === "Enter" && !e.shiftKey) { e.preventDefault(); go(); } }} />}
      <div className="bt-tr-act">
        <button type="button" className="bt-rf-mic" onClick={v.live ? v.stop : v.start} aria-label={v.live ? "Stop recording" : "Speak instead"} aria-pressed={v.live}>
          <Orb size={28} state={v.live ? "think" : undefined}>{v.live ? <span className="bt-rf-stop" /> : Ico.mic(14)}</Orb></button>
        {onSend && <button type="button" className="bt-rf-send" disabled={!value.trim()} onClick={go} aria-label={send} title={send}>{Ico.send()}</button>}
      </div>
    </div>
    {v.demo && <span className="bt-hint">Voice input isn't available in this browser. Showing a demo transcript.</span>}
  </div>;
}

// ======================= new video (brief) =======================
const DEPTS = ["Branch Operations", "Retail Banking", "Credit", "Compliance", "Treasury", "Human Resources"];
const LANGS = ["Nepali + English terms", "Nepali", "English"];
function NewVideo({ init, editing, onClose, onSubmit }: { init: Brief; editing: boolean; onClose: () => void; onSubmit: (b: Brief, draft: boolean) => void }) {
  const [b, setB] = useState(init), set = <K extends keyof Brief>(k: K) => (v: Brief[K]) => setB(x => ({ ...x, [k]: v }));
  const inp = useRef<HTMLInputElement>(null), [over, setOver] = useState(false);
  const add = (fs: FileList | null) => fs && set("docs")([...b.docs, ...[...fs].filter(f => /\.(pdf|docx?|txt)$/i.test(f.name)).map(f => f.name)]);
  const ok = b.title.trim() && b.module.trim() && b.desc.trim().length >= 20;
  const F = (k: keyof Brief, label: string, ph: string, list?: string[]) => <div className="bt-field"><label className="bt-lab" htmlFor={`nv-${k}`}>{label}</label>
    <input id={`nv-${k}`} className="bt-in" placeholder={ph} value={b[k] as string} list={list ? `nv-l-${k}` : undefined} onChange={e => set(k)(e.target.value as never)} />
    {list && <datalist id={`nv-l-${k}`}>{list.map(o => <option key={o} value={o} />)}</datalist>}</div>;
  return <Overlay side xClose onClose={onClose} title={<Txt text={editing ? "Continue your brief" : "New video"} />}>
    <div className="bt-body vc-nv">
      <div className="bt-hero"><Orb size={32} /><div><h4>Tell AI what the video is about</h4><p>It researches, asks you a few questions, then writes, voices and renders it.</p></div></div>
      <div className="vc-nv-grid">
        {F("title", "Video title", "e.g. Spotting structured cash deposits")}
        {F("module", "Course module", "Pick or type a module", Object.keys(COURSES))}
        {F("position", "Who it's for", "e.g. Teller", ["Teller", "Customer Service Representative", "Relationship Officer", "Branch Manager", "All branch staff"])}
        {F("skill", "Skill", "e.g. AML/CFT compliance")}
        <div className="bt-field vc-span"><label className="bt-lab" htmlFor="nv-desc">What should staff learn?</label>
          <Ask id="nv-desc" cls="vc-desc" rows={3} value={b.desc} set={set("desc")} sample={KYC.desc} ph="Describe it in a sentence or two, or tap the mic and say it" /></div>
        <div className="bt-field"><label className="bt-lab" htmlFor="nv-dept">Department</label>
          <select id="nv-dept" className="sel bt-in" value={b.dept} onChange={e => set("dept")(e.target.value)}><option value="">Choose a department</option>{DEPTS.map(d => <option key={d}>{d}</option>)}</select></div>
        <div className="bt-field"><label className="bt-lab" htmlFor="nv-lang">Language</label>
          <select id="nv-lang" className="sel bt-in" value={b.lang} onChange={e => set("lang")(e.target.value)}>{LANGS.map(d => <option key={d}>{d}</option>)}</select></div>
        <div className="bt-field"><span className="bt-lab">Length</span>
          <Seg label="Video length" value={b.length} onChange={set("length")} options={[["90", "1½ min"], ["120", "2 min"], ["180", "3 min"], ["300", "5 min"]]} /></div>
        <div className="bt-field"><span className="bt-lab">Look</span>
          <Seg label="Look" value={b.brand} onChange={set("brand")} options={[["plain", "Plain platform look"], ["brand", "Our brand colours"]]} /></div>
        <div className="bt-field vc-span"><span className="bt-lab">Policy documents <em className="vc-opt">Optional · AI quotes only from these and official sources</em></span>
          <div className={`bt-drop vc-drop${over ? " over" : ""}`} onClick={e => (e.target as HTMLElement).closest("button") || inp.current?.click()}
            onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}>
            {b.docs.length ? <div className="vc-docs">{b.docs.map((d, i) => <span key={d + i} className="chip neutral">{Ico.file()}{d}<button type="button" aria-label={`Remove ${d}`} onClick={() => set("docs")(b.docs.filter((_, k) => k !== i))}>{Ico.x()}</button></span>)}</div>
              : <>{Ico.cloud()}<button type="button" className="bt-drop-t" onClick={() => inp.current?.click()}>Upload documents</button></>}
            <span className="bt-drop-s">PDF, DOCX, TXT · drop more to add</span>
            <input ref={inp} type="file" multiple accept=".pdf,.doc,.docx,.txt" hidden onChange={e => { add(e.target.files); e.target.value = ""; }} />
          </div></div>
      </div>
      <div className="bt-foot">
        {!b.title && <button className="btn-text" onClick={() => setB(x => ({ ...KYC, ext: x.ext }))}>Fill with Sample Brief</button>}
        <button className="btn-ghost push" onClick={() => onSubmit(b, true)} disabled={!b.title.trim()}>Save as Draft</button>
        <button className="bt-accept vc-gob" data-burst disabled={!ok} title={ok ? undefined : "Add a title, a module and a short description"} onClick={e => burst(e.currentTarget, e).then(() => onSubmit(b, false))}>{Ico.spark(14)}Start with AI</button>
      </div>
    </div>
  </Overlay>;
}

// ======================= workspace =======================
type Ctx = { job: J; d: Demo; live: boolean; setD: (f: (d: Demo) => Demo) => void; start: (k: Kind, e?: Partial<Work>, s?: Status) => void; rewind: (s: number) => void };
type Cmd = { re: RegExp; label: string | ((m: RegExpMatchArray) => string); run: (m: RegExpMatchArray) => void; confirm?: boolean };
const Nav = createContext<{ go: (s: number) => void; cur: number }>({ go: () => {}, cur: 0 });
const LATER = ["", "script, scenes, voice, preview and final video", "scenes, voice, preview and final video", "voice, preview and final video", "preview and final video", "final video"];

function Workspace({ job, view, put, upd, start, attach }: { job: J; view: string | null; put: Put; upd: (f: (j: J) => J) => void; start: Ctx["start"]; attach: () => void }) {
  const cur = job.work ? WORK[job.work.kind].step : job.step;
  const v = view === null || view === "" ? cur : Math.min(+view, cur);
  const d = job.d, pub = job.status === "published";
  const live = v === cur && !job.work && !pub && job.status !== "failed";
  const [ask, setAsk] = useState<number | null>(null);
  const setD = (f: (d: Demo) => Demo) => upd(j => ({ ...j, d: f(j.d!) }));
  const go = (s: number) => put({ s: s === cur ? "" : String(s) });
  useEffect(() => { document.querySelector(".content")?.scrollTo?.(0, 0); scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }); }, [v]);
  const c: Ctx | null = d ? { job, d, live, setD, start, rewind: s => upd(j => ({ ...j, step: s })) } : null;

  // approve the current step: record the time, start the next AI step
  const approve = () => {
    if (!c) return;
    setD(x => ({ ...x, at: { ...x.at, [v]: clock() } }));
    if (v === 1) start("draft"); else if (v === 2) start("script"); else if (v === 3) start("voice"); else if (v === 4) start("preview"); else if (v === 5) start("final"); else if (v === 6) attach();
  };
  // reopen an approved step: everything after it is made again
  const reopen = (s: number) => {
    upd(j => ({ ...j, step: s, status: "review", d: j.d && { ...j.d, ok: false, set: V0, vids: [V0], pick: s <= 4 ? "" : j.d.pick, at: Object.fromEntries(Object.entries(j.d.at).filter(([k]) => +k < s)) } }));
    setAsk(null); put({ s: "" }); toast(`${STEPS[s]} reopened. Approve it again to remake the rest`);
  };
  const pickName = d?.pick ? d.vr[+d.pick.split("-")[0]]?.voices.find(x => x.id === d.pick.split("-")[1])?.name : "";
  const A: Record<number, { next: string; label: string; ok?: boolean }> = {
    1: { next: "AI writes the script · about a minute", label: d && d.ans.every(a => a === 0) ? "Accept All Answers" : "Approve Answers" },
    2: { next: "AI breaks it into scenes for review", label: "Approve Script" },
    3: { next: "AI records three voice samples", label: "Approve Scenes" },
    4: { next: pickName ? `AI makes a 43-second preview with ${pickName}` : "Pick a voice to continue", label: pickName ? `Use ${pickName}` : "Use This Voice", ok: !!pickName },
    5: { next: "AI renders the full video · a few minutes", label: "Approve Preview" },
    6: { next: pub ? `In ${job.lesson}` : d?.ok ? "Pick the course, module and lesson" : "Confirm the compliance check first", label: "Approve & Add to Course", ok: !!d?.ok },
  };

  return <Nav.Provider value={{ go, cur }}>
    <div className="vc-head">
      <nav className="vc-crumb" aria-label="Breadcrumb"><button className="btn-text" onClick={() => put({ job: "", s: "" }, true)}>{Ico.back()}Video Courses</button></nav>
      <div className="vc-title"><h1><Txt text={job.brief.title} /></h1><StatusChip s={job.status} /></div>
      <p className="vc-meta">{[job.brief.module, job.brief.position, job.brief.lang, `${Math.round(+job.brief.length / 60 * 2) / 2} min`].join(" · ")}</p>
    </div>
    <Stepper job={job} cur={cur} view={v} go={go} />

    <section className="vc-stage" key={`${v}-${!!job.work}`} aria-label={STEPS[v]}>
      {job.work && v === cur ? <Working job={job} />
        : job.status === "failed" && v === cur ? <Failed job={job} retry={() => { upd(j => ({ ...j, status: "work", hold: true, work: { kind: "preview", at: 0 } })); sfx.play(chime); }} />
        : v === 0 ? <StepBrief b={job.brief} at={d?.at[0]} />
        : !c ? <Working job={job} />
        : v === 1 ? <StepQuestions c={c} />
        : v === 2 ? <StepDraft c={c} />
        : v === 3 ? <StepScript c={c} />
        : v === 4 ? <StepVoice c={c} />
        : v === 5 ? <StepPreview c={c} />
        : <StepFinal c={c} />}
    </section>

    {c && v >= 1 && v === cur && !job.work && job.status !== "failed"
      ? <Dock key={v} step={v} c={c} {...A[v]} done={pub} approve={approve} mode={v === 2 || v === 6 ? "full" : v === 1 ? "mic" : "none"} />
      : d && v < cur && <div className="vc-past">{I.shield()}<span>{v === 0 ? "Sent" : "Approved"}{d.at[v] ? ` at ${d.at[v]}` : ""}.{pub ? " Published videos are locked." : ""}</span>
        {v >= 1 && !pub && !job.work && <button className="btn-text" onClick={() => setAsk(v)}>{Ico.edit()}Change This Step</button>}
        <button className="btn-text" onClick={() => go(cur)}>Back to {STEPS[cur]}<Arrow /></button></div>}

    {ask !== null && <Overlay xClose title={`Change the ${STEPS[ask].toLowerCase()}?`} onClose={() => setAsk(null)}>
      <div className="vc-confirm"><p>This resets the <b>{LATER[ask]}</b>. AI makes them again after you approve the {STEPS[ask].toLowerCase()}.</p>
        <div className="bt-foot"><button className="btn-ghost push" onClick={() => setAsk(null)}>Keep It</button><button className="btn-primary" onClick={() => reopen(ask)}>Change {STEPS[ask]}</button></div></div></Overlay>}
  </Nav.Provider>;
}

function Stepper({ job, cur, view, go }: { job: J; cur: number; view: number; go: (s: number) => void }) {
  const pub = job.status === "published" || job.status === "ready";
  return <ol className="vc-stepper" aria-label="Steps">
    {STEPS.map((s, i) => {
      const st = i < cur || pub ? "done" : i > cur ? "next" : job.work ? "work" : job.status === "failed" ? "fail" : "now";
      const cap = st === "done" ? (i === 0 ? "Sent" : "Approved") : st === "now" ? "Your review" : st === "work" ? "AI is working" : st === "fail" ? "Couldn't finish" : "Locked";
      return <li key={s} data-s={st} style={{ ["--i" as string]: i }}>
        <button disabled={i > cur || !job.d && i !== 0 && i !== cur} aria-current={i === view ? "step" : undefined} onClick={() => go(i)} title={st === "next" ? `Unlocks after you approve the ${STEPS[i - 1].toLowerCase()}` : undefined}>
          <span className="vc-num">{st === "done" ? Ico.check(12) : st === "work" ? <span className="bt-spin" /> : st === "fail" ? "!" : i + 1}</span>
          <span className="vc-sl"><b>{s}</b><small>{st === "next" && I.lock()}{cap}</small></span>
        </button>{i < STEPS.length - 1 && <i className="vc-con" aria-hidden />}</li>;
    })}
  </ol>;
}

// shared step header: back / forward chevrons + "Step 3 of 7", title, one line of help, tools on the right
function Head({ n, title, sub, tools }: { n: number; title: string; sub: ReactNode; tools?: ReactNode }) {
  const { go, cur } = useContext(Nav);
  return <header className="vc-sh"><div>
    <div className="vc-eb">
      {n > 0 && <button className="vc-nb" onClick={() => go(n - 1)} aria-label={`Back to ${STEPS[n - 1]}`} title={`Back to ${STEPS[n - 1]}`}>{I.chev(-1)}</button>}
      <span className="vc-eyebrow">Step {n + 1} of {STEPS.length}</span>
      {n < cur && <button className="vc-nb" onClick={() => go(n + 1)} aria-label={`Forward to ${STEPS[n + 1]}`} title={`Forward to ${STEPS[n + 1]}`}>{I.chev(1)}</button>}
    </div>
    <h2><Txt text={title} /></h2><p>{sub}</p></div>{tools && <div className="vc-sh-t">{tools}</div>}</header>;
}
// side card header (facts, checks, files): smaller, no step number
const Side = ({ k, title, sub, tools }: { k?: string; title: string; sub?: string; tools?: ReactNode }) =>
  <header className="vc-sh vc-side"><div>{k && <span className="vc-eyebrow">{k}</span>}<h2>{title}</h2>{sub && <p>{sub}</p>}</div>{tools}</header>;

function Working({ job }: { job: J }) {
  const w = job.work ?? { kind: "research" as Kind, at: 2 }, W = WORK[w.kind], list = w.list ?? W.list;
  return <div data-seen="" className="card vc-working" aria-busy="true">
    <Orb size={64} state="think" />
    <h4><Txt text={w.title ?? W.title} /></h4>
    <ol className="bt-steps nosplit">{list.map((s, i) => <li key={s} data-s={i < w.at ? "done" : i === w.at ? "now" : "next"} style={{ ["--i" as string]: i }}>
      <span className="bt-st">{i === w.at && <span className="bt-spin" />}{i < w.at && <svg viewBox="0 0 10 10" aria-hidden><path d="M2.4 5.2 4.2 7l3.4-3.8" /></svg>}</span><span className={i <= w.at ? "bt-sl" : undefined}>{s}</span></li>)}</ol>
    <p className="vc-leave">You can leave this page. We'll let you know when it's ready.</p>
  </div>;
}

function Failed({ job, retry }: { job: J; retry: () => void }) {
  return <div data-seen="" className="card vc-failed" role="alert">
    <span className="vc-failed-i">{I.warn()}</span>
    <div><h4>The {STEPS[job.step].toLowerCase()} couldn't finish</h4><p>{job.note ?? "Something went wrong on our side."} Nothing is lost.</p></div>
    <button className="bt-accept vc-gob push" data-burst onClick={e => burst(e.currentTarget, e).then(retry)}>{Ico.redo()}Try Again</button>
  </div>;
}

// ---------- 1. brief (read only) ----------
function StepBrief({ b, at }: { b: Brief; at?: string }) {
  const rows: [string, ReactNode][] = [["Who it's for", b.position], ["Course module", b.module], ["Skill", b.skill], ["Department", b.dept], ["Language", b.lang],
    ["Length", `${Math.round(+b.length / 60 * 2) / 2} min`], ["Look", b.brand === "brand" ? "Your brand colours" : "Plain platform look"], ["Reference", b.ext]];
  return <div data-seen="" className="card">
    <Head n={0} title="Your brief" sub={at ? `Sent at ${at}. AI built everything after this from it.` : "What you asked for."} />
    <p className="vc-desc-q">“{b.desc || "No description yet."}”</p>
    <dl className="vc-dl">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || "—"}</dd></div>)}</dl>
    {b.docs.length > 0 && <div className="vc-docs-r"><span className="vc-k">Documents</span>{b.docs.map(d => <span key={d} className="chip neutral">{Ico.file()}{d}</span>)}</div>}
  </div>;
}

// ---------- 2. questions + facts ----------
function StepQuestions({ c }: { c: Ctx }) {
  const { d, setD, live } = c;
  const changed = d.ans.filter(a => a !== 0).length, groups = [...new Set(QUESTIONS.map(q => q.g))];
  return <div className="grid">
    <div data-seen="" className="card c8">
      <Head n={1} title="Answer a few questions" sub={<>AI picked an answer for each, marked {Ico.spark(11)}. Change only what's wrong.</>}
        tools={<span className="vc-count nosplit">{changed ? <>{changed} changed · <button className="btn-text" disabled={!live} onClick={() => setD(x => ({ ...x, ans: x.ans.map(() => 0) }))}>Reset</button></> : "All suggested"}</span>} />
      {groups.map(g => <div key={g} className="vc-qg"><h3 className="vc-eyebrow">{g}</h3>
        {QUESTIONS.map((q, i) => q.g === g && <QRow key={i} i={i} q={q.q} opts={q.opts} a={d.ans[i]} live={live} set={a => setD(x => ({ ...x, ans: x.ans.map((y, k) => k === i ? a : y) }))} />)}</div>)}
    </div>
    <Facts c={c} />
  </div>;
}

function QRow({ i, q, opts, a, live, set }: { i: number; q: string; opts: string[]; a: number | string; live: boolean; set: (a: number | string) => void }) {
  const mine = typeof a === "string";
  const [own, setOwn] = useState(false), [t, setT] = useState(mine ? a : "");
  const save = () => { if (t.trim()) set(t.trim()); setOwn(false); };
  return <div className={`vc-q${a !== 0 ? " ch" : ""}`} style={{ ["--i" as string]: i }}>
    <span className="vc-qn">{i + 1}</span>
    <div className="vc-q-b">
      <div className="vc-q-h"><p>{q}</p>
        {live && <button type="button" className={`bt-rfb vc-ownb${own ? " on" : ""}`} aria-expanded={own} onClick={() => setOwn(!own)}><Orb size={18} />{mine ? "Edit My Answer" : "Write My Own"}</button>}</div>
      <div className="bt-chips" role="radiogroup" aria-label={`Answer to question ${i + 1}`}>
        {opts.map((o, k) => <button key={o} role="radio" aria-checked={a === k} disabled={!live} className="bt-chip" onClick={() => set(k)}>{k === 0 && <span className="bt-chip-ai" title="AI suggestion">{Ico.spark(11)}</span>}{o}</button>)}
        {mine && <button role="radio" aria-checked className="bt-chip vc-mine-c" disabled={!live} onClick={() => setOwn(true)}>{Ico.edit()}{a}</button>}
      </div>
      {own && <div className="bt-rf vc-own-rf" role="group" aria-label={`Your answer to question ${i + 1}`} onKeyDown={e => e.key === "Escape" && setOwn(false)}>
        <div className="bt-rf-h"><Orb size={26} /><div><b className="bt-rf-t">Your answer to question {i + 1}</b><span className="bt-rf-d">Type or speak it. AI uses it instead of the suggestion.</span></div>
          <button type="button" className="icon-btn bt-rf-close" onClick={() => setOwn(false)} aria-label="Close">{Ico.x()}</button></div>
        <Ask value={t} set={setT} sample="Show the 2081 version, and add a note that a 2082 update is coming." ph="Type or say your answer" onSend={save} send="Save Answer" />
      </div>}
    </div>
  </div>;
}

function Facts({ c }: { c: Ctx }) {
  const { d, setD, live } = c;
  const [only, setOnly] = useState(false), [q, setQ] = useState(""), [nf, setNf] = useState(""), [added, setAdded] = useState("");
  const all = [...[...d.added].reverse(), ...FACTS], check = all.filter(f => !f.ok).length;
  const list = all.filter(f => (!only || !f.ok) && (!q || `${f.id} ${f.t}`.toLowerCase().includes(q.toLowerCase())));
  const add = () => {
    const id = `F${FACTS.length + d.added.length + 1}`;
    setD(x => ({ ...x, added: [...x.added, { id, t: nf.trim(), src: -1, ok: false }] }));
    setNf(""); setQ(""); setOnly(false); setAdded(id); sfx.applied();
    document.querySelector(".vc-fl")?.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };
  return <div data-seen="" className="card c4 vc-facts" id="vc-facts">
    <Side k="What AI found" title={`${all.length - d.drop.length} facts`} sub={`From ${SOURCES.length} official sources. Each script line points to one.`}
      tools={<button className="icon-btn vc-sm" aria-label="Download the facts" title="Download the facts" onClick={() => toast("Download starts here once connected")}>{I.down()}</button>} />
    <div className="vc-facts-t">
      <label className="vc-search">{I.search()}<input placeholder="Search facts" value={q} onChange={e => setQ(e.target.value)} aria-label="Search facts" /></label>
      <Seg label="Show" value={only ? "check" : "all"} onChange={x => setOnly(x === "check")} options={[["all", "All"], ["check", `To check · ${check}`]]} />
    </div>
    {live && <div className="vc-addf"><Ask value={nf} set={setNf} sample="Banks keep KYC records for at least five years after an account closes." ph="Add a fact AI missed" onSend={add} send="Add Fact" /></div>}
    <ul className="vc-fl">{list.map(f => { const out = d.drop.includes(f.id); return <li key={f.id} className={`${out ? "out" : ""}${f.id === added ? " new" : ""}`}>
      <span className="vc-fid">{f.id}</span>
      <div><p>{f.t}</p><span className="vc-src">{f.src < 0 ? "Added by you" : SOURCES[f.src]}{!f.ok && <em className="vc-chk">Check with compliance</em>}</span></div>
      {live && <button className="vc-drop-f" onClick={() => setD(x => ({ ...x, drop: out ? x.drop.filter(y => y !== f.id) : [...x.drop, f.id] }))} aria-label={out ? `Use ${f.id} again` : `Leave out ${f.id}`} title={out ? "Use again" : "Leave out of the video"}>{out ? Ico.undo() : Ico.x()}</button>}
    </li>; })}</ul>
  </div>;
}

// ---------- 3. script: one raw draft, no scenes; edit it directly or ask AI (bottom bar) to rewrite the whole thing ----------
const RAW = SCRIPT.map(s => s.lines.map(l => l.say).join(" ")).join("\n\n");
// ponytail: mock rewrite swaps in the shorter lines AI has; the scenes in Review come from SCRIPT, not from edits made here. The generation API splits the approved text.
const redraft = (raw: string) => SCRIPT.flatMap((s, si) => s.lines.map((l, li) => [l.say, REVISED[`${si}-${li}`]])).reduce((t, [a, b]) => b ? t.replace(a, b) : t, raw);
function StepDraft({ c }: { c: Ctx }) {
  const { d, setD, live } = c, words = d.raw.split(/\s+/).filter(Boolean).length;
  return <div data-seen="" className="card">
    <Head n={2} title="Your script" sub={`${words} words · about ${mins(words / WPS)} spoken · edit it here, or tell AI below what to change in the whole script`} />
    {d.rawNote && <div className="bt-rf done vc-note"><p className="bt-rf-you">{d.rawNote}</p><div className="bt-rf-ai"><Orb size={24} /><p><b>Done.</b> Rewrote the script from your note. Every fact still holds.</p></div></div>}
    <textarea className="bt-in bt-area vc-raw" lang="ne" aria-label="Script" readOnly={!live} value={d.raw} onChange={e => setD(x => ({ ...x, raw: e.target.value }))} />
  </div>;
}

// ---------- 4. review the script, scene by scene; each scene has its own Refine with AI ----------
const SC_ASK = ["Make it shorter", "More polite", "Simpler words", "Slower pace"];
const SC_WORK = (n: number) => ["Reading your note", `Rewriting scene ${n}`, "Checking every fact still holds"];
const factOf = (id: string) => FACTS.find(f => f.id === id);
function StepScript({ c }: { c: Ctx }) {
  const { d, setD, live } = c;
  const [r, setR] = useState(d.rounds.length - 1), [cmp, setCmp] = useState(false), [ed, setEd] = useState<string | null>(null), [t, setT] = useState("");
  const [rf, setRf] = useState<{ si: number; at?: number; note?: string } | null>(null), [ask, setAsk] = useState("");
  // scene refine: three checklist ticks, then the new round lands
  useEffect(() => {
    if (rf?.at === undefined) return;
    const k = setTimeout(() => {
      if (rf.at! < 2) { sfx.tick(); return setRf({ ...rf, at: rf.at! + 1 }); }
      setD(x => ({ ...x, rounds: [...x.rounds, revise(x.rounds[x.rounds.length - 1].scenes, rf.note!, rf.si)] }));
      setR(d.rounds.length); setRf(null); sfx.applied();
    }, reduce ? 80 : 850);
    return () => clearTimeout(k);
  }, [rf]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = (si: number) => { const note = ask.trim(); if (!note) return; sfx.play(chime); setAsk(""); setRf({ si, at: 0, note }); };
  const rnd = d.rounds[r], prev = d.rounds[r - 1], editable = live && r === d.rounds.length - 1;
  let n = 0;
  const lines = rnd.scenes.reduce((s, x) => s + x.lines.length, 0), words = rnd.scenes.flatMap(x => x.lines).reduce((s, l) => s + l.say.split(/\s+/).length, 0);
  const save = (si: number, li: number) => { setD(x => { const rs = [...x.rounds], last = rs[rs.length - 1]; rs[rs.length - 1] = { ...last, scenes: last.scenes.map((s, a) => a !== si ? s : { ...s, lines: s.lines.map((l, b) => b !== li ? l : { ...l, say: t }) }) }; return { ...x, rounds: rs, edited: [...new Set([...x.edited, `${si}-${li}`])] }; }); setEd(null); };
  return <div data-seen="" className="card">
    <Head n={3} title="Review the script" sub={`${lines} lines · about ${mins(words / WPS)} spoken · hover a check to see where a line's facts come from`}
      tools={<>{r > 0 && rnd.changed.length > 0 && <button className={`btn-ghost org-btn vc-cmp${cmp ? " on" : ""}`} aria-pressed={cmp} onClick={() => setCmp(!cmp)}>{Ico.diff()}{cmp ? "Hide Changes" : "Show Changes"}</button>}
        {d.rounds.length > 1 && <Seg label="Round" value={String(r)} onChange={x => { setR(+x); setCmp(false); }} options={d.rounds.map((_, i) => [String(i), `Round ${i + 1}`])} />}</>} />
    {rnd.note && rnd.scene === undefined && <div className="bt-rf done vc-note"><p className="bt-rf-you">{rnd.note}</p><div className="bt-rf-ai"><Orb size={24} /><p><b>Done.</b> Rewrote {rnd.changed.length} line{rnd.changed.length === 1 ? "" : "s"}, marked {Ico.spark(11)}. Every fact still holds.</p></div></div>}
    {rnd.scenes.map((s, si) => { const on = rf?.si === si, w = on && rf.at !== undefined; return <div key={si} className="vc-scene" style={{ ["--i" as string]: si }}>
      <h3><span className="vc-sc">Scene {si + 1}</span><span lang="ne">{s.title}</span><small>{s.en}</small>
        {editable && <button type="button" className={`bt-rfb${on ? " on" : ""}`} disabled={!!rf?.at || rf?.at === 0} aria-expanded={on && !w} onClick={() => { setAsk(""); setRf(on ? null : { si }); }}>
          <Orb size={20} state={w ? "think" : undefined} />{w ? "AI is refining…" : "Refine with AI"}{on && !w && <Pop />}</button>}</h3>
      {on && !w && <div className="bt-rf vc-own-rf" role="group" aria-label={`Refine scene ${si + 1} with AI`} onKeyDown={e => e.key === "Escape" && setRf(null)}>
        <div className="bt-rf-h"><Orb size={26} /><div><b className="bt-rf-t">What should change in Scene {si + 1}?</b><span className="bt-rf-d">Type or speak. AI rewrites this scene only.</span></div>
          <button type="button" className="icon-btn bt-rf-close" onClick={() => setRf(null)} aria-label="Close">{Ico.x()}</button></div>
        <div className="bt-chips">{SC_ASK.map(a => <button key={a} type="button" className="bt-chip" onClick={() => setAsk(a)}>{a}</button>)}</div>
        <Ask value={ask} set={setAsk} sample="Make this scene shorter and a little more polite." ph="e.g. Make the opening shorter" onSend={() => send(si)} send="Send to AI" /></div>}
      {w && <div className="bt-rf vc-own-rf" role="status" aria-live="polite"><p className="bt-rf-you">{rf.note}<Pop /></p>
        <div className="bt-rf-ai"><Orb size={28} state="think" /><ol className="bt-steps nosplit">{SC_WORK(si + 1).map((x, i) => <li key={x} data-s={i < rf.at! ? "done" : i === rf.at ? "now" : "next"}>
          <span className="bt-st">{i === rf.at && <span className="bt-spin" />}{i < rf.at! && <svg viewBox="0 0 10 10" aria-hidden><path d="M2.4 5.2 4.2 7l3.4-3.8" /></svg>}</span><span className={i <= rf.at! ? "bt-sl" : undefined}>{x}</span></li>)}</ol></div></div>}
      {!on && rnd.scene === si && rnd.note && <div className="bt-rf done vc-own-rf"><p className="bt-rf-you">{rnd.note}</p><div className="bt-rf-ai"><Orb size={24} /><p><b>Done.</b> Rewrote {rnd.changed.length} line{rnd.changed.length === 1 ? "" : "s"} in this scene, marked {Ico.spark(11)}. Every fact still holds.</p></div>
        {editable && <div className="bt-rf-act"><button type="button" className="btn-ghost org-btn bt-rf-b" aria-label="Refine again" onClick={() => setRf({ si })}>{Ico.spark(14)}<Fl t="Refine again" /></button></div>}</div>}
      {s.lines.map((l, li) => { const k = `${si}-${li}`, no = ++n, ch = rnd.changed.includes(k), was = prev?.scenes[si]?.lines[li]?.say, mine = d.edited.includes(k) && r === d.rounds.length - 1;
        return <div key={li} id={`vc-l-${no}`} className={`vc-line${ch ? " ch" : ""}${ed === k ? " ed" : ""}`}>
          <span className="vc-ln">{no}</span>
          <div className="vc-line-b">
            {ed === k ? <div className="vc-edit"><textarea className="bt-in bt-area" autoFocus value={t} onChange={e => setT(e.target.value)} lang="ne" />
              <div><button className="btn-ghost" onClick={() => setEd(null)}>Cancel</button><button className="btn-primary" disabled={!t.trim()} onClick={() => save(si, li)}>Save Line</button></div></div>
              : <p className="vc-say" lang="ne">{cmp && ch && was && <del>{was}</del>}{l.say}</p>}
            <span className="vc-scr">{I.screen()}{l.screen}</span>
          </div>
          <div className="vc-line-a">
            {ch && <em className="bt-upd">{Ico.spark(11)}Updated</em>}{mine && !ch && <em className="bt-upd vc-mine">{Ico.edit()}Edited</em>}
            {l.facts.length > 0 && <Src ids={l.facts} />}
            {editable && ed !== k && <button className="icon-btn vc-ed-b" aria-label={`Edit line ${no}`} title="Edit this line" onClick={() => { setEd(k); setT(l.say); }}>{Ico.edit()}</button>}
          </div>
        </div>; })}
    </div>; })}
  </div>;
}
// one mark per line: green = every fact behind it is checked, orange = compliance should check one. Hover for the facts.
function Src({ ids }: { ids: string[] }) {
  const fs = ids.map(factOf).filter(Boolean) as Fact[], warn = fs.some(f => !f.ok);
  return <span className={`vc-fp${warn ? " warn" : ""}`} tabIndex={0} aria-label={warn ? "Sourced, one fact needs a compliance check" : "Sourced"}>{warn ? I.warn() : I.shield()}
    <span className="tip vc-fp-tip" role="tooltip">{fs.map(f => <span key={f.id}><b>{f.id} · {f.ok ? "Checked" : "Check with compliance"}</b>{f.t}<small>{SOURCES[f.src]}</small></span>)}</span></span>;
}

// ---------- 5. voice ----------
// the opening every sample reads; words light up while a sample plays (karaoke)
const PASS = SCRIPT.flatMap(s => s.lines).slice(0, 4).map(l => l.say).join(" ").split(/\s+/);

function Reading() {
  const [s, setS] = useState<{ name: string; p: number } | null>(null);
  useEffect(() => { const h = (e: Event) => setS((e as CustomEvent).detail); addEventListener("vc-prog", h); return () => removeEventListener("vc-prog", h); }, []);
  const at = s ? Math.min(PASS.length, Math.floor(s.p * PASS.length)) : -1;
  return <div className={`vc-read${s ? " on" : ""}`}>
    <div className="vc-read-h"><span className="vc-eyebrow">Transcript</span>
      <span className="vc-read-s nosplit">{s ? <><i className="vc-eq" aria-hidden><i /><i /><i /></i>{s.name} is reading</> : `${PASSAGE.lines} · ${PASSAGE.words} words · press play to follow along`}</span></div>
    <p className="vc-read-t nosplit" lang="ne">{PASS.map((w, i) => <span key={i} className={i < at ? "said" : i === at ? "now" : undefined}>{w} </span>)}</p>
  </div>;
}

const BARS = 44;
function Player({ v, k }: { v: Voice; k: string }) {
  const a = useRef<HTMLAudioElement>(null), [t, setT] = useState(0), [on, setOn] = useState(false);
  const dur = v.secs / v.rate;
  const bars = useMemo(() => Array.from({ length: BARS }, (_, i) => .28 + .72 * Math.abs(Math.sin(i * .55 + v.seed) * Math.sin(i * .19 + v.seed * 1.7)) * (.6 + .4 * Math.sin(i / BARS * Math.PI))), [v.seed]);
  useEffect(() => { const h = (e: Event) => (e as CustomEvent).detail !== k && a.current?.pause(); addEventListener("vc-play", h); return () => removeEventListener("vc-play", h); }, [k]);
  useEffect(() => {
    if (!on) return;
    let r = 0; const f = () => { const ct = a.current?.currentTime ?? 0; setT(ct); dispatchEvent(new CustomEvent("vc-prog", { detail: { name: v.name, p: ct / v.secs } })); r = requestAnimationFrame(f); };
    r = requestAnimationFrame(f);
    return () => { cancelAnimationFrame(r); dispatchEvent(new CustomEvent("vc-prog", { detail: null })); };
  }, [on, v]);
  const toggle = () => { const el = a.current!; el.playbackRate = v.rate; if (el.paused) { dispatchEvent(new CustomEvent("vc-play", { detail: k })); el.play().catch(() => toast("Couldn't play this sample")); } else el.pause(); };
  const p = Math.min(1, t / v.secs);
  return <div className={`vc-player${on ? " on" : ""}`} data-voice={k}>
    <button className="vc-play" data-quiet onClick={toggle} aria-label={on ? `Pause ${v.name}` : `Play ${v.name}`}>{on ? I.pause(14) : I.play(14)}</button>
    <div className="vc-bars" role="slider" aria-label={`${v.name} position`} aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.round(t)} tabIndex={0}
      onClick={e => { const r = e.currentTarget.getBoundingClientRect(), el = a.current!; el.currentTime = (e.clientX - r.left) / r.width * v.secs; setT(el.currentTime); }}
      onKeyDown={e => { const el = a.current!; if (e.key === "ArrowRight") el.currentTime += 3; if (e.key === "ArrowLeft") el.currentTime -= 3; setT(el.currentTime); }}>
      {bars.map((h, i) => <i key={i} style={{ height: `${h * 100}%`, ["--j" as string]: i }} className={i / BARS < p ? "on" : undefined} />)}</div>
    <span className="vc-time nosplit">{fmt(t / v.rate)} / {fmt(dur)}</span>
    <audio ref={a} src={v.src} preload="metadata" onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => { setOn(false); setT(0); }} />
  </div>;
}

// upload your own voice: AI clones it from a clip, then it sits beside the AI samples as one more card
const CLONE = ["Listening to your clip", "Cleaning out background noise", "Learning your tone, pace and accent", "Teaching AI to speak like you", "Reading your opening lines in your voice"];
function StepVoice({ c }: { c: Ctx }) {
  const { d, setD, live, start } = c;
  const [r, setR] = useState(d.vr.length - 1), [panel, setPanel] = useState(false);
  const [clip, setClip] = useState<{ name: string; url: string; secs: number } | null>(null), [name, setName] = useState(""), [mine, setMine] = useState(false), [err, setErr] = useState("");
  const [at, setAt] = useState<number | null>(null), [over, setOver] = useState(false), inp = useRef<HTMLInputElement>(null);
  const round = d.vr[r];
  const regen = (voices: Voice[], note: string) => { setD(x => ({ ...x, vr: [...x.vr, { voices, note }], pick: "" })); start("voice", { title: "Recording new voice samples" }, "changes"); };
  const take = (f?: File) => {
    if (!f) return; setErr("");
    if (!/^audio\//.test(f.type) && !/\.(mp3|wav|m4a)$/i.test(f.name)) return setErr("That isn't an audio file. Use MP3, WAV or M4A.");
    const url = URL.createObjectURL(f), a = new Audio(url);
    a.onloadedmetadata = () => a.duration < 10 ? (setErr("That clip is under 10 seconds. AI needs at least 10 seconds of one person speaking."), URL.revokeObjectURL(url))
      : (setClip({ name: f.name, url, secs: a.duration }), setName(n => n || f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ")));
    a.onerror = () => { setErr("We couldn't read that file. Try another recording."); URL.revokeObjectURL(url); };
  };
  // ponytail: mock clone, one checklist line every ~1.1 s; the card plays the uploaded clip. Swap for the voice-clone API reading the passage.
  useEffect(() => {
    if (at === null) return;
    const k = setTimeout(() => {
      if (at < CLONE.length - 1) { sfx.tick(); return setAt(at + 1); }
      const last = d.vr.length - 1, v: Voice = { id: `you${Date.now()}`, name: name.trim(), tag: "Your voice · made with AI", src: clip!.url, secs: clip!.secs, rate: 1, seed: 5 };
      setD(x => ({ ...x, vr: x.vr.map((y, i) => i === last ? { ...y, voices: [...y.voices, v] } : y) }));
      setR(last); setAt(null); setPanel(false); setClip(null); setName(""); setMine(false);
      sfx.applied(); toast(`${v.name} is ready. Play it, then choose it`);
    }, reduce ? 80 : 1100);
    return () => clearTimeout(k);
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  const ok = !!clip && !!name.trim() && mine;
  return <div data-seen="" className="card">
    <Head n={4} title="Choose a voice" sub="Play each sample and follow the words. Pick one, or upload your own voice."
      tools={<>{d.vr.length > 1 && <Seg label="Round" value={String(r)} onChange={x => setR(+x)} options={d.vr.map((_, i) => [String(i), `Round ${i + 1}`])} />}
        {live && <button className={`bt-rfb vc-tool${panel ? " on" : ""}`} aria-expanded={panel} disabled={at !== null} onClick={() => setPanel(!panel)}><Orb size={18} state={at !== null ? "think" : undefined} />Upload Your Voice{panel && <Pop />}</button>}</>} />
    {panel && live && (at !== null ? <div className="bt-rf vc-regen vc-clone" role="status" aria-live="polite">
      <div className="bt-rf-h"><Orb size={26} state="think" /><div><b className="bt-rf-t">Turning {name.trim()} into an AI voice</b><span className="bt-rf-d vc-clone-l" key={at}>{CLONE[at]}…</span></div></div>
      <div className="bt-rf-wave"><Wave /></div>
      <ol className="bt-steps nosplit">{CLONE.map((x, i) => <li key={x} data-s={i < at ? "done" : i === at ? "now" : "next"} style={{ ["--i" as string]: i }}>
        <span className="bt-st">{i === at && <span className="bt-spin" />}{i < at && <svg viewBox="0 0 10 10" aria-hidden><path d="M2.4 5.2 4.2 7l3.4-3.8" /></svg>}</span><span className={i <= at ? "bt-sl" : undefined}>{x}</span></li>)}</ol>
    </div> : <div className="bt-rf vc-regen" role="group" aria-label="Upload your own voice" onKeyDown={e => e.key === "Escape" && setPanel(false)}>
      <div className="bt-rf-h"><Orb size={26} /><div><b className="bt-rf-t">Upload your own voice</b><span className="bt-rf-d">AI learns it from a short recording, then reads your script with it. The AI voices stay.</span></div>
        <button type="button" className="icon-btn bt-rf-close" onClick={() => setPanel(false)} aria-label="Close">{Ico.x()}</button></div>
      <div className="vc-up">
        <div className={`bt-drop vc-drop${over ? " over" : ""}`} onClick={e => (e.target as HTMLElement).closest("button") || inp.current?.click()}
          onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}>
          {clip ? <div className="vc-docs"><span className="chip neutral">{Ico.file()}{clip.name} · {fmt(clip.secs)}<button type="button" aria-label={`Remove ${clip.name}`} onClick={() => { URL.revokeObjectURL(clip.url); setClip(null); }}>{Ico.x()}</button></span></div>
            : <>{Ico.cloud()}<button type="button" className="bt-drop-t" onClick={() => inp.current?.click()}>Upload a recording</button></>}
          <span className="bt-drop-s">MP3, WAV or M4A · 30 seconds to 3 minutes · one person, no music</span>
          <input ref={inp} type="file" accept="audio/*,.mp3,.wav,.m4a" hidden onChange={e => { take(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        <div className="vc-up-f">
          <div className="bt-field"><label className="bt-lab" htmlFor="vc-vn">Voice name</label>
            <input id="vc-vn" className="bt-in" placeholder="e.g. Sita, Branch trainer" value={name} onChange={e => setName(e.target.value)} /></div>
          <button className="vc-comp" role="switch" aria-checked={mine} onClick={() => setMine(!mine)}>
            <span className="switch-track" aria-hidden /><span><b>This is my voice, or I have permission</b><small>The speaker agreed to have AI copy their voice.</small></span></button>
          {err && <p className="vc-up-err" role="alert">{err}</p>}
          <button className="vc-btn blue" disabled={!ok} title={ok ? undefined : "Add a recording, a name and confirm permission"} onClick={() => { sfx.play(chime); setAt(0); }}>{Ico.spark(13)}Make My AI Voice</button>
        </div>
      </div>
    </div>)}
    <Reading />
    {round.note && <p className="vc-rnote">{Ico.spark(11)}Round {r + 1}: {round.note}</p>}
    <div className="vc-voices" role="radiogroup" aria-label="Voices">
      {round.voices.map((v, i) => { const k = `${r}-${v.id}`, on = d.pick === k, run = FULL_WORDS / (WPS * v.rate), pick = () => setD(x => ({ ...x, pick: k }));
        return <div key={k} className={`vc-vc${on ? " on" : ""}`} style={{ ["--i" as string]: i }}>
          <Player v={v} k={k} />
          <div className="vc-vc-h"><b>{v.name}</b><span>{v.tag}</span></div>
          <p className="vc-vm nosplit">{(WPS * v.rate).toFixed(1)} words/sec · full video {mins(run)}{run > 185 && <em className="vc-over" title="Longer than the 3-minute target">over 3 min</em>}</p>
          {live && <div className="vc-vc-a">
            <button className="btn-text" onClick={() => regen([{ ...v, rate: Math.round(v.rate * 1.1 * 100) / 100, tag: `${v.tag.split(" · ")[0]} · 10% quicker` }], `${v.name}, 10% quicker`)}>{Ico.redo()}Redo 10% Quicker</button>
            <button role="radio" aria-checked={on} className="vc-btn" onClick={pick}>{on ? <>{Ico.check(13)}Chosen</> : "Choose"}</button>
          </div>}
        </div>; })}
    </div>
  </div>;
}

// ---------- 6. preview ----------
const CHECKS: [string, string[]][] = [["Voice pace", ["Good as it is", "10% quicker", "A bit slower"]], ["Look and colours", ["Keep this look", "Use our brand colour"]], ["Captions", ["Separate file for the LMS player", "On the video"]]];
// The clip has its captions burned in, so no caption track here.
const Video = ({ r = 16 / 9 }: { r?: number }) => <div className="vc-video" style={{ ["--r" as string]: r }}><video id="vc-video" src={previewMp4} poster={thumb} controls preload="metadata" playsInline /></div>;
function StepPreview({ c }: { c: Ctx }) {
  const { d, setD, live, start } = c;
  const [note, setNote] = useState("");
  const voice = d.vr[+d.pick.split("-")[0]]?.voices.find(x => x.id === d.pick.split("-")[1]) ?? VOICES[2];
  const ch = d.checks.some(x => x !== 0) || note.trim();
  const redo = d.checks[0] !== 0 || /pace|quick|fast|slow|voice/i.test(note) ? "the voice and the preview" : /script|line|word|sentence/i.test(note) ? "the script, voice and preview" : "the preview only";
  const send = () => {
    const n = [...CHECKS.map(([l, o], i) => d.checks[i] ? `${l}: ${o[d.checks[i]]}` : "").filter(Boolean), note.trim()].filter(Boolean).join(" · ");
    if (redo.startsWith("the script")) { setD(x => ({ ...x, pr: [...x.pr, { note: n }], rounds: [...x.rounds, revise(x.rounds[x.rounds.length - 1].scenes, n)] })); return start("revise", undefined, "changes"); }
    setD(x => ({ ...x, pr: [...x.pr, { note: n }], checks: [0, 0, 0] }));
    start("preview", { title: `Making preview round ${d.pr.length + 1}`, list: [...(redo.startsWith("the voice") ? ["Re-recording the voice at the new pace"] : []), "Applying your changes", "Rendering the first 43 seconds"] }, "changes");
  };
  const r = d.pr.length;
  return <div className="grid">
    <div data-seen="" className="card c8">
      <Head n={5} title="Watch the preview" sub={`First 43 seconds, read by ${voice.name}. The full video runs about ${mins(FULL_WORDS / (WPS * voice.rate))}.`} tools={r > 1 && <span className="chip neutral">Round {r}</span>} />
      {d.pr[r - 1].note && <p className="vc-rnote">{Ico.spark(11)}Changed: {d.pr[r - 1].note}</p>}
      <Video />
      <p className="vc-look">{I.film()}16:9 · drawn scenes · one teal accent · every fact on screen shows its source</p>
    </div>
    <div data-seen="" className="card c4 vc-checks">
      <Side k="Your check" title="Three things to look at" sub="Leave them as they are if they're fine." />
      {CHECKS.map(([l, opts], i) => <div key={l} className="bt-field"><span className="bt-sub">{l}</span>
        <div className="bt-chips" role="radiogroup" aria-label={l}>{opts.map((o, k) => <button key={o} role="radio" aria-checked={d.checks[i] === k} disabled={!live} className="bt-chip" onClick={() => setD(x => ({ ...x, checks: x.checks.map((y, j) => j === i ? k : y) }))}>{k === 0 && <span className="bt-chip-ai" title="AI suggestion">{Ico.spark(11)}</span>}{o}</button>)}</div></div>)}
      {live && <><div className="bt-field"><span className="bt-sub">Anything else</span>
        <Ask value={note} set={setNote} rows={2} sample="The counter scene feels slow. Make the voice a little quicker." ph="Type or say what to change" /></div>
        {ch && <div className="vc-send-r"><span className="vc-redo">AI will redo <b>{redo}</b>.</span><button className="vc-btn blue" onClick={send}>{Ico.spark(13)}Send Changes</button></div>}</>}
    </div>
  </div>;
}

// mock AI revision: rewrites the lines it has a shorter version of (or the one named, "line 3"); scene = only that scene.
// ponytail: with no shorter line left in the scene, it drops a long line's last sentence. The generation API rewrites from the note.
function revise(scenes: Scene[], note: string, scene?: number): Rnd {
  let n = 0; const want = +(note.match(/line\s*(\d+)/i)?.[1] ?? 0), changed: string[] = [];
  const next = scenes.map((s, si) => ({ ...s, lines: s.lines.map((l, li) => { n++; const k = `${si}-${li}`, alt = REVISED[k];
    if (alt && (scene === undefined || scene === si) && (!want || want === n) && alt !== l.say) { changed.push(k); return { ...l, say: alt }; }
    return l; }) }));
  if (!changed.length && scene === undefined) { changed.push("0-2"); next[0].lines[2] = { ...next[0].lines[2], say: REVISED["0-2"] }; }
  if (!changed.length && scene !== undefined) {
    const ls = next[scene].lines, li = ls.findIndex(l => l.say.split(/(?<=[।?])\s+/).length > 1);
    if (li >= 0) { changed.push(`${scene}-${li}`); next[scene] = { ...next[scene], lines: ls.map((l, j) => j !== li ? l : { ...l, say: l.say.split(/(?<=[।?])\s+/).slice(0, -1).join(" ") }) }; }
  }
  return { scenes: next, changed, note, scene };
}

// ---------- 7. final ----------
function StepFinal({ c }: { c: Ctx }) {
  const { d, setD, job } = c;
  const [dr, setDr] = useState<"cc" | "src" | null>(null);
  const voice = d.vr[+d.pick.split("-")[0]]?.voices.find(x => x.id === d.pick.split("-")[1]) ?? VOICES[2];
  const pub = job.status === "published", img = useRef<HTMLInputElement>(null), [th, setTh] = useState(thumb);
  const { set, vids } = d, put = (p: Partial<Vid>) => setD(x => ({ ...x, set: { ...x.set, ...p } }));
  const frames = Math.round(FULL_WORDS / (WPS * voice.rate) * set.fps), busy = vids.some(v => v.p !== undefined), done = vids.findIndex(v => v.p === 1);
  // ponytail: mock render, ~3 s per video; swap for the render job's progress once connected
  useEffect(() => { if (!busy) return; const t = setInterval(() => setD(x => ({ ...x, vids: x.vids.map(v => v.p === undefined ? v : { ...v, p: Math.min(1, v.p + .05) }) })), 150); return () => clearInterval(t); }, [busy]);
  useEffect(() => { if (done < 0) return; const v = vids[done]; sfx.applied(); toast(`Rendered ${v.fmt} · ${px(v.ar, v.res)}`); setD(x => ({ ...x, vids: x.vids.map((y, i) => i === done ? { ...y, p: undefined } : y) })); }, [done]);
  const render = () => { sfx.play(chime); setD(x => ({ ...x, vids: [...x.vids, { ...x.set, p: 0 }] })); };
  const twin = vids.find(v => same(v, set)), ready = vids.filter(v => v.p === undefined).length;
  return <div className="grid">
    <div data-seen="" className="card c12 vc-ready">
      <Head n={6} title={pub ? "Published to the course" : "Your video is ready"} sub={pub ? <span className="vc-where">{I.lesson()}{job.lesson}</span> : "Watch it, check the files and compliance, then approve it and add it to a course."}
        tools={<div className="vc-facts-r"><span>{mins(FULL_WORDS / (WPS * voice.rate))}</span><span>{px(set.ar, set.res)}</span><span>Nepali · {voice.name}</span></div>} />
    </div>
    <div data-seen="" className="card c8 vc-out"><Video r={ratio(set.ar)} />
      <div className="rep-grid vc-sizes" role="radiogroup" aria-label="Size">{SIZES.map(([k, l, sub, r]) =>
        <button key={k} type="button" role="radio" className="rep-opt" aria-checked={set.ar === k} disabled={pub} onClick={() => put({ ar: k })}>
          <span className="rep-ico"><Shape r={r} /></span><span className="rep-txt"><b>{l}</b><small>{sub}</small></span><i className="rep-radio" /></button>)}</div>
      <div className="vc-sets">
        <label className="bt-field"><span className="bt-sub">Format</span><select className="sel" disabled={pub} value={set.fmt} onChange={e => put({ fmt: e.target.value })}>{FORMATS.map(f => <option key={f}>{f}</option>)}</select></label>
        <label className="bt-field"><span className="bt-sub">Resolution</span><select className="sel" disabled={pub} value={set.res} onChange={e => put({ res: e.target.value })}>{RES.map(([k]) => <option key={k} value={k}>{px(set.ar, k)}</option>)}</select></label>
        <label className="bt-field"><span className="bt-sub">Frame rate</span><select className="sel" disabled={pub} value={set.fps} onChange={e => put({ fps: +e.target.value })}>{FPS.map(f => <option key={f} value={f}>{f} fps</option>)}</select></label>
        <label className="bt-field"><span className="bt-sub">Quality</span><select className="sel" disabled={pub} value={set.q} onChange={e => put({ q: e.target.value })}>{QUALITY.map(f => <option key={f}>{f}</option>)}</select></label>
        <button className="vc-btn blue" disabled={pub || !!twin} title={twin ? "A video with these settings is in Files" : undefined} onClick={render}>{!twin ? <>{I.film()}Render Video</> : twin.p !== undefined ? "Rendering…" : <>{Ico.check(13)}Rendered</>}</button>
      </div>
    </div>
    <div data-seen="" className="card c4 vc-files">
      <Side title="Files" />
      <ul>
        {vids.map((v, i) => { const n = SIZES.find(x => x[0] === v.ar)![1];
          return v.p !== undefined ? <li key={i} className="vc-rend"><span className="bt-spin" /><div><b>Rendering {n.toLowerCase()} · {v.fmt}</b>
            <span className="vc-rend-t"><span>Frame {Math.round(v.p * frames)} of {frames}</span><span>{Math.round(v.p * 100)}%</span></span>
            <span className="bar-track"><span className="bar-fill" style={{ width: `${v.p * 100}%`, background: "var(--secondary-500)", animation: "none" }} /></span></div>
            <button className="btn-text" onClick={() => setD(x => ({ ...x, vids: x.vids.filter((_, k) => k !== i) }))}>Cancel</button></li>
          : <li key={i}><Shape r={ratio(v.ar)} /><div><b>{v.fmt} · {px(v.ar, v.res)}</b><span>{n} · {v.fps} fps · {v.q}</span></div>
            <span className="vc-vid-a"><button className="icon-btn vc-sm" aria-label={`Download ${v.fmt} ${px(v.ar, v.res)}`} title="Download" onClick={() => toast("Download starts here once connected")}>{I.down()}</button>
              {ready > 1 && !pub && <button className="icon-btn vc-sm" aria-label={`Remove ${v.fmt} ${px(v.ar, v.res)}`} title="Remove" onClick={() => setD(x => ({ ...x, vids: x.vids.filter((_, k) => k !== i) }))}>{Ico.x()}</button>}</span></li>; })}
        <li>{I.cc()}<div><b>Captions</b><span>Nepali · {d.cues.length} lines · separate file</span></div><button className="btn-text" data-f="cc" onClick={() => setDr("cc")}>Edit</button></li>
        <li><img src={th} alt="Thumbnail" className="vc-th" /><div><b>Thumbnail</b><span>1280 × 720</span></div><button className="btn-text" disabled={pub} onClick={() => img.current?.click()}>Replace</button>
          <input ref={img} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) setTh(URL.createObjectURL(f)); }} /></li>
        <li>{I.shield()}<div><b>Sources</b><span>{FACTS.length} facts from {SOURCES.length} documents</span></div><button className="btn-text" data-f="src" onClick={() => setDr("src")}>View</button></li>
      </ul>
      <button className="vc-comp" role="switch" aria-checked={d.ok} disabled={pub} onClick={() => setD(x => ({ ...x, ok: !x.ok }))}>
        <span className="switch-track" aria-hidden /><span><b>A compliance officer checked the facts</b><small>Needed before it goes live. Use Sources to check each claim.</small></span></button>
      {!pub && <div className="vc-fin-a">
        <button className="vc-btn" onClick={() => toast(`${ready > 1 ? `${ready} videos` : "Video"}, captions, thumbnail and sources download as one zip once connected`)}>{I.down()}Download All</button>
        <button className="bt-rfb" onClick={focusDock}><Orb size={18} />Change the Video</button></div>}
    </div>
    {dr === "cc" && <Captions cues={d.cues} onClose={() => setDr(null)} save={cues => { setD(x => ({ ...x, cues })); setDr(null); sfx.applied(); toast("Captions saved. The video doesn't need to render again"); }} />}
    {dr === "src" && <Sources onClose={() => setDr(null)} />}
  </div>;
}

function Captions({ cues, onClose, save }: { cues: Cue[]; onClose: () => void; save: (c: Cue[]) => void }) {
  const [c, setC] = useState(cues), [q, setQ] = useState(""), n = c.filter((x, i) => x.t !== cues[i].t).length;
  return <Overlay side xClose onClose={onClose} title="Edit captions">
    <div className="bt-body vc-cc">
      <p className="muted">Fix a word without rendering the video again. Times stay as they are.</p>
      <label className="vc-search">{I.search()}<input placeholder="Find a word" value={q} onChange={e => setQ(e.target.value)} aria-label="Find in captions" /></label>
      <ol className="vc-cues">{c.map((x, i) => (!q || x.t.includes(q)) && <li key={i} className={x.t !== cues[i].t ? "ch" : undefined}><span className="nosplit">{fmt(x.a)}</span>
        <input className="bt-in" lang="ne" value={x.t} aria-label={`Caption at ${fmt(x.a)}`} onChange={e => setC(cs => cs.map((y, k) => k === i ? { ...y, t: e.target.value } : y))} /></li>)}</ol>
      <div className="bt-foot"><button className="btn-ghost" onClick={onClose}>Cancel</button><span className="muted push">{n ? `${n} changed` : ""}</span><button className="btn-primary" disabled={!n} onClick={() => save(c)}>Save Captions</button></div>
    </div>
  </Overlay>;
}

function Sources({ onClose }: { onClose: () => void }) {
  const uses = (id: string) => { let n = 0; const r: number[] = []; SCRIPT.forEach(s => s.lines.forEach(l => { n++; if (l.facts.includes(id)) r.push(n); })); return r; };
  return <Overlay side xClose onClose={onClose} title="Sources">
    <div className="bt-body vc-srcs">
      <p className="muted">Every claim in the video, the document it comes from, and the lines that use it. AI read these documents; a compliance officer should confirm them.</p>
      {SOURCES.map((s, si) => <section key={s}><h4>{s}</h4><ul>{FACTS.filter(f => f.src === si).map(f => { const u = uses(f.id); return <li key={f.id}>
        <span className="vc-fid">{f.id}</span><p>{f.t}{!f.ok && <em className="vc-chk">Check</em>}</p><span className="muted nosplit">{u.length ? `Line${u.length > 1 ? "s" : ""} ${u.join(", ")}` : "Not used"}</span></li>; })}</ul></section>)}
    </div>
  </Overlay>;
}

// ---------- add to a course: course, module, then a new lesson or replace a lesson's video ----------
function Attach({ job, onClose, onDone }: { job: J; onClose: () => void; onDone: (where: string) => void }) {
  const b = job.brief, file = `banklms-${b.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
  const c0 = COURSES[b.module] ? b.module : Object.keys(COURSES)[0], hit = Object.entries(COURSES[c0]).find(([, ls]) => ls.includes(b.title));
  const [course, setCourse] = useState(c0), [mod, setMod] = useState(hit?.[0] ?? Object.keys(COURSES[c0])[0]);
  const [mode, setMode] = useState<"new" | "old">(hit ? "old" : "new"), [title, setTitle] = useState(b.title);
  const lessons = COURSES[course]?.[mod] ?? [], [les, setLes] = useState(hit ? b.title : lessons[0] ?? "");
  const name = mode === "new" ? title.trim() : les;
  const pickMod = (c: string, m: string) => { setCourse(c); setMod(m); setLes(COURSES[c][m][0] ?? ""); };
  return <Overlay side xClose onClose={onClose} title="Add to a course">
    <div className="bt-body vc-att">
      <div className="bt-hero"><img src={thumb} alt="" className="vc-att-th" /><div><h4>{b.title}</h4><p>Approved · ready to publish</p></div></div>
      <div className="bt-field"><label className="bt-lab" htmlFor="at-c"><i className="vc-n">1</i>Course</label>
        <select id="at-c" className="sel bt-in" value={course} onChange={e => { const c = e.target.value; pickMod(c, Object.keys(COURSES[c])[0]); }}>{Object.keys(COURSES).map(c => <option key={c}>{c}</option>)}</select></div>
      <div className="bt-field"><label className="bt-lab" htmlFor="at-m"><i className="vc-n">2</i>Module</label>
        <select id="at-m" className="sel bt-in" value={mod} onChange={e => pickMod(course, e.target.value)}>{Object.keys(COURSES[course]).map(m => <option key={m}>{m}</option>)}</select></div>
      <div className="bt-field"><span className="bt-lab"><i className="vc-n">3</i>Lesson</span>
        <div className="vc-les" role="radiogroup" aria-label="Lesson">
          <button role="radio" aria-checked={mode === "new"} className="vc-les-o" onClick={() => setMode("new")}><span className="vc-radio" aria-hidden />New video lesson in this module</button>
          {mode === "new" && <input className="bt-in" aria-label="Lesson title" placeholder="Lesson title" value={title} onChange={e => setTitle(e.target.value)} />}
          <button role="radio" aria-checked={mode === "old"} disabled={!lessons.length} className="vc-les-o" onClick={() => setMode("old")}><span className="vc-radio" aria-hidden />Replace the video in a lesson{hit && <span className="bt-chip-ai" title="A lesson with this title exists">{Ico.spark(11)}</span>}</button>
          {mode === "old" && <select className="sel bt-in" aria-label="Lesson" value={les} onChange={e => setLes(e.target.value)}>{lessons.map(l => <option key={l}>{l}</option>)}</select>}
        </div></div>
      <div className="vc-att-f"><span className="bt-lab">Attached automatically</span><ul>
        {(job.d?.vids ?? [V0]).filter(v => v.p === undefined).map(v => <li key={px(v.ar, v.res) + v.fmt + v.fps + v.q}>{I.film()}<span>{file}_{dims(v.ar, v.res).join("x")}.{v.fmt.toLowerCase()}</span><small>{px(v.ar, v.res)} · {v.fps} fps</small></li>)}
        <li>{I.cc()}<span>{file}.ne.srt</span><small>Captions</small></li>
        <li>{I.img()}<span>{file}_thumb.png</span><small>1280 × 720</small></li></ul></div>
      <p className="vc-att-n">{I.lesson()}<span>{name ? <>Goes into <b>{course} › {mod} › {name}</b>{mode === "old" ? ". The video already there is replaced." : "."}</> : "Give the lesson a title."}</span></p>
      <div className="bt-foot"><button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="bt-accept vc-gob push" data-burst disabled={!name} onClick={e => burst(e.currentTarget, e).then(() => onDone(`${course} › ${mod} › ${name}`))}>{Ico.spark(14)}Publish to Course</button></div>
    </div>
  </Overlay>;
}

// ======================= bottom bar: ask (typed or spoken change / command) + approve, as two separate pills =======================
const SAMPLE: Record<number, string> = { 1: "Accept all suggestions", 2: "Make the whole script shorter and more polite", 6: "Make the opening scene a little shorter" };
const HINTS: Record<number, string[]> = { 1: ["Accept all suggestions", "Open the facts", "Research again"], 2: ["Make it shorter", "Make it more polite", "Approve script"],
  6: ["Open the captions", "Show sources", "Make the opening shorter"] };
const PH: Record<number, string> = { 1: "Ask for a change, or say a command", 2: "Ask AI to rewrite the whole script, or say a command", 6: "What should change in the video?" };

// full: type or speak changes and commands (raw script, final). mic: spoken commands only (questions, where each answer has its own box). none: approve only (review, voice, preview have their own controls).
function Dock({ step, c, next, label, ok = true, done, approve, mode }: { step: number; c: Ctx; next: string; label: string; ok?: boolean; done?: boolean; approve: () => void; mode: "full" | "mic" | "none" }) {
  const [t, setT] = useState(""), [pend, setPend] = useState<{ l: string; run: () => void } | null>(null), [flash, setFlash] = useState(""), [focus, setFocus] = useState(false);
  const v = useVoice(t, setT, SAMPLE[step]), was = useRef(false), timer = useRef(0);
  const { d, setD, start, rewind } = c;
  const say = (l: string) => { setFlash(l); clearTimeout(timer.current); timer.current = window.setTimeout(() => setFlash(""), 2600); };
  const click = (sel: string) => (document.querySelector(sel) as HTMLElement | null)?.click();
  const CMDS: Cmd[] = [
    { re: /\b(approve|accept( all)?|looks good|go ahead|use (this|it)|add to (the )?(lesson|course)|publish)\b/i, label: label, run: approve, confirm: true },
    ...(step === 1 ? [{ re: /\b(open|show)\b.*\bfacts?\b/i, label: "Opened the facts", run: () => document.getElementById("vc-facts")?.scrollIntoView({ behavior: "smooth", block: "center" }) }] : []),
    ...(step === 6 ? [{ re: /\bcaption|subtitle/i, label: "Opened captions", run: () => click("[data-f=cc]") }, { re: /\bsource/i, label: "Opened sources", run: () => click("[data-f=src]") }] : []),
  ];
  // anything that isn't a command is feedback for this step
  const note = (s: string) => {
    if (step === 1) { start("research", { title: "Researching again", list: ["Reading your note", "Checking the sources again", "Updating the facts and questions"] }, "changes"); return "Sent. AI is researching again"; }
    if (step === 2) { setD(x => ({ ...x, raw: redraft(x.raw), rawNote: s })); start("redraft", undefined, "changes"); return "Sent. AI is rewriting the whole script"; }
    // the final video goes back to a new preview round with the note (nothing earlier is lost)
    if (step === 6) rewind(5);
    setD(x => ({ ...x, pr: [...x.pr, { note: s }], ok: false })); start("preview", { title: `Making preview round ${d.pr.length + 1}`, list: ["Reading your note", "Applying your changes", "Rendering the first 43 seconds"] }, "changes"); return "Sent. AI is making a new preview";
  };
  const submit = (s = t.trim()) => {
    if (!s) return;
    sfx.pop(); setT("");
    const hit = CMDS.map(x => ({ x, m: s.match(x.re) })).find(y => y.m);
    if (!hit) return say(note(s));
    const l = typeof hit.x.label === "function" ? hit.x.label(hit.m!) : hit.x.label;
    if (hit.x.confirm) { if (hit.x.run === approve && !ok) return say(next); setPend({ l, run: () => hit.x.run(hit.m!) }); }
    else { hit.x.run(hit.m!); say(l); }
  };
  // a state-changing command waits 2.5s so it can be undone
  useEffect(() => { if (!pend) return; const k = setTimeout(() => { pend.run(); setPend(null); sfx.applied(); }, 2500); const esc = (e: KeyboardEvent) => e.key === "Escape" && setPend(null); addEventListener("keydown", esc); return () => { clearTimeout(k); removeEventListener("keydown", esc); }; }, [pend]);
  // speaking ends: send what was said
  useEffect(() => { if (was.current && !v.live && t.trim()) submit(); was.current = v.live; }, [v.live]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className={`vc-dock${done || mode === "none" ? " done" : ""}`}>
    {!done && mode !== "none" && <div className={`vc-ask${v.live ? " live" : ""}${mode === "mic" ? " mic" : ""}`}>
      {pend && <div className="vc-pend" role="status"><Orb size={20} state="think" /><span>{pend.l}…</span><i className="vc-pend-bar" /><button className="btn-text" onClick={() => setPend(null)}>{Ico.undo()}Undo</button></div>}
      {flash && !pend && <div className="vc-flash" role="status">{Ico.check(12)}{flash}</div>}
      {focus && mode === "full" && !t && !v.live && !pend && <div className="vc-hints"><span>Try saying</span>{HINTS[step].map(h => <button key={h} className="bt-chip" data-quiet onMouseDown={e => { e.preventDefault(); submit(h); }}>“{h}”</button>)}</div>}
      {v.live && <div className="vc-dock-wave"><Wave /></div>}
      <button type="button" className="bt-rf-mic vc-dock-mic" onClick={v.live ? v.stop : v.start} aria-label={v.live ? "Stop listening" : "Speak a command or a change"} aria-pressed={v.live}>
        <Orb size={30} state={v.live ? "think" : undefined}>{v.live ? <span className="bt-rf-stop" /> : Ico.mic(14)}</Orb></button>
      {v.live ? <div className="vc-in bt-live nosplit" aria-live="polite"><Words text={v.interim ? `${t} ${v.interim}` : t || "Listening…"} /><span className="bt-caret" /></div>
        : mode === "mic" ? <span className="vc-in vc-in-ph">Tap the mic and say a command, like “Accept all”</span>
        : <input className="vc-in" placeholder={PH[step]} value={t} aria-label="Change or command" onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
            onChange={e => setT(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); submit(); } }} />}
      {t.trim() && !v.live && <button type="button" className="bt-rf-send vc-dock-send" data-quiet onClick={() => submit()} aria-label="Send">{Ico.send()}</button>}
    </div>}
    <div className="vc-go">
      {!ok && !done && <span className="vc-next">{next}</span>}
      {done ? <button className="btn-primary vc-gob" data-burst onClick={() => toast("Opens the lesson in the course builder. That screen isn't built yet")}>{I.lesson()}View in Course<Arrow /></button>
        : <span className="vc-gow"><button className="bt-accept vc-gob" data-burst disabled={!ok} onClick={e => burst(e.currentTarget, e).then(approve)}>{Ico.spark(14)}{label}<Arrow /></button>
          {ok && <span className="tip vc-go-tip" role="tooltip">Next: {next}</span>}</span>}
    </div>
  </div>;
}
