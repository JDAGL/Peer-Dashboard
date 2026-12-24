// Returns tab: operating ROE build table, ROE decomposition bars, business-model map, company trend.
// v5 components: underwriting, core investment, fund gains, non-P&C businesses, noncontrolling interests, corporate and other, tax;
// then non-operating items to net income ROE. (The book value build is on the Capital tab: capital_structure.js.)
import { showTip, hideTip, el, text, niceTicks, scale, legend } from "./charts.js";
import { COHORTS } from "./reserves_summary.js";
import { COMPANY_ROE_BASIS } from "./roe.js";

const isNum = (v) => typeof v === "number" && !isNaN(v);
const INK = { primary: "#0b0b0b", secondary: "#52514e", muted: "#898781", grid: "#e1e0d9", axis: "#c3c2b7" };
const COMP = [
  { k: "c_uw", label: "Underwriting", color: "#2a78d6" },
  { k: "c_core", label: "Core investment", color: "#1baf7a" },
  { k: "c_fund", label: "Fund gains", color: "#8fd6b4" },
  { k: "c_nonpc", label: "Non-P&C businesses", color: "#6250d6" },
  { k: "c_out", label: "Noncontrolling interests", color: "#e87ba4" },
  { k: "c_corp", label: "Corporate and other", color: "#eb6834" },
  { k: "c_tax", label: "Tax", color: "#898781" },
];
const SELF_NAME = "Ascot Group";
// Footnote with each defined term in bold (text set with textContent only)
function defs(title, items) {
  const box = document.createElement("div"); box.className = "viz-note defs";
  if (title) { const t = document.createElement("p"); t.style.margin = "8px 0 4px"; const b = document.createElement("strong"); b.textContent = title; t.append(b); box.append(t); }
  items.forEach(([term, text]) => { const p = document.createElement("p"); p.style.margin = "3px 0";
    if (term) { const b = document.createElement("strong"); b.textContent = term; p.append(b, document.createTextNode(": ")); }
    p.append(document.createTextNode(text)); box.append(p); });
  return box;
}
const COHORT_COLOR = { lc: "#2a78d6", es: "#eb6834", bm: "#1baf7a", ld: "#eda100" };
const SELF = "ASCOT";
const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
const pct = (v, d = 1) => !isNum(v) ? "–" : (v < 0 ? `(${(Math.abs(v) * 100).toFixed(d)}%)` : `${(v * 100).toFixed(d)}%`);
const x2 = (v) => !isNum(v) ? "–" : `${v.toFixed(2)}x`;
const median = (a) => { const s = a.filter(isNum).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const plabel = (p) => `${p - Math.floor((p - 1) / 4) * 4}Q${String(Math.floor((p - 1) / 4)).slice(2)}`;
const COMPANY_NOTES = {
  CNA: "Includes the Life & Group (long-term care) run-off block: investment leverage is overstated and its losses sit in other operating.",
  HG: "Hamilton's operating income includes the TS Hamilton Fund's result (marked-to-market gains and the fund's own net investment income). Where the workbook separates it, it shows as fund gains after Two Sigma's incentive allocation, and core investment covers the rest of the portfolio; otherwise it sits in investment and the yield swings.",
  ASIC: "Ategrity's adjusted net income includes realized and unrealized gains on its consolidated fund. Where the workbook separates them, they show as fund gains; otherwise they sit in investment and the yield swings.",
  EG: "The underwriting margin covers the whole company; Everest's headline combined ratio on the other tabs is its Core basis, so the two do not tie.",
  SPNT: "Premiums and leverage cover the whole company; SiriusPoint's headline combined ratio on the other tabs is its Core basis, so the two do not tie.",
  MKL: "No after-tax operating measure is published, so operating ROE is blank; pre-tax decomposition shown.",
  BEZ: "No after-tax operating measure published; pre-tax decomposition shown.", LRE: "No after-tax operating measure published; pre-tax decomposition shown.", CRE: "No after-tax operating measure published; pre-tax decomposition shown.",
};

export function renderCapital(container, cap, st, onState) {
  hideTip(); container.replaceChildren();
  const per = st.per || "q", ttm = per === "ttm";
  const asOf = st.asOf;
  const coh = st.cohort === "all" ? null : COHORTS.find((c) => c.key === st.cohort);
  const tickers = cap.tickers.filter((t) => t === SELF || !coh || coh.tickers.includes(t));
  // Medians follow Results Snapshot: an older half-year is shown but not counted, except in a TTM view, where it is a full twelve months.
  const inMed = (r) => !r.m.lag || ttm;
  const get = (t, p) => (per === "ttm" ? cap.ttm(t, p) : per === "q" ? cap.quarter(t, p) : cap.ytd(t, p));
  // Half-year reporters have no Q1/Q3 figures: fall back to their latest half-year, labelled.
  const getAsOf = (t, at = asOf) => {
    let m = get(t, at);
    if ((!m || !m.has) && cap.by[`${t}|${at - 1}`]?.qc === 2) { const p = at - 1; m = get(t, p); if (m) m = { ...m, lag: `${p % 4 === 2 ? "H1" : "H2"} ${String(Math.floor((p - 1) / 4)).slice(2)}` }; }
    return m;
  };
  const rows = tickers.map((t) => ({ t, m: getAsOf(t) })).filter((r) => r.m && r.m.has && (isNum(r.m.pretax) || isNum(r.m.std_oroe)));
  const lagOf = Object.fromEntries(rows.filter((r) => r.m.lag).map((r) => [r.t, r.m.lag]));
  const nm = (t) => (cap.names[t] || (t === SELF ? SELF_NAME : t)) + (lagOf[t] ? ` (${lagOf[t]})` : "");
  // Ascot placeholder row in the tables until its capital rows are filled
  const tableRows = rows.some((r) => r.t === SELF) ? rows : [{ t: SELF, m: { r: {} }, ph: true }, ...rows];
  const selfNote = rows.some((r) => r.t === SELF) ? null : h("p", "viz-note", "Ascot Group: no capital data yet. Its row fills in once the ASCOT rows of the capital workbook are entered and published.");
  const fyOf = (p) => Math.floor((p - 1) / 4);
  const viewLab = per === "ttm" ? `TTM to ${plabel(asOf)}` : per === "q" ? `${plabel(asOf)}, annualized` : per === "fy" ? `FY ${fyOf(asOf)}` : `YTD ${plabel(asOf)}, annualized`;
  rows.forEach((r) => { r.m = { ...r.m, co: cap.coRoe(r.t, r.m.r.pidx, per) }; r.m.co_gap = isNum(r.m.co) && isNum(r.m.std_oroe) ? r.m.co - r.m.std_oroe : null; });
  const peers = rows.filter((r) => r.t !== SELF && inMed(r));
  const medOroe = median(peers.map((r) => r.m.std_oroe));

  // ---------- 1. ROE build table (top of the tab) ----------
  {
    const card = h("div", "viz-card");
    card.append(h("h3", null, `Operating ROE build · ${viewLab}`), h("p", "viz-sub", "Underwriting margin × underwriting leverage + core investment yield × leverage + fund gains + non-P&C businesses + noncontrolling interests + corporate and other = pre-tax ROE; less tax = operating ROE; plus non-operating items = net income ROE. Click a column heading to sort; click a company for its trend. ⚑ = check flag from the workbook (hover for detail)."));
    const pts = (v) => !isNum(v) ? "–" : (v < 0 ? `(${(Math.abs(v) * 100).toFixed(1)})` : (v * 100).toFixed(1));
    const groups = [
      { l: "Underwriting", color: COMP[0].color, cols: [{ k: "uw_margin", l: "Margin", f: pct }, { k: "op_lev", l: "× Leverage", f: x2 }, { k: "c_uw", l: "= ROE pts", f: pts, sum: true }] },
      { l: "Core investment", color: COMP[1].color, cols: [{ k: "core_yield", l: "Yield", f: (v) => pct(v, 2) }, { k: "core_lev", l: "× Leverage", f: x2 }, { k: "c_core", l: "= ROE pts", f: pts, sum: true }] },
      { l: "Fund gains", color: COMP[2].color, cols: [{ k: "c_fund", l: "ROE pts", f: pts, sum: true }] },
      { l: "Non-P&C", color: COMP[3].color, cols: [{ k: "c_nonpc", l: "ROE pts", f: pts, sum: true }] },
      { l: "Noncontrolling interests", color: COMP[4].color, cols: [{ k: "c_out", l: "ROE pts", f: pts, sum: true }] },
      { l: "Corporate and other", color: COMP[5].color, cols: [{ k: "c_corp", l: "ROE pts", f: pts, sum: true }] },
      { l: "Pre-tax ROE", cols: [{ k: "pretax", l: "", f: pct, total: true }] },
      { l: "Tax", color: COMP[6].color, cols: [{ k: "c_tax", l: "ROE pts", f: pts, sum: true }] },
      { l: "Operating ROE", cols: [{ k: "std_oroe", l: "", f: pct, total: true }] },
      { l: "Non-operating", cols: [{ k: "c_nonop", l: "ROE pts", f: pts, sum: true }] },
      { l: "Net income ROE", cols: [{ k: "std_roe", l: "", f: pct, total: true }] },
      { l: "Company-reported", cols: [{ k: "co", l: "Operating ROE", f: pct, noMed: true }] },
    ];
    const cols = groups.flatMap((g, gi) => g.cols.map((c, ci) => ({ ...c, first: ci === 0 && gi > 0 })));
    const val = (r, k) => r.m[k];
    let list = [...tableRows];
    const key = (r) => isNum(r.m.std_oroe) ? r.m.std_oroe : isNum(r.m.pretax) ? r.m.pretax : -9;
    if (st.sort) list.sort((a, b) => { const x = val(a, st.sort.k), y = val(b, st.sort.k); if (!isNum(x)) return 1; if (!isNum(y)) return -1; return (x - y) * st.sort.d; });
    else list.sort((a, b) => key(b) - key(a));
    list.sort((a, b) => (b.t === SELF) - (a.t === SELF));
    const tbl = h("table", "scorecard capital-table dupont");
    const g1 = h("tr", "grp"); const c0 = h("th", null, "Company"); c0.rowSpan = 2; g1.append(c0);
    groups.forEach((g, gi) => { const th = h("th", gi ? "gstart" : "", ""); th.colSpan = g.cols.length;
      if (g.color) { const sw = h("span", "sw"); sw.style.background = g.color; th.append(sw); } th.append(document.createTextNode(g.l)); g1.append(th); });
    const fl0 = h("th", null, ""); fl0.rowSpan = 2; g1.append(fl0);
    const thr = h("tr");
    cols.forEach((c) => { const th = h("th", (c.first ? "gstart " : "") + "num", (c.l || "%") + (st.sort?.k === c.k ? (st.sort.d > 0 ? " ▲" : " ▼") : "")); th.style.cursor = "pointer";
      th.addEventListener("click", () => { st.sort = st.sort?.k === c.k ? { k: c.k, d: -st.sort.d } : { k: c.k, d: -1 }; onState(); }); thr.append(th); });
    const thead = h("thead"); thead.append(g1, thr); tbl.append(thead);
    const tb = h("tbody");
    const addCells = (tr, get, isMed, t) => cols.forEach((c) => { const td = h("td", "num" + (c.first ? " gstart" : "") + (c.sum ? " sum" : "") + (c.total ? " total" : ""), isMed && c.noMed ? "" : c.f(get(c.k))); if (c.k === "co" && !isMed && isNum(get("co"))) td.title = "Company-reported, own definition" + (COMPANY_ROE_BASIS[t] ? ": " + COMPANY_ROE_BASIS[t] : ""); tr.append(td); });
    list.forEach((r) => {
      const tr = h("tr", r.t === SELF ? "self" : ""); const name = h("td"); name.append(h("span", null, nm(r.t)), h("span", "tk", r.t)); tr.append(name);
      addCells(tr, (k) => val(r, k), false, r.t);
      const fl = per !== "q" || r.ph ? [] : cap.flags(r.m); const ftd = h("td", "flag", fl.length || COMPANY_NOTES[r.t] ? "⚑" : "");
      if (fl.length || COMPANY_NOTES[r.t]) { ftd.title = [...fl, COMPANY_NOTES[r.t]].filter(Boolean).join(" · ") + (r.m.r.notes ? "\n\nNotes: " + String(r.m.r.notes).slice(0, 600) : ""); }
      tr.append(ftd);
      if (!r.ph) tr.addEventListener("click", () => { st.company = r.t; onState(true); });
      tb.append(tr);
    });
    const med = h("tr", "cohort-row"); med.append(h("td", null, "Median"));
    // Fund gains, non-P&C and noncontrolling interests: a blank means the company has none, so it counts as zero in the median
    const ZERO_IF_BLANK = new Set(["c_fund", "c_nonpc", "c_out"]);
    addCells(med, (k) => median(peers.map((r) => (ZERO_IF_BLANK.has(k) && !isNum(val(r, k)) && isNum(r.m.pretax) ? 0 : val(r, k)))), true); med.append(h("td")); tb.append(med);
    tbl.append(tb); const wrap = h("div", "tablewrap"); wrap.append(tbl); card.append(wrap);
    if (selfNote) card.append(selfNote);
    card.append(defs("How to read the table", [
      [null, "Each row adds across: underwriting + core investment + fund gains + non-P&C + noncontrolling interests + corporate and other = pre-tax ROE; + tax = operating ROE; + non-operating = net income ROE. All on average common equity (including AOCI; opening balance and every period-end in the view), annualized. Operating ROE is the same figure as on every other tab. An older half-year (in brackets) is not in the medians, except in TTM views, where it is a full twelve months. Medians are taken column by column, so the median row does not add across; in the fund gains, non-P&C and noncontrolling interests columns a blank counts as zero."],
      ["Underwriting", "underwriting margin (underwriting income ÷ net premiums earned) × underwriting leverage (annualized net premiums earned ÷ equity)."],
      ["Everest and SiriusPoint", "the underwriting columns here use whole-company premiums, while their combined ratios on the other tabs are the companies' headline Core basis. The underwriting margin therefore does not equal 100% less the combined ratio."],
      ["Core investment", "yield × leverage on the core portfolio: (net investment income + other investment income − non-P&C segment investment income − fund gains) ÷ core invested assets (investments + cash + funds held, less non-P&C segment assets and fund assets). IFRS 17 companies' investment result is net of insurance finance expense."],
      ["Fund gains", "results the company includes in operating income that other companies' measures exclude. For Hamilton's TS Hamilton Fund and Ategrity's consolidated fund: the fund's whole result (realized and unrealized gains plus its own net investment income, usually a loss after management fees), after the fund manager's incentive allocation, including Hamilton's additional yearly allocation; fund return and leverage are in the chart tooltip. For RenaissanceRe (cat bonds), SiriusPoint and Hiscox: realized and unrealized gains on directly held portfolios, whose interest stays in core investment."],
      ["Non-P&C", "results of businesses outside P&C, such as CNA Life & Group, Hartford Employee Benefits, Markel Ventures and W. R. Berkley's non-insurance businesses. A segment's investment income moves here only when its invested assets are disclosed (not for Chubb Life or Old Republic Title in 2026). Chubb Life and Old Republic Title results that sit inside underwriting income stay in underwriting."],
      ["Noncontrolling interests", "the share of operating income belonging to third parties in vehicles the company consolidates (for example RenaissanceRe's DaVinci and Medici). Underwriting and investment include 100% of those vehicles; this column takes the third parties' share back out. Hamilton and Ategrity show 0.0: their only noncontrolling interest is the fund manager's incentive allocation (a performance fee: at Hamilton 30% of fund profits above a high watermark plus 25% of yearly profits above a 10% return; at Ategrity 20%), which is already netted from fund gains."],
      ["Corporate and other", "fees, foreign exchange, interest expense, corporate costs, operating adjustments and preferred dividends."],
      ["Tax", "operating ROE less pre-tax ROE (derived)."],
      ["Company-reported", "each company's own published operating ROE for the same period, on its own definition (hover a figure for the difference). For reference only: it is not part of the build and has no median. Blank where none is published for the period."],
      ["Non-operating", "net income ROE less operating ROE: realized and unrealized gains and one-off items the company's operating measure excludes."],
    ]));

    // Other indicators, collapsed
    const det = h("details", "ctx"); det.open = !!st.ctxOpen; det.addEventListener("toggle", () => { st.ctxOpen = det.open; }); det.append(h("summary", null, "Other capital indicators (not part of the ROE build)"));
    const oc = [
      { k: "std_oroe_xa", l: "Operating ROE ex-AOCI", f: pct }, { k: "co_gap", l: "Company-reported less ours (pts)", f: pts }, { k: "inv_yield", l: "Total investment yield (before split)", f: (v) => pct(v, 2) }, { k: "inv_lev", l: "Total investment leverage", f: x2 },
      { k: "wr_lev", l: "Writing leverage (NPW ÷ equity)", f: x2 }, { k: "res_lev", l: "Reserve leverage", f: x2 }, { k: "fin_lev", l: "Financial leverage", f: pct },
    ];
    const ov = (r, k) => r.m[k];
    const balance = new Set(["res_lev", "fin_lev"]);   // period-end figures: an older half-year is never in the median
    const t2 = h("table", "scorecard capital-table"), h2 = h("tr"); h2.append(h("th", null, "Company")); oc.forEach((c) => h2.append(h("th", "num", c.l)));
    const th2 = h("thead"); th2.append(h2); t2.append(th2); const b2 = h("tbody");
    list.forEach((r) => { const tr = h("tr", r.t === SELF ? "self" : ""); const name = h("td"); name.append(h("span", null, nm(r.t)), h("span", "tk", r.t)); tr.append(name);
      oc.forEach((c) => tr.append(h("td", "num", c.f(ov(r, c.k))))); if (!r.ph) tr.addEventListener("click", () => { st.company = r.t; onState(true); }); b2.append(tr); });
    const m2 = h("tr", "cohort-row"); m2.append(h("td", null, "Median")); oc.forEach((c) => m2.append(h("td", "num", c.f(median(peers.filter((r) => !balance.has(c.k) || !r.m.lag).map((r) => ov(r, c.k))))))); b2.append(m2);
    t2.append(b2); const w2 = h("div", "tablewrap"); w2.append(t2); det.append(w2,
      defs(null, [
        ["Total investment yield and leverage", "all invested assets before the v5 split (the previous 'investment' figures)."],
        ["Writing leverage", "annualized net premiums written (NPW) ÷ equity; it runs ahead of underwriting leverage when a company is growing."],
        ["Reserve leverage", "net loss reserves ÷ common equity."],
        ["Financial leverage", "(debt + preferred) ÷ (debt + preferred + common equity)."],
      ]));
    card.append(det);
    container.append(card);
  }

  // ---------- 2. where ROE comes from ----------
  {
    const card = h("div", "viz-card");
    card.append(h("h3", null, `Where operating ROE comes from · ${viewLab}`),
      h("p", "viz-sub", "Operating ROE on average common equity (the same figure as on Results Snapshot), split into underwriting (margin × underwriting leverage), core investment (yield × investment leverage), fund gains, non-P&C businesses, noncontrolling interests, corporate and other, and tax. The dot is operating ROE; a hollow ring means only the pre-tax sum is available."));
    const list = [...rows].sort((a, b) => (b.t === SELF) - (a.t === SELF) || ((isNum(b.m.std_oroe) ? b.m.std_oroe : b.m.pretax ?? -9) - (isNum(a.m.std_oroe) ? a.m.std_oroe : a.m.pretax ?? -9)));
    const W = Math.max(card.clientWidth || 1100, 760) - 40, rowH = 26, left = 230, right = 90, top = 22, H = top + list.length * rowH + 28;
    let lo = 0, hi = 0;
    list.forEach(({ m }) => { let p = 0, n = 0; COMP.forEach((c) => { const v = m[c.k]; if (isNum(v)) { if (v > 0) p += v; else n += v; } }); hi = Math.max(hi, p, N0(m.std_oroe)); lo = Math.min(lo, n, N0(m.std_oroe)); });
    const ticks = niceTicks(lo, hi, 6), x = scale(ticks[0], ticks[ticks.length - 1], left, W - right);
    const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "ROE decomposition" });
    ticks.forEach((t) => { el("line", { x1: x(t), x2: x(t), y1: top - 4, y2: H - 24, stroke: t === 0 ? INK.axis : INK.grid }, svg); text(svg, x(t), H - 8, pct(t, 0), { "text-anchor": "middle", fill: INK.muted, "font-size": 11 }); });
    if (isNum(medOroe)) { el("line", { x1: x(medOroe), x2: x(medOroe), y1: top - 8, y2: H - 24, stroke: INK.secondary, "stroke-width": 1.5, "stroke-dasharray": "4 3" }, svg); text(svg, x(medOroe), top - 10, `Median ${pct(medOroe)}`, { "text-anchor": "middle", fill: INK.secondary, "font-size": 11 }); }
    list.forEach(({ t, m }, i) => {
      const y = top + i * rowH, bh = 16, yb = y + (rowH - bh) / 2, g = el("g", { class: "viz-hit" }, svg);
      el("rect", { x: 0, y, width: W, height: rowH, fill: t === SELF ? "#e8f3fc" : "transparent" }, g);
      text(g, left - 10, y + rowH / 2 + 4, nm(t), { "text-anchor": "end", fill: t === SELF ? INK.primary : INK.secondary, "font-weight": t === SELF ? 700 : 400 });
      let pos = 0, neg = 0;
      COMP.forEach((c) => { const v = m[c.k]; if (!isNum(v) || v === 0) return; const a = v > 0 ? pos : neg, b = a + v; if (v > 0) pos = b; else neg = b;
        el("rect", { x: Math.min(x(a), x(b)), y: yb, width: Math.max(1, Math.abs(x(b) - x(a)) - 1), height: bh, fill: c.color, rx: 1.5 }, g); });
      const tot = isNum(m.std_oroe) ? m.std_oroe : m.pretax;
      if (isNum(tot)) {
        el("circle", { cx: x(tot), cy: y + rowH / 2, r: 4.5, fill: isNum(m.std_oroe) ? INK.primary : "#fff", stroke: INK.primary, "stroke-width": 2 }, g);
        text(g, W - right + 8, y + rowH / 2 + 4, `${pct(tot)}${isNum(m.std_oroe) ? "" : " pre-tax"}`, { "font-size": 11.5, fill: INK.primary, "font-weight": 600, class: "num" });
      }
      g.addEventListener("pointermove", (e) => showTip(e, [
        ...COMP.map((c) => ({ value: pct(m[c.k]), label: c.label, color: c.color })),
        { value: pct(m.std_oroe), label: "Operating ROE" },
        ...(isNum(m.co) ? [{ value: pct(m.co), label: "Company-reported, own definition" }] : []),
        { value: `${pct(m.uw_margin)} × ${x2(m.op_lev)}`, label: "UW margin × underwriting leverage" },
        { value: `${pct(m.core_yield, 2)} × ${x2(m.core_lev)}`, label: "Core yield × core investment leverage" },
        ...(isNum(m.c_fund) ? [{ value: `${pct(m.fund_ret)} × ${x2(m.fund_lev)}`, label: "Fund return × fund leverage" }] : []),
        { value: pct(m.c_nonop), label: "Non-operating items" }, { value: pct(m.std_roe), label: "Net income ROE" },
        ...(isNum(m.imp_tax) ? [{ value: pct(m.imp_tax), label: "Implied tax rate" }] : []),
        ...(COMPANY_NOTES[t] ? [{ value: "", label: COMPANY_NOTES[t] }] : []),
      ], `${nm(t)} · ${viewLab}`));
      g.addEventListener("pointerleave", hideTip);
      g.addEventListener("click", () => { st.company = t; onState(true); });
    });
    card.append(svg);
    legend(card, [...COMP.map((c) => ({ label: c.label, color: c.color, kind: "rect" })), { label: "Operating ROE", color: INK.primary, kind: "dot" }]);
    const missing = tickers.filter((t) => !rows.some((r) => r.t === t));
    if (Object.keys(lagOf).length) card.append(h("p", "viz-note", `Half-year reporters show their latest half-year (in brackets) where ${viewLab} has no figures.`));
    if (missing.length) card.append(h("p", "viz-note", `Not available for ${viewLab}: ${missing.map(nm).join(", ")}${per !== "q" ? " (needs every period in the range and opening equity)" : ""}.`));
    container.append(card);
  }

  // ---------- 3. business model map ----------
  {
    const card = h("div", "viz-card");
    card.append(h("h3", null, `Business model map · ${viewLab}`), h("p", "viz-sub", "Investment leverage (average P&C invested assets, core plus funds, ÷ average common equity; non-P&C segment assets excluded where the workbook separates them) against underwriting leverage (annualized net premiums earned ÷ average common equity). Equity includes AOCI. Lines at the medians. Reinsurers and investment-heavy models sit right; premium-heavy specialty writers sit up."));
    const pts = rows.filter((r) => isNum(r.m.inv_lev_pc) && isNum(r.m.op_lev)).map((r) => ({ ...r, m: { ...r.m, inv_lev: r.m.inv_lev_pc } }));
    if (pts.length >= 3) {
      const W = Math.max(card.clientWidth || 1100, 760) - 40, H = 420, L = 60, R = 30, T = 16, B = 46;
      const xt = niceTicks(0, Math.max(...pts.map((p) => p.m.inv_lev)), 6), yt = niceTicks(0, Math.max(...pts.map((p) => p.m.op_lev)), 5);
      const x = scale(xt[0], xt[xt.length - 1], L, W - R), y = scale(yt[0], yt[yt.length - 1], H - B, T);
      const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Business model map" });
      xt.forEach((t) => { el("line", { x1: x(t), x2: x(t), y1: T, y2: H - B, stroke: INK.grid }, svg); text(svg, x(t), H - B + 16, `${t}x`, { "text-anchor": "middle", fill: INK.muted, "font-size": 11 }); });
      yt.forEach((t) => { el("line", { x1: L, x2: W - R, y1: y(t), y2: y(t), stroke: INK.grid }, svg); text(svg, L - 8, y(t) + 4, `${t}x`, { "text-anchor": "end", fill: INK.muted, "font-size": 11 }); });
      text(svg, (L + W - R) / 2, H - 6, "Investment leverage →", { "text-anchor": "middle", fill: INK.secondary });
      const yl = text(svg, 14, (T + H - B) / 2, "Underwriting leverage →", { "text-anchor": "middle", fill: INK.secondary }); yl.setAttribute("transform", `rotate(-90 14 ${(T + H - B) / 2})`);
      const mx = median(pts.filter((p) => p.t !== SELF && inMed(p)).map((p) => p.m.inv_lev)), my = median(pts.filter((p) => p.t !== SELF && inMed(p)).map((p) => p.m.op_lev));
      el("line", { x1: x(mx), x2: x(mx), y1: T, y2: H - B, stroke: INK.secondary, "stroke-width": 1.2, "stroke-dasharray": "4 3" }, svg);
      el("line", { x1: L, x2: W - R, y1: y(my), y2: y(my), stroke: INK.secondary, "stroke-width": 1.2, "stroke-dasharray": "4 3" }, svg);
      const placed = [];
      [...pts].sort((a, b) => (a.t === SELF) - (b.t === SELF)).forEach((p) => {
        const c = COHORTS.find((k) => k.tickers.includes(p.t)), col = p.t === SELF ? "#272169" : COHORT_COLOR[c?.key] || INK.muted;
        const cx = x(p.m.inv_lev), cy = y(p.m.op_lev);
        el("circle", { cx, cy, r: p.t === SELF ? 7 : 5.5, fill: col, stroke: "#fff", "stroke-width": 2 }, svg);
        const w = p.t.length * 7;
        if (!placed.some((q) => Math.abs(q.x - (cx + 8)) < w && Math.abs(q.y - cy) < 12)) { placed.push({ x: cx + 8, y: cy }); text(svg, cx + 8, cy + 4, p.t, { "font-size": 11, fill: p.t === SELF ? INK.primary : INK.secondary, "font-weight": p.t === SELF ? 700 : 500 }); }
      });
      const hit = el("rect", { x: L, y: T, width: W - L - R, height: H - B - T, fill: "transparent" }, svg);
      hit.addEventListener("pointermove", (e) => { const b = svg.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top; let best = null, bd = 22;
        pts.forEach((p) => { const d = Math.hypot(x(p.m.inv_lev) - px, y(p.m.op_lev) - py); if (d < bd) { bd = d; best = p; } });
        if (!best) return hideTip();
        showTip(e, [{ value: x2(best.m.inv_lev), label: "Investment leverage" }, { value: x2(best.m.op_lev), label: "Underwriting leverage" }, { value: pct(best.m.std_oroe), label: "Operating ROE" }, ...(COMPANY_NOTES[best.t] ? [{ value: "", label: COMPANY_NOTES[best.t] }] : [])], nm(best.t)); });
      hit.addEventListener("pointerleave", hideTip);
      card.append(svg);
      legend(card, [...COHORTS.map((c) => ({ label: c.label, color: COHORT_COLOR[c.key], kind: "dot" })), { label: "Ascot", color: "#272169", kind: "dot" }, { label: "Medians", color: INK.secondary }]);
    } else card.append(h("p", "viz-empty", "Not enough companies with leverage data for this period."));
    container.append(card);
  }

  // ---------- 4. company trend ----------
  {
    const t = st.company && cap.tickers.includes(st.company) ? st.company : (cap.tickers.includes(SELF) ? SELF : rows[0]?.t);
    const card = h("div", "viz-card"); card.id = "capTrend";
    const head = h("div", "trend-head"); head.append(h("h3", null, `Operating ROE over time · ${cap.names[t] || t}`));
    const sel = h("select"); cap.tickers.slice().sort((a, b) => (cap.names[a] || a).localeCompare(cap.names[b] || b)).forEach((x) => { const o = h("option", null, `${cap.names[x] || x} (${x})`); o.value = x; if (x === t) o.selected = true; sel.append(o); });
    sel.addEventListener("change", () => { st.company = sel.value; onState(); }); head.append(sel); card.append(head);
    card.append(h("p", "viz-sub", `${ttm ? "Trailing twelve months" : per === "q" ? "Each quarter annualized" : per === "fy" ? "Each full year" : "Year to date at each quarter, annualized"} · bars = components, ${document.documentElement.classList.contains("term") ? "white" : "black"} line = operating ROE, dashed = median operating ROE${COMPANY_NOTES[t] ? " · " + COMPANY_NOTES[t] : ""}`));
    const ser = cap.periods.filter((p) => p <= asOf && (per !== "fy" || p % 4 === 0)).map((p) => ({ p, m: get(t, p), med: median(cap.tickers.filter((x) => x !== SELF && (!coh || coh.tickers.includes(x))).map((x) => (ttm ? getAsOf(x, p) : get(x, p))?.std_oroe)) })).filter((s) => s.m && s.m.has);
    if (ser.length) {
      const W = Math.max(card.clientWidth || 1100, 760) - 40, H = 300, L = 56, R = 20, T = 12, B = 30;
      const vals = []; ser.forEach(({ m, med }) => { let p = 0, n = 0; COMP.forEach((c) => { const v = m[c.k]; if (isNum(v)) { if (v > 0) p += v; else n += v; } }); vals.push(p, n, N0(m.std_oroe), N0(med)); });
      const ticks = niceTicks(Math.min(0, ...vals), Math.max(0, ...vals), 6), y = scale(ticks[0], ticks[ticks.length - 1], H - B, T);
      const step = (W - L - R) / ser.length, bw = Math.min(36, step * 0.6), x = (i) => L + step * (i + 0.5);
      const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Company ROE trend" });
      ticks.forEach((v) => { el("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: v === 0 ? INK.axis : INK.grid }, svg); text(svg, L - 8, y(v) + 4, pct(v, 0), { "text-anchor": "end", fill: INK.muted, "font-size": 11 }); });
      ser.forEach(({ p, m, med }, i) => {
        let pos = 0, neg = 0; const g = el("g", { class: "viz-hit" }, svg);
        el("rect", { x: x(i) - step / 2, y: T, width: step, height: H - B - T, fill: "transparent" }, g);
        COMP.forEach((c) => { const v = m[c.k]; if (!isNum(v) || !v) return; const a = v > 0 ? pos : neg, b = a + v; if (v > 0) pos = b; else neg = b;
          el("rect", { x: x(i) - bw / 2, y: Math.min(y(a), y(b)), width: bw, height: Math.max(1, Math.abs(y(b) - y(a)) - 1), fill: c.color, rx: 1.5 }, g); });
        text(g, x(i), H - 10, per === "fy" ? `FY${String(fyOf(p)).slice(2)}` : plabel(p), { "text-anchor": "middle", fill: INK.muted, "font-size": 11 });
        g.addEventListener("pointermove", (e) => showTip(e, [...COMP.map((c) => ({ value: pct(m[c.k]), label: c.label, color: c.color })), { value: pct(m.std_oroe), label: "Operating ROE" }, { value: pct(med), label: "Median operating ROE" }], `${cap.names[t] || t} · ${per === "fy" ? `FY ${fyOf(p)}` : (ttm ? "TTM to " : per === "ytd" ? "YTD " : "") + plabel(p)}`));
        g.addEventListener("pointerleave", hideTip);
      });
      const line = (acc, attrs) => { let d = "", pen = false; ser.forEach((s, i) => { const v = acc(s); if (isNum(v)) { d += `${pen ? "L" : "M"}${x(i)},${y(v)}`; pen = true; } else pen = false; }); el("path", { d, fill: "none", "stroke-width": 2, "stroke-linejoin": "round", ...attrs }, svg); };
      line((s) => s.med, { stroke: INK.secondary, "stroke-dasharray": "5 4" });
      line((s) => s.m.std_oroe, { stroke: INK.primary });
      ser.forEach((s, i) => { if (isNum(s.m.std_oroe)) el("circle", { cx: x(i), cy: y(s.m.std_oroe), r: 3.5, fill: INK.primary, stroke: "#fff", "stroke-width": 1.5 }, svg); });
      card.append(svg);
      legend(card, [...COMP.map((c) => ({ label: c.label, color: c.color, kind: "rect" })), { label: "Operating ROE", color: INK.primary }, { label: "Median", color: INK.secondary }]);
    } else card.append(h("p", "viz-empty", "No data for this company."));
    container.append(card);
  }
}
const N0 = (v) => (isNum(v) ? v : 0);
