import React, { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { fmtNum } from "./analytics/calc";

// ---------- data hook: loading / empty / error / ready ----------
export type Async<T> = { status: "loading" | "error" | "empty" | "ready"; data: T | null; retry: () => void };
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): Async<T> {
  const [state, set] = useState<{ status: Async<T>["status"]; data: T | null }>({ status: "loading", data: null });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let live = true;
    set(s => ({ ...s, status: "loading" }));
    fn().then(
      d => live && set({ status: d == null || (Array.isArray(d) && !d.length) ? "empty" : "ready", data: d }),
      () => live && set({ status: "error", data: null }),
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);
  return { ...state, retry: useCallback(() => setNonce(x => x + 1), []) };
}

// ---------- animated number ----------
export function CountUp({ value, format = (v: number) => Math.round(v).toLocaleString("en-US"), ms = 2200 }: { value: number; format?: (v: number) => string; ms?: number }) {
  const [v, setV] = useState(0);
  const from = useRef(0);
  const [ref, seen] = useSeen();
  useEffect(() => {
    if (!seen) return;
    const start = performance.now(), a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms), e = 1 - Math.pow(1 - p, 4);
      setV(a + (value - a) * e);
      if (p < 1) raf = requestAnimationFrame(tick); else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); from.current = value; };
  }, [value, ms, seen]);
  return <span ref={ref} className="count">{format(v)}</span>;
}

// ---------- delta (arrow + text, never colour alone) ----------
export function Delta({ pct, label }: { pct: number | null; label?: string }) {
  if (pct === null) return <span className="delta">—</span>;
  const up = pct >= 0;
  return <span className={`delta ${up ? "up" : "down"}`}>{up ? "▲" : "▼"} {Math.abs(pct).toFixed(1)}%{label ? ` ${label}` : ""}</span>;
}

// ---------- info popover (definition / formula) ----------
export function Info({ children, label }: { children: ReactNode; label: string }) {
  // shown on hover / keyboard focus via CSS (.info:hover, .info:focus-within)
  return (
    <span className="info">
      <button type="button" aria-label={`About ${label}`}><Icon.info /></button>
      <span className="info-pop" role="tooltip">{children}</span>
    </span>
  );
}

// tooltip body: plain-language meaning first, then how it's calculated
const LEVEL_BANDS = [["L1","0–20%"],["L2","21–40%"],["L3","41–60%"],["L4","61–80%"],["L5","81–100%"]];
export const Levels = () => <span className="ex-levels">{LEVEL_BANDS.map(([l, r]) => <span key={l}><b>{l}</b>{r}</span>)}</span>;

export function Explain({ what, how, note }: { what: ReactNode; how?: ReactNode; note?: ReactNode }) {
  return <>
    <span className="ex-label">What it shows</span><span className="ex-what">{what}</span>
    {how && <><span className="ex-label">How it's calculated</span><span className="ex-how">{how}</span></>}
    {note && <span className="ex-note">{note}</span>}
  </>;
}

// ---------- text: letters rise in on a spring; a new value first lifts the old one out ----------
// Framer "Text Out Anim" (spring 100/12, 20ms stagger, 10px rise, 1px blur; exit 0.25s ease-in, -5px).
// Stagger is capped so long text still lands within ~0.5s.
export function Txt({ text, delay = 0 }: { text: string; delay?: number }) {
  const [shown, setShown] = useState(text), [out, setOut] = useState(false);
  useEffect(() => {
    if (text === shown) return;
    setOut(true);
    const t = setTimeout(() => { setShown(text); setOut(false); }, 250 + shown.length * 4);
    return () => clearTimeout(t);
  }, [text, shown]);
  let n = 0;
  const st = Math.min(20, 480 / Math.max(1, shown.length));
  return <span key={shown} className={`txt${out ? " out" : ""}`} style={{ ["--st" as string]: `${st}ms`, ["--td" as string]: `${delay}ms` }}>
    <span className="sr">{shown}</span>
    {shown.split(" ").map((w, i) => <span key={i} aria-hidden>{i > 0 && " "}<span className="w">{[...w].map(ch => <span key={n} style={{ ["--c" as string]: n++ }}>{ch}</span>)}</span></span>)}
  </span>;
}

// ---------- segmented toggle ----------
export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, ReactNode][]; onChange: (v: T) => void; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{options.map(([v, l]) => <button key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}</div>;
}

// ---------- scroll reveal: true once the element first enters the viewport ----------
// Content renders at load (no mount cost while scrolling); CSS animations inside a card stay paused until it is seen.
// Card: marks data-seen on the element directly, so revealing a card costs no React re-render of its chart.
function useReveal() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.dataset.seen = ""; io.disconnect(); } }, { threshold: 0.15, rootMargin: "100000px 0px 0px 0px" });
    io.observe(el); return () => io.disconnect();
  }, []);
  return ref;
}
export function useSeen() {
  const ref = useRef<HTMLElement>(null), [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.15, rootMargin: "100000px 0px 0px 0px" }); // root extends far upward: scrolled-past cards count as seen
    io.observe(el); return () => io.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}

// ---------- card with the four states ----------
export function Card<T>({ title, sub, info, tools, q, skeleton = 220, i = 0, className = "", id, children }: {
  id?: string;
  title: ReactNode; sub?: ReactNode; info?: ReactNode; tools?: ReactNode; q: Async<T>; skeleton?: number; i?: number; className?: string; children: (d: NonNullable<T>) => ReactNode;
}) {
  const ref = useReveal();
  return (
    <section ref={ref} id={id} className={`card ${className}`} style={{ ["--i" as string]: i }} aria-busy={q.status === "loading"}>
      <header className="card-head">
        <div>
          <h3 className="card-title">{typeof title === "string" ? <Txt text={title} delay={120} /> : title}{info && <Info label={typeof title === "string" ? title : "metric"}>{info}</Info>}</h3>
          {sub && <p className="card-sub">{typeof sub === "string" ? <Txt text={sub} delay={260} /> : sub}</p>}
        </div>
        {tools && <div className="card-tools">{tools}</div>}
      </header>
      {q.status === "loading" && <div className="skel" style={{ height: skeleton }} />}
      {q.status === "empty" && <div className="state" style={{ minHeight: skeleton }}><strong>No activity in this period</strong><span>Try a wider date range.</span></div>}
      {q.status === "error" && <div className="state" style={{ minHeight: skeleton }}><strong>Couldn't load this data</strong><button className="btn-ghost" onClick={q.retry}>Retry</button></div>}
      {q.status === "ready" && q.data != null && children(q.data as NonNullable<T>)}
    </section>
  );
}

// ---------- ranked bars ----------
export function Bars({ rows, color, max }: { rows: { label: string; value: number | null; text: string; sub?: string; highlight?: string }[]; color: string; max: number }) {
  return (
    <div className="bars">
      {rows.map((r, i) => {
        const c = color;
        return (
          <div className="bar-row" key={r.label} style={{ ["--c" as string]: c }}>
            <span className="label" title={r.label}><span className="swatch" />{r.label}{r.highlight && <span className="chip warn">{r.highlight}</span>}</span>
            <div className="bar-track" role="img" aria-label={`${r.label}: ${r.text}`}>
              <div className="bar-fill" style={{ width: `${((r.value ?? 0) / max) * 100}%`, background: "var(--c)", ["--i" as string]: i }} />
            </div>
            <span className="bar-val"><b>{r.text}</b>{r.sub && <small>({r.sub})</small>}</span>
          </div>
        );
      })}
    </div>
  );
}

// Outfit has no "→" glyph, so draw it instead of falling back to a system font.
export const Arrow = () => <svg className="arrow" viewBox="0 0 16 16" width="0.9em" height="0.9em" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-label="to"><path d="M3 8h10M9 4l4 4-4 4" /></svg>;

// ---------- icons (stroke, 24 grid) ----------
const I = (d: ReactNode) => () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
export const Icon = {
  info: I(<><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>),
  users: I(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5" /></>),
  grid: I(<><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>),
  book: I(<><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" /><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" /></>),
  chart: I(<><path d="M3 3v18h18" /><path d="m7 15 4-4 3 3 5-6" /></>),
  trophy: I(<><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8.5 21h7M10 17h4" /></>),
  test: I(<><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h3" /></>),
  calendar: I(<><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>),
  bell: I(<><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>),
  bulb: I(<><path d="M9 18h6M10 21.5h4M12 2.5a6.5 6.5 0 0 0-3.5 12V17h7v-2.5a6.5 6.5 0 0 0-3.5-12z" /></>),
  more: I(<><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></>),
  gear: I(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>),
  download: I(<path d="M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5M4 17v2.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V17" />),
  menu: I(<path d="M4 6h16M4 12h11M4 18h16" />),
  chat: I(<path d="M4 5h16v11H8l-4 4z" />),
  collapse: I(<path d="m11 17-5-5 5-5M18 17l-5-5 5-5" />),
  target: I(<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>),
};

// ---------- overlay: drawer / modal ----------
export function Overlay({ title, onClose, side, children, xClose }: { title: ReactNode; onClose: () => void; side?: boolean; children: ReactNode; xClose?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k);
  }, [onClose]);
  return createPortal(
    <div className="scrim" onPointerDown={e => e.target === e.currentTarget && onClose()}>
      <div className={side ? "drawer" : "modal"} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : "Details"}>
        <header className="card-head"><h3 className="card-title">{title}</h3>{xClose
          ? <button className="icon-btn" onClick={onClose} autoFocus aria-label="Close"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M18 6 6 18M6 6l12 12" /></svg></button>
          : <button className="btn-ghost" onClick={onClose} autoFocus>Close</button>}</header>
        {children}
      </div>
    </div>, document.body);
}

/** Download rows as a CSV file (first row = header). */
export function downloadCsv(file: string, rows: unknown[][]) {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(esc).join(",")).join("\n")], { type: "text/csv" }));
  a.download = file;
  a.click();
}

export const toast = (m: string) => window.dispatchEvent(new CustomEvent("toast", { detail: m }));

// ---------- table with search, sort, pagination ----------
export type Col<R> = { h: string; v: (r: R) => string | number; cell?: (r: R) => ReactNode; sort?: boolean };
// query: pass it to drive search from outside (e.g. the card header); the built-in search box is then hidden.
export function DataTable<R>({ rows, cols, size = 6, sort0 = -1, desc0 = false, extra, label, query, onRow }: { rows: R[]; cols: Col<R>[]; size?: number; sort0?: number; desc0?: boolean; extra?: ReactNode; label: string; query?: string; onRow?: (r: R) => void }) {
  const [q, setQ] = useState(""), [page, setPage] = useState(0), [sort, setSort] = useState({ i: sort0, desc: desc0 });
  useEffect(() => setPage(0), [query]);
  const t = (query ?? q).trim().toLowerCase();
  let view = t ? rows.filter(x => cols.some(c => String(c.v(x)).toLowerCase().includes(t))) : rows;
  if (sort.i >= 0) { const c = cols[sort.i]; view = [...view].sort((a, b) => { const x = c.v(a), y = c.v(b); return (x < y ? -1 : x > y ? 1 : 0) * (sort.desc ? -1 : 1); }); }
  const last = Math.max(0, Math.ceil(view.length / size) - 1), p = Math.min(page, last);
  return <>
    {query === undefined && <div className="table-tools"><input className="sel search" type="search" placeholder="Search" aria-label={`Search ${label}`} value={q} onChange={e => { setQ(e.target.value); setPage(0); }} />{extra}</div>}
    <div className="table-wrap">
      <table aria-label={label}>
        <thead><tr>{cols.map((c, i) => <th key={c.h} aria-sort={sort.i === i ? (sort.desc ? "descending" : "ascending") : undefined}>
          {c.sort ? <button className="th-btn" onClick={() => setSort(s => ({ i, desc: s.i === i ? !s.desc : false }))}>{c.h}<span aria-hidden>{sort.i === i ? (sort.desc ? "↓" : "↑") : ""}</span></button> : c.h}</th>)}</tr></thead>
        <tbody>{view.slice(p * size, p * size + size).map((r, k) => <tr key={`${p}-${sort.i}-${sort.desc}-${k}`} style={{ ["--r" as string]: k, cursor: onRow ? "pointer" : undefined }} {...(onRow && { tabIndex: 0, onClick: () => onRow(r), onKeyDown: (e: React.KeyboardEvent) => e.key === "Enter" && onRow(r) })}>{cols.map(c => <td key={c.h}>{c.cell ? c.cell(r) : c.v(r)}</td>)}</tr>)}
          {!view.length && <tr><td colSpan={cols.length} className="muted center-text">No matching rows</td></tr>}</tbody>
      </table>
    </div>
    <div className="pager"><span className="muted">{view.length ? `${p * size + 1}–${Math.min(view.length, p * size + size)} of ${fmtNum(view.length)}` : "0 results"}</span>
      {last > 0 && <nav className="pages" aria-label={`${label} pages`}>
        <button disabled={p === 0} onClick={() => setPage(p - 1)} aria-label="Previous page">‹</button>
        {/* window of up to 5 page numbers around the current page */}
        {Array.from({ length: Math.min(5, last + 1) }, (_, i) => Math.min(Math.max(0, p - 2), Math.max(0, last - 4)) + i).map(n =>
          <button key={n} aria-current={n === p ? "page" : undefined} onClick={() => setPage(n)}>{n + 1}</button>)}
        <button disabled={p >= last} onClick={() => setPage(p + 1)} aria-label="Next page">›</button>
      </nav>}</div>
  </>;
}
