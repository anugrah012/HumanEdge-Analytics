// Main action buttons only ([data-burst]: Analytics Export, KSA Download Report).
// Hover (after newtail.framer.website): a fine grid of plus marks behind the label ripples outward from the
// cursor and brightens near it; the edge light sits where the cursor is. Click: the button bounces.
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Click feedback: the button hops. Resolves when the action should follow. */
export function burst(el: HTMLElement, _e?: unknown) {
  if (reduce) return Promise.resolve();
  el.animate([{ translate: "0 0" }, { translate: "0 -8px", offset: .3 }, { translate: "0 3px", offset: .6 }, { translate: "0 -1px", offset: .8 }, { translate: "0 0" }],
    { duration: 620, easing: "cubic-bezier(.3, 0, .2, 1)" });
  return new Promise<void>(res => setTimeout(res, 240));
}

// ---------- hover: dot grid that reacts to the cursor ----------
const GAP = 6;
function wave(b: HTMLElement) {
  let cv = b.querySelector<HTMLCanvasElement>(":scope > canvas.wave");
  if (!cv) { cv = document.createElement("canvas"); cv.className = "wave"; cv.setAttribute("aria-hidden", "true"); b.prepend(cv); }
  if (cv.dataset.on) return; // still drawing (fading out): it picks the cursor up again
  cv.dataset.on = "1";
  const c = cv, g = c.getContext("2d")!, d = Math.min(devicePixelRatio, 2);
  const w = b.offsetWidth, h = b.offsetHeight; c.width = w * d; c.height = h * d;
  let mx = w / 2, my = h / 2, tx = mx, ty = my, near = 0; // smoothed cursor, and how strongly it is felt (0..1)
  const move = (e: PointerEvent) => { const r = b.getBoundingClientRect(); tx = e.clientX - r.left; ty = e.clientY - r.top; };
  b.addEventListener("pointermove", move);
  const t0 = performance.now();
  const frame = (now: number) => {
    const hov = b.matches(":hover");
    if (!hov && getComputedStyle(c).opacity === "0") { delete c.dataset.on; b.removeEventListener("pointermove", move); return; }
    const t = (now - t0) / 1000;
    mx += (tx - mx) * .14; my += (ty - my) * .14; near += ((hov ? 1 : 0) - near) * .08;
    b.style.setProperty("--ba", `${(t * 120 % 360).toFixed(1)}deg`); // edge light travels round on its own, one lap every 3s
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); g.fillStyle = "#e4eaff";
    for (let y = GAP / 2; y < h; y += GAP) for (let x = GAP / 2; x < w + GAP; x += GAP) {
      const vx = x - mx, vy = y - my, r = Math.hypot(vx, vy) || 1, fall = Math.exp(-r / 34) * near;
      const rip = Math.sin(r * .32 - t * 7) * 2.4 * fall;                    // rings rolling out from the cursor
      const amb = Math.sin(x * .05 - t * 1.3 + y * .08) * .8;                // a slow drift so it never sits still
      const px = x + vx / r * rip, py = y + vy / r * rip + amb;
      g.globalAlpha = .14 + .5 * fall + .18 * Math.max(0, rip / 2.4);       // brighter near the cursor and on crests
      g.fillRect(px - .75, py - .25, 1.5, .5); g.fillRect(px - .25, py - .75, .5, 1.5); // a tiny plus
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

export function startBurst() {
  addEventListener("pointerover", e => {
    const b = (e.target as Element).closest?.<HTMLElement>("[data-burst]");
    if (b && !reduce && !(e.relatedTarget instanceof Node && b.contains(e.relatedTarget))) wave(b);
  });
}
