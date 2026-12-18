// Onboarding (Learner, before day one). BRD: pdf assets/onboarding simulation brief.pdf; run doc: redesign/onboarding/onboarding.md.
// The BRD storyboard as one living world: an isometric glass-and-white Gyaneshwor, edge to edge, that the camera flies
// through chapter by chapter (city map, the landmark road, the tower, parking, the lift, the 2nd floor). Text floats over
// it on glass cards; narration runs as subtitles (voice-over files plug into CONFIG's VOICE). Dark + dot-matrix always
// means "a fact to remember" (plates, the day-one card, the dock's chapter number). The dark dock bottom-right drives it.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import * as O from "./analytics/onboard";
import type { ChapterId, Lang, Mode, Progress } from "./analytics/onboard";
import { Arrow, Icon, Overlay, toast, Txt, useAsync } from "./ui";
import { burst } from "./burst";
import * as sfx from "./sfx";

const { CONFIG: C, CHAPTERS, FINALE, PARK } = O;
const dayShort = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short" }).replace(",", "").toUpperCase();
const hhmm = (t: string) => t.replace(/\s?[AP]M$/, "").padStart(5, "0"); // "9:45 AM" → "09:45"
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ======================= dot-matrix (5×7) =======================
const GLYPH: Record<string, string> = {
  "0": "0e11131519110e", "1": "040c040404040e", "2": "0e11010204081f", "3": "1f02040201110e", "4": "02060a121f0202", "5": "1f101e0101110e",
  "6": "0608101e11110e", "7": "1f010204080808", "8": "0e11110e11110e", "9": "0e11110f01020c", ":": "000c0c000c0c00", ".": "00000000000c0c",
  "-": "0000001f000000", " ": "00000000000000", A: "0e11111f111111", B: "1e11111e11111e", C: "0e11101010110e", D: "1c12111111121c",
  E: "1f10101e10101f", F: "1f10101e101010", G: "0e11101711110f", H: "1111111f111111", I: "0e04040404040e", J: "0702020202120c",
  K: "11121418141211", L: "1010101010101f", M: "111b1515111111", N: "11111915131111", O: "0e11111111110e", P: "1e11111e101010",
  R: "1e11111e141211", S: "0f10100e01011e", T: "1f040404040404", U: "1111111111110e", V: "11111111110a04", W: "1111111515150a",
  Y: "11110a04040404",
};
/** A fact in dot-matrix. p = dot pitch in px; unlit dots show faintly, like an LED panel. */
function Dots({ text, p = 4 }: { text: string; p?: number }) {
  const ch = [...text.toUpperCase()], w = ch.length * 6 - 1, on: ReactNode[] = [], off: ReactNode[] = [];
  ch.forEach((c, i) => {
    const g = GLYPH[c] ?? GLYPH[" "];
    for (let r = 0; r < 7; r++) {
      const row = parseInt(g.slice(r * 2, r * 2 + 2), 16);
      for (let k = 0; k < 5; k++) (row >> (4 - k) & 1 ? on : off).push(<circle key={`${i}.${r}.${k}`} cx={(i * 6 + k + .5) * p} cy={(r + .5) * p} r={p * .36} style={{ ["--d" as string]: i * 6 + k }} />);
    }
  });
  return <svg className="ob-dots" width={w * p} height={7 * p} viewBox={`0 0 ${w * p} ${7 * p}`} role="img" aria-label={text}><g className="off">{off}</g><g className="on">{on}</g></svg>;
}
const fit = (t: string, w = 300, max = 6) => Math.min(max, w / ([...t].length * 6 - 1));

// ======================= the world: isometric, x east, y up, z south =======================
// ponytail: not to scale. Landmark bearings follow OpenStreetMap (embassy SE, temple ENE, ground N of the tower);
// ramp, lane and floor count to confirm with the building photos.
type V = [number, number, number];
const CX = .866, CY = .5;
const P = (x: number, y: number, z: number): [number, number] => [(x - z) * CX, (x + z) * CY - y];
const r1 = (n: number) => Math.round(n * 10) / 10;
const pts = (...v: V[]) => v.map(q => P(...q).map(r1).join(",")).join(" ");
const topF = (x0: number, x1: number, y: number, z0: number, z1: number) => pts([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
const frontF = (x0: number, x1: number, y0: number, y1: number, z: number) => pts([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]); // faces +z (lit)
const sideF = (x: number, y0: number, y1: number, z0: number, z1: number) => pts([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]); // faces +x (shade)
const line = (...v: V[]) => v.map(q => P(...q).map(r1).join(",")).join(" ");
/** Plan (x, z) drawn flat on the ground at height y; front face (x, -y) at z; side face (-z, -y) at x. */
const GM = (y = 0) => `matrix(${CX} ${CY} ${-CX} ${CY} 0 ${-y})`;
const FM = (z: number) => `matrix(${CX} ${CY} 0 1 ${r1(-z * CX)} ${r1(z * CY)})`;
const SM = (x: number) => `matrix(${CX} ${-CY} 0 1 ${r1(x * CX)} ${r1(x * CY)})`;
const Box = ({ b: [x0, y0, z0, x1, y1, z1], c }: { b: number[]; c?: string }) =>
  <g className={c}><polygon className="t" points={topF(x0, x1, y1, z0, z1)} /><polygon className="l" points={frontF(x0, x1, y0, y1, z1)} /><polygon className="r" points={sideF(x1, y0, y1, z0, z1)} /></g>;

/** A rounded slab (plinths, roofs): side = hull of the top and bottom outlines, then the top. */
function rrect(x0: number, z0: number, x1: number, z1: number, r: number, n = 5) {
  const out: [number, number][] = [];
  ([[x1 - r, z0 + r, -90], [x1 - r, z1 - r, 0], [x0 + r, z1 - r, 90], [x0 + r, z0 + r, 180]] as const).forEach(([cx, cz, a0]) => {
    for (let i = 0; i <= n; i++) { const a = (a0 + 90 * i / n) * Math.PI / 180; out.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); }
  });
  return out;
}
function hull(p: [number, number][]) {
  const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [], up: [number, number][] = [];
  for (const q of s) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of s.reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}
const Slab = ({ x0, z0, x1, z1, r, y0, y1, c }: { x0: number; z0: number; x1: number; z1: number; r: number; y0: number; y1: number; c: string }) => {
  const plan = rrect(x0, z0, x1, z1, r), t = plan.map(([x, z]) => P(x, y1, z)), b = plan.map(([x, z]) => P(x, y0, z));
  const j = (q: [number, number][]) => q.map(v => v.map(r1).join(",")).join(" ");
  return <g className={c}><polygon className="s" points={j(hull([...t, ...b]))} /><polygon className="t" points={j(t)} /></g>;
};
/** Glossy sphere tree on a short stem, with its contact shadow. */
const Tree = ({ x, z, r = 9, y = 0 }: { x: number; z: number; r?: number; y?: number }) => { const [X, Y] = P(x, y, z);
  return <g className="ob-tree"><ellipse className="sh" cx={X} cy={Y} rx={r * 1.2} ry={r * .55} /><line x1={X} y1={Y} x2={X} y2={Y - r * .9} /><circle cx={X} cy={Y - r * 1.6} r={r} /></g>; };
const Person = ({ at: [x, y, z], c, sit }: { at: V; c: string; sit?: boolean }) => { const [X, Y] = P(x, y, z), h = sit ? 9 : 14;
  return <g className={`ob-person ${c}`} transform={`translate(${r1(X)} ${r1(Y)})`}><ellipse className="sh" rx={5} ry={2} /><rect className="bd" x={-4} y={-h - 2} width={8} height={h} rx={4} /><circle className="hd" cy={-h - 6} r={3.6} /><path className="hr" d={`M-3.6 ${-h - 6.4}a3.6 3.6 0 0 1 7.2 0z`} />{c === "recept" && <path className="arm" d={`M3 ${-h + 1}l5-7`} />}</g>; };
const Car = ({ x, z, y = 0, c = "" }: { x: number; z: number; y?: number; c?: string }) =>
  <g className={`ob-car ${c}`}><Box b={[x, y, z, x + 24, y + 6, z + 11]} c="body" /><Box b={[x + 6, y + 6, z + 1.5, x + 17, y + 10, z + 9.5]} c="cab" /></g>;
const Scooter = ({ x, z, c = "" }: { x: number; z: number; c?: string }) => { const [X, Y] = P(x, BASE, z);
  return <g className={`ob-scoot ${c}`} transform={`translate(${r1(X)} ${r1(Y)})`}><circle cx={-6} cy={-3} r={3} /><circle cx={7} cy={-3} r={3} /><path d="M-6-3-2-10h7l4 7M5-10l-1-5h-3" /></g>; };

// ----- geometry -----
const LV = [0, 44, 76, 108, 140], TOP = 172, BASE = -20;
const T = { x0: -60, x1: 60, z0: -80, z1: 0 };
const L2 = LV[C.floor];
const CORE = { x0: 16, x1: 34, z0: -54, z1: -34 };
const SITE = { x0: -100, x1: 150, z0: -216, z1: 30 };
const ROAD = { z0: 30, z1: 76 };
const LANE = { x0: 88, x1: 120 };
const RAMP = { x0: 64, x1: 84, z0: -40, z1: 18 }; // drop < run / 2, or the slope turns its back on the camera
const LOT = { x0: -40, x1: 150, z0: -212, z1: -128 };
const EMB = { x0: 150, x1: 330, z0: 100, z1: 250 }; // German Embassy compound (SE)
const TEM = { x: 560, z: -110 }; // Gyaneshwor Mahadev temple (ENE)
const FLD = { x0: 30, x1: 300, z0: -690, z1: -520 }; // Sano Gaucharan ground (N)
const RING = { x: -3000, z: -500, rx: 4800, rz: 4000 }; // Ring Road, seen from the city
const STREETS_X = [-680, -330, 400, 800, 1200], STREETS_Z = [-400, 340, -860, 780];
const KEEP: number[][] = [[SITE.x0 - 40, SITE.z0 - 40, SITE.x1 + 40, SITE.z1], [EMB.x0 - 30, EMB.z0 - 20, EMB.x1 + 30, EMB.z1 + 30],
  [TEM.x - 80, TEM.z - 80, TEM.x + 80, TEM.z + 80], [FLD.x0 - 40, FLD.z0 - 40, FLD.x1 + 40, FLD.z1 + 40], [-99999, ROAD.z0 - 14, 99999, ROAD.z1 + 14]];

/** Neighbourhood blocks, seeded so they never move: white, every sixth one glass. Fade with distance. */
const BLOCKS = (() => {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const out: { b: number[]; g: boolean; o: number; d: number }[] = [];
  for (let gx = -1500; gx < 1700; gx += 140) for (let gz = -1350; gz < 1200; gz += 140) {
    const w = 46 + rnd() * 44, dp = 46 + rnd() * 44, x0 = gx + rnd() * 30, z0 = gz + rnd() * 30, x1 = x0 + w, z1 = z0 + dp, skip = rnd() < .22;
    if (skip || KEEP.some(([a, b, c, d]) => x1 > a && x0 < c && z1 > b && z0 < d)) continue;
    if (STREETS_X.some(s => x1 > s - 20 && x0 < s + 20) || STREETS_Z.some(s => z1 > s - 20 && z0 < s + 20)) continue;
    const dist = Math.hypot((x0 + x1) / 2 - 150, (z0 + z1) / 2 + 80);
    out.push({ b: [x0, 0, z0, x1, 12 + rnd() * (dist < 500 ? 36 : 56), z1], g: rnd() < .3, o: Math.max(.28, Math.min(1, 1.25 - dist / 1300)), d: x1 + z1 });
  }
  return out;
})();

const Defs = () => <defs>
  <pattern id="og-grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#fff" strokeWidth=".9" /></pattern>
  <pattern id="og-city" width="90" height="90" patternUnits="userSpaceOnUse"><rect x="8" y="10" width="40" height="30" rx="6" fill="#d8e2f3" /><rect x="52" y="50" width="30" height="32" rx="6" fill="#dce5f5" /></pattern>
  <linearGradient id="og-glass-f" x1="0" x2=".25" y1="0" y2="1"><stop offset="0" stopColor="#c9dcff" stopOpacity=".8" /><stop offset=".45" stopColor="#7fa6ff" stopOpacity=".66" /><stop offset=".85" stopColor="#5b8cff" stopOpacity=".7" /><stop offset="1" stopColor="#4fd2ff" stopOpacity=".85" /></linearGradient>
  <linearGradient id="og-glass-r" x1="0" x2=".3" y1="0" y2="1"><stop offset="0" stopColor="#7d9df7" stopOpacity=".8" /><stop offset=".6" stopColor="#3f66e8" stopOpacity=".74" /><stop offset=".9" stopColor="#2f55dc" stopOpacity=".78" /><stop offset="1" stopColor="#38b6ff" stopOpacity=".9" /></linearGradient>
  <linearGradient id="og-refl" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#fff" stopOpacity=".45" /><stop offset=".18" stopColor="#fff" stopOpacity=".05" /><stop offset=".55" stopColor="#fff" stopOpacity="0" /><stop offset=".62" stopColor="#fff" stopOpacity=".28" /><stop offset=".7" stopColor="#fff" stopOpacity="0" /></linearGradient>
  <radialGradient id="og-pool"><stop offset="0" stopColor="#4fb8ff" stopOpacity=".38" /><stop offset=".6" stopColor="#7cc8ff" stopOpacity=".12" /><stop offset="1" stopColor="#7cc8ff" stopOpacity="0" /></radialGradient>
  <linearGradient id="og-sheen" x1="0" x2="1" y1="0" y2=".6"><stop offset=".28" stopColor="#fff" stopOpacity="0" /><stop offset=".36" stopColor="#fff" stopOpacity=".5" /><stop offset=".42" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".22" /><stop offset=".54" stopColor="#fff" stopOpacity="0" />
    </linearGradient>
  <linearGradient id="og-white-s" x1="0" x2="1"><stop offset="0" stopColor="#f3f6fd" /><stop offset=".5" stopColor="#e4eaf7" /><stop offset="1" stopColor="#cfd9ee" /></linearGradient>
  <linearGradient id="og-mint" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#d9f5ec" /><stop offset="1" stopColor="#b6e8d8" /></linearGradient>
  <linearGradient id="og-gold" x1="0" x2="1"><stop offset="0" stopColor="#ffe08a" /><stop offset="1" stopColor="#d9a531" /></linearGradient>
  <radialGradient id="og-shadow"><stop offset="0" stopColor="#3654b8" stopOpacity=".2" /><stop offset="1" stopColor="#3654b8" stopOpacity="0" /></radialGradient>
  <radialGradient id="og-ball" cx=".35" cy=".3" r=".75"><stop offset="0" stopColor="#fff" /><stop offset=".55" stopColor="#d4f1e7" /><stop offset="1" stopColor="#8fd3bd" /></radialGradient>
  <clipPath id="og-hole"><polygon points={topF(RAMP.x0, RAMP.x1, 3, RAMP.z0, RAMP.z1)} /></clipPath>
</defs>;

/** A glowing line: wide soft halo, bright core (screen-px widths, so it glows the same at every zoom). */
const Glow = ({ d, c = "" }: { d: string; c?: string }) => <g className={`ob-glow ${c}`}><polyline className="h" points={d} /><polyline className="k" points={d} /></g>;

function City() { // the far view: Ring Road, the Bagmati, the city's grain
  const ring = Array.from({ length: 73 }, (_, i) => { const a = i / 72 * Math.PI * 2; return [RING.x + RING.rx * Math.cos(a), 0, RING.z + RING.rz * Math.sin(a)] as V; });
  const river: V[] = [[3800, 0, -5600], [2700, 0, -2900], [2150, 0, -800], [1700, 0, 900], [600, 0, 2300], [-1600, 0, 3300], [-4200, 0, 3700], [-9000, 0, 4300]];
  return <g className="ob-city">
    <ellipse className="grain" cx={RING.x} cy={RING.z} rx={RING.rx} ry={RING.rz} transform={GM()} />
    <polyline className="river" points={line(...river)} />
    <Glow d={line(...ring)} c="ring" />
  </g>;
}
function Streets() {
  return <g className="ob-streets" transform={GM()}>
    {STREETS_X.map(x => <rect key={x} x={x - 13} y={-3000} width={26} height={6000} />)}
    {STREETS_Z.map(z => <rect key={z} x={-6000} y={z - 13} width={12000} height={26} />)}
  </g>;
}
function MainRoad() { // Gyaneshwor Marg: the glossy approach road, glowing edges, a centre dash
  return <g className="ob-road">
    <rect className="surf" x={-5000} y={ROAD.z0} width={10000} height={ROAD.z1 - ROAD.z0} transform={GM()} />
    <polyline className="dash" points={line([-5000, 0, (ROAD.z0 + ROAD.z1) / 2], [5000, 0, (ROAD.z0 + ROAD.z1) / 2])} />
    <Glow d={line([-5000, 0, ROAD.z0], [5000, 0, ROAD.z0])} c="edge" /><Glow d={line([-5000, 0, ROAD.z1], [5000, 0, ROAD.z1])} c="edge" />
    <polyline className="flow" points={line([-3000, 0, ROAD.z0 + 1], [3000, 0, ROAD.z0 + 1])} />
  </g>;
}
function Field() { // Sano Gaucharan football ground
  const { x0, x1, z0, z1 } = FLD, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  return <g className="ob-field lm">
    <rect className="turf" x={x0} y={z0} width={x1 - x0} height={z1 - z0} rx={10} transform={GM()} />
    <g className="lines" transform={GM(.2)}><rect x={x0 + 10} y={z0 + 10} width={x1 - x0 - 20} height={z1 - z0 - 20} /><line x1={mx} y1={z0 + 10} x2={mx} y2={z1 - 10} /><circle cx={mx} cy={mz} r={20} />
      <rect x={x0 + 10} y={mz - 30} width={30} height={60} /><rect x={x1 - 40} y={mz - 30} width={30} height={60} /></g>
    {[x0 + 10, x1 - 10].map(x => <polyline key={x} className="goal" points={line([x, 0, mz - 9], [x, 7, mz - 9], [x, 7, mz + 9], [x, 0, mz + 9])} />)}
    <Glow d={line([x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1], [x0, 0, z0])} c="soft" />
  </g>;
}
function Embassy() { // German Embassy: walled compound, lawn, a white block with glass ribbons
  const { x0, x1, z0, z1 } = EMB, b = [190, 2.5, 130, 300, 52, 200];
  return <g className="ob-emb lm">
    <Slab x0={x0} z0={z0} x1={x1} z1={z1} r={14} y0={0} y1={2.5} c="ob-slab" />
    <rect className="lawn" x={x0 + 8} y={z0 + 8} width={x1 - x0 - 16} height={z1 - z0 - 16} rx={8} transform={GM(2.6)} />
    <Box b={[x0, 0, z0, x1, 9, z0 + 4]} c="wall" /><Box b={[x0, 0, z0, x0 + 4, 9, z1]} c="wall" />
    <Tree x={x0 + 22} z={z0 + 22} y={2.5} /><Tree x={x1 - 22} z={z0 + 22} y={2.5} />
    <Box b={b} c="bldg" />
    {[12, 26, 40].map(y => <g key={y}><rect className="rib" x={b[0] + 6} y={-y - 7} width={b[3] - b[0] - 12} height={7} transform={FM(b[5])} /><rect className="rib r" x={-b[5] + 5} y={-y - 7} width={b[5] - b[2] - 10} height={7} transform={SM(b[3])} /></g>)}
    <Slab x0={b[0] - 3} z0={b[2] - 3} x1={b[3] + 3} z1={b[5] + 3} r={4} y0={52} y1={55} c="ob-slab" />
    <Tree x={x0 + 24} z={z1 - 22} y={2.5} /><Tree x={x1 - 22} z={z1 - 26} y={2.5} r={11} /><Tree x={245} z={228} y={2.5} r={7} />
    <Box b={[x1 - 4, 0, z0, x1, 9, z1]} c="wall" /><Box b={[x0, 0, z1 - 4, 222, 9, z1]} c="wall" /><Box b={[258, 0, z1 - 4, x1, 9, z1]} c="wall" />
  </g>;
}
function Temple() { // Gyaneshwor Mahadev: stepped plinth, three tiered roofs, a gold pinnacle
  const { x, z } = TEM;
  const roof = (a: number, b: number, y: number, h: number) => <g className="roof">
    <polygon className="l" points={pts([x - a, y, z + a], [x + a, y, z + a], [x + b, y + h, z + b], [x - b, y + h, z + b])} />
    <polygon className="r" points={pts([x + a, y, z + a], [x + a, y, z - a], [x + b, y + h, z - b], [x + b, y + h, z + b])} />
    <polyline className="eave" points={line([x - a, y, z + a], [x + a, y, z + a], [x + a, y, z - a])} /></g>;
  return <g className="ob-temple lm">
    <Box b={[x - 44, 0, z - 44, x + 44, 4, z + 44]} c="step" /><Box b={[x - 36, 4, z - 36, x + 36, 8, z + 36]} c="step" /><Box b={[x - 28, 8, z - 28, x + 28, 12, z + 28]} c="step" />
    <Box b={[x - 16, 12, z - 16, x + 16, 34, z + 16]} c="cella" /><rect className="door" x={x - 5} y={-30} width={10} height={18} rx={2} transform={FM(z + 16)} />
    {roof(27, 9, 34, 11)}<Box b={[x - 11, 45, z - 11, x + 11, 53, z + 11]} c="cella" />{roof(20, 6, 53, 9)}
    <Box b={[x - 7, 62, z - 7, x + 7, 67, z + 7]} c="cella" />{roof(13, 1.5, 67, 9)}
    <polygon className="gold" points={pts([x - 2, 76, z + 2], [x + 2, 76, z + 2], [x, 88, z])} /><circle className="gold" cx={P(x, 79, z)[0]} cy={P(x, 79, z)[1]} r={2.6} />
    <Tree x={x - 62} z={z + 40} r={8} /><Tree x={x + 58} z={z - 30} r={10} />
  </g>;
}
function Basement() { // seen x-ray style when the bike route goes down: glass box, bays, scooters, the core
  return <g className="ob-bsm">
    <polygon className="fl" points={topF(T.x0, RAMP.x1, BASE, T.z0, T.z1)} />
    <polygon className="wb" points={frontF(T.x0, RAMP.x1, BASE, 0, T.z0)} /><polygon className="wb" points={sideF(T.x0, BASE, 0, T.z0, T.z1)} />
    {[16, 30, 44, 58].map(x => <polyline key={x} className="bay" points={line([x, BASE + .2, -24], [x, BASE + .2, -4])} />)}
    {[23, 37, 51].map((x, i) => <Scooter key={x} x={x} z={-12} c={i === 2 ? "mine" : ""} />)}
    <Box b={[CORE.x0, BASE, CORE.z0, CORE.x1, 0, CORE.z1]} c="core" />
    <polygon className="gf" points={frontF(T.x0, RAMP.x1, BASE, 0, T.z1)} /><polygon className="gr" points={sideF(RAMP.x1, BASE, 0, T.z0, T.z1)} />
    <Glow d={line([T.x0, 0, T.z1], [RAMP.x1, 0, T.z1], [RAMP.x1, 0, T.z0])} /><polyline className="edge" points={line([T.x0, BASE, T.z1], [RAMP.x1, BASE, T.z1], [RAMP.x1, BASE, T.z0])} />
  </g>;
}
function Floor({ k }: { k: number }) {
  const y0 = LV[k], y1 = k < LV.length - 1 ? LV[k + 1] : TOP, hum = k === C.floor;
  return <g className={`lv lv${k}`}>
    <polygon className="gb" points={frontF(T.x0, T.x1, y0, y1, T.z0)} /><polygon className="gb" points={sideF(T.x0, y0, y1, T.z0, T.z1)} />
    <polygon className="fl" points={topF(T.x0, T.x1, y0 + .4, T.z0, T.z1)} />
    {/* lift core and stairs, every floor */}
    <Box b={[CORE.x0, y0, CORE.z0, CORE.x1, y1, CORE.z1]} c="core" />
    <rect className="ldoor" x={CORE.x0 + 3} y={-y0 - 22} width={CORE.x1 - CORE.x0 - 6} height={22} rx={1} transform={FM(CORE.z1)} />
    <polyline className="strip" points={line([CORE.x1 - 2, y0 + 2, CORE.z1], [CORE.x1 - 2, y1 - 2, CORE.z1])} />
    <polyline className="stairs" points={line(...Array.from({ length: 7 }, (_, i) => [36 + i * 3, y0 + i * ((y1 - y0) / 6), CORE.z1 - 4] as V))} />
    {k === 0 && <g className="lobby"><Box b={[-44, 0, -60, -16, 6, -50]} c="bench" /><Tree x={-50} z={-14} r={6} y={.4} /><Tree x={50} z={-14} r={5} y={.4} /></g>}
    {hum && <g className="he">
      {/* team at work, back left */}
      {[-56, -34].map(x => <g key={x}><Box b={[x, y0, -76, x + 18, y0 + 8, -64]} c="desk" /><polygon className="screen" points={frontF(x + 4, x + 14, y0 + 8, y0 + 15, -71)} /><Person at={[x + 9, y0, -58]} c="team" sit /></g>)}
      <Box b={[-12, y0, -76, 6, y0 + 8, -64]} c="desk" /><polygon className="screen" points={frontF(-8, 2, y0 + 8, y0 + 15, -71)} /><Person at={[-3, y0, -58]} c="team b" sit />
      {/* reception and the people you meet */}
      <Person at={[-17, y0, -38]} c="recept" />
      <Box b={[-32, y0, -32, -2, y0 + 10, -22]} c="counter" /><polyline className="cedge" points={line([-32, y0 + 10, -22], [-2, y0 + 10, -22], [-2, y0 + 10, -32])} />
      <Person at={[-42, y0, -14]} c="abhi" />
      {/* HumanEdge glass partition by the lift, logo on the glass */}
      <polygon className="part" points={sideF(12, y0, y1 - 2, -78, -34)} /><polygon className="part" points={sideF(12, y0, y1 - 2, -18, -4)} />
      <g transform={SM(12)}><rect className="logo-m" x={44} y={-y0 - 22} width={7} height={8} rx={1.4} /><text className="logo-t" x={54} y={-y0 - 16}>human edge</text></g>
    </g>}
    <polygon className="gf" points={frontF(T.x0, T.x1, y0, y1, T.z1)} />
    {k > 0 && [-40, -20, 0, 20, 40].map(x => <polyline key={x} className="mul" points={line([x, y0, T.z1], [x, y1, T.z1])} />)}
    <polygon className="gr" points={sideF(T.x1, y0, y1, T.z0, T.z1)} />
    {[-60, -40, -20].map(z => <polyline key={z} className="mul" points={line([T.x1, y0, z], [T.x1, y1, z])} />)}
    <polygon className="refl" points={frontF(T.x0, T.x1, y0, y1, T.z1)} /><polygon className="sheen" points={frontF(T.x0, T.x1, y0, y1, T.z1)} /><polygon className="sheen" points={sideF(T.x1, y0, y1, T.z0, T.z1)} />
    {k === 0 && <g className="entry"><polygon className="doors" points={frontF(-14, 14, 0, 28, T.z1)} /><polyline className="mul" points={line([0, 0, T.z1], [0, 28, T.z1])} />
      {/* the sign sits in its own band: above the canopy (y 33), below the floor band (y 41) */}
      <rect className="sign" x={-40} y={-39.8} width={80} height={6.4} rx={1.4} transform={FM(T.z1 + .3)} /><text className="sign-t" x={0} y={-34.9} transform={FM(T.z1 + .4)}>{C.building.toUpperCase()}</text></g>}
    <Box b={[T.x0 - 2, y1 - 3, T.z0 - 2, T.x1 + 2, y1, T.z1 + 2]} c="band" />
    <polyline className="bandglow" points={line([T.x0 - 2, y1 - 3, T.z1 + 2], [T.x1 + 2, y1 - 3, T.z1 + 2], [T.x1 + 2, y1 - 3, T.z0 - 2])} />
  </g>;
}
function Site() { // the plot: plinth, side lane, rear car park, ramp, the tower
  return <g className="ob-site">
    <Basement />
    <Slab x0={SITE.x0} z0={SITE.z0} x1={SITE.x1} z1={SITE.z1} r={22} y0={0} y1={3} c="ob-slab plinth" />
    <rect className="lane" x={LANE.x0} y={LOT.z1} width={LANE.x1 - LANE.x0} height={SITE.z1 - LOT.z1} transform={GM(3.05)} />
    <g className="lot"><rect className="surf" x={LOT.x0} y={LOT.z0} width={LOT.x1 - LOT.x0} height={LOT.z1 - LOT.z0} rx={8} transform={GM(3.05)} />
      {[-20, 10, 40, 70, 100, 130].map(x => <polyline key={x} className="bay" points={line([x, 3.1, LOT.z0 + 4], [x, 3.1, LOT.z0 + 30])} />)}
      <text className="p" x={60} y={-166} transform={GM(3.1)}>P</text>
      <Car x={-14} z={LOT.z0 + 8} y={3} /><Car x={16} z={LOT.z0 + 8} y={3} /><Car x={46} z={LOT.z0 + 8} y={3} c="mine" /><Car x={106} z={LOT.z0 + 8} y={3} /></g>
    <g className="ramp" clipPath="url(#og-hole)"><polygon className="pit" points={topF(RAMP.x0, RAMP.x1, 3, RAMP.z0, RAMP.z1)} />
      <polygon className="wall" points={sideF(RAMP.x0, BASE, 3, RAMP.z0, RAMP.z1)} />
      <polygon className="slope" points={pts([RAMP.x0, 3, RAMP.z1], [RAMP.x1, 3, RAMP.z1], [RAMP.x1, BASE, RAMP.z0], [RAMP.x0, BASE, RAMP.z0])} /></g>
    <polyline className="rail" points={line([RAMP.x0, 3, RAMP.z1], [RAMP.x0, 3, RAMP.z0], [RAMP.x1, 3, RAMP.z0], [RAMP.x1, 3, RAMP.z1])} />
    <g className="rings" transform={GM(3.2)}>{[150, 195, 240].map((r, i) => <circle key={r} cx={0} cy={-40} r={r} style={{ ["--i" as string]: i }} />)}</g>
    <ellipse className="ob-shade" cx={20} cy={-30} rx={110} ry={80} transform={GM(3.1)} fill="url(#og-shadow)" />
    <ellipse className="ob-pool" cx={10} cy={-20} rx={120} ry={95} transform={GM(3.15)} fill="url(#og-pool)" />
    {LV.map((_, k) => <Floor key={k} k={k} />)}
    <Box b={[-22, 30, 0, 22, 33, 14]} c="canopy" />
    <Slab x0={T.x0 - 3} z0={T.z0 - 3} x1={T.x1 + 3} z1={T.z1 + 3} r={6} y0={TOP} y1={TOP + 5} c="ob-slab roof" />
    <Box b={[-30, TOP + 5, -60, 0, TOP + 14, -36]} c="plant" /><polyline className="roofglow" points={line([T.x0 - 3, TOP + 5, T.z1 + 3], [T.x1 + 3, TOP + 5, T.z1 + 3], [T.x1 + 3, TOP + 5, T.z0 - 3])} />
    <Tree x={-86} z={18} y={3} r={8} /><Tree x={138} z={16} y={3} r={9} />
  </g>;
}
/** The whole static world (memoised: the stage and every lens share it through <use>). State shows via data-* on its parent. */
const World = memo(function World() {
  const north = BLOCKS.filter(b => b.b[5] < ROAD.z0), south = BLOCKS.filter(b => b.b[2] > ROAD.z1);
  const blk = (list: typeof BLOCKS) => list.sort((a, b) => a.d - b.d).map(({ b, g, o }, i) => <g key={i} style={{ opacity: o }}><Box b={b} c={`blk${g ? " g" : ""}`} />
    {!g && b[4] > 26 && <g className="rib"><polygon className="l" points={frontF(b[0] + 4, b[3] - 4, b[4] - 13, b[4] - 6, b[5])} /><polygon className="r" points={sideF(b[3], b[4] - 13, b[4] - 6, b[2] + 4, b[5] - 4)} /></g>}</g>);
  const roadTrees = [-420, -300, -180, 360, 480, 620, 760].map(x => <Tree key={x} x={x} z={ROAD.z1 + 12} r={8} />);
  return <g className="ob-world">
    <rect className="ob-ground" x={-14000} y={-12000} width={28000} height={24000} transform={GM()} />
    <rect className="ob-gridl" x={-3000} y={-3000} width={6000} height={6000} transform={GM()} fill="url(#og-grid)" />
    <City /><Streets /><MainRoad /><Field />
    {blk(north.filter(b => b.d < -260))}<Temple />{blk(north.filter(b => b.d >= -260))}
    <Site />
    <g className="ob-traffic">{[0, 1, 2].map(i => <g key={i} style={{ animationDelay: `${-i * 9}s` }} className={`tr tr${i}`}><Car x={0} z={i === 1 ? 56 : 36} c={i === 1 ? "w" : "w2"} /></g>)}</g>
    <g className="ob-drive" id="ob-drive"><Car x={-12} z={33} c="mine" /><g transform={`translate(${P(0, 12, 38).map(r1).join(" ")})`}><YouMark /></g></g>
    {roadTrees}<Embassy />{blk(south)}
  </g>;
});

// ======================= chapters: camera, plates, hotspots =======================
type Shot = { at: V; w: number; dur?: number; hold?: number; drive?: boolean };
const SPOT: Record<string, { at: V; t: [string, string] }> = {
  entrance: { at: [0, 14, 4], t: ["Main entrance", `Under the canopy, below the ${C.building} sign.`] },
  "park-car": { at: [104, 4, LOT.z1 + 6], t: PARK.car.spot }, "park-bike": { at: [74, 4, RAMP.z1 - 4], t: PARK.bike.spot }, "park-public": { at: [0, 2, ROAD.z0 + 6], t: PARK.public.spot },
  lift: { at: [25, 14, CORE.z1], t: ["Lift and stairs", `Both go up to the ${O.FLOOR}.`] },
  door: { at: [12, L2 + 14, -26], t: [`HumanEdge, ${O.FLOOR}`, "Step out of the lift or stairs: the HumanEdge door is right there."] },
  desk: { at: [-17, L2 + 12, -27], t: ["Visitor pass", O.GOOD_TO_KNOW[0]] },
};
const PLACE: Record<string, V> = { // where each chapter's fact lives
  welcome: [8, L2 + 20, -24], there: [0, TOP + 16, -40], building: [0, 39, 0], "park-car": [52, 10, LOT.z0 + 14], "park-bike": [51, BASE + 10, -12], "park-public": [-6, 8, 40],
  floor: [T.x1, L2 + 16, T.z1], desk: [-17, L2 + 20, -38], meet: [-42, L2 + 22, -14],
};
const ROUTE: Record<string, V[]> = { // the walk, chapter by chapter; parking depends on the way in
  there: [[900, 0, 42], [0, 0, 42]],
  building: [[0, 0, 42], [0, 3, 22], [0, 3, 4]],
  "park-car": [[150, 0, 42], [104, 3, 26], [104, 3, LOT.z1 + 4], [58, 3, LOT.z0 + 34]],
  "park-car-back": [[58, 3, LOT.z0 + 40], [100, 3, LOT.z1 + 2], [100, 3, 22], [6, 3, 20], [2, 3, 4]],
  "park-bike": [[150, 0, 42], [74, 3, RAMP.z1], [74, BASE, RAMP.z0 + 4], [56, BASE, -20]],
  "park-public": [[60, 0, 42], [0, 0, 34], [0, 3, 4]],
  floor: [[0, 1, -4], [25, 1, -28], [25, L2 + 1, -28]],
  "floor-bike": [[56, BASE, -20], [25, BASE, -28], [25, L2 + 1, -28]],
  desk: [[25, L2 + 1, -28], [14, L2 + 1, -26], [-8, L2 + 1, -18]],
  meet: [[-8, L2 + 1, -18], [-34, L2 + 1, -10]],
};
const SHOT = { // camera framings, by place (w = plan width that fits the free area)
  office: { at: [-8, L2 + 16, -40], w: 300 } as Shot, city: { at: [-900, 0, -300], w: 15000 } as Shot, hood: { at: [220, 0, -170], w: 1700 } as Shot,
  building: { at: [-20, 88, -20], w: 400 } as Shot, site: { at: [40, 24, -84], w: 560 } as Shot,
  car: { at: [60, 10, -120], w: 600 } as Shot, bike: { at: [34, -4, -16], w: 320 } as Shot, public: { at: [0, 22, 18], w: 420 } as Shot,
  lobby: { at: [16, 24, -24], w: 380 } as Shot, l2: { at: [26, L2 + 18, -52], w: 340 } as Shot, desk: { at: [-18, L2 + 12, -30], w: 210 } as Shot, meet: { at: [-30, L2 + 12, -22], w: 200 } as Shot,
  all: { at: [60, 70, -90], w: 900 } as Shot,
};
function shotsFor(view: ChapterId | "finale", mode: Mode | null, qAt: ChapterId | null): Shot[] {
  const mshot = (m: Mode | null) => m ? SHOT[m] : SHOT.site;
  switch (view) {
    case "welcome": return [SHOT.office];
    case "there": return [{ ...SHOT.city, dur: 2000, hold: 1300 }, { ...SHOT.hood, dur: 2600, hold: 1100 }, { at: [900, 0, 42], w: 760, dur: 1700, hold: 200 },
      { at: [0, 0, 42], w: 760, dur: 4600, drive: true }, { at: [210, 30, -110], w: 820, dur: 1400 }];
    case "building": return [SHOT.building];
    case "park": return [mshot(mode)];
    case "floor": return [{ ...SHOT.lobby, hold: 700 }, { ...SHOT.l2, dur: 1700 }];
    case "desk": return [SHOT.desk];
    case "meet": return [qAt === "floor" ? SHOT.l2 : qAt === "park" ? mshot(mode) : qAt === "desk" ? SHOT.desk : SHOT.meet];
    case "ready": return [SHOT.all];
    case "finale": return [{ ...SHOT.all, w: 1000 }];
  }
}

// ======================= camera =======================
type Cam = { X: number; Y: number; s: number };
type Frame = { x: number; y: number; w: number; h: number }; // focus point on screen, and the free area's size
const toScreen = (c: Cam, f: Frame, [x, y, z]: V) => { const [px, py] = P(x, y, z); return [f.x + (px - c.X) * c.s, f.y + (py - c.Y) * c.s]; };
/** Zoom towards a point: scale moves in log space and the target slides on screen at the speed the zoom allows. */
function lerpCam(a: Cam, b: Cam, t: number): Cam {
  const s = a.s * Math.pow(b.s / a.s, t), k = Math.abs(b.s - a.s) < 1e-6 ? t : (1 / s - 1 / a.s) / (1 / b.s - 1 / a.s);
  return { X: a.X + (b.X - a.X) * k, Y: a.Y + (b.Y - a.Y) * k, s };
}
const easeIO = (t: number) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, easeDrive = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
/** Runs a chapter's shots; moves the world group and every [data-at] overlay each frame. Returns place() for re-renders. */
function useCamera(world: RefObject<SVGGElement>, layer: RefObject<HTMLDivElement>, shots: Shot[], frame: Frame, key: string, onStep: (i: number) => void) {
  const cam = useRef<Cam | null>(null), last = useRef(""), stepCb = useRef(onStep); stepCb.current = onStep;
  const apply = (c: Cam) => {
    const tf = `translate(${r1(frame.x - c.X * c.s)} ${r1(frame.y - c.Y * c.s)}) scale(${c.s.toFixed(5)})`;
    if (world.current && world.current.getAttribute("transform") !== tf) world.current.setAttribute("transform", tf);
    const far = c.s < .2 ? "1" : "";
    if (world.current?.parentElement && (world.current.parentElement as HTMLElement).dataset.far !== far) (world.current.parentElement as HTMLElement).dataset.far = far;
    const ks = `scale(${(1 / c.s).toFixed(4)})`;
    world.current?.querySelectorAll<SVGGElement>(".ob-you > .k").forEach(el => { if (el.getAttribute("transform") !== ks) el.setAttribute("transform", ks); });
    layer.current?.querySelectorAll<HTMLElement>("[data-at]").forEach(el => {
      const [sx, sy] = toScreen(c, frame, el.dataset.at!.split(" ").map(Number) as V), tr = `${r1(sx)}px ${r1(sy)}px`;
      if (el.style.translate !== tr) el.style.translate = tr; // the translate property: outermost, so CSS scale on markers never moves them
    });
  };
  useLayoutEffect(() => { // before paint: otherwise the first frame shows the world unplaced at scale 1, then it jumps (a flicker)
    const fit = (s: Shot): Cam => { const [X, Y] = P(...s.at); return { X, Y, s: Math.min(frame.w / s.w, frame.h / (s.w * .66)) }; };
    const goal = shots.map(fit), same = last.current === key; last.current = key;
    if (!cam.current || same || reduceMotion()) { // first paint, a resize, or reduced motion: no flight
      cam.current = goal[goal.length - 1]; apply(cam.current); stepCb.current(goal.length - 1); return;
    }
    let i = 0, from = cam.current, t0 = performance.now(), raf = 0;
    stepCb.current(0);
    const drive = world.current?.querySelector<SVGGElement>("#ob-drive");
    const tick = (now: number) => {
      const s = shots[i], dur = s.dur ?? 1150, k = Math.min(1, (now - t0) / dur);
      cam.current = lerpCam(from, goal[i], s.drive ? easeDrive(k) : easeIO(k)); apply(cam.current);
      if (s.drive && drive) { const [x0] = shots[i - 1]?.at ?? s.at, x = x0 + (s.at[0] - x0) * easeDrive(k); drive.setAttribute("transform", `translate(${r1((x - 0) * CX)} ${r1(x * CY)})`); }
      if (now - t0 >= dur + (s.hold ?? 0)) { if (i === shots.length - 1) return; i++; from = cam.current; t0 = now; stepCb.current(i); }
      raf = requestAnimationFrame(tick);
    };
    if (key.startsWith("there")) drive?.setAttribute("transform", `translate(${r1(900 * CX)} ${r1(900 * CY)})`);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [key, frame.x, frame.y, frame.w, frame.h]); // eslint-disable-line react-hooks/exhaustive-deps
  return () => cam.current && apply(cam.current);
}

/** "You": a pin that keeps its screen size (the camera scales .k). Rides the drive car, or walks a route. */
const YouMark = () => <g className="ob-you"><g className="k"><ellipse className="halo" rx={15} ry={7} /><circle className="ring" r={8} /><circle className="dot" r={5.5} />
  <g className="tag"><path className="stem" d="M0-7v-7" /><rect x={-19} y={-34} width={38} height={20} rx={10} /><text y={-20}>You</text></g></g></g>;
/** Walks the marker along a leg of the route, at a steady speed, once the camera has had time to frame it. */
function YouWalk({ route, dur, delay = .5 }: { route: V[]; dur: number; delay?: number }) {
  const g = useRef<SVGGElement>(null);
  useEffect(() => {
    const p = route.map(v => P(...v)), seg = p.slice(1).map((q, i) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1])), all = seg.reduce((a, b) => a + b, 0) || 1;
    const at = (k: number) => { let d = k * all, i = 0; while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; } const f = seg[i] ? d / seg[i] : 1;
      return [p[i][0] + (p[i + 1][0] - p[i][0]) * f, p[i][1] + (p[i + 1][1] - p[i][1]) * f]; };
    const t0 = performance.now() + delay * 1000; let raf = 0;
    const tick = (now: number) => { const k = reduceMotion() ? 1 : Math.max(0, Math.min(1, (now - t0) / (dur * 1000))), [x, y] = at(easeDrive(k));
      g.current?.setAttribute("transform", `translate(${r1(x)} ${r1(y)})`); g.current?.classList.toggle("ob-arrived", k >= 1); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [route, dur, delay]);
  return <g ref={g} transform={`translate(${P(...route[0]).map(r1).join(" ")})`}><YouMark /></g>;
}

// ======================= icons (24 grid, stroke) =======================
const S = (d: ReactNode, w = 16) => <svg viewBox="0 0 24 24" width={w} height={w} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
const I = {
  car: () => S(<><path d="M19 17h2a1 1 0 0 0 1-1v-3a2 2 0 0 0-1.5-1.9C18.7 10.6 16 10 16 10l-2.2-2.3a2.5 2.5 0 0 0-1.8-.7H5a1.6 1.6 0 0 0-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4a1 1 0 0 0 1 1h2" /><circle cx="7" cy="17" r="2" /><path d="M9 17h6" /><circle cx="17" cy="17" r="2" /></>, 18),
  bike: () => S(<><circle cx="5.5" cy="17.5" r="3.5" /><circle cx="18.5" cy="17.5" r="3.5" /><circle cx="15" cy="5" r="1" /><path d="M12 17.5V14l-3-3 4-3 2 3h2" /></>, 18),
  bus: () => S(<><path d="M8 6v6M15 6v6M2 12h19.6M18 18h3s.5-1.7.8-2.8a4 4 0 0 0 0-2.4l-1.4-5A2.8 2.8 0 0 0 18 6H4a2 2 0 0 0-2 2v10h3" /><circle cx="7" cy="18" r="2" /><path d="M9 18h5" /><circle cx="16" cy="18" r="2" /></>, 18),
  list: () => S(<><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></>, 18),
  back: () => S(<path d="m15 18-6-6 6-6" />, 18),
  ext: () => S(<><path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></>, 14),
  copy: () => S(<><rect x="8" y="8" width="13" height="13" rx="2" /><path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2" /></>, 14),
  check: () => S(<path d="M20 6 9 17l-5-5" />, 14),
  x: () => S(<path d="M18 6 6 18M6 6l12 12" />, 14),
  tap: () => S(<><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="8" strokeDasharray="2 3" /></>, 14),
  pin: () => S(<><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>, 14),
  cal: () => S(<><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M8 3v4M16 3v4M3 10h18" /></>, 16),
  phone: () => S(<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />, 15),
  sound: () => S(<><path d="M11 5 6 9H2v6h4l5 4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" /></>, 16),
  cc: () => S(<><rect x="2" y="5" width="20" height="14" rx="3" /><path d="M10 10.5a2 2 0 1 0 0 3M17 10.5a2 2 0 1 0 0 3" /></>, 16),
  replay: () => S(<><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></>, 14),
  lock: () => S(<><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>, 12),
};
const MODE_ICO: Record<Mode, () => ReactNode> = { car: I.car, bike: I.bike, public: I.bus };

/** Pixel walker: shown while the camera travels to the next chapter. */
const WALK = ["..##..|..##..|.####.|#.##.#|..##..|.#..#.|.#..#.|#....#", "..##..|..##..|.####.|.####.|..##..|..##..|..#.#.|..#.#."];
const Walker = () => <svg className="ob-walker" viewBox="0 0 6 8" width="15" height="20" aria-hidden>{WALK.map((f, k) =>
  <g key={k} className={`fr fr${k}`}>{f.split("|").flatMap((row, y) => [...row].map((c, x) => c === "#" ? <rect key={`${x}.${y}`} x={x} y={y} width=".92" height=".92" /> : null))}</g>)}</svg>;

/** Drawn bust: stands in for Abhishek's photo and avatar until IT delivers them. */
const Bust = ({ size = 56, live }: { size?: number; live?: boolean }) => <span className={`ob-bust${live ? " live" : ""}`} style={{ width: size, height: size }} aria-hidden>
  <svg viewBox="0 0 56 56"><circle cx="28" cy="22" r="10" className="f" /><path className="h" d="M18 21a10 10 0 0 1 20 0c-3-4-7-5-10-5s-7 1-10 5z" /><path className="b" d="M8 56c1-12 9-18 20-18s19 6 20 18z" /><path className="c" d="M24 39l4 6 4-6" /></svg></span>;

// ======================= page =======================
const loadWalk = () => new Promise<Progress>(r => setTimeout(() => r(O.load()), 420)); // stands in for the LMS call
const GOING: Record<ChapterId, string> = { welcome: "Back to the start", there: "Flying to Gyaneshwor", building: "Walking to the building", park: "Heading to parking",
  floor: "Taking the lift", desk: "Walking to the front desk", meet: `Meeting ${C.contact_name}`, ready: "Getting ready" };

export function OnboardPage({ qs, onExit }: { qs: URLSearchParams; onExit: () => void }) {
  const hire = useMemo(() => O.hireFrom(qs), [qs]);
  const q = useAsync(loadWalk, []);
  const top = <div className="ob-top"><button className="ob-pill" onClick={onExit}><I.back />Dashboard</button></div>;
  if (q.status === "loading") return <section className="ob-stage ob-wait" aria-busy>{top}<span className="ob-loader"><Walker /><Txt text="Loading your first day…" /></span></section>;
  if (q.status !== "ready") return <section className="ob-stage ob-wait">{top}<div className="ob-card ob-err"><strong>Couldn't load your first day</strong><span>Check your connection, then try again.</span><button className="ob-btn" onClick={q.retry}>Retry</button></div></section>;
  return <Walk hire={hire} init={q.data!} onExit={onExit} />;
}

type Voice = { voice: Lang | "off"; subs: Lang | "off"; fx: boolean };
function useViewport() {
  const [v, setV] = useState({ w: innerWidth, h: innerHeight });
  useEffect(() => { const f = () => setV({ w: innerWidth, h: innerHeight }); addEventListener("resize", f); return () => removeEventListener("resize", f); }, []);
  return v;
}

function Walk({ hire, init, onExit }: { hire: O.Hire; init: Progress; onExit: () => void }) {
  // back mid-walk: open on Welcome in "welcome back" mode; Continue goes where they were
  const [resume, setResume] = useState(init.at > 0 && init.at < FINALE ? init.at : 0);
  const [p, setP] = useState<Progress>(resume ? { ...init, at: 0 } : init);
  const [going, setGoing] = useState(""), [menu, setMenu] = useState(false), [spot, setSpot] = useState(""), [seen, setSeen] = useState<string[]>([]);
  const [nudge, setNudge] = useState(0), [print, setPrint] = useState(false), [open, setOpen] = useState("");
  const [mstep, setMstep] = useState(0); // Meet: 0 welcome, 1–3 the check, 4 summary
  const [step, setStep] = useState(0), [peek, setPeek] = useState<Mode | null>(null), [rip, setRip] = useState<{ m: Mode; k: number } | null>(null);
  const [vo, setVo] = useState<Voice>({ voice: "en", subs: "en", fx: true }), [vmenu, setVmenu] = useState(false), [replay, setReplay] = useState(0), [speaking, setSpeaking] = useState(false);
  const world = useRef<SVGGElement>(null), layer = useRef<HTMLDivElement>(null), tm = useRef(0);
  const vp = useViewport();
  const update = (f: (p: Progress) => Progress) => setP(prev => { const n = f(prev); O.save(n); return n; }); // quick clicks each see the last state
  const qs = O.questions(p.mode), qi = Math.min(Math.max(mstep - 1, 0), 2), q = qs[qi];
  const view = (p.at < FINALE ? CHAPTERS[p.at].id : "finale") as ChapterId | "finale", days = O.daysUntil(hire.join);
  const checking = view === "meet" && mstep >= 1 && mstep <= 3;
  const placeKey = view === "park" ? (p.mode ? `park-${p.mode}` : "") : checking ? (q.at === "park" ? (p.mode ? `park-${p.mode}` : "") : q.at === "floor" ? "floor" : "desk") : view;

  // the free area the camera frames: right of the card, above the dock and subtitles
  const right = view === "ready" ? 360 : view === "finale" ? 400 : 32, left = view === "welcome" && !resume ? 520 : 512;
  const frame: Frame = useMemo(() => { const w = vp.w - left - right, h = vp.h - 72 - 132; return { x: left + w / 2, y: 72 + h / 2, w, h }; }, [vp.w, vp.h, left, right]);
  const shots = useMemo(() => shotsFor(view, p.mode, checking ? q.at : null), [view, p.mode, checking, q.at]);
  const camKey = `${view}|${p.mode}|${checking ? q.at : ""}|${view === "there" ? replay : ""}`;
  const place = useCamera(world, layer, shots, frame, camKey, i => setStep(i));
  useLayoutEffect(() => { place(); });

  useEffect(() => { sfx.setMuted(!vo.fx); }, [vo.fx]);
  useEffect(() => () => { sfx.setMuted(false); clearTimeout(tm.current); }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") { setSpot(""); setMenu(false); setVmenu(false); } }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);

  function goTo(to: number) {
    const n = O.go(p, to);
    if (n === p) return;
    const id = CHAPTERS[n.at]?.id;
    sfx.whoosh(); id === "floor" ? sfx.rise(.9) : id && id !== "ready" && (id !== "park" || n.mode) && sfx.led(1.1);
    setP(n); O.save(n); setSpot(""); setMenu(false); setOpen(""); setNudge(0); setPeek(null); setRip(null); setStep(0); setVmenu(false);
    if (id === "meet") { const k = O.questions(n.mode).findIndex(x => !O.solved(n, x)); setMstep(k < 0 ? 4 : O.questions(n.mode).some(x => n.quiz[x.id]) ? k + 1 : 0); }
    setGoing(n.at === FINALE ? "Lighting up Gyaneshwor" : GOING[CHAPTERS[n.at].id]);
    clearTimeout(tm.current); tm.current = window.setTimeout(() => setGoing(""), id === "there" ? 2200 : 1150);
  }
  const point = () => { setNudge(x => x + 1); if (view === "ready") document.querySelector<HTMLElement>(".ob-item:not([data-on]) button")?.focus(); };
  function next() {
    sfx.unlock();
    if (view === "welcome" && resume) { setResume(0); return goTo(resume); }
    if (view === "meet" && mstep < 4) { if (checking && !O.solved(p, q)) return point(); setNudge(0); sfx.whoosh(); return setMstep(mstep + 1); }
    if (O.blocker(p.at, p)) return point();
    goTo(p.at + 1);
  }
  const back = () => view === "meet" && mstep > 0 ? setMstep(mstep - 1) : goTo(p.at - 1);
  const blocked = checking ? !O.solved(p, q) : view !== "meet" && !!O.blocker(p.at, p);
  const msg = checking ? "Pick an answer first." : O.blocker(p.at, p);
  const nextLabel = view === "welcome" ? (resume ? "Continue" : "Start") : view === "meet" && mstep === 0 ? "Start the check" : checking && mstep < 3 && O.solved(p, q) ? "Next question" : view === "ready" ? "Finish" : "Next";
  const openSpot = (k: string) => { sfx.pop(); setSpot(spot === k ? "" : k); setSeen(s => s.includes(k) ? s : [...s, k]); };

  // narration: what's said in this chapter (none on the choice before a pick, none during the check)
  const lines = view === "finale" || checking || (view === "meet" && mstep === 4) ? [] : view === "welcome" && resume ? [] : O.narration(view as ChapterId, hire, p.mode);
  const voiceKey = `${view}${view === "park" ? p.mode : ""}${view === "meet" ? mstep : ""}|${replay}`;
  const voiceFile = view === "finale" || vo.voice === "off" ? undefined : O.VOICE[view === "park" && p.mode ? `park-${p.mode}` as const : view as ChapterId]?.[vo.voice];

  // the chapter's fact, pinned at its place (dark + dot-matrix = remember this)
  const plate = (() => {
    const k = placeKey; if (!k || view === "ready" || view === "finale" || (view === "welcome" && resume) || (view === "meet" && mstep === 4)) return null;
    if (checking && !O.solved(p, q)) return { k, slot: true, label: "?", body: null as ReactNode };
    if (k === "welcome") return { k, label: `Arrive by ${C.arrive_by} · we start at ${C.start_time}`, body: <><Dots text={dayShort(hire.join)} p={3} /><Dots text={hhmm(C.arrive_by)} p={7} /></> };
    if (k === "there") return step >= 4 ? { k, label: `Close to the ${C.landmarks[0]} and ${C.landmarks[1]}`, body: <Dots text="GYANESHWOR" p={3.2} /> } : null;
    if (k === "building") return { k, label: "Look for this sign over the entrance", body: <><Dots text="GYANESHWOR" p={3.4} /><Dots text="TOWER" p={3.4} /></> };
    if (k.startsWith("park-")) { const m = k.slice(5) as Mode; return { k, label: m === "car" ? C.car_parking : m === "bike" ? C.bike_parking : "Drop-off: main entrance", body: <Dots text={PARK[m].plate} p={fit(PARK[m].plate, 170, 7)} /> }; }
    if (k === "floor") return step >= 1 || checking ? { k, label: `HumanEdge · ${O.FLOOR}`, body: <Dots text={`${O.FLOOR.split(" ")[0]} FLOOR`.toUpperCase()} p={4.6} /> } : null;
    if (k === "desk") return { k, label: "Ask for", body: <Dots text={C.contact_name} p={fit(C.contact_name, 220, 5)} /> };
    if (k === "meet") return { k, label: `Running late? Call ${C.contact_name}`, body: <Dots text={C.contact_phone} p={fit(C.contact_phone, 250, 4)} /> };
    return null;
  })();
  const spots = (view === "building" ? ["entrance"] : view === "park" && p.mode ? [`park-${p.mode}`] : view === "floor" ? (step === 0 ? ["lift"] : ["lift", "door"]) : view === "desk" ? ["desk"] : []);
  const card = story();
  // which floors open: "0"/"2" thin that floor's glass; "x0"/"x2" lift the floors above it apart (seen from above, the slab over a room hides it);
  // "b"/"xb" lift the tower off the basement and x-ray it. The floor chapter opens the lobby, then closes it and opens the office as the lift rises.
  const openFloors = view === "park" && p.mode === "bike" ? "b xb" : view === "floor" ? (step === 0 ? "0 x0" : "2 x2")
    : checking && q.at === "park" ? (p.mode === "bike" && O.solved(p, q) ? "b xb" : "") : ["desk", "meet"].includes(view) ? "2 x2" : ""; // a right basement answer lifts the tower to show it

  function story(): ReactNode {
    const eyebrow = view !== "finale" && <p className="ob-eyebrow"><i />{view === "welcome" && resume ? "Welcome back" : `Chapter ${p.at + 1} of ${CHAPTERS.length}`}{view === "park" && p.mode && ` · ${PARK[p.mode].chapter}`}{checking && ` · Quick check · ${qi + 1} of 3`}</p>;
    switch (view) {
      case "welcome": return resume ? <>
        {eyebrow}<h1 className="ob-h ob-hero"><Txt text={`Welcome back, ${hire.name}.`} /></h1>
        <p className="ob-line">{`You've done ${p.max} of ${CHAPTERS.length} chapters. Pick up where you left off.`}</p>
        <div className="ob-acts"><button className="bt-accept ob-go" data-burst onClick={e => burst(e.currentTarget, e).then(next)}>{`Continue: ${CHAPTERS[resume].name}`}<Arrow /></button>
          {resume > 1 && <button className="btn-text" onClick={() => { setResume(0); goTo(1); }}>Start from the street</button>}</div>
      </> : <>
        <div className="ob-brand"><span className="logo"><span className="logo-mark">h</span><span>human edge<i>.</i></span></span></div>
        <h1 className="ob-h ob-hero"><Txt text={`Namaste, ${hire.name}.`} /></h1>
        <p className="ob-first"><I.cal />Your first day: <b>{O.dayLong(hire.join)}, {C.start_time}</b></p>
        <div className="ob-acts"><button className="bt-accept ob-go" data-burst onClick={e => burst(e.currentTarget, e).then(next)}>Start<Arrow /></button></div>
        <p className="ob-foot">{CHAPTERS.length} chapters · about {O.mins(O.secsLeft(0))} min · Drawn to help you find us, not to scale.</p>
      </>;
      case "there": return <>{eyebrow}<h1 className="ob-h"><Txt text="Getting there" /></h1>
        <p className="ob-addr"><I.pin />{`${C.building}, ${C.address}`}</p>
        <div className="ob-acts"><a className="ob-btn blue" href={O.MAP_LINK} target="_blank" rel="noreferrer">Open in Google Maps<I.ext /></a></div>
        <p className="ob-tip"><Icon.info />Allow extra time, morning traffic is heavy.</p></>;
      case "building": return <>{eyebrow}<h1 className="ob-h"><Txt text="Arriving at the building" /></h1>
        <p className="ob-tip"><I.tap />Tap the pulsing marker on the main entrance.</p></>;
      case "park": return <>{eyebrow}<h1 className="ob-h"><Txt text={p.mode ? PARK[p.mode].chapter : "How are you arriving?"} /></h1>
        {p.mode && <h2 className="ob-h2">How are you arriving?</h2>}
        <div className={`ob-opts${nudge && !p.mode ? " ob-nudge" : ""}`} role="radiogroup" aria-label="How are you arriving?" key={nudge} onMouseLeave={() => setPeek(null)}>
          {(Object.keys(PARK) as Mode[]).map(m => { const Ico = MODE_ICO[m]; return <button key={m} type="button" role="radio" aria-checked={p.mode === m} className="ob-opt"
            onMouseEnter={() => setPeek(m)} onFocus={() => setPeek(m)} onBlur={() => setPeek(null)}
            onClick={() => { if (p.mode !== m) { sfx.ripple(); sfx.led(1); setRip({ m, k: Date.now() }); } update(x => O.setMode(x, m)); setSpot(""); setPeek(null); }}>
            <span className="ico"><Ico /></span><b>{PARK[m].option}</b><i className="radio" /></button>; })}
        </div>
        {p.mode ? <><div className="ob-note" key={p.mode}><b>{PARK[p.mode].card[0]}</b><span>{PARK[p.mode].card[1]}</span></div>
          {PARK[p.mode].tip && <p className="ob-tip"><Icon.info />{PARK[p.mode].tip}</p>}</> : nudge > 0 && <p className="ob-msg" role="alert">{msg}</p>}
      </>;
      case "floor": return <>{eyebrow}<h1 className="ob-h"><Txt text={CHAPTERS[p.at].name} /></h1>
        <p className="ob-tip"><I.tap />Tap the markers on the lift and the HumanEdge door.</p></>;
      case "desk": return <>{eyebrow}<h1 className="ob-h"><Txt text="Front desk" /></h1>
        <div className="ob-ask"><Bust /><div><small>Ask for:</small><b>{C.contact_name}</b><span>{C.contact_role}</span></div></div>
        <blockquote className="ob-say">“Hi, I'm {hire.name}. I'm here to meet {C.contact_name}.”</blockquote>
        <p className="ob-tip"><I.tap />Tap the front desk: your visitor pass.</p></>;
      case "meet": return mstep === 0 ? <>{eyebrow}<h1 className="ob-h"><Txt text={`Meet ${C.contact_name}`} /></h1>
        <div className="ob-video"><Bust size={72} live={speaking} /><div><b>{C.contact_name}</b><span>{C.contact_role}</span>
          <small className={speaking ? "live" : ""}>{speaking ? <><i className="eq" aria-hidden><i /><i /><i /></i>Speaking</> : <button className="btn-text" onClick={() => setReplay(r => r + 1)}><I.replay />Play welcome again</button>}</small></div>
          </div>
        <p className="ob-late"><I.phone />Running late? Call <b>{C.contact_phone}</b>
          <button className="ob-btn sm" onClick={() => navigator.clipboard?.writeText(C.contact_phone).then(() => toast("Number copied"), () => toast(`Save ${C.contact_phone} in your phone`))}><I.copy />Copy</button></p></>
        : mstep === 4 ? <><p className="ob-eyebrow ok"><I.check />All three placed back · {O.score(p)} of 3 first time</p><h1 className="ob-h"><Txt text="Your one-page summary" /></h1>
          <p className="ob-line">Where to go, who to ask for, what to bring. Print it or keep it on your phone.</p>
          <div className="ob-acts"><button className="bt-accept ob-go" data-burst onClick={e => burst(e.currentTarget, e).then(() => setPrint(true))}><Icon.download />Download my summary</button></div></>
          : check();
      case "ready": return ready();
      case "finale": return <>
        <p className="ob-eyebrow ok"><I.check />{`All ${CHAPTERS.length} chapters done`}</p>
        <h1 className="ob-h ob-hero"><Txt text="You're ready for day one" /></h1>
        <p className="ob-line">See you on {O.dayLong(hire.join)} at {C.arrive_by}, {hire.name}. HR can see you're ready.{days > 0 && <span className="ob-days">{`In ${days} day${days > 1 ? "s" : ""}`}</span>}</p>
        <div className="ob-acts"><button className="bt-accept ob-go" data-burst onClick={e => burst(e.currentTarget, e).then(() => setPrint(true))}><Icon.download />Download my summary</button>
          <button className="btn-text" onClick={() => goTo(1)}><I.replay />Walk it again</button></div></>;
    }
    function check() {
      const picks = p.quiz[q.id] ?? [], ok = O.solved(p, q), wrong = !ok && picks.length > 0;
      return <>{eyebrow}<h1 className="ob-h"><Txt text={q.q} /></h1>
        <div className={`ob-qs${nudge && !ok ? " ob-nudge" : ""}`} role="radiogroup" aria-label={q.q} key={nudge}>
          {q.options.map(o => { const s = o === q.answer && ok ? "right" : picks.includes(o) ? "wrong" : "";
            return <button key={o} type="button" role="radio" aria-checked={s === "right"} className="ob-q" data-s={s || undefined} disabled={!!s || ok}
              onClick={() => { update(x => O.pick(x, q, o)); o === q.answer ? (sfx.select(), sfx.tick()) : sfx.thud(); }}>
              <i aria-hidden>{s === "right" ? <I.check /> : s === "wrong" ? <I.x /> : null}</i>{o}</button>; })}
        </div>
        <p className={`ob-fb${ok ? " ok" : wrong ? " no" : ""}`} role="status">{ok ? "That's it. Placed back where it belongs." : wrong ? `Not quite. ${q.hint}` : nudge ? "Pick an answer first." : "Picture the place, then pick."}</p></>;
    }
    function ready() {
      const n = p.ticks.length, all = O.ITEMS.length, first = O.ITEMS.find(i => !p.ticks.includes(i.id))?.id;
      return <>{eyebrow}<h1 className="ob-h"><Txt text="Get ready checklist" /></h1>
        <div className="ob-prog" role="progressbar" aria-valuenow={n} aria-valuemax={all} aria-label="Checklist">
          <span><b>{n} of {all}</b> ready</span><small><I.check />Saved</small><i style={{ ["--p" as string]: `${n / all * 100}%` }} /></div>
        {nudge > 0 && n < all && <p className="ob-msg" role="alert">{all - n} left. Tick them off to finish.</p>}
        <div className="ob-list">{O.CHECKLIST.map(g => <section key={g.group}><h2 className="ob-h2">{g.group}</h2>
          {g.items.map(i => { const on = p.ticks.includes(i.id);
            return <div key={i.id} className={`ob-item${nudge && i.id === first ? " ob-nudge" : ""}`} data-on={on || undefined}>
              <button type="button" role="checkbox" aria-checked={on} onClick={() => { sfx.tick(); if (!on && n === all - 1) sfx.stamp(.15); update(x => O.tick(x, i.id)); }}><i className="ob-box" aria-hidden>{on && <I.check />}</i><span>{i.t}</span></button>
              <button type="button" className="ob-why" aria-expanded={open === i.id} onClick={() => setOpen(open === i.id ? "" : i.id)}>Why?</button>
              {open === i.id && <p className="ob-why-t">{i.why}</p>}
            </div>; })}</section>)}</div>
        <button className="ob-btn" onClick={() => setPrint(true)}><Icon.download />Download my checklist</button></>;
    }
  }

  const routeKeys = (() => { // the walk so far: walked legs glow, the current one flows
    const legs: [string, number][] = [["there", 1], ["building", 2]];
    if (p.mode) { legs.push([`park-${p.mode}`, 3]); if (p.mode === "car") legs.push(["park-car-back", 3]); legs.push([p.mode === "bike" ? "floor-bike" : "floor", 4]); }
    legs.push(["desk", 5], ["meet", 6]);
    const at = view === "finale" ? 99 : p.at;
    const inside = openFloors.includes("2"); // legs inside the tower only show while its floors are open
    return legs.filter(([k, i]) => i <= at && (i < at || !(view === "there" && step < 3)) && (inside || !["floor", "floor-bike", "desk", "meet"].includes(k))).map(([k, i]) => ({ k, now: i === at }));
  })();
  const peekKey = view === "park" && peek && peek !== p.mode ? `park-${peek}` : "";
  // where "You" walks in this chapter (Getting there: the marker rides the car instead)
  const walk = view === "building" ? { k: "building", dur: 2.2, delay: .6 } : view === "park" && p.mode ? { k: `park-${p.mode}`, dur: 3, delay: .7 }
    : view === "floor" ? { k: p.mode === "bike" ? "floor-bike" : "floor", dur: 3.2, delay: .5 } : view === "desk" ? { k: "desk", dur: 1.8, delay: .7 }
      : view === "meet" && !checking ? { k: "meet", dur: 1.4, delay: .7 } : null;

  return <section className="ob-stage nosplit" aria-label="Your first day at HumanEdge" data-view={view} onKeyDown={() => sfx.unlock()}
    onPointerDown={e => { sfx.unlock(); const t = e.target as Element; if (!t.closest(".ob-menu, .ob-dock, .ob-spot, .ob-hs, .ob-vmenu, .ob-vpill")) { setMenu(false); setSpot(""); setVmenu(false); } }}>
    <svg className="ob-svg" width={vp.w} height={vp.h} aria-hidden data-view={view} data-step={step} data-open={openFloors} data-mode={p.mode ?? ""}>
      <Defs />
      <g ref={world}>
        <World />
        {routeKeys.map(({ k, now }) => <g key={k} className={`ob-route${now ? " now" : ""}${k === "park-car-back" ? " foot" : ""}`}><polyline className="h" points={line(...ROUTE[k])} /><polyline className="k" points={line(...ROUTE[k])} /><polyline className="f" points={line(...ROUTE[k])} /></g>)}
        {peekKey && <g className="ob-route peek"><polyline className="k" points={line(...ROUTE[peekKey])} /></g>}
        {view === "park" && p.mode === "car" && <g className="ob-arrows">{[0, 1, 2, 3, 4, 5].map(i => { const z = 14 - i * 24; return <polyline key={i} style={{ ["--i" as string]: i }} points={line([97, 3.4, z + 5], [104, 3.4, z - 3], [111, 3.4, z + 5])} />; })}</g>}
        {view === "park" && p.mode === "bike" && <g className="ob-arrows">{[0, 1, 2, 3].map(i => { const z = RAMP.z1 - 6 - i * 13, y = 3 + (BASE - 3) * (RAMP.z1 - z) / (RAMP.z1 - RAMP.z0), y2 = 3 + (BASE - 3) * (RAMP.z1 - z + 8) / (RAMP.z1 - RAMP.z0);
          return <polyline key={i} style={{ ["--i" as string]: i }} points={line([68, y + .4, z + 2], [74, y2 + .4, z - 6], [80, y + .4, z + 2])} />; })}</g>}
        {walk && <YouWalk key={walk.k} route={ROUTE[walk.k]} dur={walk.dur} delay={walk.delay} />}
        {rip && view === "park" && <g className="ob-rip" key={rip.k} transform={`translate(${P(...SPOT[`park-${rip.m}`].at).map(r1).join(" ")})`}>{[0, 1, 2].map(i => <circle key={i} r={10} style={{ ["--i" as string]: i }} />)}</g>}
      </g>
    </svg>

    {/* things pinned to the world: positioned every frame by the camera */}
    <div className="ob-layer" ref={layer}>
      {view === "there" && <>
        <span className="ob-tag city" data-at={`${RING.x} 0 ${RING.z}`} data-on={step === 0 || undefined}>Kathmandu</span>
        <span className="ob-tag hood" data-at="0 0 0" data-on={step <= 1 || undefined}><i className="dot" />Gyaneshwor</span>
        <span className="ob-tag lm" data-at={`240 70 170`} data-on={step >= 1 || undefined}>{C.landmarks[0]}</span>
        <span className="ob-tag lm" data-at={`${TEM.x} 96 ${TEM.z}`} data-on={step >= 1 || undefined}>{C.landmarks[1]}</span>
      </>}
      {(view === "there" && step >= 1 || view === "finale") && <span className="ob-pin" data-at={`0 ${TOP + 8} -40`}><span className="tip-t">{C.building}</span><I.pin /></span>}
      {view === "floor" && <span className="ob-lcd" data-at={`25 33 ${CORE.z1}`} data-up={step >= 1 || undefined} aria-label={step >= 1 ? O.FLOOR : "Ground floor"}><span><Dots text="G" p={2.4} /></span><span><Dots text="1" p={2.4} /></span><span><Dots text={String(C.floor)} p={2.4} /></span></span>}
      {peekKey && <span className="ob-peek" data-at={SPOT[peekKey].at.join(" ")} />}
      {spots.map(k => <button key={k} className={`ob-hs${seen.includes(k) ? " seen" : ""}`} data-at={SPOT[k].at.join(" ")} aria-label={`${SPOT[k].t[0]}: details`} aria-expanded={spot === k} onClick={() => openSpot(k)}><i /></button>)}
      {spot && spots.includes(spot) && <div className="ob-spot ob-card sm" data-at={SPOT[spot].at.join(" ")} role="dialog" aria-label={SPOT[spot].t[0]}>
        <b>{SPOT[spot].t[0]}</b><span>{SPOT[spot].t[1]}</span><button className="icon-btn" aria-label="Close" onClick={() => setSpot("")}><I.x /></button></div>}
      {plate && <div className={`ob-call${plate.slot ? " slot" : ""}`} data-at={PLACE[plate.k].join(" ")} data-k={plate.k} key={plate.k + (plate.slot ? "?" : "")}>
        <svg className="lead" width="90" height="70" aria-hidden><polyline points="0,70 34,10 90,10" /><circle cx="0" cy="70" r="3" /></svg>
        <figure className="ob-plate">{plate.slot ? <span className="q">?</span> : <><div className="led">{plate.body}</div><figcaption>{plate.label}</figcaption></>}</figure>
      </div>}
    </div>

    <div className="ob-top">
      <button className="ob-pill" onClick={onExit}><I.back />Dashboard</button>
      {view === "welcome" && <Ahead p={p} resume={resume} />}
      <button className="ob-pill ob-vpill" aria-expanded={vmenu} aria-haspopup="dialog" onClick={() => setVmenu(!vmenu)}>
        {speaking ? <i className="eq" aria-hidden><i /><i /><i /></i> : <I.sound />}{vo.voice === "off" ? "Voice off" : vo.voice === "ne" ? "नेपाली" : "English"}<span className="sep" /><I.cc />{vo.subs === "off" ? "Off" : vo.subs.toUpperCase()}</button>
      {vmenu && <VoiceMenu vo={vo} setVo={setVo} onReplay={lines.length ? () => { setReplay(r => r + 1); setVmenu(false); } : undefined} />}
    </div>

    <div className={`ob-card ob-story${view === "ready" ? " tall" : ""}`} key={`${view}${view === "meet" ? mstep : ""}${resume ? "r" : ""}`} aria-live="polite">{card}</div>
    {view === "ready" && <DayCard hire={hire} p={p} />}
    {view === "finale" && <FinalePlan />}

    <Subtitles lines={lines} lang={vo.subs} voice={vo.voice} file={voiceFile} k={voiceKey} delay={view === "there" ? 600 : 900} at={frame.x} onSpeaking={setSpeaking} />
    {menu && <ChapterMenu p={p} hire={hire} onJump={i => goTo(i)} onClose={() => setMenu(false)} />}
    <Dock p={p} going={going} menu={menu} blocked={blocked} msg={msg} label={nextLabel} resume={resume} sub={checking ? `Question ${qi + 1} of 3` : ""}
      onMenu={() => setMenu(!menu)} onBack={back} backOff={view === "welcome"} onNext={next} hideNext={view === "welcome"} />
    {print && <Summary hire={hire} p={p} onClose={() => setPrint(false)} />}
  </section>;
}

// ======================= narration =======================
/** The chapter's narration: an English AI voice (the browser's speech synthesis) with subtitles that follow its words.
 *  A recorded file, once CONFIG has one, plays instead; voice off (or a browser that blocks speech) paces the subtitles by reading time. */
// ponytail: single Gemini voice (Leda) + client-side VITE_GEMINI_API_KEY + CacheStorage; proxy through a backend before production
const GEMINI_KEY = import.meta.env.VITE_GEMINI_API_KEY?.trim() || "";
const GEMINI_VOICE = "Leda";
const TTS_MODELS = ["gemini-3.8-flash-tts", "gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts", "gemini-3.8-flash-lite-tts"];
let ttsModelIdx = 0;
const ttsCache = new Map<string, Promise<string>>();
function geminiTts(lines: O.Line[], lang: Lang): Promise<string> {
  const text = lines.map(l => l[lang]).join(" "), key = `${GEMINI_VOICE}|${lang}|${text}`;
  const hit = ttsCache.get(key); if (hit) return hit;
  const cacheUrl = `https://tts.local/${encodeURIComponent(key)}`;
  const prompt = `${lang === "ne" ? "Read aloud warmly and naturally in Nepali" : "Read aloud warmly and clearly"}: ${text}`;
  const body = JSON.stringify({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: GEMINI_VOICE } } } },
  });
  const req = (async () => {
    const store = "caches" in window ? await caches.open("he-tts-v1").catch(() => null) : null;
    const saved = await store?.match(cacheUrl).catch(() => null);
    if (saved) return URL.createObjectURL(await saved.blob());
    for (let i = 0; i < TTS_MODELS.length; i++) {
      const idx = (ttsModelIdx + i) % TTS_MODELS.length;
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${TTS_MODELS[idx]}:generateContent?key=${encodeURIComponent(GEMINI_KEY)}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body,
      });
      if (r.status === 429 || r.status >= 500) { ttsModelIdx = (idx + 1) % TTS_MODELS.length; continue; }
      if (!r.ok) throw new Error(`TTS ${r.status}`);
      const d = await r.json();
      const part = d?.candidates?.[0]?.content?.parts?.find((p: { inlineData?: { data?: string; mimeType?: string } }) => p.inlineData?.data);
      if (!part?.inlineData?.data) throw new Error("No audio");
      const bytes = O.wavBytes(part.inlineData.data, part.inlineData.mimeType || "audio/wav");
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "audio/wav" });
      store?.put(cacheUrl, new Response(blob, { headers: { "Content-Type": "audio/wav" } })).catch(() => {});
      return URL.createObjectURL(blob);
    }
    throw new Error("TTS quota exhausted");
  })().catch(err => { ttsCache.delete(key); throw err; });
  ttsCache.set(key, req);
  return req;
}

const enVoice = () => { const v = speechSynthesis.getVoices().filter(x => /^en[-_]/i.test(x.lang));
  return v.find(x => /Google UK English Female|Samantha|Natural|Google US English/.test(x.name)) ?? v.find(x => /en[-_](GB|US)/i.test(x.lang)) ?? v[0] ?? null; };
function Subtitles({ lines, lang, voice, file, k, delay, at, onSpeaking }: { lines: O.Line[]; lang: Lang | "off"; voice: Lang | "off"; file?: string; k: string; delay: number; at: number; onSpeaking: (b: boolean) => void }) {
  const [st, setSt] = useState<{ i: number; f: number } | null>(null), langRef = useRef(lang); langRef.current = lang;
  useEffect(() => {
    setSt(null); onSpeaking(false);
    if (!lines.length) return;
    let audio: HTMLAudioElement | null = null, raf = 0, hide = 0, dead = false;
    const done = () => { if (dead) return; onSpeaking(false); hide = window.setTimeout(() => setSt(null), 900); };
    const paced = (from = 0) => { // reading time per line, or the recording's clock
      const l = voice !== "off" ? voice : langRef.current === "ne" ? "ne" : "en";
      const secs = lines.map(x => O.lineSecs(l === "ne" ? x.ne : x.en)), sum = secs.reduce((x, y) => x + y, 0), t0 = performance.now() - secs.slice(0, from).reduce((x, y) => x + y, 0) * 1000;
      const run = (now: number) => {
        const durOk = !!(audio && Number.isFinite(audio.duration) && audio.duration > 0);
        const total = durOk ? audio!.duration : sum, el = durOk && !audio!.paused ? audio!.currentTime : (now - t0) / 1000, sc = total / sum;
        let acc = 0, i = 0; while (i < secs.length - 1 && el > acc + secs[i] * sc) { acc += secs[i] * sc; i++; }
        if (el >= total) { setSt({ i, f: 1 }); return done(); }
        const f = Math.min(1, (el - acc) / (secs[i] * sc));
        setSt(s => s && s.i === i && Math.abs(s.f - f) < .02 ? s : { i, f }); raf = requestAnimationFrame(run);
      };
      raf = requestAnimationFrame(run);
    };
    let wd = 0;
    const say = (i: number) => { // one utterance per line; word boundaries move the subtitle along
      if (dead) return; if (i >= lines.length) return done();
      const t = lines[i].en, u = new SpeechSynthesisUtterance(t);
      let started = false, over = false;
      // no voice came out (blocked before the first click, no audio device): read the rest by the clock instead
      const fallback = () => { if (over || dead) return; over = true; clearTimeout(wd); speechSynthesis.cancel(); paced(i); };
      u.lang = "en-GB"; u.voice = enVoice(); u.rate = 1;
      u.onstart = () => { started = true; clearTimeout(wd); setSt({ i, f: .02 }); };
      u.onboundary = e => setSt({ i, f: Math.min(1, (e.charIndex + (e.charLength || 4)) / t.length) });
      u.onend = () => { if (over || dead) return; if (!started) return fallback(); over = true; setSt({ i, f: 1 }); say(i + 1); };
      u.onerror = e => { if (e.error !== "interrupted" && e.error !== "canceled") fallback(); };
      wd = window.setTimeout(() => { if (!started) fallback(); }, 1500);
      speechSynthesis.speak(u);
    };
    const playUrl = (url: string) => {
      audio = new Audio(url);
      audio.onended = () => { if (!dead) { setSt({ i: lines.length - 1, f: 1 }); done(); } };
      audio.play().then(() => { if (!dead) paced(); }).catch(() => { if (audio) audio.onended = null; audio = null; if (!dead) paced(); });
    };
    let start = 0;
    if (!file && voice !== "off" && GEMINI_KEY) {
      const req = geminiTts(lines, voice), wait = new Promise(r => { start = window.setTimeout(r, delay); });
      Promise.all([wait, req]).then(([, url]) => { if (!dead) { onSpeaking(true); playUrl(url); } })
        .catch(() => { if (!dead) { onSpeaking(true); paced(); } });
    } else {
      start = window.setTimeout(() => {
        onSpeaking(true);
        if (file) playUrl(file);
        else if (voice === "en" && "speechSynthesis" in window) { speechSynthesis.cancel(); say(0); }
        else paced();
      }, delay);
    }
    return () => { dead = true; clearTimeout(start); clearTimeout(hide); clearTimeout(wd); cancelAnimationFrame(raf); if (audio) { audio.onended = null; audio.pause(); } if ("speechSynthesis" in window) speechSynthesis.cancel(); };
  }, [k, voice, file]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!st || lang === "off" || !lines[st.i]) return null;
  const l = lines[st.i], words = (lang === "ne" ? l.ne : l.en).split(" "), n = Math.ceil(words.length * Math.min(1, st.f * 1.08));
  return <p className="ob-subs" style={{ left: at }} lang={lang === "ne" ? "ne" : "en"} key={st.i}>{l.who && <b>{l.who}</b>}
    <span>{words.map((w, i) => <span key={i} className={i < n ? "on" : ""}>{w}{i < words.length - 1 ? " " : ""}</span>)}</span></p>;
}
function VoiceMenu({ vo, setVo, onReplay }: { vo: Voice; setVo: (v: Voice) => void; onReplay?: () => void }) {
  const seg = <T extends string>(label: string, val: T, opts: [T, string][], on: (v: T) => void) => <div className="ob-vrow"><span>{label}</span>
    <div className="ob-seg" role="group" aria-label={label}>{opts.map(([v, t]) => <button key={v} aria-pressed={v === val} onClick={() => on(v)}>{t}</button>)}</div></div>;
  return <div className="ob-vmenu ob-card sm" role="dialog" aria-label="Voice and subtitles">
    {seg("Voice-over", vo.voice, [["en", "English"], ["ne", "नेपाली"], ["off", "Off"]], v => setVo({ ...vo, voice: v }))}
    {seg("Subtitles", vo.subs, [["en", "English"], ["ne", "नेपाली"], ["off", "Off"]], v => setVo({ ...vo, subs: v }))}
    {seg("Sound effects", vo.fx ? "on" : "off", [["on", "On"], ["off", "Off"]], v => setVo({ ...vo, fx: v === "on" }))}
    {onReplay && <button className="ob-btn" onClick={onReplay}><I.replay />Replay this chapter</button>}
  </div>;
}

// ======================= welcome strip, day-one card, finale panel =======================
/** A round crop of the world: a chapter as seen in the strip and the chapter menu. */
const LENS: Record<ChapterId, [V, number]> = { welcome: [SHOT.office.at, 150], there: [[260, 0, -120], 1100], building: [SHOT.building.at, 200], park: [[60, 0, -100], 360],
  floor: [SHOT.l2.at, 170], desk: [SHOT.desk.at, 120], meet: [SHOT.meet.at, 110], ready: [SHOT.all.at, 420] };
function Lens({ id, size, lock }: { id: ChapterId; size: number; lock?: boolean }) {
  const [[x, y, z], w] = LENS[id], [cx, cy] = P(x, y, z);
  return <span className={`ob-lens${lock ? " lock" : ""}`} style={{ width: size, height: size }}>
    {/* a still copy, not <use>: a clone of the live world repaints with every traffic and ring frame, eight times over */}
    <svg className="ob-svg" viewBox={`${cx - w / 2} ${cy - w / 2} ${w} ${w}`} preserveAspectRatio="xMidYMid slice" aria-hidden><World /></svg>
    {lock && <span className="ob-lock"><I.lock /></span>}
  </span>;
}
function Ahead({ p, resume }: { p: Progress; resume: number }) {
  return <div className="ob-ahead" aria-label="The chapters ahead">
    <ol>{CHAPTERS.map((c, i) => <li key={c.id} data-s={i < p.max ? "done" : i === (resume || 0) ? "now" : "lock"} style={{ ["--i" as string]: i }}>
      <Lens id={c.id} size={40} lock={i > p.max && i > 0} /><span className="ob-ahead-tip" aria-hidden>{i + 1} · {c.name}</span><span className="sr">{i + 1}. {c.name}{i < p.max ? ", done" : ""}</span></li>)}</ol>
  </div>;
}
function DayCard({ hire, p }: { hire: O.Hire; p: Progress }) {
  const n = p.ticks.length, all = O.ITEMS.length;
  return <article className="ob-pass" data-ready={n === all || undefined} aria-label="Your day-one card">
    <header><span className="logo"><span className="logo-mark">h</span><span>human edge<i>.</i></span></span><span className="k">Day-one card</span></header>
    <div className="who"><b>{hire.name}</b></div>
    <div className="led"><Dots text={dayShort(hire.join)} p={2.6} /><Dots text={hhmm(C.arrive_by)} p={5.5} /></div>
    <dl>
      <div><dt>Where</dt><dd>{C.building}, {O.FLOOR}</dd></div>
      <div><dt>Getting in</dt><dd>{p.mode ? PARK[p.mode].chapter : "Not picked yet"}</dd></div>
      <div><dt>Ask for</dt><dd>{C.contact_name} · {C.contact_phone}</dd></div>
    </dl>
    <div className="prog"><span>Checklist</span><b>{n} / {all}</b><i style={{ ["--p" as string]: `${n / all * 100}%` }} /></div>
    {n === all && <span className="ob-stamp" aria-label="Ready">Ready</span>}
  </article>;
}
const FinalePlan = () => <aside className="ob-card ob-side" aria-label="Your first day">
  <section><h2 className="ob-h2">What the first day looks like</h2><ol className="ob-day">{O.FIRST_DAY.map((s, i) => <li key={i} style={{ ["--i" as string]: i }}>{s}</li>)}</ol></section>
  <section><h2 className="ob-h2">Good to know</h2><ul className="ob-good">{O.GOOD_TO_KNOW.map(s => <li key={s}>{s}</li>)}</ul></section>
</aside>;

// ======================= controller =======================
function Dock({ p, going, menu, blocked, msg, label, resume, sub, onMenu, onBack, backOff, onNext, hideNext }: {
  p: Progress; hideNext?: boolean; going: string; menu: boolean; blocked: boolean; msg: string; label: string; resume: number; sub: string; onMenu: () => void; onBack: () => void; backOff: boolean; onNext: () => void }) {
  const fin = p.at === FINALE, done = fin ? CHAPTERS.length : p.at, r = 17, c = 2 * Math.PI * r;
  const name = fin ? "Ready for day one" : resume ? "Welcome back" : p.at === 3 && p.mode ? PARK[p.mode].chapter : CHAPTERS[p.at].name;
  const line2 = fin ? `All ${CHAPTERS.length} chapters done` : resume ? `${p.max} of ${CHAPTERS.length} done · about ${O.mins(O.secsLeft(resume))} min left` : `Chapter ${p.at + 1} of ${CHAPTERS.length} · ${sub ? `${sub} · ` : ""}about ${O.mins(O.secsLeft(p.at))} min left`;
  return <nav className="ob-dock" aria-label="Chapter controls">
    <div className="ob-dk-l" aria-live="polite">
      {going ? <span className="ob-dk-walk"><Walker /><b>{going}…</b></span> : <>
        <span className="ob-ring" aria-hidden><svg className="arcs" viewBox="0 0 44 44" width="44" height="44"><defs><linearGradient id="og-ring" x1="0" x2="1"><stop offset="0" stopColor="#1e3cff" /><stop offset=".5" stopColor="#3fa9ff" /><stop offset="1" stopColor="#00e0ff" /></linearGradient></defs>
          <circle cx="22" cy="22" r={r} className="trk" /><circle cx="22" cy="22" r={r} className="arc" style={{ strokeDasharray: `${c * done / CHAPTERS.length} ${c}` }} /></svg>
          {fin ? <span className="ob-ring-ck"><I.check /></span> : <Dots text={String(p.at + 1).padStart(2, "0")} p={1.9} />}</span>
        <span className="ob-dk-t"><b>{name}</b><small>{line2}</small></span></>}
    </div>
    <button className="ob-dk-b" aria-label="Chapter menu" aria-expanded={menu} onClick={onMenu}><I.list /></button>
    <button className="ob-dk-b" aria-label="Back" disabled={backOff} onClick={onBack}><I.back /></button>
    {!fin && !hideNext && <button className="ob-dk-next" data-blocked={blocked || undefined} title={blocked ? msg : undefined} onClick={onNext}>{label}<Arrow /></button>}
  </nav>;
}
function ChapterMenu({ p, hire, onJump, onClose }: { p: Progress; hire: O.Hire; onJump: (i: number) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector<HTMLElement>("[aria-current], button:not(:disabled)")?.focus(); }, []);
  const fact = (id: ChapterId) => id === "welcome" ? `${dayShort(hire.join)} · arrive by ${C.arrive_by}` : id === "there" ? `Near the ${C.landmarks[0]}` : id === "building" ? C.building
    : id === "park" ? (p.mode ? PARK[p.mode].chapter : "Pick your way in") : id === "floor" ? O.FLOOR : id === "desk" ? `Ask for ${C.contact_name}` : id === "meet" ? `${O.score(p)} of 3 first time`
      : `${p.ticks.length} of ${O.ITEMS.length} ready`;
  return <div ref={ref} className="ob-card ob-menu" role="dialog" aria-label="Chapter menu">
    <header><b>Chapters</b><small>Progress saves as you go</small><button className="icon-btn" aria-label="Close chapter menu" onClick={onClose}><I.x /></button></header>
    <ol>{CHAPTERS.map((c, i) => { // the menu offers only what O.go allows
      const st = p.at === FINALE ? "done" : i === p.at ? "now" : i > p.max || O.go(p, i) === p ? "lock" : i < p.max && !O.blocker(i, p) ? "done" : "open";
      const stop = st === "lock" && i <= p.max ? CHAPTERS.find((_, k) => k >= p.at && k < i && O.blocker(k, p)) : undefined;
      return <li key={c.id} style={{ ["--i" as string]: i }}><button disabled={st === "lock"} aria-current={i === p.at ? "step" : undefined} onClick={() => onJump(i)} data-s={st}>
        <Lens id={c.id} size={40} lock={st === "lock"} />
        <span className="t"><b>{i + 1} · {c.name}</b><small>{stop ? `${stop.name} first` : st === "lock" ? "Locked" : st === "now" ? "You're here" : st === "open" ? O.blocker(i, p).replace(/\.$/, "") || "Reached" : fact(c.id)}</small></span>
        {st === "done" && <i className="ck"><I.check /></i>}</button></li>; })}</ol>
  </div>;
}

/** One printable page: where to go, who to ask for, what to bring. Reuses the report sheet and its print rules. */
function Summary({ hire, p, onClose }: { hire: O.Hire; p: Progress; onClose: () => void }) {
  const file = `day-one-${hire.name.toLowerCase().replace(/[^\w]+/g, "-")}`;
  return <Overlay xClose onClose={onClose} title={<span className="rep-title">Your day-one summary<small>One page: where to go, who to ask for, what to bring.</small></span>}>
    <div className="rep rep-preview">
      <div className="rep-pages"><article className="rep-sheet ob-sheet">
        <header className="rep-sheet-head"><div className="logo"><span className="logo-mark">h</span><span>human edge<i>.</i></span></div><div className="rep-meta">{hire.name} · {hire.team} team<br />First day {O.dayLong(hire.join)}</div></header>
        <h1>Your first day at HumanEdge</h1>
        <p className="rep-sub">Arrive by {C.arrive_by}. Office hours {C.start_time} to {C.end_time}, {C.work_days}.</p>
        <section><h2><span>Getting there</span></h2><dl className="rep-kpis">
          <div><dt>Building</dt><dd>{C.building}, {C.address}</dd></div>
          <div><dt>Nearby</dt><dd>{C.landmarks.join(", ")}</dd></div>
          <div><dt>Map</dt><dd>{C.lat} N, {C.lng} E</dd></div>
          <div><dt>Your way in</dt><dd>{p.mode ? `${PARK[p.mode].chapter}: ${PARK[p.mode].card[1]}` : "Not picked yet"}</dd></div>
          <div><dt>Office</dt><dd>HumanEdge, {O.FLOOR}</dd></div>
          <div><dt>Ask for</dt><dd>{C.contact_name} ({C.contact_role}) at the front desk</dd></div>
          <div><dt>Running late</dt><dd>Call {C.contact_phone}</dd></div>
        </dl></section>
        {O.CHECKLIST.map(g => <section key={g.group}><h2><span>{g.group}</span></h2><ul className="ob-sheet-list">{g.items.map(i => <li key={i.id} data-on={p.ticks.includes(i.id) || undefined}><i aria-hidden>{p.ticks.includes(i.id) ? "✓" : ""}</i>{i.t}</li>)}</ul></section>)}
        <section><h2><span>What the first day looks like</span></h2><ol className="ob-sheet-day">{O.FIRST_DAY.map(s => <li key={s}>{s}</li>)}</ol></section>
        <footer className="rep-sheet-foot"><span>HumanEdge onboarding</span><span>{p.ticks.length} of {O.ITEMS.length} ready</span></footer>
      </article></div>
      <footer className="rep-foot"><span className="muted">PDF · A4 · 1 page</span><div className="rep-actions">
        <button className="btn-primary" onClick={() => { const t = document.title; document.title = file; window.print(); document.title = t; }}><Icon.download />Download PDF</button></div></footer>
    </div>
  </Overlay>;
}
