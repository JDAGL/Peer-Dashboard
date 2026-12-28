// Investment Accounting tab: portfolio mix, accounting classification, and financial statement impact.
// Latest balance sheet only. Reads the Holdings and Accounting tabs of the investment accounting workbook.
// Names and wording from the workbook are inserted with textContent only.
import { showTip, hideTip, el, text, legend } from "./charts.js";
import { COHORTS } from "./reserves_summary.js";

export const HOLDINGS = [
  { k: "Bonds", color: "#2a78d6" }, { k: "Equities", color: "#eb6834" }, { k: "Funds and other", color: "#1baf7a" },
  { k: "Loans and real estate", color: "#eda100", dark: true }, { k: "Short-term", color: "#898781" },
];
export const MOVES = [
  { k: "AOCI", label: "AOCI", color: "#6250d6" },
  { k: "Net income", label: "Net income", color: "#e87ba4", dark: true },
  { k: "Not shown", label: "Carried at cost", color: "#2f9c9c" },
  { k: "Little price risk", label: "Short-term", color: "#898781" },
];
export const TREATMENTS = ["Available for sale", "Held to maturity", "Fair value through net income", "Fair value or equity method", "At cost", "Short-term"];
const SELF = "ASCOT", INK = { primary: "#0b0b0b", secondary: "#52514e", muted: "#898781", grid: "#e1e0d9", axis: "#c3c2b7" };
const isNum = (v) => typeof v === "number" && !isNaN(v);
const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined && txt !== null) e.textContent = txt; return e; };
const pct = (v) => !isNum(v) ? "–" : v > 0 && v < 0.005 ? "<1%" : `${Math.round(v * 100)}%`;
const usd = (v) => !isNum(v) ? "–" : v >= 1000 ? `$${(v / 1000).toFixed(1)}bn` : v >= 10 ? `$${Math.round(v)}m` : `$${v.toFixed(1)}m`;
const median = (a) => { const s = a.filter(isNum).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const dateTxt = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} ${y}`; };

// ---------- Workbook ----------
export const isInvestmentWorkbook = (wb) => wb.SheetNames.includes("Holdings") && wb.SheetNames.includes("Accounting");
export function parseInvestmentWorkbook(XLSX, wb, fileName = "") {
  const read = (n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { defval: null, raw: true });
  const str = (v) => (v === null || v === undefined ? "" : String(v).trim()), warnings = [], rows = [], names = {};
  const iso = (v) => { if (v instanceof Date) return new Date(v.getTime() + 43200000).toISOString().slice(0, 10); if (!isNum(v)) return str(v); return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10); };
  read("Holdings").forEach((r, i) => {
    const t = str(r["Ticker"]).toUpperCase(); if (!t) return;
    const x = { t, asOf: iso(r["As of"]), hold: str(r["Holding"]), line: str(r["Line in the filing"]), acc: str(r["Accounting"]), v: r["$ millions"], move: str(r["Price moves go to"]), src: str(r["Source document"]), pg: str(r["PDF page"]), note: str(r["Note"]) }, at = `Holdings row ${i + 2} (${t})`;
    const bad = !isNum(x.v) ? "no $ figure" : x.v < 0 ? "negative figure" : !/^\d{4}-\d\d-\d\d$/.test(x.asOf) ? `date not recognised: ${x.asOf}`
      : !HOLDINGS.some((k) => k.k === x.hold) ? `unknown Holding "${x.hold}"` : !TREATMENTS.includes(x.acc) ? `unknown Accounting "${x.acc}"` : !MOVES.some((k) => k.k === x.move) ? `unknown Price moves go to "${x.move}"` : "";
    if (bad) { warnings.push(`${at}: ${bad}; row skipped`); return; }
    if (!x.src) warnings.push(`${at}: no source document`);
    names[t] = str(r["Company"]) || t; rows.push(x);
  });
  const words = {};
  read("Accounting").forEach((r) => { const t = str(r["Ticker"]).toUpperCase(); if (t) words[t] = { bonds: str(r["Bonds"]), eq: str(r["Equities"]), other: str(r["Funds, loans, real estate and other"]), st: str(r["Short-term"]), note: str(r["Note"]), src: str(r["Source"]) }; });
  if (!rows.length) throw new Error("no usable rows in the Holdings tab");
  Object.keys(names).forEach((t) => { if (!words[t]) warnings.push(`${t}: no wording in the Accounting tab`); });
  return { kind: "investments", fileName, parsedAt: new Date().toISOString(), rows, names, words, warnings };
}

// ---------- Calculations ----------
export function buildInvestments(data) {
  const by = {};
  data.rows.forEach((r) => (by[r.t] ||= []).push(r));
  return Object.entries(by).map(([t, all]) => {
    const asOf = all.map((r) => r.asOf).sort().at(-1), rows = all.filter((r) => r.asOf === asOf), sum = (f) => rows.filter(f).reduce((a, r) => a + r.v, 0), total = sum(() => true);
    const share = (f) => total ? sum(f) / total : null, bonds = sum((r) => r.hold === "Bonds"), ofBonds = (a) => bonds ? sum((r) => r.hold === "Bonds" && r.acc === a) / bonds : null;
    return { t, name: data.names[t] || t, asOf, rows, total, w: data.words[t] || {},
      hold: Object.fromEntries(HOLDINGS.map((k) => [k.k, share((r) => r.hold === k.k)])), move: Object.fromEntries(MOVES.map((k) => [k.k, share((r) => r.move === k.k)])),
      afs: ofBonds("Available for sale"), htm: ofBonds("Held to maturity"), fvni: ofBonds("Fair value through net income") };
  });
}
export const SORTS = {
  aoci: ["Highest share in AOCI", (a, b) => b.move["AOCI"] - a.move["AOCI"]], ni: ["Highest share in net income", (a, b) => b.move["Net income"] - a.move["Net income"]],
  bonds: ["Lowest share in bonds", (a, b) => a.hold["Bonds"] - b.hold["Bonds"]], size: ["Largest portfolio", (a, b) => b.total - a.total], name: ["Company name", (a, b) => a.name.localeCompare(b.name)],
};

// ---------- Page ----------
export function renderInvestments(container, data, st, onState) {
  container.replaceChildren();
  const all = buildInvestments(data), coh = COHORTS.find((c) => c.key === st.cohort), self = all.find((c) => c.t === SELF);
  const list = all.filter((c) => c.t !== SELF && (!coh || coh.tickers.includes(c.t))).sort((a, b) => (SORTS[st.sort] || SORTS.aoci)[1](a, b) || a.name.localeCompare(b.name));
  if (!list.length) { container.append(h("p", "viz-empty", "No companies in this cohort.")); return; }
  const shown = self ? [self, ...list] : list, cur = shown.find((c) => c.t === st.company) || self || [...list].sort(SORTS.size[1])[0];
  const pick = (t, scroll) => { st.company = t; onState(scroll); };
  overview(container, shown, list, cur, pick, coh);
  detail(container, cur, shown, pick);
  wording(container, shown, cur, pick);
}

function overview(container, shown, list, cur, pick, coh) {
  const card = h("div", "viz-card"), med = (f) => median(list.map(f));
  card.append(h("h3", null, "Portfolio mix and financial statement impact"));
  const allNi = list.filter((c) => c.move["AOCI"] === 0).map((c) => c.name);
  card.append(h("p", "viz-sub", `The median company${coh ? ` in ${coh.label}` : ""} holds ${pct(med((c) => c.hold["Bonds"]))} of its portfolio in bonds. Changes in value are recorded in accumulated other comprehensive income (AOCI), outside net income, on ${pct(med((c) => c.move["AOCI"]))} of the portfolio, and in net income on ${pct(med((c) => c.move["Net income"]))}.${allNi.length ? ` ${allNi.length === list.length ? "None of these companies use" : `${allNi.length} of ${list.length} don't use`} AOCI for investments${allNi.length <= 8 ? `: ${allNi.join(", ")}` : ""}.` : ""}`));
  card.append(h("p", "viz-sub", "Both bars show the whole portfolio, excluding cash. Select a company to trace it below."));
  const W = 1160, X0 = 196, BW = 412, X1 = X0 + BW + 36, RH = 24, TOP = 26, H = TOP + shown.length * RH + 6;
  const leg = h("div", "inv-legends"), a = h("div"), b = h("div"); leg.append(a, b); card.append(leg);
  a.append(h("strong", null, "Portfolio mix")); legend(a, HOLDINGS.map((k) => ({ label: k.k, color: k.color, kind: "rect" })));
  b.append(h("strong", null, "Financial statement impact")); legend(b, MOVES.map((k) => ({ label: k.label, color: k.color, kind: "rect" })));
  const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "group", "aria-label": "Portfolio mix and accounting by company" });
  text(svg, X0, 14, "Portfolio mix", { "font-size": 12 }); text(svg, X1, 14, "Financial statement impact", { "font-size": 12 }); text(svg, W - 4, 14, "Investments", { "font-size": 12, "text-anchor": "end" });
  shown.forEach((c, i) => {
    const y = TOP + i * RH, on = c.t === cur.t;
    const g = el("g", { class: "viz-hit", tabindex: 0, role: "button", "aria-pressed": on, "aria-label": `${c.name}: ${HOLDINGS.map((k) => `${k.k} ${pct(c.hold[k.k])}`).join(", ")}. Changes in value recorded in: ${MOVES.map((k) => `${k.label} ${pct(c.move[k.k])}`).join(", ")}` }, svg);
    g.style.cursor = "pointer";
    el("rect", { x: 0, y, width: W, height: RH, fill: on ? "#e8f3fc" : "transparent" }, g);
    text(g, 6, y + 16, c.name, { fill: INK.primary, "font-size": 12.5, "font-weight": on || c.t === SELF ? 700 : 400 });
    const bar = (x0, keys, val) => { let x = x0; keys.forEach((k) => { const v = val[k.k]; if (!v) return; const w = v * BW; el("rect", { x, y: y + 4, width: Math.max(0.6, w - 1), height: RH - 8, fill: k.color }, g); if (w >= 32) text(g, x + (w - 1) / 2, y + 16.5, pct(v), { fill: k.dark ? "#111111" : "#ffffff", "font-size": 11, "text-anchor": "middle", "pointer-events": "none" }); x += w; }); };
    bar(X0, HOLDINGS, c.hold); bar(X1, MOVES, c.move);
    text(g, W - 4, y + 16, usd(c.total), { fill: INK.primary, "font-size": 12, "text-anchor": "end" });
    const tip = (e) => showTip(e, [...HOLDINGS.map((k) => ({ color: k.color, value: pct(c.hold[k.k]), label: k.k })), ...MOVES.map((k) => ({ color: k.color, value: pct(c.move[k.k]), label: `impact: ${k.label}` }))], `${c.name} · ${dateTxt(c.asOf)}`);
    g.addEventListener("mousemove", tip); g.addEventListener("mouseleave", hideTip);
    g.addEventListener("click", () => { hideTip(); pick(c.t, true); }); g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(c.t, true); } });
  });
  card.append(svg);
  const dates = [...new Set(shown.map((c) => c.asOf))].sort(), late = dates.at(-1), old = shown.filter((c) => c.asOf !== late);
  card.append(h("p", "viz-note", `Balance sheets at ${dateTxt(late)}${old.length ? `, except ${old.map((c) => `${c.name} (${dateTxt(c.asOf)})`).join(", ")}` : ""}.`));
  card.append(h("p", "viz-note", "Holdings carried at cost show no change in value, apart from impairments and credit losses. Short-term investments are shown separately, whatever their accounting."));
  // figures
  const d = h("details", "viz-table"); d.append(h("summary", null, "Show the figures, including how bonds are classified"));
  const wrap = h("div", "tablewrap"), tb = h("table"), th = h("thead"), g1 = h("tr"), g2 = h("tr"), body = h("tbody"), foot = h("tfoot");
  [["", 2], ["Portfolio mix", HOLDINGS.length], ["Financial statement impact", MOVES.length], ["Bonds only, by classification", 3]].forEach(([l, n]) => { const c = h("th", "grp", l); c.colSpan = n; g1.append(c); });
  ["Company", "Investments ($m)", ...HOLDINGS.map((k) => k.k), "AOCI", "Net income", "Carried at cost", "Short-term", "Available for sale", "Held to maturity", "Through net income"].forEach((l) => g2.append(h("th", null, l)));
  th.append(g1, g2);
  const vals = (c) => [...HOLDINGS.map((k) => c.hold[k.k]), ...MOVES.map((k) => c.move[k.k]), c.afs, c.htm, c.fvni];
  shown.forEach((c) => { const r = h("tr", c.t === SELF ? "self" : null); r.append(h("td", null, c.name), h("td", null, Math.round(c.total).toLocaleString("en-US"))); vals(c).forEach((v) => r.append(h("td", null, pct(v)))); body.append(r); });
  const m = h("tr"); m.append(h("td", null, `Median (${list.length} companies)`), h("td", null, Math.round(med((c) => c.total)).toLocaleString("en-US"))); vals(list[0]).forEach((_, i) => m.append(h("td", null, pct(med((c) => vals(c)[i]))))); foot.append(m);
  tb.append(th, body, foot); wrap.append(tb); d.append(wrap, h("p", "viz-note", "Medians are taken column by column, so they do not add to 100%.")); card.append(d);
  container.append(card);
}

function detail(container, c, shown, pick) {
  const card = h("div", "viz-card"); card.id = "invDetail";
  card.append(h("h3", null, `Accounting by holding · ${c.name}`));
  const bar = h("div", "dp-pick"), lab = h("label", null, "Company "), sel = h("select");
  [...shown].sort((a, b) => a.name.localeCompare(b.name)).forEach((x) => { const o = h("option", null, x.name); o.value = x.t; o.selected = x.t === c.t; sel.append(o); });
  sel.addEventListener("change", () => pick(sel.value, false)); lab.append(sel);
  bar.append(lab, h("p", "viz-sub", `${usd(c.total)} of investments at ${dateTxt(c.asOf)}. Band width is the size of the holding.`)); card.append(bar);

  const W = 1160, H = 330, TOP = 30, NW = 12, X = [210, 560, 900], GAP = 24;
  const cols = [HOLDINGS.map((k) => k.k), TREATMENTS, MOVES.map((k) => k.k)], key = ["hold", "acc", "move"], node = [{}, {}, {}];
  const used = cols.map((ks, i) => ks.filter((k) => c.rows.some((r) => r[key[i]] === k && r.v > 0))), most = Math.max(...used.map((u) => u.length)), sc = (H - TOP - 20 - GAP * (most - 1)) / c.total;
  used.forEach((ks, i) => { let y = TOP + (H - TOP - 20 - c.total * sc - GAP * (ks.length - 1)) / 2; ks.forEach((k) => { const v = c.rows.filter((r) => r[key[i]] === k).reduce((a, r) => a + r.v, 0); node[i][k] = { y, h: Math.max(2, v * sc), v, l: y, r: y }; y += v * sc + GAP; }); });
  const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${c.name}: ${c.rows.map((r) => `${r.hold}, ${r.acc}, ${r.move}, ${usd(r.v)}`).join("; ")}` });
  text(svg, X[0] + NW, 14, "Portfolio mix", { "text-anchor": "end" }); text(svg, X[1], 14, "Accounting classification"); text(svg, X[2], 14, "Financial statement impact");
  const color = (k) => HOLDINGS.find((x) => x.k === k).color;
  const band = (i, a, b, v, hold) => { const A = node[i][a], B = node[i + 1][b], w = Math.max(1, v * sc), x0 = X[i] + NW, x1 = X[i + 1], mx = (x0 + x1) / 2, y0 = A.r, y1 = B.l; A.r += v * sc; B.l += v * sc;
    const p = el("path", { d: `M${x0},${y0}C${mx},${y0} ${mx},${y1} ${x1},${y1}L${x1},${y1 + w}C${mx},${y1 + w} ${mx},${y0 + w} ${x0},${y0 + w}Z`, fill: color(hold), "fill-opacity": 0.42 }, svg);
    p.addEventListener("mousemove", (e) => showTip(e, [{ color: color(hold), value: usd(v), label: `${pct(v / c.total)} of investments` }], i ? `${hold} (${a}) → ${MOVES.find((m) => m.k === b).label}` : `${hold} → ${b}`)); p.addEventListener("mouseleave", hideTip); };
  const group = (f) => { const m = new Map(); c.rows.forEach((r) => { if (r.v > 0) { const k = f(r); m.set(k, (m.get(k) || 0) + r.v); } }); return m; };
  const g = group((r) => [r.hold, r.acc, r.move].join("|")), keys = [...g.keys()].map((k) => k.split("|")), ix = (i, k) => cols[i].indexOf(k);
  keys.sort((a, b) => ix(0, a[0]) - ix(0, b[0]) || ix(1, a[1]) - ix(1, b[1])).forEach((k) => band(0, k[0], k[1], g.get(k.join("|")), k[0]));
  keys.sort((a, b) => ix(1, a[1]) - ix(1, b[1]) || ix(0, a[0]) - ix(0, b[0])).forEach((k) => band(1, k[1], k[2], g.get(k.join("|")), k[0]));
  used.forEach((ks, i) => ks.forEach((k) => { const n = node[i][k], mid = n.y + n.h / 2 + 4;
    el("rect", { x: X[i], y: n.y, width: NW, height: n.h, fill: i === 0 ? color(k) : i === 2 ? MOVES.find((m) => m.k === k).color : "#898781" }, svg);
    const t = `${pct(n.v / c.total)} · ${usd(n.v)}`;
    if (i === 0) { const e = text(svg, X[0] - 8, mid, `${k}  `, { "text-anchor": "end", fill: INK.primary }); const s = el("tspan", { fill: INK.muted }, e); s.textContent = t; }
    else { const M = MOVES.find((m) => m.k === k), e = text(svg, X[i] + NW + 8, mid, i === 2 ? `${M.label}  ` : k, { fill: INK.primary, "font-weight": i === 2 ? 700 : 400 }); if (i === 2) { const s = el("tspan", { fill: INK.muted, "font-weight": 400 }, e); s.textContent = t; } } }));
  card.append(svg);

  const w = c.w, dl = h("div", "inv-words");
  [["Bonds", w.bonds], ["Equities", w.eq], ["Funds, loans, real estate and other", w.other], ["Short-term", w.st]].forEach(([l, v]) => { const b = h("div"); b.append(h("strong", null, l), h("p", null, v || "–")); dl.append(b); });
  card.append(dl); if (w.note) card.append(h("p", "viz-note", `Note: ${w.note}`));
  const d = h("details", "viz-table"); d.append(h("summary", null, "Show each line and its source"));
  const wrap = h("div", "tablewrap"), tb = h("table", "inv-lines"), th = h("thead"), tr = h("tr"), body = h("tbody"); ["Line in the filing", "$m", "Holding", "Accounting", "Changes in value recorded in", "Source"].forEach((l) => tr.append(h("th", null, l))); th.append(tr);
  c.rows.forEach((r) => { const x = h("tr"); [r.line + (r.note ? ` (${r.note.replace(/\.$/, "")})` : ""), r.v.toLocaleString("en-US", { maximumFractionDigits: 1 }), r.hold, r.acc, MOVES.find((m) => m.k === r.move).label, `${r.src.replace(/\.pdf$/i, "")}, p${r.pg}`].forEach((v) => x.append(h("td", null, v))); body.append(x); });
  tb.append(th, body); wrap.append(tb); d.append(wrap); card.append(d);
  if (w.src) card.append(h("p", "viz-note", `Accounting treatment from: ${w.src.replace(/\.pdf/gi, "")}. Page numbers are PDF pages.`));
  container.append(card);
}

function wording(container, shown, cur, pick) {
  const card = h("div", "viz-card"); card.append(h("h3", null, "Accounting policies by company"), h("p", "viz-sub", "Summarised from the filings. Select a company to trace it above."));
  const wrap = h("div", "tablewrap"), tb = h("table", "inv-table"), th = h("thead"), tr = h("tr"), body = h("tbody");
  ["Company", "Bonds", "Equities", "Funds, loans, real estate and other", "Short-term"].forEach((l) => tr.append(h("th", null, l))); th.append(tr);
  shown.forEach((c) => { const r = h("tr", c.t === SELF ? "self" : null), n = h("td"), b = h("button", "inv-link", c.name); b.type = "button"; b.addEventListener("click", () => pick(c.t, true)); n.append(b); r.append(n); [c.w.bonds, c.w.eq, c.w.other, c.w.st].forEach((v) => r.append(h("td", null, v || "–"))); body.append(r); });
  tb.append(th, body); wrap.append(tb); card.append(wrap);
  const box = h("div", "viz-note defs"); [["AOCI", "accumulated other comprehensive income, part of equity. Changes stay outside net income until a bond is sold or has a credit loss. OCI is the movement in the period."], ["Available for sale", "bonds held at fair value, with changes recognized in AOCI (US accounting rules)."], ["Fair value through net income", "changes are recognized in earnings as they occur. Under international rules (IFRS) this is FVTPL, fair value through profit or loss. Equities always work this way under US rules."], ["Equity method", "the company books its share of a fund's results, often a quarter late."], ["NAV", "net asset value, the fund's own valuation."], ["CLO", "collateralized loan obligation."]].forEach(([k, v]) => { const p = h("p"); p.append(h("strong", null, k), document.createTextNode(`: ${v}`)); box.append(p); });
  card.append(box); container.append(card);
}
