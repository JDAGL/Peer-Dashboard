// Capital tab: capital structure (debt, preferred, common equity), tangible equity and AOCI,
// per-share book values, capital deployment (dividends, buybacks, debt, issuance), the book value build,
// and one company's capital over time.
// Reads the same capital workbook as the Returns tab (buildCapital in capital.js).
import { showTip, hideTip, el, text, niceTicks, scale, legend } from "./charts.js";
import { COHORTS } from "./reserves_summary.js";

const isNum = (v) => typeof v === "number" && !isNaN(v);
const N0 = (v) => (isNum(v) ? v : 0);
const INKNAME = () => document.documentElement.classList.contains("term") ? "white" : "black";
const INK = { primary: "#0b0b0b", secondary: "#52514e", muted: "#898781", grid: "#e1e0d9", axis: "#c3c2b7" };
const SELF = "ASCOT";
const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
const pct = (v, d = 1) => !isNum(v) ? "–" : (v < 0 ? `(${(Math.abs(v) * 100).toFixed(d)}%)` : `${(v * 100).toFixed(d)}%`);
const usd = (v) => !isNum(v) ? "–" : (v < 0 ? `(${Math.round(-v).toLocaleString("en-US")})` : Math.round(v).toLocaleString("en-US"));
const ps = (v) => !isNum(v) ? "–" : (v < 0 ? `(${(-v).toFixed(2)})` : v.toFixed(2));
const shf = (v) => !isNum(v) ? "–" : v.toLocaleString("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const median = (a) => { const s = a.filter(isNum).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const plabel = (p) => `${p - Math.floor((p - 1) / 4) * 4}Q${String(Math.floor((p - 1) / 4)).slice(2)}`;
const fyOf = (p) => Math.floor((p - 1) / 4);
const div = (a, b) => (isNum(a) && isNum(b) && b !== 0 ? a / b : null);

// Companies whose reported tangible book value per share uses their own definition.
const TBV_NOTES = {
  CB: "Reported tangible book value per share uses Chubb's own definition; the site's figure is common equity less goodwill and intangibles.",
  RNR: "Reported tangible book value per share uses RenaissanceRe's own definition; the site's figure is common equity less goodwill and intangibles.",
  TRV: "Reported tangible book value per share is Travelers' adjusted measure (excludes AOCI and other items); the site's figure is common equity less goodwill and intangibles.",
};

// Sort options for the capital structure chart (Ascot always pinned first; blanks go last)
const STACK_SORTS = [
  { k: "dp", label: "(Debt + preferred) ÷ capital", short: "Debt + pref ÷ capital", v: (m) => m.dp_cap, dir: -1 },
  { k: "d", label: "Debt ÷ capital", short: "Debt ÷ capital", v: (m) => m.d_cap, dir: -1 },
  { k: "aoci", label: "AOCI effect on tangible equity (most negative first)", short: "AOCI effect", v: (m) => m.aoci_eff, dir: 1 },
  { k: "tce", label: "Tangible equity ex-AOCI ÷ capital", short: "Tangible ex-AOCI ÷ capital", v: (m) => div(m.ce - m.gwi - N0(m.aoci), m.capital), dir: -1 },
  { k: "gw", label: "Goodwill and intangibles ÷ capital", short: "Goodwill ÷ capital", v: (m) => div(m.gwi, m.capital), dir: -1 },
  { k: "name", label: "Company name", short: "Debt + pref ÷ capital", v: (m) => m.dp_cap, dir: 0 },
];
const SORT_KEY = "capStackSort";

const SEG = [
  { k: "tce_xa", label: "Tangible equity ex-AOCI", color: "#2a78d6" },
  { k: "gwi", label: "Goodwill and intangibles", color: "#e87ba4" },
  { k: "aoci", label: "AOCI", color: "#1baf7a" },
  { k: "pref", label: "Preferred", color: "#eda100" },
  { k: "debt", label: "Debt", color: "#eb6834" },
];

// Balance-sheet figures for one company at one period end (no fallback).
// Book value per share is the company's own figure, the one behind BVPS growth on Results Snapshot; the tangible and
// ex-AOCI versions scale it by the matching equity. asBase: the figure to measure growth from (restated where available).
export function balanceAt(cap, t, p, asBase) {
  const r = cap.by[`${t}|${p}`];
  if (!r || !isNum(r.ce)) return null;
  const pref = N0(r.pref), ce = r.ce, debt = isNum(r.debt) ? r.debt : null;
  const capital = isNum(debt) ? debt + pref + ce : null;
  const aoci = isNum(r.aoci) ? r.aoci : null, gwi = isNum(r.gwi) ? r.gwi : null;
  const ce_xa = isNum(aoci) ? ce - aoci : null;
  const tce = isNum(gwi) ? ce - gwi : null;
  const tce_xa = isNum(tce) && isNum(aoci) ? tce - aoci : null;
  const sh = isNum(r.shares) && r.shares !== 0 ? r.shares : null;
  const bvps = asBase ? cap.psBase(t, p) : cap.psEnd(t, p), per = (x) => (isNum(x) && isNum(bvps) && ce ? (bvps * x) / ce : null);
  return {
    r, p, debt, pref, ce, nci: isNum(r.ncieq) ? r.ncieq : null, te: r.te, capital,
    d_cap: div(debt, capital), dp_cap: isNum(debt) ? div(debt + pref, capital) : null,
    aoci, gwi, ce_xa, tce, tce_xa,
    aoci_eff: div(aoci, tce_xa), aoci_ce: div(aoci, ce), gw_ce: div(gwi, ce),
    shares: sh, bvps, bvps_xa: per(ce_xa), tbvps: per(tce), tbvps_xa: per(tce_xa), bvps_calc: cap.psCalc(r), tbvps_rep: r.tbvps_rep,
  };
}

export function renderCapitalStructure(container, cap, st, onState) {
  hideTip(); container.replaceChildren();
  const per = st.per || "q", asOf = st.asOf;
  const coh = st.cohort === "all" ? null : COHORTS.find((c) => c.key === st.cohort);
  const tickers = cap.tickers.filter((t) => t === SELF || !coh || coh.tickers.includes(t));

  // Balances at the selected quarter-end; half-year reporters fall back to their latest half-year, labelled.
  const bal = (t) => {
    let b = balanceAt(cap, t, asOf), lag = null;
    if (!b && cap.by[`${t}|${asOf - 1}`]?.qc === 2) { b = balanceAt(cap, t, asOf - 1); if (b) lag = `${(asOf - 1) % 4 === 2 ? "H1" : "H2"} ${String(fyOf(asOf - 1)).slice(2)}`; }
    if (!b) return null;
    const py = balanceAt(cap, t, b.p - 4, true);
    const g = (k) => (py && isNum(b[k]) && isNum(py[k]) && py[k] !== 0 ? b[k] / py[k] - 1 : null);
    const k = (calc, rep) => (isNum(calc) && isNum(rep) && rep !== 0 ? calc / rep - 1 : null);
    return { ...b, lag, g_bvps: cap.bvpsYoY(t, b.p), g_tbvps: g("tbvps"), g_tbvps_xa: g("tbvps_xa"), g_ce: g("ce"), g_tce: g("tce"),
      k_bvps: k(b.bvps_calc, b.bvps), k_tbvps: k(b.tbvps, b.tbvps_rep) };
  };
  const rows = tickers.map((t) => ({ t, m: bal(t) })).filter((r) => r.m);
  const lagOf = Object.fromEntries(rows.filter((r) => r.m.lag).map((r) => [r.t, r.m.lag]));
  const nm = (t) => (cap.names[t] || (t === SELF ? "Ascot Group" : t)) + (lagOf[t] ? ` (${lagOf[t]})` : "");
  // Ascot placeholder row in the tables until its capital rows are filled
  const hasSelf = rows.some((r) => r.t === SELF);
  const tableRows = hasSelf ? rows : [{ t: SELF, m: {}, ph: true }, ...rows];
  const selfNote = () => (hasSelf ? null : h("p", "viz-note", "Ascot Group: no capital data yet. Its row fills in once the ASCOT rows of the capital workbook are entered and published."));
  const peers = rows.filter((r) => r.t !== SELF);
  const asLab = `as at ${plabel(asOf)}`;
  const missing = tickers.filter((t) => !rows.some((r) => r.t === t));
  // Medians follow Results Snapshot: an older half-year is shown but not counted (twelve-month flows in a TTM view are).
  const inMed = (r, id) => !r.m?.lag || (id === "dep" && per === "ttm");
  const goTrend = (t) => { st.company = t; onState(true); };

  // Generic sortable table: groups of columns, Ascot pinned, median row.
  function table(id, groups, rowsIn, defKey, flagFn) {
    const cols = groups.flatMap((g, gi) => g.cols.map((c, ci) => ({ ...c, first: ci === 0 && gi > 0 })));
    const s = st.sort && st.sort.tb === id ? st.sort : null;
    const list = [...rowsIn];
    const v = (r, c) => c.v(r.m);
    if (s) { const c = cols.find((x) => x.k === s.k); list.sort((a, b) => { const x = v(a, c), y = v(b, c); if (!isNum(x)) return 1; if (!isNum(y)) return -1; return (x - y) * s.d; }); }
    else list.sort((a, b) => N0(defKey(b.m)) - N0(defKey(a.m)));
    list.sort((a, b) => (b.t === SELF) - (a.t === SELF));
    const tbl = h("table", "scorecard capital-table dupont");
    const g1 = h("tr", "grp"); const c0 = h("th", null, "Company"); c0.rowSpan = 2; g1.append(c0);
    groups.forEach((g, gi) => { const th = h("th", gi ? "gstart" : "", ""); th.colSpan = g.cols.length;
      if (g.color) { const sw = h("span", "sw"); sw.style.background = g.color; th.append(sw); } th.append(document.createTextNode(g.l)); g1.append(th); });
    if (flagFn) { const f = h("th", null, ""); f.rowSpan = 2; g1.append(f); }
    const thr = h("tr");
    cols.forEach((c) => { const th = h("th", (c.first ? "gstart " : "") + "num", c.l + (s?.k === c.k ? (s.d > 0 ? " ▲" : " ▼") : "")); th.style.cursor = "pointer";
      th.addEventListener("click", () => { st.sort = s?.k === c.k ? { tb: id, k: c.k, d: -s.d } : { tb: id, k: c.k, d: -1 }; onState(); }); thr.append(th); });
    const thead = h("thead"); thead.append(g1, thr); tbl.append(thead);
    const tb = h("tbody");
    list.forEach((r) => {
      const tr = h("tr", r.t === SELF ? "self" : ""); const name = h("td"); name.append(h("span", null, nm(r.t)), h("span", "tk", r.t)); tr.append(name);
      cols.forEach((c) => tr.append(h("td", "num" + (c.first ? " gstart" : "") + (c.total ? " total" : ""), c.f(v(r, c)))));
      if (flagFn) { const fl = r.ph ? [] : flagFn(r); const ftd = h("td", "flag", fl.length ? "⚑" : ""); if (fl.length) ftd.title = fl.join(" · "); tr.append(ftd); }
      if (!r.ph) tr.addEventListener("click", () => goTrend(r.t)); tb.append(tr);
    });
    const med = h("tr", "cohort-row"); med.append(h("td", null, "Median"));
    cols.forEach((c) => med.append(h("td", "num" + (c.first ? " gstart" : ""), c.med ? c.f(c.medV ? c.medV() : median(list.filter((r) => r.t !== SELF && inMed(r, id)).map((r) => v(r, c)))) : "")));
    if (flagFn) med.append(h("td")); tb.append(med);
    tbl.append(tb); const wrap = h("div", "tablewrap"); wrap.append(tbl); const sn = selfNote(); if (sn) wrap.append(sn); return wrap;
  }

  // ---------- 1. capital stack chart ----------
  {
    const card = h("div", "viz-card");
    if (!st.stackSort) { try { st.stackSort = localStorage.getItem(SORT_KEY) || "dp"; } catch { st.stackSort = "dp"; } }
    const srt = STACK_SORTS.find((x) => x.k === st.stackSort) || STACK_SORTS[0];
    const head = h("div", "trend-head"); head.append(h("h3", null, `Capital structure · ${asLab}`));
    const lab = h("label", "muted", "Sort by "); const sel = h("select");
    STACK_SORTS.forEach((x) => { const o = h("option", null, x.label); o.value = x.k; if (x.k === srt.k) o.selected = true; sel.append(o); });
    sel.addEventListener("change", () => { st.stackSort = sel.value; try { localStorage.setItem(SORT_KEY, sel.value); } catch {} onState(); });
    lab.append(sel); head.append(lab);
    card.append(head,
      h("p", "viz-sub", "Each bar is total capital (debt + preferred + common equity) split into its parts, as % of total capital. Common equity is shown as tangible equity ex-AOCI, goodwill and intangibles, and AOCI; negative AOCI sits left of zero. The number on the right is the measure the chart is sorted by (for company name, (debt + preferred) ÷ capital). Click a company for its trend."));
    const pts = rows.filter((r) => isNum(r.m.capital) && isNum(r.m.gwi) && r.m.capital > 0);
    const seg = (m, k) => k === "tce_xa" ? m.ce - m.gwi - N0(m.aoci) : k === "aoci" ? N0(m.aoci) : N0(m[k]);
    const nmSort = (t) => cap.names[t] || t;
    const list = [...pts].sort((a, b) => {
      if ((b.t === SELF) - (a.t === SELF)) return (b.t === SELF) - (a.t === SELF);
      if (srt.k === "name") return nmSort(a.t).localeCompare(nmSort(b.t));
      const x = srt.v(a.m), y = srt.v(b.m);
      if (!isNum(x)) return isNum(y) ? 1 : 0; if (!isNum(y)) return -1;
      return (x - y) * srt.dir;
    });
    if (list.length) {
      const W = Math.max(card.clientWidth || 1100, 760) - 40, rowH = 26, left = 230, right = 140, top = 22, H = top + list.length * rowH + 28;
      let lo = 0, hi = 1;
      list.forEach(({ m }) => { let p = 0, n = 0; SEG.forEach((c) => { const v = seg(m, c.k) / m.capital; if (v > 0) p += v; else n += v; }); hi = Math.max(hi, p); lo = Math.min(lo, n); });
      const ticks = niceTicks(lo, hi, 6), x = scale(ticks[0], ticks[ticks.length - 1], left, W - right);
      const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Capital structure" });
      ticks.forEach((t) => { el("line", { x1: x(t), x2: x(t), y1: top - 4, y2: H - 24, stroke: t === 0 ? INK.axis : INK.grid }, svg); text(svg, x(t), H - 8, pct(t, 0), { "text-anchor": "middle", fill: INK.muted, "font-size": 11 }); });
      text(svg, W - right + 8, top - 8, srt.short, { fill: INK.muted, "font-size": 11 });
      list.forEach(({ t, m }, i) => {
        const y = top + i * rowH, bh = 16, yb = y + (rowH - bh) / 2, g = el("g", { class: "viz-hit" }, svg);
        el("rect", { x: 0, y, width: W, height: rowH, fill: t === SELF ? "#e8f3fc" : "transparent" }, g);
        text(g, left - 10, y + rowH / 2 + 4, nm(t), { "text-anchor": "end", fill: t === SELF ? INK.primary : INK.secondary, "font-weight": t === SELF ? 700 : 400 });
        let pos = 0, neg = 0;
        SEG.forEach((c) => { const v = seg(m, c.k) / m.capital; if (!v) return; const a = v > 0 ? pos : neg, b = a + v; if (v > 0) pos = b; else neg = b;
          el("rect", { x: Math.min(x(a), x(b)), y: yb, width: Math.max(1, Math.abs(x(b) - x(a)) - 1), height: bh, fill: c.color, rx: 1.5 }, g); });
        text(g, W - right + 8, y + rowH / 2 + 4, pct(srt.v(m)), { "font-size": 11.5, fill: INK.primary, "font-weight": 600, class: "num" });
        g.addEventListener("pointermove", (e) => showTip(e, [
          ...[...SEG].reverse().map((c) => ({ value: `${usd(seg(m, c.k))} (${pct(seg(m, c.k) / m.capital)})`, label: c.label + (c.k === "aoci" && !isNum(m.aoci) ? " (none entered)" : ""), color: c.color })),
          { value: usd(m.capital), label: "Total capital ($m)" },
          { value: pct(m.d_cap), label: "Debt ÷ capital" },
          { value: pct(m.dp_cap), label: "(Debt + preferred) ÷ capital" },
          { value: pct(m.aoci_eff), label: "AOCI effect on tangible equity" },
          ...(isNum(m.nci) && m.nci ? [{ value: usd(m.nci), label: "Noncontrolling interests ($m, not in capital)" }] : []),
        ], `${nm(t)} · ${asLab}`));
        g.addEventListener("pointerleave", hideTip);
        g.addEventListener("click", () => goTrend(t));
      });
      card.append(svg);
      legend(card, SEG.map((c) => ({ label: c.label, color: c.color, kind: "rect" })));
    } else card.append(h("p", "viz-empty", `No capital figures ${asLab}.`));
    const off = rows.filter((r) => !pts.includes(r)).map((r) => nm(r.t) + (!isNum(r.m.gwi) ? " (goodwill not entered)" : !isNum(r.m.debt) ? " (debt not entered)" : ""));
    if (Object.keys(lagOf).length) card.append(h("p", "viz-note", `Half-year reporters show their latest half-year (in brackets).`));
    if (off.length || missing.length) card.append(h("p", "viz-note", `Not shown: ${[...off, ...missing.map((t) => cap.names[t] || t)].join(", ")}.`));
    container.append(card);
  }

  // ---------- 2. capital structure table ----------
  {
    const card = h("div", "viz-card");
    card.append(h("h3", null, `Debt, preferred and equity · ${asLab}`), h("p", "viz-sub", "$ in millions, period-end. Click a column heading to sort; click a company for its trend."));
    card.append(table("cs", [
      { l: "Capital ($m)", cols: [
        { k: "debt", l: "Total debt", v: (m) => m.debt, f: usd },
        { k: "pref", l: "Preferred", v: (m) => m.pref, f: usd },
        { k: "ce", l: "Common equity", v: (m) => m.ce, f: usd },
        { k: "capital", l: "= Total capital", v: (m) => m.capital, f: usd, total: true },
      ] },
      { l: "Leverage", cols: [
        { k: "d_cap", l: "Debt ÷ capital", v: (m) => m.d_cap, f: pct, med: true },
        { k: "dp_cap", l: "(Debt + pref) ÷ capital", v: (m) => m.dp_cap, f: pct, med: true },
      ] },
      { l: "Memo", cols: [
        { k: "nci", l: "Noncontrolling interests ($m)", v: (m) => m.nci, f: usd },
        { k: "g_ce", l: "Common equity YoY", v: (m) => m.g_ce, f: pct, med: true },
      ] },
    ], tableRows, (m) => m.dp_cap));
    card.append(h("p", "viz-note", "Total capital = total debt + preferred equity + common shareholders' equity (incl. AOCI). (Debt + preferred) ÷ capital is the same financial leverage measure shown on the Returns tab. Noncontrolling interests are shown for reference and left out of capital, since they belong to outside investors (for example the Two Sigma Hamilton Fund at Hamilton and the third-party capital at RenaissanceRe); a blank means none was entered."));
    container.append(card);
  }

  // ---------- 3. tangible equity and AOCI ----------
  {
    const card = h("div", "viz-card");
    card.append(h("h3", null, `Tangible equity and AOCI · ${asLab}`), h("p", "viz-sub", "Common equity ex-AOCI + AOCI − goodwill and intangibles = tangible common equity. AOCI effect = AOCI ÷ tangible equity ex-AOCI: how much accumulated other comprehensive income (mainly unrealized gains or losses on bonds) adds to, or takes away from, tangible equity."));
    card.append(table("te", [
      { l: "Bridge ($m)", cols: [
        { k: "ce_xa", l: "Common equity ex-AOCI", v: (m) => m.ce_xa, f: usd },
        { k: "aoci", l: "+ AOCI", v: (m) => m.aoci, f: usd },
        { k: "ce", l: "= Common equity", v: (m) => m.ce, f: usd },
        { k: "gwi", l: "− Goodwill and intangibles", v: (m) => m.gwi, f: usd },
        { k: "tce", l: "= Tangible equity", v: (m) => m.tce, f: usd, total: true },
        { k: "tce_xa", l: "Tangible equity ex-AOCI", v: (m) => m.tce_xa, f: usd },
      ] },
      { l: "Ratios", cols: [
        { k: "aoci_eff", l: "AOCI effect on tangible equity", v: (m) => m.aoci_eff, f: pct, med: true },
        { k: "aoci_ce", l: "AOCI ÷ common equity", v: (m) => m.aoci_ce, f: pct, med: true },
        { k: "gw_ce", l: "Goodwill ÷ common equity", v: (m) => m.gw_ce, f: pct, med: true },
        { k: "g_tce", l: "Tangible equity YoY", v: (m) => m.g_tce, f: pct, med: true },
      ] },
    ], tableRows, (m) => -N0(m.aoci_eff)));
    const noA = rows.filter((r) => !isNum(r.m.aoci)).map((r) => nm(r.t)), noG = rows.filter((r) => !isNum(r.m.gwi)).map((r) => nm(r.t));
    card.append(h("p", "viz-note", "AOCI is attributable to common shareholders. Negative AOCI (in brackets) reduces tangible equity; it reverses as bonds bought at lower yields mature or are sold." +
      (noA.length ? ` No AOCI entered: ${noA.join(", ")} (IFRS reporters without a separate AOCI line show blank).` : "") + (noG.length ? ` No goodwill entered: ${noG.join(", ")}.` : "")));
    container.append(card);
  }

  // ---------- 4. per share ----------
  {
    const card = h("div", "viz-card");
    card.append(h("h3", null, `Book value per share · ${asLab}`), h("p", "viz-sub", "BVPS is the company's published figure (common equity ÷ shares where none is published); the tangible and ex-AOCI versions scale it by the equity above. YoY = change from the same period-end a year earlier, the same figure as on Results Snapshot. ⚑ = differs from equity ÷ share count, or from published tangible BVPS, by more than 1%, or the company uses its own definition (hover for detail)."));
    const flags = (r) => {
      const f = [];
      if (isNum(r.m.k_bvps) && Math.abs(r.m.k_bvps) > 0.01) f.push(`Book value per share: ${ps(r.m.bvps)} as published vs ${ps(r.m.bvps_calc)} from common equity ÷ the share count shown`);
      if (isNum(r.m.k_tbvps) && Math.abs(r.m.k_tbvps) > 0.01) f.push(`Tangible book value per share: standardized ${ps(r.m.tbvps)} vs reported ${ps(r.m.tbvps_rep)}`);
      if (TBV_NOTES[r.t]) f.push(TBV_NOTES[r.t]);
      return f;
    };
    card.append(table("ps", [
      { l: "Per share", cols: [
        { k: "shares", l: "Shares (m)", v: (m) => m.shares, f: shf },
        { k: "bvps", l: "BVPS", v: (m) => m.bvps, f: ps, total: true },
        { k: "bvps_xa", l: "BVPS ex-AOCI", v: (m) => m.bvps_xa, f: ps },
        { k: "tbvps", l: "Tangible BVPS", v: (m) => m.tbvps, f: ps, total: true },
        { k: "tbvps_xa", l: "Tangible BVPS ex-AOCI", v: (m) => m.tbvps_xa, f: ps },
      ] },
      { l: "Growth (YoY)", cols: [
        { k: "g_bvps", l: "BVPS", v: (m) => m.g_bvps, f: pct, med: true },
        { k: "g_tbvps", l: "Tangible BVPS", v: (m) => m.g_tbvps, f: pct, med: true },
        { k: "g_tbvps_xa", l: "Tangible BVPS ex-AOCI", v: (m) => m.g_tbvps_xa, f: pct, med: true },
      ] },
      { l: "Reported", cols: [
        { k: "tbvps_rep", l: "Tangible BVPS", v: (m) => m.tbvps_rep, f: ps },
      ] },
    ], tableRows, (m) => m.g_tbvps, flags));
    card.append(h("p", "viz-note", "Tangible BVPS = BVPS × (common equity − goodwill and intangibles) ÷ common equity; ex-AOCI versions take AOCI out first. SiriusPoint's share count here is diluted, so equity ÷ shares is below its published BVPS per common share. Growth is not adjusted for dividends (the book value build below adds them back). Stock splits are restated in the workbook (RLI 2-for-1, January 2025; W. R. Berkley 3-for-2, June 2024)."));
    container.append(card);
  }

  // ---------- 5. capital deployment (flows over the selected period) ----------
  {
    // Window for the shared view type, ending at the selected quarter (half-year reporters fall back to their latest half).
    const startOf = (e) => (per === "q" ? e : per === "ttm" ? e - 3 : Math.floor((e - 1) / 4) * 4 + 1);
    const balAt = (t, p) => { for (const d of [0, 1]) { const r = cap.by[`${t}|${p - d}`]; if (r && isNum(r.ce)) return r; } return null; };
    function flows(t, e) {
      const s = startOf(e), open = balAt(t, s - 1);
      if (!open) return null;
      const win = []; for (let p = s; p <= e; p++) { const r = cap.by[`${t}|${p}`]; if (r && isNum(r.qc) && isNum(r.ce)) win.push(r); }
      if (!win.length || win[win.length - 1].pidx !== e || win.reduce((a, r) => a + r.qc, 0) !== e - s + 1) return null;
      const last = win[win.length - 1];
      const sumReq = (k) => (win.every((r) => isNum(r[k])) ? win.reduce((a, r) => a + r[k], 0) : null);
      const oi = sumReq("opinc"), ni = sumReq("ni"), dv = sumReq("cdiv"), bb = sumReq("buyb");
      const acq = win.reduce((a, r) => a + N0(r.acq_cash) + N0(r.acq_sh), 0);   // v6: blank = no acquisitions
      const acqSh = win.reduce((a, r) => a + N0(r.acq_sh), 0);
      if (!isNum(dv) || !isNum(bb) || !isNum(ni)) return null;
      const base = isNum(oi) ? oi : ni, niBase = !isNum(oi);
      const dce = last.ce - open.ce, daoci = isNum(last.aoci) && isNum(open.aoci) ? last.aoci - open.aoci : 0;
      const iss = dce - ni - daoci + dv + bb;                       // net share issuance, stock compensation and other equity changes (book value build residual)
      const dDebt = isNum(last.debt) && isNum(open.debt) ? last.debt - open.debt : null;
      const dPref = N0(last.pref) - N0(open.pref);
      const avgCe = (open.ce + last.ce) / 2;
      const lev = (r) => (isNum(r.debt) ? div(r.debt + N0(r.pref), r.debt + N0(r.pref) + r.ce) : null);
      const yAgo = balAt(t, e - 4);
      const avgXA = ((open.ce - N0(open.aoci)) + (last.ce - N0(last.aoci))) / 2;   // average common equity ex-AOCI
      const ann = 4 / (e - s + 1);
      // premium growth: NPW over the window against the same window a year earlier (same quarters covered)
      const npw = sumReq("npw"); let npwPy = null;
      { const pw = []; for (let p = s - 4; p <= e - 4; p++) { const r = cap.by[`${t}|${p}`]; if (r && isNum(r.qc) && isNum(r.ce)) pw.push(r); }
        if (pw.length && pw.reduce((a2, r) => a2 + r.qc, 0) === e - s + 1 && pw.every((r) => isNum(r.npw))) npwPy = pw.reduce((a2, r) => a2 + r.npw, 0); }
      const gNpw = isNum(npw) && isNum(npwPy) && npwPy > 0 ? npw / npwPy - 1 : null;
      return { acqSh, avgXA, ann, npw, npwPy, gNpw, base, niBase, dv, bb, ret: dv + bb, debtUse: isNum(dDebt) ? -dDebt - dPref : null, iss, dDebt, dPref,
        acq, kept: isNum(dDebt) ? base - dv - bb + dDebt + dPref + iss - acq : null, avgCe, s,
        dLev: isNum(lev(last)) && isNum(lev(open)) ? lev(last) - lev(open) : null,
        shChg: yAgo && isNum(yAgo.shares) && isNum(last.shares) && yAgo.shares ? last.shares / yAgo.shares - 1 : null, endP: e };
    }
    const flowAt = (t) => { let f = flows(t, asOf), lg = null; if (!f && cap.by[`${t}|${asOf - 1}`]?.qc === 2) { f = flows(t, asOf - 1); if (f) lg = `${(asOf - 1) % 4 === 2 ? "H1" : "H2"} ${String(fyOf(asOf - 1)).slice(2)}`; } return f ? { ...f, lag: lg } : null; };
    const perLab = per === "q" ? `${plabel(asOf)} (quarter, annualized)` : per === "ttm" ? `TTM to ${plabel(asOf)}` : per === "fy" ? `FY ${fyOf(asOf)}` : `YTD ${plabel(asOf)}, annualized`;
    // Net capital returned = dividends + buybacks − equity issued, as % of average common equity ex-AOCI, annualized.
    // Equity issued = the book value build residual (shares sold, stock compensation, other equity changes) less shares issued for acquisitions.
    const P = (f, v) => (isNum(v) && f.avgXA > 0 ? (v * f.ann) / f.avgXA : null);
    // Operating ROE: the same figure as on every other tab (roe.js), on average common equity including AOCI.
    const opRoe = (t, e) => (per === "q" ? cap.quarter(t, e) : per === "ttm" ? cap.ttm(t, e) : cap.ytd(t, e))?.std_oroe ?? null;
    // Its median covers every company with an operating ROE, including those missing dividends or buybacks here, as on Returns.
    const medRoe = () => median(tickers.filter((t) => t !== SELF).map((t) => opRoe(t, asOf) ?? (per === "ttm" && cap.by[`${t}|${asOf - 1}`]?.qc === 2 ? opRoe(t, asOf - 1) : null)));
    const calc = (f, t) => {
      const issNet = isNum(f.iss) ? f.iss - N0(f.acqSh) : null;
      const issued = isNum(issNet) ? Math.max(0, issNet) : null, otherDown = isNum(issNet) && issNet < 0 ? -issNet : 0;
      const net = isNum(issued) ? f.dv + f.bb - issued : null;
      return { ...f, issued, otherDown, net, roe: opRoe(t, f.endP), dvp: P(f, f.dv), bbp: P(f, f.bb), issp: isNum(issued) ? -P(f, issued) : null, netp: P(f, net),
        payout: f.base > 0 && isNum(net) ? net / f.base : null };
    };
    const DSEG = [
      { k: "dvp", label: "Dividends (incl. special)", color: "#2a78d6" },
      { k: "bbp", label: "Buybacks", color: "#1baf7a" },
      { k: "issp", label: "Equity issued, incl. stock compensation (−)", color: "#e87ba4" },
    ];
    const DSORTS = [
      { k: "netp", label: "Net returned, % of equity (highest first)" }, { k: "dvp", label: "Dividends (highest first)" },
      { k: "bbp", label: "Buybacks (highest first)" }, { k: "issp", label: "Equity issued (most dilutive first)", asc: true },
      { k: "roe", label: "Operating ROE (highest first)" }, { k: "payout", label: "Payout ratio (highest first)" }, { k: "name", label: "Company name" },
    ];
    const ds = DSORTS.find((x) => x.k === st.depSort) || DSORTS[0];
    const card = h("div", "viz-card"); card.id = "capDeploy";
    const head = h("div", "trend-head"); head.append(h("h3", null, `Capital returned to shareholders · ${perLab}`));
    const sl = h("label", "muted", "Sort by "), sel = h("select"); DSORTS.forEach((x) => { const o = h("option", null, x.label); o.value = x.k; if (x.k === ds.k) o.selected = true; sel.append(o); });
    sel.addEventListener("change", () => { st.depSort = sel.value; onState(); }); sl.append(sel); head.append(sl); card.append(head);
    card.append(h("p", "viz-sub", "Dividends and buybacks to the right, equity issued (including stock compensation) to the left; the " + INKNAME() + " marker is net capital returned. All % of average common equity ex-AOCI, annualized. Operating ROE is shown alongside for context and is the same figure as on every other tab (average common equity including AOCI). Payout = net returned ÷ operating income: below 100% means capital was kept. ‡ = payout uses net income because no after-tax operating measure is published. Click a company for its trend."));
    const fl = tickers.map((t) => ({ t, f: flowAt(t) })).filter((r) => r.f).map((r) => ({ t: r.t, m: calc(r.f, r.t) }));
    const flag = Object.fromEntries(fl.map((r) => [r.t, (r.m.lag ? ` (${r.m.lag})` : "") + (r.m.niBase ? " ‡" : "")]));
    const dnm = (t) => (cap.names[t] || (t === SELF ? "Ascot Group" : t)) + (flag[t] || "");
    const shown = fl.filter((r) => isNum(r.m.netp));
    const list = [...shown].sort((a, b) => {
      if ((b.t === SELF) - (a.t === SELF)) return (b.t === SELF) - (a.t === SELF);
      if (ds.k === "name") return dnm(a.t).localeCompare(dnm(b.t));
      const x = a.m[ds.k], y = b.m[ds.k]; if (!isNum(x)) return isNum(y) ? 1 : 0; if (!isNum(y)) return -1; return ds.asc ? x - y : y - x;
    });
    if (list.length) {
      const W = Math.max(card.clientWidth || 1100, 1000) - 40, rowH = 26, left = 230, right = 450, top = 22, H = top + list.length * rowH + 28;
      let lo = 0, hi = 0.05;
      list.forEach(({ m }) => { hi = Math.max(hi, N0(m.dvp) + N0(m.bbp)); lo = Math.min(lo, N0(m.issp)); });
      const CLIP = [-0.2, 0.4]; lo = Math.max(lo, CLIP[0]); hi = Math.min(hi, CLIP[1]);
      const ticks = niceTicks(lo, hi, 7), x0 = scale(ticks[0], ticks[ticks.length - 1], left, W - right), xmin = ticks[0], xmax = ticks[ticks.length - 1];
      const x = (v) => x0(Math.max(xmin, Math.min(xmax, v)));
      const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Capital returned to shareholders" });
      ticks.forEach((t) => { el("line", { x1: x(t), x2: x(t), y1: top - 4, y2: H - 24, stroke: t === 0 ? INK.axis : INK.grid }, svg); text(svg, x(t), H - 8, pct(t, 0), { "text-anchor": "middle", fill: INK.muted, "font-size": 11 }); });
      const cols = [["Net returned", (m) => pct(m.netp), true], ["Op. ROE", (m) => pct(m.roe), false], ["Payout", (m) => pct(m.payout), false],
        ["Net returned $m", (m) => usd(m.net), false], ["Avg equity $m", (m) => usd(m.avgXA), false]];
      const cx = [84, 160, 230, 346, 444].map((d) => W - right + d);
      el("line", { x1: W - right + 6, x2: W - right + 6, y1: top - 4, y2: H - 24, stroke: INK.grid }, svg);
      cols.forEach(([l], j) => text(svg, cx[j], top - 8, l, { fill: INK.muted, "font-size": 11, "text-anchor": "end" }));
      list.forEach(({ t, m }, i) => {
        const y = top + i * rowH, bh = 16, yb = y + (rowH - bh) / 2, g = el("g", { class: "viz-hit" }, svg);
        el("rect", { x: 0, y, width: W, height: rowH, fill: t === SELF ? "#e8f3fc" : "transparent" }, g);
        text(g, left - 10, y + rowH / 2 + 4, dnm(t), { "text-anchor": "end", fill: t === SELF ? INK.primary : INK.secondary, "font-weight": t === SELF ? 700 : 400 });
        let pos = 0, neg = 0;
        DSEG.forEach((c) => { const v = m[c.k]; if (!isNum(v) || v === 0) return; const a = v > 0 ? pos : neg, b = a + v; if (v > 0) pos = b; else neg = b;
          el("rect", { x: Math.min(x(a), x(b)), y: yb, width: Math.max(1, Math.abs(x(b) - x(a)) - 1), height: bh, fill: c.color, rx: 1.5 }, g); });
        if (pos > xmax) text(g, x(xmax) - 11, y + rowH / 2 + 4, "»", { fill: "#fff", "font-weight": 700 });
        if (neg < xmin) text(g, x(xmin) + 3, y + rowH / 2 + 4, "«", { fill: "#fff", "font-weight": 700 });
        el("circle", { cx: x(m.netp), cy: y + rowH / 2, r: 4, fill: INK.primary, stroke: "#fff", "stroke-width": 1.5 }, g);
        cols.forEach(([, f, bold], j) => text(g, cx[j], y + rowH / 2 + 4, f(m), { "font-size": 11.5, fill: bold ? INK.primary : INK.secondary, "font-weight": bold ? 600 : 400, class: "num", "text-anchor": "end" }));
        g.addEventListener("pointermove", (e) => showTip(e, [
          { value: `${pct(m.dvp)} · $${usd(m.dv)}m`, label: "Dividends", color: "#2a78d6" },
          { value: `${pct(m.bbp)} · $${usd(m.bb)}m`, label: "Buybacks", color: "#1baf7a" },
          { value: `${pct(m.issp)} · $${usd(isNum(m.issued) ? -m.issued : null)}m`, label: "Equity issued, incl. stock compensation", color: "#e87ba4" },
          { value: `${pct(m.netp)} · $${usd(m.net)}m`, label: "Net returned (marker)" },
          { value: pct(m.roe), label: "Operating ROE" },
          { value: pct(m.payout), label: "Payout ratio (net returned ÷ operating income)" },
          ...(m.otherDown ? [{ value: `$${usd(-m.otherDown)}m`, label: "Other equity reductions (not counted as returned)" }] : []),
          ...(cap.hasAcq && m.acq ? [{ value: `$${usd(m.acq)}m`, label: "Acquisitions (cash and shares; deal shares excluded from issuance)" }] : []),
          { value: pct(m.shChg), label: "Share count change, year on year" },
        ], `${dnm(t)} · ${perLab}`));
        g.addEventListener("pointerleave", hideTip);
        g.addEventListener("click", () => goTrend(t));
      });
      card.append(svg);
      legend(card, [...DSEG.map((c) => ({ label: c.label, color: c.color, kind: "rect" })), { label: "Net capital returned", color: INK.primary, kind: "dot" }]);
    } else card.append(h("p", "viz-empty", `No figures for ${perLab}.`));
    const miss = tickers.filter((t) => !shown.some((r) => r.t === t)).map((t) => cap.names[t] || (t === SELF ? "Ascot Group" : t));
    if (miss.length) card.append(h("p", "viz-note", `Not shown (missing dividends, buybacks, earnings or equity for the whole period): ${miss.join(", ")}.`));

    // table
    const tRows = [...fl];
    if (!tRows.some((r) => r.t === SELF)) tRows.unshift({ t: SELF, m: {}, ph: true });
    const g = (k) => (m) => m?.[k];
    const tbl = table("dep", [
      { l: "% of average equity ex-AOCI, annualized", cols: [
        { k: "dvp", l: "Dividends", v: g("dvp"), f: pct, med: true },
        { k: "bbp", l: "Buybacks", v: g("bbp"), f: pct, med: true },
        { k: "issp", l: "Equity issued (−)", v: g("issp"), f: pct, med: true },
        { k: "netp", l: "= Net returned", v: g("netp"), f: pct, med: true, total: true },
      ] },
      { l: "Earnings", cols: [{ k: "roe", l: "Operating ROE", v: g("roe"), f: pct, med: true, medV: medRoe }, { k: "payout", l: "Payout ratio", v: g("payout"), f: pct, med: true }] },
      { l: "$m", cols: [
        { k: "dv$", l: "Dividends", v: g("dv"), f: usd },
        { k: "bb$", l: "Buybacks", v: g("bb"), f: usd },
        { k: "iss$", l: "Equity issued", v: (m) => (isNum(m?.issued) ? -m.issued : null), f: usd },
        { k: "net$", l: "Net returned", v: g("net"), f: usd, total: true },
        { k: "avgXA", l: "Avg equity ex-AOCI", v: g("avgXA"), f: usd },
        ...(cap.hasAcq ? [{ k: "acq", l: "Acquisitions", v: g("acq"), f: usd }] : []),
      ] },
      { l: "Other", cols: [{ k: "shChg", l: "Share count YoY", v: g("shChg"), f: pct, med: true }] },
    ], tRows, (m) => m?.netp);
    card.append(tbl);
    card.append(h("p", "viz-note", "Dividends are common dividends declared (including specials) and buybacks are share repurchases, both summed over the period and annualized for quarter and YTD views. Equity issued = the residual of the book value build (change in common equity less net income, the change in AOCI, dividends and buybacks): shares sold, stock compensation and other equity changes, less any shares issued as acquisition consideration (those are deal payments, not capital raised). Where the residual is negative (for example a purchase of noncontrolling interests above book value), it is not counted as capital returned; the tooltip shows it as other equity reductions. The capital-return percentages use average common equity excluding AOCI (bond-market marks); operating ROE includes AOCI, as on every other tab. Payout ratio is shown only where operating income is positive."));
    // acquisitions closed in the period (Deals tab)
    if (cap.hasAcq) {
      const inWin = (d) => tickers.includes(d.ticker) && d.pidx >= (per === "q" ? asOf : per === "ttm" ? asOf - 3 : Math.floor((asOf - 1) / 4) * 4 + 1) && d.pidx <= asOf;
      const dl = cap.deals.filter(inWin).sort((a, b) => b.pidx - a.pidx || (b.price ?? 0) - (a.price ?? 0));
      card.append(h("h3", null, `Acquisitions closed · ${perLab}`));
      if (!dl.length) card.append(h("p", "viz-note", "No acquisitions recorded in the Deals tab for this period."));
      else {
        const t = h("table", "scorecard capital-table"), hr = h("tr");
        ["Company", "Target", "Closed", "Price ($m)", "Cash ($m)", "Shares ($m)", "Debt-funded", "Source"].forEach((x, i) => hr.append(h("th", i >= 3 && i <= 5 ? "num" : null, x)));
        const th = h("thead"); th.append(hr); t.append(th); const b = h("tbody");
        dl.forEach((d) => { const tr = h("tr", d.ticker === SELF ? "self" : ""); const c0 = h("td"); c0.append(h("span", null, cap.names[d.ticker] || d.company || d.ticker), h("span", "tk", d.ticker)); tr.append(c0,
          h("td", null, d.target), h("td", null, plabel(d.pidx)), h("td", "num", usd(d.price)), h("td", "num", usd(d.cash)), h("td", "num", usd(d.shares)), h("td", null, d.debt ? String(d.debt) : "–"), h("td", "muted", d.source ? String(d.source) : "")); b.append(tr); });
        t.append(b); const w = h("div", "tablewrap"); w.append(t); card.append(w);
      }
    }
    container.append(card);

    // heat map: total returned (TTM) as % of average equity, by quarter
    {
      const hc = h("div", "viz-card");
      hc.append(h("h3", null, "Capital returned by quarter · dividends + buybacks, TTM, % of average equity ex-AOCI"), h("p", "viz-sub", "Each cell is the trailing twelve months to that quarter-end (half-years for London). " + (INKNAME() === "white" ? "Brighter" : "Darker") + " = more returned. Blank = not enough data; blanks are never counted as zero."));
      const ps = cap.periods.filter((p) => p <= asOf && p >= cap.firstP + 4);
      const ttmRet = (t, e) => { const s = e - 3, open = balAt(t, s - 1); if (!open) return null; let dv = 0, bb = 0, qn = 0, last = null;
        for (let p = s; p <= e; p++) { const r = cap.by[`${t}|${p}`]; if (r && isNum(r.qc) && isNum(r.ce)) { if (!isNum(r.cdiv) || !isNum(r.buyb)) return null; dv += r.cdiv; bb += r.buyb; qn += r.qc; last = r; } }
        if (!last || last.pidx !== e || qn !== 4) return null; return (dv + bb) / (((open.ce - N0(open.aoci)) + (last.ce - N0(last.aoci))) / 2); };
      const hrows = tickers.map((t) => ({ t, v: ps.map((p) => ttmRet(t, p)) })).filter((r) => r.v.some(isNum));
      hrows.sort((a, b) => (b.t === SELF) - (a.t === SELF) || N0(b.v[b.v.length - 1] ?? b.v[b.v.length - 2]) - N0(a.v[a.v.length - 1] ?? a.v[a.v.length - 2]));
      const allv = hrows.flatMap((r) => r.v).filter(isNum).sort((a, b) => a - b), top = allv.length ? allv[Math.floor(allv.length * 0.95)] : 0.1;
      const dark = document.documentElement.classList.contains("term");
      const shade = (v) => { const k = Math.max(0, Math.min(1, v / (top || 0.1))); const c0 = dark ? [24, 28, 38] : [239, 244, 252], c1 = dark ? [125, 180, 245] : [21, 64, 140]; return `rgb(${c0.map((a, i) => Math.round(a + (c1[i] - a) * k)).join(",")})`; };
      const tb = h("table", "heat"), tr0 = h("tr"); tr0.append(h("th", "heat-co", "Company")); ps.forEach((p) => tr0.append(h("th", null, plabel(p)))); const th = h("thead"); th.append(tr0); tb.append(th);
      const bd = h("tbody");
      hrows.forEach((r) => { const tr = h("tr"); const c = h("td", "heat-co"); c.append(h("span", null, cap.names[r.t] || r.t), h("span", "tk", r.t)); tr.append(c);
        r.v.forEach((v) => { const td = h("td", "heat-cell" + (isNum(v) ? "" : " na"), isNum(v) ? (v * 100).toFixed(1) : ""); if (isNum(v)) { td.style.background = shade(v); td.style.color = (dark ? v / (top || 0.1) < 0.62 : v / (top || 0.1) > 0.55) ? "#fff" : "#0b0b0b"; td.style.cursor = "default"; } tr.append(td); }); bd.append(tr); });
      tb.append(bd); const wrap = h("div", "heat-wrap"); wrap.append(tb); hc.append(wrap);
      if (!hrows.some((r) => r.t === SELF)) hc.append(h("p", "viz-note", "Ascot Group: no capital data yet."));
      container.append(hc);
    }
  }

  // ---------- 6. book value build (moved from the Returns tab) ----------
  {
    const bv = (st.bv = st.bv || { basis: "bv" }); if (bv.per && bv.per !== "cum") delete bv.per;
    const tang = bv.basis === "tbv";
    const card = h("div", "viz-card"); card.id = "bvBuild";
    const head = h("div", "trend-head"); head.append(h("h3", null, "Book value build"));
    const tg = (opts, cur, set) => { const d = h("div", "toggle"); opts.forEach(([v, l]) => { const b = h("button", v === cur ? "on" : "", l); b.addEventListener("click", () => { set(v); onState(); }); d.append(b); }); return d; };
    head.append(tg([["sel", "Selected period"], ["cum", `Since ${plabel(cap.firstP)}`]], bv.per === "cum" ? "cum" : "sel", (v) => (bv.per = v === "cum" ? "cum" : undefined)), tg([["bv", "Book value"], ["tbv", "Tangible book value"]], bv.basis, (v) => (bv.basis = v)));
    card.append(head);
    const bper = bv.per === "cum" ? "cum" : per === "fy" ? "ytd" : per;
    const perLab = bv.per !== "cum" && per === "fy" ? `FY ${fyOf(asOf)}` : bper === "q" ? `${plabel(asOf)} (quarter, not annualized)` : bper === "ytd" ? `YTD ${plabel(asOf)} (not annualized)` : bper === "ttm" ? `TTM to ${plabel(asOf)}` : `${plabel(cap.firstP)} to ${plabel(asOf)}, cumulative`;
    const getB = (t, p) => (bper === "q" ? cap.bvq(t, p) : bper === "ytd" ? cap.bvYtd(t, p) : bper === "ttm" ? cap.bvTtm(t, p) : cap.bvCum(t, p));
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
    const psg = (m) => (tang ? m.g_tbvps_div : m.g_bvps_div);
    const brows = tickers.map((t) => ({ t, m: getBAsOf(t) })).filter((r) => r.m && r.m.has && isNum(r.m.cdiv) && isNum(r.m.buyb));
    const blag = Object.fromEntries(brows.filter((r) => r.m.lag).map((r) => [r.t, r.m.lag]));
    const bnm = (t) => (cap.names[t] || t) + (blag[t] ? ` (${blag[t]})` : "");
    card.append(h("p", "viz-sub", `${perLab} · change in ${tang ? "tangible common equity" : "common equity"} as % of opening ${tang ? "tangible equity" : "equity"}. Bars = sources and uses; ${INKNAME()} dot = ${tang ? "tangible equity" : "equity"} growth; ring = ${tang ? "tangible book value" : "book value"} per share growth plus dividends. Where a company has no operating income measure, the blue segment is net income.`));
    const list = [...brows].sort((a, b) => (b.t === SELF) - (a.t === SELF) || N0(psg(b.m) ?? total(b.m)) - N0(psg(a.m) ?? total(a.m)));
    if (list.length) {
      const W = Math.max(card.clientWidth || 1100, 760) - 40, rowH = 26, left = 230, right = 150, top = 22, H = top + list.length * rowH + 28;
      let lo = 0, hi = 0;
      list.forEach(({ m }) => { let p = 0, n = 0; BC.forEach((c) => { const v = comp(m, c.k); if (isNum(v)) { if (v > 0) p += v; else n += v; } }); hi = Math.max(hi, p, N0(total(m)), N0(psg(m))); lo = Math.min(lo, n, N0(total(m)), N0(psg(m))); });
      const ticks = niceTicks(lo, hi, 6), x = scale(ticks[0], ticks[ticks.length - 1], left, W - right);
      const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Book value build" });
      ticks.forEach((t) => { el("line", { x1: x(t), x2: x(t), y1: top - 4, y2: H - 24, stroke: t === 0 ? INK.axis : INK.grid }, svg); text(svg, x(t), H - 8, pct(t, 0), { "text-anchor": "middle", fill: INK.muted, "font-size": 11 }); });
      text(svg, W - right + 8, top - 8, tang ? "TBV growth · per share" : "Equity growth · per share", { fill: INK.muted, "font-size": 11 });
      list.forEach(({ t, m }, i) => {
        const y = top + i * rowH, bh = 16, yb = y + (rowH - bh) / 2, g = el("g", { class: "viz-hit" }, svg);
        el("rect", { x: 0, y, width: W, height: rowH, fill: t === SELF ? "#e8f3fc" : "transparent" }, g);
        text(g, left - 10, y + rowH / 2 + 4, bnm(t), { "text-anchor": "end", fill: t === SELF ? INK.primary : INK.secondary, "font-weight": t === SELF ? 700 : 400 });
        let pos = 0, neg = 0;
        BC.forEach((c) => { const v = comp(m, c.k); if (!isNum(v) || v === 0) return; const a = v > 0 ? pos : neg, b = a + v; if (v > 0) pos = b; else neg = b;
          el("rect", { x: Math.min(x(a), x(b)), y: yb, width: Math.max(1, Math.abs(x(b) - x(a)) - 1), height: bh, fill: c.color, rx: 1.5 }, g); });
        const tot = total(m), pg = psg(m);
        if (isNum(pg)) el("circle", { cx: x(pg), cy: y + rowH / 2, r: 6, fill: "none", stroke: INK.primary, "stroke-width": 2 }, g);
        if (isNum(tot)) el("circle", { cx: x(tot), cy: y + rowH / 2, r: 3.5, fill: INK.primary }, g);
        text(g, W - right + 8, y + rowH / 2 + 4, `${pct(tot)} · ${pct(pg)}`, { "font-size": 11.5, fill: INK.primary, "font-weight": 600, class: "num" });
        g.addEventListener("pointermove", (e) => showTip(e, [
          ...BC.map((c) => ({ value: pct(comp(m, c.k)), label: c.k === "op" && !isNum(m[pre + "op"]) ? "Net income (no operating split)" : c.label, color: c.color })),
          { value: pct(tot), label: tang ? "Tangible equity growth" : "Common equity growth" },
          { value: pct(tang ? m.g_tbvps : m.g_bvps), label: (tang ? "Tangible BVPS growth" : "BVPS growth") + (bper === "ttm" || bv.per !== "cum" && per === "fy" ? "" : " over the period") },
          { value: pct(pg), label: "Per-share growth plus dividends" },
          ...(isNum(m.r.g_rep) && bper === "q" && !tang ? [{ value: pct(m.r.g_rep), label: "Reported growth plus dividends" }] : []),
        ], `${bnm(t)} · ${perLab}`));
        g.addEventListener("pointerleave", hideTip);
        g.addEventListener("click", () => goTrend(t));
      });
      card.append(svg);
      legend(card, [...BC.map((c) => ({ label: c.label, color: c.color, kind: "rect" })), { label: tang ? "Tangible equity growth" : "Equity growth", color: INK.primary, kind: "dot" }, { label: "Per-share growth plus dividends", color: INK.primary, kind: "ring" }]);
    } else card.append(h("p", "viz-note", `No book value figures for ${perLab} yet. They appear once the workbook has dividends, repurchases and shares filled.`));

    const cols = [
      ...BC.map((c) => ({ l: c.label.replace(" (issuance, stock compensation, other)", ""), v: (m) => comp(m, c.k), f: pct })),
      { l: tang ? "= Tangible equity growth" : "= Equity growth", v: total, f: pct, b: true },
      { l: (tang ? "Tangible BVPS growth" : "BVPS growth") + (bper === "ttm" || bv.per !== "cum" && per === "fy" ? "" : " over the period"), v: (m) => (tang ? m.g_tbvps : m.g_bvps), f: pct },
      { l: "Per share + dividends", v: psg, f: pct, b: true },
      ...(bper === "q" && !tang ? [{ l: "Reported growth + dividends", v: (m) => m.r.g_rep, f: pct }, { l: "BVPS: equity ÷ shares vs reported", v: (m) => m.k_bvps, f: (v) => (!isNum(v) ? "–" : `${(v * 100).toFixed(1)}%`) }] : []),
    ];
    if (brows.length) {
      const tbl = h("table", "scorecard capital-table"), thr = h("tr"); thr.append(h("th", null, "Company")); cols.forEach((c) => thr.append(h("th", "num", c.l))); thr.append(h("th", null, ""));
      const th = h("thead"); th.append(thr); tbl.append(th); const tb = h("tbody");
      list.forEach((r) => { const tr = h("tr", r.t === SELF ? "self" : ""); const name = h("td"); name.append(h("span", null, bnm(r.t)), h("span", "tk", r.t)); tr.append(name);
        cols.forEach((c) => { const td = h("td", "num", c.f(c.v(r.m))); if (c.b) td.style.fontWeight = 700; tr.append(td); });
        const fl = bper === "q" ? cap.flags(cap.quarter(r.t, r.m.r.pidx)).filter((x) => /book value|BVPS|Equity bridge/i.test(x)) : [];
        const ftd = h("td", "flag", fl.length ? "⚑" : ""); if (fl.length) ftd.title = fl.join(" · ") + (r.m.r.notes ? "\n\nNotes: " + String(r.m.r.notes).slice(0, 600) : ""); tr.append(ftd);
        tr.addEventListener("click", () => goTrend(r.t)); tb.append(tr); });
      const med = h("tr", "cohort-row"); med.append(h("td", null, "Median")); cols.forEach((c) => med.append(h("td", "num", c.f(median(list.filter((r) => r.t !== SELF && !r.m.lag).map((r) => c.v(r.m))))))); med.append(h("td")); tb.append(med);
      tbl.append(tb); const wrap = h("div", "tablewrap"); wrap.append(tbl); card.append(wrap);
    }
    card.append(h("p", "viz-note", "Each row adds across: operating income + non-operating items + other comprehensive income" + (tang ? " + goodwill and intangibles" : "") + " + dividends + repurchases + other = " + (tang ? "tangible" : "common") + " equity growth. 'Other' is the residual (share issuance, stock compensation, acquisitions, noncontrolling-interest transactions); in the quarter view it is checked against each company's statement of changes in equity (⚑ if they differ). Per-share growth plus dividends = (closing − opening book value per share + dividends per share) ÷ opening book value per share; calculated book value per share is checked against the reported figure. Not annualized. YTD, TTM and cumulative views simply add the periods' flows (no compounding of dividends)."));
    const bmiss = tickers.filter((t) => !brows.some((r) => r.t === t));
    if (brows.length && bmiss.length) card.append(h("p", "viz-note", `Not available for ${perLab}: ${bmiss.map((t) => cap.names[t] || t).join(", ")}.`));
    container.append(card);
  }

  // ---------- 7. company trend: capital over time ----------
  {
    const t = st.company && cap.tickers.includes(st.company) ? st.company : (cap.tickers.includes(SELF) && cap.periods.some((p) => balanceAt(cap, SELF, p)) ? SELF : rows[0]?.t);
    const card = h("div", "viz-card"); card.id = "csTrend";
    const head = h("div", "trend-head"); head.append(h("h3", null, `Capital over time · ${cap.names[t] || t}`));
    const sel = h("select"); cap.tickers.slice().sort((a, b) => (cap.names[a] || a).localeCompare(cap.names[b] || b)).forEach((x) => { const o = h("option", null, `${cap.names[x] || x} (${x})`); o.value = x; if (x === t) o.selected = true; sel.append(o); });
    sel.addEventListener("change", () => { st.company = sel.value; onState(); }); head.append(sel); card.append(head);
    card.append(h("p", "viz-sub", `$ in millions at each period-end up to ${plabel(asOf)} · bars = debt, preferred and common equity (split into tangible equity ex-AOCI, goodwill and intangibles, and AOCI); ${INKNAME()} line = tangible BVPS (right-hand scale).${TBV_NOTES[t] ? " " + TBV_NOTES[t] : ""}`));
    const ser = cap.periods.filter((p) => p <= asOf).map((p) => ({ p, m: balanceAt(cap, t, p) })).filter((s) => s.m && isNum(s.m.capital) && isNum(s.m.gwi));
    if (ser.length) {
      const W = Math.max(card.clientWidth || 1100, 760) - 40, H = 300, L = 70, R = 60, T = 12, B = 30;
      const seg = (m, k) => k === "tce_xa" ? m.ce - m.gwi - N0(m.aoci) : k === "aoci" ? N0(m.aoci) : N0(m[k]);
      const vals = [0]; ser.forEach(({ m }) => { let p = 0, n = 0; SEG.forEach((c) => { const v = seg(m, c.k); if (v > 0) p += v; else n += v; }); vals.push(p, n); });
      const ticks = niceTicks(Math.min(...vals), Math.max(...vals), 6), y = scale(ticks[0], ticks[ticks.length - 1], H - B, T);
      const tb = ser.map((s) => s.m.tbvps).filter(isNum);
      const t2 = tb.length ? niceTicks(Math.min(0, ...tb), Math.max(...tb), 5) : null, y2 = t2 ? scale(t2[0], t2[t2.length - 1], H - B, T) : null;
      const step = (W - L - R) / ser.length, bw = Math.min(36, step * 0.6), x = (i) => L + step * (i + 0.5);
      const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Company capital over time" });
      ticks.forEach((v) => { el("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: v === 0 ? INK.axis : INK.grid }, svg); text(svg, L - 8, y(v) + 4, usd(v), { "text-anchor": "end", fill: INK.muted, "font-size": 11 }); });
      if (t2) t2.forEach((v) => text(svg, W - R + 8, y2(v) + 4, ps(v), { fill: INK.muted, "font-size": 11 }));
      ser.forEach(({ p, m }, i) => {
        let pos = 0, neg = 0; const g = el("g", { class: "viz-hit" }, svg);
        el("rect", { x: x(i) - step / 2, y: T, width: step, height: H - B - T, fill: "transparent" }, g);
        SEG.forEach((c) => { const v = seg(m, c.k); if (!v) return; const a = v > 0 ? pos : neg, b = a + v; if (v > 0) pos = b; else neg = b;
          el("rect", { x: x(i) - bw / 2, y: Math.min(y(a), y(b)), width: bw, height: Math.max(1, Math.abs(y(b) - y(a)) - 1), fill: c.color, rx: 1.5 }, g); });
        text(g, x(i), H - 10, plabel(p), { "text-anchor": "middle", fill: INK.muted, "font-size": 11 });
        g.addEventListener("pointermove", (e) => showTip(e, [
          ...[...SEG].reverse().map((c) => ({ value: usd(seg(m, c.k)), label: c.label, color: c.color })),
          { value: usd(m.capital), label: "Total capital ($m)" },
          { value: pct(m.dp_cap), label: "(Debt + preferred) ÷ capital" },
          { value: pct(m.aoci_eff), label: "AOCI effect on tangible equity" },
          { value: ps(m.bvps), label: "BVPS" }, { value: ps(m.tbvps), label: "Tangible BVPS" },
        ], `${cap.names[t] || t} · ${plabel(p)}`));
        g.addEventListener("pointerleave", hideTip);
      });
      if (t2) { let d = "", pen = false; ser.forEach((s, i) => { const v = s.m.tbvps; if (isNum(v)) { d += `${pen ? "L" : "M"}${x(i)},${y2(v)}`; pen = true; } else pen = false; });
        el("path", { d, fill: "none", stroke: INK.primary, "stroke-width": 2, "stroke-linejoin": "round" }, svg);
        ser.forEach((s, i) => { if (isNum(s.m.tbvps)) el("circle", { cx: x(i), cy: y2(s.m.tbvps), r: 3.5, fill: INK.primary, stroke: "#fff", "stroke-width": 1.5 }, svg); }); }
      card.append(svg);
      legend(card, [...SEG.map((c) => ({ label: c.label, color: c.color, kind: "rect" })), { label: "Tangible BVPS (right scale)", color: INK.primary }]);
    } else card.append(h("p", "viz-empty", "No capital figures for this company (needs debt, common equity and goodwill)."));
    container.append(card);
  }
}
