// Capital & ROE decomposition: reads the Inputs tab of PC_Peer_Capital_ROE_vN.xlsx and
// reproduces the workbook's Calc tab (quarter, annualized) plus trailing-twelve-month, YTD and full-year views.
// v5: investment split into core portfolio and marked-to-market funds; other operating split into
// non-P&C businesses, outside investors' share and corporate and other; non-operating step to net income ROE.
import { annualizedRoe, avgOf } from "./roe.js";
import { compute } from "./engine.js";
const HEAD = {"Ticker": "ticker", "Company": "company", "Fiscal year": "fy", "Quarter": "q", "Period index": "pidx", "Basis": "basis", "Quarters covered": "qc", "Period reported as": "asof", "Total shareholders' equity": "te", "Preferred equity": "pref", "Common shareholders' equity": "ce", "AOCI attributable to common": "aoci", "Goodwill and intangible assets": "gwi", "Total debt": "debt", "Total investments": "inv", "Cash and cash equivalents": "cash", "Funds held (asset)": "fh", "Net loss reserves": "nlr", "Net premiums written": "npw", "Net premiums earned": "npe", "Underwriting income": "uwi", "Underwriting income source": "uwsrc", "Combined ratio (reported)": "cr", "Net investment income": "nii", "Other investment-related income": "oii", "Insurance finance expense (IFRS 17)": "ife", "Fee and other income": "fee", "Interest expense": "intx", "Corporate and other expenses": "corp", "Foreign exchange gains (losses)": "fx", "Operating income adjustments (pre-tax)": "opadj", "Noncontrolling interests' share of operating income": "nci", "Income tax expense (total)": "tax", "Operating income (reported, after tax, to common)": "opinc", "Net income to common": "ni", "Preferred dividends": "prefdiv", "Reported ROE": "roe_rep", "Reported operating ROE": "oroe_rep", "Reported ROE definition": "roe_def", "Tracker NPE": "t_npe", "Tracker combined ratio": "t_cr", "Tracker book value (common equity)": "t_bv", "Tracker net income to common": "t_ni", "Tracker operating income": "t_oi", "Source document and page": "source", "Notes": "notes", "Noncontrolling interests (equity)": "ncieq", "Noncontrolling interests' share of investment result": "nci_inv"};
Object.assign(HEAD, { "Common shares outstanding (m)": "shares", "Book value per share (reported)": "bvps_rep", "Tangible book value per share (reported)": "tbvps_rep", "Common dividends declared": "cdiv", "Dividends declared per common share": "dps", "Share repurchases": "buyb", "Other changes in common equity (reported)": "oeq_rep", "Reported BVPS growth plus dividends": "g_rep", "Reported growth definition": "g_def" });
Object.assign(HEAD, { "Non-P&C segment result before investment income (pre-tax)": "nonpc_res", "Non-P&C segment net investment income": "nonpc_nii", "Non-P&C segment invested assets": "nonpc_ia", "Marked-to-market fund assets": "mtm_ia", "Marked-to-market fund gains in operating income (pre-tax)": "mtm_g" });
Object.assign(HEAD, { "Acquisitions: cash paid, net of cash acquired": "acq_cash", "Acquisitions: cash paid (gross)": "acq_cash", "Acquisitions: shares issued (value)": "acq_sh" });
const OPTIONAL = new Set(["ncieq", "nci_inv", "shares", "bvps_rep", "tbvps_rep", "cdiv", "dps", "buyb", "oeq_rep", "g_rep", "g_def", "nonpc_res", "nonpc_nii", "nonpc_ia", "mtm_ia", "mtm_g", "acq_cash", "acq_sh"]);
const TEXT = new Set(["g_def", "ticker", "company", "basis", "asof", "uwsrc", "roe_def", "source", "notes"]);
const isNum = (v) => typeof v === "number" && !isNaN(v);
const N = (v) => (isNum(v) ? v : 0);
export const isCapitalWorkbook = (wb) => {
  if (!wb.SheetNames.includes("Inputs")) return false;
  const ws = wb.Sheets["Inputs"], ref = ws["!ref"]; if (!ref) return false;
  return Object.keys(ws).some((k) => /^[A-Z]+1$/.test(k) && String(ws[k].v || "").startsWith("Operating income adjustments"));
};
export function parseCapitalWorkbook(XLSX, wb, fileName = "") {
  const warnings = [];
  const rows = XLSX.utils.sheet_to_json(wb.Sheets["Inputs"], { header: 1, raw: true, defval: null });
  const hdr = rows[0].map((h) => String(h || "").trim());
  const pos = {};
  for (const [h, k] of Object.entries(HEAD)) { const i = hdr.indexOf(h); if (i < 0) { if (!OPTIONAL.has(k)) warnings.push(`Inputs: column "${h}" not found.`); } else pos[k] = i; }
  const out = [];
  rows.slice(1).forEach((r, n) => {
    if (!r || !r[pos.ticker]) return;
    const o = {};
    for (const [k, i] of Object.entries(pos)) {
      let v = r[i];
      if (v === "" || v === undefined) v = null;
      if (!TEXT.has(k) && v !== null && typeof v !== "number") {
        const p = Number(String(v).replace(/,/g, ""));
        if (String(v).trim() !== "" && !isNaN(p)) v = p; else { warnings.push(`Inputs row ${n + 2}, ${k}: "${v}" is text, treated as blank.`); v = null; }
      }
      o[k] = typeof v === "string" ? v.trim() : v;
    }
    o.pidx = o.fy * 4 + o.q;
    const hasAny = Object.keys(o).some((k) => !["ticker", "company", "fy", "q", "pidx", "basis"].includes(k) && o[k] !== null);
    if (hasAny) out.push(o);
  });
  if (!out.length) throw new Error("The Inputs tab has no filled rows.");
  // v6: Deals tab (one row per acquisition), if present
  const deals = [];
  if (wb.Sheets["Deals"]) {
    const dr = XLSX.utils.sheet_to_json(wb.Sheets["Deals"], { header: 1, raw: true, defval: null });
    const dh = (dr[0] || []).map((x) => String(x || "").trim());
    const col = (start) => dh.findIndex((x) => x.startsWith(start));
    const ix = { ticker: col("Ticker"), company: col("Company"), fy: col("Fiscal year"), q: col("Quarter"), target: col("Target"), price: col("Price"), cash: col("Cash paid"), shares: col("Shares issued"), debt: col("Funded by new debt"), gw: col("Goodwill"), bargain: col("Bargain"), source: col("Source"), notes: col("Notes") };
    const numv = (v) => (typeof v === "number" ? v : v === null || v === "" ? null : (isNaN(Number(String(v).replace(/,/g, ""))) ? null : Number(String(v).replace(/,/g, ""))));
    dr.slice(1).forEach((r, n) => {
      if (!r || !r[ix.ticker] || !r[ix.target]) return;
      const o = { ticker: String(r[ix.ticker]).trim(), company: r[ix.company], fy: numv(r[ix.fy]), q: numv(r[ix.q]), target: String(r[ix.target]).trim(), price: numv(r[ix.price]), cash: numv(r[ix.cash]), shares: numv(r[ix.shares]), debt: r[ix.debt], gw: numv(r[ix.gw]), bargain: numv(r[ix.bargain]), source: r[ix.source], notes: r[ix.notes] };
      if (!isNum(o.fy) || !isNum(o.q)) { warnings.push(`Deals row ${n + 2}: fiscal year or quarter missing; skipped.`); return; }
      o.pidx = o.fy * 4 + o.q; deals.push(o);
    });
  }
  return { kind: "capital", fileName, parsedAt: new Date().toISOString(), rows: out, deals, warnings };
}
// ---------- quarter (annualized), identical to the workbook's Calc tab ----------
// tracker (optional): the tracker data, so book value per share is the same figure on every tab.
export function buildCapital(data, tracker) {
  const by = {}; data.rows.forEach((r) => (by[`${r.ticker}|${r.pidx}`] = r));
  const trk = Object.fromEntries((tracker?.companies || []).map((c) => [c.ticker, c])), fy0 = tracker ? Math.min(...tracker.periods.map((p) => p.fy)) : 0;
  const tAt = (t, p, k) => { const v = trk[t]?.m[k]?.[p - fy0 * 4 - 1]; return isNum(v) ? v : null; };
  // Book value per share at a period end: the tracker's figure (as Results Snapshot); equity ÷ shares where it has none.
  const psCalc = (r) => (r && isNum(r.ce) && isNum(r.shares) && r.shares !== 0 ? r.ce / r.shares : null);
  const psEnd = (t, p) => tAt(t, p, "bvps") ?? psCalc(by[`${t}|${p}`]);
  // As an opening or year-earlier figure: the restated balance where the capital workbook has one (London 4Q21, IFRS 17).
  const psBase = (t, p) => trk[t]?.base?.[p - fy0 * 4]?.bvps ?? psEnd(t, p);
  // The company's own published operating ROE for the view (reference only), as beside Operating ROE on Results Snapshot.
  const coCache = {};
  const coRoe = (t, p, per) => {
    if (!tracker) return per === "q" ? by[`${t}|${p}`]?.oroe_rep ?? null : null;
    const rows = (coCache[`${per}|${p}`] ||= compute(tracker, { type: { q: "Quarterly", ttm: "TTM", ytd: "YTD", fy: "Annual" }[per], fy: Math.floor((p - 1) / 4), q: ((p - 1) % 4) + 1 }).rows);
    return rows.find((r) => r.ticker === t)?.oroeCo ?? null;
  };
  // Inputs to operating ROE: the two workbooks round differently (522.55 vs 522.6), so where they agree the tracker's figure is
  // used and the displayed ROE is identical to the last decimal on every tab.
  const same = (t, p, k, v) => { const x = tAt(t, p, k); return isNum(x) && isNum(v) && Math.abs(x - v) <= 0.5 ? x : v; };
  const roePart = (t, r) => ({ qc: r.qc, inc: same(t, r.pidx, "oi", r.opinc), eq: same(t, r.pidx, "bv", r.ce) });
  const roeOpen = (t, p) => { for (const d of [1, 2]) { const r = by[`${t}|${p - d}`]; if (r && isNum(r.ce)) return same(t, p - d, "bv", r.ce); } return null; };
  // Year-over-year book value per share growth, exactly as on Results Snapshot.
  const yoyCache = {};
  const bvpsYoY = (t, p) => {
    if (!tracker || !trk[t]) { const a = psEnd(t, p), b = psBase(t, p - 4); return isNum(a) && isNum(b) && b !== 0 ? a / b - 1 : null; }
    const rows = (yoyCache[p] ||= compute(tracker, { type: "Quarterly", fy: Math.floor((p - 1) / 4), q: ((p - 1) % 4) + 1 }).rows);
    return rows.find((r) => r.ticker === t)?.bvpsGrowth ?? null;
  };
  const tickers = [...new Set(data.rows.map((r) => r.ticker))];
  const names = Object.fromEntries(data.rows.map((r) => [r.ticker, r.company]));
  const periods = [...new Set(data.rows.filter((r) => isNum(r.ce) && isNum(r.qc)).map((r) => r.pidx))].sort((a, b) => a - b);
  const prior = (t, p, k) => { for (const d of [1, 2]) { const r = by[`${t}|${p - d}`]; if (r && r[k] !== null && r[k] !== undefined) return r[k]; } return null; };
  // v5 asset splits for one row (mirror Calc BO and BP): fund assets net of outside investors; core = the rest less non-P&C assets
  const mvOf = (r) => isNum(r.nonpc_nii) && isNum(r.nonpc_ia);
  const fundOf = (r) => (r && isNum(r.mtm_ia) ? r.mtm_ia - (isNum(r.nci_inv) ? N(r.ncieq) : 0) : null);
  const coreOf = (r) => { if (!r || !isNum(r.inv)) return null; const j = r.inv + N(r.cash) + N(r.fh) - (isNum(r.nci_inv) ? N(r.ncieq) : 0); const f = fundOf(r); return j - (mvOf(r) ? r.nonpc_ia : 0) - (isNum(f) ? f : 0); };
  const priorVal = (t, p, fn) => { for (const d of [1, 2]) { const v = fn(by[`${t}|${p - d}`]); if (isNum(v)) return v; } return null; };
  const cache = {};
  function quarter(t, p) {
    const key = `${t}|${p}`; if (key in cache) return cache[key];
    const r = by[key]; if (!r) return (cache[key] = null);
    const has = isNum(r.ce) && isNum(r.qc), ann = has ? 4 / r.qc : null;
    const div = (a, b) => (isNum(a) && isNum(b) && b !== 0 ? a / b : null);
    const ce_open = has ? prior(t, p, "ce") : null;
    const avg_ce = has ? (isNum(ce_open) ? (ce_open + r.ce) / 2 : r.ce) : null;
    const ce_xa = has && isNum(r.aoci) ? r.ce - r.aoci : null;
    const aoci_open = prior(t, p, "aoci");
    const avg_ce_xa = isNum(ce_xa) ? (isNum(ce_open) && isNum(aoci_open) ? (ce_open - aoci_open + ce_xa) / 2 : ce_xa) : null;
    const net = isNum(r.nci_inv);
    const ia = isNum(r.inv) ? r.inv + N(r.cash) + N(r.fh) - (net ? N(r.ncieq) : 0) : null;
    const pinv = prior(t, p, "inv");
    const ia_open = isNum(ia) && isNum(pinv) ? pinv + N(prior(t, p, "cash")) + N(prior(t, p, "fh")) - (net ? N(prior(t, p, "ncieq")) : 0) : null;
    const avg_ia = isNum(ia) ? (isNum(ia_open) ? (ia_open + ia) / 2 : ia) : null;
    const inv_lev = isNum(avg_ia) && isNum(avg_ce) ? div(avg_ia, avg_ce) : null;
    const op_lev = isNum(r.npe) && isNum(ann) ? div(r.npe * ann, avg_ce) : null;
    const wr_lev = isNum(r.npw) && isNum(ann) ? div(r.npw * ann, avg_ce) : null;
    const res_lev = div(r.nlr, r.ce);
    const fin_lev = isNum(r.debt) && isNum(r.ce) ? div(r.debt + N(r.pref), r.debt + N(r.pref) + r.ce) : null;
    const uw_margin = div(r.uwi, r.npe);
    const inv_inc = isNum(r.nii) ? r.nii + N(r.oii) + N(r.ife) - N(r.nci_inv) : null;
    const inv_yield = isNum(inv_inc) && isNum(ann) ? div(inv_inc * ann, avg_ia) : null;
    const c_uw = isNum(uw_margin) && isNum(op_lev) ? uw_margin * op_lev : null;
    const c_inv = isNum(inv_yield) && isNum(inv_lev) ? inv_yield * inv_lev : null;
    const other = N(r.fee) + N(r.fx) - N(r.intx) - N(r.corp) + N(r.opadj) - N(r.nci) + N(r.nci_inv) - N(r.prefdiv);
    const c_oth = has ? div(other * ann, avg_ce) : null;
    const pretax = isNum(c_uw) && isNum(c_inv) ? c_uw + c_inv + N(c_oth) : null;
    const std_oroe = has ? annualizedRoe([roePart(t, r)], roeOpen(t, p), 1, true) : null;   // same function as Results Snapshot (roe.js)
    const c_tax = isNum(std_oroe) && isNum(pretax) ? std_oroe - pretax : null;
    const imp_tax = isNum(c_tax) && isNum(pretax) ? div(-c_tax, pretax) : null;
    const std_oroe_xa = isNum(r.opinc) && isNum(ann) ? div(r.opinc * ann, avg_ce_xa) : null;
    const std_roe = isNum(r.ni) && isNum(ann) ? div(r.ni * ann, avg_ce) : null;
    // v5 splits (Calc BO to CG)
    const mv = mvOf(r), fund = fundOf(r), core = isNum(ia) ? coreOf(r) : null;
    const core_open = isNum(core) ? priorVal(t, p, coreOf) : null, fund_open = isNum(fund) ? priorVal(t, p, fundOf) : null;
    const avg_core = isNum(core) ? (isNum(core_open) ? (core_open + core) / 2 : core) : null;
    const avg_fund = isNum(fund) ? (isNum(fund_open) ? (fund_open + fund) / 2 : fund) : null;
    const core_inc = isNum(inv_inc) ? inv_inc - (mv ? r.nonpc_nii : 0) - (isNum(r.mtm_g) ? r.mtm_g - N(r.nci_inv) : 0) : null;
    const fund_inc = isNum(inv_inc) && isNum(r.mtm_g) ? r.mtm_g - N(r.nci_inv) : null;
    const v5 = splits({ has, ann, avg_ce, c_inv, c_oth, std_roe, std_oroe, core_inc, fund_inc, avg_core, avg_fund,
      nonpc: isNum(r.nonpc_res) || mv ? N(r.nonpc_res) + (mv ? r.nonpc_nii : 0) : null, res: N(r.nonpc_res),
      outside: isNum(r.nci) || isNum(r.nci_inv) ? -(N(r.nci) - N(r.nci_inv)) : null });
    return (cache[key] = { r, has, ann, avg_ce, avg_ce_xa, avg_ia, ia, inv_lev, op_lev, wr_lev, res_lev, fin_lev, uw_margin, inv_yield, c_uw, c_inv, c_oth, pretax, std_oroe, c_tax, imp_tax, std_oroe_xa, std_roe, tce: isNum(r.ce) && isNum(r.gwi) ? r.ce - r.gwi : null, ...v5 });
  }
  // v5 component split; amounts are for the period, annualized by ann = 4 / quarters
  function splits(o) {
    const div = (a, b) => (isNum(a) && isNum(b) && b !== 0 ? a / b : null);
    const A = (v) => (isNum(v) && isNum(o.ann) ? v * o.ann : null);
    const c_core = isNum(o.c_inv) ? div(A(o.core_inc), o.avg_ce) : null;
    const c_fund = isNum(o.c_inv) && isNum(o.fund_inc) ? div(A(o.fund_inc), o.avg_ce) : null;
    const c_nonpc = o.has && isNum(o.nonpc) ? div(A(o.nonpc), o.avg_ce) : null;
    const c_out = o.has && isNum(o.outside) ? div(A(o.outside), o.avg_ce) : null;
    const resPts = div(A(o.res), o.avg_ce);
    const c_corp = isNum(o.c_oth) && isNum(resPts) ? o.c_oth - resPts - N(c_out) : null;
    const core_yield = isNum(o.core_inc) && isNum(o.avg_core) ? div(A(o.core_inc), o.avg_core) : null;
    const core_lev = isNum(o.avg_core) && isNum(o.avg_ce) ? div(o.avg_core, o.avg_ce) : null;
    const fund_ret = isNum(o.fund_inc) && isNum(o.avg_fund) ? div(A(o.fund_inc), o.avg_fund) : null;
    const fund_lev = isNum(o.avg_fund) && isNum(o.avg_ce) ? div(o.avg_fund, o.avg_ce) : null;
    return { c_core, c_fund, c_nonpc, c_out, c_corp, c_nonop: isNum(o.std_roe) && isNum(o.std_oroe) ? o.std_roe - o.std_oroe : null,
      core_yield, core_lev, fund_ret, fund_lev, inv_lev_pc: isNum(core_lev) ? core_lev + N(fund_lev) : null, avg_core: o.avg_core, avg_fund: o.avg_fund };
  }
  // ---------- several periods s..e (TTM, YTD, full year), annualized by 4 / quarters ----------
  const ttm = (t, e) => span(t, e - 3, e);
  const ytd = (t, e) => span(t, Math.floor((e - 1) / 4) * 4 + 1, e);
  function span(t, s, e) {
    const nq = e - s + 1, ann = 4 / nq;
    const win = []; for (let p = s; p <= e; p++) { const r = by[`${t}|${p}`]; if (r && isNum(r.qc) && isNum(r.ce)) win.push(r); }
    if (!win.length || win.reduce((s, r) => s + r.qc, 0) !== nq || win[win.length - 1].pidx !== e) return null;
    const first = win[0], last = win[win.length - 1];
    const ce_open = prior(t, first.pidx, "ce"); if (!isNum(ce_open)) return null;
    const avg_ce = avgOf([ce_open, ...win.map((r) => r.ce)]);   // opening and every period-end, as in roe.js
    const net = isNum(last.nci_inv);
    const ia = (r) => (isNum(r.inv) ? r.inv + N(r.cash) + N(r.fh) - (net ? N(r.ncieq) : 0) : null);
    const pinv = prior(t, first.pidx, "inv");
    const ia_open = isNum(pinv) ? pinv + N(prior(t, first.pidx, "cash")) + N(prior(t, first.pidx, "fh")) - (net ? N(prior(t, first.pidx, "ncieq")) : 0) : null;
    const avg_ia = isNum(ia(last)) && isNum(ia_open) ? avgOf([ia_open, ...win.map(ia)]) : null;
    const sumReq = (k) => (win.every((r) => isNum(r[k])) ? win.reduce((s, r) => s + r[k], 0) : null);
    const sumOpt = (k) => win.reduce((s, r) => s + N(r[k]), 0);
    const npe = sumReq("npe"), npw = sumReq("npw"), uwi = sumReq("uwi"), nii = sumReq("nii"), opinc = sumReq("opinc"), ni = sumReq("ni");
    const div = (a, b) => (isNum(a) && isNum(b) && b !== 0 ? a / b : null);
    const inv_inc = isNum(nii) ? nii + sumOpt("oii") + sumOpt("ife") - sumOpt("nci_inv") : null;
    const other = sumOpt("fee") + sumOpt("fx") - sumOpt("intx") - sumOpt("corp") + sumOpt("opadj") - sumOpt("nci") + sumOpt("nci_inv") - sumOpt("prefdiv");
    const A = (v) => (isNum(v) ? v * ann : null);
    const inv_lev = div(avg_ia, avg_ce), op_lev = div(A(npe), avg_ce), uw_margin = div(uwi, npe), inv_yield = div(A(inv_inc), avg_ia);
    const c_uw = isNum(uw_margin) && isNum(op_lev) ? uw_margin * op_lev : null;
    const c_inv = isNum(inv_yield) && isNum(inv_lev) ? inv_yield * inv_lev : null;
    const c_oth = div(A(other), avg_ce);
    const pretax = isNum(c_uw) && isNum(c_inv) ? c_uw + c_inv + N(c_oth) : null;
    const std_oroe = annualizedRoe(win.map((r) => roePart(t, r)), roeOpen(t, first.pidx), nq);
    const c_tax = isNum(std_oroe) && isNum(pretax) ? std_oroe - pretax : null;
    const aoci_open = prior(t, first.pidx, "aoci");
    const avg_ce_xa = isNum(last.aoci) && isNum(aoci_open) ? avgOf([ce_open - aoci_open, ...win.map((r) => (isNum(r.aoci) ? r.ce - r.aoci : null))]) : null;
    // v5 splits: income summed over the window, assets at the window's end and opening
    const std_roe = div(A(ni), avg_ce);
    const core = coreOf(last), core_open = isNum(core) ? priorVal(t, first.pidx, coreOf) : null;
    const fund = fundOf(last), fund_open = isNum(fund) ? priorVal(t, first.pidx, fundOf) : null;
    const avg_core = isNum(core) && isNum(core_open) ? avgOf([core_open, ...win.map(coreOf)]) : null;
    const avg_fund = isNum(fund) && isNum(fund_open) ? avgOf([fund_open, ...win.map(fundOf)]) : null;
    const mvNii = win.reduce((s, r) => s + (mvOf(r) ? r.nonpc_nii : 0), 0), anyMv = win.some(mvOf);
    const anyFund = win.some((r) => isNum(r.mtm_g)), fundSum = win.reduce((s, r) => s + (isNum(r.mtm_g) ? r.mtm_g - N(r.nci_inv) : 0), 0);
    const anyRes = win.some((r) => isNum(r.nonpc_res)), resSum = sumOpt("nonpc_res");
    const anyOut = win.some((r) => isNum(r.nci) || isNum(r.nci_inv));
    const v5 = splits({ has: true, ann, avg_ce, c_inv, c_oth, std_roe, std_oroe, avg_core, avg_fund,
      core_inc: isNum(inv_inc) ? inv_inc - mvNii - fundSum : null, fund_inc: anyFund && isNum(inv_inc) ? fundSum : null,
      nonpc: anyRes || anyMv ? resSum + mvNii : null, res: resSum, outside: anyOut ? -(sumOpt("nci") - sumOpt("nci_inv")) : null });
    return { ...v5, r: last, has: true, ann, avg_ce, avg_ia, inv_lev, op_lev, wr_lev: div(A(npw), avg_ce), res_lev: div(last.nlr, last.ce),
      fin_lev: isNum(last.debt) ? div(last.debt + N(last.pref), last.debt + N(last.pref) + last.ce) : null,
      uw_margin, inv_yield, c_uw, c_inv, c_oth, pretax, std_oroe, c_tax, imp_tax: isNum(c_tax) && isNum(pretax) ? div(-c_tax, pretax) : null,
      std_oroe_xa: div(A(opinc), avg_ce_xa), std_roe, tce: isNum(last.gwi) ? last.ce - last.gwi : null };
  }
  // ---------- book value build: quarter (discrete, not annualized), identical to Calc ----------
  const bvCache = {};
  function bvq(t, p) {
    const key = `${t}|${p}`; if (key in bvCache) return bvCache[key];
    const r = by[key]; if (!r || !(isNum(r.ce) && isNum(r.qc))) return (bvCache[key] = null);
    const ce_open = prior(t, p, "ce"), aoci_open = prior(t, p, "aoci"), gwi_open = prior(t, p, "gwi"), sh_open = prior(t, p, "shares");
    const dce = isNum(ce_open) ? r.ce - ce_open : null;
    const daoci = isNum(dce) && isNum(r.aoci) && isNum(aoci_open) ? r.aoci - aoci_open : null;
    const oth_amt = isNum(dce) && isNum(r.ni) ? dce - r.ni - N(daoci) + N(r.cdiv) + N(r.buyb) : null;
    const tce = isNum(r.gwi) ? r.ce - r.gwi : null;
    const tce_open = isNum(ce_open) && isNum(gwi_open) ? ce_open - gwi_open : null;
    const openP = isNum(by[`${t}|${p - 1}`]?.ce) ? p - 1 : p - 2;
    const bvps = psEnd(t, p), bvps_open = isNum(ce_open) ? psBase(t, openP) : null;
    // standardized tangible book value per share: the company's book value per share x tangible / common equity (mirrors Calc BB); shares only if no per-share figure
    const tps = (rep, c, tc, s) => (!isNum(tc) ? null : isNum(rep) && isNum(c) && c !== 0 ? (rep * tc) / c : isNum(s) && s !== 0 ? tc / s : null);
    const tbvps = tps(bvps, r.ce, tce, r.shares), tbvps_open = tps(bvps_open, ce_open, tce_open, sh_open);
    return (bvCache[key] = bvOut(r, { ce_open, dce, ni: r.ni, opinc: r.opinc, daoci, cdiv: r.cdiv, buyb: r.buyb, oth_amt, tce, tce_open, dgwi: isNum(tce_open) && isNum(r.gwi) ? r.gwi - gwi_open : null,
      bvps, bvps_open, bvps_calc: psCalc(r), tbvps, tbvps_open, dps: r.dps,
      k_g_rep: r.g_rep, oeq_rep: r.oeq_rep }));
  }
  function bvOut(r, a) {
    const d = (x, y) => (isNum(x) && isNum(y) && y !== 0 ? x / y : null);
    const o = { r, ...a };
    o.b_op = isNum(a.dce) && isNum(a.opinc) ? a.opinc / a.ce_open : null;
    o.b_ni = isNum(a.dce) && isNum(a.ni) ? a.ni / a.ce_open : null;
    o.b_nonop = isNum(o.b_ni) && isNum(o.b_op) ? o.b_ni - o.b_op : null;
    o.b_oci = isNum(a.daoci) ? a.daoci / a.ce_open : null;
    o.b_div = isNum(a.dce) && isNum(a.cdiv) ? -a.cdiv / a.ce_open : null;
    o.b_buy = isNum(a.dce) && isNum(a.buyb) ? -a.buyb / a.ce_open : null;
    o.b_oth = isNum(a.oth_amt) ? a.oth_amt / a.ce_open : null;
    o.b_ce = isNum(a.dce) ? a.dce / a.ce_open : null;
    o.b_gw = isNum(a.dgwi) ? -a.dgwi / a.tce_open : null;
    o.b_tce = isNum(a.tce) && isNum(a.tce_open) ? a.tce / a.tce_open - 1 : null;
    const T = (amt) => (isNum(amt) && isNum(a.tce_open) && isNum(a.dce) ? amt / a.tce_open : null);
    o.t_op = T(a.opinc); o.t_ni = T(a.ni); o.t_nonop = isNum(o.t_ni) && isNum(o.t_op) ? o.t_ni - o.t_op : null; o.t_oci = T(a.daoci);
    o.t_div = isNum(a.cdiv) ? T(-a.cdiv) : null; o.t_buy = isNum(a.buyb) ? T(-a.buyb) : null; o.t_oth = T(a.oth_amt);
    o.g_bvps = d(a.bvps, a.bvps_open) !== null ? a.bvps / a.bvps_open - 1 : null;
    o.g_bvps_div = isNum(a.bvps) && isNum(a.bvps_open) && isNum(a.dps) && a.bvps_open !== 0 ? (a.bvps - a.bvps_open + a.dps) / a.bvps_open : null;
    o.g_tbvps = isNum(a.tbvps) && isNum(a.tbvps_open) && a.tbvps_open !== 0 ? a.tbvps / a.tbvps_open - 1 : null;
    o.g_tbvps_div = isNum(a.tbvps) && isNum(a.tbvps_open) && isNum(a.dps) && a.tbvps_open !== 0 ? (a.tbvps - a.tbvps_open + a.dps) / a.tbvps_open : null;
    o.k_bvps = isNum(a.bvps_calc) && isNum(r.bvps_rep) && r.bvps_rep !== 0 ? a.bvps_calc / r.bvps_rep - 1 : null;
    o.k_tbvps = isNum(a.tbvps) && isNum(r.tbvps_rep) && r.tbvps_rep !== 0 ? a.tbvps / r.tbvps_rep - 1 : null;
    o.k_g = isNum(a.k_g_rep) && isNum(o.g_bvps_div) ? (a.k_g_rep - o.g_bvps_div) * 100 : null;
    o.k_oth = isNum(a.oth_amt) && isNum(a.oeq_rep) ? a.oth_amt - a.oeq_rep : null;
    o.has = isNum(a.dce);
    return o;
  }
  // ---------- book value build over several periods: TTM (four quarters) or cumulative from an opening period ----------
  function bvSpan(t, openP, e) {
    let open = by[`${t}|${openP}`]; if (!open || !isNum(open.ce)) { openP -= 1; open = by[`${t}|${openP}`]; }
    if (!open || !isNum(open.ce)) return null;
    const win = []; for (let p = openP + 1; p <= e; p++) { const r = by[`${t}|${p}`]; if (r && isNum(r.qc) && isNum(r.ce)) win.push(r); }
    if (!win.length || win[win.length - 1].pidx !== e || win.reduce((s, r) => s + r.qc, 0) !== e - openP) return null;
    const last = win[win.length - 1];
    const sumReq = (k) => (win.every((r) => isNum(r[k])) ? win.reduce((s, r) => s + r[k], 0) : null);
    const ni = sumReq("ni"), opinc = sumReq("opinc"), cdiv = sumReq("cdiv"), buyb = sumReq("buyb"), dps = sumReq("dps");
    const dce = last.ce - open.ce;
    const daoci = isNum(last.aoci) && isNum(open.aoci) ? last.aoci - open.aoci : null;
    const oth_amt = isNum(ni) ? dce - ni - N(daoci) + N(cdiv) + N(buyb) : null;
    const tce = isNum(last.gwi) ? last.ce - last.gwi : null, tce_open = isNum(open.gwi) ? open.ce - open.gwi : null;
    const sh = (r) => (isNum(r.shares) && r.shares !== 0 ? r.shares : null);
    const bp = psEnd(t, e), bp0 = psBase(t, openP);
    const tps = (r, tc, b) => (!isNum(tc) ? null : isNum(b) && r.ce ? (b * tc) / r.ce : sh(r) ? tc / sh(r) : null);
    const out = bvOut(last, { ce_open: open.ce, dce, ni, opinc, daoci, cdiv, buyb, oth_amt, tce, tce_open, dgwi: isNum(tce) && isNum(tce_open) ? last.gwi - open.gwi : null,
      bvps: bp, bvps_open: bp0, bvps_calc: psCalc(last),
      tbvps: tps(last, tce, bp), tbvps_open: tps(open, tce_open, bp0), dps, k_g_rep: null, oeq_rep: null });
    out.openP = openP; return out;
  }
  const bvTtm = (t, e) => bvSpan(t, e - 4, e);
  const bvYtd = (t, e) => bvSpan(t, Math.floor((e - 1) / 4) * 4, e);
  const firstP = Math.min(...data.rows.filter((r) => isNum(r.ce)).map((r) => r.pidx));
  const bvCum = (t, e) => bvSpan(t, firstP, e);
  // flags, same rules as the workbook (quarter view)
  function flags(m) {
    if (!m || !m.has || !m.r) return [];
    const r = m.r, f = [], d = (a, b, tol) => isNum(a) && isNum(b) && Math.abs(a - b) > tol;
    if (d(r.npe, r.t_npe, 0.5)) f.push("NPE ≠ tracker");
    if (isNum(r.cr) && isNum(r.t_cr) && Math.abs(r.cr - r.t_cr) * 100 > 0.1) f.push("Combined ratio ≠ tracker");
    if (d(r.ce, r.t_bv, 0.5)) f.push("Equity ≠ tracker");
    if (d(r.ni, r.t_ni, 0.5)) f.push("Net income ≠ tracker");
    if (d(r.opinc, r.t_oi, 0.5)) f.push("Operating income ≠ tracker");
    if (isNum(m.imp_tax) && Math.abs(N(m.pretax)) >= 0.02 && (m.imp_tax < 0 || m.imp_tax > 0.3)) f.push("Tax rate outside 0–30%");
    if (isNum(r.nci_inv) && r.nci_inv > N(r.nci) + 0.05) f.push("NCI investment share > NCI share");
    if (isNum(r.nci_inv) && !isNum(r.ncieq)) f.push("NCI equity missing");
    const b = bvq(r.ticker, r.pidx);
    if (b) {
      if (isNum(b.k_bvps) && Math.abs(b.k_bvps) > 0.01) f.push("Book value per share ≠ reported");
      if (isNum(b.k_tbvps) && Math.abs(b.k_tbvps) > 0.01) f.push("Tangible book value per share ≠ reported");
      if (isNum(b.k_g) && Math.abs(b.k_g) > 1) f.push("BVPS growth plus dividends ≠ reported");
      if (isNum(b.k_oth) && Math.abs(b.k_oth) > Math.max(1, 0.005 * Math.abs(N(b.ce_open)))) f.push("Equity bridge 'other' ≠ equity statement");
      if (isNum(b.b_oth) && !isNum(r.oeq_rep) && isNum(r.cdiv) && Math.abs(b.b_oth) > 0.02) f.push("Equity bridge 'other' > 2% unexplained");
    }
    return f;
  }
  const deals = data.deals || [];
  const hasAcq = deals.length > 0 || data.rows.some((r) => isNum(r.acq_cash) || isNum(r.acq_sh));
  return { tickers, names, periods, psEnd, psBase, psCalc, bvpsYoY, coRoe, quarter, ttm, ytd, flags, by, bvq, bvTtm, bvYtd, bvCum, firstP, deals, hasAcq };
}
