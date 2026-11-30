/* Lembar — internasionalisasi (English default, Bahasa Indonesia, العربية).
   Teks sumber di HTML/JS berbahasa Indonesia; kamus (i18n-data.js) memetakannya ke bahasa lain.
   Teks diterjemahkan langsung di DOM, dan perubahan DOM berikutnya dipantau MutationObserver. */
L.i18n = (() => {
  "use strict";
  const DATA = window.LEMBAR_I18N || { dict: {}, patterns: [] };
  const LANGS = {
    en: { idx: 0, name: "English", locale: "en-US", dir: "ltr" },
    id: { idx: -1, name: "Bahasa Indonesia", locale: "id-ID", dir: "ltr" },
    ar: { idx: 1, name: "العربية", locale: "ar-u-nu-latn", dir: "rtl" }
  };
  const KEY = "lembar:lang";
  let lang = "en";
  try { const v = localStorage.getItem(KEY); if (LANGS[v]) lang = v; } catch (e) {}

  const norm = (s) => String(s).replace(/\s+/g, " ").trim();
  // bagian yang bukan teks antarmuka (isi dokumen, balasan AI, nama dokumen, dsb.)
  const EXCL = "[data-no-i18n], .editor, .hf, .hf-ov, .pdf-page, .pp-page, .msg--bot, .msg--user, .edit-card__body, .diff, textarea, script, style, #docName, .recent .r-main b, .toc, .klip-svg";
  const ATTRS = ["title", "placeholder", "aria-label", "data-placeholder", "alt"];

  function tr(s) {
    if (typeof s !== "string" || lang === "id") return s;
    const key = norm(s);
    if (!key) return s;
    const idx = LANGS[lang].idx;
    const lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0];
    const e = DATA.dict[key];
    if (e && e[idx]) return lead + e[idx] + trail;
    for (const pat of DATA.patterns) {
      const m = key.match(pat[0]);
      const tpl = pat[idx + 1];
      if (m && typeof tpl === "string" && tpl) return lead + tpl.replace(/\$(\d)/g, (_, i) => (m[i] === undefined ? "" : m[i])) + trail;
    }
    return s;
  }

  const textRec = new WeakMap(), attrRec = new WeakMap(), brRec = new WeakMap();
  const excluded = (el) => !el || !!(el.closest && el.closest(EXCL));

  function applyText(node) {
    const par = node.parentElement;
    if (!par || excluded(par) || !node.data.trim()) return;
    const rec = textRec.get(node);
    const src = rec && node.data === rec.out ? rec.orig : node.data;
    const out = tr(src);
    if (out !== node.data) node.data = out;
    if (out !== src || rec) textRec.set(node, { orig: src, out });
  }
  function applyAttr(el, name) {
    if (!el.hasAttribute || !el.hasAttribute(name)) return;
    if (el.closest && el.closest("script,style")) return;
    let recs = attrRec.get(el);
    if (!recs) { recs = {}; attrRec.set(el, recs); }
    const cur = el.getAttribute(name), rec = recs[name];
    const src = rec && cur === rec.out ? rec.orig : cur;
    const out = tr(src);
    if (out !== cur) el.setAttribute(name, out);
    if (out !== src || rec) recs[name] = { orig: src, out };
  }
  // elemen dengan <br> diterjemahkan sebagai satu kalimat: "Baris di<br>atas"
  function brKey(el) { return [...el.childNodes].map((n) => (n.nodeName === "BR" ? "<br>" : n.textContent)).join("").split("<br>").map(norm).join("<br>"); }
  function applyBr(el) {
    const rec = brRec.get(el);
    const cur = brKey(el);
    const src = rec && cur === rec.out ? rec.orig : cur;
    const out = tr(src);
    if (out !== cur) {
      el.textContent = "";
      out.split("<br>").forEach((part, i) => { if (i) el.appendChild(document.createElement("br")); el.appendChild(document.createTextNode(part)); });
    }
    if (out !== src || rec) brRec.set(el, { orig: src, out });
  }
  const isBrLabel = (el) => el.querySelector(":scope > br") && [...el.children].every((c) => c.nodeName === "BR");

  function walk(node) {
    if (node.nodeType === 3) { applyText(node); return; }
    if (node.nodeType !== 1) return;
    if (/^(SCRIPT|STYLE|SVG|CANVAS)$/i.test(node.nodeName)) return;
    ATTRS.forEach((a) => applyAttr(node, a));          // atribut tetap diterjemahkan walau elemennya area isi
    if (excluded(node)) return;
    if (isBrLabel(node)) { applyBr(node); return; }
    node.childNodes.forEach(walk);
  }

  const mo = new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === "characterData") applyText(m.target);
      else if (m.type === "attributes") applyAttr(m.target, m.attributeName);
      else m.addedNodes.forEach((n) => { if (n.nodeType === 1 || n.nodeType === 3) { if (n.nodeType === 1 && n.parentElement && isBrLabel(n.parentElement)) applyBr(n.parentElement); else walk(n); } });
    }
  });
  function start() {
    mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  function chrome() {
    const d = document.documentElement, l = LANGS[lang];
    d.lang = lang; d.dir = l.dir; d.dataset.lang = lang;
    const st = document.getElementById("stLang");
    if (st) st.textContent = l.name;
    $$all("[data-lang]").forEach((b) => b.classList.toggle("on", b.dataset.lang === lang));
    const ed = document.getElementById("editor");
    if (ed) ed.lang = lang;
  }
  const $$all = (s) => [...document.querySelectorAll(s)];

  function set(next) {
    if (!LANGS[next]) return;
    lang = next;
    try { localStorage.setItem(KEY, lang); } catch (e) {}
    mo.disconnect();
    chrome();
    walk(document.body);
    start();
    document.dispatchEvent(new CustomEvent("lembar:lang", { detail: lang }));
  }

  // pilihan bahasa di bilah judul
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-lang]");
    if (!b) return;
    $$all(".dd-menu.open").forEach((m) => m.classList.remove("open"));
    $$all("[data-dd][aria-expanded='true']").forEach((x) => x.setAttribute("aria-expanded", "false"));
    set(b.dataset.lang);
  });

  chrome();
  walk(document.body);
  start();

  return {
    t: tr, set,
    get lang() { return lang; },
    get dir() { return LANGS[lang].dir; },
    get locale() { return LANGS[lang].locale; },
    get langName() { return LANGS[lang].name; },
    // padanan nama menu untuk dipakai asisten AI
    menuNames(keys) { return lang === "id" ? "" : keys.filter((k) => tr(k) !== k).map((k) => `${k} = ${tr(k)}`).join(", "); }
  };
})();
L.t = (s) => L.i18n.t(s);
Object.defineProperty(L, "locale", { get: () => L.i18n.locale });
