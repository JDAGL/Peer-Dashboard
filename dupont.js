// Returns tab, DuPont views: (1) every company as two rectangles (width = leverage, height = margin or yield,
// area = ROE points), grouped by how much of the return comes from leverage, and (2) the DuPont map (margin against leverage, with equal-return curves).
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
    shock: (m) => [pts(-CR_SHOCK * m.op_lev), "ROE points lost if the combined ratio worsens by 5 points (before tax)"] },
  inv: { label: "Core investment", rate: "core_yield", lev: "core_lev", roe: "c_core", d: 2, color: "#1baf7a", rateName: "yield", title: "Core investment: yield × leverage",
    x: "Core investment leverage (average core invested assets ÷ average common equity)", y: "Core investment yield",
    shock: (m) => [pts(-0.01 * m.core_lev), "ROE points lost if the yield falls by 1 point (before tax)"] },
};
const has = (r, e) => isNum(r.m[e.rate]) && isNum(r.m[e.lev]) && isNum(r.m[e.roe]);
// Same companies as the medians in the ROE build table, so the two always agree.
const medOf = (peers, e) => ({ rate: median(peers.map((r) => r.m[e.rate])), lev: median(peers.map((r) => r.m[e.lev])) });

// Leverage's share of a company's underwriting + core investment return. "On its own" is what margin and yield would earn at
// 1.0x ($1 of premium and $1 of invested assets per $1 of equity); everything beyond the first dollar is credited to leverage.
export function leverageSplit(m) {
  if (!Object.values(ENGINES).every((e) => has({ m }, e))) return null;
  const own = m.uw_margin + m.core_yield, total = m.c_uw + m.c_core, lev = total - own;
  return { own, lev, total, share: total > 0 ? lev / total : null };
}
const shareTxt = (x) => x.share === null ? "n/m" : x.share > 1 ? "Over 100%" : pct(x.share, 0);
const GROUPS = [
  { l: "Mostly leverage: over half of the return", q: (x) => x.share !== null && x.share > 0.5 },
  { l: "A mix: 20% to 50% from leverage", q: (x) => x.share !== null && x.share <= 0.5 && x.share >= 0.2 },
  { l: "Mostly margin: under 20% from leverage", q: (x) => x.share !== null && x.share < 0.2 },
  { l: "Loss on underwriting and investment combined: share not meaningful (n/m)", q: (x) => x.share === null },
];
const LOSS = "#b3261e";

// ctx: { rows, peers, nm, viewLab, st, onState, self }
export function renderDupontShapes(container, ctx) {
  const { rows, peers, nm, viewLab, st, onState, self } = ctx, E = Object.values(ENGINES);
  const card = h("div", "viz-card"); card.id = "dupontShapes";
  card.append(h("h3", null, `DuPont view: margin and leverage · ${viewLab}`),
    h("p", "viz-sub", "Each company is two rectangles: width = leverage (dollars of premium or investments per $1 of equity), height = margin or yield, area = points of return on equity (ROE). A tall, narrow shape earns its return through margin; a long, flat one through leverage. Under each shape: underwriting leverage, then investment leverage. The percentage is the share of the return that comes from leverage."));
  const list = rows.map((r) => ({ r, x: leverageSplit(r.m) })).filter((d) => d.x).sort((a, b) => (b.x.share ?? -9) - (a.x.share ?? -9) || b.x.total - a.x.total);
  if (!list.length) { card.append(h("p", "viz-empty", "No companies with both underwriting and investment data for this period.")); container.append(card); return; }
  const find = (t) => list.find((d) => d.r.t === t), cur = find(st.dpA) || find(self) || find("TRV") || list[0];
  ctx.picked = [cur.r.t];   // the map outlines it
  legend(card, [{ label: "Underwriting", color: ENGINES.uw.color, kind: "rect" }, { label: "Core investment", color: ENGINES.inv.color, kind: "rect" }, { label: "Lighter = beyond the first $1 (leverage)", color: "#89878166", kind: "rect" }, ...(list.some((d) => E.some((e) => d.r.m[e.rate] < 0)) ? [{ label: "Loss", color: LOSS, kind: "rect" }] : [])]);

  // One scale for every company in the view. A margin far outside the rest is cut off and named in the note.
  const rates = list.flatMap((d) => E.map((e) => d.r.m[e.rate])), uw = list.map((d) => d.r.m.uw_margin), q1 = quantile(uw, 0.25), q3 = quantile(uw, 0.75), cap = 3 * (q3 - q1);
  const hi = Math.max(0.05, Math.min(Math.max(...rates), Math.max(q3 + cap, 0.1))), lo = Math.min(0, Math.max(Math.min(...rates), Math.min(q1 - cap, -0.05)));
  const cut = (v) => Math.max(lo, Math.min(hi, v)), maxLev = Math.max(...list.map((d) => d.r.m.op_lev + d.r.m.core_lev));
  const shape = (g, m, x, y0, u, hh, gap, min = 0) => E.map((e) => {
    const l = m[e.lev], v = m[e.rate], H = Math.max(1, Math.abs(cut(v)) * hh), y = v < 0 ? y0 : y0 - H, fill = v < 0 ? LOSS : e.color, a = x;
    el("rect", { x: a, y, width: Math.max(1, Math.min(1, l) * u), height: H, fill }, g);
    if (l > 1) el("rect", { x: a + u, y, width: (l - 1) * u, height: H, fill, "fill-opacity": 0.4 }, g);
    x += Math.max(l * u, min) + gap; return { x: a, w: l * u, top: v < 0 ? y0 : y, bot: v < 0 ? y + H : y0 };
  });
  const W = Math.max(container.clientWidth || 1100, 760) - 40;

  // selected company, enlarged: chosen from the list, or by clicking a shape below or a marker on the map
  {
    const bar = h("div", "trend-head dp-pick"), lab = h("label", null, "Company "), sel = h("select"); sel.id = "dpCompany";
    [...list].sort((a, b) => (b.r.t === self) - (a.r.t === self) || nm(a.r.t).localeCompare(nm(b.r.t))).forEach((d) => { const o = h("option", null, `${nm(d.r.t)} (${d.r.t})`); o.value = d.r.t; if (d === cur) o.selected = true; sel.append(o); });
    sel.addEventListener("change", () => { st.dpA = sel.value; onState(); document.getElementById("dpCompany")?.focus({ preventScroll: true }); });
    lab.append(sel); bar.append(lab, h("span", "viz-sub", "or click any company below")); card.append(bar);
    // Text sits at each rectangle's left edge, so the gap allows for the longest line. On a narrow page the table goes underneath.
    const { r, x: sp } = cur, m = r.m, stack = W < 1080, side = stack ? 0 : 300, L = 100, gap = 112, tx = 285, room = W - side - L - gap - 20;
    const u = Math.min(...list.map(({ r: { m: k } }) => Math.min(room / (k.op_lev + k.core_lev), (room - tx) / Math.max(k.op_lev, k.core_lev)))), hh = 150 / (hi - lo), y0 = 84 + hi * hh, base = y0 - lo * hh, H0 = base + 104, H = H0 + (stack ? 175 : 0);
    const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${nm(r.t)}: ${pts(sp.total)} ROE points, ${shareTxt(sp)} from leverage` });
    text(svg, 0, 18, nm(r.t), { fill: INK.primary, "font-size": 16, "font-weight": 700 });
    const B = shape(svg, m, L, y0, u, hh, gap, tx);
    E.forEach((e, i) => { const b = B[i], yb = base + 14, bold = { fill: INK.primary, "font-size": 13, "font-weight": 700, class: "num" }, v = m[e.rate], lv = m[e.lev], fill = v < 0 ? LOSS : e.color, my = (b.top + b.bot) / 2;
      text(svg, b.x, b.top - 27, e.label, { fill: INK.primary, "font-size": 14, "font-weight": 700 });
      text(svg, b.x, b.top - 9, `${pct(v, e.d)} × ${x2(lv)} = ${pts(m[e.roe])} points of ROE`, bold);
      text(svg, b.x - 8, my - 8, pct(v, e.d), { ...bold, "text-anchor": "end" });
      [i ? "investment" : "underwriting", e.rateName].forEach((l, j) => text(svg, b.x - 8, my + 6 + j * 13, l, { "text-anchor": "end", "font-size": 11 }));
      el("line", { x1: b.x, x2: b.x + b.w, y1: yb, y2: yb, stroke: INK.muted }, svg); [b.x, b.x + b.w].forEach((q) => el("line", { x1: q, x2: q, y1: yb - 4, y2: yb + 4, stroke: INK.muted }, svg));
      text(svg, b.x, yb + 20, `${x2(lv)} leverage`, bold);
      text(svg, b.x, yb + 37, `$${lv.toFixed(2)} of ${i ? "investments" : "premium"} per $1 of equity`, { class: "num" });
      [[1, `${lv < 1 ? "At 1.0x leverage" : "First $1"}: ${pts(v)} points`], [0.4, `${lv < 1 ? "Effect of leverage below 1.0x" : "Leverage"}: ${pts(m[e.roe] - v)} points`]].forEach(([o, l], j) => { const y = yb + 58 + j * 18;
        if (lv >= 1) el("rect", { x: b.x, y: y - 9, width: 10, height: 10, fill, "fill-opacity": o }, svg);
        text(svg, b.x + (lv >= 1 ? 16 : 0), y, l, { class: "num" }); });
    });
    B.forEach((b) => el("line", { x1: b.x, x2: b.x + b.w, y1: y0, y2: y0, stroke: INK.muted }, svg));
    const X = stack ? L : W - side + 20, R = stack ? L + 300 : W - 4, T0 = stack ? H0 + 18 : 18; let y = T0 + 30;
    text(svg, X, T0, "Where the return comes from", { fill: INK.primary, "font-weight": 700 }); text(svg, R, T0, "ROE points", { "text-anchor": "end", fill: INK.muted, "font-size": 11 });
    [["Underwriting margin", m.uw_margin], [`Underwriting leverage (${x2(m.op_lev)})`, m.c_uw - m.uw_margin], ["Core investment yield", m.core_yield], [`Core investment leverage (${x2(m.core_lev)})`, m.c_core - m.core_yield]].forEach(([l, v]) => { text(svg, X, y, l); text(svg, R, y, pts(v), { "text-anchor": "end", class: "num", fill: INK.primary }); y += 21; });
    el("line", { x1: X, x2: R, y1: y - 13, y2: y - 13, stroke: INK.axis }, svg); y += 5;
    text(svg, X, y, "Total", { fill: INK.primary, "font-weight": 700 }); text(svg, R, y, pts(sp.total), { "text-anchor": "end", class: "num", fill: INK.primary, "font-weight": 700 });
    text(svg, X, y + 24, "Share from leverage", { fill: INK.primary, "font-weight": 700 }); text(svg, R, y + 24, shareTxt(sp), { "text-anchor": "end", class: "num", fill: INK.primary, "font-size": 15, "font-weight": 700 });
    card.append(svg);
  }

  // every company, grouped by leverage's share
  const cols = Math.max(5, Math.floor(W / 148)), tw = W / cols, u = (tw - 18) / maxLev, hh = 62 / Math.max(hi, 0.1);
  let y = 0; const svg = el("svg", { width: W, role: "group", "aria-label": "All companies on one scale, grouped by the share of return from leverage" });
  GROUPS.forEach((G) => {
    const L = list.filter((d) => G.q(d.x)); if (!L.length) return;
    const up = Math.max(...L.flatMap((d) => E.map((e) => Math.max(0, cut(d.r.m[e.rate]))))) * hh + 10, dn = Math.max(...L.flatMap((d) => E.map((e) => Math.max(0, -cut(d.r.m[e.rate]))))) * hh, rh = up + dn + 49;
    el("line", { x1: 0, x2: W, y1: y + 6, y2: y + 6, stroke: INK.grid }, svg); text(svg, 0, y + 25, G.l, { fill: INK.primary, "font-weight": 700 }); y += 32;
    L.forEach((d, i) => {
      const { r } = d, x = (i % cols) * tw, yy = y + Math.floor(i / cols) * rh, b = yy + up, on = d === cur, me = r.t === self;
      const g = el("g", { class: "viz-hit", tabindex: 0, role: "button", "aria-pressed": on, "aria-label": `${nm(r.t)}: ${pts(d.x.total)} ROE points, ${shareTxt(d.x)} from leverage` }, svg); g.style.cursor = "pointer";
      el("rect", { x, y: yy, width: tw - 4, height: rh - 3, class: "dp-tile", fill: me ? "#e8f3fc" : "transparent", stroke: on ? INK.primary : "transparent", "stroke-width": 1.2 }, g);
      const B = shape(g, r.m, x + 5, b, u, hh, 4); el("line", { x1: x + 5, x2: x + tw - 9, y1: b, y2: b, stroke: INK.axis }, g);
      text(g, x + 5, b + dn + 14, x2(r.m.op_lev), { class: "num", "font-size": 11 }); text(g, Math.max(B[1].x, x + 43), b + dn + 14, x2(r.m.core_lev), { class: "num", "font-size": 11 });
      text(g, x + 5, b + dn + 33, r.t, { fill: INK.primary, "font-weight": 700 }); text(g, x + tw - 9, b + dn + 33, shareTxt(d.x), { "text-anchor": "end", class: "num" });
      const go = () => { hideTip(); st.dpA = r.t; onState(); };
      g.addEventListener("pointermove", (ev) => showTip(ev, [{ value: shareTxt(d.x), label: "Share of return from leverage" }, { value: pts(d.x.total), label: "ROE points, underwriting + core investment" },
        ...E.map((e) => ({ value: `${pct(r.m[e.rate], e.d)} × ${x2(r.m[e.lev])}`, label: `${e.label}: ${e.rateName} × leverage = ${pts(r.m[e.roe])}`, color: e.color })), ...(isNum(r.m.std_oroe) ? [{ value: pct(r.m.std_oroe), label: "Operating ROE, all sources" }] : [])], nm(r.t)));
      g.addEventListener("pointerleave", hideTip); g.addEventListener("click", go);
      g.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); go(); } });
    });
    y += Math.ceil(L.length / cols) * rh + 4;
  });
  svg.setAttribute("height", y); svg.setAttribute("viewBox", `0 0 ${W} ${y}`); card.append(svg);
  const off = list.filter((d) => E.some((e) => cut(d.r.m[e.rate]) !== d.r.m[e.rate])), miss = rows.filter((r) => !leverageSplit(r.m));
  card.append(h("p", "viz-note", "Share from leverage: margin and yield are what the company would earn at 1.0x, meaning $1 of premium and $1 of investments per $1 of equity. Everything beyond the first dollar is credited to leverage. Below 1.0x, underwriting leverage reduces the return, so a share can be negative. The 20% and 50% cut-offs are ours."),
    h("p", "viz-note", "The shapes cover underwriting and core investment, before fund gains, non-P&C businesses, noncontrolling interests, corporate costs and tax, so the total is higher or lower than operating ROE. The full build is in the table below." + (off.length ? ` Height cut off, far outside the rest: ${off.map((d) => nm(d.r.t)).join(", ")}.` : "") + (miss.length ? ` Not shown, data incomplete: ${miss.map((r) => nm(r.t)).join(", ")}.` : "")));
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
    h("p", "viz-sub", `Each marker is a company: further right = more leverage, higher = better ${e.rateName}. Every point on a curve earns the same ROE points, so companies on one curve reach the same return with different mixes. Dashed lines are the medians. Click a company to enlarge it at the top of the tab.`));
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
  hit.addEventListener("click", (ev) => { const p = near(ev); if (!p) return; hideTip(); st.dpA = p.t; onState(); setTimeout(() => document.getElementById("dupontShapes")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); });
  card.append(svg);
  legend(card, [...COHORTS.map((c) => ({ label: c.label, color: COHORT_COLOR[c.key], kind: "dp-" + COHORT_SHAPE[c.key] })), { label: "Ascot", color: SELF_COLOR, kind: "dot" }, { label: `Medians (${peers.filter((r) => has(r, e)).length} companies)`, color: INK.secondary }]);
  const off = P.filter((p) => p.off);
  card.append(h("p", "viz-note", (ek === "uw" ? "Top left: return comes from margin. Bottom right: return relies on leverage, so a rise in the combined ratio costs the most. " : "Yields for the IFRS 17 companies are net of insurance finance expense, so they sit lower. ") + "Leverage and margins are the same figures as in the build table; other sources of return, such as fund gains, are left out." + (off.length ? ` Off the scale, shown at the edge: ${off.map((p) => nm(p.t)).join(", ")}.` : "")));
  container.append(card);
}
