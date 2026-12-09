// Underwriting Detail tab: what each company's combined ratio is made of.
// Combined ratio = accident-year ex-cat loss ratio + cat loss ratio + prior-year development (PYD) + expense ratio + other.
// Uses the tracker engine (engine.js compute), so every ratio matches Summary Results for the same view.
import { compute, window as viewWindow } from "./engine.js";
import { showTip, hideTip, el, text, niceTicks, scale, legend } from "./charts.js";
import { COHORTS } from "./reserves_summary.js";

const isNum = (v) => typeof v === "number" && !isNaN(v);
const N0 = (v) => (isNum(v) ? v : 0);
const INK = { primary: "#0b0b0b", secondary: "#52514e", muted: "#898781", grid: "#e1e0d9", axis: "#c3c2b7" };
const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
const pct = (v, d = 1) => !isNum(v) ? "–" : (v < 0 ? `(${(Math.abs(v) * 100).toFixed(d)}%)` : `${(v * 100).toFixed(d)}%`);
const pts = (v) => !isNum(v) ? "–" : (v < 0 ? `(${(Math.abs(v) * 100).toFixed(1)})` : (v * 100).toFixed(1));
const ptsChg = (v) => !isNum(v) ? "–" : (v < 0 ? `(${Math.abs(v).toFixed(1)})` : v.toFixed(1));
const median = (a) => { const s = a.filter(isNum).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const HALF = new Set(["BEZ", "HSX", "LRE", "CRE"]);

// Bar segments. The loss part depends on what the company discloses for the whole window.
const SEG = {
  ayx: { label: "Accident-year loss ex-cat", color: "#2a78d6" },
  ayc: { label: "Accident-year loss incl. cat (cat not disclosed)", color: "#8fb8ea" },
  lxc: { label: "Loss ex-cat incl. PYD (PYD not disclosed)", color: "#8fb8ea" },
  lr: { label: "Loss ratio (cat and PYD not disclosed)", color: "#8fb8ea" },
  cat: { label: "Cat losses", color: "#eda100" },
  pyd: { label: "Prior-year development", color: "#6250d6" },
  er: { label: "Expense ratio", color: "#1baf7a" },
  oth: { label: "Other (policyholder dividends, rounding)", color: "#b4b2a9" },
};
const ORDER = ["ayx", "ayc", "lxc", "lr", "cat", "pyd", "er", "oth"];

const SORTS = [
  { k: "cr", label: "Combined ratio (lowest first)", short: "Combined ratio", v: (m) => m.cr, dir: 1 },
  { k: "ayxcr", label: "AY ex-cat combined ratio (lowest first)", short: "AY ex-cat CR", v: (m) => m.ayxcr, dir: 1 },
  { k: "cat", label: "Cat loss ratio (highest first)", short: "Cat", v: (m) => m.cat, dir: -1 },
  { k: "pyd", label: "PYD (most favorable first)", short: "PYD", v: (m) => m.pyd, dir: 1 },
  { k: "er", label: "Expense ratio (lowest first)", short: "Expense ratio", v: (m) => m.er, dir: 1 },
  { k: "name", label: "Company name", short: "Combined ratio", v: (m) => m.cr, dir: 0 },
];
const SORT_KEY = "uwStackSort";

// Does the company disclose `key` for every reporting period in the view's window?
function covered(c, key, data, view) {
  const { start, end } = viewWindow(data, view);
  const ytdView = view.type === "YTD" || view.type === "Annual";
  if (ytdView && end >= 1 && isNum(c.ytd?.[key]?.[end - 1])) return true;
  let need = 0, have = 0;
  for (let n = Math.max(1, start); n <= end; n++) { const qc = N0(c.qc?.[n - 1]); need += qc; if (isNum(c.m[key]?.[n - 1])) have += qc; }
  return need > 0 && have === need;
}

// Components for one company row of compute(); null if no combined ratio.
function split(row, c, data, view) {
  if (!row || !isNum(row.cr) || !isNum(row.lr) || !isNum(row.er)) return null;
  const hasCat = covered(c, "catr", data, view) && isNum(row.catr);
  const hasPyd = covered(c, "pydr", data, view) && isNum(row.pydr);
  const m = { cr: row.cr, lr: row.lr, er: row.er, oth: row.cr - row.lr - row.er, cat: hasCat ? row.catr : null, pyd: hasPyd ? row.pydr : null, hasCat, hasPyd, seg: {} };
  if (Math.abs(m.oth) < 0.0005) m.oth = 0;
  if (hasCat && hasPyd) m.seg.ayx = row.lr - row.catr - row.pydr;
  else if (hasPyd) m.seg.ayc = row.lr - row.pydr;
  else if (hasCat) m.seg.lxc = row.lr - row.catr;
  else m.seg.lr = row.lr;
  if (hasCat) m.seg.cat = row.catr;
  if (hasPyd) m.seg.pyd = row.pydr;
  m.seg.er = row.er; m.seg.oth = m.oth;
  m.ayx = m.seg.ayx ?? null;
  m.ayxcr = hasCat && hasPyd ? row.cr - row.catr - row.pydr : null;
  m.partial = !(hasCat && hasPyd);
  return m;
}

const viewLabel = (v) => v.type === "Annual" ? `FY ${v.fy}` : v.type === "Quarterly" ? `Q${v.q} ${v.fy}` : v.type === "YTD" ? `YTD Q${v.q} ${v.fy}` : `TTM to Q${v.q} ${v.fy}`;

export function renderUnderwriting(container, data, view, st, onState, self) {
  hideTip(); container.replaceChildren();
  const byT = Object.fromEntries(data.companies.map((c) => [c.ticker, c]));
  const coh = st.cohort === "all" ? null : COHORTS.find((c) => c.key === st.cohort);
  const inCoh = (t) => t === self || !coh || coh.tickers.includes(t);
  const res = compute(data, view);
  // Half-year reporters: in a Q1/Q3 quarterly view, fall back to their latest half-year, labelled.
  let resPrev = null;
  if (view.type === "Quarterly" && (view.q === 1 || view.q === 3)) resPrev = compute(data, view.q === 1 ? { type: "Quarterly", fy: view.fy - 1, q: 4 } : { type: "Quarterly", fy: view.fy, q: 2 });
  const lag = {};
  const rows = res.rows.filter((r) => inCoh(r.ticker)).map((r) => {
    let m = split(r, byT[r.ticker], data, view);
    if (!m && resPrev && HALF.has(r.ticker)) {
      const pv = view.q === 1 ? { type: "Quarterly", fy: view.fy - 1, q: 4 } : { type: "Quarterly", fy: view.fy, q: 2 };
      const pr = resPrev.rows.find((x) => x.ticker === r.ticker);
      m = split(pr, byT[r.ticker], data, pv);
      if (m) { lag[r.ticker] = view.q === 1 ? `H2 ${String(view.fy - 1).slice(2)}` : `H1 ${String(view.fy).slice(2)}`; m.crChg = pr.crChg; m.erChg = pr.erChg; }
    } else if (m) { m.crChg = r.crChg; m.erChg = r.erChg; }
    return { t: r.ticker, name: r.name, basis: r.basis, m };
  });
  const nm = (r) => r.name + (lag[r.t] ? ` (${lag[r.t]})` : "") + (r.m?.partial ? " †" : "");
  const withData = rows.filter((r) => r.m);
  const peers = withData.filter((r) => r.t !== self);
  const vLab = viewLabel(view);
  const goTrend = (t) => { st.company = t; onState(true); };

  // ---------- 1. combined ratio build chart ----------
  {
    if (!st.sort) { try { st.sort = localStorage.getItem(SORT_KEY) || "cr"; } catch { st.sort = "cr"; } }
    const srt = SORTS.find((x) => x.k === st.sort) || SORTS[0];
    const card = h("div", "viz-card");
    const head = h("div", "trend-head"); head.append(h("h3", null, `Combined ratio build · ${vLab}`));
    const lab = h("label", "muted", "Sort by "); const sel = h("select");
    SORTS.forEach((x) => { const o = h("option", null, x.label); o.value = x.k; if (x.k === srt.k) o.selected = true; sel.append(o); });
    sel.addEventListener("change", () => { st.sort = sel.value; try { localStorage.setItem(SORT_KEY, sel.value); } catch {} onState(); });
    lab.append(sel); head.append(lab); card.append(head);
    card.append(h("p", "viz-sub", "Each bar is the combined ratio split into accident-year loss ex-cat, cat losses, prior-year development (favorable PYD sits left of zero), expense ratio and other. Dot = combined ratio; solid line = 100%; dashed line = peer median combined ratio. The number on the right is the measure the chart is sorted by. † = cat or PYD not disclosed for every period in the view, so the loss is shown in one lighter segment. Click a company for its trend."));
    const list = [...withData].sort((a, b) => {
      if ((b.t === self) - (a.t === self)) return (b.t === self) - (a.t === self);
      if (srt.k === "name") return a.name.localeCompare(b.name);
      const x = srt.v(a.m), y = srt.v(b.m);
      if (!isNum(x)) return isNum(y) ? 1 : 0; if (!isNum(y)) return -1;
      return (x - y) * srt.dir;
    });
    if (list.length) {
      const medCr = median(peers.map((r) => r.m.cr));
      const W = Math.max(card.clientWidth || 1100, 760) - 40, rowH = 26, left = 250, right = 120, top = 24, H = top + list.length * rowH + 28;
      let lo = 0, hi = 1;
      list.forEach(({ m }) => { let p = 0, n = 0; ORDER.forEach((k) => { const v = m.seg[k]; if (isNum(v)) { if (v > 0) p += v; else n += v; } }); hi = Math.max(hi, p, m.cr); lo = Math.min(lo, n); });
      const ticks = niceTicks(lo, hi, 7), x = scale(ticks[0], ticks[ticks.length - 1], left, W - right);
      const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Combined ratio build" });
      ticks.forEach((t) => { el("line", { x1: x(t), x2: x(t), y1: top - 4, y2: H - 24, stroke: t === 0 ? INK.axis : INK.grid }, svg); text(svg, x(t), H - 8, pct(t, 0), { "text-anchor": "middle", fill: INK.muted, "font-size": 11 }); });
      el("line", { x1: x(1), x2: x(1), y1: top - 10, y2: H - 24, stroke: INK.primary, "stroke-width": 1, opacity: 0.55 }, svg);
      if (isNum(medCr)) { el("line", { x1: x(medCr), x2: x(medCr), y1: top - 10, y2: H - 24, stroke: INK.secondary, "stroke-width": 1.5, "stroke-dasharray": "4 3" }, svg); text(svg, x(medCr), top - 12, `Peer median ${pct(medCr)}`, { "text-anchor": medCr > 0.97 && medCr < 1.03 ? "end" : "middle", fill: INK.secondary, "font-size": 11 }); }
      text(svg, W - right + 8, top - 8, srt.short, { fill: INK.muted, "font-size": 11 });
      list.forEach((r, i) => {
        const { t, m } = r, y = top + i * rowH, bh = 16, yb = y + (rowH - bh) / 2, g = el("g", { class: "viz-hit" }, svg);
        el("rect", { x: 0, y, width: W, height: rowH, fill: t === self ? "#fdeaf4" : "transparent" }, g);
        text(g, left - 10, y + rowH / 2 + 4, nm(r), { "text-anchor": "end", fill: t === self ? INK.primary : INK.secondary, "font-weight": t === self ? 700 : 400 });
        let pos = 0, neg = 0;
        ORDER.forEach((k) => { const v = m.seg[k]; if (!isNum(v) || v === 0) return; const a = v > 0 ? pos : neg, b = a + v; if (v > 0) pos = b; else neg = b;
          el("rect", { x: Math.min(x(a), x(b)), y: yb, width: Math.max(1, Math.abs(x(b) - x(a)) - 1), height: bh, fill: SEG[k].color, rx: 1.5 }, g); });
        el("circle", { cx: x(m.cr), cy: y + rowH / 2, r: 4, fill: INK.primary, stroke: "#fff", "stroke-width": 1.5 }, g);
        text(g, W - right + 8, y + rowH / 2 + 4, pct(srt.v(m)), { "font-size": 11.5, fill: INK.primary, "font-weight": 600, class: "num" });
        g.addEventListener("pointermove", (e) => showTip(e, [
          ...ORDER.filter((k) => isNum(m.seg[k]) && (k !== "oth" || m.seg[k] !== 0)).map((k) => ({ value: pct(m.seg[k]), label: SEG[k].label, color: SEG[k].color })),
          { value: pct(m.cr), label: "Combined ratio" }, { value: pct(m.lr), label: "Loss ratio (total)" },
          ...(isNum(m.ayxcr) ? [{ value: pct(m.ayxcr), label: "AY ex-cat combined ratio" }] : []),
          { value: r.basis, label: "Basis" },
        ], `${nm(r)} · ${vLab}`));
        g.addEventListener("pointerleave", hideTip);
        g.addEventListener("click", () => goTrend(t));
      });
      card.append(svg);
      legend(card, ["ayx", "ayc", "cat", "pyd", "er", "oth"].map((k) => ({ label: k === "ayc" ? "Loss where cat or PYD not disclosed (†)" : SEG[k].label, color: SEG[k].color, kind: "rect" })).concat([{ label: "Combined ratio", color: INK.primary, kind: "dot" }, { label: "Peer median", color: INK.secondary }]));
    } else card.append(h("p", "viz-empty", `No combined ratios for ${vLab}.`));
    const none = rows.filter((r) => !r.m).map((r) => r.name);
    if (Object.keys(lag).length) card.append(h("p", "viz-note", "Half-year reporters show their latest half-year (in brackets) in Q1 and Q3 views."));
    if (none.length) card.append(h("p", "viz-note", `No data for ${vLab}: ${none.join(", ")}.`));
    container.append(card);
  }

  // ---------- 2. Ascot vs peer median ----------
  {
    const card = h("div", "viz-card");
    const me = withData.find((r) => r.t === self);
    card.append(h("h3", null, `${me ? me.name : "Ascot Group"} vs peer median · ${vLab}`));
    if (!me) card.append(h("p", "viz-empty", "No Ascot figures for this view."));
    else {
      card.append(h("p", "viz-sub", "Gap to the peer median on each component, in percentage points. Bars to the right (red) add to the combined ratio relative to peers; bars to the left (green) are better than the median. Medians are taken component by component over peers that disclose it, so the gaps do not add to the combined ratio gap."));
      const comps = [
        { k: "ayx", l: "Accident-year loss ex-cat", v: (m) => m.ayx },
        { k: "cat", l: "Cat losses", v: (m) => m.cat },
        { k: "pyd", l: "Prior-year development", v: (m) => m.pyd },
        { k: "er", l: "Expense ratio", v: (m) => m.er },
        { k: "ayxcr", l: "AY ex-cat combined ratio", v: (m) => m.ayxcr },
        { k: "cr", l: "Combined ratio", v: (m) => m.cr },
      ].map((c) => { const a = c.v(me.m), md = median(peers.map((r) => c.v(r.m))); return { ...c, a, md, gap: isNum(a) && isNum(md) ? a - md : null }; });
      const W = Math.min(Math.max(card.clientWidth || 900, 700) - 40, 900), rowH = 30, left = 380, right = 70, top = 22, H = top + comps.length * rowH + 26;
      const g0 = comps.map((c) => c.gap).filter(isNum), mx = Math.max(0.01, ...g0.map(Math.abs));
      const ticks = niceTicks(-mx, mx, 6), x = scale(ticks[0], ticks[ticks.length - 1], left, W - right);
      const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Gap to peer median" });
      ticks.forEach((t) => { el("line", { x1: x(t), x2: x(t), y1: top - 4, y2: H - 22, stroke: t === 0 ? INK.axis : INK.grid }, svg); text(svg, x(t), H - 6, ptsChg(t * 100), { "text-anchor": "middle", fill: INK.muted, "font-size": 11 }); });
      text(svg, 10, top - 8, "Component", { fill: INK.muted, "font-size": 11 }); text(svg, 230, top - 8, "Ascot", { fill: INK.muted, "font-size": 11, "text-anchor": "end" }); text(svg, 310, top - 8, "Median", { fill: INK.muted, "font-size": 11, "text-anchor": "end" });
      comps.forEach((c, i) => {
        const y = top + i * rowH, bold = c.k === "cr" || c.k === "ayxcr";
        if (c.k === "ayxcr") el("line", { x1: 0, x2: W, y1: y + 1, y2: y + 1, stroke: INK.grid }, svg);
        text(svg, 10, y + rowH / 2 + 4, c.l, { fill: INK.primary, "font-weight": bold ? 700 : 400 });
        text(svg, 230, y + rowH / 2 + 4, pct(c.a), { "text-anchor": "end", fill: INK.primary, class: "num" });
        text(svg, 310, y + rowH / 2 + 4, pct(c.md), { "text-anchor": "end", fill: INK.secondary, class: "num" });
        if (isNum(c.gap)) {
          const col = c.gap > 0 ? "#b3261e" : "#1d7a46";
          el("rect", { x: Math.min(x(0), x(c.gap)), y: y + 8, width: Math.max(1, Math.abs(x(c.gap) - x(0))), height: rowH - 16, fill: col, rx: 1.5, opacity: 0.85 }, svg);
          text(svg, c.gap >= 0 ? x(c.gap) + 6 : x(c.gap) - 6, y + rowH / 2 + 4, ptsChg(c.gap * 100), { "text-anchor": c.gap >= 0 ? "start" : "end", fill: col, "font-weight": 600, class: "num", "font-size": 11.5 });
        } else text(svg, x(0) + 6, y + rowH / 2 + 4, "not disclosed", { fill: INK.muted, "font-size": 11 });
      });
      card.append(svg);
    }
    container.append(card);
  }

  // ---------- 3. table ----------
  {
    const card = h("div", "viz-card");
    card.append(h("h3", null, `Components · ${vLab}`), h("p", "viz-sub", "Click a column heading to sort; click a company for its trend. YoY = change against the same period a year earlier, in points."));
    const cols = [
      { k: "ayx", l: "AY loss ex-cat", v: (m) => m.ayx, f: pct, g: "Loss ratio" },
      { k: "cat", l: "+ Cat", v: (m) => m.cat, f: pct, g: "Loss ratio" },
      { k: "pyd", l: "+ PYD", v: (m) => m.pyd, f: pct, g: "Loss ratio" },
      { k: "lr", l: "= Loss ratio", v: (m) => m.lr, f: pct, g: "Loss ratio", b: true },
      { k: "er", l: "Expense ratio", v: (m) => m.er, f: pct, g: "Expenses and other" },
      { k: "oth", l: "Other", v: (m) => m.oth, f: pts, g: "Expenses and other" },
      { k: "cr", l: "= Combined ratio", v: (m) => m.cr, f: pct, g: "Combined", b: true },
      { k: "ayxcr", l: "AY ex-cat CR", v: (m) => m.ayxcr, f: pct, g: "Combined" },
      { k: "crChg", l: "CR YoY (pts)", v: (m) => m.crChg, f: ptsChg, g: "Combined" },
    ];
    const s = st.tsort, list = [...withData];
    if (s) { const c = cols.find((x) => x.k === s.k); list.sort((a, b) => { const x = c.v(a.m), y = c.v(b.m); if (!isNum(x)) return 1; if (!isNum(y)) return -1; return (x - y) * s.d; }); }
    else list.sort((a, b) => a.m.cr - b.m.cr);
    list.sort((a, b) => (b.t === self) - (a.t === self));
    const tbl = h("table", "scorecard capital-table dupont");
    const g1 = h("tr", "grp"); const c0 = h("th", null, "Company"); c0.rowSpan = 2; g1.append(c0);
    const b0 = h("th", null, "Basis"); b0.rowSpan = 2; g1.append(b0);
    [...new Set(cols.map((c) => c.g))].forEach((gname, gi) => { const th = h("th", gi ? "gstart" : "", gname); th.colSpan = cols.filter((c) => c.g === gname).length; g1.append(th); });
    const thr = h("tr");
    cols.forEach((c, i) => { const first = i === 0 || cols[i - 1].g !== c.g; const th = h("th", (first && i ? "gstart " : "") + "num", c.l + (s?.k === c.k ? (s.d > 0 ? " ▲" : " ▼") : "")); th.style.cursor = "pointer"; c.first = first && i > 0;
      th.addEventListener("click", () => { st.tsort = s?.k === c.k ? { k: c.k, d: -s.d } : { k: c.k, d: 1 }; onState(); }); thr.append(th); });
    const thead = h("thead"); thead.append(g1, thr); tbl.append(thead);
    const tb = h("tbody");
    list.forEach((r) => {
      const tr = h("tr", r.t === self ? "self" : ""); const name = h("td"); name.append(h("span", null, nm(r)), h("span", "tk", r.t)); tr.append(name, h("td", null, r.basis));
      cols.forEach((c) => tr.append(h("td", "num" + (c.first ? " gstart" : "") + (c.b ? " total" : ""), c.f(c.v(r.m)))));
      tr.addEventListener("click", () => goTrend(r.t)); tb.append(tr);
    });
    const med = h("tr", "cohort-row"); med.append(h("td", null, "Peer median"), h("td"));
    cols.forEach((c) => med.append(h("td", "num" + (c.first ? " gstart" : ""), c.f(median(peers.map((r) => c.v(r.m)))))));
    tb.append(med); tbl.append(tb);
    const wrap = h("div", "tablewrap"); wrap.append(tbl); card.append(wrap);
    container.append(card);
  }

  // ---------- 4. company trend ----------
  {
    const avail = data.companies.filter((c) => (c.m.cr || []).some(isNum));
    const t = st.company && avail.some((c) => c.ticker === st.company) ? st.company : (avail.some((c) => c.ticker === self) ? self : avail[0]?.ticker);
    const co = byT[t];
    const card = h("div", "viz-card"); card.id = "uwTrend";
    const head = h("div", "trend-head"); head.append(h("h3", null, `Combined ratio over time · ${co?.name || t}`));
    const sel = h("select"); avail.slice().sort((a, b) => a.name.localeCompare(b.name)).forEach((c) => { const o = h("option", null, `${c.name} (${c.ticker})`); o.value = c.ticker; if (c.ticker === t) o.selected = true; sel.append(o); });
    sel.addEventListener("change", () => { st.company = sel.value; onState(); }); head.append(sel); card.append(head);
    const per = view.type;
    card.append(h("p", "viz-sub", `${per === "Quarterly" ? "Each quarter" : per === "TTM" ? "Trailing twelve months at each quarter" : per === "YTD" ? "Year to date at each quarter" : "Each full year"}, up to ${vLab} · bars = components (as above), dot = combined ratio, dashed = peer median combined ratio${HALF.has(t) ? " · half-year reporter: H1 and H2 only" : ""}.`));
    const { end } = viewWindow(data, view);
    const ser = [];
    data.periods.forEach((p, i) => {
      if (i + 1 > end) return; if (per === "Annual" && p.q !== 4) return;
      const v = { type: per, fy: p.fy, q: p.q };
      const rs = compute(data, v), row = rs.rows.find((r) => r.ticker === t), m = split(row, co, data, v);
      if (!m) return;
      const med = median(rs.rows.filter((r) => r.ticker !== self && inCoh(r.ticker)).map((r) => r.cr));
      ser.push({ v, m, med, lab: per === "Annual" ? `FY${String(p.fy).slice(2)}` : `${p.q}Q${String(p.fy).slice(2)}` });
    });
    if (ser.length) {
      const W = Math.max(card.clientWidth || 1100, 760) - 40, H = 300, L = 56, R = 20, T = 12, B = 30;
      const vals = [0, 1]; ser.forEach(({ m, med }) => { let p = 0, n = 0; ORDER.forEach((k) => { const v = m.seg[k]; if (isNum(v)) { if (v > 0) p += v; else n += v; } }); vals.push(p, n, N0(med)); });
      const ticks = niceTicks(Math.min(...vals), Math.max(...vals), 6), y = scale(ticks[0], ticks[ticks.length - 1], H - B, T);
      const step = (W - L - R) / ser.length, bw = Math.min(36, step * 0.6), x = (i) => L + step * (i + 0.5);
      const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Combined ratio trend" });
      ticks.forEach((v) => { el("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: v === 0 ? INK.axis : INK.grid }, svg); text(svg, L - 8, y(v) + 4, pct(v, 0), { "text-anchor": "end", fill: INK.muted, "font-size": 11 }); });
      el("line", { x1: L, x2: W - R, y1: y(1), y2: y(1), stroke: INK.primary, opacity: 0.4 }, svg);
      ser.forEach(({ m, med, lab }, i) => {
        let pos = 0, neg = 0; const g = el("g", { class: "viz-hit" }, svg);
        el("rect", { x: x(i) - step / 2, y: T, width: step, height: H - B - T, fill: "transparent" }, g);
        ORDER.forEach((k) => { const v = m.seg[k]; if (!isNum(v) || !v) return; const a = v > 0 ? pos : neg, b = a + v; if (v > 0) pos = b; else neg = b;
          el("rect", { x: x(i) - bw / 2, y: Math.min(y(a), y(b)), width: bw, height: Math.max(1, Math.abs(y(b) - y(a)) - 1), fill: SEG[k].color, rx: 1.5 }, g); });
        el("circle", { cx: x(i), cy: y(m.cr), r: 3.5, fill: INK.primary, stroke: "#fff", "stroke-width": 1.5 }, g);
        if (ser.length <= 16 || i % Math.ceil(ser.length / 16) === 0) text(g, x(i), H - 10, lab, { "text-anchor": "middle", fill: INK.muted, "font-size": 11 });
        g.addEventListener("pointermove", (e) => showTip(e, [
          ...ORDER.filter((k) => isNum(m.seg[k]) && (k !== "oth" || m.seg[k] !== 0)).map((k) => ({ value: pct(m.seg[k]), label: SEG[k].label, color: SEG[k].color })),
          { value: pct(m.cr), label: "Combined ratio" }, { value: pct(med), label: "Peer median combined ratio" },
        ], `${co?.name || t} · ${lab}`));
        g.addEventListener("pointerleave", hideTip);
      });
      let d = "", pen = false; ser.forEach((s, i) => { if (isNum(s.med)) { d += `${pen ? "L" : "M"}${x(i)},${y(s.med)}`; pen = true; } else pen = false; });
      el("path", { d, fill: "none", stroke: INK.secondary, "stroke-width": 2, "stroke-dasharray": "5 4" }, svg);
      card.append(svg);
      legend(card, ["ayx", "ayc", "cat", "pyd", "er", "oth"].map((k) => ({ label: k === "ayc" ? "Loss where cat or PYD not disclosed" : SEG[k].label, color: SEG[k].color, kind: "rect" })).concat([{ label: "Combined ratio", color: INK.primary, kind: "dot" }, { label: "Peer median", color: INK.secondary }]));
    } else card.append(h("p", "viz-empty", "No data for this company."));
    container.append(card);
  }

  // ---------- definitions ----------
  {
    const box = h("div", "viz-note");
    const add = (term, txt) => { const p = h("p"); p.style.margin = "3px 0"; if (term) { const b = h("strong", null, term); p.append(b, document.createTextNode(": ")); } p.append(document.createTextNode(txt)); box.append(p); };
    const t = h("p"); t.style.margin = "8px 0 4px"; t.append(h("strong", null, "How to read this tab")); box.append(t);
    add(null, "All ratios are % of net premiums earned, NPE-weighted across quarters, with reported year-to-date figures used in YTD and Annual views where entered: the same calculation as Summary Results. Combined ratio = accident-year loss ex-cat + cat + prior-year development + expense ratio + other.");
    add("Accident-year loss ex-cat", "loss ratio less cat losses and prior-year development: the attritional cost of the current year's business.");
    add("Cat losses", "catastrophe losses as each company defines them (thresholds and what counts as a cat differ). Shown only where disclosed for every period in the view; otherwise the loss sits in one lighter segment marked †. Bowhead and James River write little or no property and do not report a cat figure.");
    add("Prior-year development (PYD)", "change in estimates for earlier accident years, as each company reports it (headline basis; the Reserving Detail tab has the balance basis). Favorable development is negative and sits left of zero.");
    add("Expense ratio", "acquisition costs plus other underwriting expenses, as each company reports it. Under IFRS 17 (Beazley, Hiscox, Lancashire, Conduit) some reinsurance commissions reduce revenue instead of counting as expense, so London expense ratios can run lower. Lancashire's acquisition costs have been moved from its loss ratio into its expense ratio from H1 2024; they are gross, because no net figure is published.");
    add("Other", "the part of the combined ratio outside loss and expense ratios: policyholder dividends at CNA and The Hartford, otherwise rounding.");
    add("Basis", "London companies are shown on the undiscounted IFRS 17 basis, closest to US GAAP. Old Republic is consolidated, including Title Insurance.");
    container.append(box);
  }
}
