/* =========================================================
   Solve-sheet layout engine
   ---------------------------------------------------------
   Lays an exam out on A4 pages in 3 columns and automatically picks the
   LARGEST font size that still fits:   max 50 questions per page
   (so 100 questions  =  2 pages).

   If the full explanations cannot fit at a readable size, the explanations
   are shortened step by step (full -> short -> very short -> none) until the
   text is at least MIN_FS px. The user can also force a mode from the toolbar.
   ========================================================= */

const PER_PAGE = 50;     // hard limit: 100 questions = 2 pages
const COLS = 3;
const FS_MAX = 9.6;      // px
const FS_MIN_AUTO = 7.0; // px - below this the auto mode shortens explanations
const FS_MIN_HARD = 5.6; // px - absolute floor
const FS_STEP = 0.1;

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
export const toBn = (n) => String(n).replace(/\d/g, d => BN_DIGITS[d]);

const esc = (s) => { const d = document.createElement("div"); d.textContent = s == null ? "" : String(s); return d.innerHTML; };

function htmlToText(html) {
  const d = document.createElement("div");
  d.innerHTML = html || "";
  return (d.textContent || "").replace(/\s+/g, " ").trim();
}

/** explanation variants -------------------------------------------------- */
function explanationHtml(q, mode) {
  const full = q.explanation || "";
  if (!full || mode === "none") return "";
  if (mode === "full") return full;
  let t = htmlToText(full).replace(/^জেনে রাখো\s*[:：]\s*/, "");
  const limit = mode === "short" ? 110 : 60; // "short" | "tiny"
  // keep a trailing "[reference]" out of the cut so the body gets the room
  const refMatch = t.match(/\s*\[[^\]]*\]\s*$/);
  let body = refMatch ? t.slice(0, refMatch.index) : t;
  if (body.length > limit) {
    body = body.slice(0, limit);
    const sp = body.lastIndexOf(" ");
    if (sp > limit * 0.6) body = body.slice(0, sp);
    body = body.replace(/[\s,;:\-–।]+$/, "") + "…";
  }
  return esc(body);
}

function blockHtml(q, i, mode) {
  const labels = ["A", "B", "C", "D"];
  const opts = labels.filter(k => q.options && q.options[k] !== undefined).map(k =>
    `<span class="o${k === q.correct_answer ? " c" : ""}"><b>${k}.</b> ${q.options[k]}</span>`
  ).join(" ");
  const ex = explanationHtml(q, mode);
  return `
    <div class="q">
      ${q.uddipok ? `<div class="ud">${q.uddipok}</div>` : ""}
      <div class="qt"><span class="qn">${toBn(i + 1)}.</span> ${q.question || ""}</div>
      <div class="qo">${opts}</div>
      ${ex ? `<div class="qe"><b>ব্যা:</b> ${ex}</div>` : ""}
    </div>`;
}

/** greedy column packing; returns array of index arrays or null */
function pack(heights, caps) {
  const cols = [[]];
  let used = 0, c = 0;
  for (let i = 0; i < heights.length; i++) {
    const h = heights[i];
    if (h > caps[c]) return null;
    if (used + h > caps[c]) {
      c++; used = 0;
      if (c >= caps.length) return null;
      if (h > caps[c]) return null;
      cols.push([]);
    }
    cols[c].push(i);
    used += h;
  }
  while (cols.length < caps.length) cols.push([]);
  return cols;
}

/**
 * Renders the solve sheet into `root`.
 * @param {HTMLElement} root
 * @param {object} exam  (normalised exam: title, courseName, duration, questions[])
 * @param {{mode?: "auto"|"full"|"short"|"tiny"|"none"}} opts
 * @returns {{pages:number, fontSize:number, mode:string, questions:number}}
 */
export async function renderSheet(root, exam, opts = {}) {
  const requested = opts.mode || "auto";
  const qs = exam.questions;
  const n = qs.length;
  const pages = Math.max(1, Math.ceil(n / PER_PAGE));

  if (document.fonts && document.fonts.load) {
    try { await Promise.all([document.fonts.load("12px SolaimanLipi"), document.fonts.ready]); } catch (e) { /* ignore */ }
  }

  // ---------- page skeletons ----------
  root.innerHTML = "";
  const stack = document.createElement("div");
  stack.className = "sheet-stack";
  const headHtml = `
    <div class="sheet-head">
      <div class="sh-brand">MAHIN'S CLASSROOM</div>
      <div class="sh-title">${esc(exam.title || "পরীক্ষা")}${exam.courseName ? ` <small>— ${esc(exam.courseName)}</small>` : ""}</div>
      <div class="sh-meta">প্রশ্ন ${toBn(n)} • সময় ${toBn(exam.duration || 0)} মিনিট • সমাধান শীট</div>
    </div>`;
  const wm = Array.from({ length: 70 }).map(() => `<span>©MAHIN'S CLASSROOM</span>`).join("");

  const pageEls = [];
  for (let p = 0; p < pages; p++) {
    const page = document.createElement("section");
    page.className = "sheet-page";
    page.innerHTML = `
      <div class="sheet-wm">${wm}</div>
      ${p === 0 ? headHtml : ""}
      <div class="sheet-cols">${Array.from({ length: COLS }).map(() => `<div class="col"></div>`).join(`<div class="sep"></div>`)}</div>
      <div class="sheet-foot">©MAHIN'S CLASSROOM &nbsp;•&nbsp; পৃষ্ঠা ${toBn(p + 1)} / ${toBn(pages)}</div>`;
    stack.appendChild(page);
    pageEls.push(page);
  }
  root.appendChild(stack);

  const colEls = pageEls.flatMap(p => Array.from(p.querySelectorAll(".col")));
  const colW = colEls[0].getBoundingClientRect().width;
  const baseCaps = colEls.map(c => c.getBoundingClientRect().height);

  // ---------- measuring box ----------
  const meter = document.createElement("div");
  meter.className = "sheet-meter";
  meter.style.width = colW + "px";
  root.appendChild(meter);

  const modes = requested === "auto" ? ["full", "short", "tiny", "none"] : [requested];

  function tryFit(mode, capScale) {
    meter.innerHTML = qs.map((q, i) => `<div class="qwrap">${blockHtml(q, i, mode)}</div>`).join("");
    const wraps = Array.from(meter.children);
    const caps = baseCaps.map(h => h * capScale);
    const floor = (requested === "auto") ? FS_MIN_AUTO : FS_MIN_HARD;
    for (let fs = FS_MAX; fs >= FS_MIN_HARD - 1e-6; fs -= FS_STEP) {
      if (fs < floor - 1e-6 && requested === "auto") break;
      meter.style.setProperty("--fs", fs.toFixed(2) + "px");
      const heights = wraps.map(w => w.getBoundingClientRect().height);
      const layout = pack(heights, caps);
      if (layout) return { fs, layout, mode };
    }
    return null;
  }

  let result = null;
  let capScale = 1;
  for (let attempt = 0; attempt < 6 && !result; attempt++) {
    for (const mode of modes) {
      result = tryFit(mode, capScale);
      if (result) break;
    }
    if (!result && requested === "auto") {
      // nothing fits at the floor size — last resort: no explanations, hard floor
      meter.innerHTML = "";
      result = tryFitHard(capScale);
    }
    if (!result) break;

    // ---------- fill the real columns + verify nothing overflows ----------
    stack.style.setProperty("--fs", result.fs.toFixed(2) + "px");
    colEls.forEach(c => { c.innerHTML = ""; });
    result.layout.forEach((idxs, ci) => {
      colEls[ci].innerHTML = idxs.map(i => blockHtml(qs[i], i, result.mode)).join("");
    });
    const overflow = colEls.some(c => c.scrollHeight > c.clientHeight + 1);
    if (overflow) { result = null; capScale -= 0.035; }
  }

  function tryFitHard(scale) {
    meter.innerHTML = qs.map((q, i) => `<div class="qwrap">${blockHtml(q, i, "none")}</div>`).join("");
    const wraps = Array.from(meter.children);
    const caps = baseCaps.map(h => h * scale);
    for (let fs = FS_MAX; fs >= 4.5; fs -= FS_STEP) {
      meter.style.setProperty("--fs", fs.toFixed(2) + "px");
      const layout = pack(wraps.map(w => w.getBoundingClientRect().height), caps);
      if (layout) return { fs, layout, mode: "none" };
    }
    return null;
  }

  meter.remove();
  const info = result
    ? { pages, fontSize: Math.round(result.fs * 100) / 100, mode: result.mode, questions: n }
    : { pages, fontSize: 0, mode: "failed", questions: n };

  fitToScreen(root, stack);
  return info;
}

/** screen-only: scale the A4 stack down to fit narrow viewports (print resets it) */
export function fitToScreen(root, stack) {
  stack = stack || root.querySelector(".sheet-stack");
  if (!stack) return;
  const apply = () => {
    const first = stack.querySelector(".sheet-page");
    if (!first) return;
    stack.style.transform = "none";
    stack.style.height = "auto";
    const naturalW = first.offsetWidth;
    const cs = getComputedStyle(root.parentElement);
    const avail = root.parentElement.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const k = Math.min(1, avail / naturalW);
    if (k < 1) {
      stack.style.transformOrigin = "top left";
      stack.style.transform = `scale(${k})`;
      stack.style.height = (stack.scrollHeight * k) + "px";
      stack.style.width = naturalW + "px";
    } else {
      stack.style.width = "";
    }
    stack.dataset.scale = String(k);
  };
  apply();
  if (!stack._resizeBound) {
    stack._resizeBound = true;
    window.addEventListener("resize", apply);
    window.addEventListener("beforeprint", () => {
      stack.style.transform = "none"; stack.style.height = "auto"; stack.style.width = "";
    });
    window.addEventListener("afterprint", apply);
  }
}
