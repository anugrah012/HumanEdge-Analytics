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

export type Dept = { name: string; w: number[]; basis: string };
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

export type Status = "Not started" | "Testing" | "Awaiting decision" | "Placed";
// scores: CHK PRC DEP JDG NUM VIG CMP SVC COM (0–100); null = not tested yet
export type Trainee = { id: string; name: string; degree: "BBA" | "MBA"; gender: "F" | "M"; tested: string | null; part?: number; scores: number[] | null; placed?: string; note?: string };
export const TRAINEES: Trainee[] = [
  { id: "MT-01", name: "Aarav Shrestha", degree: "BBA", gender: "M", tested: "2026-11-24", scores: [78, 82, 85, 70, 88, 90, 80, 55, 76] }, // DEMO-01
  { id: "MT-02", name: "Prabina Gurung", degree: "BBA", gender: "F", tested: "2026-11-24", scores: [64, 70, 72, 58, 40, 45, 50, 95, 60] }, // DEMO-02
  { id: "MT-03", name: "Sujan Thapa", degree: "MBA", gender: "M", tested: "2026-11-24", scores: [90, 55, 81, 75, 70, 68, 72, 74, 71] }, // DEMO-03
  { id: "MT-04", name: "Riya Karki", degree: "BBA", gender: "F", tested: "2026-11-25", scores: [72, 74, 80, 66, 75, 62, 70, 82, 84], placed: "CSD", note: "Strong rotation feedback from the CSD supervisor." },
  { id: "MT-05", name: "Nischal Adhikari", degree: "BBA", gender: "M", tested: "2026-11-25", scores: [68, 61, 70, 64, 58, 79, 85, 60, 62] },
  { id: "MT-06", name: "Anjali Rai", degree: "MBA", gender: "F", tested: "2026-11-25", scores: [85, 78, 88, 72, 66, 70, 64, 88, 80] },
  { id: "MT-07", name: "Bibek Poudel", degree: "BBA", gender: "M", tested: "2026-11-26", scores: [55, 58, 62, 52, 82, 74, 58, 50, 57] },
  { id: "MT-08", name: "Sneha Tamang", degree: "BBA", gender: "F", tested: "2026-11-26", scores: [80, 70, 76, 68, 60, 58, 68, 90, 86] },
  { id: "MT-09", name: "Rohan Bhandari", degree: "MBA", gender: "M", tested: "2026-11-26", scores: [74, 80, 72, 77, 78, 84, 88, 62, 70], placed: "Operation inCharge", note: "Panel agreed. Close call with Credit Officer; rotation in Operations went well." },
  { id: "MT-10", name: "Kriti Joshi", degree: "BBA", gender: "F", tested: null, part: 4, scores: null },
  { id: "MT-11", name: "Manish KC", degree: "BBA", gender: "M", tested: null, scores: null },
  { id: "MT-12", name: "Pooja Magar", degree: "MBA", gender: "F", tested: null, scores: null },
];
export const VACANCIES0 = [2, 1, 1, 1, 1, 1, 1];

export type Settings = { threshold: number; margin: number; cutoff: number; minBatch: number; mean: number; sd: number; minWeight: number };
export const SETTINGS0: Settings = { threshold: 60, margin: .25, cutoff: -.5, minBatch: 10, mean: 65, sd: 12, minWeight: 2 };

const avg = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
const sd = (a: number[]) => Math.sqrt(a.reduce((s, v) => s + (v - avg(a)) ** 2, 0) / (a.length - 1)); // sample SD, Excel STDEV

/** Norms per score column: the batch once it has minBatch tested trainees, else the placeholders. SD 0 falls back too. */
export function norms(ts: Trainee[], s: Settings) {
  const rows = ts.flatMap(t => t.scores ? [t.scores] : []), batch = rows.length >= s.minBatch;
  return { batch, n: rows.length, m: Array.from({ length: 9 }, (_, i) => batch ? avg(rows.map(r => r[i])) : s.mean), sd: Array.from({ length: 9 }, (_, i) => batch && sd(rows.map(r => r[i])) > 0 ? sd(rows.map(r => r[i])) : s.sd) };
}

export type Fit = { dept: string; i: number; fit: number; open: boolean; c: number[]; rank?: number };
export type Result = {
  z: number[]; overall: number; fits: Fit[]; top: (Fit & { gap: number | null; close: boolean; strong: string; weak: string })[];
  readiness: { code: Code; score: number; met: boolean }[];
};

const sd1 = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)} SD`;

export function result(scores: number[], n: ReturnType<typeof norms>, vac: number[], s: Settings, depts = DEPTS): Result {
  const z = scores.map((v, i) => (v - n.m[i]) / n.sd[i]), dz = z.slice(4);
  const fits: Fit[] = depts.map((d, i) => {
    const W = d.w.reduce((a, b) => a + b, 0), c = d.w.map((w, k) => W ? w * dz[k] / W : 0);
    return { dept: d.name, i, fit: c.reduce((a, b) => a + b, 0), open: (vac[i] ?? 0) > 0, c };
  });
  // tie: the department listed later ranks higher (BRD step 6)
  const ranked = fits.filter(f => f.open).sort((a, b) => (b.fit + b.i / 1e9) - (a.fit + a.i / 1e9));
  ranked.forEach((f, r) => (f.rank = r + 1));
  const top = ranked.slice(0, 3).map((f, r, a) => {
    const w = depts[f.i].w, pos = DIFF.map((k, j) => ({ k, j, c: f.c[j] })).filter(x => w[x.j] > 0).sort((a, b) => b.c - a.c);
    const strong = pos.filter((x, j) => j === 0 || (j === 1 && x.c > 0)).filter(x => x.c > 0).map(x => `${ABILITY[x.k]} (${sd1(dz[x.j])}, weight ${w[x.j]})`).join(" and ");
    const g = pos[pos.length - 1], weak = g && g.c < 0 ? `${ABILITY[g.k]} (${sd1(dz[g.j])}, weight ${w[g.j]})` : "";
    const next = a[r + 1], gap = next ? f.fit - next.fit : null; // gap to the next suggestion shown
    return { ...f, gap, close: gap !== null && gap < s.margin, strong: strong || "No ability above the batch average", weak };
  });
  return { z, overall: avg(dz), fits, top, readiness: COMMON.map((code, i) => ({ code, score: scores[i], met: scores[i] >= s.threshold })) };
}

/** Development areas for the chosen department: common below threshold, or a weight ≥ minWeight ability at or below the cutoff. */
export function devAreas(scores: number[], z: number[], dept: Dept, s: Settings): { code: Code; why: string }[] {
  return [
    ...COMMON.flatMap((code, i) => scores[i] < s.threshold ? [{ code, why: `${scores[i]}%, below the ${s.threshold}% readiness threshold` }] : []),
    ...DIFF.flatMap((code, k) => dept.w[k] >= s.minWeight && z[4 + k] <= s.cutoff ? [{ code, why: `${sd1(z[4 + k])} vs batch, weight ${dept.w[k]} for ${dept.name}` }] : []),
  ];
}

export const status = (t: Trainee): Status => t.placed ? "Placed" : t.scores ? "Awaiting decision" : t.part ? "Testing" : "Not started";
