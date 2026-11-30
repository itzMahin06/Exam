/* =========================================================
   Bijoy (SutonnyMJ ANSI) -> Unicode Bangla converter
   ---------------------------------------------------------
   * bijoyToUnicode(str)   : plain-text conversion
   * convertRichHtml(html)  : converts ONLY the text that sits inside
                              <span style="font-family: SutonnyMJ"> ... </span>
                              (English / Times New Roman spans are untouched)
   * normalizeExam(exam)    : returns a copy of an exam whose question,
                              options, uddipok and explanation are Unicode
   The conversion is idempotent — already-Unicode text passes through.
   ========================================================= */

const REPH = "\uE000"; // temporary marker for  র্  (Bijoy "©")
const HAS = "\u09CD";  // hasanta / virama

/* Bijoy glyph  ->  Unicode.
   "Half forms" end with a hasanta (ন্), "sub-joined forms" start with one
   (্র, ্য, ্ব ...). Doubled hasantas are collapsed afterwards, so
   ¯ + ú  =  স্ + ্প  =  স্প  works for every combination. */
const MAP = {
  // independent vowels
  "A": "অ", "B": "ই", "C": "ঈ", "D": "উ", "E": "ঊ", "F": "ঋ",
  "G": "এ", "H": "ঐ", "I": "ও", "J": "ঔ",
  // consonants
  "K": "ক", "L": "খ", "M": "গ", "N": "ঘ", "O": "ঙ", "P": "চ", "Q": "ছ",
  "R": "জ", "S": "ঝ", "T": "ঞ", "U": "ট", "V": "ঠ", "W": "ড", "X": "ঢ",
  "Y": "ণ", "Z": "ত", "_": "থ", "`": "দ", "a": "ধ", "b": "ন", "c": "প",
  "d": "ফ", "e": "ব", "f": "ভ", "g": "ম", "h": "য", "i": "র", "j": "ল",
  "k": "শ", "l": "ষ", "m": "স", "n": "হ", "o": "\u09DC", "p": "\u09DD", "q": "\u09DF",
  "r": "ৎ", "s": "ং", "t": "ঃ", "u": "ঁ",
  // vowel signs
  "v": "া", "w": "ি", "x": "ী", "y": "ু", "z": "ু", "æ": "ু",
  "~": "ূ", "ƒ": "ূ", "‚": "ূ", "„": "ৃ", "…": "ৃ",
  "‡": "ে", "†": "ে", "ˆ": "ৈ", "‰": "ৈ", "Š": "ৗ",
  // phalas / explicit hasanta
  "¨": HAS + "য", "ª": HAS + "র", "Ö": HAS + "র", "«": HAS + "র",
  "&": HAS, "^": HAS + "ব", "¡": HAS + "ব", "¦": HAS + "ব", "Ÿ": HAS + "ব",
  "¬": HAS + "ল", "ø": HAS + "ল", "œ": HAS + "ন", "¥": HAS + "ম", "§": HAS + "ম",
  "ú": HAS + "প", "‹": HAS + "ক", "è": HAS + "ণ", "¢": HAS + "ভ",
  "’": HAS + "থ", "‘": "তু",
  // reph
  "©": REPH,
  // half forms (consonant + hasanta)
  "¯": "স" + HAS, "¤": "ম" + HAS, "š": "ন" + HAS, "›": "ন" + HAS,
  "™": "দ" + HAS, "®": "ষ" + HAS, "”": "চ" + HAS,
  // conjunct glyphs
  "ÿ": "ক্ষ", "¶": "ক্ষ", "³": "ক্ত", "µ": "ক্র", "Œ": HAS + "ক্র",
  "·": "ক্স", "±": "ক্ট", "²": "ক্ষ্ম", "¸": "গু", "¼": "ঙ্ক", "½": "ঙ্গ",
  "Î": "ত্র", "¿": "ত্র", "Ë": "ত্ত", "Í": "ত", "Ø": "দ্ব", "×": "দ্ধ",
  "ã": "ব্দ", "ß": "প্ত", "Ü": "ন্ধ", "Û": "ন্ড", "Ý": "ন্স", "Ð": "ণ্ড",
  "Ä": "ঞ্জ", "Þ": "প্ট", "í": "ল্প", "ï": "শু", "ð": "শ্চ", "ò": "ষ্ণ",
  "ó": "ষ্ট", "ô": "ষ্ঠ", "÷": "স্ট", "ü": "হৃ", "û": "হু",
  "Á": "জ্ঞ", "Â": "ঞ্চ", "Ã": "ঞ্ছ", "Å": "ঞ্ঝ", "Æ": "ট্ট", "È": "ড্ড",
  "É": "ণ্ট", "Ê": "ণ্ঠ", "Ì": "ত্থ", "Ï": "ত্ম",
  // quotes
  "Ò": "“", "Ó": "”", "Ô": "‘", "Õ": "’",
  // punctuation
  "|": "।",
  // digits
  "0": "০", "1": "১", "2": "২", "3": "৩", "4": "৪", "5": "৫", "6": "৬", "7": "৭", "8": "৮", "9": "৯"
};

// digits must not be overwritten by the conjunct entry "³" etc. (distinct keys, OK)

const CONS = "[\\u0995-\\u09B9\\u09DC\\u09DD\\u09DF\\u09CE]";
const CLUSTER_STICKY = new RegExp(CONS + "(?:\\u09CD" + CONS + ")*", "y");
const BN_RE = /[\u0980-\u09FF]/;
const BIJOY_HINT = /[‡†¨©„ÿ¯ÖªµÎ³]/g;

/** Convert a plain Bijoy string to Unicode. */
export function bijoyToUnicode(input) {
  if (!input) return "";
  let s = String(input).replace(/\u200e|\u200f/g, "");

  // 1) glyph mapping ("Av" is the only two-letter glyph)
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "A" && s[i + 1] === "v") { out += "আ"; i++; continue; }
    out += (MAP[ch] !== undefined) ? MAP[ch] : ch;
  }

  // 2) collapse doubled hasanta (half-form + sub-joined form)
  out = out.replace(/\u09CD{2,}/g, HAS);

  // 3) reph: "…cluster ©"  ->  "র্ cluster"
  while (out.indexOf(REPH) !== -1) {
    const idx = out.indexOf(REPH);
    let start = idx;
    // walk back over  C (hasanta C)*
    let j = idx - 1;
    if (j >= 0 && new RegExp("^" + CONS + "$").test(out[j])) {
      start = j;
      while (start - 2 >= 0 && out[start - 1] === HAS &&
             new RegExp("^" + CONS + "$").test(out[start - 2])) {
        start -= 2;
      }
    }
    out = out.slice(0, start) + "র" + HAS + out.slice(start, idx) + out.slice(idx + 1);
    // if no cluster was found the marker is simply replaced by "র্" in place
  }

  // 4) pre-base vowel signs (ি ে ৈ) move behind the cluster that follows
  let res = "";
  for (let i = 0; i < out.length; i++) {
    const ch = out[i];
    if (ch === "ি" || ch === "ে" || ch === "ৈ") {
      CLUSTER_STICKY.lastIndex = i + 1;
      const m = CLUSTER_STICKY.exec(out);
      if (m) { res += m[0] + ch; i += m[0].length; continue; }
    }
    res += ch;
  }

  // 5) split vowel signs rejoin:  ে + া = ো ,  ে + ৗ = ৌ
  res = res.replace(/\u09C7\u09BE/g, "\u09CB").replace(/\u09C7\u09D7/g, "\u09CC");

  // 6) chandrabindu goes AFTER the vowel sign in Unicode (দাঁত, not দঁাত)
  res = res.replace(/\u0981([\u09BE-\u09CC\u09D7]+)/g, "$1\u0981");

  return res;
}

/* ---------- HTML aware conversion ---------- */

function isBijoyFont(fontFamily) {
  return /sutonny\s*mj/i.test(fontFamily || "") && !/sutonny\s*omj/i.test(fontFamily || "");
}

function inheritedBijoy(node, root) {
  for (let el = node.parentElement; el && el !== root; el = el.parentElement) {
    const ff = el.style && el.style.fontFamily;
    if (ff) return isBijoyFont(ff);
  }
  return false;
}

/** Converts the Bijoy parts of an HTML snippet to Unicode (non-Bijoy parts untouched). */
export function convertRichHtml(html) {
  if (html === null || html === undefined || html === "") return "";
  const str = String(html);
  const tpl = document.createElement("template");
  tpl.innerHTML = str;
  const root = tpl.content;

  // pass 1: SutonnyMJ text. Word fragments are often split across several
  // adjacent spans (e.g. the "‡" kar sits alone in its own span), so we
  // convert whole *runs* of consecutive Bijoy text nodes at once.
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const allNodes = [];
  while (walker.nextNode()) allNodes.push(walker.currentNode);

  const nearestFont = (n) => {
    for (let el = n.parentElement; el; el = el.parentElement) {
      const ff = el.style && el.style.fontFamily;
      if (ff) return ff;
    }
    return "";
  };

  let run = [];
  const flush = () => {
    while (run.length && !run[run.length - 1].bijoy) run.pop(); // trailing neutrals stay untouched
    if (run.length) {
      const converted = bijoyToUnicode(run.map(r => r.node.nodeValue).join(""));
      run[0].node.nodeValue = converted;
      for (let i = 1; i < run.length; i++) run[i].node.nodeValue = "";
    }
    run = [];
  };

  allNodes.forEach(n => {
    const v = n.nodeValue || "";
    const bijoy = isBijoyFont(nearestFont(n));
    if (bijoy) run.push({ node: n, bijoy: true });
    else if (run.length && /^\s*$/.test(v)) run.push({ node: n, bijoy: false }); // whitespace joins a run
    else flush();
  });
  flush();

  // drop the Bijoy font from converted spans so SolaimanLipi (inherited) is used
  root.querySelectorAll("*").forEach(el => {
    const ff = el.style && el.style.fontFamily;
    if (ff && isBijoyFont(ff)) {
      el.style.removeProperty("font-family");
      if (!el.getAttribute("style")) el.removeAttribute("style");
    }
  });

  // pass 2: loose text that is obviously Bijoy but has no font wrapper
  const walker2 = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const loose = [];
  while (walker2.nextNode()) loose.push(walker2.currentNode);
  loose.forEach(n => {
    const v = n.nodeValue;
    if (!v || BN_RE.test(v)) return;
    const hints = v.match(BIJOY_HINT);
    if (hints && hints.length >= 2 && !inheritedBijoy(n, root)) {
      const par = n.parentElement;
      const ff = par && par.closest("[style*='font-family']");
      if (ff && !isBijoyFont(ff.style.fontFamily)) return; // explicit other font -> leave alone
      n.nodeValue = bijoyToUnicode(v);
    }
  });

  const wrap = document.createElement("div");
  wrap.appendChild(root);
  return wrap.innerHTML;
}

/** Returns a converted copy of one question object. */
export function normalizeQuestion(q) {
  if (!q) return q;
  const options = {};
  Object.keys(q.options || {}).forEach(k => { options[k] = convertRichHtml(q.options[k]); });
  return {
    ...q,
    question: convertRichHtml(q.question),
    uddipok: convertRichHtml(q.uddipok),
    explanation: convertRichHtml(q.explanation),
    options
  };
}

/** Returns a converted copy of a whole exam object. */
export function normalizeExam(exam) {
  if (!exam || !Array.isArray(exam.questions)) return exam;
  return { ...exam, questions: exam.questions.map(normalizeQuestion) };
}
