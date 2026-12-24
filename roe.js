// The one definition of operating ROE, used by every tab (engine.js and capital.js both call it):
//   annualized operating income (after tax, to common) ÷ average common equity (including AOCI).
// Average = opening equity plus every period-end inside the window (a quarter: opening and closing; trailing twelve
// months or a full year of quarters: five points; half-year reporters: three points).
// Published ROEs are never used: companies define them differently (tangible equity, excluding AOCI, opening equity).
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
