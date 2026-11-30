/* Lembar — Klip, maskot asisten berbentuk penjepit kertas (gambar orisinal; bentuk klip dari Feather Icons, MIT) */
L.klip = (() => {
  "use strict";
  const { $, $$, store } = L;
  const el = $("#klip"), body = $("#klipBody"), bubble = $("#klipBubble"), msg = $("#klipMsg"), acts = $("#klipActs");
  const pupils = $$(".klip-pupil", el);
  const cfg = { on: true, tips: true, greeted: false, done: [], shown: {} };
  let lastTip = 0, lastKey = Date.now(), hideTimer, stateTimer;

  const save = () => store.set({ klip: cfg });
  const app = () => $("#app");
  const panelOpen = () => !$("#aiPanel").hidden;

  // ---------- ekspresi ----------
  function state(s, ms) {
    clearTimeout(stateTimer);
    el.dataset.state = s;
    if (s !== "think") pupils.forEach((p) => (p.style.transform = ""));
    if (ms) stateTimer = setTimeout(() => (el.dataset.state = "idle"), ms);
  }
  const cheer = () => state("cheer", 900);

  // ---------- gelembung ucapan ----------
  function hideBubble() { bubble.hidden = true; clearTimeout(hideTimer); }
  function say(text, actions = [], { ttl = 15000 } = {}) {
    if (!cfg.on) return;
    msg.textContent = L.t(text);
    acts.innerHTML = "";
    actions.forEach((a) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = L.t(a.label);
      b.onclick = () => { hideBubble(); if (a.run) a.run(); };
      acts.appendChild(b);
    });
    bubble.hidden = false;
    if (el.dataset.state === "idle") state("talk", 1600);
    clearTimeout(hideTimer);
    if (ttl) hideTimer = setTimeout(hideBubble, ttl);
  }
  $("#klipX").addEventListener("click", hideBubble);

  // ---------- mata mengikuti kursor ----------
  let raf = 0, mx = 0, my = 0;
  document.addEventListener("mousemove", (e) => {
    mx = e.clientX; my = e.clientY;
    if (raf || el.hidden || el.dataset.state === "think") return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      pupils.forEach((p) => {
        const r = p.parentElement.getBoundingClientRect();
        const dx = mx - (r.left + r.width / 2), dy = my - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 140) * 2.2;
        p.style.transform = `translate(${(dx / d) * k}px, ${(dy / d) * k}px)`;
      });
    });
  }, { passive: true });
  document.addEventListener("keydown", () => { lastKey = Date.now(); }, true);

  // ---------- saran kontekstual ----------
  const clickChip = (kind) => { const b = $(`#aiChips [data-ai="${kind}"]`); if (b) b.click(); };
  const docText = () => (L.doc ? L.doc.text() : "");
  const TIPS = {
    letter: {
      when: () => app().dataset.mode === "doc" && /^\s*(kepada\s+yth|dengan\s+hormat|perihal|nomor\s*:)/i.test(docText().slice(0, 400)),
      msg: "Sepertinya kamu sedang menulis surat. Mau aku bantu merapikan bahasanya?",
      yes: () => clickChip("proofread")
    },
    toc: {
      when: () => {
        if (app().dataset.mode !== "doc" || !L.doc) return false;
        const ed = L.doc.editor;
        return $$("h1:not(.doc-title),h2,h3", ed).filter((h) => !h.closest(".toc")).length >= 3 && !$(".toc", ed);
      },
      msg: "Dokumenmu sudah punya beberapa judul. Mau kubuatkan daftar isi otomatis?",
      yes: () => { const b = $('[data-cmd="toc"]'); if (b) b.click(); }
    },
    long: {
      when: () => app().dataset.mode === "doc" && docText().split(/\s+/).filter(Boolean).length > 500,
      msg: "Tulisanmu sudah cukup panjang. Mau kubuatkan ringkasannya?",
      yes: () => clickChip("summarize")
    },
    empty: {
      when: () => app().dataset.mode === "doc" && !docText().trim(),
      msg: "Halamannya masih kosong. Mau mulai dari template surat atau laporan?",
      yes: () => { const f = $(".tab--file"); if (f) f.click(); setTimeout(() => { const n = $('.bs-item[data-bs="new"]'); if (n) n.click(); }, 60); }
    },
    pdf: {
      when: () => app().dataset.mode === "pdf",
      msg: "Kamu sedang membuka PDF. Mau tahu cara menambah tanda tangan, stempel, atau watermark?",
      yes: () => { if (L.ai) { L.ai.open(); L.ai.send(L.t("Bagaimana cara menambah tanda tangan, stempel, dan watermark di PDF?")); } }
    }
  };
  function tick() {
    if (!cfg.on || !cfg.tips || !bubble.hidden || panelOpen() || document.hidden) return;
    const now = Date.now();
    if (now - lastKey < 10000) return;               // jangan mengganggu saat mengetik
    if (lastTip && now - lastTip < 150000) return;   // paling sering satu saran per 2,5 menit
    for (const [id, t] of Object.entries(TIPS)) {
      if (cfg.done.includes(id)) continue;
      let ok = false;
      try { ok = t.when(); } catch (e) {}
      if (!ok) continue;
      lastTip = now;
      cfg.shown[id] = (cfg.shown[id] || 0) + 1;
      if (cfg.shown[id] >= 2) cfg.done.push(id);     // tidak mengulang terus kalau diabaikan
      save();
      say(t.msg, [
        { label: "Ya, bantu", run: () => { if (!cfg.done.includes(id)) { cfg.done.push(id); save(); } t.yes(); } },
        { label: "Tidak, terima kasih", run: () => { if (!cfg.done.includes(id)) { cfg.done.push(id); save(); } } },
        { label: "Jangan beri saran lagi", run: () => { cfg.tips = false; save(); } }
      ], { ttl: 22000 });
      return;
    }
  }

  // ---------- interaksi ----------
  body.addEventListener("click", () => {
    hideBubble();
    if (!L.ai) return;
    if (panelOpen()) { L.ai.close(); say("Panggil aku lagi kalau butuh bantuan!", [], { ttl: 3500 }); }
    else { L.ai.open(); cheer(); }
  });

  function apply() { el.hidden = !cfg.on; if (!cfg.on) hideBubble(); const c = $("#optKlip"); if (c) c.checked = cfg.on; }
  const opt = $("#optKlip");
  if (opt) opt.addEventListener("change", () => { cfg.on = opt.checked; if (cfg.on) cfg.tips = true; save(); apply(); if (cfg.on) say("Hai lagi! Aku di sini kalau kamu butuh.", [], { ttl: 4000 }); });

  async function init() {
    const d = await store.get(["klip"]);
    Object.assign(cfg, d.klip || {});
    apply();
    if (!cfg.on) return;
    if (!cfg.greeted) {
      setTimeout(() => {
        say("Hai, aku Klip! Klik aku kapan saja kalau butuh bantuan menulis atau mengedit.", [
          { label: "Tanya sesuatu", run: () => L.ai && L.ai.open() },
          { label: "Sembunyikan Klip", run: () => { cfg.on = false; save(); apply(); toast2("Klip disembunyikan. Aktifkan lagi di pengaturan asisten (ikon gerigi)."); } }
        ], { ttl: 20000 });
        cfg.greeted = true; save();
      }, 1800);
    }
    setInterval(tick, 20000);
    setTimeout(tick, 30000);
  }
  const toast2 = (t) => L.toast && L.toast(t, 4500);
  init();

  return { say, state, cheer };
})();
