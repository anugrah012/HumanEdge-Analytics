// Courses › Benchmarking Tests (HR Admin, one organization).
// Create Test drawer = the Figma "Add Lesson" form (node 6681:22189) with an AI flow in front of it:
//   1. input  HR gives the job description: typed, uploaded, or spoken (browser speech recognition)
//   2. ask    AI suggests who it's for, purpose, difficulty, count; HR confirms with chips (client brief: chat-style options)
//   3. load   generation steps
//   4. form   the Figma form types itself in; every field stays editable
// AI output is mocked (draft() below); swap for the real generation API.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ROLES } from "./analytics/service";
import { Card, DataTable, Overlay, Seg, toast, Txt, useAsync, type Col } from "./ui";
import { burst } from "./burst";
import chime from "./assets/generate.mp3";
import * as sfx from "./sfx";
import { Builder, type Made } from "./qb";
import { KINDS } from "./analytics/quiz";
import type { Put } from "./main";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const svg = (d: ReactNode, s = 16) => <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
export const Ico = {
  spark: (s = 16) => svg(<path d="M12 3.5 13.8 9a2 2 0 0 0 1.2 1.2l5.5 1.8-5.5 1.8a2 2 0 0 0-1.2 1.2L12 20.5 10.2 15A2 2 0 0 0 9 13.8L3.5 12 9 10.2A2 2 0 0 0 10.2 9z" />, s),
  mic: (s = 16) => svg(<><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></>, s),
  stop: () => svg(<rect x="7" y="7" width="10" height="10" rx="2" />, 22),
  upload: () => svg(<path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 15v4.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V15" />),
  file: () => svg(<><path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z" /><path d="M14 3v5h5" /></>),
  plus: () => svg(<path d="M12 5v14M5 12h14" />),
  check: (s = 14) => svg(<path d="m5 12.5 4.5 4.5L19 7.5" />, s),
  x: () => svg(<path d="M18 6 6 18M6 6l12 12" />, 14),
  trash: () => svg(<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />, 14),
  info: () => svg(<><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>, 14),
  back: () => svg(<path d="m15 6-6 6 6 6" />),
  cloud: () => <svg viewBox="0 0 24 24" width="40" height="40" aria-hidden><path fill="currentColor" d="M7 19a5 5 0 0 1-.9-9.9A6.5 6.5 0 0 1 18.6 9 4.5 4.5 0 0 1 18 19z" /><path d="M12 16v-5m0 0-2.3 2.3M12 11l2.3 2.3" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  edit: () => svg(<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16zM13.5 6.5l4 4" />, 14),
  redo: () => svg(<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />, 14),
  skip: () => svg(<path d="M6 6.5v11l8.5-5.5zM18 6.5v11" />, 14),
  send: () => svg(<path d="M12 19V5m0 0-6 6m6-6 6 6" />, 16),
  undo: () => svg(<path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />, 14),
  diff: () => svg(<path d="M8 3v12M5 12l3 3 3-3M16 21V9m-3 3 3-3 3 3" />, 14),
};

// AI mark: glass orb (colour blobs drifting under a frosted lens). think = faster + soft glow.
const STAR = <svg className="bt-star" viewBox="0 0 24 24" aria-hidden><path d="M12 1.5C12.9 8.6 15.4 11.1 22.5 12 15.4 12.9 12.9 15.4 12 22.5 11.1 15.4 8.6 12.9 1.5 12 8.6 11.1 11.1 8.6 12 1.5Z" /></svg>;
export function Orb({ size = 44, state, children }: { size?: number; state?: "think"; children?: ReactNode }) {
  return <span className={`bt-orb${state ? " " + state : ""}`} style={{ ["--size" as string]: `${size}px` }}>
    <span className="bt-lens"><i /><i /><i /><b />{children ?? STAR}</span></span>;
}

// Live transcript: each new word blurs in fast; the newest few stay faintly soft and sharpen as more words arrive.
export function Words({ text }: { text: string }) {
  const t = text.split(/(\s+)/), d = t.map(() => 0);
  for (let i = t.length - 1, n = 0; i >= 0 && n < 4; i--) if (t[i].trim()) d[i] = ++n;
  return <>{t.map((w, i) => w.trim() ? <span key={i} className="bt-w" style={d[i] ? { filter: `blur(${(5 - d[i]) * .15}px)`, opacity: .7 + d[i] * .07 } : undefined}>{w}</span> : w)}</>;
}

// Light wave above the mic, shown only while recording: the playground's "Strands" (7 glowing lines), unchanged
// except for the light background (centre stop is the palette blue) and the motion: every strand moves at the same
// phase speed (w = SPEED * k), so the whole weave glides right to left as one, at a steady pace, instead of bobbing.
export function Wave() {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = cv.current!, g = el.getContext("2d")!, cs = getComputedStyle(el);
    const C = [1, 2, 3, 4].map(i => cs.getPropertyValue(`--ai-${i}`).trim()), a0 = (c: string) => c + "00";
    const env = (u: number) => Math.exp(-(((u - .5) * 2) ** 2) * 2.4);
    const SPEED = .18; // canvas widths per second the weave travels left: the flow-speed knob
    let r = 0, l = .5, last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(.05, (now - last) / 1000), s = now / 1000; last = now;
      // ponytail: simulated level, the speech API exposes no audio level. Use an AnalyserNode on getUserMedia if it must follow the real voice.
      l += (.45 + .3 * Math.sin(s * .8) * Math.sin(s * .37 + 1) - l) * (1 - Math.exp(-dt * 1.5)); // slow breathing, never a jump
      const w = el.clientWidth, h = el.clientHeight, dpr = devicePixelRatio || 1, mid = h / 2, amp = h * .38 * (.12 + l);
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      const gr = g.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, a0(C[2])); gr.addColorStop(.25, C[2]); gr.addColorStop(.5, C[0]); gr.addColorStop(.75, C[3]); gr.addColorStop(1, a0(C[3]));
      g.strokeStyle = gr; g.shadowBlur = 10; g.shadowColor = C[0];
      for (let i = 0; i < 7; i++) {
        const k = Math.PI * (3 + i * .45); // original per-strand wavelengths, so the strands still weave
        g.beginPath(); g.lineWidth = i ? 1.1 : 2.2; g.globalAlpha = 1 - i * .1;
        for (let x = 0; x <= w; x += 2) { const u = x / w; g.lineTo(x, mid + amp * env(u) * (1 - i * .08) * Math.sin(k * (u + SPEED * s) + i * .8)); }
        g.stroke();
      }
      g.globalAlpha = 1; g.shadowBlur = 0;
      if (!reduce) r = requestAnimationFrame(draw);
    };
    r = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(r);
  }, []);
  return <canvas ref={cv} aria-hidden />;
}

// ======================= mock data =======================
type Diff = "Easy" | "Medium" | "Hard";
type Q = { q: string; opts: string[]; correct: number; why: string; diff: Diff; w: number };
type Test = { name: string; desc: string; proctor: "no" | "yes"; show: "no" | "yes"; deadline: string; duration: string; score: string; content: "video" | "audio" | "text"; qs: Q[] };
type Row = Made & { created: string; page?: string };

const PURPOSES = ["Baseline before training", "Hiring benchmark", "Promotion readiness", "Annual skills check"];
const DIFFS: Diff[] = ["Easy", "Medium", "Hard"];

const ROWS: Row[] = [
  { name: "Teller Readiness Benchmark", title: "Teller", level: "L3", kind: "both", cats: "JKP · ACC · SJT", n: 30, created: "2026-11-28", status: "Published" },
  { name: "Credit Analysis Fundamentals", title: "Credit Analyst", level: "L6", kind: "bench", cats: "NUM · JKP", n: 35, created: "2026-11-21", status: "Published" },
  { name: "Relationship Officer Baseline", title: "Relationship Manager", level: "L5", kind: "both", cats: "COM · SJT · BEH", n: 44, created: "2026-11-14", status: "Draft" },
  { name: "Branch Leadership Check", title: "Branch Manager", level: "L8", kind: "both", cats: "LOG · SJT · BEH", n: 40, created: "2026-10-30", status: "Published" },
  { name: "Service Attitude Profile", title: "Customer Service Representative", level: "L2", kind: "psy", cats: "SJT · BEH", n: 36, created: "2026-10-22", status: "Published" },
  // the trainee placement round lives on its own page (psy.tsx); its battery is fixed, so no question count here
  { name: "Management Trainee Placement", title: "Management trainees", level: "Batch 2083-A", kind: "psy", cats: "7-module placement battery", n: 0, created: "2026-10-12", status: "Published", page: "psy" },
];
const getRows = () => new Promise<Row[]>(r => setTimeout(() => r(ROWS), 500));

// [question, options, correct index, explanation]
type B = [string, string[], number, string];
const GENERAL: B[] = [
  ["A walk-in customer wants to open a savings account but has no valid photo ID. What should you do?", ["Open it now and collect the ID later", "Decline and explain which KYC documents are needed", "Open it with a reference from another customer", "Ask the branch manager to waive KYC"], 1, "KYC rules require identity to be verified before an account is opened. Branch staff cannot waive or defer it."],
  ["A customer deposits cash in several amounts just under the reporting threshold over three days. What is this a sign of?", ["Normal saving behaviour", "Structuring to avoid reporting", "A system error", "Loan repayment"], 1, "Splitting cash to stay under the threshold is structuring, a red flag that must be reported as a suspicious transaction."],
  ["You get an email from \"IT Support\" asking you to confirm your core banking password. What do you do?", ["Reply with the password", "Click the link and log in", "Report it as phishing and don't respond", "Forward it to colleagues to check"], 2, "IT never asks for passwords by email. Reporting it lets the security team block it for everyone."],
  ["A customer is angry about a delayed remittance. What is the best first step?", ["Say it isn't your department", "Listen, acknowledge the issue and check its status", "Ask them to come back tomorrow", "Escalate to the manager at once"], 1, "Acknowledging the problem and checking the facts calms the customer and often solves it without escalation."],
  ["A caller says they are a customer's relative and asks for the account balance. What do you do?", ["Share it if they know the account number", "Refuse and explain it can only go to the account holder", "Share only the last transaction", "Ask them to email the request"], 1, "Account details are confidential. They go only to the verified account holder or someone with their written authorisation."],
];
const BANK: Record<string, B[]> = {
  Teller: [
    ["At day end your cash is NPR 2,000 short of the system balance. What is the first step?", ["Cover it from your own pocket", "Recount the cash and recheck the day's vouchers", "Adjust the system balance", "Leave it for tomorrow"], 1, "Most differences come from counting or posting errors. Recount and recheck, then report any real shortage to your supervisor."],
    ["A cheque's amount in words and in figures don't match. What do you do?", ["Pay the amount in figures", "Pay the amount in words", "Return it and ask for a corrected cheque", "Pay the lower amount"], 2, "A cheque with conflicting amounts is not in order. Return it so the drawer can issue a correct one."],
    ["What is the quickest counter check for a counterfeit NPR 1000 note?", ["Serial number", "Security thread and watermark", "Note colour", "Governor's signature"], 1, "The security thread and watermark are hard to copy and can be checked against light in seconds."],
    ["A customer wants NPR 15 lakh in cash from a savings account. What must you check besides the balance?", ["Nothing more", "Source or purpose declaration required for large cash", "Their loan history", "The branch's monthly target"], 1, "Large cash transactions need a declaration under AML rules so the bank can report them when required."],
    ["When should you lock your drawer and log out of the system?", ["Only at day end", "Every time you leave the counter, even briefly", "When the supervisor asks", "After every 10 transactions"], 1, "An open drawer or session can be misused in seconds. Lock and log out whenever you step away."],
  ],
  "Relationship Officer": [
    ["A high-value client asks for a product that doesn't fit their risk profile. What do you do?", ["Sell it, the client asked", "Explain why it may not suit them and suggest better options", "Refuse to discuss it", "Refer them to another bank"], 1, "Suitability comes first. Explaining the risk protects the client and the bank's reputation."],
    ["What is the best way to grow wallet share with an existing client?", ["Discount every product", "Understand their goals and recommend products that fit", "Call them every day", "Wait for them to ask"], 1, "Products matched to real goals are used and kept, so the relationship grows on value, not pressure."],
    ["A client's account shows sudden large transfers to a new overseas beneficiary. What do you do?", ["Ignore it, the client is valued", "Ask about it and report to compliance if unexplained", "Block the account at once", "Tell the client it was reported"], 1, "Unusual activity must be understood and, if unexplained, reported. Never tell the client about a report."],
    ["Which measure best shows relationship health?", ["Number of calls made", "Products held and retention over time", "Staff complaints", "Branch footfall"], 1, "Depth (products held) and staying power (retention) show whether the client actually values the relationship."],
    ["A client complains about a fee they weren't told about. What is the right response?", ["Say fees are in the terms", "Check the disclosure, apologise if it was missed and request a waiver", "Waive it yourself on the spot", "Ignore it"], 1, "Check the facts, own any miss and use the proper waiver route. It keeps trust without bypassing controls."],
  ],
  "Credit Analyst": [
    ["Which ratio best shows a borrower's ability to service debt from operations?", ["Current ratio", "Debt service coverage ratio", "Return on equity", "Gross margin"], 1, "DSCR compares operating cash flow with the debt payments due, so it shows repayment capacity directly."],
    ["A borrower's sales are rising but cash flow is falling. What should you check first?", ["Share price", "Build-up of receivables and inventory", "Number of employees", "Office rent"], 1, "Growing receivables or stock absorb cash even while sales rise, a common early warning sign."],
    ["What is the main role of collateral in lending?", ["Primary source of repayment", "Secondary source if cash flow fails", "A way to raise the rate", "Meeting branch targets"], 1, "Loans are repaid from cash flow. Collateral is the fallback if that fails."],
    ["A loan is more than 90 days past due. How is it usually classified?", ["Pass", "Watch list", "Non-performing", "Written off"], 2, "Under NRB directives, loans past due more than three months are non-performing and need higher provisioning."],
    ["Which of these is a qualitative factor in credit assessment?", ["Debt-equity ratio", "Management's experience and track record", "Current ratio", "Interest coverage"], 1, "Management quality can't be read from ratios but strongly affects whether a business repays."],
  ],
  "Branch Manager": [
    ["Your branch misses its deposit target two months running. What is the best first step?", ["Cut staff", "Review the pipeline and team activity to find the gap", "Offer unapproved interest rates", "Wait for next quarter"], 1, "Finding where the pipeline breaks shows what to fix. Unapproved rates break policy."],
    ["An audit finds repeated KYC gaps at your branch. What do you do?", ["Dispute the findings", "Fix the files, retrain staff and add a review check", "Blame the tellers", "Ignore minor gaps"], 1, "Fixing the files closes the risk; training and a check stop it happening again."],
    ["Two team members are in a conflict that affects service. What is the right approach?", ["Ignore it", "Meet both, understand the issue and agree clear expectations", "Transfer one at once", "Discuss it in front of the team"], 1, "Hearing both sides privately and setting expectations solves the cause without public blame."],
    ["What should a branch manager review every day?", ["Social media", "Cash position, exceptions and pending approvals", "Staff birthdays", "Competitor ads"], 1, "These show the branch's risk and service backlog for the day."],
    ["A staff member reports a colleague bypassing a control. What do you do first?", ["Tell them to mind their own work", "Protect the reporter, record it and escalate per whistleblower policy", "Confront the colleague publicly", "Wait for more proof"], 1, "Whistleblower policy protects the reporter and makes sure the issue is handled properly."],
  ],
};

const SAMPLE_JD = `Job title: Teller (Customer Service Officer)
Department: Operations, Branch Network

Purpose: Serve walk-in customers at the cash counter accurately and courteously, following KYC, AML and cash-handling policy.

Key responsibilities:
- Handle cash deposits, withdrawals, cheque encashment and remittance payouts
- Verify customer identity and documents before every transaction (KYC)
- Detect counterfeit notes and report suspicious transactions
- Balance the cash drawer at day end and resolve any difference
- Keep customer data confidential and log out whenever away from the counter

Skills: cash handling, attention to detail, customer service, basic AML awareness.`;

const guessTitle = (jd: string) => ROLES.find(r => jd.toLowerCase().includes(r.toLowerCase())) ?? ROLES[1];
const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);

// ponytail: mock generator, the same questions for every difficulty; the real API writes them from the JD. Roles with no bank get the 5 general questions only.
const DEMO_MAX = 4; // ponytail: the form only fills 4 questions for now (client demo); remove the cap to fill all n
function draft(title: string, purpose: string, diff: Diff, n: number): Test {
  const qs = [...(BANK[title] ?? []), ...GENERAL].slice(0, Math.min(n, DEMO_MAX)).map(([q, opts, correct, why]) => ({ q, opts, correct, why, diff, w: 1 }));
  return {
    name: `${title} ${purpose === "Hiring benchmark" ? "Hiring" : purpose === "Promotion readiness" ? "Promotion" : "Readiness"} Benchmark`,
    desc: `${purpose} for ${title}s. Covers the core duties in the job description: ${title === "Teller" ? "cash handling, KYC, AML and data security" : "role knowledge, compliance and customer handling"}.`,
    proctor: purpose === "Hiring benchmark" ? "yes" : "no", show: "yes", deadline: iso(new Date(Date.now() + 14 * 864e5)),
    duration: String(Math.ceil(qs.length * 1.5)), score: diff === "Hard" ? "70" : "60", content: "text", qs,
  };
}
const blankQ = (): Q => ({ q: "", opts: ["", "", "", ""], correct: 0, why: "", diff: "Medium", w: 1 });
const blank = (): Test => ({ name: "", desc: "", proctor: "no", show: "no", deadline: "", duration: "", score: "", content: "video", qs: [blankQ()] });

// ======================= page =======================
// One entry for every test (client meeting: HR shouldn't go to two places). The kind is picked in the builder.
const KIND_TABS: [string, string][] = [["", "All tests"], ["bench", "Benchmarking"], ["psy", "Psychometric"], ["both", "Combined"]];
export function BenchmarkPage({ put }: { put: Put }) {
  const q = useAsync(getRows, []);
  const [open, setOpen] = useState(false), [build, setBuild] = useState(false), [made, setMade] = useState<Row[]>([]), [f, setF] = useState(""), [full, setFull] = useState(false);
  const cols: Col<Row>[] = [
    { h: "Test", v: r => `${r.name} ${r.title}`, cell: r => <div className="vc-t"><b>{r.name}</b><span>{r.title} · {r.level}</span></div>, sort: true },
    { h: "Kind", v: r => KINDS[r.kind][0], cell: r => <span className={`qb-kind ${r.kind}`}>{KINDS[r.kind][0]}</span>, sort: true },
    { h: "Categories", v: r => r.cats, cell: r => <span className="muted">{r.cats}</span> },
    { h: "Questions", v: r => r.n, cell: r => r.n || <span className="muted">Fixed</span>, sort: true },
    { h: "Created", v: r => r.created, cell: r => <span className="muted nosplit">{new Date(r.created).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>, sort: true },
    { h: "Status", v: r => r.status, cell: r => <span className={`chip ${r.status === "Published" ? "success" : r.status === "In review" ? "org-chip-up" : "neutral"}`}>{r.status}</span> },
    { h: "", v: () => "", cell: r => r.page ? <button className="btn-text vc-act" onClick={e => { e.stopPropagation(); put({ page: r.page! }, true); }}>Open</button> : null },
  ];
  const builder = build && <Builder onFull={() => setFull(true)} onExit={m => { setBuild(false); setFull(false); if (m) setMade(x => [{ ...m, created: new Date().toISOString().slice(0, 10) }, ...x]); }} />;
  // same tree position for the builder, so going full page keeps its state
  return <>{!full && <div className="bt-page vc-page">
    <div className="page-head">
      <div><h1><Txt text="Assessments" /></h1><p><Txt text="Benchmarking and psychometric tests in one place. Pick the kind when you create one." delay={200} /></p></div>
      <div className="head-actions">
        <button className="vc-btn bt-jd" onClick={() => setOpen(true)}>{Ico.file()}From a Job Description</button>
        <button className="bt-accept vc-new" data-burst onClick={e => burst(e.currentTarget, e).then(() => setBuild(true))}><Orb size={22} />Create Test</button></div>
    </div>
    <div className="grid"><Card className="c12" title="All tests" sub="Every benchmarking, psychometric and combined test" q={q} skeleton={320}
      tools={<div className="vc-filter" role="tablist" aria-label="Filter by kind">{KIND_TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={f === k} onClick={() => setF(k)}>{l}</button>)}</div>}>
      {rows => <DataTable rows={[...made, ...rows].filter(r => !f || r.kind === f)} cols={cols} label="Tests" sort0={4} desc0 />}</Card></div>
    {open && <CreateTest onClose={() => setOpen(false)} />}
  </div>}{builder}</>;
}

// ======================= create drawer =======================
type Stage = "input" | "ask" | "load" | "form";
type Pick = { title: string; purpose: string; diff: Diff; n: number };

function CreateTest({ onClose }: { onClose: () => void }) {
  const [stage, setStage] = useState<Stage>("input");
  const [jd, setJd] = useState(""), [src, setSrc] = useState("");
  const [pick, setPick] = useState<Pick>({ title: ROLES[1], purpose: PURPOSES[0], diff: "Medium", n: 10 });
  const [test, setTest] = useState<Test | null>(null), [ai, setAi] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { body.current?.closest(".drawer")?.scrollTo({ top: 0 }); }, [stage]);

  const close = () => { if (stage === "input" && !jd.trim() || confirm("Close and discard this test?")) onClose(); };
  const toAsk = () => { setPick(p => ({ ...p, title: guessTitle(jd) })); setStage("ask"); };
  const generate = () => { sfx.unlock(); sfx.play(chime); // plays with the building step; ignored if the browser blocks audio
 setTest(draft(pick.title, pick.purpose, pick.diff, pick.n)); setAi(true); setStage("load"); };
  const manual = () => { setTest(blank()); setAi(false); setStage("form"); };

  return <Overlay side xClose onClose={close} title={<Txt text={stage === "form" ? (ai ? "Review benchmarking test" : "Create benchmarking test") : "Create benchmarking test"} />}>
    <div ref={body} className="bt-body" key={stage}>
      {stage === "input" && <InputStep jd={jd} setJd={setJd} src={src} setSrc={setSrc} next={toAsk} manual={manual} />}
      {stage === "ask" && <AskStep jd={jd} src={src} pick={pick} setPick={setPick} back={() => setStage("input")} next={generate} />}
      {stage === "load" && <LoadStep pick={pick} done={() => setStage("form")} />}
      {stage === "form" && test && <FormStep test={test} setTest={setTest} ai={ai ? pick : null} regen={() => setStage("ask")} close={close} />}
    </div>
  </Overlay>;
}

// ---------- 1. job description: type, upload or speak ----------
type SR = { continuous: boolean; interimResults: boolean; lang: string; start(): void; stop(): void; onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };
const SRC = (window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }).SpeechRecognition
  ?? (window as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition;

// Speech to text, shared by the job description and the question refine box. sample = the demo transcript.
export function useVoice(text: string, setText: (s: string) => void, sample: string) {
  const [live, setLive] = useState(false), [interim, setInterim] = useState(""), [demo, setDemo] = useState(false);
  const rec = useRef<SR | null>(null), base = useRef(""), prev = useRef(""), timer = useRef(0), mid_ = useRef("");
  useEffect(() => () => { rec.current?.stop(); clearInterval(timer.current); }, []);

  // No speech API (Safari, Firefox) or mic blocked: type a demo transcript instead, so the flow still shows.
  const fake = () => {
    setDemo(true); setLive(true); let i = 0;
    timer.current = window.setInterval(() => { i += 3; setText(sample.slice(0, i)); if (i >= sample.length) { clearInterval(timer.current); setLive(false); } }, 16);
  };
  const start = () => {
    prev.current = text; base.current = text ? text.trimEnd() + " " : "";
    if (!SRC) return fake();
    const r = new SRC(); rec.current = r;
    r.continuous = true; r.interimResults = true; r.lang = "en-US";
    r.onresult = e => {
      let fin = "", mid = "";
      for (let i = e.resultIndex; i < e.results.length; i++) (e.results[i].isFinal ? (fin += e.results[i][0].transcript) : (mid += e.results[i][0].transcript));
      if (fin) { base.current += fin.trim() + " "; setText(base.current); }
      mid_.current = mid; setInterim(mid);
    };
    // mic blocked, no mic, or no speech service (e.g. Electron): fall back to the demo transcript
    let failed = false;
    r.onerror = e => { if (e.error !== "no-speech" && e.error !== "aborted") { failed = true; toast(e.error === "not-allowed" ? "Microphone blocked. Showing a demo transcript" : "Voice input unavailable. Showing a demo transcript"); } };
    // the last words arrive after stop(): keep any unfinished phrase, then end live so callers see the full text
    r.onend = () => { if (mid_.current.trim()) { base.current += mid_.current.trim() + " "; setText(base.current); } mid_.current = ""; rec.current = null; setInterim(""); if (failed) fake(); else setLive(false); };
    r.start(); setLive(true);
  };
  // real recognition: live turns false in onend, after the final result; demo: right away
  const stop = () => { clearInterval(timer.current); if (rec.current) return rec.current.stop(); setLive(false); setInterim(""); };
  // X: while recording, drop this take (back to the text before it); after, clear everything
  const discard = () => { const was = live, r = rec.current; if (r) { r.onresult = null; r.onend = () => { rec.current = null; setLive(false); setInterim(""); }; } mid_.current = ""; stop(); setText(was ? prev.current : ""); };
  return { live, interim, demo, start, stop, discard };
}

const SPEAK = false; // Speak tab hidden for now (client); set true to bring it back, the voice flow below is intact

function InputStep({ jd, setJd, src, setSrc, next, manual }: { jd: string; setJd: (s: string) => void; src: string; setSrc: (s: string) => void; next: () => void; manual: () => void }) {
  const [mode, setMode] = useState<"type" | "speak">(SPEAK && src === "Spoken" ? "speak" : "type");
  const { live, interim, demo, stop, discard, ...v } = useVoice(jd, setJd, SAMPLE_JD);
  const start = () => { setSrc("Spoken"); v.start(); };
  const inp = useRef<HTMLInputElement>(null), [over, setOver] = useState(false);
  const file = async (f?: File) => {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) return toast("File is over 5MB");
    if (!/\.(txt|pdf|docx?)$/i.test(f.name)) return toast("Upload a TXT, PDF or DOCX file");
    setSrc(f.name);
    // ponytail: only .txt is read in the browser; PDF/DOCX text extraction belongs on the server, so the sample stands in here
    setJd(f.name.toLowerCase().endsWith(".txt") ? await f.text() : SAMPLE_JD);
  };
  const ok = jd.trim().length >= 40 && !live;
  // tick: stop listening and go on to the AI suggestions
  const done = () => { stop(); if (jd.trim().length >= 40) next(); else toast("Add a few more lines about the role"); };

  return <>
    <div className="bt-hero">
      <Orb size={36} />
      <div><h4><Txt text="Start from the job description" delay={100} /></h4>
        <p>AI suggests who it's for and writes the questions. You review before it goes out.</p></div>
    </div>
    {SPEAK && <Seg label="How to give the job description" value={mode} onChange={m => { stop(); setMode(m); }}
      options={[["type", <>{Ico.file()}<span className="nosplit">Type or upload</span></>], ["speak", <>{Ico.mic()}<span className="nosplit">Speak</span></>]]} />}

    {mode === "type" ? <div className="bt-field">
      <label className="bt-lab" htmlFor="bt-jd">Job description<i>*</i></label>
      <textarea id="bt-jd" className="bt-in bt-area tall" placeholder="Paste the job description: role, department, responsibilities, skills…" value={jd} onChange={e => { setJd(e.target.value); if (src !== "Typed" && !src.includes(".")) setSrc("Typed"); }} />
      <span className="muted bt-count nosplit">{jd.trim().length} characters</span>
      {/* whole zone opens the picker on click and takes a dropped file; the two buttons are the keyboard path */}
      <div className={`bt-drop${over ? " over" : ""}`} onClick={e => (e.target as HTMLElement).closest("button") || inp.current?.click()}
        onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); file(e.dataTransfer.files[0]); }}>
        {Ico.cloud()}
        <button type="button" className="bt-drop-t" onClick={() => inp.current?.click()}>{src.includes(".") ? src : "Upload file"}</button>
        <span className="bt-drop-s">{src.includes(".") ? "Click or drop to replace" : "TXT, PDF, DOCX · Max 5MB"}</span>
        <button type="button" className="btn-text" onClick={() => { setJd(SAMPLE_JD); setSrc("Sample"); }}>or use a sample JD</button>
        <input ref={inp} type="file" accept=".txt,.pdf,.doc,.docx" hidden onChange={e => { file(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
    </div> : <div className="bt-voice">
      <div className={`bt-wave${live ? " on" : ""}`}>{live && <Wave />}
        <button className={`bt-mic${live ? " on" : ""}`} onClick={live ? stop : start} aria-label={live ? "Stop recording" : "Start recording"} aria-pressed={live}>
          <Orb size={64} state={live ? "think" : undefined}>{live ? Ico.stop() : Ico.mic(26)}</Orb></button></div>
      <p className="bt-voice-l">{live ? "Listening…" : "Tap the mic and describe the role"}</p>
      {demo && <p className="muted">Voice input isn't available in this browser. Showing a demo transcript.</p>}
      <div className={`bt-tr${live ? " live" : ""}`}>
        {live ? <div className="bt-in bt-pill bt-live nosplit" aria-live="polite" aria-label="Job description" ref={el => { if (el) el.scrollTop = el.scrollHeight; }}><Words text={interim ? `${jd} ${interim}` : jd} /><span className="bt-caret" /></div>
          : <textarea className="bt-in bt-pill" rows={1} aria-label="Job description" placeholder="Your words appear here as you speak…" value={jd} onChange={e => setJd(e.target.value)} />}
        {(live || jd) && <div className="bt-tr-act">
          <button type="button" className="icon-btn no" onClick={discard} aria-label={live ? "Discard this recording" : "Clear"}>{Ico.x()}</button>
          <button type="button" className="icon-btn ok" onClick={done} aria-label="Done, continue">{Ico.check()}</button>
        </div>}
      </div>
    </div>}

    <div className="bt-foot">
      <button className="btn-ghost org-btn" onClick={manual} aria-label="Fill in manually instead"><span className="org-btn-l" aria-hidden><span>Fill in manually instead</span><span>Fill in manually instead</span></span></button>
      <button className="btn-primary push" disabled={!ok} title={ok ? undefined : "Add at least a few lines about the role"} onClick={next}>Continue</button>
    </div>
  </>;
}

// ---------- 2. confirm AI suggestions (chat-style options) ----------
function Chips<T extends string | number>({ label, value, options, ai, onChange }: { label: string; value: T; options: T[]; ai: T; onChange: (v: T) => void }) {
  return <div className="bt-chips" role="radiogroup" aria-label={label}>
    {options.map((o, i) => <button key={o} role="radio" aria-checked={o === value} className="bt-chip" style={{ ["--i" as string]: i }} onClick={() => onChange(o)}>
      {o === ai && <span className="bt-chip-ai" title="AI suggestion">{Ico.spark(12)}</span>}{o}</button>)}
  </div>;
}

function AskStep({ jd, src, pick, setPick, back, next }: { jd: string; src: string; pick: Pick; setPick: (f: (p: Pick) => Pick) => void; back: () => void; next: () => void }) {
  const [ai] = useState(pick); // the first suggestion stays marked even after HR changes it
  const set = <K extends keyof Pick>(k: K) => (v: Pick[K]) => setPick(p => ({ ...p, [k]: v }));
  const from = src === "Spoken" ? "what you said" : src === "Sample" ? "the sample job description" : src.includes(".") ? src : "the job description";
  return <>
    <div className="bt-src"><span className="chip neutral nosplit">{src === "Spoken" ? Ico.mic(12) : Ico.file()}{src === "Spoken" ? "Spoken" : src.includes(".") ? src : "Job description"} · {jd.trim().split(/\s+/).length} words</span><button className="btn-text bt-edit" onClick={back}>{Ico.edit()}Edit</button></div>
    <Msg i={0}>I read {from}. This looks like a <b>{ai.title}</b> role. I've picked what I'd suggest below, marked {Ico.spark(12)}. Change anything that's off.</Msg>
    <Msg i={1} q="Who is this test for?"><Chips label="Functional title" value={pick.title} options={ROLES} ai={ai.title} onChange={set("title")} /></Msg>
    <Msg i={2} q="What is the purpose of this test?"><Chips label="Purpose" value={pick.purpose} options={PURPOSES} ai={ai.purpose} onChange={set("purpose")} /></Msg>
    <Msg i={3} q="What kind of test? Multiple choice, 4 options each">
      <div className="bt-pair">
        <div><span className="bt-sub">Difficulty</span><Chips label="Difficulty" value={pick.diff} options={DIFFS} ai={ai.diff} onChange={set("diff")} /></div>
        <div><span className="bt-sub">Questions</span><Chips label="Number of questions" value={pick.n} options={[5, 10]} ai={ai.n} onChange={set("n")} /></div>
      </div>
    </Msg>
    <div className="bt-foot">
      <button className="btn-text bt-back" onClick={back}>{Ico.back()}Back</button>
      <button className="btn-primary push" data-burst onClick={e => burst(e.currentTarget, e).then(next)}>{Ico.spark()}Generate test</button>
    </div>
  </>;
}

export function Msg({ i, q, children }: { i: number; q?: string; children: ReactNode }) {
  return <div className="bt-msg" style={{ ["--i" as string]: i, ["--mi" as string]: i }}>
    <Orb size={28} />
    <div className="bt-msg-b">{q ? <><p className="bt-q-l">{q}</p>{children}</> : <p>{children}</p>}</div>
  </div>;
}

// ---------- 3. generating ----------
function LoadStep({ pick, done }: { pick: Pick; done: () => void }) {
  const steps = ["Reading the job description", `Mapping the skills a ${pick.title} needs`, `Writing ${pick.n} ${pick.diff.toLowerCase()} questions`, "Writing 4 options and the correct answer for each", "Explaining why each answer is correct"];
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (at > steps.length) return;
    if (at) sfx.tick(); // a step just finished: iOS-style tink, in step with its check drawing in
    const t = setTimeout(() => at === steps.length ? done() : setAt(at + 1), reduce ? 60 : at === steps.length ? 350 : 650 + at * 60);
    return () => clearTimeout(t);
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="bt-load" aria-busy="true">
    <Orb size={72} state="think" />
    <h4><Txt text="Building your test" /></h4>
    <ol className="bt-steps nosplit">{steps.map((s, i) => <li key={s} data-s={i < at ? "done" : i === at ? "now" : "next"} style={{ ["--i" as string]: i }}>
      <span className="bt-st">{i === at && <span className="bt-spin" />}{i < at && <svg viewBox="0 0 10 10" aria-hidden><path d="M2.4 5.2 4.2 7l3.4-3.8" /></svg>}</span><span className={i <= at ? "bt-sl" : undefined}>{s}</span></li>)}</ol>
  </div>;
}

// ---------- 4. the Figma form, typed in by AI then editable ----------
// k = ms since filling started; each field gets its own slot in reading order, so it lands one at a time. null = done (fields editable).
function FormStep({ test, setTest, ai, regen, close }: { test: Test; setTest: (f: (t: Test | null) => Test | null) => void; ai: Pick | null; regen: () => void; close: () => void }) {
  const [k, setK] = useState<number | null>(ai && !reduce ? 0 : null);
  const [ok, setOk] = useState(!ai); // AI draft must be accepted before assigning; manual tests start accepted
  const total = useRef(0), beat = useRef(false), tocks = useRef(0), picks = useRef(0), last = useRef(-1), fin = useRef(false), typing = k !== null;
  useEffect(() => {
    if (!typing) return;
    beat.current = false; tocks.current = 0; picks.current = 0; sfx.start(); // fill sound: key ticks, a low tock every so often as fields finish, a pulse when Content Type lands and when the correct option is picked; resolves on finish, fades on Skip or close
    // ~3s per question: 5 questions ~17s, 10 questions ~31s; Skip ends it
    const t0 = performance.now();
    let r = 0;
    const tick = (now: number) => {
      const v = now - t0;
      if (v >= total.current) { fin.current = true; setK(null); document.querySelector(".bt-body")?.closest(".drawer")?.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }); return; } // done: glide back to the top to review
      setK(p => p === null ? null : v); r = requestAnimationFrame(tick);
    };
    r = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(r); sfx.stop(fin.current); };
  }, [typing]); // eslint-disable-line react-hooks/exhaustive-deps

  // typed view: a text field types over 200–440ms, then a 70ms beat; at() = a select, number or card landing whole
  let off = 0, keys = false, cue = 0, filled = 0;
  const ty = (s: string) => {
    const a = off, d = Math.min(440, Math.max(200, s.length * 4)); off += d + 70;
    if (k === null) return { v: s, on: false };
    if (k >= a && k < a + d) keys = true;
    if (k >= a + d) filled++;
    return { v: s.slice(0, Math.round(s.length * Math.min(1, Math.max(0, (k - a) / d)))), on: k >= a && k < a + d + 70 };
  };
  const at = (d = 220) => { const a = off; off += d; return k === null || k >= a; };
  const put = (f: (t: Test) => Test) => setTest(t => t && f(t));
  const putQ = (i: number, f: (q: Q) => Q) => put(t => ({ ...t, qs: t.qs.map((q, j) => j === i ? f(q) : q) }));

  const name = ty(test.name), desc = ty(test.desc);
  const m = { proctor: at(), show: at(), deadline: at(), duration: at(), score: at(), content: (cue = off, at(320)) };
  const qs = test.qs.map(q => ({ show: at(280), q: ty(q.q), opts: q.opts.map(o => ty(o)), picked: (off += 250, at(450)), why: ty(q.why) }));
  total.current = off;
  const picked = qs.filter(x => x.picked).length;

  // follow the card being written
  const shown = qs.filter(x => x.show).length;
  useEffect(() => {
    if (!typing || shown === last.current) return; last.current = shown;
    document.querySelectorAll(".bt-qcard")[shown - 1]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [shown, typing]);

  useEffect(() => {
    if (!typing) return;
    if (keys) sfx.type();
    if (filled > tocks.current) { tocks.current = filled; sfx.tock(); } // form fields: low tock, spaced out in sfx
    if (k! >= cue && !beat.current) { beat.current = true; sfx.beat(); } // segmented tabs: pulse
    if (picked > picks.current) { picks.current = picked; sfx.beat(); } // correct option picked: same pulse
  });
  const F = (on: boolean) => `bt-in${on ? " bt-typing" : ""}`;

  // Refine one question with AI. rf = the open question (composer), work = AI rewriting it; done = last refine per question (for compare / undo).
  const [rf, setRf] = useState<{ i: number; work?: { c: string; step: number; p: number; before: Q } } | null>(null);
  const [done, setDone] = useState<Record<number, { c: string; before: Q }>>({});
  const raf = useRef(0);
  useEffect(() => () => { cancelAnimationFrame(raf.current); sfx.stop(false); }, []);
  const open = (i: number) => { sfx.unlock(); sfx.pop(); setRf({ i }); };
  const send = (i: number, c: string) => {
    const before = test.qs[i], next = refine(before, c), T = reduce ? [150, 1, 150] : [900, 1500, 800];
    sfx.unlock(); sfx.pop(); sfx.start();
    setDone(d => { const r = { ...d }; delete r[i]; return r; });
    const t0 = performance.now();
    let last = -1;
    const f = (now: number) => {
      const v = now - t0, step = v < T[0] ? 0 : v < T[0] + T[1] ? 1 : 2;
      if (step !== last) { if (last >= 0) sfx.tick(); if (step >= 1 && last < 1) putQ(i, () => next); last = step; } // the new text lands now and types itself in (>= 1: a throttled frame can skip step 1)
      if (v >= T[0] + T[1] + T[2]) { sfx.stop(false); sfx.applied(); setRf(null); setDone(d => ({ ...d, [i]: { c, before } })); return; }
      if (step === 1) sfx.type();
      setRf({ i, work: { c, step, p: Math.min(1, Math.max(0, (v - T[0]) / T[1])), before } });
      raf.current = requestAnimationFrame(f);
    };
    setRf({ i, work: { c, step: 0, p: 0, before } });
    raf.current = requestAnimationFrame(f);
  };
  const undo = (i: number) => { sfx.unlock(); sfx.pop(); putQ(i, () => done[i].before); setDone(d => { const r = { ...d }; delete r[i]; return r; }); };
  const working = !!rf?.work;

  return <>
    {ai && <div className="bt-banner" role="status">
      <Orb size={28} state={typing ? "think" : undefined} />
      <p>{typing ? <>Writing the test for <b>{ai.title}</b>…</> : <>Drafted by AI for <b>{ai.title}</b> · {test.qs.length} questions · {ai.diff}. {ok ? "Accepted. Ready to assign learners." : "Check every question, then accept all."}</>}</p>
      {typing ? <button className="btn-text push" onClick={() => setK(null)}>Skip{Ico.skip()}</button> : <button className="btn-text push" onClick={regen}>{Ico.redo()}Regenerate</button>}
    </div>}

    <fieldset className="bt-form" disabled={typing}>
      <div className="bt-field"><label className="bt-lab" htmlFor="bt-n">Test Name<i>*</i></label>
        <input id="bt-n" className={F(name.on)} placeholder="Enter title…" value={name.v} onChange={e => put(t => ({ ...t, name: e.target.value }))} /></div>
      <div className="bt-field"><label className="bt-lab" htmlFor="bt-d">Description</label>
        <textarea id="bt-d" className={`${F(desc.on)} bt-area`} placeholder="Describe the test…" value={desc.v} onChange={e => put(t => ({ ...t, desc: e.target.value }))} /></div>
      <div className="bt-meta">
        <div className="bt-field"><label className="bt-lab" htmlFor="bt-p">Online Proctoring<i>*</i></label>
          <select id="bt-p" className="sel bt-in" value={m.proctor ? test.proctor : ""} onChange={e => put(t => ({ ...t, proctor: e.target.value as Test["proctor"] }))}>
            {!m.proctor && <option value="" />}<option value="no">No (Disabled)</option><option value="yes">Yes (Enabled)</option></select>
          <span className="bt-hint">When enabled, learners will be monitored via ExamShield during this test.</span></div>
        <div className="bt-field"><label className="bt-lab" htmlFor="bt-s">Show Correct Answers After Test Completion<i>*</i></label>
          <select id="bt-s" className="sel bt-in" value={m.show ? test.show : ""} onChange={e => put(t => ({ ...t, show: e.target.value as Test["show"] }))}>
            {!m.show && <option value="" />}<option value="no">No (Hide correct answers)</option><option value="yes">Yes (Show correct answers)</option></select></div>
        <div className="bt-three">
          <div className="bt-field"><label className="bt-lab" htmlFor="bt-dl">Deadline Date/Time<i>*</i></label>
            <input id="bt-dl" type="datetime-local" className="bt-in" value={m.deadline ? test.deadline : ""} onChange={e => put(t => ({ ...t, deadline: e.target.value }))} /></div>
          <div className="bt-field"><label className="bt-lab" htmlFor="bt-du">Test Duration (min)<i>*</i></label>
            <input id="bt-du" type="number" min={1} className="bt-in" placeholder="Enter duration" value={m.duration ? test.duration : ""} onChange={e => put(t => ({ ...t, duration: e.target.value }))} /></div>
          <div className="bt-field"><label className="bt-lab" htmlFor="bt-sc">Benchmarking Score (%)<i>*</i></label>
            <input id="bt-sc" type="number" min={0} max={100} className="bt-in" placeholder="Enter score" value={m.score ? test.score : ""} onChange={e => put(t => ({ ...t, score: e.target.value }))} /></div>
        </div>
        <div className="bt-field"><span className="bt-lab">Content Type<i>*</i></span>
          <Seg label="Content type" value={m.content ? test.content : "video"} onChange={c => put(t => ({ ...t, content: c }))} options={[["video", "Video"], ["audio", "Audio"], ["text", "Text"]]} /></div>
      </div>

      <div className="bt-note">{Ico.info()}<p>Use the same format as the sample file for bulk import (Question, Weightage, Option 1–5, Correct Option 1–5, Explanation, Difficulty Level). Minimum 2 options required.</p>
        <button type="button" className="btn-ghost" onClick={() => toast("Sample file download isn't connected yet")}>Open Sample</button></div>

      <div className="bt-qhead"><span>Questions · {test.qs.length}</span>
        <button type="button" className="btn-ghost" onClick={() => toast("Question import isn't connected yet")}>{Ico.upload()}Import Questions</button>
        <button type="button" className="btn-primary" onClick={() => { put(t => ({ ...t, qs: [...t.qs, blankQ()] })); requestAnimationFrame(() => [...document.querySelectorAll(".bt-qcard")].pop()?.scrollIntoView({ behavior: "smooth", block: "start" })); }}>{Ico.plus()}Add Question</button></div>

      {test.qs.map((q, i) => { if (!qs[i].show) return null;
        const on = rf?.i === i, w = on ? rf?.work : undefined, d = done[i];
        const was = w && w.step ? w.before : !on && d ? d.before : undefined; // what this question looked like before AI changed it
        const rw = (s: string, old?: string) => w?.step === 1 && old !== undefined && old !== s ? s.slice(0, Math.round(s.length * w.p)) : s; // changed text types itself in
        const cls = (base: string, changed: boolean) => `${base}${changed && w?.step === 1 ? " bt-typing" : changed && !w ? " bt-new" : ""}`;
        const upd = (changed: boolean) => changed && !w && <em className="bt-upd">{Ico.spark(11)}Updated</em>;
        const chQ = !!was && was.q !== q.q, chW = !!was && was.w !== q.w, chWhy = !!was && was.why !== q.why, chD = !!was && was.diff !== q.diff;
        const chO = (j: number) => !!was && (was.opts[j] !== q.opts[j] || (was.correct === j) !== (q.correct === j));
        return <section key={i} className={`bt-qcard${on ? " rf-on" : ""}${w ? " rf-work" : ""}`} aria-label={`Question ${i + 1}`} aria-busy={!!w}>
        {w && <i className="bt-scan" aria-hidden />}
        <header><span>Question {i + 1}</span>
          <button type="button" className={`bt-rfb${on ? " on" : ""}`} disabled={typing || working} aria-expanded={on && !w} onClick={() => on && !w ? setRf(null) : open(i)}>
            <Orb size={20} state={w ? "think" : undefined} />{w ? "AI is refining…" : "Refine with AI"}{on && !w && <Pop />}</button>
          {test.qs.length > 1 && <button type="button" className="bt-del" disabled={working} onClick={() => { setRf(null); setDone({}); put(t => ({ ...t, qs: t.qs.filter((_, j) => j !== i) })); }}>{Ico.trash()}Delete</button>}</header>
        {(on || d) && <Refine key={w ? "work" : on ? "ask" : "done"} n={i + 1} q={q} work={w} done={on ? undefined : d}
          send={c => send(i, c)} close={() => setRf(null)} undo={() => undo(i)} again={() => open(i)} dismiss={() => setDone(x => { const r = { ...x }; delete r[i]; return r; })} />}
        <div className="bt-field"><label className="bt-lab" htmlFor={`q${i}`}>Question<i>*</i>{upd(chQ)}</label>
          <input id={`q${i}`} className={cls(F(qs[i].q.on), chQ)} placeholder="Write the question…" value={rw(qs[i].q.v, was?.q)} onChange={e => putQ(i, x => ({ ...x, q: e.target.value }))} /></div>
        <div className="bt-two">
          <div className="bt-field"><label className="bt-lab" htmlFor={`w${i}`}>Weightage<i>*</i>{upd(chW)}</label>
            <input id={`w${i}`} type="number" min={0} className={cls("bt-in bt-num", chW)} value={q.w} onChange={e => putQ(i, x => ({ ...x, w: +e.target.value }))} /></div>
          <div className="bt-field"><span className="bt-lab">Type<i>*</i></span><Seg label="Question type" value="single" onChange={() => {}} options={[["single", "Single Option"]]} /></div>
        </div>
        <div className="bt-field">
          <div className="bt-opt-h"><span className="bt-lab">Options<i>*</i>{upd(q.opts.some((_, j) => chO(j)))}</span>
            {q.opts.length < 5 && <button type="button" className="btn-text push" onClick={() => putQ(i, x => ({ ...x, opts: [...x.opts, ""] }))}>Add more option +</button>}
            <span className="bt-hint">Correct</span></div>
          <div className="bt-opts" role="radiogroup" aria-label={`Correct answer for question ${i + 1}`}>
            {q.opts.map((o, j) => { const ok = qs[i].picked && q.correct === j; return <div key={j} className={`bt-opt${ok ? " ok" : ""}`}>
              <input className={cls(F(qs[i].opts[j].on), chO(j))} placeholder={`Option ${j + 1}`} aria-label={`Option ${j + 1}`} value={rw(qs[i].opts[j].v, was?.opts[j])} onChange={e => putQ(i, x => ({ ...x, opts: x.opts.map((y, m) => m === j ? e.target.value : y) }))} />
              <input type="radio" className="bt-radio" name={`c${i}`} checked={ok} aria-label={`Option ${j + 1} is correct`} onChange={() => putQ(i, x => ({ ...x, correct: j }))} />
              {ok ? <span className="bt-tick" title="Correct answer">{Ico.check(16)}</span>
                : <button type="button" className="bt-x" aria-label={`Remove option ${j + 1}`} disabled={q.opts.length <= 2} onClick={() => putQ(i, x => ({ ...x, opts: x.opts.filter((_, m) => m !== j), correct: x.correct > j ? x.correct - 1 : x.correct }))}>{Ico.x()}</button>}
            </div>; })}
          </div>
        </div>
        <div className="bt-field"><label className="bt-lab" htmlFor={`e${i}`}>Explanation{upd(chWhy)}</label>
          <textarea id={`e${i}`} className={cls(`${F(qs[i].why.on)} bt-area`, chWhy)} placeholder="Explain the correct answer…" value={rw(qs[i].why.v, was?.why)} onChange={e => putQ(i, x => ({ ...x, why: e.target.value }))} /></div>
        <div className="bt-field"><label className="bt-lab" htmlFor={`df${i}`}>Difficulty<i>*</i>{upd(chD)}</label>
          <select id={`df${i}`} className={cls("sel bt-in", chD)} value={q.diff} onChange={e => putQ(i, x => ({ ...x, diff: e.target.value as Diff }))}>{DIFFS.map(d => <option key={d}>{d}</option>)}</select></div>
      </section>; })}
    </fieldset>

    <div className="bt-foot">
      <button className="btn-ghost bt-cancel" onClick={close}>Cancel</button>
      {ok ? <>
        <button className="btn-ghost push bt-in-pop" onClick={() => toast("Assign learners isn't built yet")}>Assign Learners (0)</button>
        <button className="btn-primary bt-in-pop" style={{ ["--i" as string]: 1 }} onClick={() => toast("Preview isn't built yet")}>Preview</button>
      </> : <button className="bt-accept push" disabled={typing || working} data-burst
        onClick={e => { sfx.unlock(); sfx.applied(); burst(e.currentTarget, e).then(() => setOk(true)); }}>
        <Orb size={22} />Accept all{Ico.check(16)}</button>}
    </div>
  </>;
}

// ---------- 5. refine one question with AI: a comment on the whole block, typed or spoken ----------
const ASK = ["Make it harder", "Make the options trickier", "Clearer wording", "Better explanation"];
const SAY = "Make it a bit harder, and move the correct answer. It's always option two.";
const CTX = "Your supervisor is out of the branch today.";
const REWORD: [string, string][] = [["What should you do?", "What is the right action?"], ["What do you do first?", "What is your first action?"], ["What do you do?", "What is the right action?"],
  ["What is the best first step?", "What should you do first?"], ["What is the first step?", "What should you do first?"], ["What is this a sign of?", "What does this most likely show?"],
  ["What must you check besides the balance?", "Besides the balance, what must you check?"]];

// ponytail: mock refiner, keyword rules on the comment; the real generation API rewrites the block from the comment and the JD.
function refine(q: Q, c: string): Q {
  const s = c.toLowerCase(), n: Q = { ...q, opts: [...q.opts] }, d = DIFFS.indexOf(q.diff);
  let hit = false;
  if (/hard|difficult|tough|challeng|complex/.test(s)) {
    hit = true; n.diff = DIFFS[Math.min(2, d + 1)]; n.w = q.w + 1;
    if (!q.q.includes(CTX)) n.q = q.q.replace(/^(.*[.!]\s+)?([^.!]*\?)$/, (_, a = "", b) => `${a}${CTX} ${b}`); // add a constraint before the ask
  } else if (/\beas(y|ier)\b|simpl|basic/.test(s)) { hit = true; n.diff = DIFFS[Math.max(0, d - 1)]; n.w = Math.max(1, q.w - 1); n.q = q.q.replace(CTX + " ", ""); }
  if (/option|answer|distract|choice|trick|believ|plausib|obvious|position|shuffle/.test(s)) {
    hit = true; const to = (q.correct + 2) % q.opts.length; [n.opts[to], n.opts[q.correct]] = [q.opts[q.correct], q.opts[to]]; n.correct = to;
  }
  if (/explan|why|reason/.test(s)) { hit = true; n.why = /short|concise|brief/.test(s) ? q.why.split(/(?<=\.)\s/)[0] : `${q.why} Getting this wrong can cost the customer or the bank, and it is checked in audits.`; }
  if (!hit || /clear|word|phras|confus|rewrite/.test(s)) {
    const r = REWORD.reduce((t, [a, b]) => t.replace(a, b), n.q);
    n.q = r !== n.q ? r : n.q.replace(/^(Which|What|When|How)\b/, m => `In your role, ${m.toLowerCase()}`);
    if (n.q === q.q) n.q = `${q.q} Choose one.`;
  }
  return n;
}

/** What AI changed, as [field, before, after], for the summary and Compare. */
function changes(a: Q, b: Q): [string, string, string][] {
  const r: [string, string, string][] = [];
  if (a.q !== b.q) r.push(["Question", a.q, b.q]);
  if (a.correct !== b.correct || a.opts[a.correct] !== b.opts[b.correct]) r.push(["Correct answer", `Option ${a.correct + 1}`, `Option ${b.correct + 1}`]);
  else if (a.opts.join("\n") !== b.opts.join("\n")) r.push(["Options", a.opts.join(" · "), b.opts.join(" · ")]);
  if (a.why !== b.why) r.push(["Explanation", a.why, b.why]);
  if (a.diff !== b.diff) r.push(["Difficulty", a.diff, b.diff]);
  if (a.w !== b.w) r.push(["Weightage", String(a.w), String(b.w)]);
  return r;
}

// fluid-button label (.org-btn, as on the KSA Date button): slides up to a second copy on hover
export const Fl = ({ t }: { t: string }) => <span className="org-btn-l nosplit" aria-hidden><span>{t}</span><span>{t}</span></span>;

// bubble burst: dots fly out from the parent and vanish
export const Pop = () => <span className="bt-pop" aria-hidden>{Array.from({ length: 10 }, (_, k) => <i key={k} style={{ ["--k" as string]: k }} />)}</span>;

function Refine({ n, q, work, done, send, close, undo, again, dismiss }: { n: number; q: Q; work?: { c: string; step: number }; done?: { c: string; before: Q };
  send: (c: string) => void; close: () => void; undo: () => void; again: () => void; dismiss: () => void }) {
  const [c, setC] = useState(""), [cmp, setCmp] = useState(false);
  const v = useVoice(c, setC, SAY), inp = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (!work && !done) inp.current?.focus({ preventScroll: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const go = () => { const s = c.trim(); if (!s) return; v.stop(); send(s); };

  if (work) {
    const steps = ["Reading your comment", `Rewriting question ${n}`, "Checking the correct answer still holds"];
    return <div className="bt-rf" role="status" aria-live="polite">
      <p className="bt-rf-you">{work.c}<Pop /></p>
      <div className="bt-rf-ai"><Orb size={28} state="think" />
        <ol className="bt-steps nosplit">{steps.map((s, i) => <li key={s} data-s={i < work.step ? "done" : i === work.step ? "now" : "next"}>
          <span className="bt-st">{i === work.step && <span className="bt-spin" />}{i < work.step && <svg viewBox="0 0 10 10" aria-hidden><path d="M2.4 5.2 4.2 7l3.4-3.8" /></svg>}</span><span className={i <= work.step ? "bt-sl" : undefined}>{s}</span></li>)}</ol></div>
    </div>;
  }

  if (done) {
    const list = changes(done.before, q);
    return <div className="bt-rf done" role="status">
      <button type="button" className="icon-btn bt-rf-x bt-rf-close" onClick={dismiss} aria-label="Hide this note">{Ico.x()}</button>
      <p className="bt-rf-you">{done.c}</p>
      <div className="bt-rf-ai"><Orb size={28} />
        <p>{list.length ? <><span className="bt-st bt-st-ok"><svg viewBox="0 0 10 10" aria-hidden><path d="M2.4 5.2 4.2 7l3.4-3.8" /></svg><Pop /></span><span><b>Done.</b> {list.length} change{list.length > 1 ? "s" : ""}: {list.map(x => x[0]).join(", ")}.</span></> : <span><b>Nothing changed.</b> Try saying what should be different.</span>}</p></div>
      {cmp && <ul className="bt-rf-cmp nosplit">{list.map(([l, a, b], i) => <li key={l} style={{ ["--i" as string]: i }}><span>{l}</span><del>{a}</del><ins>{b}</ins></li>)}</ul>}
      <div className="bt-rf-act">
        {list.length > 0 && <button type="button" className="btn-ghost org-btn bt-rf-b" aria-expanded={cmp} aria-label={cmp ? "Hide changes" : "Compare"} onClick={() => setCmp(!cmp)}>{Ico.diff()}<Fl t={cmp ? "Hide changes" : "Compare"} /></button>}
        {list.length > 0 && <button type="button" className="btn-ghost org-btn bt-rf-b" aria-label="Undo" onClick={undo}>{Ico.undo()}<Fl t="Undo" /></button>}
        <button type="button" className="btn-ghost org-btn bt-rf-b" aria-label="Refine again" onClick={again}>{Ico.spark(14)}<Fl t="Refine again" /></button>
      </div>
    </div>;
  }

  return <div className="bt-rf" role="group" aria-label={`Refine question ${n} with AI`} onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); v.stop(); close(); } }}>
    <div className="bt-rf-h"><Orb size={32} state={v.live ? "think" : undefined} />
      <div><b className="bt-rf-t">What should change in Question {n}?</b>{!v.live && <span className="bt-rf-d">Type or speak. AI rewrites the whole question block.</span>}</div>
      <button type="button" className="icon-btn bt-rf-close" onClick={() => { v.stop(); close(); }} aria-label="Close">{Ico.x()}</button></div>
    {v.live ? <><div className="bt-rf-wave"><Wave /></div><p className="bt-rf-lis">Listening… tap <i className="bt-rf-sq" role="img" aria-label="stop" /> when you're done</p></>
      : <div className="bt-chips">{ASK.map((a, i) => <button key={a} type="button" className="bt-chip" style={{ ["--i" as string]: i }} onClick={() => { setC(a); inp.current?.focus(); }}>{a}</button>)}</div>}
    <div className={`bt-tr${v.live ? " live" : ""}`}>
      {v.live ? <div className="bt-in bt-pill bt-live nosplit" aria-live="polite" ref={el => { if (el) el.scrollTop = el.scrollHeight; }}><Words text={v.interim ? `${c} ${v.interim}` : c} /><span className="bt-caret" /></div>
        : <textarea ref={inp} className="bt-in bt-pill" rows={1} aria-label={`Comment on question ${n}`} placeholder="e.g. The wrong options are too obvious…" value={c}
          onChange={e => setC(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); go(); } }} />}
      <div className="bt-tr-act">
        <button type="button" className="bt-rf-mic" onClick={v.live ? v.stop : v.start} aria-label={v.live ? "Stop recording" : "Speak your comment"} aria-pressed={v.live}>
          <Orb size={32} state={v.live ? "think" : undefined}>{v.live ? <span className="bt-rf-stop" /> : Ico.mic(15)}</Orb></button>
        <button type="button" className="bt-rf-send" disabled={!c.trim()} onClick={go} aria-label="Send to AI">{Ico.send()}</button>
      </div>
    </div>
    {v.demo && <p className="bt-hint">Voice input isn't available in this browser. Showing a demo transcript.</p>}
  </div>;
}
