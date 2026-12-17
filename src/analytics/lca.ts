// Learning Curve Analytics: BRD v0.1 (26 Nov 2026). Power law fitted to accuracy, Accuracy(N) = L − A × N^(−b),
// by log-log least squares (BRD 6.4), plus mock attempts for the prototype. Tested in lca.test.ts against the BRD's worked example.
import { EMPLOYEES, DOMAINS } from "./idp.ts";

export type Fit = { A: number; b: number; L: number; r2: number; r2log: number; n: number; zeroFilled: boolean };
export const MIN_POINTS = 5, LOW_CONF = 8, MIN_COHORT = 30, ZERO_FILL = 0.5;

/** BRD 6.4 steps 2-8. acc[i] is the accuracy % at opportunity N = i + 1. */
export function fit(acc: number[], L = 100): Fit {
  const n = acc.length, gap = acc.map(a => L - a), zeroFilled = gap.some(g => g <= 0);
  const x = acc.map((_, i) => Math.log(i + 1)), y = gap.map(g => Math.log(Math.max(g, ZERO_FILL)));
  const sx = x.reduce((s, v) => s + v, 0), sy = y.reduce((s, v) => s + v, 0), sxy = x.reduce((s, v, i) => s + v * y[i], 0), sxx = x.reduce((s, v) => s + v * v, 0);
  const m = (n * sxy - sx * sy) / (n * sxx - sx * sx), c = (sy - m * sx) / n;
  const b = -m, A = Math.exp(c);
  const r2of = (obs: number[], fitted: number[]) => { const mean = obs.reduce((s, v) => s + v, 0) / n; return 1 - obs.reduce((s, v, i) => s + (v - fitted[i]) ** 2, 0) / obs.reduce((s, v) => s + (v - mean) ** 2, 0); };
  return { A, b, L, n, zeroFilled, r2: r2of(acc, acc.map((_, i) => L - A * (i + 1) ** -b)), r2log: r2of(y, x.map(v => c + m * v)) };
}
export const at = (f: Fit, N: number) => Math.min(f.L, f.L - f.A * N ** -f.b);
/** Projection stops at 1.5 × observed opportunities and never exceeds L (FR-12). */
export const horizon = (n: number) => Math.floor(n * 1.5);
/** Share the gap shrinks by when practice doubles: 1 − 2^(−b). */
export const perDoubling = (b: number) => 1 - 2 ** -b;
export const LOW_R2 = 0.5; // to calibrate (BRD 10.1)
/** Confidence label: shown whenever points are few or the fit is loose (FR-06, BRD 10.1). */
export const confidence = (n: number, r2 = 1) => (n < MIN_POINTS ? "Not enough data" : n < LOW_CONF || r2 < LOW_R2 ? "Low confidence" : "");
/** Opportunities needed to reach target accuracy T: L − A·N^(−b) ≥ T. Null if never (T ≥ L or no learning). */
export const needed = (f: Fit, T: number) => (T >= f.L || f.b <= 0 ? null : Math.max(1, Math.ceil((f.A / (f.L - T)) ** (1 / f.b))));
/** Plateau: the next opportunity is projected to add less than 1 point. */
export const plateau = (f: Fit, n: number, min = 1) => at(f, n + 1) - at(f, n) < min;

/** Cohort curve from mean accuracy at each N, only where at least MIN_COHORT learners contribute (FR-07). */
export function cohort(series: number[][], min = MIN_COHORT) {
  const means: { N: number; mean: number; k: number }[] = [];
  for (let i = 0; ; i++) { const v = series.filter(s => s.length > i).map(s => s[i]); if (v.length < min) break; means.push({ N: i + 1, mean: v.reduce((a, b) => a + b, 0) / v.length, k: v.length }); }
  return { means, fit: means.length >= MIN_POINTS ? fit(means.map(m => m.mean)) : null };
}
export const MARGIN = 10; // points below the cohort curve that count as behind (BRD 10.1, to calibrate)
/** Early support flag: the last two opportunities both sit more than MARGIN below the cohort's fitted curve. */
export const behind = (acc: number[], c: Fit | null) => !!c && acc.length >= 2 && [acc.length - 1, acc.length].every(N => acc[N - 1] < at(c, N) - MARGIN);
/** Learning-rate band relative to the cohort: bottom 20% slow, top 20% fast. */
export function band(b: number, all: number[]) { const below = all.filter(v => v < b).length / all.length; return below < 0.2 ? "Slow" : below >= 0.8 ? "Fast" : "Typical"; }

// ======================= mock attempts =======================
export type Attempt = { N: number; acc: number; on: string; gapDays: number; reused: boolean };
export type Series = { learnerId: number; family: string; attempts: Attempt[] };
/** Skill families with question banks (one per domain) in the mock: the core domains plus three shared by several departments. */
export const FAMILIES = [0, 1, 18, 3, 12, 2].map(i => DOMAINS[i]);
const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

function mock(): Series[] {
  const r = rng(211), out: Series[] = [], today = new Date();
  for (const e of EMPLOYEES) for (const [k, family] of FAMILIES.entries()) {
    if (e.have[family] === undefined || r() < 0.1) continue; // only after the baseline assessment
    const ease = [1, 0.85, 1.1, 0.9, 1.15, 1][k], A = (35 + r() * 35), b = (0.15 + r() * 0.55) * ease, n = 3 + Math.floor(r() * 10);
    let on = addDays(today, -n * 21 - Math.floor(r() * 60));
    const attempts: Attempt[] = [];
    for (let N = 1; N <= n; N++) {
      const gapDays = N === 1 ? 0 : r() < 0.12 ? 45 + Math.floor(r() * 40) : 5 + Math.floor(r() * 20);
      on = addDays(on, gapDays);
      const forget = gapDays > 40 ? 6 + r() * 6 : 0; // a long break shows as a dip
      const acc = Math.max(5, Math.min(100, Math.round(100 - A * N ** -b + (r() - 0.5) * 9 - forget)));
      attempts.push({ N, acc, on: on.toISOString().slice(0, 10), gapDays, reused: N > 1 && r() < 0.08 });
    }
    out.push({ learnerId: e.id, family, attempts });
  }
  return out;
}
export const SERIES = mock();
export const LONG_GAP = 30; // days; a drop after a break this long is highlighted (FR-11)
