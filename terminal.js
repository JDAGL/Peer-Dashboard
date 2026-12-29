// Terminal look: theme switch, command line and the Results Snapshot side panels.
// Presentation only: every figure comes from engine.js, the same as the light view.
import { METRICS, compute, stats } from "./engine.js";
import { el, text, niceTicks } from "./charts.js";

const KEY = "siteLook", root = document.documentElement;
export const isTerm = () => root.classList.contains("term");
export function setTerm(on) {
  root.classList.toggle("term", on);
  try { localStorage.setItem(KEY, on ? "terminal" : "light"); } catch {}
}

const isNum = (v) => typeof v === "number" && !isNaN(v);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const SHORT = { gpwGrowth: "GPW<br>growth", cr: "Comb<br>ratio", crChg: "CR chg<br>pts", lr: "Loss<br>ratio", lrChg: "LR chg<br>pts", catr: "Cat<br>ratio", pydr: "PYD<br>ratio", er: "Exp<br>ratio", erChg: "ER chg<br>pts", ay: "AY CR<br>ex PYD", ayx: "AY CR<br>ex cat", oroe: "Oper<br>ROE", bvpsGrowth: "BVPS<br>growth" };
const LONG = { gpwGrowth: "GPW growth", cr: "Combined ratio", crChg: "Combined ratio change", lr: "Loss ratio", lrChg: "Loss ratio change", catr: "Cat loss ratio", pydr: "PYD ratio", er: "Expense ratio", erChg: "Expense ratio change", ay: "AY combined ex PYD", ayx: "AY combined ex cat", oroe: "Operating ROE", bvpsGrowth: "BVPS growth" };
export const shortName = (n) => String(n).replace(/^The /, "").replace(/ (Capital Holdings|Insurance Group|Holdings|Group|Limited|Companies|Ltd|plc|Corp\.|International)$/, "").replace("American International", "American Intl");

// Change columns: green = better than a year ago, red = worse; a figure that rounds to zero stays neutral.
const CHANGE = new Set(["crChg", "lrChg", "erChg"]), GROWTH = new Set(["gpwGrowth", "bvpsGrowth"]);
export function changeClass(k, v) {
  if (!isNum(v)) return "";
  if (CHANGE.has(k)) return Math.abs(v) < 0.05 ? "" : v < 0 ? "tm-up" : "tm-dn";
  if (GROWTH.has(k)) return Math.abs(v) < 0.0005 ? "" : v > 0 ? "tm-up" : "tm-dn";
  return "";
}

// ---------- Results Snapshot side panels ----------
const cache = new WeakMap(); // quarterly rows and medians per dataset
function quarterly(data, ends, self) {
  if (!cache.has(data)) cache.set(data, new Map());
  const c = cache.get(data);
  return ends.map((e) => { const k = `${e.fy}|${e.q}`; if (!c.has(k)) { const rows = compute(data, { type: "Quarterly", ...e }).rows; c.set(k, { ...e, rows, med: stats(rows, self).median }); } return c.get(k); });
}
export function renderSide(box, o) { // o: {data, ends, shown, st, rk, self, metric, pick, period, fmt, onMetric}
  const m = METRICS.find((x) => x.key === o.metric), me = o.shown.find((r) => r.ticker === o.self);
  const row = (x) => {
    const a = me?.[x.key], b = o.st.median[x.key], g = isNum(a) && isNum(b) ? (a - b) * (x.fmt === "pts" ? 1 : 100) : null, r = o.rk?.[x.key];
    const cls = g === null || Math.abs(g) < 0.05 ? "" : (x.better === "high" ? g > 0 : g < 0) ? "tm-up" : "tm-dn";
    return `<tr data-m="${x.key}" class="${x.key === o.metric ? "pick" : ""}"><td><button type="button">${esc(LONG[x.key])}</button></td><td><b>${o.fmt(a, x.fmt)}</b></td><td>${o.fmt(b, x.fmt)}</td><td class="${cls}">${o.fmt(g, "pts")}</td><td>${r ? `${r.rank}/${r.of}` : "–"}</td></tr>`;
  };
  box.innerHTML = `<div class="tm-panel"><div class="tm-ph">${me ? "Ascot vs median" : "Median"}<span>${esc(o.period)}</span></div>
    <table class="tm-mon"><thead><tr><th>Metric</th><th>Ascot</th><th>Median</th><th>Gap</th><th>Rank</th></tr></thead><tbody>${METRICS.map(row).join("")}</tbody></table></div>
    <div class="tm-panel tm-trend"><div class="tm-ph">${esc(LONG[m.key])} trend<span>Quarterly</span></div><div class="viz-legend"></div><div class="tm-plot"></div></div>`;
  box.onclick = (e) => { const k = e.target.closest("tr")?.dataset.m; if (k) { o.onMetric(k); box.querySelector(`[data-m="${k}"] button`)?.focus({ preventScroll: true }); } };

  const pts = quarterly(o.data, o.ends.slice(-16), o.self), at = (p, t) => { const v = p.rows.find((r) => r.ticker === t)?.[m.key]; return isNum(v) ? v : null; };
  const series = [["Median", "#ffa028", pts.map((p) => p.med[m.key])]];
  if (o.pick) series.push([o.pick, "#f4f4f0", pts.map((p) => at(p, o.pick))]);
  if (me) series.push(["Ascot", "#04acf5", pts.map((p) => at(p, o.self))]);
  box.querySelector(".viz-legend").innerHTML = [...series].reverse().map(([n, c]) => `<span class="viz-legend-item"><span class="viz-key" style="background:${c}"></span>${esc(n)}</span>`).join("");
  const plot = box.querySelector(".tm-plot"), W = plot.clientWidth, H = plot.clientHeight, vals = series.flatMap((s) => s[2]).filter(isNum);
  if (!vals.length || W < 100 || pts.length < 2) return;
  const L = 8, R = 54, T = 8, B = 22; let lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo || 0.01) * 0.1; lo -= pad; hi += pad;
  const x = (i) => L + (W - L - R) * i / (pts.length - 1), y = (v) => T + (H - T - B) * (hi - v) / (hi - lo);
  const svg = el("svg", { width: W, height: H, role: "img", "aria-label": `${LONG[m.key]} by quarter: Ascot, ${o.pick || ""} and the median` }); plot.append(svg);
  niceTicks(lo, hi, 5).filter((t) => t >= lo && t <= hi).forEach((t) => { el("line", { x1: L, x2: W - R, y1: y(t), y2: y(t), stroke: "#2a2a2f", "stroke-dasharray": "1 3" }, svg); text(svg, W - R + 6, y(t) + 4, o.fmt(Math.abs(t) < 1e-9 ? 0 : t, m.fmt), { fill: "#8f8f96", "font-size": 11 }); });
  pts.forEach((p, i) => { if (p.q !== 1) return; el("line", { x1: x(i), x2: x(i), y1: T, y2: H - B, stroke: "#2a2a2f" }, svg); if (x(i) < W - R - 24) text(svg, x(i) + 3, H - 6, String(p.fy), { fill: "#8f8f96", "font-size": 11 }); });
  series.forEach(([n, c, v]) => {
    const d = v.map((a, i) => (isNum(a) ? [x(i), y(a)] : null)).filter(Boolean); if (!d.length) return;
    el("path", { d: d.map((a, i) => `${i ? "L" : "M"}${a[0]},${a[1]}`).join(""), fill: "none", stroke: c, "stroke-width": n === "Ascot" ? 2.5 : 1.5 }, svg);
    const e = d[d.length - 1]; el("rect", { x: e[0] - 3, y: e[1] - 3, width: 6, height: 6, fill: c }, svg);
  });
}

// ---------- Command line ----------
const METRIC_CMD = { GPW: "gpwGrowth", GROWTH: "gpwGrowth", CR: "cr", LR: "lr", CAT: "catr", PYD: "pydr", ER: "er", AY: "ay", AYX: "ayx", ROE: "oroe", BVPS: "bvpsGrowth" };
const VIEW_CMD = { Q: "Quarterly", QTR: "Quarterly", QUARTERLY: "Quarterly", YTD: "YTD", TTM: "TTM", FY: "Annual", ANNUAL: "Annual" };
export function runCommand(raw, api) { // returns the message to show
  const c = raw.trim().toUpperCase(); if (!c) return "";
  if (c === "HELP" || c === "?") return `Tickers (CB) · ${Object.keys(METRIC_CMD).filter((k) => k !== "GROWTH").join(" ")} · Q YTD TTM FY · 1–${api.tabs().length} for tabs · HOME · LIGHT`;
  if (c === "LIGHT") { api.light(); return ""; }
  if (/^\d{1,2}$/.test(c)) return api.tabs()[c - 1] ? api.showTab(+c - 1) : `No tab ${c}`;
  if (VIEW_CMD[c]) return api.view(VIEW_CMD[c]);
  if (api.hasCompany(c)) return api.company(c);
  if (METRIC_CMD[c]) return api.metric(METRIC_CMD[c], LONG[METRIC_CMD[c]]);
  return `"${raw.trim()}" not recognised. Type HELP`;
}
