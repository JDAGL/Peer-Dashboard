// P&C Universe tab: one figure per measure for the whole group of companies (the aggregate P&C universe)
// and for each cohort, over time, so you can see whether things are improving, worsening, accelerating or slowing.
// Built on the tracker engine (engine.js compute): each company's figure is exactly what Results Snapshot shows.
//
// Weighted (default) = what the combined book did:
//   ratios: sum of (ratio × NPE) ÷ sum of NPE, with NPE scaled to the view length (so a half-year figure in a
//           quarterly view counts as one quarter of premium);
//   GPW growth: total GPW ÷ total GPW a year earlier − 1, only companies with the same quarters filled in both;
//   operating ROE: weighted by common equity at period end.
// Median = the middle company. Ascot is never in the aggregates; it is shown alongside.
// Change = the figure now less the figure a year earlier, on the same companies (matched sample) for ratios and ROE.
// For GPW growth the change is growth now less growth a year earlier: positive = accelerating.
import { compute, statValues, counts, window as viewWindow } from "./engine.js";
import { showTip, hideTip, el, text, niceTicks, scale, legend } from "./charts.js";
import { COHORTS } from "./reserves_summary.js";

const isNum = (v) => typeof v === "number" && !isNaN(v);
const INK = { primary: "#0b0b0b", secondary: "#52514e", muted: "#898781", grid: "#e1e0d9", axis: "#c3c2b7" };
const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
const pct = (v, d = 1) => !isNum(v) ? "–" : (v < 0 ? `(${(Math.abs(v) * 100).toFixed(d)}%)` : `${(v * 100).toFixed(d)}%`);
const ptsF = (v) => !isNum(v) ? "–" : (v < 0 ? `(${Math.abs(v).toFixed(1)})` : (Math.abs(v) < 0.05 ? "0.0" : `+${v.toFixed(1)}`));
const median = (a) => { const s = a.filter(isNum).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const HALF = new Set(["BEZ", "HSX", "LRE", "CRE"]);

export const UNIVERSE = { key: "all", label: "Aggregate P&C universe", tickers: COHORTS.flatMap((c) => c.tickers) };
const GROUPS = [UNIVERSE, ...COHORTS];
const GCOL = { all: INK.primary, lc: "#2a78d6", es: "#eb6834", bm: "#1baf7a", ld: "#eda100" };
const ASCOT_COL = "#272169";

// better: -1 lower is better, 1 higher is better, 0 neutral (growth).
export const MET = [
  { k: "gpwGrowth", label: "GPW growth", better: 0 },
  { k: "cr", label: "Combined ratio", better: -1 },
  { k: "lr", label: "Loss ratio", better: -1 },
  { k: "catr", label: "Cat loss ratio", better: -1 },
  { k: "pydr", label: "PYD ratio", better: -1 },
  { k: "ayx", label: "AY combined ratio ex-cat", better: -1 },
  { k: "er", label: "Expense ratio", better: -1 },
  { k: "oroe", label: "Operating ROE", better: 1 },
];

const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
// Weight for one company's figure. NPE is scaled to the view length; ROE uses common equity.
const weight = (m, d, qc, inView) => m.k === "oroe" ? (isNum(d.bv) && d.bv > 0 ? d.bv : null) : (isNum(d.npe) && d.npe > 0 && qc > 0 ? d.npe * inView / qc : null);
const wavg = (rows, v, w) => { const W = sum(rows, w); return rows.length && W > 0 ? sum(rows, (r) => v(r) * w(r)) / W : null; };

// One group, one measure, one compute() result. Returns { v, c, n, tickers }: value, change vs a year earlier (pts, ratios/ROE only), companies used.
export function aggregate(res, g, m, basis, self) {
  const rows = res.rows.filter((r) => r.ticker !== self && g.tickers.includes(r.ticker));
  // Median company: the same companies and figures as the median on Results Snapshot.
  if (basis === "med") {
    const ok = rows.filter((r) => counts(r, m.k)), mt = m.k === "gpwGrowth" ? [] : ok.filter((r) => r.priorQWithData >= r.inView && isNum(r.prior[m.k]));
    return { v: median(statValues(rows, m.k, self)), c: mt.length ? (median(mt.map((r) => r[m.k])) - median(mt.map((r) => r.prior[m.k]))) * 100 : null, n: ok.length, tickers: ok.map((r) => r.ticker) };
  }
  if (m.k === "gpwGrowth") {
    const ok = rows.filter((r) => r.qWithData >= r.inView && r.qWithData === r.priorQWithData && isNum(r.detail.gpw) && isNum(r.prior.gpw) && r.prior.gpw > 0);
    if (!ok.length) return { v: null, c: null, n: 0, tickers: [] };
    const v = sum(ok, (r) => r.detail.gpw) / sum(ok, (r) => r.prior.gpw) - 1;
    return { v, c: null, n: ok.length, tickers: ok.map((r) => r.ticker) };
  }
  const wc = (r) => weight(m, r.detail, r.qWithData, r.inView), wp = (r) => weight(m, r.prior, r.priorQWithData, r.inView);
  // Only companies with every quarter of the view filled (a TTM figure built on fewer quarters is not a TTM figure).
  const ok = rows.filter((r) => r.qWithData >= r.inView && isNum(r[m.k]) && isNum(wc(r)));
  if (!ok.length) return { v: null, c: null, n: 0, tickers: [] };
  const v = wavg(ok, (r) => r[m.k], wc);
  const mt = ok.filter((r) => r.priorQWithData >= r.inView && isNum(r.prior[m.k]) && isNum(wp(r)));
  let c = null;
  if (mt.length) c = (wavg(mt, (r) => r[m.k], wc) - wavg(mt, (r) => r.prior[m.k], wp)) * 100;
  return { v, c, n: ok.length, tickers: ok.map((r) => r.ticker) };
}

// Ascot (or any single company) on the same footing.
function single(res, t, m) {
  const r = res.rows.find((x) => x.ticker === t); if (!r) return { v: null, c: null };
  if (r.qWithData < r.inView) return { v: null, c: null };
  if (m.k === "gpwGrowth") return { v: r.gpwGrowth, c: null };
  return { v: r[m.k], c: isNum(r[m.k]) && isNum(r.prior[m.k]) && r.priorQWithData >= r.inView ? (r[m.k] - r.prior[m.k]) * 100 : null };
}

const viewLabel = (v) => v.type === "Annual" ? `FY ${v.fy}` : v.type === "Quarterly" ? `Q${v.q} ${v.fy}` : v.type === "YTD" ? `YTD Q${v.q} ${v.fy}` : `TTM to Q${v.q} ${v.fy}`;
const perLab = (type, p) => type === "Annual" ? `FY${String(p.fy).slice(2)}` : `${p.q}Q${String(p.fy).slice(2)}`;

// Every period of the chosen view type up to the selected period, with all groups and measures.
export function series(data, view, basis, self) {
  const { end } = viewWindow(data, view);
  const out = [];
  data.periods.forEach((p, i) => {
    if (i + 1 > end) return; if (view.type === "Annual" && p.q !== 4) return;
    const v = { type: view.type, fy: p.fy, q: p.q }, res = compute(data, v);
    const g = {}; GROUPS.forEach((gr) => { g[gr.key] = {}; MET.forEach((m) => { g[gr.key][m.k] = aggregate(res, gr, m, basis, self); }); });
    const s = {}; if (self) MET.forEach((m) => { s[m.k] = single(res, self, m); });
    out.push({ p, v, lab: perLab(view.type, p), g, s });
  });
  // GPW growth change = growth now less growth a year earlier (acceleration).
  const back = view.type === "Annual" ? 1 : 4;
  out.forEach((x, i) => { const y = out[i - back]; GROUPS.forEach((gr) => { const a = x.g[gr.key].gpwGrowth, b = y?.g[gr.key].gpwGrowth; a.c = isNum(a.v) && isNum(b?.v) ? (a.v - b.v) * 100 : null; });
    if (self) { const a = x.s.gpwGrowth, b = y?.s.gpwGrowth; a.c = isNum(a.v) && isNum(b?.v) ? (a.v - b.v) * 100 : null; } });
  // Drop leading periods with no data at all (e.g. empty backfill years).
  const first = out.findIndex((x) => x.g.all.cr.n > 0 || x.g.all.gpwGrowth.n > 0);
  return first < 0 ? [] : out.slice(first);
}

const chgCls = (m, c) => !isNum(c) || m.better === 0 || Math.abs(c) < 0.05 ? "muted" : (c * m.better > 0 ? "good" : "bad");

function cell(m, a, withN) {
  const td = h("td", "num");
  td.append(h("div", null, pct(a.v)));
  const sub = h("div", chgCls(m, a.c), isNum(a.c) ? ptsF(a.c) : "–"); sub.style.fontSize = "11px"; td.append(sub);
  if (withN && isNum(a.n)) td.title = `${a.n} companies` + (a.tickers?.length ? `: ${a.tickers.join(", ")}` : "");
  return td;
}

export function renderUniverse(container, data, view, st, onState, self) {
  hideTip(); container.replaceChildren();
  if (!st.basis) st.basis = "wtd"; if (!st.metric) st.metric = "cr"; if (!st.show) st.show = "level"; if (!st.group) st.group = "all";
  const selfIn = self && data.companies.some((c) => c.ticker === self) ? self : null;
  const ser = series(data, view, st.basis, selfIn);
  const vLab = viewLabel(view), basisLab = st.basis === "med" ? "median company" : "weighted";
  const halfGap = view.type === "Quarterly" && (view.q === 1 || view.q === 3);

  // Basis toggle
  {
    const bar = h("div", "controls");
    const tg = h("div", "toggle");
    [["wtd", "Weighted"], ["med", "Median company"]].forEach(([k, l]) => { const b = h("button", k === st.basis ? "on" : null, l); b.addEventListener("click", () => { st.basis = k; onState(); }); tg.append(b); });
    bar.append(h("span", "muted", "Basis"), tg);
    container.append(bar);
  }
  if (!ser.length) { container.append(h("p", "viz-empty", "No data for this view.")); return; }
  const cur = ser[ser.length - 1];

  // ---------- 1. snapshot ----------
  {
    const card = h("div", "viz-card");
    card.append(h("h3", null, `Snapshot · ${vLab} · ${basisLab}`));
    card.append(h("p", "viz-sub", `Top figure = the measure; below = change vs a year earlier in percentage points (for GPW growth: growth now less growth a year earlier, so positive = accelerating). Green = better, red = worse. Hover a figure for the companies included.${halfGap ? " London companies report half-years only, so they are not in Q1 or Q3 quarterly views; use TTM, or Q2 or Q4." : ""}`));
    const wrap = h("div", "tablewrap"), t = h("table"), thead = h("thead"), tr = h("tr");
    tr.append(h("th", null, "")); MET.forEach((m) => tr.append(h("th", "num", m.label))); thead.append(tr); t.append(thead);
    const tb = h("tbody");
    GROUPS.forEach((gr) => {
      const r = h("tr"); const th = h("td", null, gr.label); if (gr.key === "all") th.style.fontWeight = "bold";
      const key = h("span"); key.style.cssText = `display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;background:${GCOL[gr.key]}`; th.prepend(key);
      r.append(th); MET.forEach((m) => r.append(cell(m, cur.g[gr.key][m.k], true)));
      if (gr.key === "all") r.style.borderBottom = "2px solid #c3c2b7";
      tb.append(r);
    });
    if (selfIn) {
      const r = h("tr"); r.style.borderTop = "2px solid #c3c2b7"; const th = h("td", null, "Ascot");
      const key = h("span"); key.style.cssText = `display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;background:${ASCOT_COL}`; th.prepend(key);
      r.append(th); MET.forEach((m) => r.append(cell(m, cur.s[m.k], false))); tb.append(r);
    }
    t.append(tb); wrap.append(t); card.append(wrap); container.append(card);
  }

  // ---------- 2. trend chart ----------
  {
    const m = MET.find((x) => x.k === st.metric) || MET[1];
    const card = h("div", "viz-card"), head = h("div", "trend-head");
    head.append(h("h3", null, `${m.label} over time · ${basisLab}`));
    const sel = h("select"); MET.forEach((x) => { const o = h("option", null, x.label); o.value = x.k; if (x.k === m.k) o.selected = true; sel.append(o); });
    sel.addEventListener("change", () => { st.metric = sel.value; onState(); }); head.append(sel);
    const tg = h("div", "toggle"); [["level", "Level"], ["chg", "Change vs a year earlier"]].forEach(([k, l]) => { const b = h("button", k === st.show ? "on" : null, l); b.addEventListener("click", () => { st.show = k; onState(); }); tg.append(b); });
    head.append(tg); card.append(head);
    const chg = st.show === "chg";
    const per = view.type === "Quarterly" ? "Each quarter" : view.type === "TTM" ? "Trailing twelve months at each quarter" : view.type === "YTD" ? "Year to date at each quarter" : "Each full year";
    card.append(h("p", "viz-sub", `${per}, up to ${vLab}. ${chg ? (m.k === "gpwGrowth" ? "Growth now less growth a year earlier, in points: above zero = accelerating, below = slowing." : "Change vs a year earlier, in points, on the same companies: shows whether the measure is improving or worsening, and how fast.") : "Thick line = aggregate P&C universe; coloured lines = cohorts; dashed = Ascot."}${view.type === "Quarterly" ? " Quarterly lines swing with Q3 cat losses and London half-years; TTM is steadier." : ""}`));
    const val = (a) => chg ? a.c : (isNum(a.v) ? a.v * 100 : null);
    const lines = GROUPS.map((gr) => ({ key: gr.key, label: gr.label, color: GCOL[gr.key], w: gr.key === "all" ? 3 : 1.8, pts: ser.map((x) => val(x.g[gr.key][m.k])), n: ser.map((x) => x.g[gr.key][m.k].n) }));
    if (selfIn) lines.push({ key: "self", label: "Ascot", color: ASCOT_COL, w: 1.8, dash: "5 4", pts: ser.map((x) => val(x.s[m.k])) });
    const all = lines.flatMap((l) => l.pts).filter(isNum);
    if (all.length) {
      const W = Math.max(card.clientWidth || 1100, 760) - 40, H = 320, L = 56, R = 20, T = 12, B = 30;
      const lo = chg ? Math.min(0, ...all) : Math.min(...all), hi = chg ? Math.max(0, ...all) : Math.max(...all);
      const pad = (hi - lo) * 0.08 || 1, ticks = niceTicks(lo - (chg ? 0 : pad), hi + (chg ? 0 : pad), 6), y = scale(ticks[0], ticks[ticks.length - 1], H - B, T);
      const step = (W - L - R) / Math.max(1, ser.length), x = (i) => L + step * (i + 0.5);
      const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${m.label} over time` });
      ticks.forEach((v) => { el("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: v === 0 ? INK.axis : INK.grid }, svg); text(svg, L - 8, y(v) + 4, chg ? ptsF(v) : (v < 0 ? `(${Math.abs(v)}%)` : `${v}%`), { "text-anchor": "end", fill: INK.muted, "font-size": 11 }); });
      ser.forEach((s, i) => { if (ser.length <= 16 || i % Math.ceil(ser.length / 16) === 0) text(svg, x(i), H - 10, s.lab, { "text-anchor": "middle", fill: INK.muted, "font-size": 11 }); });
      lines.forEach((l) => {
        let d = "", pen = false; l.pts.forEach((v, i) => { if (isNum(v)) { d += `${pen ? "L" : "M"}${x(i)},${y(v)}`; pen = true; } else pen = false; });
        if (d) el("path", { d, fill: "none", stroke: l.color, "stroke-width": l.w, "stroke-dasharray": l.dash || "", "stroke-linejoin": "round" }, svg);
        l.pts.forEach((v, i) => { if (isNum(v)) el("circle", { cx: x(i), cy: y(v), r: l.key === "all" ? 3.5 : 2.5, fill: l.color }, svg); });
      });
      ser.forEach((s, i) => {
        const g = el("g", {}, svg); el("rect", { x: x(i) - step / 2, y: T, width: step, height: H - B - T, fill: "transparent" }, g);
        g.addEventListener("pointermove", (e) => showTip(e, lines.map((l) => ({ value: isNum(l.pts[i]) ? (chg ? ptsF(l.pts[i]) + " pts" : pct(l.pts[i] / 100)) : "–", label: l.label + (l.n ? ` (${l.n[i]} cos)` : ""), color: l.color })), `${m.label} · ${s.lab}`));
        g.addEventListener("pointerleave", hideTip);
      });
      card.append(svg);
      legend(card, lines.map((l) => ({ label: l.label, color: l.color })));
    } else card.append(h("p", "viz-empty", "No data for this measure in this view."));
    container.append(card);
  }

  // ---------- 3. history table for one group ----------
  {
    const gr = GROUPS.find((x) => x.key === st.group) || UNIVERSE;
    const card = h("div", "viz-card"), head = h("div", "trend-head");
    head.append(h("h3", null, `History · ${gr.label} · ${basisLab}`));
    const sel = h("select"); GROUPS.forEach((x) => { const o = h("option", null, x.label); o.value = x.key; if (x.key === gr.key) o.selected = true; sel.append(o); });
    sel.addEventListener("change", () => { st.group = sel.value; onState(); }); head.append(sel); card.append(head);
    card.append(h("p", "viz-sub", "Latest period first. Below each figure: change vs a year earlier (pts). Hover a figure for the companies included."));
    const wrap = h("div", "tablewrap"), t = h("table"), thead = h("thead"), tr = h("tr");
    tr.append(h("th", null, "Period")); MET.forEach((m) => tr.append(h("th", "num", m.label))); thead.append(tr); t.append(thead);
    const tb = h("tbody");
    [...ser].reverse().forEach((s) => { const r = h("tr"); r.append(h("td", null, s.lab)); MET.forEach((m) => r.append(cell(m, s.g[gr.key][m.k], true))); tb.append(r); });
    t.append(tb); wrap.append(t); card.append(wrap); container.append(card);
  }

  // ---------- definitions ----------
  {
    const box = h("div", "viz-note");
    const add = (term, txt) => { const p = h("p"); p.style.margin = "3px 0"; if (term) p.append(h("strong", null, term), document.createTextNode(": ")); p.append(document.createTextNode(txt)); box.append(p); };
    const t = h("p"); t.style.margin = "8px 0 4px"; t.append(h("strong", null, "How to read this tab")); box.append(t);
    add("Aggregate P&C universe", `the ${UNIVERSE.tickers.length} listed companies in the four cohorts below, taken together. It is weighted to the largest companies, so it moves mostly with the large commercial carriers; it is a view of this group of companies, not the whole market (no mutuals, little personal lines). Ascot is never included; it is shown alongside.`);
    add("Cohorts", COHORTS.map((c) => `${c.label} (${c.tickers.join(", ")})`).join("; ") + ".");
    add("Weighted", "the figure for the cohort's combined book. Ratios: each company's ratio weighted by its net premiums earned (NPE). GPW growth: total gross premiums written now ÷ total a year earlier − 1. Operating ROE: each company's operating ROE (annualized operating income ÷ average common equity) weighted by its common equity at period end.");
    add("Median company", "the middle company's figure, the same median as on Results Snapshot (GPW growth uses net premiums where a company does not disclose gross): shows what is typical, with the largest companies counting no more than the smallest. A big gap between weighted and median is itself a finding.");
    add("Complete periods only", "a company counts in a period only when every quarter of the view is filled (for example all four quarters of a TTM view); a company with missing quarters is left out of that period rather than counted on a partial figure.");
    add("Same companies", "every comparison with a year earlier uses only companies with figures in both periods, so companies entering or leaving the data do not show up as a change. GPW growth uses only companies with the same quarters filled in both periods.");
    add("What growth includes", "reported growth, including acquisitions and disposals (for example Travelers' Canadian sale, Skyward's Apollo purchase) and currency. It is not organic growth.");
    add("Company figures", "each company's ratio, growth and ROE are exactly what Results Snapshot shows for the same view. Operating ROE uses one formula for every company; cat thresholds, PYD and operating income follow each company's own definition.");
    add("Half-year reporters", "Beazley, Hiscox, Lancashire and Conduit report only H1 and H2. In quarterly views they enter in Q2 and Q4 with half-year figures, weighted as one quarter of premium; they are absent from Q1 and Q3 quarterly views. TTM views avoid this.");
    add("History", "the series runs from the first period with data; the backfill of earlier years will extend it.");
    container.append(box);
  }
}
