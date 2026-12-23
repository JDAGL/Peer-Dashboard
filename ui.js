// Interface behaviour shared by every tab: keyboard sorting, keyboard focus kept after a redraw, busy buttons.
// Looks after presentation only; it never reads or changes the data.

const SORT_TH = '#head th[data-k], th[style*="cursor: pointer"]';
const REDRAWN = `${SORT_TH}, .toggle button`;

// Run fn while a button shows its busy label. The two labels share one grid cell, so the button keeps its width.
export async function whileBusy(button, fn) {
  if (button.getAttribute("aria-busy") === "true") return;
  button.setAttribute("aria-busy", "true"); button.disabled = true;
  try { return await fn(); }
  finally { button.removeAttribute("aria-busy"); button.disabled = false; }
}

export function initUi(root) {
  let last = null; // the control just used, by position, so focus can return to it after a redraw
  const remember = (e) => {
    const el = e.target.closest?.(REDRAWN), section = el?.closest("section");
    last = el && section ? { section, sel: el.matches("th") ? SORT_TH : ".toggle button", i: 0, el } : null;
    if (last) last.i = [...section.querySelectorAll(last.sel)].indexOf(el);
  };
  root.addEventListener("click", remember, true);

  root.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    if (!e.target.matches?.(SORT_TH)) return;
    e.preventDefault(); if (!e.repeat) e.target.click();
  });

  const refresh = () => {
    root.querySelectorAll(SORT_TH).forEach((th) => {
      if (th.tabIndex !== 0) th.tabIndex = 0;
      const t = th.textContent.trim(), dir = t.endsWith("▲") ? "ascending" : t.endsWith("▼") ? "descending" : "none";
      if (th.getAttribute("aria-sort") !== dir) th.setAttribute("aria-sort", dir);
    });
    root.querySelectorAll(".toggle button").forEach((b) => {
      const on = String(b.classList.contains("on"));
      if (b.getAttribute("aria-pressed") !== on) b.setAttribute("aria-pressed", on);
    });
    if (last && !last.el.isConnected) {
      if (document.activeElement === document.body) last.section.querySelectorAll(last.sel)[last.i]?.focus({ preventScroll: true });
      last = null;
    }
  };
  new MutationObserver(refresh).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  refresh();
}
