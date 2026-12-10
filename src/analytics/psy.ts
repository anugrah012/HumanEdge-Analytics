// Psychometric placement fit (BRD "Placement Fit Calculation", workbook Placement_Fit_Assessment_Draft_v0.2).
// Mock data + the fit logic, so the prototype's numbers match the workbook's DEMO rows. Swap for the real API.

export const COMMON = ["CHK", "PRC", "DEP", "JDG"] as const;
export const DIFF = ["NUM", "VIG", "CMP", "SVC", "COM"] as const;
export type Code = typeof COMMON[number] | typeof DIFF[number];
export const ABILITY: Record<Code, string> = {
  CHK: "Checking accuracy", PRC: "Procedure application", DEP: "Dependability and integrity", JDG: "Situational judgment",
  NUM: "Numerical reasoning", VIG: "Vigilance", CMP: "Composure under pressure", SVC: "Service orientation", COM: "Communication clarity",
};
export const DEV_COURSE: Record<Code, string> = {
  CHK: "Accuracy and double-checking habits", PRC: "Working with SOPs and internal controls", DEP: "Banking ethics, confidentiality and professional conduct",
  JDG: "Scenario-based judgment workshop", NUM: "Banking arithmetic and reconciliation practice", VIG: "Red flags, fraud and AML/CFT awareness",
  CMP: "Working accurately under pressure", SVC: "Customer service excellence", COM: "Clear business writing and customer explanations",
};

export type Dept = { name: string; w: number[]; basis: string; active?: boolean }; // active false: left out of fits and rankings
export const DEPTS: Dept[] = [
  { name: "Teller", w: [2, 2, 2, 2, 1], basis: "Cash counting and balancing (NUM); AML red flags and fraud awareness (VIG); accuracy under queue pressure (CMP); courtesy at the counter (SVC)." },
  { name: "CSD", w: [1, 2, 2, 3, 3], basis: "Courtesy with customers, complaint handling and KYC escalation: SVC and COM essential." },
  { name: "Remittance", w: [1, 2, 2, 2, 1], basis: "Fraud awareness, PIN and secret key handling, reporting discipline (VIG); customer etiquette (SVC)." },
  { name: "Marketing", w: [1, 1, 1, 3, 3], basis: "Customer meetings, calling lists, lead follow-up: SVC and COM essential." },
  { name: "Admin and General Service", w: [0, 1, 1, 1, 1], basis: "Follow instructions, attention to detail, support seniors: light on every ability." },
  { name: "Credit Officer", w: [3, 3, 3, 1, 3], basis: "Margins, fees and financial analysis (NUM); suspicious credit requests (VIG); accuracy under time pressure (CMP); clear notes to clients and credit managers (COM)." },
  { name: "Operation inCharge", w: [2, 3, 3, 2, 2], basis: "Reconciliation (NUM); irregularities and escalation (VIG); accurate work under pressure (CMP)." },
];

// Required training per department (Course Map, Type = Mandatory Training) and a few knowledge topics.
export const TRAINING: Record<string, string[]> = {
  Teller: ["General banking induction", "NRB Unified Directives", "AML/CFT, STR/SAR and TTR awareness", "Teller support procedures", "Cash handling basics", "KYC document awareness", "Confidentiality and branch discipline", "Fraud awareness and escalation", "Recordkeeping and reporting"],
  CSD: ["KYC/CDD/ECDD implementation", "AML/CFT and STR/SAR basics", "Customer service excellence", "Complaint management", "Product and fee disclosure", "Data privacy and confidentiality"],
  Remittance: ["General banking induction", "Remittance support procedures", "Basic KYC and document awareness", "Confidentiality and branch discipline", "Customer service etiquette", "Fraud awareness and escalation"],
  Marketing: ["General banking induction", "Customer service basics", "Document handling and confidentiality", "Recordkeeping and filing", "Fraud awareness", "Basic product awareness", "KYC/CDD/ECDD basics", "AML/CFT awareness"],
  "Admin and General Service": ["General banking orientation", "Office support procedures", "File handling and scanning", "Confidentiality and data protection awareness", "Workplace discipline and safety basics"],
  "Credit Officer": ["Credit appraisal and documentation", "Loan classification and provisioning basics", "LC/BG and trade finance processing", "Fee, charge and margin application", "AML/CFT and KYC/ECDD basics", "Recovery and monitoring"],
  "Operation inCharge": ["Branch operations and internal controls", "Reconciliation and exception management", "AML/CFT and KYC/ECDD basics", "Incident reporting and branch security", "Customer service and complaint handling", "Records and documentation control"],
};
export const TOPICS: Record<string, string[]> = {
  Teller: ["Basic branch operations", "Cash counting methods", "Vault and cash register procedures", "Note sorting and bundling", "Note classification", "Document handling basics", "Customer service etiquette"],
  CSD: ["NRB directives on customer service", "Account opening requirements", "KYC, CDD and ECDD requirements", "Ongoing customer monitoring", "Complaint handling requirements", "Service standards", "Fee disclosure requirements"],
  Remittance: ["Basic remittance service workflow", "Document handling", "Queue management", "Filing and scanning", "Register maintenance", "Awareness of remittance documents"],
  Marketing: ["NRB interest rate disclosure", "NRB product disclosure", "KYC, CDD and ECDD basics", "Customer identification", "Beneficial ownership checks", "Consumer protection rules", "Digital promotion controls"],
  "Admin and General Service": ["Basic office support procedures", "Filing", "Scanning and photocopying", "Stationery handling", "Customer and visitor assistance", "Confidentiality basics"],
  "Credit Officer": ["NRB credit directives", "Internal SOPs for credit appraisal", "Sanction procedures", "Disbursement procedures", "Loan monitoring", "Loan classification", "Loan loss provisioning", "Letter of credit (LC) basics", "AML/CFT red flags"],
  "Operation inCharge": ["NRB directives on branch operations", "Internal SOPs for branch operations", "Customer protection requirements", "Cash and vault handling", "Clearing support procedures", "Records management"],
};

// On-the-job tasks per department (Course Map, Type = Skill)
export const SKILLS: Record<string, string[]> = {
  Teller: ["Count and band a cash bundle under supervision", "Balance the teller till at day end", "Spot and report a suspect note", "Process a cash deposit and withdrawal end to end"],
  CSD: ["Open a savings account with full KYC", "Handle a walk-in complaint and log it", "Explain a product's fees to a customer"],
  Remittance: ["Pay out an inward remittance with ID check", "Handle a request for a secret key and report it", "Maintain the remittance register for a day"],
  Marketing: ["Prepare a calling list and log follow-ups", "Run a customer meeting with a product sheet", "Record leads and their follow-up dates"],
  "Admin and General Service": ["Scan, file and index a day's documents", "Manage stationery requests", "Receive and direct branch visitors"],
  "Credit Officer": ["Prepare a credit appraisal note with a senior", "Check a loan file for missing documents", "Work out margin, fee and interest for a sample loan"],
  "Operation inCharge": ["Reconcile a branch account with a senior", "Run the day-end checklist", "Log and escalate an operational incident"],
};
export type KType = "Mandatory Training" | "Knowledge" | "Skill";
export const KTYPES: [KType, Record<string, string[]>][] = [["Mandatory Training", TRAINING], ["Knowledge", TOPICS], ["Skill", SKILLS]];

// Mock LMS catalogue. A draft KSA statement starts mapped to the first course whose pattern it matches; Admin/SME confirm or change it.
const CATALOGUE: [string, RegExp][] = [
  ["Remittance Operations", /remittance/i], ["Trade Finance: LC and BG", /\bLC\b|letter of credit|trade finance/i], ["Complaint Handling", /complaint/i],
  ["AML/CFT Fundamentals", /AML|STR\/SAR|red flag/i], ["KYC and Customer Due Diligence", /KYC|CDD|customer identification|beneficial ownership|account opening|customer monitoring/i],
  ["Fraud Prevention and Escalation", /fraud|incident|security|suspect/i], ["Credit Appraisal and Loan Processing", /credit|loan|sanction|disbursement|recovery|margin/i],
  ["Cash Operations and Vault Management", /cash|vault|note|till/i], ["NRB Directives Essentials", /NRB/i],
  ["Product, Fee and Interest Disclosure", /disclosure|\bfee|product|interest rate|consumer protection|promotion/i],
  ["Office Support Essentials", /office support|stationery|photocopy/i],
  ["Branch Operations and Internal Controls", /branch operations|internal control|SOP|procedures|reconcil|clearing|exception|day-end/i],
  ["Confidentiality and Data Protection", /confidential|privacy|data protection/i], ["Customer Service Excellence", /customer service|etiquette|service standards|queue|visitor|customer meeting|calling list|leads/i],
  ["Records, Filing and Documentation", /record|filing|file|document|register|scanning/i], ["Workplace Conduct and Safety", /discipline|safety|workplace/i], ["Banking Induction Programme", /induction|orientation|basic branch/i],
];
export const COURSES = [...new Set([...CATALOGUE.map(c => c[0]), ...Object.values(DEV_COURSE)])].sort();
export const MAP0: Record<string, string> = Object.fromEntries(KTYPES.flatMap(([, by]) => Object.values(by).flat()).map(x => [x, CATALOGUE.find(([, re]) => re.test(x))?.[0] ?? ""]));

export type Status = "Not started" | "Testing" | "Awaiting decision" | "Placed";
// scores: CHK PRC DEP JDG NUM VIG CMP SVC COM (0–100); null = module not scored yet
// val: average agreement (1–5) on the 4 unscored validity items. diag: knowledge topics scored low on the optional diagnostic.
export type Trainee = {
  id: string; name: string; degree: "BBA" | "MBA"; gender: "F" | "M"; tested: string | null; part?: number; scores: (number | null)[] | null;
  placed?: string; note?: string; val?: number; months: 3 | 6; week: string; rot: string[]; r3?: number; r6?: number; vnote?: string; diag?: string[]; snap?: string;
};
const W12 = "Week 1–2";
export const TRAINEES: Trainee[] = [
  { id: "MT-01", name: "Aarav Shrestha", degree: "BBA", gender: "M", tested: "2026-11-24", scores: [78, 82, 85, 70, 88, 90, 80, 55, 76], val: 3.5, months: 6, week: W12, rot: ["Teller", "Credit Officer"] }, // DEMO-01
  { id: "MT-02", name: "Prabina Gurung", degree: "BBA", gender: "F", tested: "2026-11-24", scores: [64, 70, 72, 58, 40, 45, 50, 95, 60], val: 3.75, months: 3, week: W12, rot: ["CSD", "Marketing"] }, // DEMO-02
  { id: "MT-03", name: "Sujan Thapa", degree: "MBA", gender: "M", tested: "2026-11-24", scores: [90, 55, 81, 75, 70, 68, 72, 74, 71], val: 3.25, months: 6, week: W12, rot: ["Operation inCharge"] }, // DEMO-03
  { id: "MT-04", name: "Riya Karki", degree: "BBA", gender: "F", tested: "2026-11-25", scores: [72, 74, 80, 66, 75, 62, 70, 82, 84], val: 3.5, months: 3, week: W12, rot: ["CSD", "Teller"], placed: "CSD", note: "Strong rotation feedback from the CSD supervisor.", diag: ["Ongoing customer monitoring", "Fee disclosure requirements"] },
  { id: "MT-05", name: "Nischal Adhikari", degree: "BBA", gender: "M", tested: "2026-11-25", scores: [68, 61, 70, 64, 58, 79, 85, 60, 62], val: 3, months: 3, week: W12, rot: ["Remittance"] },
  { id: "MT-06", name: "Anjali Rai", degree: "MBA", gender: "F", tested: "2026-11-25", scores: [85, 78, 88, 72, 66, 70, 64, 88, 80], val: 4.75, months: 6, week: W12, rot: ["CSD", "Marketing"] },
  { id: "MT-07", name: "Bibek Poudel", degree: "BBA", gender: "M", tested: "2026-11-26", scores: [55, 58, 62, 52, 82, 74, 58, 50, 57], val: 3.25, months: 3, week: W12, rot: ["Teller"] },
  { id: "MT-08", name: "Sneha Tamang", degree: "BBA", gender: "F", tested: "2026-11-26", scores: [80, 70, 76, 68, 60, 58, 68, 90, 86], val: 4, months: 3, week: W12, rot: ["Marketing", "CSD"] },
  { id: "MT-09", name: "Rohan Bhandari", degree: "MBA", gender: "M", tested: "2026-11-26", scores: [74, 80, 72, 77, 78, 84, 88, 62, 70], val: 3.5, months: 6, week: W12, rot: ["Operation inCharge", "Credit Officer"], placed: "Operation inCharge", note: "Panel agreed. Close call with Credit Officer; rotation in Operations went well.", diag: ["Clearing support procedures"] },
  // modules 1–3 done (CHK, NUM, VIG): shows the incomplete-score states
  { id: "MT-10", name: "Kriti Joshi", degree: "BBA", gender: "F", tested: null, part: 4, scores: [70, null, null, null, 66, 72, null, null, null], months: 3, week: W12, rot: [] },
  { id: "MT-11", name: "Manish KC", degree: "BBA", gender: "M", tested: null, scores: null, months: 3, week: W12, rot: [] },
  { id: "MT-12", name: "Pooja Magar", degree: "MBA", gender: "F", tested: null, scores: null, months: 6, week: W12, rot: [] },
];
export const VACANCIES0 = [2, 1, 1, 1, 1, 1, 1];
export const VAL_HIGH = 4.5; // ponytail: "very high" agreement is not defined in the BRD; confirm with the psychometrician, then move to Settings

export type Settings = { threshold: number; margin: number; cutoff: number; minBatch: number; mean: number; sd: number; minWeight: number };
export const SETTINGS0: Settings = { threshold: 60, margin: .25, cutoff: -.5, minBatch: 10, mean: 65, sd: 12, minWeight: 2 };
// Pooled norms: entered by Admin after 2–3 batches; replace the placeholders while the batch is too small
export type Pooled = { on: boolean; m: number[]; sd: number[] };
export const POOLED0: Pooled = { on: false, m: Array(9).fill(65), sd: Array(9).fill(12) };

const avg = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
const sd = (a: number[]) => Math.sqrt(a.reduce((s, v) => s + (v - avg(a)) ** 2, 0) / (a.length - 1)); // sample SD, Excel STDEV
export const complete = (t: Trainee) => !!t.scores && t.scores.every(v => v != null);

/** Norms per score column: the batch once it has minBatch fully tested trainees, else pooled (if entered) or placeholder. A column with SD 0 falls back too. */
export function norms(ts: Trainee[], s: Settings, p?: Pooled) {
  const rows = ts.flatMap(t => complete(t) ? [t.scores as number[]] : []), batch = rows.length >= s.minBatch;
  const col = (i: number) => rows.map(r => r[i]), ok = (i: number) => batch && sd(col(i)) > 0;
  return {
    batch, n: rows.length, kind: (batch ? "batch" : p?.on ? "pooled" : "placeholder") as "batch" | "pooled" | "placeholder",
    m: Array.from({ length: 9 }, (_, i) => ok(i) ? avg(col(i)) : p?.on ? p.m[i] : s.mean),
    sd: Array.from({ length: 9 }, (_, i) => ok(i) ? sd(col(i)) : p?.on ? p.sd[i] : s.sd),
  };
}
export type Norms = ReturnType<typeof norms>;

export type Fit = { dept: string; i: number; fit: number; open: boolean; c: number[]; rank?: number };
export type Top = Fit & { gap: number | null; close: boolean; strong: string; weak: string };
export type Result = {
  z: (number | null)[]; fitOk: boolean; commonOk: boolean; overall: number; fits: Fit[]; best: Fit | null; top: Top[];
  readiness: { code: Code; score: number; z: number; met: boolean }[];
};

const sd1 = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)} SD`;
const byFit = (a: Fit, b: Fit) => b.fit - a.fit || b.i - a.i; // exact tie: the department listed later ranks higher (BRD)

/** Fewer than 5 differentiating scores: no fits or suggestions (fitOk false). Fewer than 4 common: no readiness (commonOk false). */
export function result(scores: (number | null)[], n: Norms, vac: number[], s: Settings, depts = DEPTS): Result {
  const z = scores.map((v, i) => v == null ? null : (v - n.m[i]) / n.sd[i]);
  const fitOk = z.slice(4).every(v => v != null), commonOk = z.slice(0, 4).every(v => v != null), dz = z.slice(4).map(v => v ?? 0);
  const fits: Fit[] = !fitOk ? [] : depts.flatMap((d, i) => {
    if (d.active === false) return [];
    const W = d.w.reduce((a, b) => a + b, 0), c = d.w.map((w, k) => W ? w * dz[k] / W : 0);
    return [{ dept: d.name, i, fit: c.reduce((a, b) => a + b, 0), open: (vac[i] ?? 0) > 0, c }];
  });
  const ranked = fits.filter(f => f.open).sort(byFit);
  ranked.forEach((f, r) => (f.rank = r + 1));
  const top = ranked.slice(0, 3).map((f, r) => {
    const w = depts[f.i].w, pos = DIFF.map((k, j) => ({ k, j, c: f.c[j] })).filter(x => w[x.j] > 0).sort((a, b) => b.c - a.c);
    const strong = pos.filter((x, j) => j === 0 || (j === 1 && x.c > 0)).filter(x => x.c > 0).map(x => `${ABILITY[x.k]} (${sd1(dz[x.j])}, weight ${w[x.j]})`).join(" and ");
    const g = pos[pos.length - 1], weak = g && g.c < 0 ? `${ABILITY[g.k]} (${sd1(dz[g.j])}, weight ${w[g.j]})` : "";
    const next = ranked[r + 1], gap = next ? f.fit - next.fit : null; // gap to the next ranked department, shown or not
    return { ...f, gap, close: gap !== null && gap < s.margin, strong: strong || "No ability above the batch average", weak };
  });
  return {
    z, fitOk, commonOk, overall: fitOk ? avg(dz) : 0, fits, top, best: [...fits].sort(byFit)[0] ?? null,
    readiness: commonOk ? COMMON.map((code, i) => ({ code, score: scores[i]!, z: z[i]!, met: scores[i]! >= s.threshold })) : [],
  };
}

export type DevRow = { code: Code; score: number | null; z: number | null; w: number | null; flagged: boolean; why: string };
/** All 9 constructs for a department. Flagged: common below threshold, or weight ≥ minWeight and z at or below the cutoff. */
export function devRows(scores: (number | null)[], z: (number | null)[], dept: Dept, s: Settings): DevRow[] {
  return [
    ...COMMON.map((code, i) => { const v = scores[i], f = v != null && v < s.threshold;
      return { code, score: v, z: z[i], w: null, flagged: f, why: f ? `${v}%, below the ${s.threshold}% readiness threshold` : "" }; }),
    ...DIFF.map((code, k) => { const v = z[4 + k], w = dept.w[k], f = v != null && w >= s.minWeight && v <= s.cutoff;
      return { code, score: scores[4 + k], z: v, w, flagged: f, why: f ? `${sd1(v)} vs batch, weight ${w} for ${dept.name}` : "" }; }),
  ];
}
export const devAreas = (scores: (number | null)[], z: (number | null)[], dept: Dept, s: Settings) => devRows(scores, z, dept, s).filter(r => r.flagged);

export const status = (t: Trainee): Status => t.placed ? "Placed" : complete(t) ? "Awaiting decision" : t.part ? "Testing" : "Not started";
