// Footnotes for Summary table cells where a figure crosses a basis change the
// workbook cannot fix, or where a reported full year differs from the sum of its quarters.
import { window as viewWindow } from "./engine.js";

const YOY = ["gpwGrowth", "crChg", "lrChg", "erChg"];
const pIdx = (data, n) => data.periods[n - 1]; // n = 1-based period number
const isNum = (v) => typeof v === "number" && !isNaN(v);
const f1 = (v) => (v < 0 ? "−" : "") + Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 });

// Fixed notes.
export const NOTE_TEXT = {
  hgFund: "Hamilton: operating income includes the results of its Two Sigma fund, market gains and losses included. The Returns tab shows them separately under Fund gains.",
  asicFund: "Ategrity: operating income includes gains and losses on its consolidated fund. The Returns tab shows them separately under Fund gains.",
  mklRoe: "Markel: no operating ROE, because Markel publishes operating income before tax only.",
  ldRoe: "Beazley, Lancashire and Conduit: no operating ROE, because they publish no after-tax operating income. Hiscox starts in 2024.",
  mkl: "Markel: 2024 onward is the recast Markel Insurance segment (adds run-off lines, excludes State National's auto collateral protection product; gross premiums exclude Nephila fronting). Markel published no recast 2023 quarters, so year-over-year comparisons that reach back to 2023 quarters cross a basis change of about 3% of premiums. Full year 2023 is recast, so Annual 2024 vs 2023 is like-for-like (Annual 2023 vs 2022 is not).",
  lre: "Lancashire 2023: prior-year development and catastrophe losses are as reported, including reinstatement premiums and expense provisions; 2024 onward exclude them. No restated 2023 figures were published.",
};

// Full-year vs sum-of-quarters gaps that come from re-estimates of earlier-quarter events (keep both as reported).
const REESTIMATE = [
  { t: "WRB", key: "cat", label: "catastrophe losses", years: [2020] },
  { t: "RNR", key: "cat", label: "catastrophe losses", years: [2022, 2023, 2025] },
];
// Full-year figure published on a slightly different total than the quarters (cause not stated by the company).
const AS_PUBLISHED = [
  { t: "RLI", key: "pyd", label: "prior-year development", years: [2020, 2021] },
];
const RATIO_OF = { cat: "catr", pyd: "pydr" };

// Basis of a Markel figure: quarters to Q4 2023 are the old consolidated basis; FY 2023 YTD and 2024+ are recast.
function mklMixed(data, c, view, start, end) {
  const ytdView = view.type === "YTD" || view.type === "Annual";
  const basesOf = (s, e) => {
    const out = new Set();
    if (e < 1) return out;
    const p = pIdx(data, e);
    if (ytdView && isNum(c.ytd?.gpw?.[e - 1])) { out.add(p.fy > 2023 || (p.fy === 2023 && p.q === 4) ? "new" : "old"); return out; }
    for (let n = Math.max(1, s); n <= e; n++) out.add(pIdx(data, n).fy >= 2024 ? "new" : "old");
    return out;
  };
  const all = new Set([...basesOf(start, end), ...basesOf(start - 4, end - 4)]);
  return all.size > 1;
}

// Returns { notes: {id: text}, cells: {ticker: {metricKey: [id, ...]}} } for the view on screen.
export function viewNotes(data, view) {
  const { start, end } = viewWindow(data, view);
  const notes = {}, cells = {};
  const add = (t, keys, id, text) => { notes[id] = text; cells[t] = cells[t] || {}; for (const k of keys) (cells[t][k] = cells[t][k] || []).push(id); };
  const yearsIn = new Set(); for (let n = Math.max(1, start); n <= end; n++) yearsIn.add(pIdx(data, n).fy);
  const ytdView = view.type === "YTD" || view.type === "Annual";

  for (const c of data.companies) {
    if (c.ticker === "MKL") add("MKL", ["oroe"], "mklRoe", NOTE_TEXT.mklRoe);
    if (c.ticker === "HG" && isNum(c.m.oi?.[end - 1])) add("HG", ["oroe"], "hgFund", NOTE_TEXT.hgFund);
    if (c.ticker === "ASIC" && isNum(c.m.oi?.[end - 1])) add("ASIC", ["oroe"], "asicFund", NOTE_TEXT.asicFund);
    if (["BEZ", "LRE", "CRE"].includes(c.ticker)) add(c.ticker, ["oroe"], "ldRoe", NOTE_TEXT.ldRoe);
    if (c.ticker === "MKL" && mklMixed(data, c, view, start, end)) add("MKL", YOY, "mkl", NOTE_TEXT.mkl);
    if (c.ticker === "LRE" && yearsIn.has(2023)) add("LRE", ["pydr", "catr", "ay", "ayx"], "lre", NOTE_TEXT.lre);

    if (!ytdView || end < 1) continue;
    const pe = pIdx(data, end);
    for (const [list, kind] of [[REESTIMATE, "re"], [AS_PUBLISHED, "pub"]]) {
      for (const r of list) {
        if (r.t !== c.ticker || !r.years.includes(pe.fy)) continue;
        const ytd = c.ytd?.[r.key]?.[end - 1];
        const qs = []; for (let n = Math.max(1, start); n <= end; n++) qs.push(c.m[r.key]?.[n - 1]);
        if (!isNum(ytd) || !qs.length || !qs.every(isNum)) continue;
        const sum = qs.reduce((s, v) => s + v, 0), gap = ytd - sum;
        if (Math.abs(gap) < 0.5) continue;
        const per = view.type === "Annual" || pe.q === 4 ? "Full year" : `Year to date (${pe.q * 3} months)`;
        const id = `${kind}-${c.ticker}-${r.key}`;
        const text = kind === "re"
          ? `${c.name}: ${per} ${pe.fy} ${r.label} of ${f1(ytd)}m include ${f1(gap)}m of re-estimates of earlier-quarter events; the quarters as reported sum to ${f1(sum)}m.`
          : `${c.name}: ${per} ${pe.fy} ${r.label} of ${f1(ytd)}m as published by the company; the quarters as reported sum to ${f1(sum)}m.`;
        add(c.ticker, [RATIO_OF[r.key]], id, text);
      }
    }
  }
  return { notes, cells };
}
