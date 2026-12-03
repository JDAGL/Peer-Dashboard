// Capital & ROE decomposition: reads the Inputs tab of PC_Peer_Capital_ROE_vN.xlsx and
// reproduces the workbook's Calc tab (quarter, annualized) plus a trailing-twelve-month view.

const HEAD = {"Ticker": "ticker", "Company": "company", "Fiscal year": "fy", "Quarter": "q", "Period index": "pidx", "Basis": "basis", "Quarters covered": "qc", "Period reported as": "asof", "Total shareholders' equity": "te", "Preferred equity": "pref", "Common shareholders' equity": "ce", "AOCI attributable to common": "aoci", "Goodwill and intangible assets": "gwi", "Total debt": "debt", "Total investments": "inv", "Cash and cash equivalents": "cash", "Funds held (asset)": "fh", "Net loss reserves": "nlr", "Net premiums written": "npw", "Net premiums earned": "npe", "Underwriting income": "uwi", "Underwriting income source": "uwsrc", "Combined ratio (reported)": "cr", "Net investment income": "nii", "Other investment-related income": "oii", "Insurance finance expense (IFRS 17)": "ife", "Fee and other income": "fee", "Interest expense": "intx", "Corporate and other expenses": "corp", "Foreign exchange gains (losses)": "fx", "Operating income adjustments (pre-tax)": "opadj", "Noncontrolling interests' share of operating income": "nci", "Income tax expense (total)": "tax", "Operating income (reported, after tax, to common)": "opinc", "Net income to common": "ni", "Preferred dividends": "prefdiv", "Reported ROE": "roe_rep", "Reported operating ROE": "oroe_rep", "Reported ROE definition": "roe_def", "Tracker NPE": "t_npe", "Tracker combined ratio": "t_cr", "Tracker book value (common equity)": "t_bv", "Tracker net income to common": "t_ni", "Tracker operating income": "t_oi", "Source document and page": "source", "Notes": "notes", "Noncontrolling interests (equity)": "ncieq", "Noncontrolling interests' share of investment result": "nci_inv"};
const OPTIONAL = new Set(["ncieq", "nci_inv"]);
const TEXT = new Set(["ticker", "company", "basis", "asof", "uwsrc", "roe_def", "source", "notes"]);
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
  return { kind: "capital", fileName, parsedAt: new Date().toISOString(), rows: out, warnings };
}

// ---------- quarter (annualized), identical to the workbook's Calc tab ----------
export function buildCapital(data) {
  const by = {}; data.rows.forEach((r) => (by[`${r.ticker}|${r.pidx}`] = r));
  const tickers = [...new Set(data.rows.map((r) => r.ticker))];
  const names = Object.fromEntries(data.rows.map((r) => [r.ticker, r.company]));
  const periods = [...new Set(data.rows.filter((r) => isNum(r.ce) && isNum(r.qc)).map((r) => r.pidx))].sort((a, b) => a - b);
  const prior = (t, p, k) => { for (const d of [1, 2]) { const r = by[`${t}|${p - d}`]; if (r && r[k] !== null && r[k] !== undefined) return r[k]; } return null; };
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
    const std_oroe = isNum(r.opinc) && isNum(ann) ? div(r.opinc * ann, avg_ce) : null;
    const c_tax = isNum(std_oroe) && isNum(pretax) ? std_oroe - pretax : null;
    const imp_tax = isNum(c_tax) && isNum(pretax) ? div(-c_tax, pretax) : null;
    const std_oroe_xa = isNum(r.opinc) && isNum(ann) ? div(r.opinc * ann, avg_ce_xa) : null;
    const std_roe = isNum(r.ni) && isNum(ann) ? div(r.ni * ann, avg_ce) : null;
    const br_oroe = isNum(r.oroe_rep) && isNum(std_oroe) ? r.oroe_rep - std_oroe : null;
    return (cache[key] = { r, has, ann, avg_ce, avg_ce_xa, avg_ia, ia, inv_lev, op_lev, wr_lev, res_lev, fin_lev, uw_margin, inv_yield, c_uw, c_inv, c_oth, pretax, std_oroe, c_tax, imp_tax, std_oroe_xa, std_roe, br_oroe, tce: isNum(r.ce) && isNum(r.gwi) ? r.ce - r.gwi : null });
  }

  // ---------- trailing twelve months ending at period e ----------
  function ttm(t, e) {
    const win = []; for (let p = e - 3; p <= e; p++) { const r = by[`${t}|${p}`]; if (r && isNum(r.qc) && isNum(r.ce)) win.push(r); }
    if (win.reduce((s, r) => s + r.qc, 0) !== 4 || win[win.length - 1].pidx !== e) return null;
    const first = win[0], last = win[win.length - 1];
    const ce_open = prior(t, first.pidx, "ce"); if (!isNum(ce_open)) return null;
    const avg_ce = (ce_open + last.ce) / 2;
    const net = isNum(last.nci_inv);
    const ia = (r) => (isNum(r.inv) ? r.inv + N(r.cash) + N(r.fh) - (net ? N(r.ncieq) : 0) : null);
    const pinv = prior(t, first.pidx, "inv");
    const ia_open = isNum(pinv) ? pinv + N(prior(t, first.pidx, "cash")) + N(prior(t, first.pidx, "fh")) - (net ? N(prior(t, first.pidx, "ncieq")) : 0) : null;
    const avg_ia = isNum(ia(last)) && isNum(ia_open) ? (ia_open + ia(last)) / 2 : null;
    const sumReq = (k) => (win.every((r) => isNum(r[k])) ? win.reduce((s, r) => s + r[k], 0) : null);
    const sumOpt = (k) => win.reduce((s, r) => s + N(r[k]), 0);
    const npe = sumReq("npe"), npw = sumReq("npw"), uwi = sumReq("uwi"), nii = sumReq("nii"), opinc = sumReq("opinc"), ni = sumReq("ni");
    const div = (a, b) => (isNum(a) && isNum(b) && b !== 0 ? a / b : null);
    const inv_inc = isNum(nii) ? nii + sumOpt("oii") + sumOpt("ife") - sumOpt("nci_inv") : null;
    const other = sumOpt("fee") + sumOpt("fx") - sumOpt("intx") - sumOpt("corp") + sumOpt("opadj") - sumOpt("nci") + sumOpt("nci_inv") - sumOpt("prefdiv");
    const inv_lev = div(avg_ia, avg_ce), op_lev = div(npe, avg_ce), uw_margin = div(uwi, npe), inv_yield = div(inv_inc, avg_ia);
    const c_uw = isNum(uw_margin) && isNum(op_lev) ? uw_margin * op_lev : null;
    const c_inv = isNum(inv_yield) && isNum(inv_lev) ? inv_yield * inv_lev : null;
    const c_oth = div(other, avg_ce);
    const pretax = isNum(c_uw) && isNum(c_inv) ? c_uw + c_inv + N(c_oth) : null;
    const std_oroe = div(opinc, avg_ce);
    const c_tax = isNum(std_oroe) && isNum(pretax) ? std_oroe - pretax : null;
    const aoci_open = prior(t, first.pidx, "aoci");
    const avg_ce_xa = isNum(last.aoci) && isNum(aoci_open) ? (ce_open - aoci_open + last.ce - last.aoci) / 2 : null;
    return { r: last, has: true, avg_ce, avg_ia, inv_lev, op_lev, wr_lev: div(npw, avg_ce), res_lev: div(last.nlr, last.ce),
      fin_lev: isNum(last.debt) ? div(last.debt + N(last.pref), last.debt + N(last.pref) + last.ce) : null,
      uw_margin, inv_yield, c_uw, c_inv, c_oth, pretax, std_oroe, c_tax, imp_tax: isNum(c_tax) && isNum(pretax) ? div(-c_tax, pretax) : null,
      std_oroe_xa: div(opinc, avg_ce_xa), std_roe: div(ni, avg_ce), br_oroe: null, tce: isNum(last.gwi) ? last.ce - last.gwi : null };
  }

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
    if (isNum(m.br_oroe) && Math.abs(m.br_oroe) > 0.02) f.push("Operating ROE bridge > 2 pts");
    if (isNum(r.nci_inv) && r.nci_inv > N(r.nci) + 0.05) f.push("NCI investment share > NCI share");
    if (isNum(r.nci_inv) && !isNum(r.ncieq)) f.push("NCI equity missing");
    return f;
  }
  return { tickers, names, periods, quarter, ttm, flags, by };
}
