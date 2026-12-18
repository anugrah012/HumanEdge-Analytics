// AI form-fill sound, synthesised with Web Audio (no files). Picked in the sound lab ("Thinking pulse"):
//   type   soft key ticks (typing bus, 65%)
//   tock   low warm tock as form fields finish, at most one per TOCK_GAP (secondary bus)
//   pulse  faint C5/E5 pulse when the segmented tabs (Content Type) land or the correct option is picked (secondary bus, 60%)
//   done   a resolve chord at the end (secondary bus)
let ctx: AudioContext | null = null, out: GainNode | null = null, typ: GainNode | null = null, sec: GainNode | null = null, verb: ConvolverNode | null = null, noise: AudioBuffer | null = null;
let pulse = false, next = 0, quiet = 0, muted = false;
const TOCK_GAP = 1.4; // seconds of silence after a tock; lower = more frequent

/** Call from a click: browsers only allow audio to start inside a user gesture. */
export function unlock() {
  if (ctx) { ctx.resume(); return; }
  ctx = new AudioContext();
  out = ctx.createGain(); out.gain.value = muted ? 0 : 0.8;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
  out.connect(comp).connect(ctx.destination);
  typ = ctx.createGain(); typ.gain.value = 0.65; typ.connect(out);
  sec = ctx.createGain(); sec.gain.value = 0.6; sec.connect(out);
  // short room reverb: decaying noise impulse, secondary layer only
  const len = ctx.sampleRate * 1.2, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.5); }
  verb = ctx.createConvolver(); verb.buffer = ir;
  const wet = ctx.createGain(); wet.gain.value = 0.25; verb.connect(wet).connect(sec);
  noise = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate);
  const n = noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
}

/** Play a sound file, a little louder than an <audio> element can (volume caps at 1). Decoded straight into Web Audio
 *  (like the synthesised sounds), not routed through an <audio> element: in the single-file export the file is a data: URL
 *  on a page opened from disk, where a MediaElementSource can come out silent. Decoded once, then reused. */
const decoded = new Map<string, Promise<AudioBuffer>>();
export function play(url: string, gain = 1.4) {
  if (!ctx) return;
  const c = ctx;
  if (!decoded.has(url)) decoded.set(url, fetch(url).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)));
  decoded.get(url)!.then(buf => {
    const src = c.createBufferSource(), g = c.createGain(); g.gain.value = gain;
    src.buffer = buf; src.connect(g).connect(c.destination); src.start();
  }).catch(() => {});
}

function tone(f: number, t: number, peak: number, d: number, a: number, wet = true) {
  const o = ctx!.createOscillator(), g = ctx!.createGain();
  o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(sec!); if (wet) g.connect(verb!); o.start(t); o.stop(t + d + 0.05);
}

export function start() { if (ctx && !pulse) { pulse = true; next = 0; quiet = 0; } }

/** Low warm "tock" (G3 + a touch of G4, dry) as a field finishes; skipped while quiet, so it never turns into a drum beat. */
export function tock() { if (!ctx || !pulse || ctx.currentTime < quiet) return; const t = ctx.currentTime; quiet = t + TOCK_GAP; tone(196, t, 0.06, 0.18, 0.003, false); tone(392, t, 0.015, 0.08, 0.003, false); }

/** One faint C5/E5 pulse, for the segmented tabs and the correct-option pick. The form calls it off the same frame as the text, so it matches what's on screen. */
export function beat() { if (!ctx || !pulse) return; const t = ctx.currentTime; quiet = Math.max(quiet, t + 0.8); /* keep tocks off the pulse */ tone(523.25, t, 0.012, 0.7, 0.08); tone(659.25, t + 0.4, 0.01, 0.7, 0.08); }

/** One key tick. Call every frame while a field is typing; it paces itself (45–80ms apart). */
export function type() {
  if (!ctx || !pulse) return;
  const t = ctx.currentTime;
  if (t < next) return;
  next = t + 0.045 + Math.random() * 0.035;
  const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise; src.playbackRate.value = 0.9 + Math.random() * 0.3;
  bp.type = "bandpass"; bp.frequency.value = 2600 + Math.random() * 1400; bp.Q.value = 1.4;
  const v = 0.06 + Math.random() * 0.03;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
  src.connect(bp).connect(g).connect(typ!); src.start(t); src.stop(t + 0.04);
  // tiny pitched body under the click, so it reads as a soft key, not static
  const o = ctx.createOscillator(), og = ctx.createGain();
  o.frequency.value = 520 + Math.random() * 60;
  og.gain.setValueAtTime(0.03, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
  o.connect(og).connect(typ!); o.start(t); o.stop(t + 0.03);
}

/** iOS-style "tink" as a build step completes: a bright, short glassy tick (A6 + E7 partial, ~120ms). Not tied to the form-fill pulse. */
export function tick() { if (!ctx) return; const t = ctx.currentTime; tone(1760, t, 0.05, 0.12, 0.002); tone(2637, t, 0.018, 0.07, 0.002, false); }

function bell(f: number, t: number, v: number) {
  // two partials (1x, 2.76x) decaying at different rates: a soft glass bell
  [[1, v, 1.6], [2.76, v * 0.35, 0.6]].forEach(([m, a, d]) => {
    const o = ctx!.createOscillator(), g = ctx!.createGain();
    o.type = "sine"; o.frequency.value = f * m;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(sec!); g.connect(verb!); o.start(t); o.stop(t + d + 0.05);
  });
}

/** Fill ended. done = finished (plays the resolve), false = skipped or closed (just fades). */
export function stop(done: boolean) {
  if (!ctx || !pulse) return;
  const t = ctx.currentTime;
  pulse = false;
  if (done) [440, 554.37, 659.25, 880].forEach((f, i) => bell(f, t + i * 0.07, 0.05));
}

/** Bubble pop: opening the refine box, sending a comment, undo. A short rising blip. */
export function pop() {
  if (!ctx) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(1250, t + .07);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.07, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + .11);
  o.connect(g).connect(sec!); o.start(t); o.stop(t + .14);
}

/** A choice was picked (chip, radio, toggle): a soft two-note blip on the same C/G as the form fill's pulse, no fill needed. */
export function select() {
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(523.25, t, .035, .28, .005); tone(783.99, t + .055, .03, .34, .005);
}

/** A refine was applied: a quick rising sparkle over a soft low body. Different from the fill's resolve chord on purpose. */
export function applied() {
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(261.63, t, .05, .5, .01, false);
  [1318.5, 1661.2, 1975.5, 2637].forEach((f, i) => bell(f, t + .04 + i * .05, .03));
}

// ---------- onboarding walk (src/onboard.tsx): additive, nothing above changes ----------
/** Sound off/on for every synthesised sound (they all run through `out`). */
export function setMuted(m: boolean) { muted = m; if (out) out.gain.value = m ? 0 : 0.8; }
let hissBuf: AudioBuffer | null = null;
function hiss(t: number, d: number, f0: number, f1: number, v: number) {
  if (!hissBuf) { hissBuf = ctx!.createBuffer(1, ctx!.sampleRate, ctx!.sampleRate); const n = hissBuf.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1; }
  const src = ctx!.createBufferSource(), bp = ctx!.createBiquadFilter(), g = ctx!.createGain();
  src.buffer = hissBuf; bp.type = "bandpass"; bp.Q.value = .9;
  bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * .45); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  src.connect(bp).connect(g).connect(sec!); src.start(t); src.stop(t + d + .05);
}
/** The camera moves to the next room: a soft air sweep. */
export function whoosh() { if (ctx) hiss(ctx.currentTime, .9, 280, 1500, .07); }
function drop(t: number, v: number) {
  const o = ctx!.createOscillator(), g = ctx!.createGain();
  o.frequency.setValueAtTime(1150, t); o.frequency.exponentialRampToValueAtTime(520, t + .09);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + .3);
  o.connect(g).connect(sec!); g.connect(verb!); o.start(t); o.stop(t + .35);
}
/** A way in is picked: a water drop and two fading echoes, one per ring of the ripple. */
export function ripple() { if (!ctx) return; const t = ctx.currentTime; drop(t, .08); drop(t + .16, .035); drop(t + .32, .015); }
/** A fact lights up on its dot-matrix plate: a quick run of LED clicks, after `wait` seconds. */
export function led(wait = 0) {
  if (!ctx) return;
  for (let i = 0; i < 12; i++) {
    const t = ctx.currentTime + wait + i * .028 + Math.random() * .01, src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise; bp.type = "bandpass"; bp.frequency.value = 3400 + Math.random() * 1200; bp.Q.value = 2;
    g.gain.setValueAtTime(.035, t); g.gain.exponentialRampToValueAtTime(.0001, t + .02);
    src.connect(bp).connect(g).connect(typ!); src.start(t); src.stop(t + .03);
  }
}
/** The lift rides up: a soft rising glide, then a floor chime. */
export function rise(wait = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + wait, o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(330, t); o.frequency.exponentialRampToValueAtTime(660, t + 1.3);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.03, t + .3); g.gain.exponentialRampToValueAtTime(.0001, t + 1.4);
  o.connect(g).connect(sec!); o.start(t); o.stop(t + 1.45);
  bell(1318.5, t + 1.35, .04);
}
/** A wrong answer: a low, soft thud (never a buzzer). */
export function thud(wait = 0) { if (!ctx) return; const t = ctx.currentTime + wait; tone(150, t, .08, .22, .004, false); tone(98, t, .05, .26, .004, false); }
/** The READY stamp lands: a thud and a bright bell. */
export function stamp(wait = 0) { if (!ctx) return; thud(wait); bell(1760, ctx.currentTime + wait + .04, .035); }
