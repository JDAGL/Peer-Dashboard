// Calculation engine. Mirrors the workbook's company-tab formulas (columns D and AA/AB)
// and the Summary tab, so the site shows the same numbers as Excel for any period.
import { annualizedRoe, PRE_TAX_ONLY } from "./roe.js";

export const VIEW_TYPES = ["Quarterly", "YTD", "TTM", "Annual"];

// The 13 Summary metrics. better: which direction ranks higher.
export const METRICS = [
  { key: "gpwGrowth", label: "GPW growth (YoY %)", fmt: "pct", better: "high", group: "Growth" },
  { key: "cr", label: "Combined ratio", fmt: "pct", better: "low", group: "Underwriting" },
  { key: "crChg", label: "Combined ratio YoY chg (pts)", fmt: "pts", better: "low", group: "Underwriting" },
  { key: "lr", label: "Loss ratio", fmt: "pct", better: "low", group: "Underwriting" },
  { key: "lrChg", label: "Loss ratio YoY chg (pts)", fmt: "pts", better: "low", group: "Underwriting" },
  { key: "catr", label: "Cat loss ratio", fmt: "pct", better: "low", group: "Underwriting" },
  { key: "pydr", label: "PYD ratio", fmt: "pct", better: "low", group: "Underwriting" },
  { key: "er", label: "Expense ratio", fmt: "pct", better: "low", group: "Underwriting" },
  { key: "erChg", label: "Expense ratio YoY chg (pts)", fmt: "pts", better: "low", group: "Underwriting" },
  { key: "ay", label: "AY combined ratio (ex. PYD)", fmt: "pct", better: "low", group: "Accident year" },
  { key: "ayx", label: "AY combined ratio ex. cat", fmt: "pct", better: "low", group: "Accident year" },
  { key: "oroe", label: "Operating ROE", fmt: "pct", better: "high", group: "Returns" },
  { key: "bvpsGrowth", label: "BVPS growth (YoY %)", fmt: "pct", better: "high", group: "Per share" },
];

const isNum = (v) => typeof v === "number" && !isNaN(v);

// Period numbers (1-based, as in the workbook's "Period #" row) for a view.
export function window(data, view) {
  const firstFY = Math.min(...data.periods.map((p) => p.fy));
  const end = view.type === "Annual" ? (view.fy - firstFY) * 4 + 4 : (view.fy - firstFY) * 4 + view.q;
  const start = Math.max(1, view.type === "YTD" ? (view.fy - firstFY) * 4 + 1 : end - (view.type === "Quarterly" ? 0 : 3));
  return { start, end, inView: end - start + 1 };
}

// The capital workbook holds a few equity figures the tracker has no column for or carries on an older basis: the balance
// before a company's first tracker quarter, and 4Q21 restated to IFRS 17 for the London companies. They are used only as the
// opening or year-earlier figure, so Results Snapshot and the Capital and Returns tabs start from the same balance.
export function linkCapital(data, capData) {
  if (!data) return data;
  const fy0 = Math.min(...data.periods.map((p) => p.fy)), by = Object.fromEntries(data.companies.map((c) => [c.ticker, c]));
  data.companies.forEach((c) => { c.base = {}; });
  for (const r of capData?.rows || []) {
    const c = by[r.ticker], n = (r.fy - fy0) * 4 + r.q; if (!c || !isNum(r.ce)) continue;
    const bv = c.m.bv?.[n - 1], ps = c.m.bvps?.[n - 1];
    if (isNum(bv) && Math.abs(bv - r.ce) <= 0.5) continue;
    c.base[n] = { bv: r.ce, bvps: isNum(r.bvps_rep) ? r.bvps_rep : isNum(r.shares) && r.shares ? r.ce / r.shares : isNum(ps) ? ps : null };
  }
  return data;
}

function companyView(c, view, start, end) {
  const at = (arr, n) => (arr && n >= 1 && n <= arr.length && isNum(arr[n - 1]) ? arr[n - 1] : null);
  const ns = []; for (let n = start; n <= end; n++) if (n >= 1) ns.push(n);
  const ytdView = view.type === "YTD" || view.type === "Annual";
  const ytdAt = (key) => (end < 1 ? null : at(c.ytd?.[key], end));
  const qc = (n) => at(c.qc, n) ?? 0;

  const sum = (key) => {
    const y = ytdAt(key); if (ytdView && y !== null) return y;
    const f = ns.filter((n) => at(c.m[key], n) !== null);
    return f.length ? f.reduce((s, n) => s + at(c.m[key], n), 0) : null;
  };
  const weighted = (series) => { // NPE-weighted, simple average if no NPE
    const f = ns.filter((n) => series(n) !== null);
    if (!f.length) return null;
    const d = f.reduce((s, n) => s + (at(c.m.npe, n) ?? 0), 0);
    if (d === 0) return f.reduce((s, n) => s + series(n), 0) / f.length;
    return f.reduce((s, n) => s + series(n) * (at(c.m.npe, n) ?? 0), 0) / d;
  };
  const ratio = (key) => { const y = ytdAt(key); if (ytdView && y !== null) return y; return weighted((n) => at(c.m[key], n)); };
  // PYD and cat ratios: blank unless disclosed for every period in the view that has a combined ratio.
  const nCr = ns.filter((n) => at(c.m.cr, n) !== null).length;
  const fullRatio = (key) => { const y = ytdAt(key); if (ytdView && y !== null) return y; return ns.filter((n) => at(c.m[key], n) !== null).length < nCr ? null : ratio(key); };
  const ayQ = (n, exCat) => { const cr = at(c.m.cr, n), p = at(c.m.pydr, n); if (cr === null || p === null) return null; return cr - p - (exCat ? at(c.m.catr, n) ?? 0 : 0); };
  const ay = (exCat) => {
    if (fullRatio("pydr") === null) return null;
    const a = ytdAt("cr"), b = ytdAt("pydr"), k = fullRatio("catr");
    if (ytdView && a !== null && b !== null) return a - b - (exCat ? k ?? 0 : 0);
    return weighted((n) => ayQ(n, exCat));
  };
  // ROE: one definition on every tab (roe.js); the published figures in the workbook are for reference only.
  const base = (n, k) => c.base?.[n]?.[k] ?? at(c.m[k], n);
  const open = base(start - 1, "bv") ?? base(start - 2, "bv");
  const roeOn = (key) => annualizedRoe(ns.filter((n) => qc(n) > 0).map((n) => ({ qc: qc(n), inc: at(c.m[key], n), eq: at(c.m.bv, n) })), open, view.type === "TTM" ? 4 : end - start + 1, view.type === "Quarterly");
  const qWithData = ns.reduce((s, n) => s + qc(n), 0);
  // The company's own published operating ROE for exactly this period (reference only). Year-to-date figure for YTD and Annual;
  // a TTM view has one only at year-end, when it is the full year.
  const endQ = ((end - 1) % 4) + 1;
  const oroeCo = view.type === "Quarterly" ? at(c.m.oroe, end) : view.type === "TTM" && endQ !== 4 ? null : ytdAt("oroe") ?? (endQ === 1 ? at(c.m.oroe, end) : null);

  // Coverage behind a figure: a full window when a reported YTD value is used, else the quarters with data.
  const eff = (key) => (ytdView && ytdAt(key) !== null ? end - start + 1 : qWithData);
  return {
    qWithData, cov: { gpw: eff("gpw"), npw: eff("npw"), cr: eff("cr"), lr: eff("lr"), er: eff("er") },
    gpw: sum("gpw"), npw: sum("npw"), npe: sum("npe"), pyd: sum("pyd"), cat: sum("cat"), ni: sum("ni"), oi: sum("oi"),
    cr: ratio("cr"), lr: ratio("lr"), er: ratio("er"), pydr: fullRatio("pydr"), catr: fullRatio("catr"),
    ay: ay(false), ayx: ay(true),
    bvps: at(c.m.bvps, end), bvpsBase: base(end, "bvps"), tbvps: at(c.m.tbvps, end), bv: at(c.m.bv, end),
    roe: roeOn("ni"), oroeCo, oroe: PRE_TAX_ONLY.has(c.ticker) ? null : roeOn("oi"),
  };
}

const pctChg = (a, b) => (a === null || b === null || b === 0 ? null : (a - b) / Math.abs(b));
const ptsChg = (a, b) => (a === null || b === null ? null : (a - b) * 100);

export function compute(data, view) {
  const { start, end, inView } = window(data, view);
  const rows = data.companies.map((c) => {
    const cur = companyView(c, view, start, end);
    const pri = companyView(c, view, start - 4, end - 4);
    // Year-over-year figures only when the prior-year figure covers the same share of its window as the
    // current one (stops a full period being compared with a partly filled one during backfills).
    const ok = (k) => pri.cov[k] === cur.cov[k];
    const pc = (k, a, b) => (ok(k) ? pctChg(a, b) : null), pt = (k, a, b) => (ok(k) ? ptsChg(a, b) : null);
    return {
      ticker: c.ticker, name: c.name, basis: c.basis, qWithData: cur.qWithData, priorQWithData: pri.qWithData, inView,
      // Premium growth: GPW; where a company discloses no GPW in either period (e.g. ORI, HIG), NPW growth instead, flagged as growthBasis "NPW".
      ...(() => { const g = pc("gpw", cur.gpw, pri.gpw); if (g !== null || cur.gpw !== null || pri.gpw !== null) return { gpwGrowth: g, growthBasis: g === null ? null : "GPW" };
        const n = pc("npw", cur.npw, pri.npw); return { gpwGrowth: n, growthBasis: n === null ? null : "NPW" }; })(),
      cr: cur.cr, crChg: pt("cr", cur.cr, pri.cr), lr: cur.lr, lrChg: pt("lr", cur.lr, pri.lr),
      catr: cur.catr, pydr: cur.pydr, er: cur.er, erChg: pt("er", cur.er, pri.er),
      ay: cur.ay, ayx: cur.ayx, oroe: cur.oroe, oroeCo: cur.oroeCo,
      bvpsGrowth: pctChg(cur.bvps, pri.bvpsBase),
      detail: cur, prior: pri,
    };
  });
  return { start, end, inView, rows };
}

export const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
export const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// One rule for every average, median and rank on the site: a company counts only when every quarter of the view is filled
// (so a half-year is never ranked against nine months, or an older half-year against this quarter). BVPS growth is a
// period-end comparison, so it only needs the two balances.
export const counts = (r, key) => isNum(r[key]) && (key === "bvpsGrowth" || r.qWithData >= r.inView);
export const statValues = (rows, key, selfTicker) => rows.filter((r) => r.ticker !== selfTicker && counts(r, key)).map((r) => r[key]);

// Peer statistics; excludes the user's own company when one is set.
export function stats(rows, selfTicker) {
  const peers = rows.filter((r) => r.ticker !== selfTicker);
  const out = { mean: {}, median: {}, gaap: {}, ifrs: {} };
  for (const m of METRICS) {
    const vals = (rs) => statValues(rs, m.key);
    out.mean[m.key] = mean(vals(peers));
    out.median[m.key] = median(vals(peers));
    out.gaap[m.key] = mean(vals(peers.filter((r) => r.basis === "US GAAP")));
    out.ifrs[m.key] = mean(vals(peers.filter((r) => r.basis === "IFRS 17")));
  }
  return out;
}

// Rank of one company on each metric among companies with a value (1 = best).
export function ranks(rows, ticker) {
  const self = rows.find((r) => r.ticker === ticker); const out = {};
  if (!self) return out;
  for (const m of METRICS) {
    const v = self[m.key]; const withVal = rows.filter((r) => counts(r, m.key));
    if (!counts(self, m.key)) { out[m.key] = null; continue; }
    const better = withVal.filter((r) => (m.better === "high" ? r[m.key] > v : r[m.key] < v)).length;
    out[m.key] = { rank: better + 1, of: withVal.length };
  }
  return out;
}

// Latest period that has any combined ratio entered, as the default view.
export function latestPeriod(data) {
  let best = 0;
  for (const c of data.companies) (c.m.cr || []).forEach((v, i) => { if (isNum(v) && i + 1 > best) best = i + 1; });
  const p = data.periods[Math.max(0, best - 1)];
  return { fy: p.fy, q: p.q };
}
