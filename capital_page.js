// Capital tab: ROE decomposition bars, business-model map, ROE build table, company trend.
import { showTip, hideTip, el, text, niceTicks, scale, legend } from "./charts.js";
import { COHORTS } from "./reserves_summary.js";

const isNum = (v) => typeof v === "number" && !isNaN(v);
const INK = { primary: "#0b0b0b", secondary: "#52514e", muted: "#898781", grid: "#e1e0d9", axis: "#c3c2b7" };
const COMP = [
  { k: "c_uw", label: "Underwriting", color: "#2a78d6" },
  { k: "c_inv", label: "Investment", color: "#1baf7a" },
  { k: "c_oth", label: "Other operating", color: "#eb6834" },
  { k: "c_tax", label: "Tax and other", color: "#898781" },
];
const COHORT_COLOR = { lc: "#2a78d6", es: "#eb6834", bm: "#1baf7a", ld: "#eda100" };
const SELF = "ASCOT";
const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
const pct = (v, d = 1) => !isNum(v) ? "–" : (v < 0 ? `(${(Math.abs(v) * 100).toFixed(d)}%)` : `${(v * 100).toFixed(d)}%`);
const x2 = (v) => !isNum(v) ? "–" : `${v.toFixed(2)}x`;
const median = (a) => { const s = a.filter(isNum).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const plabel = (p) => `${p - Math.floor((p - 1) / 4) * 4}Q${String(Math.floor((p - 1) / 4)).slice(2)}`;
const COMPANY_NOTES = {
  CNA: "Includes the Life & Group (long-term care) run-off block: investment leverage is overstated and its losses sit in other operating.",
  HG: "Investment result includes the consolidated Two Sigma Hamilton Fund, which is marked to market, so quarterly yields swing (TTM is steadier). Where the workbook nets out outside investors, yield and leverage are on Hamilton's own share.",
  MKL: "No after-tax operating measure is published, so operating ROE is blank; pre-tax decomposition shown.",
  BEZ: "No after-tax operating measure published; pre-tax decomposition shown.", LRE: "No after-tax operating measure published; pre-tax decomposition shown.", CRE: "No after-tax operating measure published; pre-tax decomposition shown.",
};

export function renderCapital(container, cap, st, onState) {
  hideTip(); container.replaceChildren();
  const ttm = st.view === "ttm";
  const asOf = st.asOf;
  const coh = st.cohort === "all" ? null : COHORTS.find((c) => c.key === st.cohort);
  const tickers = cap.tickers.filter((t) => t === SELF || !coh || coh.tickers.includes(t));
  const get = (t, p) => (ttm ? cap.ttm(t, p) : cap.quarter(t, p));
  // Half-year reporters have no Q1/Q3 figures: fall back to their latest half-year, labelled.
  const getAsOf = (t) => {
    let m = get(t, asOf);
    if ((!m || !m.has) && cap.by[`${t}|${asOf - 1}`]?.qc === 2) { const p = asOf - 1; m = get(t, p); if (m) m = { ...m, lag: `${p % 4 === 2 ? "H1" : "H2"} ${String(Math.floor((p - 1) / 4)).slice(2)}` }; }
    return m;
  };
  const rows = tickers.map((t) => ({ t, m: getAsOf(t) })).filter((r) => r.m && r.m.has && (isNum(r.m.pretax) || isNum(r.m.std_oroe)));
  const lagOf = Object.fromEntries(rows.filter((r) => r.m.lag).map((r) => [r.t, r.m.lag]));
  const nm = (t) => (cap.names[t] || t) + (lagOf[t] ? ` (${lagOf[t]})` : "");
  const viewLab = ttm ? `TTM to ${plabel(asOf)}` : `${plabel(asOf)}, annualized`;
  const peers = rows.filter((r) => r.t !== SELF);
  const medOroe = median(peers.map((r) => r.m.std_oroe));

  // ---------- 1. where ROE comes from ----------
  {
    const card = h("div", "viz-card");
    card.append(h("h3", null, `Where operating ROE comes from · ${viewLab}`),
      h("p", "viz-sub", "Standardized operating ROE on average common equity, split into underwriting (margin × underwriting leverage), investment (yield × investment leverage), other operating items and tax. The dot is operating ROE; a hollow ring means only the pre-tax sum is available."));
    const list = [...rows].sort((a, b) => (b.t === SELF) - (a.t === SELF) || ((isNum(b.m.std_oroe) ? b.m.std_oroe : b.m.pretax ?? -9) - (isNum(a.m.std_oroe) ? a.m.std_oroe : a.m.pretax ?? -9)));
    const W = Math.max(card.clientWidth || 1100, 760) - 40, rowH = 26, left = 230, right = 90, top = 22, H = top + list.length * rowH + 28;
    let lo = 0, hi = 0;
    list.forEach(({ m }) => { let p = 0, n = 0; COMP.forEach((c) => { const v = m[c.k]; if (isNum(v)) { if (v > 0) p += v; else n += v; } }); hi = Math.max(hi, p, N0(m.std_oroe)); lo = Math.min(lo, n, N0(m.std_oroe)); });
    const ticks = niceTicks(lo, hi, 6), x = scale(ticks[0], ticks[ticks.length - 1], left, W - right);
    const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "ROE decomposition" });
    ticks.forEach((t) => { el("line", { x1: x(t), x2: x(t), y1: top - 4, y2: H - 24, stroke: t === 0 ? INK.axis : INK.grid }, svg); text(svg, x(t), H - 8, pct(t, 0), { "text-anchor": "middle", fill: INK.muted, "font-size": 11 }); });
    if (isNum(medOroe)) { el("line", { x1: x(medOroe), x2: x(medOroe), y1: top - 8, y2: H - 24, stroke: INK.secondary, "stroke-width": 1.5, "stroke-dasharray": "4 3" }, svg); text(svg, x(medOroe), top - 10, `Peer median ${pct(medOroe)}`, { "text-anchor": "middle", fill: INK.secondary, "font-size": 11 }); }
    list.forEach(({ t, m }, i) => {
      const y = top + i * rowH, bh = 16, yb = y + (rowH - bh) / 2, g = el("g", { class: "viz-hit" }, svg);
      el("rect", { x: 0, y, width: W, height: rowH, fill: t === SELF ? "#fdeaf4" : "transparent" }, g);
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
        { value: pct(m.std_oroe), label: "Operating ROE (standardized)" },
        { value: `${pct(m.uw_margin)} × ${x2(m.op_lev)}`, label: "UW margin × underwriting leverage" },
        { value: `${pct(m.inv_yield, 2)} × ${x2(m.inv_lev)}`, label: "Investment yield × investment leverage" },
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
    if (missing.length) card.append(h("p", "viz-note", `Not available for ${viewLab}: ${missing.map(nm).join(", ")}${ttm ? " (TTM needs a full twelve months and opening equity)" : ""}.`));
    container.append(card);
  }

  // ---------- 2. business model map ----------
  {
    const card = h("div", "viz-card");
    card.append(h("h3", null, `Business model map · ${viewLab}`), h("p", "viz-sub", "Investment leverage (average invested assets ÷ average common equity) against underwriting leverage (annualized net premiums earned ÷ average common equity). Equity includes AOCI. Lines at the peer medians. Reinsurers and investment-heavy models sit right; premium-heavy specialty writers sit up."));
    const pts = rows.filter((r) => isNum(r.m.inv_lev) && isNum(r.m.op_lev));
    if (pts.length >= 3) {
      const W = Math.max(card.clientWidth || 1100, 760) - 40, H = 420, L = 60, R = 30, T = 16, B = 46;
      const xt = niceTicks(0, Math.max(...pts.map((p) => p.m.inv_lev)), 6), yt = niceTicks(0, Math.max(...pts.map((p) => p.m.op_lev)), 5);
      const x = scale(xt[0], xt[xt.length - 1], L, W - R), y = scale(yt[0], yt[yt.length - 1], H - B, T);
      const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Business model map" });
      xt.forEach((t) => { el("line", { x1: x(t), x2: x(t), y1: T, y2: H - B, stroke: INK.grid }, svg); text(svg, x(t), H - B + 16, `${t}x`, { "text-anchor": "middle", fill: INK.muted, "font-size": 11 }); });
      yt.forEach((t) => { el("line", { x1: L, x2: W - R, y1: y(t), y2: y(t), stroke: INK.grid }, svg); text(svg, L - 8, y(t) + 4, `${t}x`, { "text-anchor": "end", fill: INK.muted, "font-size": 11 }); });
      text(svg, (L + W - R) / 2, H - 6, "Investment leverage →", { "text-anchor": "middle", fill: INK.secondary });
      const yl = text(svg, 14, (T + H - B) / 2, "Underwriting leverage →", { "text-anchor": "middle", fill: INK.secondary }); yl.setAttribute("transform", `rotate(-90 14 ${(T + H - B) / 2})`);
      const mx = median(pts.filter((p) => p.t !== SELF).map((p) => p.m.inv_lev)), my = median(pts.filter((p) => p.t !== SELF).map((p) => p.m.op_lev));
      el("line", { x1: x(mx), x2: x(mx), y1: T, y2: H - B, stroke: INK.secondary, "stroke-width": 1.2, "stroke-dasharray": "4 3" }, svg);
      el("line", { x1: L, x2: W - R, y1: y(my), y2: y(my), stroke: INK.secondary, "stroke-width": 1.2, "stroke-dasharray": "4 3" }, svg);
      const placed = [];
      [...pts].sort((a, b) => (a.t === SELF) - (b.t === SELF)).forEach((p) => {
        const c = COHORTS.find((k) => k.tickers.includes(p.t)), col = p.t === SELF ? "#e0007a" : COHORT_COLOR[c?.key] || INK.muted;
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
      legend(card, [...COHORTS.map((c) => ({ label: c.label, color: COHORT_COLOR[c.key], kind: "dot" })), { label: "Ascot", color: "#e0007a", kind: "dot" }, { label: "Peer medians", color: INK.secondary }]);
    } else card.append(h("p", "viz-empty", "Not enough companies with leverage data for this period."));
    container.append(card);
  }

  // ---------- 3. ROE build (DuPont) ----------
  {
    const card = h("div", "viz-card");
    card.append(h("h3", null, `Operating ROE build · ${viewLab}`), h("p", "viz-sub", "Underwriting margin × underwriting leverage + investment yield × investment leverage + other operating = pre-tax ROE; less tax = operating ROE. Click a column heading to sort; click a company for its trend. ⚑ = check flag from the workbook (hover for detail)."));
    const pts = (v) => !isNum(v) ? "–" : (v < 0 ? `(${(Math.abs(v) * 100).toFixed(1)})` : (v * 100).toFixed(1));
    const groups = [
      { l: "Underwriting", color: COMP[0].color, cols: [{ k: "uw_margin", l: "Margin", f: pct }, { k: "op_lev", l: "× Leverage", f: x2 }, { k: "c_uw", l: "= ROE pts", f: pts, sum: true }] },
      { l: "Investment", color: COMP[1].color, cols: [{ k: "inv_yield", l: "Yield", f: (v) => pct(v, 2) }, { k: "inv_lev", l: "× Leverage", f: x2 }, { k: "c_inv", l: "= ROE pts", f: pts, sum: true }] },
      { l: "Other operating", color: COMP[2].color, cols: [{ k: "c_oth", l: "ROE pts", f: pts, sum: true }] },
      { l: "Pre-tax ROE", cols: [{ k: "pretax", l: "", f: pct, total: true }] },
      { l: "Tax", color: COMP[3].color, cols: [{ k: "c_tax", l: "ROE pts", f: pts, sum: true }] },
      { l: "Operating ROE", cols: [{ k: "std_oroe", l: "", f: pct, total: true }] },
    ];
    const cols = groups.flatMap((g, gi) => g.cols.map((c, ci) => ({ ...c, first: ci === 0 && gi > 0 })));
    const val = (r, k) => r.m[k];
    let list = [...rows];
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
    const addCells = (tr, get) => cols.forEach((c) => tr.append(h("td", "num" + (c.first ? " gstart" : "") + (c.sum ? " sum" : "") + (c.total ? " total" : ""), c.f(get(c.k)))));
    list.forEach((r) => {
      const tr = h("tr", r.t === SELF ? "self" : ""); const name = h("td"); name.append(h("span", null, nm(r.t)), h("span", "tk", r.t)); tr.append(name);
      addCells(tr, (k) => val(r, k));
      const fl = ttm ? [] : cap.flags(r.m); const ftd = h("td", "flag", fl.length || COMPANY_NOTES[r.t] ? "⚑" : "");
      if (fl.length || COMPANY_NOTES[r.t]) { ftd.title = [...fl, COMPANY_NOTES[r.t]].filter(Boolean).join(" · ") + (r.m.r.notes ? "\n\nNotes: " + String(r.m.r.notes).slice(0, 600) : ""); }
      tr.append(ftd);
      tr.addEventListener("click", () => { st.company = r.t; onState(true); });
      tb.append(tr);
    });
    const med = h("tr", "cohort-row"); med.append(h("td", null, "Peer median"));
    addCells(med, (k) => median(peers.map((r) => val(r, k)))); med.append(h("td")); tb.append(med);
    tbl.append(tb); const wrap = h("div", "tablewrap"); wrap.append(tbl); card.append(wrap);
    card.append(h("p", "viz-note", "Each row adds across: underwriting pts + investment pts + other operating pts = pre-tax ROE; pre-tax ROE + tax pts = operating ROE. Medians are taken column by column, so the median row does not add across. All on average common equity (incl. AOCI), annualized. Underwriting leverage = net premiums earned ÷ equity; investment leverage = invested assets (investments + cash + funds held) ÷ equity. Other operating = fees, foreign exchange, interest expense, corporate costs, operating adjustments, noncontrolling interests and preferred dividends. IFRS 17 companies' investment result is net of insurance finance expense. Where a company consolidates a fund or joint venture with outside investors and the workbook gives their share, investment is shown on the company's own share (outside investors' income and capital removed)."));

    // Other indicators, collapsed
    const det = h("details", "ctx"); det.open = !!st.ctxOpen; det.addEventListener("toggle", () => { st.ctxOpen = det.open; }); det.append(h("summary", null, "Other capital indicators (not part of the ROE build)"));
    const oc = [
      { k: "std_oroe_xa", l: "Operating ROE ex-AOCI", f: pct }, { k: "std_roe", l: "ROE (net income)", f: pct },
      { k: "rep", l: "Reported operating ROE", f: pct }, { k: "br_oroe", l: "Reported less standardized (pts)", f: pts },
      { k: "wr_lev", l: "Writing leverage (NPW ÷ equity)", f: x2 }, { k: "res_lev", l: "Reserve leverage", f: x2 }, { k: "fin_lev", l: "Financial leverage", f: pct },
    ];
    const ov = (r, k) => k === "rep" ? r.m.r.oroe_rep : r.m[k];
    const t2 = h("table", "scorecard capital-table"), h2 = h("tr"); h2.append(h("th", null, "Company")); oc.forEach((c) => h2.append(h("th", "num", c.l)));
    const th2 = h("thead"); th2.append(h2); t2.append(th2); const b2 = h("tbody");
    list.forEach((r) => { const tr = h("tr", r.t === SELF ? "self" : ""); const name = h("td"); name.append(h("span", null, nm(r.t)), h("span", "tk", r.t)); tr.append(name);
      oc.forEach((c) => tr.append(h("td", "num", c.f(ov(r, c.k))))); tr.addEventListener("click", () => { st.company = r.t; onState(true); }); b2.append(tr); });
    const m2 = h("tr", "cohort-row"); m2.append(h("td", null, "Peer median")); oc.forEach((c) => m2.append(h("td", "num", c.f(median(peers.map((r) => ov(r, c.k))))))); b2.append(m2);
    t2.append(b2); const w2 = h("div", "tablewrap"); w2.append(t2); det.append(w2,
      h("p", "viz-note", "Writing leverage = annualized net premiums written (NPW) ÷ equity; it runs ahead of underwriting leverage when a company is growing. Reserve leverage = net loss reserves ÷ common equity. Financial leverage = (debt + preferred) ÷ (debt + preferred + common equity). Reported operating ROE uses each company's own definition; the workbook's 'Reported ROE definition' column explains each gap."));
    card.append(det);
    container.append(card);
  }

  // ---------- 3b. book value build ----------
  {
    const bv = (st.bv = st.bv || { per: "ttm", basis: "bv" });
    const tang = bv.basis === "tbv";
    const card = h("div", "viz-card"); card.id = "bvBuild";
    const head = h("div", "trend-head"); head.append(h("h3", null, "Book value build"));
    const tg = (opts, cur, set) => { const d = h("div", "toggle"); opts.forEach(([v, l]) => { const b = h("button", v === cur ? "on" : "", l); b.addEventListener("click", () => { set(v); onState(); }); d.append(b); }); return d; };
    head.append(tg([["q", "Quarter"], ["ttm", "TTM"], ["cum", `Since ${plabel(cap.firstP)}`]], bv.per, (v) => (bv.per = v)), tg([["bv", "Book value"], ["tbv", "Tangible book value"]], bv.basis, (v) => (bv.basis = v)));
    card.append(head);
    const perLab = bv.per === "q" ? `${plabel(asOf)} (quarter, not annualized)` : bv.per === "ttm" ? `TTM to ${plabel(asOf)}` : `${plabel(cap.firstP)} to ${plabel(asOf)}, cumulative`;
    const getB = (t, p) => (bv.per === "q" ? cap.bvq(t, p) : bv.per === "ttm" ? cap.bvTtm(t, p) : cap.bvCum(t, p));
    const getBAsOf = (t) => { let m = getB(t, asOf); if ((!m || !m.has) && cap.by[`${t}|${asOf - 1}`]?.qc === 2) { const p = asOf - 1; m = getB(t, p); if (m) m = { ...m, lag: `${p % 4 === 2 ? "H1" : "H2"} ${String(Math.floor((p - 1) / 4)).slice(2)}` }; } return m; };
    const BC = [
      { k: "op", label: "Operating income", color: "#2a78d6" },
      { k: "nonop", label: "Non-operating items", color: "#6250d6" },
      { k: "oci", label: "Other comprehensive income", color: "#1baf7a" },
      ...(tang ? [{ k: "gw", label: "Goodwill and intangibles", color: "#e87ba4" }] : []),
      { k: "div", label: "Dividends", color: "#eb6834" },
      { k: "buy", label: "Repurchases", color: "#eda100" },
      { k: "oth", label: "Other (issuance, stock compensation, other)", color: "#898781" },
    ];
    const pre = tang ? "t_" : "b_";
    const comp = (m, k) => { if (k === "gw") return m.b_gw; if (k === "op" && !isNum(m[pre + "op"])) return m[pre + "ni"]; return m[pre + k]; };
    const total = (m) => (tang ? m.b_tce : m.b_ce);
    const ps = (m) => (tang ? m.g_tbvps_div : m.g_bvps_div);
    const brows = tickers.map((t) => ({ t, m: getBAsOf(t) })).filter((r) => r.m && r.m.has && isNum(r.m.cdiv) && isNum(r.m.buyb));
    const blag = Object.fromEntries(brows.filter((r) => r.m.lag).map((r) => [r.t, r.m.lag]));
    const bnm = (t) => (cap.names[t] || t) + (blag[t] ? ` (${blag[t]})` : "");
    card.append(h("p", "viz-sub", `${perLab} · change in ${tang ? "tangible common equity" : "common equity"} as % of opening ${tang ? "tangible equity" : "equity"}. Bars = sources and uses; black dot = ${tang ? "tangible equity" : "equity"} growth; ring = ${tang ? "tangible book value" : "book value"} per share growth plus dividends. Where a company has no operating income measure, the blue segment is net income.`));
    const list = [...brows].sort((a, b) => (b.t === SELF) - (a.t === SELF) || N0(ps(b.m) ?? total(b.m)) - N0(ps(a.m) ?? total(a.m)));
    if (list.length) {
      const W = Math.max(card.clientWidth || 1100, 760) - 40, rowH = 26, left = 230, right = 150, top = 22, H = top + list.length * rowH + 28;
      let lo = 0, hi = 0;
      list.forEach(({ m }) => { let p = 0, n = 0; BC.forEach((c) => { const v = comp(m, c.k); if (isNum(v)) { if (v > 0) p += v; else n += v; } }); hi = Math.max(hi, p, N0(total(m)), N0(ps(m))); lo = Math.min(lo, n, N0(total(m)), N0(ps(m))); });
      const ticks = niceTicks(lo, hi, 6), x = scale(ticks[0], ticks[ticks.length - 1], left, W - right);
      const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Book value build" });
      ticks.forEach((t) => { el("line", { x1: x(t), x2: x(t), y1: top - 4, y2: H - 24, stroke: t === 0 ? INK.axis : INK.grid }, svg); text(svg, x(t), H - 8, pct(t, 0), { "text-anchor": "middle", fill: INK.muted, "font-size": 11 }); });
      text(svg, W - right + 8, top - 8, tang ? "TBV growth · per share" : "Equity growth · per share", { fill: INK.muted, "font-size": 11 });
      list.forEach(({ t, m }, i) => {
        const y = top + i * rowH, bh = 16, yb = y + (rowH - bh) / 2, g = el("g", { class: "viz-hit" }, svg);
        el("rect", { x: 0, y, width: W, height: rowH, fill: t === SELF ? "#fdeaf4" : "transparent" }, g);
        text(g, left - 10, y + rowH / 2 + 4, bnm(t), { "text-anchor": "end", fill: t === SELF ? INK.primary : INK.secondary, "font-weight": t === SELF ? 700 : 400 });
        let pos = 0, neg = 0;
        BC.forEach((c) => { const v = comp(m, c.k); if (!isNum(v) || v === 0) return; const a = v > 0 ? pos : neg, b = a + v; if (v > 0) pos = b; else neg = b;
          el("rect", { x: Math.min(x(a), x(b)), y: yb, width: Math.max(1, Math.abs(x(b) - x(a)) - 1), height: bh, fill: c.color, rx: 1.5 }, g); });
        const tot = total(m), pg = ps(m);
        if (isNum(pg)) el("circle", { cx: x(pg), cy: y + rowH / 2, r: 6, fill: "none", stroke: INK.primary, "stroke-width": 2 }, g);
        if (isNum(tot)) el("circle", { cx: x(tot), cy: y + rowH / 2, r: 3.5, fill: INK.primary }, g);
        text(g, W - right + 8, y + rowH / 2 + 4, `${pct(tot)} · ${pct(pg)}`, { "font-size": 11.5, fill: INK.primary, "font-weight": 600, class: "num" });
        g.addEventListener("pointermove", (e) => showTip(e, [
          ...BC.map((c) => ({ value: pct(comp(m, c.k)), label: c.k === "op" && !isNum(m[pre + "op"]) ? "Net income (no operating split)" : c.label, color: c.color })),
          { value: pct(tot), label: tang ? "Tangible equity growth" : "Common equity growth" },
          { value: pct(tang ? m.g_tbvps : m.g_bvps), label: tang ? "Tangible BVPS growth" : "BVPS growth" },
          { value: pct(pg), label: "Per-share growth plus dividends" },
          ...(isNum(m.r.g_rep) && bv.per === "q" && !tang ? [{ value: pct(m.r.g_rep), label: "Reported growth plus dividends" }] : []),
        ], `${bnm(t)} · ${perLab}`));
        g.addEventListener("pointerleave", hideTip);
        g.addEventListener("click", () => { st.company = t; onState(true); });
      });
      card.append(svg);
      legend(card, [...BC.map((c) => ({ label: c.label, color: c.color, kind: "rect" })), { label: tang ? "Tangible equity growth" : "Equity growth", color: INK.primary, kind: "dot" }, { label: "Per-share growth plus dividends", color: INK.primary, kind: "ring" }]);
    } else card.append(h("p", "viz-note", `No book value figures for ${perLab} yet. They appear once the workbook has dividends, repurchases and shares filled.`));

    // table
    const cols = [
      ...BC.map((c) => ({ l: c.label.replace(" (issuance, stock compensation, other)", ""), v: (m) => comp(m, c.k), f: pct })),
      { l: tang ? "= Tangible equity growth" : "= Equity growth", v: total, f: pct, b: true },
      { l: tang ? "Tangible BVPS growth" : "BVPS growth", v: (m) => (tang ? m.g_tbvps : m.g_bvps), f: pct },
      { l: "Per share + dividends", v: ps, f: pct, b: true },
      ...(bv.per === "q" && !tang ? [{ l: "Reported growth + dividends", v: (m) => m.r.g_rep, f: pct }, { l: "BVPS: calc vs reported", v: (m) => m.k_bvps, f: (v) => (!isNum(v) ? "–" : `${(v * 100).toFixed(1)}%`) }] : []),
    ];
    if (brows.length) {
      const tbl = h("table", "scorecard capital-table"), thr = h("tr"); thr.append(h("th", null, "Company")); cols.forEach((c) => thr.append(h("th", "num", c.l))); thr.append(h("th", null, ""));
      const th = h("thead"); th.append(thr); tbl.append(th); const tb = h("tbody");
      list.forEach((r) => { const tr = h("tr", r.t === SELF ? "self" : ""); const name = h("td"); name.append(h("span", null, bnm(r.t)), h("span", "tk", r.t)); tr.append(name);
        cols.forEach((c) => { const td = h("td", "num", c.f(c.v(r.m))); if (c.b) td.style.fontWeight = 700; tr.append(td); });
        const fl = bv.per === "q" ? cap.flags(cap.quarter(r.t, r.m.r.pidx)).filter((x) => /book value|BVPS|Equity bridge/i.test(x)) : [];
        const ftd = h("td", "flag", fl.length ? "⚑" : ""); if (fl.length) ftd.title = fl.join(" · ") + (r.m.r.notes ? "\n\nNotes: " + String(r.m.r.notes).slice(0, 600) : ""); tr.append(ftd);
        tr.addEventListener("click", () => { st.company = r.t; onState(true); }); tb.append(tr); });
      const med = h("tr", "cohort-row"); med.append(h("td", null, "Peer median")); cols.forEach((c) => med.append(h("td", "num", c.f(median(list.filter((r) => r.t !== SELF).map((r) => c.v(r.m))))))); med.append(h("td")); tb.append(med);
      tbl.append(tb); const wrap = h("div", "tablewrap"); wrap.append(tbl); card.append(wrap);
    }
    card.append(h("p", "viz-note", "Each row adds across: operating income + non-operating items + other comprehensive income" + (tang ? " + goodwill and intangibles" : "") + " + dividends + repurchases + other = " + (tang ? "tangible" : "common") + " equity growth. 'Other' is the residual (share issuance, stock compensation, acquisitions, noncontrolling-interest transactions); in the quarter view it is checked against each company's statement of changes in equity (⚑ if they differ). Per-share growth plus dividends = (closing − opening book value per share + dividends per share) ÷ opening book value per share; calculated book value per share is checked against the reported figure. Not annualized. Cumulative and TTM views simply add the periods' flows (no compounding of dividends)."));
    const bmiss = tickers.filter((t) => !brows.some((r) => r.t === t));
    if (brows.length && bmiss.length) card.append(h("p", "viz-note", `Not available for ${perLab}: ${bmiss.map((t) => cap.names[t] || t).join(", ")}.`));
    container.append(card);
  }

  // ---------- 4. company trend ----------
  {
    const t = st.company && cap.tickers.includes(st.company) ? st.company : (cap.tickers.includes(SELF) ? SELF : rows[0]?.t);
    const card = h("div", "viz-card"); card.id = "capTrend";
    const head = h("div", "trend-head"); head.append(h("h3", null, `Operating ROE over time · ${cap.names[t] || t}`));
    const sel = h("select"); cap.tickers.slice().sort((a, b) => (cap.names[a] || a).localeCompare(cap.names[b] || b)).forEach((x) => { const o = h("option", null, `${cap.names[x] || x} (${x})`); o.value = x; if (x === t) o.selected = true; sel.append(o); });
    sel.addEventListener("change", () => { st.company = sel.value; onState(); }); head.append(sel); card.append(head);
    card.append(h("p", "viz-sub", `${ttm ? "Trailing twelve months" : "Each quarter annualized"} · bars = components, black line = operating ROE, dashed = peer median operating ROE${COMPANY_NOTES[t] ? " · " + COMPANY_NOTES[t] : ""}`));
    const ser = cap.periods.filter((p) => p <= asOf).map((p) => ({ p, m: get(t, p), med: median(cap.tickers.filter((x) => x !== SELF && (!coh || coh.tickers.includes(x))).map((x) => get(x, p)?.std_oroe)) })).filter((s) => s.m && s.m.has);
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
        text(g, x(i), H - 10, plabel(p), { "text-anchor": "middle", fill: INK.muted, "font-size": 11 });
        g.addEventListener("pointermove", (e) => showTip(e, [...COMP.map((c) => ({ value: pct(m[c.k]), label: c.label, color: c.color })), { value: pct(m.std_oroe), label: "Operating ROE" }, { value: pct(med), label: "Peer median operating ROE" }], `${cap.names[t] || t} · ${ttm ? "TTM to " : ""}${plabel(p)}`));
        g.addEventListener("pointerleave", hideTip);
      });
      const line = (acc, attrs) => { let d = "", pen = false; ser.forEach((s, i) => { const v = acc(s); if (isNum(v)) { d += `${pen ? "L" : "M"}${x(i)},${y(v)}`; pen = true; } else pen = false; }); el("path", { d, fill: "none", "stroke-width": 2, "stroke-linejoin": "round", ...attrs }, svg); };
      line((s) => s.med, { stroke: INK.secondary, "stroke-dasharray": "5 4" });
      line((s) => s.m.std_oroe, { stroke: INK.primary });
      ser.forEach((s, i) => { if (isNum(s.m.std_oroe)) el("circle", { cx: x(i), cy: y(s.m.std_oroe), r: 3.5, fill: INK.primary, stroke: "#fff", "stroke-width": 1.5 }, svg); });
      card.append(svg);
      legend(card, [...COMP.map((c) => ({ label: c.label, color: c.color, kind: "rect" })), { label: "Operating ROE", color: INK.primary }, { label: "Peer median", color: INK.secondary }]);
    } else card.append(h("p", "viz-empty", "No data for this company."));
    container.append(card);
  }
}
const N0 = (v) => (isNum(v) ? v : 0);
