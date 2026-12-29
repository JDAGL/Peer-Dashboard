// Quarter in Review tab: an animated walk-through of one period, measure by measure.
// Each measure plays in three steps: Ascot alone -> Ascot within its cohort -> Ascot within the full peer group
// (with peer median and mean). An optional context note (with its source) shows on the last step.
//
// Figures come from the same engines as the other tabs, so nothing here is calculated differently:
//   engine.js compute() for the selected view (Quarterly / YTD / TTM / Annual); BVPS growth is year over year, as on
//   Results Snapshot, and the light bar adds twelve months of dividends per share from the capital workbook.
// Ascot is read from the tracker's ASCOT tab.
// Medians, means and ranks follow Results Snapshot: older half-years and part-period figures are shown but not counted.
// Ascot is never included in the medians and means.
import { compute, counts } from "./engine.js";
import { COHORTS } from "./reserves_summary.js";

const NS = "http://www.w3.org/2000/svg";
const isNum = (v) => typeof v === "number" && !isNaN(v);
const HALF = new Set(["BEZ", "HSX", "LRE", "CRE"]);
export const SELF_COHORT = "bm";   // the cohort Ascot is compared with in the middle step (Bermuda & reinsurance)
const COL = { self: "#272169", cohort: "#1baf7a", peer: "#b9b7ae", peerDim: "#d9d7cf", ink: "#0b0b0b", ink2: "#52514e", muted: "#898781", grid: "#e1e0d9" };

// better: "low" = lower is better (sorted ascending); "high" = higher is better.
export const RECAP_MEASURES = [
  { k: "gpwGrowth", label: "Premium growth", long: "Gross premiums written (GPW) growth, year over year (‡ = net premiums written where gross is not disclosed)", better: "high", src: "tracker" },
  { k: "cr", label: "Combined ratio", long: "Combined ratio", better: "low", src: "tracker" },
  { k: "lr", label: "Loss ratio", long: "Loss ratio", better: "low", src: "tracker" },
  { k: "catr", label: "Catastrophe losses", long: "Catastrophe losses, points of net premiums earned (NPE)", better: "low", src: "tracker" },
  { k: "pydr", label: "Prior-year development", long: "Prior-year development (PYD), points of NPE (negative = favorable)", better: "low", src: "tracker" },
  { k: "er", label: "Expense ratio", long: "Expense ratio", better: "low", src: "tracker" },
  { k: "oroe", label: "Operating ROE", long: "Operating return on equity (ROE): annualized operating income ÷ average common equity", better: "high", src: "tracker" },
  { k: "bvps", key: "bvpsGrowth", label: "BVPS growth", long: "Book value per share (BVPS) growth, year over year; light bar = with twelve months of dividends added back", better: "high", src: "tracker" },
];

const pct = (v) => (!isNum(v) ? "–" : v < 0 ? `(${(Math.abs(v) * 100).toFixed(1)}%)` : `${(v * 100).toFixed(1)}%`);
const pts = (v) => `${Math.abs(v * 100).toFixed(1)} pts`;
const median = (a) => { const s = a.filter(isNum).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mean = (a) => { const s = a.filter(isNum); return s.length ? s.reduce((x, y) => x + y, 0) / s.length : null; };
const quantile = (a, q) => { const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
const halfLab = (p) => `${p % 4 === 2 ? "H1" : "H2"} ${String(Math.floor((p - 1) / 4)).slice(2)}`;
export const periodKey = (view) => `${view.type}|${view.fy}|${view.type === "Annual" ? 4 : view.q}`;
export function viewLabel(view) {
  if (view.type === "Annual") return `FY ${view.fy}`;
  if (view.type === "Quarterly") return `Q${view.q} ${view.fy}`;
  if (view.type === "YTD") return `Year to date, Q${view.q} ${view.fy}`;
  return `Trailing twelve months to Q${view.q} ${view.fy}`;
}

// ---------- data: one list of companies per measure (pure; also used by the Node checks) ----------
export function buildRecapData(data, cap, view, self) {
  const res = compute(data, view);
  // Half-year reporters have no Q1/Q3 quarter: use their latest half-year, labelled.
  const prev = view.type === "Quarterly" && view.q % 2 === 1 && view.q > 1 ? compute(data, { ...view, q: view.q - 1 }) : null;
  // BVPS is a period-end figure, so every view at a Q1 or Q3 end needs the fallback.
  const endQ = view.type === "Annual" ? 4 : view.q;
  const prevBal = endQ % 2 === 1 ? compute(data, { type: "Quarterly", fy: endQ === 1 ? view.fy - 1 : view.fy, q: endQ === 1 ? 4 : endQ - 1 }) : null;
  const pidx = view.fy * 4 + (view.type === "Annual" ? 4 : view.q);
  const out = {};
  for (const m of RECAP_MEASURES) {
    let items = [];
    const key = m.key || m.k, pv = m.k === "bvps" ? prevBal : prev;
    for (const r of res.rows) {
      let src = r, lag = null;
      if (!isNum(r[key]) && pv && HALF.has(r.ticker)) { const p = pv.rows.find((x) => x.ticker === r.ticker); if (p && isNum(p[key])) { src = p; lag = halfLab(pidx - 1); } }
      const v = isNum(src[key]) ? src[key] : null, half = view.type === "Quarterly" && m.k !== "bvps" && HALF.has(r.ticker) && !lag && isNum(v);
      let v2 = null;
      if (m.k === "bvps" && cap && isNum(v)) { const b = cap.bvTtm(r.ticker, lag ? pidx - 1 : pidx), b0 = src.prior.bvpsBase; if (b && isNum(b.dps) && b0) v2 = v + b.dps / b0; }
      items.push({ t: r.ticker, name: r.name, v, v2, lag, half, co: m.k === "oroe" ? src.oroeCo : null, net: m.k === "gpwGrowth" && src.growthBasis === "NPW", cnt: !lag && counts(r, key) });
    }
    const selfItem = items.find((x) => x.t === self) || { t: self || "ASCOT", name: "Ascot Group", v: null };
    selfItem.name = "Ascot Group";
    const peers = items.filter((x) => x.t !== selfItem.t && isNum(x.v));
    const cohortT = new Set(COHORTS.find((c) => c.key === SELF_COHORT).tickers);
    const cohort = peers.filter((x) => cohortT.has(x.t));
    const sorter = (a, b) => (m.better === "low" ? a.v - b.v : b.v - a.v);
    peers.sort(sorter); cohort.sort(sorter);
    const cPeers = peers.filter((x) => x.cnt), cCohort = cohort.filter((x) => x.cnt);
    const rankIn = (list) => (isNum(selfItem.v) && selfItem.cnt ? list.filter((x) => sorter(x, selfItem) < 0).length + 1 : null);
    out[m.k] = {
      m, self: selfItem, peers, cohort, cPeers, cCohort,
      med: median(cPeers.map((x) => x.v)), avg: mean(cPeers.map((x) => x.v)), cMed: median(cCohort.map((x) => x.v)),
      rank: rankIn(cPeers), cRank: rankIn(cCohort), noData: false,
    };
  }
  return out;
}

// ---------- captions ----------
function cmp(d, ref, refLabel) {
  if (!isNum(d.self.v) || !isNum(ref)) return "";
  const diff = d.self.v - ref; if (Math.abs(diff) < 0.0005) return ` In line with the ${refLabel}.`;
  const better = d.m.better === "low" ? diff < 0 : diff > 0;
  return ` ${pts(diff)} ${better ? "better" : "worse"} than the ${refLabel}.`;
}
export function captions(d, cohortLabel, perLab) {
  const s = d.self, has = isNum(s.v);
  const A = has ? `Ascot: ${pct(s.v)}${isNum(s.v2) ? ` (${pct(s.v2)} with dividends added back)` : ""}.` : `No Ascot figure loaded for ${perLab}. Its slot fills in once the Ascot rows are entered and the workbook is published.`;
  const B = d.cCohort.length ? `${cohortLabel} median ${pct(d.cMed)} (${d.cCohort.length} companies).${isNum(d.cRank) ? ` Ascot ranks ${d.cRank} of ${d.cCohort.length + 1}.` : ""}${cmp(d, d.cMed, "cohort median")}` : `No ${cohortLabel} figures for ${perLab}.`;
  const best = d.cPeers[0], worst = d.cPeers[d.cPeers.length - 1];
  const C = d.cPeers.length ? `Median ${pct(d.med)}, mean ${pct(d.avg)} (${d.cPeers.length} companies). Best ${best.name} ${pct(best.v)}; weakest ${worst.name} ${pct(worst.v)}.${isNum(d.rank) ? ` Ascot ranks ${d.rank} of ${d.cPeers.length + 1}.` : ""}${cmp(d, d.med, "median")}` : `No peer figures for ${perLab}.`;
  return [A, B, C];
}

// ---------- drawing ----------
const W = 1600, X0 = 110, X1 = 1500, Y0 = 60;
function el(tag, attrs, parent) { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); if (parent) parent.appendChild(e); return e; }
function niceStep(span) { const s0 = span / 5, mag = Math.pow(10, Math.floor(Math.log10(s0))); return [1, 2, 2.5, 5, 10].map((x) => x * mag).find((x) => x >= s0); }

// Domain for a set of values: always includes zero; values beyond 3 x the interquartile range are cut at the edge.
function domainFor(vals) {
  const v = vals.filter(isNum); if (!v.length) return [0, 0.1];
  let lo = Math.min(0, ...v), hi = Math.max(0, ...v);
  if (v.length >= 6) {
    const q1 = quantile(v, 0.25), q3 = quantile(v, 0.75), iqr = q3 - q1, fl = q1 - 3 * iqr, fh = q3 + 3 * iqr;
    const inside = v.filter((x) => x >= fl && x <= fh);
    if (inside.length) { lo = Math.min(0, ...inside); hi = Math.max(0, ...inside); }
    const span = hi - lo || 0.1;
    if (v.some((x) => x < lo)) lo -= span * 0.12;   // room for a cut bar below zero
    if (v.some((x) => x > hi)) hi += span * 0.06;
  }
  const pad = (hi - lo || Math.abs(hi) || 0.1) * 0.12;
  return [lo < 0 ? lo - pad : 0, hi > 0 ? hi + pad : 0];
}

// Target layout for one step. Returns { dom, bars: {t: {x, w, v, v2, op, col, lab}}, lines: [...] }.
function layout(d, step) {
  const s = d.self, hasSelf = isNum(s.v);
  const bars = {}, all = [...d.peers];
  const list = step === 0 ? [] : step === 1 ? [...d.cohort] : [...d.peers];
  if (hasSelf) { const sorter = (a, b) => (d.m.better === "low" ? a.v - b.v : b.v - a.v); list.push(s); list.sort(sorter); } else list.unshift(s);
  const vals = list.flatMap((x) => [x.v, x.v2]).concat(step === 2 ? [d.med, d.avg] : step === 1 ? [d.cMed] : []);
  const dom = domainFor(vals);
  const n = list.length, slot = Math.min(step === 0 ? 300 : 150, (X1 - X0) / Math.max(n, 1)), start = X0 + ((X1 - X0) - slot * n) / 2;
  const full = d.peers.length + 1, fslot = (X1 - X0) / full;
  const fullOrder = [...d.peers]; if (hasSelf) { fullOrder.push(s); fullOrder.sort((a, b) => (d.m.better === "low" ? a.v - b.v : b.v - a.v)); } else fullOrder.unshift(s);
  const fullX = Object.fromEntries(fullOrder.map((x, i) => [x.t, X0 + i * fslot + fslot / 2]));
  for (const x of [s, ...all]) {
    const i = list.indexOf(x), on = i >= 0;
    const cx = on ? start + i * slot + slot / 2 : fullX[x.t] ?? W / 2;
    const isSelf = x === s, inCoh = d.cohort.includes(x);
    bars[x.t] = { i: on ? i : 0, dense: slot < 56, x: cx, w: (on ? slot : fslot) * (step === 0 ? 0.55 : 0.68), v: on ? x.v : 0, v2: on && isNum(x.v2) ? x.v2 : null, op: on ? 1 : 0,
      col: isSelf ? COL.self : step === 1 || (step === 2 && inCoh) ? COL.cohort : COL.peer, lab: x, self: isSelf, empty: isSelf && !hasSelf };
  }
  const lines = [];
  if (step === 1 && isNum(d.cMed)) lines.push({ k: "cmed", v: d.cMed, lab: "Cohort median", dash: "" });
  if (step === 2 && isNum(d.med)) lines.push({ k: "med", v: d.med, lab: "Median", dash: "" });
  if (step === 2 && isNum(d.avg)) lines.push({ k: "avg", v: d.avg, lab: "Mean", dash: "8 6" });
  return { dom, bars, lines, step };
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

export function renderRecap(container, ctx) {
  // ctx: { data, cap, view, self, notes, isEditor, onSaveNotes, isActive }
  container.replaceChildren();
  const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const view = ctx.view, perLab = viewLabel(view), pk = periodKey(view);
  let H = 720, Y1 = 650;   // set by fit(), so the chart fills the width and still fits the window
  const D = buildRecapData(ctx.data, ctx.cap, view, ctx.self);
  const cohortLabel = COHORTS.find((c) => c.key === SELF_COHORT).label;
  const steps = RECAP_MEASURES.flatMap((m) => [0, 1, 2].map((s) => ({ m, s })));
  const notes = ctx.notes || {};   // mutated in place after a save so the movie shows the new text

  const stage = h("div", "recap-stage"); stage.tabIndex = 0;
  const head = h("div", "recap-head");
  const title = h("div", "recap-title"), sub = h("div", "recap-sub"), big = h("div", "recap-big"), cap = h("div", "recap-cap");
  head.append(title, sub, big, cap);
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "xMidYMid meet", class: "recap-svg", role: "img" });
  const gGrid = el("g", {}, svg), gBars = el("g", {}, svg), gLines = el("g", {}, svg), gLab = el("g", {}, svg);
  const emptyNote = el("text", { x: W / 2, y: (Y0 + Y1) / 2, "text-anchor": "middle", fill: COL.muted, "font-size": 30, opacity: 0 }, svg); emptyNote.textContent = "Ascot data not loaded";
  const note = h("div", "recap-note hidden");
  const bar = h("div", "recap-bar"), foot = h("div", "recap-foot"); // controls sit above the chart so they show without scrolling
  const btn = (txt, tipTxt) => { const b = h("button", "ghost", txt); b.title = tipTxt; return b; };
  const bBack = btn("◀ Back", "Previous step (←)"), bPlay = btn("▶ Play", "Play / pause (P)"), bNext = btn("Next ▶", "Next step (→ or space)"), bFull = btn("⛶ Present", "Full screen (F); Esc to leave");
  const counter = h("span", "recap-count"), legendEl = h("span", "recap-legend");
  bPlay.className = "primary recap-play";
  bar.append(bPlay, bBack, bNext, counter, bFull); foot.append(legendEl);
  stage.append(bar, head, svg, note, foot);
  container.append(stage);

  // persistent bar elements
  const B = {};
  const ensure = (t) => {
    if (B[t]) return B[t];
    const g = el("g", {}, gBars);
    const r2 = el("rect", { rx: 2 }, g), r = el("rect", { rx: 2 }, g), brk = el("path", { stroke: "#fff", "stroke-width": 4, fill: "none" }, g);
    const lv = el("text", { "text-anchor": "middle", "font-size": 15, fill: COL.ink, "font-weight": 600 }, gLab), lt = el("text", { "text-anchor": "middle", "font-size": 14, fill: COL.ink2 }, gLab);
    return (B[t] = { g, r, r2, brk, lv, lt, cur: null });
  };
  const L = {};
  let cur = null, idx = 0, playing = false, timer = null, anim = null;

  function frame(from, to, t) {
    const dom = [lerp(from.dom[0], to.dom[0], t), lerp(from.dom[1], to.dom[1], t)];
    const y = (v) => Y1 - ((Math.max(dom[0], Math.min(dom[1], v)) - dom[0]) / (dom[1] - dom[0])) * (Y1 - Y0);
    const y0 = y(0);
    for (const k of new Set([...Object.keys(from.bars), ...Object.keys(to.bars)])) {
      const a = from.bars[k] || to.bars[k], b = to.bars[k] || from.bars[k], e = ensure(k);
      const x = lerp(a.x, b.x, t), w = lerp(a.w, b.w, t), op = lerp(a.op, b.op, t), v = lerp(a.v ?? 0, b.v ?? 0, t);
      const v2 = isNum(b.v2) ? lerp(isNum(a.v2) ? a.v2 : 0, b.v2, t) : null;
      const empty = b.empty;
      const yv = y(v), top = Math.min(yv, y0), hgt = Math.abs(yv - y0);
      e.r.setAttribute("x", x - w / 2); e.r.setAttribute("width", Math.max(0, w));
      if (empty) { const eh = (Y1 - Y0) * 0.35; e.r.setAttribute("y", y0 - eh); e.r.setAttribute("height", eh); e.r.setAttribute("fill", "none"); e.r.setAttribute("stroke", COL.self); e.r.setAttribute("stroke-dasharray", "8 6"); e.r.setAttribute("stroke-width", 2); }
      else { e.r.setAttribute("y", top); e.r.setAttribute("height", hgt); e.r.setAttribute("fill", b.col); e.r.removeAttribute("stroke"); }
      if (isNum(v2) && !empty) { const y2 = y(v2); e.r2.setAttribute("x", x - w / 2); e.r2.setAttribute("width", Math.max(0, w)); e.r2.setAttribute("y", Math.min(y2, y0)); e.r2.setAttribute("height", Math.abs(y2 - y0)); e.r2.setAttribute("fill", b.col === COL.peer ? "#8f8d85" : b.col); e.r2.setAttribute("opacity", 0.35); }
      else e.r2.setAttribute("height", 0);
      // break marker when the value runs past the edge
      const real = b.lab?.v; const cut = t > 0.98 && isNum(real) && (real > to.dom[1] || real < to.dom[0]);
      e.brk.setAttribute("d", cut ? `M${x - w / 2} ${top + (real > 0 ? 34 : hgt - 58)} l${w} -8 M${x - w / 2} ${top + (real > 0 ? 42 : hgt - 50)} l${w} -8` : "");
      e.g.setAttribute("opacity", op);
      const lab = b.lab, txt = empty ? "n/a" : pct(lab?.v) + (lab?.lag ? "*" : isNum(lab?.v) && !lab.cnt ? "§" : lab?.half ? "†" : "") + (lab?.net ? "‡" : "");
      const above = !empty && isNum(lab?.v) && lab.v >= 0, stag = b.dense && b.i % 2 ? 15 : 0;
      let vy = empty ? y0 - (Y1 - Y0) * 0.35 - 10 : above ? Math.min(top, isNum(v2) ? y(v2) : top) - 8 - stag : top + hgt + 18 + stag, inside = false;
      if (!empty && vy > Y1 + 10) { inside = top + hgt > Y1 - 6; vy = inside ? Y1 - 10 : Y1 + 10; } // inside the bar only if the bar reaches the edge
      if (!empty && vy < Y0 - 30) { vy = Y0 + 18 + stag; inside = true; }
      e.lv.setAttribute("x", x); e.lv.setAttribute("y", vy); e.lv.textContent = empty && to.step === 0 ? "" : txt; e.lv.setAttribute("opacity", op);
      e.lv.setAttribute("fill", inside ? "#fff" : COL.ink);
      e.lv.setAttribute("font-size", to.step === 0 ? 30 : w < 40 ? 11.5 : 15);
      e.lt.setAttribute("x", x); e.lt.setAttribute("y", Y1 + 28); e.lt.textContent = b.self ? "Ascot" : lab?.t; e.lt.setAttribute("opacity", op);
      e.lt.setAttribute("font-weight", b.self ? 700 : 400); e.lt.setAttribute("fill", b.self ? COL.self : COL.ink2);
      e.lt.setAttribute("font-size", w < 40 ? 12 : 14);
    }
    // reference lines
    for (const k of ["cmed", "med", "avg"]) {
      const a = from.lines.find((l) => l.k === k), b = to.lines.find((l) => l.k === k);
      if (!L[k]) { const g = el("g", {}, gLines); L[k] = { g, l: el("line", { stroke: COL.ink, "stroke-width": 2 }, g), t: el("text", { "font-size": 14, fill: COL.ink, "text-anchor": "end" }, g) }; }
      const e = L[k], ln = b || a; if (!ln) { e.g.setAttribute("opacity", 0); continue; }
      const yy = y(ln.v), op = a && b ? 1 : b ? t : 1 - t;
      e.l.setAttribute("x1", X0 - 10); e.l.setAttribute("x2", X1 + 10); e.l.setAttribute("y1", yy); e.l.setAttribute("y2", yy); e.l.setAttribute("stroke-dasharray", ln.dash);
      e.t.setAttribute("x", W - 6); const other = to.lines.find((l) => l.k !== k && (l.k === "avg") !== (k === "avg")); const low = other ? ln.v < other.v || (ln.v === other.v && k === "avg") : k === "avg"; e.t.setAttribute("y", yy + (low ? 18 : -6)); e.t.textContent = `${ln.lab} ${pct(ln.v)}`;
      e.g.setAttribute("opacity", op);
    }
    emptyNote.setAttribute("opacity", to.step === 0 && Object.values(to.bars).some((b) => b.empty) ? t : 0);
    return { dom, y };
  }
  function grid(dom, y) {
    gGrid.replaceChildren();
    const step = niceStep(dom[1] - dom[0]);
    for (let v = Math.ceil(dom[0] / step) * step; v <= dom[1] + 1e-9; v += step) {
      const yy = y(v), zero = Math.abs(v) < 1e-9;
      el("line", { x1: X0 - 10, x2: X1 + 10, y1: yy, y2: yy, stroke: zero ? COL.ink2 : COL.grid, "stroke-width": zero ? 1.5 : 1 }, gGrid);
      const t = el("text", { x: X0 - 18, y: yy + 5, "text-anchor": "end", "font-size": 14, fill: COL.muted }, gGrid); t.textContent = pct(Math.round(v * 1e6) / 1e6);
    }
  }

  function go(i, instant) {
    idx = Math.max(0, Math.min(steps.length - 1, i));
    const { m, s } = steps[idx], d = D[m.k];
    const target = layout(d, s);
    // a new measure starts from the Ascot-alone layout of that measure
    const from = !cur || instant ? target : cur.m === m.k ? cur.lay : { ...target, bars: Object.fromEntries(Object.entries(target.bars).map(([k, b]) => [k, { ...b, op: 0, v: 0, v2: null }])), lines: [] };
    if (cur && cur.m !== m.k) Object.values(B).forEach((e) => e.g.setAttribute("opacity", 0));
    cancelAnimationFrame(anim);
    const t0 = performance.now(), dur = instant || ctx.noAnim ? 0 : 900;
    const tick = (now) => {
      const t = dur ? Math.min(1, (now - t0) / dur) : 1;
      const r = frame(from, target, ease(t));
      if (t === 1 && !(s === 0 && !isNum(d.self.v))) grid(target.dom, r.y);
      if (t < 1) anim = requestAnimationFrame(tick);
    };
    gGrid.replaceChildren(); if (dur) anim = requestAnimationFrame(tick); else tick(t0);
    // hide bars of companies not in this measure
    for (const k of Object.keys(B)) if (!target.bars[k]) B[k].g.setAttribute("opacity", 0), B[k].lv.setAttribute("opacity", 0), B[k].lt.setAttribute("opacity", 0);
    cur = { m: m.k, lay: target };
    // text
    const caps = captions(d, cohortLabel, perLab);
    title.textContent = `${m.label} · ${perLab}`;
    sub.textContent = m.long + (s === 0 ? " · Ascot" : s === 1 ? ` · Ascot vs ${cohortLabel}` : " · Ascot vs Aggregate P&C universe");
    big.textContent = s === 0 ? (isNum(d.self.v) ? pct(d.self.v) : "Not loaded") : "";
    big.classList.toggle("hidden", s !== 0);
    cap.textContent = d.noData ? "No capital workbook loaded." : s === 0 && isNum(d.self.v) && !isNum(d.self.v2) ? "" : caps[s];
    const n = notes[`${pk}|${m.k}`];
    note.replaceChildren();
    if (s === 2 && n && n.text) { note.append(h("div", "recap-note-h", "Context"), h("div", "recap-note-t", n.text), h("div", "recap-note-s", `Source: ${n.src || "not given"}`)); note.classList.remove("hidden"); }
    else note.classList.add("hidden");
    const flags = [];
    const shown = s === 0 ? [] : s === 1 ? d.cohort : d.peers;
    if (shown.some((x) => x.lag)) flags.push("* latest half-year; not in the median, mean or rank");
    if (shown.some((x) => isNum(x.v) && !x.lag && !x.cnt)) flags.push("§ covers fewer quarters than the view; not in the median, mean or rank");
    if (shown.some((x) => x.half)) flags.push("† half-year figure");
    if (shown.some((x) => x.net)) flags.push("‡ net premiums written growth (gross not disclosed; Old Republic excludes Title)");
    if (s > 0 && shown.some((x) => isNum(x.v) && (x.v > target.dom[1] || x.v < target.dom[0]))) flags.push("Bars with a white break run past the chart edge; labels show the actual value");
    // Operating ROE: name the companies whose own published figure is a point or more away from ours.
    if (m.k === "oroe") {
      const off = (s === 0 ? [d.self] : shown).filter((x) => isNum(x.v) && isNum(x.co) && Math.abs(x.v - x.co) >= 0.01).sort((a, b) => Math.abs(b.v - b.co) - Math.abs(a.v - a.co));
      if (off.length) flags.push(`Companies' own published figures, where 1 point or more away: ${off.map((x) => `${x.name} ${pct(x.co)}`).join(", ")} (own definitions)`);
    }
    legendEl.textContent = flags.join(" · ");
    counter.textContent = `${RECAP_MEASURES.indexOf(m) + 1}/${RECAP_MEASURES.length} ${m.label} · step ${s + 1} of 3`;
    label();
  }
  const next = () => { if (idx < steps.length - 1) go(idx + 1); else stop(); };
  const label = () => { bPlay.textContent = playing ? "❚❚ Pause" : idx === steps.length - 1 ? "↻ Replay" : "▶ Play"; };
  // Play moves on at once, so the click visibly does something; from the last step it starts again.
  const play = () => { playing = true; clearInterval(timer); timer = setInterval(next, 4500); if (idx === steps.length - 1) go(0); else next(); label(); };
  const stop = () => { playing = false; clearInterval(timer); label(); };
  bBack.onclick = () => { stop(); go(idx - 1); };
  bNext.onclick = () => { stop(); next(); };
  bPlay.onclick = () => (playing ? stop() : play());
  bFull.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen?.());
  const onKey = (e) => {
    if (!ctx.isActive() || !container.isConnected) { document.removeEventListener("keydown", onKey); return; }
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
    if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") { e.preventDefault(); stop(); next(); }
    else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); stop(); go(idx - 1); }
    else if (e.key === "p" || e.key === "P") playing ? stop() : play();
    else if (e.key === "f" || e.key === "F") bFull.onclick();
  };
  document.removeEventListener("keydown", renderRecap._key || (() => {}));
  renderRecap._key = onKey; document.addEventListener("keydown", onKey);
  clearInterval(renderRecap._timer); renderRecap._stop = stop;
  // Chart height from the space left in the window; the width, and so the label size, stays the same.
  const fit = () => {
    const w = svg.clientWidth || 1400, full = document.fullscreenElement === stage;
    const room = full ? svg.clientHeight : window.innerHeight - (svg.getBoundingClientRect().top + window.scrollY) - 48;
    H = Math.round(Math.max(360, Math.min(full ? 1000 : 720, (room / w) * W))); Y1 = H - 70;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); emptyNote.setAttribute("y", (Y0 + Y1) / 2);
  };
  const refit = () => { if (container.isConnected && ctx.isActive() && stage.isConnected) { bFull.textContent = document.fullscreenElement === stage ? "✕ Exit" : "⛶ Present"; fit(); go(idx, true); } };
  window.removeEventListener("resize", renderRecap._refit || (() => {})); document.removeEventListener("fullscreenchange", renderRecap._refit || (() => {}));
  renderRecap._refit = refit; window.addEventListener("resize", refit); document.addEventListener("fullscreenchange", refit);
  fit(); go(0, true);

  // ---------- context notes (editors) ----------
  if (ctx.isEditor) {
    const det = h("details", "ctx recap-edit");
    det.append(h("summary", null, `Context notes for ${perLab} (editors)`));
    det.append(h("p", "viz-sub", "Shown on the last step of each measure, with the source underneath. A source is required for every note. Notes about Ascot's own results should wait for the IT check."));
    const inputs = {};
    for (const m of RECAP_MEASURES) {
      const n = notes[`${pk}|${m.k}`] || {};
      const row = h("div", "recap-edit-row");
      const ta = h("textarea"); ta.rows = 2; ta.value = n.text || ""; ta.placeholder = "Context note";
      const src = h("input"); src.value = n.src || ""; src.placeholder = "Source (document and page, or call and speaker)";
      row.append(h("label", null, m.label), ta, src); det.append(row); inputs[m.k] = { ta, src };
    }
    const save = h("button", "primary", "Save notes"), msg = h("span", "msg");
    save.onclick = async () => {
      const upd = { ...notes };
      for (const m of RECAP_MEASURES) {
        const t = inputs[m.k].ta.value.trim(), s = inputs[m.k].src.value.trim(), key = `${pk}|${m.k}`;
        if (t && !s) { msg.textContent = `Add a source for the ${m.label} note.`; return; }
        if (t) upd[key] = { text: t, src: s, at: new Date().toISOString() }; else delete upd[key];
      }
      save.disabled = true; msg.textContent = "";
      const err = await ctx.onSaveNotes(upd);
      save.disabled = false; msg.textContent = err ? "Could not save: " + err : "Saved.";
      if (!err) { Object.keys(notes).forEach((k) => delete notes[k]); Object.assign(notes, upd); go(idx, true); }
    };
    det.append(save, msg);
    container.append(det);
  }
  container.append(h("p", "legend", `Each measure plays in three steps: Ascot alone, Ascot within ${cohortLabel}, then Ascot within the Aggregate P&C universe. Rank 1 = best. Medians and means exclude Ascot. Figures are the same as Results Snapshot (and, for BVPS growth, the Capital tab's book value build). Controls: Play runs through every step, Next and Back move one step, Present fills the screen. Keys: → or space next, ← back, P play/pause, F full screen.`));
}
