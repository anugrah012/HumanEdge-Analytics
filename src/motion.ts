// Spring motion, ported from designbookmark.com/motion-src/shared/motion.js (same integrator, same
// stiffness/damping as its tokens.css). Watches the DOM, so every control below animates without wiring:
//   .seg .tabs .pages   rubber pill/underline: two edges on separate springs (Rubber Dock: lead 640 38, trail 150 16)
//   .nav .gap-pdoms     highlight shifts to the picked row (Sidebar Collapse: 380 28)
//   .vc-stepper         same shift, sideways, on the nav spring
//   .switch             knob stretches while it travels, lands with a bounce (Toggle Switch: 320 18, stretch 300 20)
//   .shell              sidebar collapse: width 260 24, arrow 300 22, labels 300 26 cascading in on open
// CSS paints the marks from the variables set here (styles.css, "Motion").
type Sp = { x: number; v: number; t: number; k: number; c: number };
type Comp = { springs: Sp[]; target: () => void; render: () => void };

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const S = (x: number, k = 400, c = 30): Sp => ({ x, v: 0, t: x, k, c: reduce ? 2 * Math.sqrt(k) : c });
const tune = (s: Sp, [k, c]: readonly number[]) => { s.k = k; s.c = reduce ? 2 * Math.sqrt(k) : c; };
const step = (s: Sp, dt: number) => { const a = -s.k * (s.x - s.t) - s.c * s.v; s.v += a * dt; s.x += s.v * dt; };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const set = (el: HTMLElement, k: string, v: string) => el.style.setProperty(k, v);
const LEAD = [640, 38] as const, TRAIL = [150, 16] as const, SHIFT = [380, 28] as const, NAV = [170, 22] as const; // nav: slower glide, still a soft settle

const comps = new Map<HTMLElement, Comp>();
let raf = 0, last = 0;
function loop(now: number) {
  const dt = Math.min((now - last) / 1000, 1 / 30); last = now;
  let moving = false;
  for (const [el, c] of comps) {
    if (!el.isConnected) { comps.delete(el); continue; }
    for (let i = 0; i < 4; i++) c.springs.forEach(s => step(s, dt / 4));
    if (c.springs.some(s => Math.abs(s.x - s.t) > .005 || Math.abs(s.v) > .01)) moving = true;
    else c.springs.forEach(s => { s.x = s.t; s.v = 0; });
    c.render();
  }
  raf = moving ? requestAnimationFrame(loop) : 0;
}
const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };

const ACTIVE = ':scope > [aria-pressed="true"], :scope > [aria-selected="true"], :scope > [aria-current], :scope > [aria-checked="true"]';

function rubber(el: HTMLElement): Comp {
  const L = S(0), R = S(0);
  let first = true;
  return {
    springs: [L, R],
    target() {
      const a = el.querySelector<HTMLElement>(ACTIVE);
      set(el, "--po", a ? "1" : "0");
      if (!a || !a.offsetWidth) return;
      const ext = parseFloat(getComputedStyle(el).getPropertyValue("--tab-ext")) || 0, cs = getComputedStyle(a);
      const l = a.offsetLeft - ext, r = a.offsetLeft + a.offsetWidth + ext;
      set(el, "--pt", `${a.offsetTop}px`); set(el, "--ph", `${a.offsetHeight}px`);
      set(el, "--pc", cs.getPropertyValue("--pill").trim() || "var(--primary-500)");
      set(el, "--pr", cs.getPropertyValue("--pill-ring").trim() || "transparent");
      if (first) { first = false; L.x = L.t = l; R.x = R.t = r; return; }
      if (l === L.t && r === R.t) return;
      // the edge facing the move is stiff, the other lags: the pill stretches like rubber
      const fwd = l + r > L.t + R.t;
      tune(L, fwd ? TRAIL : LEAD); tune(R, fwd ? LEAD : TRAIL);
      L.t = l; R.t = r;
    },
    render() {
      const w = Math.max(R.x - L.x, 4), base = Math.max(R.t - L.t, 1);
      set(el, "--l", `${L.x.toFixed(2)}px`); set(el, "--w", `${w.toFixed(2)}px`);
      set(el, "--sy", clamp(1 / Math.sqrt(w / base), .66, 1.1).toFixed(3)); // area preserving: long = thin
    },
  };
}

function slider(el: HTMLElement, sp: readonly [number, number] = SHIFT): Comp {
  const T = S(0, ...sp), B = S(0, ...sp);
  let first = true;
  return {
    springs: [T, B],
    target() {
      const a = el.querySelector<HTMLElement>(ACTIVE);
      set(el, "--po", a ? "1" : "0");
      if (!a) return;
      const t = a.offsetTop, b = t + a.offsetHeight;
      if (first) { first = false; T.x = T.t = t; B.x = B.t = b; }
      T.t = t; B.t = b;
    },
    render() { set(el, "--t", `${T.x.toFixed(2)}px`); set(el, "--hh", `${(B.x - T.x).toFixed(2)}px`); },
  };
}

// horizontal shift (Video Courses stepper): the glass slides to the current step, both edges on the nav spring (no stretch)
function hslider(el: HTMLElement): Comp {
  const L = S(0, ...NAV), R = S(0, ...NAV);
  let first = true;
  return {
    springs: [L, R],
    target() {
      const a = el.querySelector<HTMLElement>("[aria-current]");
      set(el, "--po", a ? "1" : "0");
      if (!a || !a.offsetWidth) return;
      const l = a.offsetLeft, r = l + a.offsetWidth;
      set(el, "--pt", `${a.offsetTop}px`); set(el, "--ph", `${a.offsetHeight}px`);
      if (first) { first = false; L.x = l; R.x = r; }
      L.t = l; R.t = r;
    },
    render() { set(el, "--l", `${L.x.toFixed(2)}px`); set(el, "--w", `${(R.x - L.x).toFixed(2)}px`); },
  };
}

function toggle(el: HTMLElement): Comp {
  const track = el.querySelector<HTMLElement>(".switch-track");
  const on = () => el.getAttribute("aria-checked") === "true";
  let was = on();
  const P = S(+was, 320, 18), G = S(0, 300, 20);
  return {
    springs: [P, G],
    target() {
      if (on() === was) return;
      was = on(); P.t = +was; G.t = 0; G.v = 60; // kick the stretch: the knob grows long toward where it is going
    },
    render() {
      if (!track) return;
      const g = clamp(G.x, 0, 1) * 6, p = clamp(P.x, 0, 1);
      set(track, "--kw", `${(14 + g).toFixed(2)}px`);
      set(track, "--kx", `${(was ? P.x * 12 - g * p : P.x * 12).toFixed(2)}px`);
      set(track, "--on", `${(p * 100).toFixed(1)}%`);
    },
  };
}

function shell(el: HTMLElement): Comp {
  const shut = () => el.hasAttribute("data-collapsed");
  let was = shut();
  const W = S(was ? 76 : 230, 260, 24), R = S(+was, 300, 22);
  const labels = [...el.querySelectorAll<HTMLElement>(".sidebar .lb")].map(e => ({ e, s: S(+!was, 300, 26) }));
  return {
    springs: [W, R, ...labels.map(l => l.s)],
    target() {
      if (shut() === was) return;
      was = shut(); W.t = was ? 76 : 230; R.t = +was;
      // closing: all labels fade together; opening: they read in one after another
      labels.forEach((l, i) => was ? (l.s.t = 0) : setTimeout(() => { if (!shut()) { l.s.t = 1; kick(); } }, 60 + i * 40));
    },
    render() {
      // FLIP: the grid jumps to the final width once (one reflow); per frame only the sidebar width
      // and the main column's transform change, so charts don't re-layout on every frame.
      // (vars on .shell would restyle the whole page every frame: write them only when they change, or on the leaf)
      const side = el.querySelector<HTMLElement>(".sidebar"), main = el.querySelector<HTMLElement>(".main"), off = W.x - W.t;
      if (el.style.getPropertyValue("--sidebar-w") !== `${W.t}px`) set(el, "--sidebar-w", `${W.t}px`);
      const ico = el.querySelector<HTMLElement>(".collapse-ico .ai");
      if (ico) ico.style.transform = `rotate(${(180 * R.x).toFixed(2)}deg)`;
      if (side) side.style.width = `${W.x.toFixed(2)}px`;
      if (main) main.style.transform = Math.abs(off) < .5 ? "" : `translateX(${off.toFixed(2)}px)`;
      labels.forEach(({ e, s }) => { const o = clamp(s.x, 0, 1); e.style.opacity = o.toFixed(3); e.style.transform = `translateX(${((1 - o) * -10).toFixed(2)}px)`; });
    },
  };
}

const KINDS: [string, (el: HTMLElement) => Comp][] = [[".seg, .tabs, .pages", rubber], [".nav", el => slider(el, NAV)], [".gap-pdoms", el => slider(el)], [".vc-stepper", hslider], [".switch", toggle], [".shell", shell]];
function scan() {
  for (const [sel, make] of KINDS) document.querySelectorAll<HTMLElement>(sel).forEach(el => {
    let c = comps.get(el);
    if (!c) { comps.set(el, c = make(el)); c.target(); c.render(); } else c.target();
  });
  kick();
}

// ---------- letters everywhere ----------
// Every piece of text gets the same per-letter rise as <Txt> (ui.tsx), applied to the DOM so no component needs wiring.
// React-safe: React's own text node stays where it is (emptied) and the letters sit right after it, so React's
// updates (nodeValue / textContent) and removals still find their node; the observer re-splits or cleans up after.
const SKIP = ".nosplit, .txt, .tip, .sr, .count, svg, script, style, select, option, textarea, input, .toast, .rep-sheet";
const owned = new WeakMap<Text, Node[]>(), self = new WeakMap<Text, number>();
function letters(t: Text) {
  const el = t.parentElement, text = t.nodeValue ?? "";
  if (!el) return;
  if (!text.trim()) return; // already split (or blank): leave its letters alone
  if (el.closest(SKIP)) return;
  if (/[\u0900-\u097F]/.test(text)) return; // Devanagari: letters join into one shape, splitting them breaks the script
  owned.get(t)?.forEach(n => (n as ChildNode).remove());
  const sr = document.createElement("span"); sr.className = "sr"; sr.dataset.ch = "1"; sr.textContent = text;
  const box = document.createElement("span"); box.className = "txt"; box.dataset.ch = "1"; box.setAttribute("aria-hidden", "true");
  box.style.setProperty("--st", `${Math.min(20, 480 / text.length)}ms`);
  let n = 0;
  text.split(/(\s+)/).forEach(w => {
    if (!w) return;
    if (!w.trim()) { box.append(w); return; }
    const ws = document.createElement("span"); ws.className = "w";
    for (const ch of w) { const c = document.createElement("span"); c.style.setProperty("--c", String(n++)); c.textContent = ch; ws.append(c); }
    box.append(ws);
  });
  t.after(sr, box);
  owned.set(t, [sr, box]);
  self.set(t, (self.get(t) ?? 0) + 1); // the next characterData record on t is this emptying, not React
  t.nodeValue = "";
}
function lettersIn(root: Node) {
  if (root.nodeType === 3) { letters(root as Text); return; }
  if (!(root instanceof Element) || root.closest("[data-ch]")) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const all: Text[] = [];
  for (let t = w.nextNode(); t; t = w.nextNode()) all.push(t as Text);
  all.forEach(letters);
}

export function startMotion() {
  const w = window as { motionOn?: boolean };
  if (w.motionOn) return; // a hot reload re-runs main.tsx: keep one observer
  w.motionOn = true;
  let q = 0;
  const later = () => { q ||= requestAnimationFrame(() => { q = 0; scan(); }); };
  new MutationObserver(later).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-pressed", "aria-selected", "aria-current", "aria-checked", "data-collapsed"] });
  addEventListener("resize", later);
  document.fonts?.ready.then(later);
  later();
  const main = () => document.querySelector(".main");
  new MutationObserver(rs => { for (const r of rs) {
    if (r.type === "characterData") {
      const t = r.target as Text, k = self.get(t) ?? 0;
      if (k) { self.set(t, k - 1); continue; }
      if (!t.nodeValue) owned.get(t)?.forEach(o => (o as ChildNode).remove()); // React emptied it
      else letters(t);
    } else {
      r.removedNodes.forEach(n => n.nodeType === 3 && owned.get(n as Text)?.forEach(o => (o as ChildNode).remove()));
      r.addedNodes.forEach(lettersIn);
    }
  } }).observe(document.body, { subtree: true, childList: true, characterData: true });
  const first = () => { const m = main(); m ? lettersIn(m) : requestAnimationFrame(first); };
  first();
}
