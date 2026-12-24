// The one definition of operating ROE, used by every tab (engine.js and capital.js both call it):
//   annualized operating income (after tax, to common) ÷ average common equity (including AOCI).
// Average = opening equity plus every period-end inside the window (a quarter: opening and closing; trailing twelve
// months or a full year of quarters: five points; half-year reporters: three points).
// Published ROEs are shown beside it for reference only, never ranked or averaged: companies define them differently.
const isNum = (v) => typeof v === "number" && !isNaN(v);

// Companies that publish operating income before tax only, so no operating ROE can be shown.
export const PRE_TAX_ONLY = new Set(["MKL"]);

export const avgOf = (vals) => { const v = vals.filter(isNum); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };

// win: reporting periods in the window, oldest first: [{ qc: quarters covered, inc: income, eq: closing equity }].
// open: common equity just before the window. need: quarters the window must cover.
// Blank unless every quarter is covered and has income, and (beyond a single period) opening equity is known.
export function annualizedRoe(win, open, need, single) {
  if (!win.length || win.some((x) => !isNum(x.qc) || !isNum(x.inc) || !isNum(x.eq))) return null;
  const nq = win.reduce((s, x) => s + x.qc, 0);
  if (nq < need || (!single && nq !== need) || (!single && !isNum(open))) return null;
  const eq = avgOf([open, ...win.map((x) => x.eq)]);
  return eq ? (win.reduce((s, x) => s + x.inc, 0) * (4 / nq)) / eq : null;
}

// How each company's published operating ROE differs from ours (from the capital workbook's "Reported ROE definition" column).
export const COMPANY_ROE_BASIS = {
  TRV: "equity excludes unrealized investment gains and losses, and the period's realized gains and losses",
  CB: "equity excludes unrealized investment gains and losses and two related valuation items",
  AIG: "equity excludes unrealized investment gains and losses, deferred tax assets and the Corebridge stake",
  HIG: "equity excludes AOCI; published for twelve-month periods only", CNA: "equity excludes AOCI", AFG: "equity excludes AOCI",
  EG: "equity excludes unrealized gains and losses on bonds", SPNT: "equity excludes AOCI",
  WRB: "beginning-of-year equity", ORI: "beginning-of-year equity", HSX: "opening tangible equity, excluding unrealized bond gains and losses",
  JRVR: "tangible common equity",
};
