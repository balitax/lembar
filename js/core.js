/* Lembar — utilitas bersama */
window.L = (() => {
  "use strict";
  const hasChrome = typeof chrome !== "undefined" && chrome.storage && chrome.storage.local;

  const store = {
    async get(keys) {
      if (hasChrome) return chrome.storage.local.get(keys);
      const out = {};
      for (const k of keys) {
        const v = localStorage.getItem("lembar:" + k);
        if (v != null) out[k] = JSON.parse(v);
      }
      return out;
    },
    async set(obj) {
      if (hasChrome) return chrome.storage.local.set(obj);
      for (const k in obj) localStorage.setItem("lembar:" + k, JSON.stringify(obj[k]));
    },
    async remove(keys) {
      keys = [].concat(keys);
      if (hasChrome) return chrome.storage.local.remove(keys);
      keys.forEach((k) => localStorage.removeItem("lembar:" + k));
    }
  };

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const debounce = (fn, ms) => {
    let t;
    const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
    d.flush = () => { clearTimeout(t); return fn(); };
    return d;
  };
  const safeName = (s) => (s || "dokumen").replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, " ").trim().slice(0, 120) || "dokumen";

  const tt = (x) => (L.t ? L.t(x) : x);
  const confirmL = (m) => window.confirm(tt(m));
  let toastTimer;
  function toast(msg, ms = 2200) {
    const el = $("#toast");
    el.textContent = tt(msg);
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), ms);
  }

  function busy(text) {
    const el = $("#busy");
    if (text === false) { el.hidden = true; return; }
    $("#busyText").textContent = tt(text || "Memproses…");
    el.hidden = false;
  }

  function download(name, data, type) {
    const blob = data instanceof Blob ? data : new Blob([data], { type });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  /** Dialog input sederhana: fields = [{name, label, value, type, placeholder}] */
  function ask(title, fields, okText = "OK") {
    const dlg = $("#promptDialog");
    $("#promptTitle").textContent = tt(title);
    $("#promptOk").textContent = tt(okText);
    $("#promptFields").innerHTML = fields.map((f) => `
      <label class="field">${esc(tt(f.label))}
        <input name="${f.name}" type="${f.type || "text"}" value="${esc(f.value || "")}" placeholder="${esc(tt(f.placeholder || ""))}" autocomplete="off">
      </label>`).join("");
    return new Promise((resolve) => {
      dlg.returnValue = "";
      dlg.showModal();
      const first = $("input", dlg);
      if (first) { first.focus(); first.select(); }
      dlg.addEventListener("close", function onClose() {
        dlg.removeEventListener("close", onClose);
        if (dlg.returnValue !== "ok") return resolve(null);
        const out = {};
        $$("input", dlg).forEach((i) => (out[i.name] = i.value));
        resolve(out);
      });
    });
  }

  const readAs = (file, how) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r[how](file);
  });

  function rgbToHex(c) {
    if (!c) return null;
    if (c.startsWith("#")) return c.length === 4 ? "#" + [...c.slice(1)].map((x) => x + x).join("") : c.slice(0, 7);
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    if (p.length === 4 && p[3] === 0) return null;
    return "#" + p.slice(0, 3).map((n) => Math.round(n).toString(16).padStart(2, "0")).join("");
  }

  return { confirm: confirmL, hasChrome, store, $, $$, uid, esc, debounce, safeName, toast, busy, download, ask, readAs, rgbToHex };
})();
