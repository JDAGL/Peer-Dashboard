// Returns tab, DuPont views: (1) leverage boxes (width = leverage, height = margin or yield, area = ROE points) for one
// or two companies against the median, and (2) the DuPont map (margin against leverage, with equal-return curves).
// Presentation only: every figure comes from capital.js, the same as the ROE build table.
import { showTip, hideTip, el, text, niceTicks, scale, legend, quantile } from "./charts.js";
import { COHORTS } from "./reserves_summary.js";

const isNum = (v) => typeof v === "number" && !isNaN(v);
const INK = { primary: "#0b0b0b", secondary: "#52514e", muted: "#898781", grid: "#e1e0d9", axis: "#c3c2b7" };
const COHORT_COLOR = { lc: "#2a78d6", es: "#eb6834", bm: "#1baf7a", ld: "#eda100" };
const COHORT_SHAPE = { lc: "circle", es: "square", bm: "diamond", ld: "triangle" };
const SELF_COLOR = "#272169";
const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
const pct = (v, d = 1) => !isNum(v) ? "–" : (v < 0 ? `(${(Math.abs(v) * 100).toFixed(d)}%)` : `${(v * 100).toFixed(d)}%`);
const pts = (v) => !isNum(v) ? "–" : (v < 0 ? `(${(Math.abs(v) * 100).toFixed(1)})` : (v * 100).toFixed(1));
const x2 = (v) => !isNum(v) ? "–" : `${v.toFixed(2)}x`;
const median = (a) => { const s = a.filter(isNum).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export const CR_SHOCK = 0.05;   // the combined ratio rise used in the sensitivity column and tooltips
export const ENGINES = {
  uw: { label: "Underwriting", rate: "uw_margin", lev: "op_lev", roe: "c_uw", d: 1, color: "#2a78d6", rateName: "margin", title: "Underwriting: margin × leverage",
    x: "Underwriting leverage (annualized net premiums earned ÷ average common equity)", y: "Underwriting margin",
    shock: (m) => [pts(-CR_SHOCK * m.op_lev), "Pre-tax ROE points if the combined ratio rises 5 points"] },
  inv: { label: "Core investment", rate: "core_yield", lev: "core_lev", roe: "c_core", d: 2, color: "#1baf7a", rateName: "yield", title: "Core investment: yield × leverage",
    x: "Core investment leverage (average core invested assets ÷ average common equity)", y: "Core investment yield",
    shock: (m) => [pts(-0.01 * m.core_lev), "Pre-tax ROE points if the yield falls 1 point"] },
};
const has = (r, e) => isNum(r.m[e.rate]) && isNum(r.m[e.lev]) && isNum(r.m[e.roe]);
// Same companies as the medians in the ROE build table, so the two always agree.
const medOf = (peers, e) => ({ rate: median(peers.map((r) => r.m[e.rate])), lev: median(peers.map((r) => r.m[e.lev])) });

// ctx: { rows, peers, nm, viewLab, st, onState, self }
export function renderDupontBoxes(container, ctx) {
  const { rows, peers, nm, viewLab, st, onState, self } = ctx, NONE = "-";
  const card = h("div", "viz-card"); card.id = "dupontBoxes";
  card.append(h("h3", null, `DuPont view: how leverage builds return · ${viewLab}`),
    h("p", "viz-sub", "DuPont analysis splits return on equity (ROE) into what a company earns on each dollar of business (margin or yield) and how much business it carries per dollar of equity (leverage). In each box, width = leverage, height = margin or yield, and area = points of ROE. A wide, short box earns its return through leverage; a tall, narrow one through margin."));
  const list = rows.filter((r) => has(r, ENGINES.uw) || has(r, ENGINES.inv)).sort((a, b) => (b.t === self) - (a.t === self) || nm(a.t).localeCompare(nm(b.t)));
  if (!list.length) { card.append(h("p", "viz-empty", "No companies with DuPont data for this period.")); container.append(card); return; }
  const inList = (t) => list.some((r) => r.t === t);
  const first = (prefs, not) => prefs.find((t) => t !== not && inList(t)) || list.find((r) => r.t !== not)?.t;
  const a = inList(st.dpA) ? st.dpA : first([self, "TRV"]);
  // Opens on Ascot against the median alone; until Ascot has data, on two companies with contrasting models.
  const b = st.dpB === NONE ? null : inList(st.dpB) ? st.dpB : a === self ? null : first(["KNSL"], a);
  ctx.picked = [a, b].filter(Boolean);   // the map outlines these
  const bar = h("div", "trend-head dp-bar");
  const pick = (label, cur, key, none) => { const lab = h("label", null, label), s = h("select"); lab.append(s);
    if (none) { const o = h("option", null, "Median only"); o.value = NONE; if (!cur) o.selected = true; s.append(o); }
    list.forEach((r) => { const o = h("option", null, `${nm(r.t)} (${r.t})`); o.value = r.t; if (r.t === cur) o.selected = true; s.append(o); });
    s.addEventListener("change", () => { st[key] = s.value; onState(); }); bar.append(lab); };
  pick("Company ", a, "dpA"); pick("Compare with ", b, "dpB", true); card.append(bar);

  const medN = Math.max(...Object.values(ENGINES).map((e) => peers.filter((r) => has(r, e)).length));
  const key = h("div", "viz-legend");
  [["dp-key", "Company: underwriting", ENGINES.uw.color], ["dp-key", "Company: core investment", ENGINES.inv.color], ["dp-key med", `Median of ${medN} companies (median margin or yield × median leverage)`]].forEach(([c, l, col]) => {
    const s = h("span", "viz-legend-item"), k = h("span", c); if (col) { k.style.borderColor = col; k.style.background = col + "47"; } s.append(k, h("span", null, l)); key.append(s); });
  card.append(key);

  const picks = [...new Set([a, b].filter(Boolean))].map((t) => list.find((r) => r.t === t));
  const W = Math.max(container.clientWidth || 1100, 760) - 40, half = W / 2, lane = 176, top = 26, plotH = 118, rowH = plotH + 48, H = top + picks.length * rowH;
  const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "DuPont boxes: width is leverage, height is margin or yield, area is points of return on equity" });
  Object.values(ENGINES).forEach((e, ei) => {
    const L = ei * half + 4, med = medOf(peers, e), ok = picks.filter((r) => has(r, e)), hasMed = isNum(med.rate) && isNum(med.lev);
    text(svg, L, 14, e.title, { fill: INK.primary, "font-size": 13, "font-weight": 700 });
    if (!ok.length) { text(svg, L, top + 50, "Not available for this period."); return; }
    // One scale for both companies and the median, so the areas compare.
    const rates = [...ok.map((r) => r.m[e.rate]), ...(hasMed ? [med.rate] : [])], levs = [...ok.map((r) => r.m[e.lev]), ...(hasMed ? [med.lev] : [])];
    const hi = Math.max(0, ...rates), lo = Math.min(0, ...rates), sy = plotH / (hi - lo || 1), sx = (half - lane - 24) / Math.max(...levs);
    picks.forEach((r, i) => {
      const y0 = top + i * rowH + 26 + hi * sy, m = r.m;
      text(svg, L, top + i * rowH + 14, nm(r.t), { fill: INK.primary, "font-weight": 700 });
      if (!has(r, e)) { text(svg, L, y0 - 10, "Not available for this period."); return; }
      const g = el("g", { class: "dp-box" }, svg), box = (rate, lev, at) => el("rect", { x: L, y: rate < 0 ? y0 : y0 - rate * sy, width: Math.max(1, lev * sx), height: Math.max(1, Math.abs(rate) * sy), ...at }, g);
      box(m[e.rate], m[e.lev], { fill: e.color, "fill-opacity": 0.28, stroke: e.color, "stroke-width": 1.5 });
      if (hasMed) box(med.rate, med.lev, { fill: "none", stroke: INK.secondary, "stroke-width": 1.5, "stroke-dasharray": "5 4" });
      el("line", { x1: L, x2: L + half - lane - 24, y1: y0, y2: y0, stroke: INK.muted }, g);
      const lx = L + half - lane - 8, ly = top + i * rowH + 26 + plotH / 2 - 22;
      el("rect", { x: lx, y: ly - 9, width: 12, height: 10, fill: e.color, "fill-opacity": 0.28, stroke: e.color, "stroke-width": 1.5 }, g);
      text(g, lx + 19, ly, `${pts(m[e.roe])} ROE points`, { fill: INK.primary, "font-size": 13, "font-weight": 700, class: "num" });
      text(g, lx + 19, ly + 16, `${pct(m[e.rate], e.d)} × ${x2(m[e.lev])}`, { class: "num" });
      if (hasMed) {
        el("rect", { x: lx, y: ly + 31, width: 12, height: 10, fill: "none", stroke: INK.secondary, "stroke-width": 1.5, "stroke-dasharray": "3 2" }, g);
        text(g, lx + 19, ly + 40, `Median: ${pts(med.rate * med.lev)}`, { fill: INK.primary, class: "num" });
        text(g, lx + 19, ly + 56, `${pct(med.rate, e.d)} × ${x2(med.lev)}`, { class: "num" });
      }
      g.addEventListener("pointermove", (ev) => showTip(ev, tipRows(r, e, med), `${nm(r.t)} · ${e.label}`));
      g.addEventListener("pointerleave", hideTip);
    });
  });
  card.append(svg, h("p", "viz-note", "The boxes cover underwriting and core investment only. Fund gains, non-P&C businesses, noncontrolling interests, corporate and other, and tax are in the build table below, so the two boxes do not add up to operating ROE. The median box multiplies two separate medians, so its area can differ slightly from the median ROE points in the table. A box below the line is a loss."));
  container.append(card);
}

function tipRows(r, e, med) {
  const m = r.m, [v, l] = e.shock(m);
  return [{ value: pct(m[e.rate], e.d), label: `${e.label} ${e.rateName}${isNum(med.rate) ? ` (median ${pct(med.rate, e.d)})` : ""}` }, { value: x2(m[e.lev]), label: `Leverage${isNum(med.lev) ? ` (median ${x2(med.lev)})` : ""}` },
    { value: pts(m[e.roe]), label: "ROE points", color: e.color }, { value: v, label: l }, ...(isNum(m.std_oroe) ? [{ value: pct(m.std_oroe), label: "Operating ROE, all sources" }] : [])];
}

export function renderDupontMap(container, ctx) {
  const { rows, peers, nm, viewLab, st, onState, self, notes } = ctx;
  const ek = st.dpMap === "inv" ? "inv" : "uw", e = ENGINES[ek], card = h("div", "viz-card"); card.id = "dupontMap";
  card.append(h("h3", null, `DuPont map: same return, different models · ${viewLab}`),
    h("p", "viz-sub", `Each marker is a company: further right = more leverage, higher = better ${e.rateName}. Every point on a curve earns the same ROE points, so companies on one curve reach the same return with different mixes. Dashed lines are the medians. Click a company to load it into the boxes at the top.`));
  const tg = h("div", "toggle dp-toggle"); Object.entries(ENGINES).forEach(([k, x]) => { const b = h("button", k === ek ? "on" : "", x.label); b.type = "button"; b.setAttribute("aria-pressed", k === ek); b.addEventListener("click", () => { st.dpMap = k; onState(); }); tg.append(b); });
  card.append(tg);
  const P = rows.filter((r) => has(r, e)).map((r) => ({ ...r, X: r.m[e.lev], Y: r.m[e.rate] }));
  if (P.length < 3) { card.append(h("p", "viz-empty", "Not enough companies with leverage data for this period.")); container.append(card); return; }
  const W = Math.max(container.clientWidth || 1100, 760) - 40, H = 460, L = 60, R = 58, T = 22, B = 46;
  // A company far outside the rest is pinned to the edge with its figure, so it does not flatten everyone else.
  const ys = P.map((p) => p.Y), q1 = quantile(ys, 0.25), q3 = quantile(ys, 0.75), iqr = q3 - q1, inY = ys.filter((v) => v >= q1 - 3 * iqr && v <= q3 + 3 * iqr);
  const xs = P.map((p) => p.X), xpad = (Math.max(...xs) - Math.min(...xs)) * 0.05;
  const xt = niceTicks(Math.max(0, Math.min(...xs) - xpad), Math.max(...xs) + xpad, 7), yt = niceTicks(Math.min(...inY), Math.max(...inY), 6);
  const x0 = xt[0], x1 = xt[xt.length - 1], y0 = yt[0], y1 = yt[yt.length - 1], x = scale(x0, x1, L, W - R), y = scale(y0, y1, H - B, T);
  P.forEach((p) => { p.off = p.Y < y0 ? "↓" : p.Y > y1 ? "↑" : ""; p.cx = x(p.X); p.cy = y(Math.min(y1, Math.max(y0, p.Y))) + (p.off === "↓" ? -8 : p.off === "↑" ? 8 : 0); });
  const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `DuPont map: ${e.label}` });
  const yd = yt[1] - yt[0] < 0.0099 ? 1 : 0;
  xt.forEach((t) => { el("line", { x1: x(t), x2: x(t), y1: T, y2: H - B, stroke: INK.grid }, svg); text(svg, x(t), H - B + 16, `${+t.toFixed(2)}x`, { "text-anchor": "middle", fill: INK.muted, "font-size": 11 }); });
  yt.forEach((t) => { el("line", { x1: L, x2: W - R, y1: y(t), y2: y(t), stroke: Math.abs(t) < 1e-9 ? INK.axis : INK.grid }, svg); text(svg, L - 8, y(t) + 4, pct(Math.abs(t) < 1e-9 ? 0 : t, yd), { "text-anchor": "end", fill: INK.muted, "font-size": 11 }); });
  text(svg, (L + W - R) / 2, H - 6, `${e.x} →`, { "text-anchor": "middle", fill: INK.secondary });
  const yl = text(svg, 14, (T + H - B) / 2, `${e.y} →`, { "text-anchor": "middle", fill: INK.secondary }); yl.setAttribute("transform", `rotate(-90 14 ${(T + H - B) / 2})`);
  // equal-return curves: margin = ROE points ÷ leverage
  const placed = P.map((p) => ({ x: p.cx - 7, y: p.cy - 7, w: 14, h: 14 }));
  const top = Math.max(0, x1 * y1), step = [0.05, 0.1, 0.2, 0.5].find((s) => top / s <= 8) || 1; let lastY = Infinity;
  for (let q = step; q < top - 1e-9; q += step) {
    let d = "", ex, ey; const n = 160;
    for (let i = 0; i <= n; i++) { const v = x0 + ((x1 - x0) * i) / n; if (v <= 0) continue; const w = q / v; if (w > y1 || w < y0) continue; ex = x(v); ey = y(w); d += `${d ? "L" : "M"}${ex.toFixed(1)},${ey.toFixed(1)}`; }
    if (!d) continue;
    el("path", { d, fill: "none", stroke: INK.muted, "stroke-width": 1, "stroke-opacity": 0.7 }, svg);
    if (ex > W - R - 2 && lastY - ey > 11) { text(svg, ex + 5, ey + 4, `${Math.round(q * 100)} pts`, { fill: INK.muted, "font-size": 11 }); lastY = ey; }
  }
  const med = medOf(peers, e), dash = { stroke: INK.secondary, "stroke-width": 1.2, "stroke-dasharray": "4 3" };
  if (isNum(med.lev)) { el("line", { x1: x(med.lev), x2: x(med.lev), y1: T, y2: H - B, ...dash }, svg); text(svg, x(med.lev), T - 7, `Median leverage ${x2(med.lev)}`, { "text-anchor": "middle", "font-size": 11 }); }
  if (isNum(med.rate)) { el("line", { x1: L, x2: W - R, y1: y(med.rate), y2: y(med.rate), ...dash }, svg);
    const s = `Median ${e.rateName} ${pct(med.rate, e.d)}`; text(svg, L + 5, y(med.rate) - 5, s, { "font-size": 11 }); placed.push({ x: L + 5, y: y(med.rate) - 16, w: s.length * 6, h: 13 }); }
  const onPick = new Set(ctx.picked || []);
  [...P].sort((a, b) => (a.t === self) - (b.t === self)).forEach((p) => {
    const c = COHORTS.find((k) => k.tickers.includes(p.t)), isSelf = p.t === self, on = onPick.has(p.t), z = isSelf || on ? 7 : 5.5, cx = p.cx, cy = p.cy;
    const at = { fill: isSelf ? SELF_COLOR : COHORT_COLOR[c?.key] || INK.muted, stroke: on ? INK.primary : "#fff", "stroke-width": 2 }, sh = isSelf ? "circle" : COHORT_SHAPE[c?.key] || "circle";
    if (sh === "circle") el("circle", { cx, cy, r: z, ...at }, svg);
    else if (sh === "square") el("rect", { x: cx - z + 0.5, y: cy - z + 0.5, width: 2 * z - 1, height: 2 * z - 1, ...at }, svg);
    else el("path", { d: sh === "diamond" ? `M${cx},${cy - z - 1}L${cx + z + 1},${cy}L${cx},${cy + z + 1}L${cx - z - 1},${cy}Z` : `M${cx},${cy - z - 1}L${cx + z + 1},${cy + z}L${cx - z - 1},${cy + z}Z`, ...at }, svg);
    const s = p.off ? `${p.t} ${pct(p.Y, e.d)} ${p.off}` : p.t, w = s.length * 7;
    for (const [dx, dy, an] of [[10, 4, "start"], [-10, 4, "end"], [0, -11, "middle"], [0, 20, "middle"], [9, -7, "start"], [9, 15, "start"], [-9, -7, "end"], [-9, 15, "end"]]) {
      const b = { x: an === "start" ? cx + dx : an === "end" ? cx + dx - w : cx - w / 2, y: cy + dy - 10, w, h: 12 };
      if (b.x < L || b.x + b.w > W || b.y + b.h > H - B || placed.some((k) => k.x < b.x + b.w && k.x + k.w > b.x && k.y < b.y + b.h && k.y + k.h > b.y)) continue;
      placed.push(b); text(svg, cx + dx, cy + dy, s, { "text-anchor": an, "font-size": 11, fill: isSelf || on ? INK.primary : INK.secondary, "font-weight": isSelf || on ? 700 : 500 }); break;
    }
  });
  const hit = el("rect", { x: L, y: T, width: W - L - R, height: H - B - T, fill: "transparent" }, svg);
  const near = (ev) => { const b = svg.getBoundingClientRect(), px = (ev.clientX - b.left) * (W / b.width), py = (ev.clientY - b.top) * (H / b.height); let best = null, bd = 22; P.forEach((p) => { const d = Math.hypot(p.cx - px, p.cy - py); if (d < bd) { bd = d; best = p; } }); return best; };
  hit.addEventListener("pointermove", (ev) => { const p = near(ev); hit.style.cursor = p ? "pointer" : ""; if (!p) return hideTip(); showTip(ev, [...tipRows(p, e, med), ...(notes[p.t] ? [{ value: "", label: notes[p.t] }] : [])], nm(p.t)); });
  hit.addEventListener("pointerleave", hideTip);
  hit.addEventListener("click", (ev) => { const p = near(ev); if (!p) return; hideTip(); if (st.dpB === p.t) st.dpB = undefined; st.dpA = p.t; onState(); setTimeout(() => document.getElementById("dupontBoxes")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); });
  card.append(svg);
  legend(card, [...COHORTS.map((c) => ({ label: c.label, color: COHORT_COLOR[c.key], kind: "dp-" + COHORT_SHAPE[c.key] })), { label: "Ascot", color: SELF_COLOR, kind: "dot" }, { label: `Medians (${peers.filter((r) => has(r, e)).length} companies)`, color: INK.secondary }]);
  const off = P.filter((p) => p.off);
  card.append(h("p", "viz-note", (ek === "uw" ? "Top left: return comes from margin. Bottom right: return relies on leverage, so a rise in the combined ratio costs the most. " : "Yields for the IFRS 17 companies are net of insurance finance expense, so they sit lower. ") + "Leverage and margins are the same figures as in the build table; other sources of return, such as fund gains, are left out." + (off.length ? ` Off the scale, shown at the edge: ${off.map((p) => nm(p.t)).join(", ")}.` : "")));
  container.append(card);
}
