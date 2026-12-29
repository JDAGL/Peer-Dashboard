// Market Map tab: companies, lines of business, business models and geography as one connected map.
// Reads the library file made from the research notes. Text from the file is inserted with textContent only.
const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined && txt !== null) e.textContent = txt; return e; };
const btn = (cls, txt, fn) => { const b = h("button", cls, txt); b.type = "button"; if (fn) b.addEventListener("click", fn); return b; };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + "s"}`;
const usd = (v) => `$${v.toLocaleString("en-US", { maximumFractionDigits: 1 })}M`;
const chg = (v) => (typeof v === "number" ? `${v > 0 ? "+" : ""}${v.toFixed(1)}%` : "–");
const id = (k, n) => `${k}:${n}`, nameOf = (i) => i.slice(2), kindOf = (i) => i[0];

const KIND = { f: "Company", l: "Line of business", m: "Business model", p: "Geography", d: "Distribution" };
const LAYERS = [["entry", "Lines of business"], ["model", "Business models"], ["risk", "Risk location"], ["written", "Place of writing"], ["trait", "Distribution and market"], ["rival", "Named competitors"]];
const kindName = (n) => (n.k === "d" && n.view === "mkt" ? "Market" : KIND[n.k]);
const CUTS = [["mkt", "Market"], ["type", "Type"], ["size", "Customer size"], ["tail", "Tail"], ["dist", "Distribution"]];
// Distribution and market labels on each company line, grouped so each can be opened like a line of business.
const TRAITS = [
  { n: "Wholesale", view: "dist", vals: ["wholesale brokers"], named: ["independent brokers", /RSG|Ryan|Am[Ww][Ii][Nn][Ss]|CRC/, /produced about (\d+)% of/], by: "wholesale brokers", re: /wholesale/i, one: "Business reaching the insurer through wholesale brokers, who place hard-to-place risks for retail agents and brokers." },
  { n: "Retail", view: "dist", vals: ["retail agents", "retail brokers", "independent agents"], by: "retail agents and brokers", re: /retail|independent agent|independent agencies/i, one: "Business reaching the insurer from agents and brokers who deal with the customer directly. Includes independent agents." },
  { n: "Managing general agents and programs", view: "dist", vals: ["managing general agents", "managing general agents and other delegated underwriters", "delegated underwriters", "program administrators", "agents with binding authority", "general agents"], by: "managing general agents and program administrators", re: /managing general|program (administrator|manager)|underwriting partner|delegated/i, pub: "Programs and delegated underwriting", one: "Business written by outside firms with authority to underwrite for the insurer." },
  { n: "London brokers", view: "dist", vals: ["London brokers"], by: "London brokers", re: /London|Lloyd/, one: "Business placed by brokers in the London market." },
  { n: "Reinsurance brokers", view: "dist", vals: ["reinsurance brokers"], by: "reinsurance brokers", re: /[Rr]einsurance/, one: "Reinsurance placed by brokers acting for insurers." },
  { n: "Direct and digital", view: "dist", vals: ["direct", "digital partners", "affinity groups"], by: "direct sales, digital partners and affinity groups", re: /\bdirect\b|digital|affinity|employee agents/i, one: "Business sold straight to the customer, or through digital partners and affinity groups." },
  { n: "Partner insurers", view: "dist", vals: ["partner insurers", "partner companies"], by: "partner insurers", re: /partner insurer|partner compan/i, one: "Business that starts with another insurer." },
  { n: "E&S", view: "mkt", vals: ["E&S"], by: "the excess and surplus market", one: "Excess and surplus market: US risks the standard market declines, written with free choice of price and terms." },
  { n: "Admitted", view: "mkt", vals: ["admitted"], by: "the admitted market", one: "Standard US market: insurers licensed by each state, with regulated prices and forms." },
];
const TRAIT = Object.fromEntries(TRAITS.map((t) => [t.n, t]));
// Companies with a label, and limits on the share of premium. lo: lines carrying nothing else. hi: everything except lines known to lack the label.
export function traitFirms(d, n) {
  const t = TRAIT[n], by = new Map(); if (!t) return by; const has = (e, v) => e[t.view].some((x) => v.includes(x)), real = (e) => e[t.view].filter((x) => !/^not /.test(x)), sum = (a) => a.reduce((s, e) => s + e.share.v, 0);
  Object.keys(d.firms).forEach((f) => { const es = d.entries.filter((e) => e.f === f), dist = t.named ? d.firms[f].md.match(/## Distribution\n([\s\S]*?)(?=\n## |$)/)?.[1] || "" : "", big = t.named && es.some((e) => has(e, [t.named[0]])) && t.named[1].test(dist) ? +(dist.match(t.named[2])?.[1] || 0) : 0, mine = es.filter((e) => has(e, big ? [...t.vals, t.named[0]] : t.vals)), unsure = false; if (!mine.length) return;
    const known = es.filter((e) => e.share && !e.share.inside && (d.lines[e.l].parent || e.l) !== "Delegated and capital structures" && !/also counted in other rows/.test(e.pnote)), part = known.filter((e) => mine.includes(e)), all = sum(part), cover = sum(known);
    let lo = sum(part.filter((e) => real(e).every((x) => t.vals.includes(x)))), hi = cover >= 95 ? all : 100 - (cover - all);
    const pub = t.pub && es.find((e) => e.l === t.pub && e.share && !e.share.inside && (/^\d+% of/.test(e.pnote) || real(e).every((x) => t.vals.includes(x)))), stated = !!pub && /^\d+% of/.test(pub.pnote); if (pub) { if (stated) lo = hi = pub.share.v; else lo = Math.max(lo, pub.share.v); } // share published by the company
    if (big) { lo = big; hi = 100; }
    const top = (v) => (v > 99.4 ? 100 : v); lo = top(lo); hi = Math.max(lo, top(hi)); if (hi - lo < 0.5) lo = hi;
    by.set(f, { mine, of: es.length, unsure, lo, hi, big, known: !unsure && (all > 0 || !!pub) && !(lo === 0 && hi === 100), pub: stated }); });
  return by;
}
const ALIAS = {
  "d:Wholesale": "wholesale brokers wholesaler", "d:Retail": "retail agents retail brokers independent agents", "d:Managing general agents and programs": "mga program administrators delegated authority", "d:Direct and digital": "online affinity", "d:E&S": "excess and surplus lines non-admitted nonadmitted", "d:Admitted": "standard market",
  "f:WRB": "w. r. berkley wr berkley", "f:RenRe": "renaissancere renaissance re", "f:Fidelis": "pelagos fihl", "f:Hartford": "the hartford", "f:American Financial Group": "great american afg", "f:Axis": "axis capital", "f:Everest": "everest re",
  "l:Management liability": "d&o directors and officers epl employment practices", "l:Professional liability": "e&o errors and omissions", "l:Excess casualty": "umbrella excess liability", "l:General casualty": "gl general liability",
  "l:Workers' compensation": "workers comp wc", "l:Property catastrophe reinsurance": "prop cat property cat", "l:Professional and financial lines": "finpro", "l:Programs and delegated underwriting": "mga managing general agents", "l:Commercial auto": "trucking",
  "l:Third-party capital": "ils insurance-linked cat bonds sidecar", "l:Customer risk-sharing": "captives large deductible", "l:Transactional liability": "r&w representations warranties m&a", "l:Marine and energy": "cargo hull war offshore", "l:Allied health and medical": "medical malpractice healthcare",
  "p:United States": "us usa", "p:US offices": "united states offices written", "p:European offices": "ireland dublin zurich", "p:Other offices": "canada singapore australia international", "p:London and Lloyd's": "uk lloyds", "p:Europe": "eu", "p:Asia Pacific": "japan australia apac",
};
// Share of a company's premium in a line: exact, an upper limit (the line sits inside a larger reported line) or a minimum (some premium is not split).
export const hasShare = (d) => Object.values(d.firms).some((f) => f.main);
export function shareOf(d, f, l) {
  if (!d.lines[l]) return null; const m = d.lines[l].parent ? null : d.firms[f]?.main?.[l]; if (m) return { v: m.v, k: m.least ? "least" : "is", rows: m.rows };
  const s = d.lines[l].parent && d.entries.find((e) => e.f === f && e.l === l)?.share; return s ? { v: s.v, k: s.inside ? "most" : "is", inside: s.inside } : null;
}
const pct = (v) => (v >= 10 ? `${Math.round(v)}%` : `${v.toFixed(1)}%`);
export const shareText = (s) => (!s ? "Not disclosed" : `${{ is: "", most: "up to ", least: "at least ", range: `${pct(s.lo ?? 0)} to ` }[s.k]}${pct(s.v)}`);
const shareTag = (s) => (!s ? "" : `${{ is: "", most: "≤", least: "≥", range: `${pct(s.lo ?? 0).replace("%", "")}–` }[s.k]}${pct(s.v)}`);

// Company size: gross premium written over twelve months, from the tracker behind the other tabs; net premium earned if gross is not published. $ millions.
const BANDS = [["large", "Over $10B", 10000], ["mid", "$2B to $10B", 2000], ["small", "Under $2B", 0]], bandOf = (v) => (typeof v === "number" ? BANDS.find((b) => v >= b[2])[0] : "");
const big$ = (v) => (typeof v !== "number" ? "–" : v >= 1000 ? `$${(v / 1000).toFixed(1)}B` : `$${Math.round(v)}M`);
const TICKER = { FIHL: "PLGO" }; // site ticker to library ticker

const WITHIN = { California: "United States", Florida: "United States", Texas: "United States" }; // places that sit inside a larger place
const FIRST = ["United States", "Europe", "Asia Pacific", "US offices", "London and Lloyd's", "Bermuda", "European offices", "Other offices"], ORDER = (n) => (FIRST.indexOf(n) + 1 || 99);

// ---------- Premium mix ----------
export const MIX = [["Casualty", "#257de0", "#338ced"], ["Property", "#f47230", "#e76624"], ["Professional", "#00b894", "#00a888"], ["Specialty", "#f2a600", "#d28e05"], ["Package and personal", "#ee7fac", "#e24d8b"], ["Reinsurance", "#008a17", "#0aac23"], ["Not split", "#a9a9b2", "#5b5b63"]]; // group, light, dark
const LOOSE = (line) => /not split$/.test(line) || line === "Other specialty"; // contents differ or are unknown, so never counted as common
export const hasMix = (d) => Object.values(d.firms).every((f) => Array.isArray(f.mix?.rows) && f.mix.rows.length);
// Share in common: the smaller of the two shares in every line, added up, with the lines behind the total.
export function mixCommon(d, a, b) {
  const B = new Map(d.firms[b].mix.rows.map(([l, , v]) => [l, v])), lines = d.firms[a].mix.rows.filter(([l]) => !LOOSE(l) && B.has(l)).map(([l, , v]) => [l, Math.min(v, B.get(l))]).sort((x, y) => y[1] - x[1]);
  return { v: lines.reduce((t, [, v]) => t + v, 0), lines };
}
export const closest = (d, a) => Object.keys(d.firms).filter((b) => b !== a).map((b) => ({ n: b, ...mixCommon(d, a, b) })).sort((x, y) => y.v - x.v || x.n.localeCompare(y.n));
export const CLOSE = 25; // percent in common needed for a link on the map

// ---------- Closeness score ----------
// Four parts, weighted: premium mix, business model, size and home market. The rules sit in the library Rulebook.
export const PARTS = [["mix", "Premium mix", 0.35], ["model", "Business model", 0.3], ["size", "Size", 0.2], ["home", "Home market", 0.15]];
export const HOMES = [["US based", "#257de0", "#338ced"], ["Bermuda based, US listed", "#00b894", "#00a888"], ["London listed", "#f47230", "#e76624"]]; // in order, so neighbors in the list score half
export const LINKED = 50; // score needed for a link on the map
export function scorer(d, size = {}) {
  if (!d.homes || !hasMix(d)) return null; const F = Object.keys(d.firms), H = (f) => HOMES.findIndex(([n]) => n === d.homes[f]), group = Object.fromEntries(d.models.flatMap((m) => m.firms.map((f) => [f, m.name]))), traits = {};
  // share of a company's lines carrying each label, by type, market, customer size and distribution
  F.forEach((f) => { const own = d.entries.filter((e) => e.f === f); traits[f] = ["type", "mkt", "size", "dist"].map((k) => { const c = {}; let n = 0; own.forEach((e) => { const v = (Array.isArray(e[k]) ? e[k] : k === "type" ? e[k].split(" and ") : [e[k]]).filter((x) => x && !/^not /.test(x)); if (!v.length) return; n++; v.forEach((x) => (c[x] = (c[x] || 0) + 1 / v.length)); }); Object.keys(c).forEach((x) => (c[x] /= n)); return c; }); });
  const like = (a, b) => Object.keys(a).reduce((s, x) => s + Math.min(a[x], b[x] || 0), 0);
  const pair = (a, b) => {
    const p = { mix: mixCommon(d, a, b).v, model: 50 * (group[a] === group[b]) + 12.5 * traits[a].reduce((s, t, i) => s + like(t, traits[b][i]), 0), home: 100 - 50 * Math.abs(H(a) - H(b)) };
    if (size[a] > 0 && size[b] > 0) p.size = 100 * Math.max(0, 1 - Math.abs(Math.log(size[a] / size[b])) / Math.log(20));
    const on = PARTS.filter(([k]) => k in p), w = on.reduce((s, [, , x]) => s + x, 0); return { n: b, p, v: on.reduce((s, [k, , x]) => s + x * p[k], 0) / w }; // without a size, the other parts share its weight
  };
  return { pair, near: (a) => F.filter((b) => b !== a).map((b) => pair(a, b)).sort((x, y) => y.v - x.v || x.n.localeCompare(y.n)) };
}
// Links and distances on the company map, once sizes are known.
export function closeness(g, sc) {
  const F = g.nodes.filter((n) => n.k === "f"), used = new Set(); g.sim = []; g.dist = {};
  F.forEach(({ n, id: i }) => { const near = sc.near(n); g.dist[i] = Object.fromEntries(near.map((x) => [id("f", x.n), Math.max(0.05, 0.9 - x.v / 100)])); near.filter((x) => x.v >= LINKED).slice(0, 3).forEach((x) => { const key = [n, x.n].sort().join("|"); if (!used.has(key)) { used.add(key); g.sim.push({ a: i, b: id("f", x.n), k: "sim", w: x.v / 100, firm: true }); } }); });
}

// ---------- Library ----------
export const isLibrary = (d) => d?.kind === "library";
export function parseLibrary(txt, fileName = "") {
  let d; try { d = JSON.parse(txt); } catch { throw new Error("this .json file is not valid"); }
  if (!isLibrary(d)) throw new Error("this .json file is not a Market Map library");
  for (const k of ["firms", "lines", "places", "sources"]) if (!d[k] || typeof d[k] !== "object") throw new Error(`the library has no "${k}" part`);
  for (const k of ["entries", "models", "rivals"]) if (!Array.isArray(d[k])) throw new Error(`the library has no "${k}" part`);
  const bad = d.entries.filter((e) => !d.firms[e.f] || !d.lines[e.l]);
  if (bad.length) throw new Error(`${bad.length} entries point to a missing company or line, starting with ${bad[0].f} / ${bad[0].l}`);
  if (!d.entries.length) throw new Error("the library has no entries");
  d.fileName = fileName || d.fileName; return d;
}

export function buildGraph(d) {
  const nodes = [], ix = {}, edges = [], add = (k, n, x) => { const i = id(k, n); ix[i] = { id: i, k, n, ...x }; nodes.push(ix[i]); };
  d.models.forEach((m) => add("m", m.name)); d.models.forEach((m) => m.firms.forEach((f) => add("f", f, { model: m.name })));
  Object.keys(d.firms).forEach((f) => { if (!ix[id("f", f)]) add("f", f); });
  Object.entries(d.lines).forEach(([n, l]) => add("l", n, { parent: l.parent })); const spots = Object.keys(d.places), within = (n) => (d.places[WITHIN[n]] ? WITHIN[n] : null), top = spots.filter((n) => !within(n)).sort((a, b) => ORDER(a) - ORDER(b));
  top.flatMap((n) => [n, ...spots.filter((x) => within(x) === n)]).forEach((n) => add("p", n, { view: d.places[n].view, parent: within(n) }));
  d.entries.forEach((e) => edges.push({ a: id("f", e.f), b: id("l", e.l), k: "entry", e, firm: typeof e.prem === "number" }));
  nodes.filter((n) => n.parent).forEach((n) => edges.push({ a: id(n.k, n.parent), b: n.id, k: n.k === "p" ? "area" : "tree", firm: true }));
  d.models.forEach((m) => m.firms.forEach((f) => edges.push({ a: id("m", m.name), b: id("f", f), k: "model", firm: true })));
  Object.entries(d.places).forEach(([n, p]) => Object.keys(p.links).forEach((f) => edges.push({ a: id("f", f), b: id("p", n), k: p.view, firm: true })));
  TRAITS.forEach((t) => { const by = traitFirms(d, t.n); if (!by.size) return; add("d", t.n, { view: t.view }); by.forEach((x, f) => edges.push({ a: id("f", f), b: id("d", t.n), k: "trait", firm: !x.unsure })); });
  const seen = new Set(); d.rivals.forEach(([a, b]) => { const key = [a, b].sort().join("|"); if (!seen.has(key)) { seen.add(key); edges.push({ a: id("f", a), b: id("f", b), k: "rival", firm: true }); } });
  const kids = {}; nodes.forEach((n) => { if (n.parent) (kids[n.parent] ||= []).push(n.n); });
  // Companies linked to the three with the most premium mix in common. Older libraries hold no premium mix and use the share of lines in common.
  const F = Object.keys(d.firms), own = Object.fromEntries(F.map((f) => [f, new Set(d.entries.filter((e) => e.f === f).flatMap((e) => [e.l, d.lines[e.l].parent]).filter(Boolean))])), sim = [], used = new Set();
  const like = (a, b) => { const both = [...own[a]].filter((l) => own[b].has(l)).length; return both / (own[a].size + own[b].size - both || 1); };
  const mix = hasMix(d), near = (a) => (mix ? closest(d, a).filter((x) => x.v >= CLOSE).map((x) => [x.v / 100, x.n]) : F.filter((b) => b !== a).map((b) => [like(a, b), b]));
  F.forEach((a) => near(a).sort((x, y) => y[0] - x[0]).slice(0, 3).forEach(([w, b]) => { const key = [a, b].sort().join("|"); if (!used.has(key)) { used.add(key); sim.push({ a: id("f", a), b: id("f", b), k: "sim", w, firm: true }); } }));
  const dist = mix ? Object.fromEntries(F.map((a) => [id("f", a), Object.fromEntries(closest(d, a).map((x) => [id("f", x.n), 1 - x.v / 100]))])) : null;
  return { nodes, ix, edges, kids, sim, dist };
}
const passes = (e, cuts) => (!cuts.band || e.band === cuts.band) && CUTS.every(([k]) => !cuts[k] || (Array.isArray(e[k]) ? e[k].includes(cuts[k]) : k === "type" ? e.type.split(" and ").includes(cuts.type) : e[k] === cuts[k]));
// Companies in a line. A parent line takes in every company in the lines below it.
export function companiesIn(d, g, line, cuts = {}) {
  const set = new Set([line, ...(g.kids[line] || [])]), by = new Map();
  d.entries.forEach((e) => { if (set.has(e.l) && passes(e, cuts)) { if (!by.has(e.f)) by.set(e.f, []); by.get(e.f).push(e); } });
  return by;
}
const topicFirms = (d, g, i, cuts) => { const all = topicAll(d, g, i, cuts || {}); if (kindOf(i) === "l" || !cuts || !Object.values(cuts).some(Boolean)) return all; const ok = new Set(d.entries.filter((e) => passes(e, cuts)).map((e) => e.f)); return new Set([...all].filter((f) => ok.has(f))); };
const topicAll = (d, g, i, cuts) => { const n = nameOf(i); return kindOf(i) === "l" ? new Set(companiesIn(d, g, n, cuts).keys()) : kindOf(i) === "m" ? new Set(d.models.find((m) => m.name === n)?.firms || []) : kindOf(i) === "d" ? new Set([...traitFirms(d, n)].filter(([, x]) => !x.unsure).map(([f]) => f)) : new Set(Object.keys(d.places[n]?.links || {})); };

// ---------- One company's connection to one line, place or business model ----------
// Everything the notes say about the pair: rows and remarks on the topic page, plus lines of the company page that name the place.
const PLACE = { "London and Lloyd's": /Lloyd|London|[Ss]yndicate|Talbot|Hardy|Apollo/, Bermuda: /Bermuda/, Europe: /Europe|\bUK\b|Ireland|Irish|Germany|Luxembourg|Switzerland/, "Asia Pacific": /Asia|Japan|Australia|Singapore|Hong Kong|India\b/, "United States": /United States|\bUS\b|North America/, California: /California/, Florida: /Florida/, Texas: /Texas/,
  "US offices": /Written from.*(\bUS\b|North America|Richmond|local offices)|US offices/, "European offices": /Written from.*(Europe|Ireland|Irish|Switzerland|Luxembourg|local offices|International Commercial)/, "Other offices": /Written from.*(international|Canad|Mexico|Asia|Australia|Singapore|local offices)/i };
const OFFICE = { "US offices": /United States|Richmond/, "European offices": /Europe|Ireland|Germany/, "Other offices": /international|Canada|Singapore|Australia/ }; // the same places as labelled on each line
const uncite = (t) => t.replace(/\(\[\[Sources[^\]]*\]\]\)/g, "");
const splitRow = (l) => l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, "|").trim());
export function connection(d, g, f, topic) {
  const k = topic[0], n = topic.slice(2), out = { facts: [], remarks: [], profile: [], unknown: [], lines: [], tagged: 0, of: 0 };
  if (k === "m") { const m = d.firms[f].md.match(/## Business model\n([\s\S]*?)(?=\n## |$)/); out.model = m ? m[1].trim() : ""; return out; }
  const L = (k === "l" ? d.lines : d.places)[n].md.split("\n"); let head = null, sec = "";
  L.forEach((l, i) => {
    if (l.startsWith("## ")) { sec = l.slice(3); head = null; return; }
    if (l.startsWith("|")) { const c = splitRow(l); if (!head) { head = c; return; } if (c[0].replace(/\|.*(?=\]\])/, "") === `[[${f}]]`) c.slice(1).forEach((v, j) => { if (v && !/^(n\/a|-)$/i.test(v)) out.facts.push([head[j + 1], v]); }); return; }
    head = null; if (!l.trim() || l.startsWith("*General") || l.startsWith(">")) return;
    if (sec.startsWith(`${f} `) || sec.startsWith(`${f}'s`) || uncite(l).includes(`[[${f}]]`) || new RegExp(`(^|[^\\w[])${f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(uncite(l))) out.remarks.push(l);
  });
  const mine = d.entries.filter((e) => e.f === f);
  if (k === "l") { const set = new Set([n, ...(g.kids[n] || [])]); out.lines = mine.filter((e) => set.has(e.l));
    // the premium table and entry text already show these
    const bare = (t) => uncite(t).replace(/\W+/g, " ").toLowerCase(), said = out.lines.map((e) => bare(e.md).slice(0, 45)).filter((t) => t.length > 12);
    out.facts = out.facts.filter(([h]) => !/premium|change|gross or net|pockets? (included|without)/i.test(h)); out.remarks = out.remarks.filter((m) => !said.some((t) => bare(m).includes(t))); return out; }
  const re = PLACE[n] || new RegExp(n), written = d.places[n].view === "written";
  let s = ""; d.firms[f].md.split("\n").forEach((l) => { if (l.startsWith("## ")) { s = l.slice(3); return; } if (!l.trim() || l.startsWith("|") || l.startsWith("**In one line") || s === "Competitors") return; if (re.test(uncite(l))) (s === "Open questions" ? out.unknown : out.profile).push([s, l.replace(/^\s*(-|\d+\.) /, "")]); });
  out.lines = mine.filter((e) => re.test(uncite(e.md) + " " + e.pnote)); out.of = mine.length; out.tagged = mine.filter((e) => (written ? e.frm : e.risk).some((w) => (OFFICE[n] || re).test(w))).length;
  return out;
}

// ---------- Layouts ----------
function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
function networkLayout(g) {
  const r = rng(7), N = g.nodes, P = N.map(() => { const u = r() * 2 - 1, t = r() * 6.283, s = Math.sqrt(1 - u * u); return [s * Math.cos(t), s * Math.sin(t), u]; }), at = new Map(N.map((n, i) => [n.id, i]));
  const rest = { trait: 0.9, sim: 0.42, entry: 0.75, tree: 0.3, area: 0.28, model: 0.35, risk: 0.9, written: 0.9 }, pull = { trait: 0.006, sim: 0.05, entry: 0.012, tree: 0.12, area: 0.16, model: 0.09, risk: 0.012, written: 0.012 };
  for (let it = 0; it < 320; it++) {
    const cool = 1 - it / 340, F = P.map((p) => p.map((v) => -v * 0.012));
    for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) { const v = [0, 1, 2].map((c) => P[i][c] - P[j][c]), q = v[0] ** 2 + v[1] ** 2 + v[2] ** 2 + 0.01, f = 0.0065 / q; for (let c = 0; c < 3; c++) { F[i][c] += v[c] * f; F[j][c] -= v[c] * f; } }
    g.edges.forEach((e) => { if (!pull[e.k]) return; const i = at.get(e.a), j = at.get(e.b), v = [0, 1, 2].map((c) => P[j][c] - P[i][c]), L = Math.hypot(...v) || 0.01, f = pull[e.k] * (L - rest[e.k]) / L; for (let c = 0; c < 3; c++) { F[i][c] += v[c] * f; F[j][c] -= v[c] * f; } });
    P.forEach((p, i) => { for (let c = 0; c < 3; c++) p[c] += F[i][c] * cool; });
  }
  const mean = [0, 1, 2].map((c) => P.reduce((a, p) => a + p[c], 0) / P.length), R = P.map((p) => Math.hypot(...p.map((v, c) => v - mean[c]))).sort((a, b) => a - b), s = 1 / R[Math.floor(R.length * 0.92)];
  return Object.fromEntries(N.map((n, i) => { const v = P[i].map((x, c) => (x - mean[c]) * s), L = Math.hypot(...v), k = L > 1 ? 1 / L : 1; return [n.id, v.map((x) => x * k)]; }));
}
export const PLANES = [["m", "Business models, distribution", -0.93, 0.62], ["f", "Companies", -0.31, 1.12], ["l", "Lines of business", 0.31, 1.12], ["p", "Geography", 0.93, 0.62]];
// Companies alone. With a premium mix the map is flat, and distance follows the share NOT in common (stress majorization); otherwise linked companies pull together in 3D.
function companyLayout(g, gap) {
  const N = g.nodes.filter((n) => n.k === "f"), spread = (at) => Object.fromEntries(Object.entries(at).map(([i, [x, y, z]]) => [i, [x * 1.08, y * 1.3, z * 1.08]]));
  if (!g.dist) return spread(networkLayout({ nodes: N, edges: g.sim.map((e) => ({ ...e, k: "sim" })) }));
  const at = networkLayout({ nodes: N, edges: g.sim.map((e) => ({ ...e, k: "sim" })) }), R = rng(11), D = (i, j) => g.dist[N[i].id][N[j].id];
  const solve = (P) => {
    for (let it = 0; it < 300; it++) for (let i = 0; i < N.length; i++) { let x = 0, y = 0, w = 0; for (let j = 0; j < N.length; j++) { if (j === i) continue; const want = D(i, j), dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1], L = Math.hypot(dx, dy) || 1e-6, k = 1 / want ** 3; w += k; x += k * (P[j][0] + (dx / L) * want); y += k * (P[j][1] + (dy / L) * want); } P[i] = [x / w, y / w]; }
    let miss = 0; P.forEach((p, i) => P.forEach((q, j) => { if (i < j) miss += (Math.hypot(p[0] - q[0], p[1] - q[1]) - D(i, j)) ** 2 / D(i, j) ** 3; })); return [miss, P];
  };
  let best = solve(N.map((n) => at[n.id].slice(0, 2))); for (let k = 0; k < 11; k++) { const t = solve(N.map(() => [R() * 2 - 1, R() * 2 - 1])); if (t[0] < best[0]) best = t; } // several starts, best fit kept
  const P = best[1]; if (gap) for (let it = 0; it < 200; it++) { // push touching dots apart; gap is in layout units
    const far = Math.max(...P.map((p) => Math.hypot(...p))) || 1; let hit = false; P.forEach((p, i) => P.forEach((r, j) => { if (j <= i) return; const dx = r[0] - p[0], dy = r[1] - p[1], L = Math.hypot(dx, dy) || 1e-6, need = gap(N[i], N[j]) * far - L; if (need > 0) { hit = true; const k = need / L / 2; p[0] -= dx * k; p[1] -= dy * k; r[0] += dx * k; r[1] += dy * k; } })); if (!hit) break;
  }
  const mid = [0, 1].map((c) => (Math.max(...P.map((p) => p[c])) + Math.min(...P.map((p) => p[c]))) / 2), k = 1 / Math.max(...P.map((p) => Math.hypot(p[0] - mid[0], p[1] - mid[1])));
  return Object.fromEntries(N.map((n, i) => [n.id, [(P[i][0] - mid[0]) * k * 1.12, (P[i][1] - mid[1]) * k * 1.12, 0]]));
}
// Characteristics alone: three columns, smaller lines and states under the item they belong to. Pixels on the map area.
function traitLayout(g, W, H) {
  const at = {}, heads = [], N = (k) => g.nodes.filter((n) => n.k === k && !n.parent), rows = (n) => 1 + (g.kids[n.n] || []).length, L = N("l"), P = N("p");
  const cols = [[["Lines of business", ["Casualty", "Property", "Package lines"]]], [["", ["Specialty", "Professional and financial lines", "Delegated and capital structures"]]]].map((c) => c.map(([t, ns]) => [t, L.filter((n) => ns.includes(n.n)).sort((a, b) => ns.indexOf(a.n) - ns.indexOf(b.n))]));
  L.filter((n) => !cols.some((c) => c[0][1].includes(n))).forEach((n) => cols[1][0][1].push(n));
  cols.push([["Risk location", P.filter((n) => n.view === "risk")], ["Place of writing", P.filter((n) => n.view === "written")], ["Business models", N("m")]]);
  cols[1].push(["Distribution and market", N("d")]);
  const tall = Math.max(...cols.map((c) => c.reduce((s, [, ns]) => s + 1.5 + ns.reduce((a, n) => a + rows(n) + (g.kids[n.n] ? 0.5 : 0), 0), 0))), step = Math.min(30, (H - 52) / tall), X = [0.035, 0.325, 0.6];
  cols.forEach((c, i) => { let y = 18; c.forEach(([t, ns]) => { heads.push([t, X[i] * W, y]); y += step * 1.15; ns.forEach((n) => { at[n.id] = [X[i] * W + 8, y]; y += step; (g.kids[n.n] || []).forEach((k) => { at[`${n.k}:${k}`] = [X[i] * W + 30, y]; y += step; }); if (g.kids[n.n]) y += step * 0.5; }); y += step * 0.35; }); });
  return { at, heads };
}
function planeLayout(g) {
  const out = {}, put = (n, a, r, y) => (out[n.id] = [Math.cos(a) * r, y, Math.sin(a) * r]), of = (k) => g.nodes.filter((n) => n.k === k), y = Object.fromEntries(PLANES.map((p) => [p[0], p[2]])), ang = {};
  const F = of("f"); F.forEach((n, i) => { ang[n.id] = (i / F.length) * 6.283; put(n, ang[n.id], 1.06, y.f); });
  of("m").forEach((n) => { const fs = F.filter((f) => f.model === n.n), a = fs.reduce((s, f) => s + ang[f.id], 0) / (fs.length || 1); put(n, a, 0.55, y.m); });
  of("d").forEach((n, i, a) => put(n, (i / a.length) * 6.283 + 0.2, 0.98, y.m));
  const kids = of("l").filter((n) => n.parent); kids.forEach((n, i) => { ang[n.id] = (i / kids.length) * 6.283; put(n, ang[n.id], 1.06, y.l); });
  of("l").filter((n) => !n.parent).forEach((n) => { const c = kids.filter((k) => k.parent === n.n); put(n, c.reduce((s, k) => s + ang[k.id], 0) / (c.length || 1), 0.55, y.l); });
  const pl = of("p"), main = pl.filter((n) => !n.parent); main.forEach((n, i) => { ang[n.n] = (i / main.length) * 6.283; put(n, ang[n.n], 0.36, y.p); }); pl.filter((n) => n.parent).forEach((n, i, a) => put(n, ang[n.parent] + (i - (a.length - 1) / 2) * 0.42, 0.62, y.p));
  return out;
}

// ---------- Notes to page ----------
export function renderNote(box, md, go) {
  const target = (t) => { const [p, sec] = t.split("#"); const m = p.match(/^(Pocket|Region|Written from|Sources) - (.*)$/); return m ? go.id({ Pocket: "l", Region: "p", "Written from": "p", Sources: "s" }[m[1]], m[2], sec) : p === "Firm comparison" ? go.id("c", "Firm comparison") : go.id("f", p); };
  const wiki = (el, t, label, cls) => { const to = target(t), s = label || t.split("#")[0].replace(/^(Pocket|Region|Written from) - /, ""); el.append(to ? btn(cls, s, () => go.open(to.id, to.sec)) : document.createTextNode(s)); };
  const inline = (el, s) => {
    const re = /\(\[\[(Sources - [^\]|]*)\|([^\]]*)\]\]\)|\[\[([^\]|]*)(?:\|([^\]]*))?\]\]|\*\*(.+?)\*\*|(?<![\w*])\*([^*\s][^*]*?)\*(?![\w*])|(https?:\/\/[^\s)]+)/g; let at = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > at) el.append(s.slice(at, m.index)); at = re.lastIndex;
      if (m[1]) wiki(el, m[1], m[2], "sb-cite"); else if (m[3]) wiki(el, m[3], m[4], "sb-link");
      else if (m[5]) { const b = h("strong"); inline(b, m[5]); el.append(b); } else if (m[6]) { const i = h("em"); inline(i, m[6]); el.append(i); }
      else { const a = h("a", "sb-url", m[7].replace(/^https?:\/\/(www\.)?/, "").slice(0, 60)); a.href = m[7]; a.target = "_blank"; a.rel = "noopener noreferrer"; el.append(a); }
    }
    if (at < s.length) el.append(s.slice(at));
  };
  const cells = (l) => l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, "|").trim());
  // links inside tables escape the bar; undo that before the inline pass
  const L = String(md || "").split("\n"); let i = 0;
  while (i < L.length) {
    const l = L[i];
    if (!l.trim()) { i++; continue; }
    const hd = l.match(/^(#{1,4}) (.*)$/); if (hd) { const e = h(hd[1].length <= 2 ? "h4" : "h5"); inline(e, hd[2]); e.dataset.sec = hd[2]; box.append(e); i++; continue; }
    if (l.startsWith("|")) {
      const rows = []; while (i < L.length && L[i].startsWith("|")) rows.push(cells(L[i++]));
      const wrap = h("div", "sb-tw"), tb = h("table"), th = h("thead"), body = h("tbody"), tr = h("tr"); rows[0].forEach((c) => { const x = h("th"); inline(x, c); tr.append(x); }); th.append(tr);
      rows.slice(2).forEach((r) => { const x = h("tr"); r.forEach((c) => { const t = h("td"); inline(t, c); x.append(t); }); body.append(x); }); tb.append(th, body); wrap.append(tb); box.append(wrap); continue;
    }
    if (l.startsWith(">")) { const q = h("div", "sb-callout"), part = []; while (i < L.length && L[i].startsWith(">")) part.push(L[i++].replace(/^> ?/, "")); const c = part[0].match(/^\[!\w+\][+-]? ?(.*)$/); if (c) { q.append(h("strong", null, c[1])); part.shift(); } renderNote(q, part.join("\n"), go); box.append(q); continue; }
    if (/^\s*(-|\d+\.) /.test(l)) { const ol = /^\s*\d/.test(l), u = h(ol ? "ol" : "ul"); while (i < L.length && /^\s*(-|\d+\.) /.test(L[i])) { const x = h("li"); inline(x, L[i].replace(/^\s*(-|\d+\.) /, "")); if (/^\s{2,}/.test(L[i])) x.className = "sb-sub"; u.append(x); i++; } box.append(u); continue; }
    const para = []; while (i < L.length && L[i].trim() && !/^(#{1,4} |\||>|\s*(-|\d+\.) )/.test(L[i])) para.push(L[i++]); const p = h("p"); inline(p, para.join(" ")); box.append(p);
  }
}

// ---------- Tab ----------
const DARK = { bg: "#05060a", ink: "#f4f4f0", dim: "#98989f", f: "#04acf5", l: "#ffa028", m: "#c58cff", p: "#2fd98a", d: "#e3e04c", rival: "#ff5f8f", plane: "rgba(255,255,255,.035)", ring: "rgba(255,255,255,.13)", halo: "#05060a" };
const LIGHT = { bg: "#fbfbfd", ink: "#1c1c2b", dim: "#6b6a72", f: "#0b6fb8", l: "#c26a00", m: "#7a3fc0", p: "#14804f", d: "#6f6a00", rival: "#c4245c", plane: "rgba(35,33,94,.035)", ring: "rgba(35,33,94,.16)", halo: "#fbfbfd" };
const EDGE = { sim: "f", entry: "l", tree: "l", area: "p", model: "m", risk: "p", written: "p", trait: "d", rival: "rival" };

export function createBrain(root, { isDark, sizes = () => null }) {
  let size$ = {}, sizeLabel = "", sizeMax = 0, sc = null, seen$ = "", net$ = new Set(); // sizes by company name; sc is the closeness score
  let d = null, g = null, pos = null, look = DARK, raf = 0, hl = null, vis = null, W = 0, H = 0, hover = null, drag = null, idle = 0, labels = [];
  const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const st = { sel: null, from: null, doc: null, pins: [], hist: [], show: "f", layout: "network", layers: { entry: true, model: true, risk: true, written: true, trait: true, rival: false }, cuts: {}, view: "summary" };
  const cam = { yaw: 0.5, pitch: 0.28, zoom: 1, px: 0, py: 0, tz: 1 }, cur = new Map();

  // ----- frame -----
  root.replaceChildren(); root.classList.add("sb");
  const bar = h("div", "controls sb-bar"), find = h("div", "sb-find"), inp = h("input"), list = h("div", "sb-hits hidden");
  inp.type = "search"; inp.placeholder = "Search company, line, place or word"; inp.autocomplete = "off"; inp.spellcheck = false;
  Object.entries({ role: "combobox", "aria-label": "Search the map", "aria-expanded": "false", "aria-controls": "sbHits", "aria-autocomplete": "list" }).forEach(([k, v]) => inp.setAttribute(k, v)); list.id = "sbHits"; list.setAttribute("role", "listbox"); find.append(inp, list);
  const lay = h("div", "toggle"); [["network", "Network"], ["planes", "Layers"]].forEach(([k, t]) => { const b = btn("", t, () => { st.layout = k; cam.yaw = 0.5; cam.pitch = k === "planes" ? 0.42 : 0.28; cam.tz = 1; cam.px = cam.py = 0; refresh(); }); b.dataset.k = k; lay.append(b); });
  const pickShow = h("div", "toggle"); [["f", "Companies"], ["t", "Characteristics"]].forEach(([k, t]) => { const b = btn("", t, () => { Object.assign(st, { show: k, sel: null, from: null, doc: null, pins: [], hist: [], view: "summary" }); cam.tz = 1; cam.px = cam.py = 0; refresh(); }); b.dataset.k = k; pickShow.append(b); });
  const cutBox = h("div", "sb-cuts"); bar.append(find, pickShow, lay, cutBox);
  const open = () => !st.sel && st.pins.length < 2, traits = () => open() && st.layout === "network" && st.show === "t", flat = () => open() && st.layout === "network" && st.show === "f" && !!g?.dist; // nothing selected yet
  const grid = h("div", "sb-grid"), stage = h("div", "sb-stage"), cv = h("canvas"), side = h("aside", "sb-side"), key = h("div", "sb-key"), tools = h("div", "sb-tools"), tip = h("div", "sb-tip hidden"), status = h("div", "sb-status"); status.setAttribute("role", "status");
  cv.setAttribute("role", "img"); side.setAttribute("aria-label", "Details");
  [["+", "Zoom in", () => (cam.tz = Math.min(3.2, cam.tz * 1.3))], ["−", "Zoom out", () => (cam.tz = Math.max(0.5, cam.tz / 1.3))], ["Reset", "Clear the selection and reset the view", () => { Object.assign(st, { sel: null, from: null, doc: null, pins: [], hist: [], cuts: {}, view: "summary" }); cam.tz = 1; cam.px = cam.py = 0; refresh(); }]].forEach(([t, l, f]) => { const b = btn("ghost", t, f); b.title = l; b.setAttribute("aria-label", l); tools.append(b); });
  const top0 = h("div", "sb-strip"), plot = h("div", "sb-plot"); top0.append(key, tools); plot.append(cv, status, tip); stage.append(top0, plot); grid.append(stage, side); root.append(bar, grid);
  const ctx = cv.getContext("2d");

  const homeTint = (f) => HOMES.find(([n]) => n === d.homes[f])[look === DARK ? 2 : 1];

  // ----- selection -----
  const go = { id: (k, n, sec) => (k === "s" ? d.sources[n] : k === "c" ? d.comparison : g.ix[id(k, n)]) ? { id: id(k, n), sec } : null, open: (i, sec) => select(i, sec) };
  // The company and topic behind the current step, so a page opened from a company starts with that company.
  const joined = (i, f) => topicFirms(d, g, i, {}).has(f) || (kindOf(i) === "d" && traitFirms(d, nameOf(i)).has(f));
  function trail(i) {
    if (kindOf(i) === "f") return st.sel && kindOf(st.sel) !== "f" && joined(st.sel, nameOf(i)) ? st.sel : null;
    const f = !st.sel ? null : kindOf(st.sel) === "f" ? st.sel : st.from; return f && joined(i, nameOf(f)) ? f : null;
  }
  function select(i, sec, fresh) {
    if ("sc".includes(kindOf(i))) { if (st.doc !== i) st.hist.push({ sel: st.sel, from: st.from, doc: st.doc, view: st.view }); st.doc = i; refresh(sec); return; }
    if (i === st.sel && !st.doc) return;
    st.hist.push({ sel: st.sel, from: st.from, doc: st.doc, view: st.view }); st.from = fresh ? null : trail(i); st.sel = i; st.doc = null; cam.tz = 1; cam.px = cam.py = 0; if (st.layout === "network") { cam.yaw = Math.atan2(Math.sin(cam.yaw), Math.cos(cam.yaw)); cam.home = true; } refresh();
  }
  function back() { const p = st.hist.pop(); if (!p) return; Object.assign(st, p); if (st.sel && st.layout === "network") cam.home = true; refresh(); }
  function pin(i) { st.pins = st.pins.includes(i) ? st.pins.filter((x) => x !== i) : [...st.pins, i].slice(-6); if (st.pins.length >= 2 && !st.sel && st.layout === "network") cam.home = true; refresh(); }

  function visible() { // nodes and edges left after the layer switches and cuts
    const cut = Object.values(st.cuts).some(Boolean), E = g.edges.filter((e) => (e.k === "tree" ? st.layers.entry : e.k === "area" ? st.layers.risk : st.layers[e.k]) && (!e.e || passes(e.e, st.cuts)));
    const firms = cut ? new Set(d.entries.filter((e) => passes(e, st.cuts)).map((e) => id("f", e.f))) : null, on = new Set(), lines = new Set(E.filter((e) => e.k === "entry").map((e) => e.b));
    g.nodes.forEach((n) => { if (n.k === "f" ? !firms || firms.has(n.id) : n.k === "l" ? st.layers.entry && (lines.has(n.id) || (g.kids[n.n] || []).some((c) => lines.has(id("l", c)))) : n.k === "m" ? st.layers.model : n.k === "d" ? st.layers.trait : st.layers[n.view]) on.add(n.id); });
    if (open() && st.layout === "network") { // the opening map holds companies or characteristics, never both
      const keep = (i) => (kindOf(i) === "f") === (st.show === "f"); [...on].forEach((i) => keep(i) || on.delete(i));
      return { on, E: (st.show === "f" ? g.sim : E.filter((e) => e.k === "tree" || e.k === "area")).filter((e) => on.has(e.a) && on.has(e.b)), cut, n: d.entries.filter((e) => passes(e, st.cuts)).length };
    }
    [st.sel, ...st.pins].forEach((i) => i && on.add(i));
    return { on, E: E.filter((e) => on.has(e.a) && on.has(e.b)), cut, n: d.entries.filter((e) => passes(e, st.cuts)).length };
  }
  function pinned() { // companies that sit in every pinned topic
    const T = st.pins.filter((i) => kindOf(i) !== "f"), C = st.pins.filter((i) => kindOf(i) === "f"); if (!T.length) return { T, C, firms: C.map(nameOf) };
    const sets = T.map((i) => topicFirms(d, g, i, st.cuts)); return { T, C, sets, firms: Object.keys(d.firms).filter((f) => sets.every((s) => s.has(f)) && (!C.length || C.includes(id("f", f)))) };
  }
  function highlight() { // {centre, inner, outer, set, E}
    if (st.pins.length >= 2 && !st.sel) {
      const p = pinned(); let outer = p.firms.map((f) => id("f", f)), inner = st.pins;
      if (!p.T.length) { const ls = new Map(); d.entries.forEach((e) => { if (p.firms.includes(e.f) && passes(e, st.cuts)) ls.set(e.l, (ls.get(e.l) || 0) + 1); }); outer = [...ls].filter(([, n]) => n >= 2).map(([l]) => id("l", l)); }
      outer = outer.filter((x) => !inner.includes(x)); const set = new Set([...inner, ...outer]);
      return { centre: null, inner, outer, set, E: g.edges.filter((e) => set.has(e.a) && set.has(e.b) && (!e.e || passes(e.e, st.cuts)) && e.k !== "rival") };
    }
    if (!st.sel) return null;
    const s = st.sel, n = g.ix[s], fam = new Set([s]); let inner = [], outer = [];
    if (n.k === "l") { const kids = (g.kids[n.n] || []).map((c) => id("l", c)).filter((c) => vis.on.has(c)); inner = n.parent ? [id("l", n.parent)] : kids; kids.forEach((c) => fam.add(c)); outer = [...companiesIn(d, g, n.n, st.cuts).keys()].map((f) => id("f", f)); }
    else if (n.k === "p" && (n.parent || g.kids[n.n])) { inner = (n.parent ? [id("p", n.parent)] : g.kids[n.n].map((c) => id("p", c))).filter((c) => vis.on.has(c)); outer = Object.keys(d.places[n.n].links).map((f) => id("f", f)).filter((f) => vis.on.has(f)); }
    else { const near = new Set(); vis.E.forEach((e) => { if (e.a === s) near.add(e.b); if (e.b === s) near.add(e.a); }); [...near].forEach((x) => (n.k === "f" ? (kindOf(x) === "l" || kindOf(x) === "f" ? outer : inner) : outer).push(x)); }
    const rank = new Map(g.nodes.map((x, i) => [x.id, i])); [inner, outer].forEach((a) => a.sort((x, y) => rank.get(x) - rank.get(y)));
    // around a company, states hang off their country and link to the company through it
    const hang = n.k === "f" ? inner.filter((x) => g.ix[x].parent && inner.includes(id("p", g.ix[x].parent))) : []; inner = inner.filter((x) => !hang.includes(x));
    const set = new Set([s, ...inner, ...outer, ...hang]); return { centre: s, inner, outer, hang, set, E: vis.E.filter((e) => !(e.k === "risk" && (hang.includes(e.a) || hang.includes(e.b))) && set.has(e.a) && set.has(e.b) && (fam.has(e.a) || fam.has(e.b) || e.k === "area")) };
  }
  const unit = () => Math.min(H * 0.42, W * 0.36), stretch = () => Math.max(0.7, Math.min(1.9, (W / 2 - 120) / unit()));
  function targets() {
    if (st.layout === "planes") return pos.planes;
    if (!hl) { const out = { ...pos.network }; if (st.show === "f") return Object.assign(out, pos.firms); const U = unit(); Object.entries(traitLayout(g, W, H).at).forEach(([i, [x, y]]) => { out[i] = [(x - W / 2) / U, (y - H / 2) / U, 0]; }); return out; }
    const out = {}, X = stretch(), ring = (a, r, off) => a.forEach((i, k) => { const t = off + (k / a.length) * 6.283, z = a.length > 22 && k % 2 ? 0.86 : 1; out[i] = [Math.cos(t) * r * z * X, Math.sin(t) * r * z * 0.98, (k % 3 - 1) * 0.12]; });
    if (hl.centre) out[hl.centre] = [0, 0, -0.1];
    if (hl.centre || hl.outer.length) ring(hl.inner, 0.5, -1.2); else ring(hl.inner, 0.7, -1.57);
    ring(hl.outer, hl.outer.length > 22 ? 1.06 : 0.98, -1.57 + 0.12);
    (hl.hang || []).forEach((i, k, a) => { const p = out[id("p", g.ix[i].parent)], t = Math.atan2(p[1], p[0] / X) + (k - (a.length - 1) / 2) * 0.3; out[i] = [Math.cos(t) * 0.76 * X, Math.sin(t) * 0.76, -0.1]; });
    g.nodes.forEach((n) => { if (!out[n.id]) { const p = pos.network[n.id]; out[n.id] = [p[0] * 1.5 * X, p[1] * 1.35, p[2] * 0.4 + 1.3]; } });
    return out;
  }

  const reach = (t, f) => { const x = traitFirms(d, t).get(f); return !x?.known ? null : { v: x.hi, lo: x.lo, big: x.big, k: x.lo === x.hi ? "is" : x.lo ? "range" : "most", pub: x.pub }; };
  // Share between the selected item and another dot, if one is a company and the other a line.
  const tie = (n) => { const c = hl?.centre; if (!c || c === n.id || !hasShare(d)) return undefined; const k = kindOf(c); if (k === "d" && n.k === "f") return reach(nameOf(c), n.n); return k === "l" && n.k === "f" ? shareOf(d, n.n, nameOf(c)) : k === "f" && n.k === "l" ? shareOf(d, nameOf(c), n.n) : undefined; };
  const firmLine = (e) => { if (e.k !== "entry" || !hasShare(d)) return e.firm; if (e.known === undefined) { const [f, l] = kindOf(e.a) === "f" ? [e.a, e.b] : [e.b, e.a], s = shareOf(d, nameOf(f), nameOf(l)); e.known = !!s && s.k !== "most"; } return e.known; };
  const tieR = (s) => (s ? 5 + 2.1 * Math.sqrt(s.k === "range" ? (s.lo + s.v) / 2 : s.v) * (s.k === "most" ? 0.45 : 1) : 4); // dot size around the selected item

  // ----- drawing -----
  const dot = (n, scale) => Math.max(3.6, scale * Math.sqrt((size$[n.n] || 0) / sizeMax)); // area in proportion to premium
  const size = (n) => (n.k === "p" && n.parent ? 4.4 : n.k === "p" && g.kids[n.n] ? 9 : n.k === "l" ? (n.parent ? 4.6 : 9) : n.k === "f" ? 7 : n.k === "m" ? 7.5 : 6.5);
  function frame(t) {
    raf = 0; if (!d || !root.isConnected || !cv.offsetParent) return;
    const T = targets(), k = still ? 1 : 0.11, r = window.devicePixelRatio || 1; let moving = 0;
    cam.zoom += (cam.tz - cam.zoom) * (still ? 1 : 0.16);
    if (cam.home) { const f = still ? 1 : 0.14; cam.yaw += (0 - cam.yaw) * f; cam.pitch += (0 - cam.pitch) * f; if (Math.abs(cam.yaw) + Math.abs(cam.pitch) < 0.004) { cam.yaw = cam.pitch = 0; cam.home = false; } }
    else if (!still && !drag && !hover && t - idle > 2500 && !hl && !traits() && !flat()) cam.yaw += 0.0011;
    g.nodes.forEach((n) => { const p = cur.get(n.id) || [...T[n.id]], q = T[n.id]; for (let c = 0; c < 3; c++) { const v = q[c] - p[c]; p[c] += v * k; moving += Math.abs(v); } cur.set(n.id, p); });
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), U0 = unit(), U = U0 * cam.zoom, planes = st.layout === "planes", squash = planes ? Math.min(1.25, stretch() * 0.85) : hl || traits() ? 1 : Math.min(1.35, stretch());
    const proj = ([x, y, z]) => { const a = (x * cy - z * sy), b = (x * sy + z * cy), c = y * cp - b * sp, e = y * sp + b * cp, f = 3.4 / (3.4 + e); return { x: W / 2 + cam.px + a * U * f * squash, y: H / 2 + cam.py + c * U * f * (planes ? 0.92 : 1), f, z: e }; };
    ctx.setTransform(r, 0, 0, r, 0, 0); ctx.fillStyle = look.bg; ctx.fillRect(0, 0, W, H); ctx.lineCap = "round";
    if (planes) PLANES.forEach(([, name, y, rad]) => {
      ctx.beginPath(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * 6.2832, p = proj([Math.cos(a) * rad * 1.1, y, Math.sin(a) * rad * 1.1]); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); }
      ctx.fillStyle = look.plane; ctx.fill(); ctx.strokeStyle = look.ring; ctx.lineWidth = 1; ctx.stroke();
      const c = proj([0, y, 0]); ctx.fillStyle = look.dim; ctx.font = `600 11px ${FONT()}`; ctx.textAlign = "left"; ctx.fillText(name.toUpperCase(), 12, c.y + 4);
    });
    if (traits()) { ctx.fillStyle = look.dim; ctx.font = `600 11px ${FONT()}`; ctx.textAlign = "left"; traitLayout(g, W, H).heads.forEach(([t, x, y]) => { const p = proj([(x - W / 2) / U0, (y - H / 2) / U0, 0]); ctx.fillText(t.toUpperCase(), p.x, p.y + 4); }); }
    const S = new Map(g.nodes.map((n) => [n.id, proj(cur.get(n.id))])), focus = hl || (hover && near(hover));
    const strong = focus ? new Set(focus.E) : null;
    const line = (e, a, w) => { const A = S.get(e.a), B = S.get(e.b); ctx.globalAlpha = a; ctx.strokeStyle = look[EDGE[e.k]]; ctx.lineWidth = w; ctx.setLineDash(firmLine(e) ? [] : [3, 4]); ctx.beginPath(); ctx.moveTo(A.x, A.y); const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, bend = planes ? 0 : 0.06; ctx.quadraticCurveTo(mx + (B.y - A.y) * bend, my - (B.x - A.x) * bend, B.x, B.y); ctx.stroke(); };
    const base = look === DARK ? 1 : 1.25;
    vis.E.forEach((e) => { if (!strong || !strong.has(e)) line(e, (focus ? 0.035 : e.k === "sim" ? 0.12 + e.w * 0.5 : e.k === "tree" || e.k === "area" || e.k === "model" ? 0.38 : 0.13) * base, 1); });
    if (focus) focus.E.forEach((e) => { const direct = !hl?.centre || e.a === hl.centre || e.b === hl.centre, path = st.from && direct && (e.a === st.from || e.b === st.from); line(e, path ? 1 : e.k === "area" ? 0.6 : direct ? (st.from ? 0.42 : 0.62) : 0.2, path ? 3.4 : direct ? 1.4 : 1); }); ctx.setLineDash([]);
    if (hl && !still) hl.E.forEach((e, i) => { // signals running along the connections
      if (hl.centre && e.a !== hl.centre && e.b !== hl.centre) return; const out = !hl.centre || e.a === hl.centre, A = S.get(out ? e.a : e.b), B = S.get(out ? e.b : e.a), u = (t / 2600 + i * 0.137) % 1, bend = planes ? 0 : (out ? 1 : -1) * 0.06, qx = (A.x + B.x) / 2 + (B.y - A.y) * bend, qy = (A.y + B.y) / 2 - (B.x - A.x) * bend;
      const x = (1 - u) ** 2 * A.x + 2 * u * (1 - u) * qx + u * u * B.x, y = (1 - u) ** 2 * A.y + 2 * u * (1 - u) * qy + u * u * B.y; ctx.globalAlpha = Math.sin(u * Math.PI) * 0.9; ctx.fillStyle = look.ink; ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 7); ctx.fill();
    });
    const order = g.nodes.filter((n) => vis.on.has(n.id)).sort((a, b) => (open() && a.k === "f" && b.k === "f" ? (size$[b.n] || 0) - (size$[a.n] || 0) : 0) || S.get(b.id).z - S.get(a.id).z), lit = (n) => !focus || focus.set.has(n.id);
    order.forEach((n) => { const p = S.get(n.id), on = lit(n), c = n.k === "f" && sc && flat() ? homeTint(n.n) : look[n.k], big = n.id === st.sel || (n.id === st.from && !!hl) || (st.pins.includes(n.id) && (!hl || hl.set.has(n.id))), ti = on ? tie(n) : undefined, sized = sizeMax && n.k === "f" && n.id !== st.sel, R = ti !== undefined ? tieR(ti) * p.f * Math.sqrt(cam.zoom) : sized ? dot(n, open() && st.layout === "network" ? 34 : st.layout === "planes" ? 19 : 25) * p.f * Math.sqrt(cam.zoom) : (open() && st.layout === "network" ? (n.k === "f" ? 1.25 : 0.72) : 1) * size(n) * p.f * (big ? 1.9 : on && hl ? 1.2 : 1) * Math.sqrt(cam.zoom); p.r = R; const glow = R + Math.min(R * 2.2, 20);
      ctx.globalAlpha = on ? 1 : 0.13;
      if (on && (hl || n.k !== "l" || !n.parent) && look === DARK) { const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glow); gr.addColorStop(0, c + "66"); gr.addColorStop(1, c + "00"); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(p.x, p.y, glow, 0, 7); ctx.fill(); }
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, 7); if (ti !== undefined && !["is", "least", "range"].includes(ti?.k)) { ctx.fillStyle = look.bg; ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 1.8; ctx.stroke(); } else ctx.fill(); // hollow: upper limit or not disclosed
      if (sized && ti === undefined && !big && n.id !== hover) { ctx.strokeStyle = look.bg; ctx.lineWidth = 1.5; ctx.stroke(); }
      if (big || n.id === hover) { ctx.strokeStyle = look.ink; ctx.lineWidth = 2; ctx.stroke(); } });
    label(order.filter(lit), S, focus);
    ctx.globalAlpha = 1;
    if (!still || moving > 0.02 || Math.abs(cam.tz - cam.zoom) > 0.002) loop();
  }
  const FONT = () => (look === DARK ? '"IBM Plex Sans Condensed","Arial Narrow",Arial,sans-serif' : "Montserrat,Arial,sans-serif");
  function near(i) { const set = new Set([i]), E = vis.E.filter((e) => e.a === i || e.b === i); E.forEach((e) => { set.add(e.a); set.add(e.b); }); return { set, E }; }
  const count = (n) => (n.k === "l" ? companiesIn(d, g, n.n, st.cuts) : topicFirms(d, g, n.id, st.cuts)).size;
  function label(ns, S, focus) { // most important first; a label is moved, then dropped, before it overlaps another
    const pri = (n) => (n.id === hover ? 0 : n.id === st.sel || n.id === st.from || st.pins.includes(n.id) ? 1 : hl?.set.has(n.id) ? 2 : n.k === "l" && !n.parent ? 3 : n.k === "f" ? 4 : n.k === "p" ? 5 : "md".includes(n.k) ? 6 : 7), box = []; labels = [];
    const dots = ns.map((n) => S.get(n.id)), free = (b) => !box.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]) && b[0] > 2 && b[2] < W - 2 && b[1] > 2 && b[3] < H - 2;
    [...ns].sort((a, b) => pri(a) - pri(b)).forEach((n) => {
      const p = S.get(n.id), q = pri(n), tr = traits(); if (open() && st.layout === "planes" && n.id !== hover && (n.k === "f") !== (st.show === "f") && !focus) return; if (!tr && q === 7 && !focus && cam.zoom < 1.35) return; if (!tr && q === 6 && !focus && cam.zoom < 1.15 && st.layout !== "planes") return;
      const fs = q <= 1 ? 15 : q === 3 ? 13.5 : 12.5; ctx.font = `${q <= 3 && (q < 2 || !n.parent && n.k === "l") ? 700 : 400} ${fs}px ${FONT()}`;
      let name = n.n; if (tr) while (name.length > 8 && p.x + p.r + 5 + ctx.measureText(name).width > (p.x < W * 0.3 ? W * 0.325 : p.x < W * 0.58 ? W * 0.6 : W) - 34) name = `${name.replace(/…$/, "").slice(0, -1).trimEnd()}…`;
      const tg = shareTag(tie(n)); if (tg) name += `  ${tg}`;
      const w = ctx.measureText(name).width, gap = p.r + 5, right = p.x >= W / 2, R = [p.x + gap, p.y], Lf = [p.x - gap - w, p.y], up = [p.x - w / 2, p.y - gap - fs * 0.45], dn = [p.x - w / 2, p.y + gap + fs * 0.45];
      const c = tr ? [R] : n.id === st.sel ? [dn, up, R, Lf] : [...(right ? [R, Lf] : [Lf, R]), ...(p.y < H / 2 ? [up, dn] : [dn, up]), [R[0], p.y - 13], [Lf[0], p.y - 13], [R[0], p.y + 13], [Lf[0], p.y + 13]];
      const clear = (b) => (!flat() && !hl?.centre) || !ns.some((o) => { const m = S.get(o.id); return o !== n && b[0] < m.x + m.r && b[2] > m.x - m.r && b[1] < m.y + m.r && b[3] > m.y - m.r; }); // names stay off other dots on the company map
      const at = c.find(([x, y]) => { const b = [x - 2, y - fs * 0.55, x + w + 2, y + fs * 0.55]; return free(b) && clear(b); }) || (flat() ? null : c.find(([x, y]) => free([x - 2, y - fs * 0.55, x + w + 2, y + fs * 0.55]))) || (q <= 1 ? c[0] : null); if (!at) return;
      const b = [at[0] - 2, at[1] - fs * 0.55, at[0] + w + 2, at[1] + fs * 0.55]; box.push(b); labels.push([b, n.id]);
      ctx.globalAlpha = 1; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; ctx.lineWidth = 3.5; ctx.strokeStyle = look.halo; ctx.strokeText(name, at[0], at[1]); ctx.fillStyle = q <= 1 ? look.ink : n.k === "f" ? look.ink : look[n.k]; ctx.fillText(name, at[0], at[1]); if (tr && b[2] + 26 < W) { ctx.font = `400 11px ${FONT()}`; ctx.fillStyle = look.dim; ctx.fillText(String(count(n)), at[0] + w + 7, at[1]); }
    });
    ctx.textBaseline = "alphabetic"; hit = { S, dots };
  }
  let hit = null;
  const loop = () => { if (!raf) raf = requestAnimationFrame(frame); };
  function pickAt(x, y) {
    if (!hit) return null; let best = null, bd = 14 * 14; g.nodes.forEach((n) => { if (!vis.on.has(n.id)) return; const p = hit.S.get(n.id), q = Math.max(0, Math.hypot(p.x - x, p.y - y) - Math.max(0, (p.r || 0) - 8)) ** 2, lim = hl && !hl.set.has(n.id) ? 36 : Math.max(bd, 0); if (q < lim && q < bd) { bd = q; best = n.id; } });
    return best || labels.find(([b]) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3])?.[1] || null;
  }
  const xy = (e) => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  cv.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, far: 0, pan: e.shiftKey || e.button === 2 || flat() || traits() }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointermove", (e) => {
    idle = performance.now();
    if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.far += Math.abs(dx) + Math.abs(dy); if (drag.far > 4) { cam.home = false; if (drag.pan) { cam.px += dx; cam.py += dy; } else { cam.yaw -= dx * 0.006; cam.pitch = Math.max(-1.3, Math.min(1.3, cam.pitch + dy * 0.005)); } hide(); } loop(); return; }
    const [x, y] = xy(e), i = pickAt(x, y); if (i !== hover) { hover = i; cv.style.cursor = i ? "pointer" : "grab"; loop(); } if (i) show(i, x, y); else hide();
  });
  const up = (e) => { const was = drag; drag = null; if (!was || was.far > 4 || e.type === "pointercancel" || e.button === 2) return; const i = pickAt(...xy(e)); if (i) { hide(); e.ctrlKey || e.metaKey ? pin(i) : select(i); } };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up); cv.addEventListener("contextmenu", (e) => e.preventDefault());
  cv.addEventListener("pointerleave", () => { hover = null; hide(); loop(); });
  cv.addEventListener("wheel", (e) => { e.preventDefault(); idle = performance.now(); cam.tz = Math.max(0.5, Math.min(3.2, cam.tz * Math.exp(-e.deltaY * 0.0012))); loop(); }, { passive: false });
  const hide = () => tip.classList.add("hidden");
  function show(i, x, y) {
    const n = g.ix[i], k = kindOf(i); tip.replaceChildren(h("strong", null, n.n), h("span", null, k === "f" ? `${d.firms[n.n].short}` : k === "l" ? `${n.parent ? n.parent + " · " : ""}${plural(companiesIn(d, g, n.n, st.cuts).size, "company", "companies")}` : `${k === "p" ? (n.view === "risk" ? "Risk location" : "Place of writing") : kindName(n)} · ${plural(topicFirms(d, g, i).size, "company", "companies")}`));
    if (k === "f" && g.dist && open()) { const x = (sc ? sc.near(n.n) : closest(d, n.n)).slice(0, 2); tip.append(h("span", null, `Closest: ${x.map((y) => `${y.n} ${Math.round(y.v)}%`).join(", ")}`)); }
    const c = hl?.centre && i !== hl.centre && g.edges.find((e) => e.e && ((e.a === i && e.b === hl.centre) || (e.b === i && e.a === hl.centre))); const ts = i !== hl?.centre && hl ? tie(n) : undefined; if (ts !== undefined) tip.append(h("span", null, kindOf(hl.centre) === "d" ? `${nameOf(hl.centre)}: ${shareText(ts)}${ts ? " of premium" : ""}` : `${nameOf(k === "f" ? hl.centre : i)}: ${shareText(ts)}${ts ? ` of ${nameOf(k === "f" ? i : hl.centre)} premium` : ""}`)); else if (c) tip.append(h("span", null, money(c.e)));
    tip.classList.remove("hidden"); tip.style.left = `${Math.min(x + 14, W - 250)}px`; tip.style.top = `${y > H - 90 ? y - 74 : y + 14}px`;
  }

  // ----- controls -----
  function controls() {
    pickShow.querySelectorAll("button").forEach((b) => b.classList.toggle("on", !st.sel && b.dataset.k === st.show));
    lay.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.k === st.layout));
    const bandLab = h("label", null, "Company size "), bandSel = h("select"); [["", "All"], ...BANDS].forEach(([k, l]) => { const o = h("option", null, l); o.value = k; o.selected = (st.cuts.band || "") === k; bandSel.append(o); });
    bandSel.addEventListener("change", () => { st.cuts.band = bandSel.value; refresh(); cutBox.querySelector("select").focus(); }); bandLab.append(bandSel); bandLab.classList.toggle("hidden", !sizeMax);
    cutBox.replaceChildren(bandLab, ...CUTS.map(([k, l]) => {
      const n = {}; d.entries.forEach((e) => (Array.isArray(e[k]) ? e[k] : k === "type" ? e.type.split(" and ") : [e[k]]).forEach((v) => (n[v] = (n[v] || 0) + 1)));
      const lab = h("label", null, `${l} `), s = h("select"), all = h("option", null, "All"); all.value = ""; s.append(all);
      Object.entries(n).filter(([v, c]) => c >= 5 && !/^not /.test(v)).sort((a, b) => b[1] - a[1]).forEach(([v]) => { const o = h("option", null, v[0].toUpperCase() + v.slice(1)); o.value = v; o.selected = st.cuts[k] === v; s.append(o); });
      s.addEventListener("change", () => { st.cuts[k] = s.value; refresh(); cutBox.querySelectorAll("select")[1 + CUTS.findIndex((c) => c[0] === k)].focus(); }); lab.append(s); return lab;
    }));
    if (open() && st.layout === "network") key.replaceChildren(h("span", "sb-keynote", st.show === "f" ? `${sc ? `Closer companies are more alike in premium mix, business model, size and home market. Links show the three closest scoring ${LINKED}% or more.` : g.dist ? `Closer companies have more of the premium mix in common. Links show the three closest, at ${CLOSE}% or more in common.` : "Each company links to the three with the most similar lines of business, calculated from the notes."}${sizeMax ? ` Dot area shows gross premium written${net$.size ? `; net for ${[...net$].join(" and ")}` : ""}.` : ""}` : "The number beside each characteristic is the count of companies in it."));
    if (sc && flat()) { const k = h("span", "sb-mixkey"); HOMES.forEach(([n, a, b]) => { const s = h("span"), i = h("i"); i.style.background = look === DARK ? b : a; i.style.borderRadius = "50%"; s.append(i, n); k.append(s); }); key.append(k); }
    if (!(open() && st.layout === "network")) key.replaceChildren(h("span", "sb-keyhead", "Connections"), ...LAYERS.map(([k, l], j) => { const lab = h("label"), c = h("input"), i = h("i"); c.type = "checkbox"; c.checked = st.layers[k]; i.style.background = look[EDGE[k]]; c.addEventListener("change", () => { st.layers[k] = c.checked; refresh(); key.querySelectorAll("input")[j].focus(); }); lab.append(c, i, l); return lab; }), h("span", "sb-keynote", hl?.centre && kindOf(hl.centre) === "d" && hasShare(d) ? `Percentages show share of company premium. ≤ and hollow dots: upper limit or not disclosed, because most lines use more than one ${TRAIT[nameOf(hl.centre)].view === "mkt" ? "market" : "channel"}.` : hasShare(d) && hl?.centre && "fl".includes(kindOf(hl.centre)) ? "Percentages show share of company premium. Dot size follows the share. Hollow dots and dashed lines: upper limit (≤) or not disclosed. ≥: minimum." : `Blue dots are companies${sizeMax ? ", sized by gross premium written" : ""}. Dashed: ${hasShare(d) ? "share of premium not reported exactly" : "written, no separate premium figure"}.`));
    status.textContent = vis.cut ? `${plural([...vis.on].filter((i) => kindOf(i) === "f").length, "company", "companies")} · ${vis.n} of ${d.entries.length} company-line pairs match` : `Click to open · ${flat() ? "drag to move" : "drag to rotate · shift-drag to move"} · scroll to zoom`;
  }

  // ----- details panel -----
  const money = (e) => (typeof e.prem === "number" ? `${usd(e.prem)}${e.basis ? ` ${e.basis.replace(" written", "")}` : ""}` : "No separate figure");
  const link = (i, t) => btn("sb-link", t || nameOf(i), () => select(i));
  const head = (t, n) => { const e = h("h4", null, t); if (n !== undefined) e.append(h("span", null, String(n))); return e; };
  const isIn = (i) => kindOf(i) === "p" && g.ix[i].parent;
  // Places as chips, with states on their own row under the country.
  const placeChips = (a) => { const b = h("div", "sb-places"); a.filter(([i]) => !isIn(i) || !a.some(([x]) => nameOf(x) === g.ix[i].parent)).forEach(([i, t]) => { const row = h("div"), kids = a.filter(([x]) => isIn(x) === nameOf(i)); row.append(chips([[i, t]])); if (kids.length) { const k = chips(kids); k.classList.add("sb-within"); row.append(k); } b.append(row); }); return b; };
  const chips = (a) => { const b = h("div", "sb-chips"); a.forEach(([i, t]) => { const c = btn(`sb-chip k-${kindOf(i)}`, null, () => select(i)); c.append(h("i"), nameOf(i)); if (t) c.append(h("small", null, t)); b.append(c); }); return b; };
  const note = (md) => { const b = h("div", "sb-note"); renderNote(b, md, go); return b; };
  function table(heads, rows) { const w = h("div", "sb-tw"), t = h("table"), a = h("thead"), tr = h("tr"), b = h("tbody"); heads.forEach((x) => tr.append(h("th", null, x))); a.append(tr); rows.forEach(([cells, md]) => { const r = h("tr"); cells.forEach((c) => { const x = h("td"); x.append(c); r.append(x); }); b.append(r); if (md) { const r2 = h("tr", "sb-why"), x = h("td"); x.colSpan = heads.length; x.append(note(md)); r2.append(x); b.append(r2); } }); t.append(a, b); w.append(t); return w; }
  const byPrem = (a, b) => (b.prem ?? -1) - (a.prem ?? -1);
  // Gross, net and earned premium are never ranked in one list.
  const groups = (es) => [["Net premium written", (e) => /^net/.test(e.basis)], ["Gross premium written", (e) => /^gross/.test(e.basis)], ["Other basis", (e) => !/^(net|gross)/.test(e.basis)]].map(([l, f]) => [l, es.filter((e) => typeof e.prem === "number" && f(e)).sort(byPrem)]).concat([["No separate figure", es.filter((e) => typeof e.prem !== "number")]]).filter(([, a]) => a.length);
  const why = (e) => [e.pnote ? `${e.pnote[0].toUpperCase()}${e.pnote.slice(1)}.`.replace(/\.\.$/, ".") : "", e.md].filter(Boolean).join(" ");

  const amount = (e) => (typeof e.prem === "number" ? `${usd(e.prem)} ${e.basis.replace(/^(gross|net) written$/, "$1 premium written")} in nine months.` : "");
  // "not separate" describes the nine-month tables; a share from another document replaces the remark
  const whyS = (e) => [amount(e), e.share && !e.share.inside && /^not (separate|disclosed)/.test(e.pnote) ? "" : e.pnote ? `${e.pnote[0].toUpperCase()}${e.pnote.slice(1)}.`.replace(/\.\.$/, ".") : "", e.md].filter(Boolean).join(" ");
  const lineRow = (e, name) => [[link(id("l", e.l), name), e.share ? shareText({ v: e.share.v, k: e.share.inside ? "most" : "is" }) : "Not disclosed", chg(e.chg)], whyS(e)];
  const byShare = (a, b) => (b.share?.v ?? -1) - (a.share?.v ?? -1);
  const track = (v, k) => { const t = h("div", `sb-track${k === "most" ? " most" : ""}`), i = h("i"); i.style.width = `${Math.max(0.7, Math.min(100, v))}%`; t.append(i); return t; };
  const basisTag = (f) => { const b = d.firms[f].mix.basis; return /^gross/.test(b) ? "" : /^net/.test(b) ? "Net premium" : b === "earned" ? "Earned premium" : `${b[0].toUpperCase()}${b.slice(1)}`; };
  function shareList(n, fs) { // companies in a line, ranked by share of their own premium
    const a = fs.map((f) => [f, shareOf(d, f, n)]), sure = a.filter(([, s]) => s && s.k !== "most").sort((x, y) => y[1].v - x[1].v || x[0].localeCompare(y[0])), lim = a.filter(([, s]) => s?.k === "most").sort((x, y) => y[1].v - x[1].v), no = a.filter(([, s]) => !s).map(([f]) => f), max = Math.max(...a.map(([, s]) => s?.v || 0)), out = [];
    const row = ([f, s]) => { const e = d.entries.find((x) => x.f === f && x.l === n), r = h("div", "sb-sharerow"), sub = s.rows && s.rows.length > 1 ? s.rows.slice(0, 3).map(([l, v]) => `${l} ${pct(v)}`).join(" · ") : s.inside && e?.pnote ? `${e.pnote[0].toUpperCase()}${e.pnote.slice(1)}` : basisTag(f); r.append(link(id("f", f)), track((s.v / max) * 100, s.k), h("b", null, shareText(s))); if (sub) r.append(h("small", null, sub)); r.addEventListener("click", (ev) => { if (!ev.target.closest("button")) select(id("f", f)); }); return r; };
    const box = (rows) => { const b = h("div", "sb-shares"); b.append(...rows.map(row)); return b; };
    if (sure.length) out.push(head(`Share of company premium in ${n}`, sure.length), box(sure));
    if (lim.length) out.push(head("Upper limit only", lim.length), h("p", "sb-foot", `${n} sits inside a larger reported line. The share of the larger line is shown.`), box(lim));
    if (no.length) out.push(head("Share not disclosed", no.length), chips(no.map((f) => [id("f", f)])));
    out.push(h("p", "sb-foot", "Calculated from the latest premium mix of each company. Gross premium written unless marked. Bars compare companies with each other. Periods differ by company; the company page gives the period."));
    return out;
  }

  // What one company does in the line, place or business model being viewed.
  function connectionCard() {
    const [f, t] = kindOf(st.sel) === "f" ? [st.sel, st.from] : [st.from, st.sel], c = kindOf(t) === "d" ? { facts: [], remarks: [], profile: [], unknown: [], lines: [], tagged: 0, of: 0 } : connection(d, g, nameOf(f), t), box = h("section", "sb-conn"), top = h("div", "sb-row"), fn = nameOf(f), tn = nameOf(t);
    const x = btn("sb-x", "×", () => { st.from = null; refresh(); }); x.setAttribute("aria-label", `Close the ${fn} and ${tn} connection`); top.append(h("h4", null, `${fn} · ${tn}`), x); box.append(top);
    if (c.model !== undefined) { box.append(note(c.model)); return box; }
    if (kindOf(t) === "d") {
      const T = TRAIT[tn], x = traitFirms(d, tn).get(fn), r = reach(tn, fn), big = h("p", "sb-big"), word = T.view === "mkt" ? "market" : "channel"; box.replaceChildren(top);
      if (!x.unsure) { big.append(h("b", null, r ? shareText(r)[0].toUpperCase() + shareText(r).slice(1) : "Not disclosed"), h("span", null, `${r ? " of" : ": share of"} ${fn} premium ${T.view === "mkt" ? "written in" : "coming through"} ${T.by}`)); box.append(big); if (r) box.append(split2(r)); box.append(h("p", "sb-foot", r?.pub ? "Published by the company." : r?.big ? "Low end: share of the three largest brokers, all wholesale. The type of the other brokers is not published." : r?.k === "is" ? `No other ${word} listed for these lines.` : r ? `Limit, because some lines also use another ${word} or are not split.` : `Premium by ${word} not published.`)); }
      else box.append(h("p", "sb-foot", "Filings say independent brokers, without wholesale or retail."));
      const l = x.unsure || r?.big ? [d.firms[fn].md.match(/## Distribution\n- (.*)/)?.[1]].filter(Boolean) : said(fn, T); if (l.length) box.append(note(l.join("\n\n")));
      if (x.mine.length) { const lab = (e) => e[T.view].filter((v) => !T.vals.includes(v)).join(", ") || "none", tb = table(["Line", "Share", T.view === "mkt" ? "Other markets" : "Other channels"], [...x.mine].sort(byShare).map((e) => [[link(id("l", e.l)), e.share ? shareText({ v: e.share.v, k: e.share.inside ? "most" : "is" }) : "Not disclosed", lab(e)]])); box.append(tb); }
      return box;
    }
    if (kindOf(t) === "l" && hasShare(d)) {
      const s = shareOf(d, fn, tn), big = h("p", "sb-big"); big.append(h("b", null, s ? shareText(s) : "Not disclosed"), h("span", null, s ? ` of ${fn} premium is ${tn}` : `: share of ${fn} premium in ${tn}`)); box.append(big); if (s) box.append(track(s.v, s.k), h("p", "sb-foot", `${mixBasis(fn)}.${s.k === "most" ? ` Upper limit: ${tn} sits inside a larger reported line.` : s.k === "least" ? " Minimum: some premium is not split by line." : ""}`));
    }
    if (c.facts.length) { const dl = h("dl"); c.facts.forEach(([a, b]) => { const v = h("dd"); v.append(note(b)); dl.append(h("dt", null, a), v); }); box.append(dl); }
    const bullets = (title, a) => { if (!a.length) return; box.append(h("h5", null, title)); const u = h("div", "sb-pts"); a.forEach((m) => u.append(note(m))); box.append(u); };
    if (kindOf(t) === "l") { if (hasShare(d) && c.lines.length === 1 && c.lines[0].l === tn) { const e = c.lines[0]; box.append(note(`${typeof e.chg === "number" ? `**Growth:** ${chg(e.chg)}. ` : ""}${whyS(e)}`)); } else if (c.lines.length) { const nm = (e) => (e.l === tn && g.kids[tn] ? `${tn} as a whole` : e.l), tb = hasShare(d) ? table([tn, "Share", "Growth"], [...c.lines].sort(byShare).map((e) => lineRow(e, nm(e)))) : table([tn, "9M 2026 premium", "Change"], c.lines.map((e) => [[link(id("l", e.l), nm(e)), money(e), chg(e.chg)], why(e)])); tb.classList.add("num"); box.append(tb); } bullets("Remarks", c.remarks.map((m) => m.replace(/^\s*(-|\d+\.) /, ""))); return box; }
    bullets(`From the ${fn} profile`, c.profile.map(([, m]) => m)); bullets("Remarks", c.remarks.map((m) => m.replace(/^\s*(-|\d+\.) /, "")));
    if (c.lines.length) box.append(h("h5", null, `Lines naming ${tn}`), table(["Line", "Detail"], c.lines.map((e) => [[link(id("l", e.l)), note(why(e))]])));
    bullets("Not known", c.unknown.map(([, m]) => m));
    if (c.tagged) box.append(h("p", "sb-foot", `${tn} is recorded for ${c.tagged} of ${c.of} ${fn} lines, often for the company as a whole. Premium in those lines is not split by place.`));
    return box;
  }
  const tint = (grp) => MIX.find(([m]) => m === grp)[look === DARK ? 2 : 1], pc = (v) => `${v < 1 ? v.toFixed(1) : Math.round(v)}%`;
  function mixBar(n) { // one company, one bar: groups in fixed order, lines as segments inside a group
    const bar = h("div", "sb-mix"), rows = d.firms[n].mix.rows; bar.setAttribute("role", "img"); bar.setAttribute("aria-label", `${n} premium mix: ${rows.map(([l, , v]) => `${l} ${pc(v)}`).join(", ")}`);
    rows.forEach(([l, grp, v], i) => { const s = h("i", rows[i + 1]?.[1] === grp ? "in" : ""); s.style.flexGrow = v; s.style.background = tint(grp); s.addEventListener("pointermove", (e) => mixTip(e, n, l, grp, v)); s.addEventListener("pointerleave", () => mtip.classList.add("hidden")); bar.append(s); }); return bar;
  }
  const mtip = h("div", "sb-tip sb-mtip hidden"); root.append(mtip);
  function mixTip(e, n, l, grp, v) { mtip.replaceChildren(h("strong", null, `${pc(v)} ${l}`), h("span", null, `${n} · ${grp}`)); mtip.classList.remove("hidden"); mtip.style.left = `${Math.min(e.clientX + 12, innerWidth - 250)}px`; mtip.style.top = `${e.clientY + 16}px`; }
  const mixKey = (ns) => { const k = h("div", "sb-mixkey"); MIX.forEach(([m]) => { if (!ns.some((n) => d.firms[n].mix.rows.some(([, x]) => x === m))) return; const s = h("span"), i = h("i"); i.style.background = tint(m); s.append(i, m); k.append(s); }); return k; };
  const mixBasis = (n) => { const m = d.firms[n].mix; return `${m.period}, ${m.basis}${m.basis === "insurance revenue" ? "" : " premium"}, ${m.figures}`; };
  const mixRow = (n, right, sub, go2) => { const w = h("div", "sb-mixrow"), a = h("div"); a.append(go2 ? link(id("f", n)) : h("strong", null, n)); w.append(a, mixBar(n), h("b", null, right)); if (sub) w.append(h("small", null, sub)); return w; };
  function mixView(n) {
    const near = closest(d, n), top = sc ? sc.near(n).slice(0, 5) : near.slice(0, 5), out = [head("Premium mix"), mixKey([n, ...top.map((x) => x.n)])], box = h("div", "sb-mixes"); box.append(mixRow(n, "")); out.push(box);
    const t = h("details", "sb-tree"), rows = d.firms[n].mix.rows; t.append(h("summary", null, `Share by line: ${mixBasis(n)[0].toLowerCase()}${mixBasis(n).slice(1)}`), table(["Line", "Group", "Share"], rows.map(([l, grp, v]) => [[l, grp, `${v.toFixed(1)}%`]])), note(d.firms[n].mix.note)); t.querySelector(".sb-tw").classList.add("last"); out.push(t);
    const m = d.firms[n].mix; if (m.units) { const u = h("details", "sb-tree"); u.append(h("summary", null, "Revenue by unit, first nine months of 2026"), table(["Segment", "Unit", "Revenue"], m.units.map((x) => [[...x]])), note(m.unitsNote)); u.querySelector(".sb-tw").classList.add("last"); out.push(u); }
    if (sc) {
      if (m.limit) out.push(h("p", "sb-foot", m.limit)); out.push(head("Closest companies"));
      const box2 = h("div", "sb-mixes"); top.forEach((x) => box2.append(mixRow(x.n, `${Math.round(x.v)}%`, PARTS.filter(([k]) => k in x.p).map(([k, l]) => `${{ model: "Model", home: "Home" }[k] || l} ${Math.round(x.p[k])}%`).join(" · "), true)));
      out.push(box2, h("p", "sb-foot", `Score out of 100%, calculated: ${PARTS.map(([, l, w]) => `${l.toLowerCase()} ${Math.round(w * 100)}%`).join(", ")}. Bars show each company's premium mix. Business model compares the group and the type of business, market, customer size and distribution. Premium not split by line never counts as common, so premium mix figures are minimums.`)); return out;
    }
    out.push(head("Closest companies by premium mix")); if (m.limit) out.push(h("p", "sb-lead", m.limit)); else if (near[0].v < CLOSE) out.push(h("p", "sb-lead", `No company has ${CLOSE}% or more in common.`));
    const list2 = h("div", "sb-mixes"); top.forEach((x) => list2.append(mixRow(x.n, `${Math.round(x.v)}%`, x.lines.slice(0, 3).map(([l, v]) => `${l} ${pc(v)}`).join(" · "), true))); out.push(list2);
    const loose = rows.filter(([l]) => LOOSE(l)).reduce((a, [, , v]) => a + v, 0);
    out.push(h("p", "sb-foot", `Percent in common: the smaller of the two shares in every line, added up. Calculated. Text under each bar shows the largest lines in common.${loose >= 1 ? ` ${Math.round(loose)}% of ${n} premium is not split by line or sits in other specialty, and never counts as common, so the figures are minimums.` : ""} Periods and premium bases differ by company.`)); return out;
  }
  const bySize = (a, b) => (size$[b] ?? -1) - (size$[a] ?? -1) || a.localeCompare(b);
  const sizeNote = () => h("p", "sb-foot", `Companies are listed by size: gross premium written, ${sizeLabel}, from the same data as the other tabs${net$.size ? `; net premium earned for ${[...net$].join(" and ")}, with no gross figure in the data` : ""}. Hiscox, Lancashire and Conduit report half-yearly, so figures run to June.`);
  const topLines = (f) => (g.dist || sc ? d.firms[f].mix.rows.filter(([l]) => !/^(Segment|Reinsurance), not split$/.test(l)).sort((a, b) => b[2] - a[2]).slice(0, 2).map(([l, , v]) => `${l} ${pct(v)}`).join(", ") : "");
  const sizeTable = (fs, col, val, top) => table(["Company", ...(top && hasMix(d) ? ["Largest lines, share of premium"] : []), col], fs.map((f) => [[link(id("f", f)), ...(top && hasMix(d) ? [topLines(f)] : []), val(f)]]));
  function company(n) {
    const f = d.firms[n], es = d.entries.filter((e) => e.f === n && passes(e, st.cuts)), out = [h("p", "sb-lead", f.one[0].toUpperCase() + f.one.slice(1))], model = d.models.find((m) => m.firms.includes(n));
    if (size$[n]) { const all = Object.keys(size$).sort(bySize); out.push(h("p", "sb-size", `${net$.has(n) ? "Net premium earned" : "Gross premium written"}: ${big$(size$[n])}`)); out.at(-1).append(h("span", null, ` ${sizeLabel} · #${all.indexOf(n) + 1} of ${all.length} by size`)); }
    if (d.homes?.[n]) { const p = h("p", "sb-size", "Home market: "); p.append(h("span", null, d.homes[n])); out.push(p); }
    if (g.dist) out.push(...mixView(n));
    if (model) out.push(head("Business model"), chips([[id("m", model.name)]]));
    const tr = g.nodes.filter((x) => x.k === "d" && traitFirms(d, x.n).has(n)); [["dist", "Distribution"], ["mkt", "Market"]].forEach(([v, l]) => { const a = tr.filter((x) => x.view === v).map((x) => { const y = traitFirms(d, x.n).get(n); return [x.id, y.unsure ? "not stated" : `${y.mine.length} of ${y.of} lines`]; }); if (a.length) out.push(head(l), chips(a)); });
    out.push(head("Lines of business", es.length));
    Object.keys(d.lines).filter((l) => !d.lines[l].parent).forEach((p) => { const a = es.filter((e) => (d.lines[e.l].parent || e.l) === p); if (!a.length) return; const ms = shareOf(d, n, p), t = hasShare(d) ? table([`${p}${ms ? `: ${shareText(ms)}` : ""}`, "Share", "Growth"], a.sort((x, y) => byShare(x, y) || x.l.localeCompare(y.l)).map((e) => lineRow(e, e.l === p ? `${p}, reported as a whole` : e.l))) : table([p, "9M 2026 premium", "Change"], a.sort((x, y) => (x.l === p ? -1 : y.l === p ? 1 : 0) || byPrem(x, y)).map((e) => [[link(id("l", e.l), e.l === p ? `${p}, reported as a whole` : e.l), money(e), chg(e.chg)], why(e)])); t.classList.add("num"); out.push(t); });
    out.push(h("p", "sb-foot", "Premium under Delegated and capital structures repeats premium shown in other lines."));
    ["risk", "written"].forEach((v) => { const a = g.nodes.filter((x) => x.k === "p" && x.view === v && d.places[x.n].links[n]).map((x) => [x.id, d.places[x.n].links[n].length > 60 ? "" : d.places[x.n].links[n]]); if (a.length) out.push(head(v === "risk" ? "Risk location" : "Place of writing"), placeChips(a)); if (a.some(([x]) => isIn(x))) out.push(h("p", "sb-foot", "State shares are part of the United States share. Measures can differ, so the profile gives the basis.")); });
    if (f.base) out.push(h("p", "sb-foot", `Firm based in ${f.base}.`));
    const names = d.rivals.filter(([a]) => a === n).map(([, b]) => [id("f", b)]), by = d.rivals.filter(([, b]) => b === n).map(([a]) => [id("f", a)]);
    if (names.length) out.push(head(`Competitors named by ${n}`, names.length), chips(names)); if (by.length) out.push(head(`Companies naming ${n} as a competitor`, by.length), chips(by));
    if (g.dist) return out;
    const mine = new Set(d.entries.filter((e) => e.f === n).map((e) => e.l)), near = Object.keys(d.firms).filter((x) => x !== n).map((x) => [x, d.entries.filter((e) => e.f === x && mine.has(e.l)).length]).sort((a, b) => b[1] - a[1]).slice(0, 6);
    out.push(head("Most lines in common"), chips(near.map(([x, c]) => [id("f", x), `${c} shared`])), h("p", "sb-foot", "Calculated from the lines listed for each company. Overlap in lines does not show overlap in customers or size."));
    return out;
  }
  function lineView(n) {
    const l = d.lines[n], kids = g.kids[n] || [], es = d.entries.filter((e) => e.l === n && passes(e, st.cuts)), all = companiesIn(d, g, n, st.cuts), out = [];
    if (l.parent) { const p = h("p", "sb-path"); p.append(link(id("l", l.parent)), ` › ${n}`); out.push(p); }
    out.push(h("p", "sb-lead", l.one));
    if (hasShare(d)) {
      if (kids.length) out.push(head("Lines inside", kids.length), chips(kids.map((k) => [id("l", k), String(companiesIn(d, g, k, st.cuts).size)])));
      out.push(...shareList(n, [...all.keys()]));
      if (es.length) { const x = h("details", "sb-tree"); x.append(h("summary", null, kids.length ? `Premium and notes, companies reporting ${n} as a whole` : "Premium and notes by company")); groups(es).forEach(([lab, a]) => { const t = table([lab, "9M 2026", "Growth"], a.map((e) => [[link(id("f", e.f)), typeof e.prem === "number" ? usd(e.prem) : "–", chg(e.chg)], whyS(e).replace(amount(e), "").trim()])); t.classList.add("num"); x.append(t); }); out.push(x); }
    } else if (kids.length) {
      out.push(head("Lines inside", kids.length), chips(kids.map((k) => [id("l", k), String(companiesIn(d, g, k, st.cuts).size)])));
      out.push(head("Companies", all.size)); const cell = (f) => { const c = h("div", "sb-in"); all.get(f).forEach((e) => c.append(e.l === n ? h("span", null, `${n} as a whole`) : link(id("l", e.l)))); return c; }; out.push(sizeTable([...all.keys()].sort(bySize), "Lines written", cell)); if (sizeMax) out.push(sizeNote());
      if (es.length) out.push(head(`Reported at ${n} level`, es.length));
    } else out.push(head("Companies", es.length));
    if (!hasShare(d)) groups(es).forEach(([lab, a]) => { const t = table([lab, "9M 2026", "Change"], a.map((e) => [[link(id("f", e.f)), typeof e.prem === "number" ? usd(e.prem) : "–", chg(e.chg)], why(e)])); t.classList.add("num"); out.push(t); });
    if (l.parent) { const has = new Set(es.map((e) => e.f)), w = d.entries.filter((e) => e.l === l.parent && !has.has(e.f) && passes(e, st.cuts)); if (w.length) out.push(head(`${l.parent} reported only as a whole`, w.length), chips(w.map((e) => [id("f", e.f)])), h("p", "sb-foot", `${n} is not confirmed or ruled out for these companies.`)); }
    return out;
  }
  // Remarks on a channel in the Distribution section of a company page.
  const said = (f, t) => (t.re ? (d.firms[f].md.match(/## Distribution\n([\s\S]*?)(?=\n## |$)/)?.[1] || "").split("\n").filter((l) => l.trim() && t.re.test(uncite(l))).map((l) => l.replace(/^\s*- /, "")) : []);
  const split2 = (r) => { const t = h("div", "sb-track two"), w = (v, c) => { const i = h("i", c); i.style.width = `${v}%`; if (v > 0) t.append(i); }; w(r.k === "is" ? r.v : r.lo); w(r.k === "is" ? 0 : r.v - r.lo, "with"); return t; };
  function traitView(n) {
    const t = TRAIT[n], by = traitFirms(d, n), fs = [...by.keys()].filter((f) => vis.on.has(id("f", f))), word = t.view === "mkt" ? "market" : "channel", out = [h("p", "sb-lead", t.one)];
    const a = fs.map((f) => [f, by.get(f), reach(n, f)]), sure = a.filter(([, , r]) => r).sort((x, y) => y[2].lo - x[2].lo || y[2].v - x[2].v || x[0].localeCompare(y[0])), no = a.filter(([, x, r]) => !r && !x.unsure), un = a.filter(([, x]) => x.unsure);
    if (sure.length) {
      const b = h("div", "sb-shares"); sure.forEach(([f, x, r]) => { const w = h("div", "sb-sharerow"); w.append(link(id("f", f)), split2(r), h("b", null, shareText(r)), h("small", null, r.pub ? "Published by the company" : r.big ? "Low end: three largest brokers, all wholesale" : `${x.mine.length} of ${x.of} lines`)); w.addEventListener("click", (ev) => { if (!ev.target.closest("button")) select(id("f", f)); }); b.append(w); });
      out.push(head(`Share of company premium: ${n}`, sure.length), b, h("p", "sb-foot", `Solid: lines with no other ${word} listed. Striped: lines also using another ${word}, or premium not split by line, so the exact share is not known. Calculated from the ${word}s listed for each line.`));
    }
    if (un.length) { out.push(head("Broker type not stated", un.length)); un.forEach(([f]) => { const w = h("div", "sb-said"); w.append(link(id("f", f)), note(`Filings say independent brokers, without wholesale or retail. ${d.firms[f].md.match(/## Distribution\n- (.*)/)?.[1] || ""}`)); out.push(w); }); }
    if (no.length) out.push(head("Share not disclosed", no.length), chips(no.map(([f, x]) => [id("f", f), `${x.mine.length} of ${x.of} lines`])));
    const words = Object.keys(d.firms).filter((f) => vis.on.has(id("f", f))).map((f) => [f, said(f, t)]).filter(([f, l]) => l.length && !by.get(f)?.unsure).sort((x, y) => /\d%/.test(y[1].join()) - /\d%/.test(x[1].join()) || x[0].localeCompare(y[0]));
    if (words.length) { out.push(head("In company filings and calls", words.length)); words.forEach(([f, l]) => { const w = h("div", "sb-said"); w.append(link(id("f", f)), note(l.join("\n\n"))); out.push(w); }); }
    return out;
  }
  function topic(i) {
    const n = nameOf(i), out = [];
    if (kindOf(i) === "m") { const m = d.models.find((x) => x.name === n), fs = m.firms.filter((f) => vis.on.has(id("f", f))).sort(bySize); out.push(h("p", "sb-lead", m.note), head("Companies", fs.length), sizeTable(fs, "Description", (f) => d.firms[f].short, true), ...(sizeMax ? [sizeNote()] : []), h("p", "sb-foot", "Grouping is a reading of the filings, not a company disclosure.")); const p = h("p", "sb-foot"); p.append(btn("sb-link", "Open the full firm comparison", () => select(id("c", "Firm comparison")))); out.push(p); }
    else { const p = d.places[n], a = Object.entries(p.links).filter(([f]) => vis.on.has(id("f", f))), up = g.ix[i].parent, kids = g.kids[n] || [];
      if (up) { const q = h("p", "sb-path"); q.append(link(id("p", up)), ` › ${n}`); out.push(q); }
      out.push(h("p", "sb-lead", p.view === "risk" ? `Location of the insured risk: ${n}.` : `Place where the business is written: ${n}. The insured risk can sit elsewhere.`), ...(kids.length ? [head("States inside", kids.length), chips(kids.map((k) => [id("p", k), String(Object.keys(d.places[k].links).length)])), h("p", "sb-foot", "States with a page in the library. Other states are in the full profile.")] : []), head("Companies", a.length), sizeTable(a.map(([f]) => f), p.view === "risk" ? "Share or amount" : "Role", (f) => p.links[f]), ...(sizeMax ? [sizeNote()] : []), h("p", "sb-foot", "Shares use different bases. The full profile states the basis for each company.")); }
    return out;
  }
  function compare() {
    const p = pinned(), out = [], dash = `A dash means no evidence in the sources read${vis.cut ? ", or removed by the filters above" : ""}.`;
    if (!p.T.length) {
      const ls = Object.keys(d.lines).map((l) => [l, p.firms.map((f) => d.entries.find((e) => e.f === f && e.l === l && passes(e, st.cuts)))]).filter(([, a]) => a.some(Boolean)).sort((a, b) => b[1].filter(Boolean).length - a[1].filter(Boolean).length), shared = ls.filter(([, a]) => a.every(Boolean)).length;
      if (g.dist) {
        const F = p.firms, box = h("div", "sb-mixes"); F.forEach((f) => box.append(mixRow(f, "", mixBasis(f), true))); out.push(head("Premium mix"), mixKey(F), box);
        if (sc && F.length === 2) { const x = sc.pair(...F), t = table(["Closeness", "Weight", "Score"], [...PARTS.filter(([k]) => k in x.p).map(([k, l, w]) => [[l, `${Math.round(w * 100)}%`, `${Math.round(x.p[k])}%`]]), [["Total", "", `${Math.round(x.v)}%`]]]); t.classList.add("last"); out.push(t); }
        else if (sc) out.push(table(["Closeness", ...F], F.map((a) => [[link(id("f", a)), ...F.map((b) => (a === b ? "–" : `${Math.round(sc.pair(a, b).v)}%`))]])));
        else if (F.length === 2) { const x = mixCommon(d, ...F); out.push(h("p", "sb-size", `Premium mix in common: ${Math.round(x.v)}%`)); }
        else out.push(table(["In common", ...F], F.map((a) => [[link(id("f", a)), ...F.map((b) => (a === b ? "–" : `${Math.round(mixCommon(d, a, b).v)}%`))]])));
        const all = MIX.flatMap(([m]) => [...new Set(F.flatMap((f) => d.firms[f].mix.rows.filter((r) => r[1] === m).map((r) => r[0])))]), of = (f, l) => d.firms[f].mix.rows.find((r) => r[0] === l)?.[2];
        out.push(table(["Share by line", ...F], all.map((l) => [[l, ...F.map((f) => (of(f, l) ? `${of(f, l).toFixed(1)}%` : "–"))]])), h("p", "sb-foot", "Periods and premium bases differ by company, so only shares are compared."), head("Lines of business"));
      }
      out.push(h("p", "sb-lead", `${plural(shared, "line")} in common.`), table(["Line of business", ...p.firms], ls.map(([l, a]) => [[link(id("l", l)), ...a.map((e) => (e ? (hasShare(d) ? (shareOf(d, e.f, l) ? shareText(shareOf(d, e.f, l)) : "Written") : typeof e.prem === "number" ? money(e) : "Written") : "–"))]])), h("p", "sb-foot", `${hasShare(d) ? "Share of company premium. Written: share not disclosed." : "Net and gross premium are not comparable."} ${dash}`));
    } else if (p.C.length) out.push(table(["Company", ...p.T.map(nameOf)], p.C.map((c) => [[link(c), ...p.sets.map((s) => (s.has(nameOf(c)) ? "Yes" : "–"))]])), h("p", "sb-foot", dash));
    else out.push(head("Companies in all of the pinned items", p.firms.length), p.firms.length ? table(["Company", "Description"], p.firms.map((f) => [[link(id("f", f)), d.firms[f].short]])) : h("p", "sb-lead", "No company sits in all of the pinned items."));
    return out;
  }
  function home() {
    if (st.show === "f") return [h("p", "sb-lead", "Select a company to see its lines, places and business model."), head("Companies", [...vis.on].filter((i) => kindOf(i) === "f").length), sizeTable(Object.keys(d.firms).filter((f) => vis.on.has(id("f", f))).sort(bySize), "Description", (f) => d.firms[f].short, true), ...(sizeMax ? [sizeNote()] : [])];
    const out = [h("p", "sb-lead", `${plural(Object.keys(d.firms).length, "company", "companies")}, ${Object.keys(d.lines).length} lines of business and ${g.nodes.filter((x) => x.k === "p" && !x.parent).length} places, connected. Select any item to see the companies in it.`), head("Lines of business")];
    Object.keys(d.lines).filter((l) => !d.lines[l].parent).forEach((p) => { const b = h("details", "sb-tree"), s = h("summary", null, p); s.append(h("span", null, plural(companiesIn(d, g, p, st.cuts).size, "company", "companies"))); b.append(s, chips([[id("l", p), "all"], ...(g.kids[p] || []).map((k) => [id("l", k), String(companiesIn(d, g, k, st.cuts).size)])])); out.push(b); });
    const ms = head("Business models");
    ["risk", "written"].forEach((v) => out.push(head(v === "risk" ? "Risk location" : "Place of writing"), placeChips(g.nodes.filter((x) => x.k === "p" && x.view === v).map((x) => [x.id, String(Object.keys(d.places[x.n].links).length)]))));
    out.push(ms, chips(d.models.map((m) => [id("m", m.name), String(m.firms.length)])));
    [["dist", "Distribution"], ["mkt", "Market"]].forEach(([v, l]) => { const a = g.nodes.filter((x) => x.k === "d" && x.view === v); if (a.length) out.push(head(l), chips(a.map((x) => [x.id, String(topicFirms(d, g, x.id, st.cuts).size)]))); });
    return out;
  }
  function panel(sec) {
    const top = h("div", "sb-top"), body = h("div", "sb-body"), i = st.doc || st.sel, cmp = st.pins.length >= 2 && !st.doc && !st.sel, full = !st.doc && i && st.view === "full"; side.replaceChildren(top, body);
    grid.classList.toggle("wide", !!(full || st.doc));
    if (st.pins.length) { const p = h("div", "sb-pins"); p.append(h("span", null, "Pinned")); st.pins.forEach((x) => { const c = h("span", `sb-chip k-${kindOf(x)}`); c.append(h("i"), nameOf(x)); const r = btn("", "×", () => pin(x)); r.setAttribute("aria-label", `Unpin ${nameOf(x)}`); c.append(r); p.append(c); }); if (st.pins.length >= 2 && !cmp) p.append(btn("ghost", "Compare", () => { st.hist.push({ sel: st.sel, from: st.from, doc: st.doc, view: st.view }); st.sel = st.from = st.doc = null; if (st.layout === "network") cam.home = true; refresh(); })); top.append(p); }
    const row = h("div", "sb-row"), title = !i && !cmp ? (st.show === "f" ? "Companies" : "Characteristics") : cmp ? "Comparison" : st.doc ? (kindOf(i) === "s" ? `Sources: ${nameOf(i)}` : nameOf(i)) : i ? nameOf(i) : "Library";
    if (st.hist.length) row.append(btn("ghost", "Back", back)); const tt = h("h3", null, title); if (i && kindOf(i) === "f") tt.append(h("span", null, d.firms[nameOf(i)].tk)); row.append(tt); top.append(row);
    if (i && !st.doc) {
      const r2 = h("div", "sb-row"), n = g.ix[i]; r2.append(h("span", `sb-kind k-${n.k}`, n.k === "p" ? (n.view === "risk" ? "Risk location" : "Place of writing") : kindName(n))); const has = st.pins.includes(i); r2.append(btn("ghost", has ? "Unpin" : "Pin to compare", () => pin(i)));
      if (n.k !== "m" && n.k !== "d") { const tg = h("div", "toggle"); [["summary", "Summary"], ["full", "Full profile"]].forEach(([k, t]) => tg.append(btn(st.view === k ? "on" : "", t, () => { st.view = k; refresh(); }))); r2.append(tg); } top.append(r2);
    }
    if (st.doc) { const m = h("div", "sb-md"); renderNote(m, kindOf(i) === "s" ? d.sources[nameOf(i)] : d.comparison, go); body.append(m); }
    else if (full && !"md".includes(kindOf(i))) { const m = h("div", "sb-md"), n = nameOf(i), k = kindOf(i); renderNote(m, k === "f" ? d.firms[n].md : k === "l" ? d.lines[n].md : d.places[n].md, go); body.append(m); }
    else body.append(...(cmp ? compare() : !i ? home() : kindOf(i) === "f" ? company(nameOf(i)) : kindOf(i) === "l" ? lineView(nameOf(i)) : kindOf(i) === "d" ? traitView(nameOf(i)) : topic(i)));
    if (st.from && st.sel && !st.doc && !cmp) { body.prepend(connectionCard()); if (kindOf(st.sel) !== "f") [...body.querySelectorAll(":scope > .sb-tw td:first-child .sb-link")].filter((x) => x.textContent === nameOf(st.from)).forEach((x) => x.closest("tr").classList.add("sb-me")); }
    body.scrollTop = 0; if (sec) { const t = [...body.querySelectorAll("[data-sec]")].find((x) => x.dataset.sec.toLowerCase() === sec.toLowerCase()); if (t) { t.classList.add("sb-hit"); body.scrollTop = t.offsetTop - body.offsetTop - 8; } }
  }

  // ----- search -----
  let hits = [], at = -1;
  const leaders = (l) => { if (!hasShare(d)) return ""; const a = [...companiesIn(d, g, l).keys()].map((f) => [f, shareOf(d, f, l)]).filter(([, s]) => s && s.k !== "most").sort((x, y) => y[1].v - x[1].v).slice(0, 3); return a.length ? ` · ${a.map(([f, s]) => `${f} ${pct(s.v)}`).join(", ")}` : ""; };
  function searchFor(q) {
    q = q.trim().toLowerCase(); if (!q) return [];
    const score = (n) => { const nm = n.n.toLowerCase(), tk = n.k === "f" ? d.firms[n.n].tk.toLowerCase() : "", al = ALIAS[n.id] || ""; return tk === q || nm === q ? 0 : nm.startsWith(q) ? 1 : tk.startsWith(q) ? 2 : nm.split(/[\s,&-]+/).some((w) => w.startsWith(q)) || ` ${al}`.includes(` ${q}`) ? 3 : nm.includes(q) ? 4 : 9; };
    const a = g.nodes.map((n) => [score(n), n]).filter(([s]) => s < 9).sort((x, y) => x[0] - y[0] || (x[1].parent ? 1 : 0) - (y[1].parent ? 1 : 0)).slice(0, 9).map(([, n]) => ({ id: n.id, sub: n.k === "f" ? `${d.firms[n.n].tk} · ${d.firms[n.n].short}` : n.k === "l" ? `${n.parent || "Main line"} · ${plural(companiesIn(d, g, n.n).size, "company", "companies")}${leaders(n.n)}` : n.parent ? `${KIND[n.k]} · ${n.parent}` : n.k === "d" ? `${kindName(n)} · ${plural(topicFirms(d, g, n.id).size, "company", "companies")}` : KIND[n.k] }));
    if (q.length >= 3 && a.length < 9) { const seen = new Set(a.map((x) => x.id)); const text = (s) => s.replace(/\(\[\[Sources[^\]]*\]\]\)/g, "").replace(/\[\[(?:[A-Z][\w ]* - )?([^\]|#]*)[^\]|]*(?:\|([^\]]*))?\]\]/g, (_, x, y) => y || x).replace(/[*#|]+/g, " ").replace(/\s+/g, " ");
      for (const n of g.nodes) { if (a.length >= 12) break; const md = n.k === "f" ? d.firms[n.n].md : n.k === "l" ? d.lines[n.n].md : n.k === "p" ? d.places[n.n].md : ""; if (seen.has(n.id) || !md) continue; const t = text(md), k = t.toLowerCase().indexOf(q); if (k >= 0) a.push({ id: n.id, sub: `…${t.slice(Math.max(0, k - 30), k + q.length + 50).trim()}…`, full: true }); } }
    return a;
  }
  function drop() { list.replaceChildren(...hits.map((x, i) => { const o = h("div", `sb-opt k-${kindOf(x.id)}`); o.id = `sbo${i}`; o.setAttribute("role", "option"); o.setAttribute("aria-selected", String(i === at)); o.append(h("i"), h("strong", null, nameOf(x.id)), h("span", null, x.sub)); o.addEventListener("pointerdown", (e) => { e.preventDefault(); take(x); }); return o; })); if (!hits.length && inp.value.trim()) list.append(h("div", "sb-none", "No match in the library")); const open = !!inp.value.trim(); list.classList.toggle("hidden", !open); inp.setAttribute("aria-expanded", String(open)); at >= 0 ? inp.setAttribute("aria-activedescendant", `sbo${at}`) : inp.removeAttribute("aria-activedescendant"); }
  function take(x) { inp.value = ""; hits = []; drop(); st.view = x.full ? "full" : "summary"; if (x.id === st.sel && !st.doc) { st.from = null; refresh(); } else select(x.id, null, true); }
  inp.addEventListener("input", () => { hits = searchFor(inp.value); at = hits.length ? 0 : -1; drop(); });
  inp.addEventListener("keydown", (e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (hits.length) at = (at + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length; drop(); } else if (e.key === "Enter" && hits[at]) { e.preventDefault(); take(hits[at]); } else if (e.key === "Escape") { inp.value = ""; hits = []; drop(); } });
  inp.addEventListener("blur", () => { list.classList.add("hidden"); inp.setAttribute("aria-expanded", "false"); }); inp.addEventListener("focus", () => { if (inp.value) drop(); });

  function measure() { const b = plot.getBoundingClientRect(); if (!b.width) return; W = b.width; H = b.height; const r = window.devicePixelRatio || 1; cv.width = W * r; cv.height = H * r; loop(); }
  new ResizeObserver(measure).observe(plot);
  function refresh(sec) {
    look = isDark() ? DARK : LIGHT; vis = visible(); hl = highlight(); if (traits() || flat()) cam.home = true; else if (!hl && st.layout === "network" && Math.abs(cam.pitch) < 0.01) { cam.home = false; cam.pitch = 0.28; } controls(); panel(typeof sec === "string" ? sec : null);
    cv.setAttribute("aria-label", `Map of connections${st.sel ? `, ${nameOf(st.sel)} selected, ${hl.set.size - 1} linked items listed in the details panel` : ""}`); measure();
  }
  return {
    get data() { return d; },
    setData(x) { d = x; sc = null; g = buildGraph(d); pos = { network: networkLayout(g), firms: companyLayout(g), planes: planeLayout(g) }; cur.clear(); Object.assign(st, { sel: null, from: null, doc: null, pins: [], hist: [] }); },
    show() {
      if (!d) return; const s = sizes(); size$ = {}; net$ = new Set(); sizeLabel = s?.label || "";
      if (s) Object.entries(d.firms).forEach(([n, f]) => { const t = Object.keys(TICKER).find((k) => TICKER[k] === f.tk) || f.tk, v = s.by[t] ?? s.by[f.tk]; if (typeof v === "number" && v > 0) { size$[n] = v; if (s.net?.includes(t) || s.net?.includes(f.tk)) net$.add(n); } });
      sizeMax = Math.max(0, ...Object.values(size$)); d.entries.forEach((e) => { e.band = bandOf(size$[e.f]); }); if (!sizeMax) st.cuts.band = "";
      const now = JSON.stringify(size$); if (sc === null || now !== seen$) { seen$ = now; sc = scorer(d, size$); if (sc) { closeness(g, sc); pos.firms = companyLayout(g, (a, b) => (dot(a, 34) + dot(b, 34) + 16) / 330); cur.clear(); } }
      refresh();
    },
    command(raw) { // command line: a ticker or the name of a company, line or place opens it here
      if (!d) return null; const q = raw.trim(), t = TICKER[q.toUpperCase()] || q.toUpperCase(), f = Object.keys(d.firms).find((k) => d.firms[k].tk === t); if (f) { select(id("f", f), null, true); return f; }
      if (q.length < 4 || /^(help|light)$/i.test(q)) return null; const x = searchFor(q).find((y) => !y.full); if (!x) return null; select(x.id, null, true); return nameOf(x.id);
    },
    select, pin, state: st,
  };
}
