// Quiz Generation System: reference data and the builder's rules (PDF "HumanEdge Quiz Generation System – Architecture", 11 Dec 2026).
// Categories, domains and levels are fixed by HumanEdge; departments and roles are the seed lists (each bank can rename them later).

export type Cat = "NUM" | "LOG" | "COM" | "JKP" | "ACC" | "SJT" | "BEH" | "OTH";
export type Diff = "Easy" | "Medium" | "Hard" | "Mixed";
export type Mix = [number, number, number]; // Easy / Medium / Hard %

// [name, one-line sub, minutes per question, default count]
export const CATS: Record<Cat, [string, string, number, number]> = {
  NUM: ["Numerical Reasoning", "Interest, EMI, ratios, cash tables", 1.5, 10],
  LOG: ["Logical Reasoning", "Series, syllogisms, arrangements", 1.2, 10],
  COM: ["Communication & Clarity", "Comprehension, grammar, clear replies", 1.5, 8],
  JKP: ["Job Knowledge", "Rule recall and applied cases", 1, 15],
  ACC: ["Accuracy & Checking", "Spot mismatches between two records", 1.5, 8],
  SJT: ["Situational Judgement", "Workplace scenario, rate each response", 2, 8],
  BEH: ["Behaviour & Personality", "Statements rated agree to disagree", .25, 10],
  OTH: ["Other", "Your own category, checked by HumanEdge", 1, 5],
};
export const CAT_KEYS = Object.keys(CATS) as Cat[];

// One builder for every test. The kind only decides which categories HR is offered; Other is always offered.
export type Kind = "bench" | "psy" | "both";
export const KINDS: Record<Kind, [name: string, sub: string, cats: Cat[]]> = {
  bench: ["Benchmarking", "Knowledge and skills for the role", ["NUM", "LOG", "COM", "JKP", "ACC"]],
  psy: ["Psychometric", "Judgement, behaviour and personality", ["SJT", "BEH"]],
  both: ["Combined", "Knowledge and personality in one test", ["NUM", "LOG", "COM", "JKP", "ACC", "SJT", "BEH"]],
};
/** kind of a finished test, read from its categories */
export const kindOf = (cats: Cat[]): Kind => {
  const p = cats.some(c => KINDS.psy[2].includes(c)), b = cats.some(c => KINDS.bench[2].includes(c));
  return p && b ? "both" : p ? "psy" : "bench";
};
export const SUBSCALES = ["Dependability & Integrity", "Service Orientation", "Composure under Pressure"];
export const VALIDITY_ITEMS = 6; // consistency, attention and over-positive checks; added automatically, never scored

export const DOMAINS: Record<string, string> = {
  CBF: "Core Banking Fundamentals", BLR: "Banking Laws, Regulation & Governance", LCD: "Legal, Compliance & Documentation",
  BOM: "Banking Operations Management", PSR: "Payment Systems & Remittances", RCB: "Retail & Consumer Banking",
  CIB: "Corporate & Institutional Banking", TGA: "Treasury, Global Markets & ALM", CAM: "Credit Analysis, Operations & Management",
  RSK: "Risk Management", BTD: "Banking Technology & Digital Transformation", DAB: "Data Analytics & Business Intelligence",
  CXR: "Customer Experience & Relationship Management", SMD: "Sales, Marketing & Distribution", TFI: "Trade Finance & International Banking",
  ESG: "ESG, Sustainable & Inclusive Banking", SLC: "Strategic Leadership & Change Management", PIF: "Product Innovation & Fintech",
  HEC: "Human Capital, Ethics & Culture",
};
export const BASELINE = ["CBF", "BLR"];

// [position, default mix]
export const LEVELS: [string, Mix][] = [
  ["Trainee Assistant", [60, 35, 5]], ["Junior Assistant", [50, 40, 10]], ["Assistant", [40, 45, 15]], ["Senior Assistant", [30, 50, 20]],
  ["Junior Officer", [25, 50, 25]], ["Officer", [20, 50, 30]], ["Assistant Manager", [15, 45, 40]], ["Manager", [10, 45, 45]], ["Executive", [5, 40, 55]],
];

// code → [name, primary domains, secondary domains]
export const DEPTS: Record<string, [string, string[], string[]]> = {
  REM: ["Remittance", ["PSR", "TFI", "LCD"], ["CXR", "RSK", "BTD"]],
  BRM: ["Branch Management", ["BOM", "RCB", "CXR", "SMD"], ["CAM", "LCD", "HEC", "SLC"]],
  ORG: ["Organization Management", ["SLC", "HEC", "BOM"], ["DAB", "ESG", "RSK"]],
  CSH: ["Cash", ["BOM", "PSR", "CXR"], ["LCD", "RSK"]],
  CRD: ["Credit", ["CAM", "RSK", "LCD"], ["CIB", "RCB", "ESG", "DAB"]],
  OPS: ["Operations", ["BOM", "BTD", "LCD"], ["PSR", "RSK", "DAB"]],
  RMD: ["Risk Management", ["RSK", "LCD", "DAB"], ["CAM", "TGA", "ESG"]],
  CSD: ["Customer Service", ["CXR", "RCB", "SMD"], ["PSR", "BTD", "LCD"]],
  HRD: ["Human Resource", ["HEC", "SLC"], ["DAB", "LCD", "ESG"]],
};

// [name, departments (main first), key domains, min level, max level]
export type JobRole = [string, string[], string[], number, number];
export const JOB_ROLES: JobRole[] = [
  ["Teller / Cash Officer", ["CSH", "CSD", "BRM"], ["BOM", "PSR", "CXR", "LCD"], 1, 5],
  ["Customer Service Representative", ["CSD", "BRM"], ["CXR", "RCB", "PSR", "BTD"], 1, 5],
  ["Branch Operations Officer", ["BRM", "OPS"], ["BOM", "LCD", "PSR", "RSK"], 4, 7],
  ["Branch Manager", ["BRM"], ["BOM", "RCB", "CXR", "SMD", "CAM", "HEC", "SLC"], 7, 9],
  ["Relationship Manager – Retail", ["CSD", "BRM"], ["RCB", "CXR", "SMD", "CAM"], 4, 8],
  ["Relationship Manager – SME / Corporate", ["CRD", "BRM"], ["CIB", "CAM", "CXR", "SMD"], 5, 8],
  ["Credit Analyst / Credit Officer", ["CRD", "RMD"], ["CAM", "RSK", "LCD", "DAB"], 4, 8],
  ["Loan Operations & Documentation Officer", ["CRD", "OPS"], ["CAM", "LCD", "BOM"], 2, 7],
  ["Collections & Recovery Officer", ["CRD", "RMD"], ["CAM", "LCD", "CXR"], 3, 8],
  ["Treasury Dealer / FX Trader", ["ORG", "RMD"], ["TGA", "RSK", "BLR"], 5, 9],
  ["ALM & Liquidity Risk Analyst", ["RMD", "ORG"], ["TGA", "RSK", "DAB"], 5, 8],
  ["Investment / Portfolio Manager", ["ORG", "RMD"], ["TGA", "RSK", "DAB"], 6, 9],
  ["Trade Finance Officer", ["REM", "OPS"], ["TFI", "LCD", "PSR", "CIB"], 3, 8],
  ["Remittance & Payment Services Officer", ["REM", "CSD"], ["PSR", "TFI", "LCD", "CXR"], 2, 7],
  ["Digital Banking Product Manager", ["ORG", "OPS"], ["PIF", "BTD", "CXR", "SMD"], 6, 9],
  ["Fintech Partnerships / Open Banking Lead", ["ORG", "OPS"], ["PIF", "BTD", "LCD"], 7, 9],
  ["Core Banking System Administrator", ["OPS"], ["BTD", "BOM", "RSK"], 4, 8],
  ["IT Security & Cyber Risk Officer", ["RMD", "OPS"], ["BTD", "RSK", "LCD"], 5, 8],
  ["Data Analyst / BI & Reporting Specialist", ["ORG", "RMD"], ["DAB", "BTD"], 4, 8],
  ["Compliance & Internal Control Officer", ["RMD", "OPS"], ["LCD", "BLR", "RSK"], 4, 9],
  ["Internal Auditor", ["RMD"], ["LCD", "BLR", "RSK", "BOM"], 4, 9],
  ["Risk Manager / ERM Officer", ["RMD"], ["RSK", "BLR", "DAB", "ESG"], 6, 9],
  ["ESG & Sustainable Banking Officer", ["RMD", "CRD"], ["ESG", "RSK", "CAM"], 5, 8],
  ["HR / L&D / People & Culture Business Partner", ["HRD"], ["HEC", "SLC", "DAB"], 3, 9],
  ["Strategy & Transformation Officer", ["ORG"], ["SLC", "PIF", "DAB"], 6, 9],
];
export const rolesFor = (dept: string) => JOB_ROLES.filter(r => r[1].includes(dept));

/** Domains unusual for a level (PDF example: SLC at L1–L3). */
export const unusual = (d: string, level: number) => d === "SLC" && level > 0 && level <= 3;

export type Suggestion = { score: number; conf?: "High" | "Medium"; reason: string };
/** Seed score (version 1, no history yet: w_p = 1): primary 1.0, baseline 0.8, secondary 0.5, halved when unusual for the level.
 *  >= 0.6 pre-ticked, 0.35–0.6 suggested, below that unticked. level 0 / role null = generic test. */
export function suggest(dept: string, role: JobRole | null, level: number): Record<string, Suggestion> {
  const [dn, prim, sec] = DEPTS[dept];
  const out: Record<string, Suggestion> = {};
  for (const d of Object.keys(DOMAINS)) {
    let s = 0, reason = "";
    if (role?.[2].includes(d)) { s = 1; reason = `Core for ${role[0].split(" / ")[0]}`; }
    else if (prim.includes(d)) { s = 1; reason = `Core for ${dn}`; }
    else if (BASELINE.includes(d)) { s = .8; reason = "Baseline for every role"; }
    else if (sec.includes(d)) { s = .5; reason = `Often used in ${dn}`; }
    if (s && unusual(d, level)) { s /= 2; reason = `Unusual at L${level}`; }
    out[d] = { score: s, conf: s >= .9 ? "High" : s >= .6 ? "Medium" : undefined, reason };
  }
  return out;
}

/** Split n into parts by weights, rounding with the largest remainder so the parts always add up to n. */
export function split(n: number, w: number[]): number[] {
  const t = w.reduce((a, b) => a + b, 0);
  if (!t || n <= 0) return w.map(() => 0);
  const raw = w.map(x => n * x / t), out = raw.map(Math.floor);
  raw.map((x, i) => [x - out[i], i]).sort((a, b) => b[0] - a[0]).slice(0, n - out.reduce((a, b) => a + b, 0)).forEach(([, i]) => out[i]++);
  return out;
}
