/* Lembar — editor PDF (pdf.js untuk tampilan, pdf-lib untuk menyimpan) */
L.pdf = (() => {
  "use strict";
  const { $, $$, toast, busy, download, safeName, readAs, uid } = L;
  const app = $("#app");
  const wrap = $("#pdfWrap");
  const thumbsEl = $("#pdfThumbs");
  pdfjsLib.GlobalWorkerOptions.workerSrc = "lib/pdf.worker.min.js";

  const PT_PX = 96 / 72;
  let state = null; // { bytes, name, doc, pages: [] }
  let anns = [];
  let history = [];
  let tool = "select";
  let zoom = 1;
  let selected = null;
  let activePage = 0;
  let pendingImage = null; // { src, w, h }
  let observer = null;
  let pendingStamp = null; // { text, color }
  const NS = "http://www.w3.org/2000/svg";
  const SHAPES = ["rect", "ellipse"], LINES = ["line", "arrow"];
  const changed = () => !!state && (anns.length > 0 || state.dirty || !!state.wm);
  const STAMP_EN = { DISETUJUI: "APPROVED", DITOLAK: "REJECTED", LUNAS: "PAID", RAHASIA: "CONFIDENTIAL", DRAFT: "DRAFT", SALINAN: "COPY" };
  const STAMP_COLORS = { DISETUJUI: "#1E8E5A", LUNAS: "#1E8E5A", DITOLAK: "#C93B3B", RAHASIA: "#C93B3B", DRAFT: "#6B737D", SALINAN: "#2156C9" };

  const color = () => $("#pdfColor").value;
  const size = () => Number($("#pdfSize").value) || 12;

  // ---------- open / close ----------
  async function open(file) {
    if (changed() && !L.confirm("PDF yang sedang dibuka punya perubahan yang belum disimpan. Buka PDF lain?")) return;
    busy("Membuka PDF…");
    try {
      const bytes = new Uint8Array(await readAs(file, "readAsArrayBuffer"));
      await load(bytes, file.name.replace(/\.pdf$/i, ""));
      toast("PDF dibuka. Pilih alat di tab Beranda.");
    } catch (e) {
      console.error(e);
      toast(e && e.name === "PasswordException" ? "PDF ini dilindungi kata sandi dan belum bisa dibuka" : "Gagal membuka PDF: " + (e.message || e), 4500);
    } finally {
      busy(false);
    }
  }

  async function load(bytes, name) {
    const doc = await pdfjsLib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
    state = { bytes, name, doc, pages: [], dirty: false, wm: null };
    anns = []; history = []; selected = null; activePage = 0;
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i);
      state.pages.push({ index: i - 1, page: p, extraRot: 0, deleted: false });
    }
    L.doc.setMode("pdf");
    $("#docName").value = name + ".pdf";
    $("#docName").dispatchEvent(new Event("input-fit"));
    document.title = name + ".pdf | Lembar";
    setTool("select");
    renderAll();
    renderThumbs();
  }

  function close(force) {
    if (!state) { L.doc.setMode("doc"); return; }
    if (!force && changed() && !L.confirm("Tutup PDF tanpa menyimpan perubahan?")) return;
    state = null; anns = []; history = [];
    if (observer) observer.disconnect();
    wrap.innerHTML = "";
    renderThumbs();
    L.doc.setMode("doc");
    $("#docName").value = L.doc.name;
    $("#docName").dispatchEvent(new Event("input-fit"));
    document.title = L.doc.name + " | Lembar";
  }

  // ---------- rendering ----------
  const rotationOf = (pg) => (pg.page.rotate + pg.extraRot) % 360;
  const viewport = (pg, scale = zoom * PT_PX) => pg.page.getViewport({ scale, rotation: rotationOf(pg) });

  function renderAll() {
    if (!state) return;
    if (observer) observer.disconnect();
    observer = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) drawCanvas(state.pages[+en.target.dataset.i]); });
    }, { root: $("#canvas"), rootMargin: "600px" });
    wrap.innerHTML = "";
    state.pages.forEach((pg, i) => {
      if (pg.deleted) return;
      const vp = viewport(pg);
      const el = document.createElement("div");
      el.className = "pdf-page" + (i === activePage ? " active" : "");
      el.dataset.i = i;
      el.style.width = vp.width + "px";
      el.style.height = vp.height + "px";
      el.innerHTML = `<canvas></canvas><div class="pdf-wm"></div><div class="pdf-layer"><svg></svg></div><span class="num">${visibleNumber(i)}</span>`;
      const wm = $(".pdf-wm", el);
      if (state.wm) {
        wm.textContent = state.wm.text;
        Object.assign(wm.style, { color: state.wm.color, opacity: state.wm.opacity, fontSize: Math.min(vp.width / Math.max(4, state.wm.text.length * 0.62) * 1.1, vp.width * 0.16) + "px" });
      } else wm.remove();
      wrap.appendChild(el);
      pg.el = el; pg.rendered = null;
      bindLayer(pg);
      observer.observe(el);
      renderAnns(pg);
    });
    updateStatus();
  }
  const visibleNumber = (i) => state.pages.slice(0, i + 1).filter((p) => !p.deleted).length;

  async function drawCanvas(pg) {
    const key = zoom + ":" + rotationOf(pg);
    if (pg.rendered === key) return;
    pg.rendered = key;
    const vp = viewport(pg);
    const dpr = window.devicePixelRatio || 1;
    const cv = $("canvas", pg.el);
    cv.width = Math.floor(vp.width * dpr);
    cv.height = Math.floor(vp.height * dpr);
    cv.style.width = vp.width + "px";
    cv.style.height = vp.height + "px";
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    try { await pg.page.render({ canvasContext: ctx, viewport: vp }).promise; } catch (e) { pg.rendered = null; }
  }

  function setZoom(z) {
    if (Math.abs(z - zoom) < 0.001) return;
    zoom = z;
    if (state && app.dataset.mode === "pdf") renderAll();
  }

  // ---------- annotation geometry (disimpan dalam koordinat PDF) ----------
  const toPdf = (pg, x, y) => viewport(pg).convertToPdfPoint(x, y);
  const toView = (pg, x, y) => viewport(pg).convertToViewportPoint(x, y);
  function viewRect(pg, a) {
    const [x1, y1] = toView(pg, a.x1, a.y1), [x2, y2] = toView(pg, a.x2, a.y2);
    return { left: Math.min(x1, x2), top: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
  }
  function setRectFromView(pg, a, left, top, width, height) {
    const [x1, y1] = toPdf(pg, left, top), [x2, y2] = toPdf(pg, left + width, top + height);
    Object.assign(a, { x1, y1, x2, y2 });
  }

  let editing = null; // { finish(skipRender) }
  function renderAnns(pg) {
    if (editing) editing.finish(true);
    const layer = $(".pdf-layer", pg.el);
    $$(".ann", layer).forEach((n) => n.remove());
    const svg = $("svg", layer);
    svg.innerHTML = "";
    const s = zoom * PT_PX;
    anns.filter((a) => a.page === pg.index).forEach((a) => {
      if (a.type === "draw") {
        const pts = a.points.map(([x, y]) => toView(pg, x, y).map((v) => v.toFixed(1)).join(",")).join(" ");
        const pl = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
        pl.setAttribute("points", pts);
        pl.setAttribute("fill", "none");
        pl.setAttribute("stroke", a.color);
        pl.setAttribute("stroke-width", a.width * s);
        pl.setAttribute("stroke-linecap", "round");
        pl.setAttribute("stroke-linejoin", "round");
        if (selected === a.id) pl.setAttribute("stroke-dasharray", `${4 * s} ${3 * s}`);
        svg.appendChild(pl);
        // area klik transparan untuk memilih
        const hit = document.createElement("div");
        const xs = a.points.map((p) => toView(pg, p[0], p[1]));
        const minX = Math.min(...xs.map((p) => p[0])), maxX = Math.max(...xs.map((p) => p[0]));
        const minY = Math.min(...xs.map((p) => p[1])), maxY = Math.max(...xs.map((p) => p[1]));
        hit.className = "ann ann-draw" + (selected === a.id ? " sel" : "");
        hit.dataset.id = a.id;
        Object.assign(hit.style, { left: minX - 4 + "px", top: minY - 4 + "px", width: maxX - minX + 8 + "px", height: maxY - minY + 8 + "px" });
        layer.appendChild(hit);
        return;
      }
      if (LINES.includes(a.type)) {
        const [x1, y1] = toView(pg, a.x1, a.y1), [x2, y2] = toView(pg, a.x2, a.y2);
        const mk = (tag, attrs) => { const n = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v)); return n; };
        svg.appendChild(mk("line", { x1, y1, x2, y2, stroke: a.color, "stroke-width": a.width * s, "stroke-linecap": "round" }));
        if (a.type === "arrow") {
          const ang = Math.atan2(y2 - y1, x2 - x1), L2 = Math.max(9 * s, a.width * s * 4.5);
          const pt = (d) => `${(x2 - L2 * Math.cos(ang + d)).toFixed(1)},${(y2 - L2 * Math.sin(ang + d)).toFixed(1)}`;
          svg.appendChild(mk("polygon", { points: `${x2},${y2} ${pt(0.4)} ${pt(-0.4)}`, fill: a.color }));
        }
        const hit = document.createElement("div");
        const left = Math.min(x1, x2) - 6, top = Math.min(y1, y2) - 6;
        hit.className = "ann ann-draw" + (selected === a.id ? " sel" : "");
        hit.dataset.id = a.id;
        Object.assign(hit.style, { left: left + "px", top: top + "px", width: Math.abs(x2 - x1) + 12 + "px", height: Math.abs(y2 - y1) + 12 + "px" });
        if (selected === a.id) hit.insertAdjacentHTML("beforeend", `<span class="handle" style="left:${x2 - left - 5}px;top:${y2 - top - 5}px;right:auto;bottom:auto"></span>`);
        layer.appendChild(hit);
        return;
      }
      const el = document.createElement("div");
      el.dataset.id = a.id;
      el.className = "ann" + (selected === a.id ? " sel" : "");
      if (a.type === "text") {
        const [vx, vy] = toView(pg, a.x, a.y);
        el.classList.add("ann-text");
        if (a.note) el.classList.add("ann-note");
        el.textContent = a.text;
        Object.assign(el.style, { left: vx + "px", top: vy + "px", fontSize: a.size * s + "px", color: a.color });
      } else {
        const r = viewRect(pg, a);
        Object.assign(el.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
        if (a.type === "image") { el.classList.add("ann-img"); el.innerHTML = `<img src="${a.src}" alt="">`; }
        else if (a.type === "stamp") {
          const bw = Math.max(2, r.height * 0.08);
          const fs = Math.min(r.height * 0.5, (r.width - 2 * bw - 8) / (Math.max(1, a.text.length) * 0.68));
          el.classList.add("ann-stamp");
          el.textContent = a.text;
          Object.assign(el.style, { color: a.color, borderWidth: bw + "px", borderColor: a.color, fontSize: fs + "px" });
        } else if (SHAPES.includes(a.type)) {
          el.classList.add("ann-shape", a.type);
          el.style.border = `${Math.max(1, a.width * s)}px solid ${a.color}`;
        } else el.classList.add("ann-rect", a.type);
        el.insertAdjacentHTML("beforeend", '<span class="handle"></span>');
      }
      layer.appendChild(el);
    });
  }
  const pageOf = (idx) => state.pages.find((p) => p.index === idx);
  const rerender = (idx) => { const pg = pageOf(idx); if (pg && pg.el) renderAnns(pg); };

  function snapshot() {
    history.push(JSON.stringify(anns));
    if (history.length > 60) history.shift();
  }
  function undo() {
    if (!history.length) { toast("Tidak ada yang bisa diurungkan"); return; }
    anns = JSON.parse(history.pop());
    selected = null;
    state.pages.forEach((pg) => pg.el && renderAnns(pg));
  }
  function deleteSelected() {
    if (!selected) return;
    const a = anns.find((x) => x.id === selected);
    if (!a) return;
    snapshot();
    anns = anns.filter((x) => x.id !== selected);
    selected = null;
    rerender(a.page);
  }
  function select(id) {
    const prev = selected && anns.find((a) => a.id === selected);
    selected = id;
    if (prev) rerender(prev.page);
    const cur = id && anns.find((a) => a.id === id);
    if (cur && (!prev || prev.page !== cur.page)) rerender(cur.page);
  }

  // ---------- interaksi ----------
  function setTool(t) {
    tool = t;
    app.dataset.ptool = t;
    $$("button[data-tool]").forEach((b) => b.classList.toggle("on", b.dataset.tool === t));
    if (t !== "image" && t !== "sign") pendingImage = null;
    if (t !== "stamp") pendingStamp = null;
    const trg = (id) => $(`[data-dd="${id}"]`);
    trg("shapeMenu") && trg("shapeMenu").classList.toggle("on", [...SHAPES, ...LINES].includes(t));
    trg("stampMenu") && trg("stampMenu").classList.toggle("on", t === "stamp");
  }

  function setActivePage(i) {
    activePage = i;
    state.pages.forEach((pg, j) => pg.el && pg.el.classList.toggle("active", j === i));
    updateStatus();
  }
  function updateStatus() {
    if (!state) return;
    const total = state.pages.filter((p) => !p.deleted).length;
    $("#stPage").textContent = `Halaman ${visibleNumber(activePage)} dari ${total}`;
    $$(".thumb", thumbsEl).forEach((t) => t.classList.toggle("active", +t.dataset.i === activePage));
    const cur = $(`.thumb[data-i="${activePage}"]`, thumbsEl);
    if (cur) cur.scrollIntoView({ block: "nearest" });
  }

  function localPoint(layer, e) {
    const r = layer.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  function bindLayer(pg) {
    const layer = $(".pdf-layer", pg.el);
    layer.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      setActivePage(state.pages.indexOf(pg));
      const annEl = e.target.closest(".ann");
      const [x, y] = localPoint(layer, e);

      if (annEl && annEl.isContentEditable) return;

      if (tool === "select") {
        if (!annEl) { select(null); return; }
        const a = anns.find((n) => n.id === annEl.dataset.id);
        select(a.id);
        startMove(pg, layer, a, e, e.target.classList.contains("handle"));
        return;
      }
      if (tool === "text" || tool === "note") {
        if (annEl && annEl.classList.contains("ann-text")) { editText(pg, anns.find((n) => n.id === annEl.dataset.id)); e.preventDefault(); return; }
        e.preventDefault();
        snapshot();
        const [px, py] = toPdf(pg, x, y - size() * zoom * PT_PX * 0.6);
        const a = { id: uid(), page: pg.index, type: "text", x: px, y: py, text: "", size: size(), color: color(), note: tool === "note" || undefined };
        anns.push(a);
        renderAnns(pg);
        editText(pg, a, true);
        return;
      }
      if (tool === "draw") {
        e.preventDefault();
        snapshot();
        const a = { id: uid(), page: pg.index, type: "draw", points: [toPdf(pg, x, y)], color: color(), width: Math.max(1, size() / 6) };
        anns.push(a);
        layer.setPointerCapture(e.pointerId);
        const move = (ev) => { const [mx, my] = localPoint(layer, ev); a.points.push(toPdf(pg, mx, my)); renderAnns(pg); };
        const up = () => {
          layer.removeEventListener("pointermove", move);
          layer.removeEventListener("pointerup", up);
          if (a.points.length < 2) a.points.push([a.points[0][0] + 0.5, a.points[0][1]]);
          renderAnns(pg);
        };
        layer.addEventListener("pointermove", move);
        layer.addEventListener("pointerup", up);
        return;
      }
      if (LINES.includes(tool)) {
        e.preventDefault();
        const svg = $("svg", layer);
        const wpt = Math.max(1, size() / 6);
        const ln = document.createElementNS(NS, "line");
        Object.entries({ x1: x, y1: y, x2: x, y2: y, stroke: color(), "stroke-width": wpt * zoom * PT_PX, "stroke-linecap": "round" }).forEach(([k, v]) => ln.setAttribute(k, v));
        svg.appendChild(ln);
        layer.setPointerCapture(e.pointerId);
        let ex = x, ey = y;
        const kind = tool;
        const move = (ev) => { [ex, ey] = localPoint(layer, ev); ln.setAttribute("x2", ex); ln.setAttribute("y2", ey); };
        const up = () => {
          layer.removeEventListener("pointermove", move);
          layer.removeEventListener("pointerup", up);
          ln.remove();
          if (Math.hypot(ex - x, ey - y) < 6) return;
          snapshot();
          const [x1, y1] = toPdf(pg, x, y), [x2, y2] = toPdf(pg, ex, ey);
          anns.push({ id: uid(), page: pg.index, type: kind, x1, y1, x2, y2, color: color(), width: wpt });
          renderAnns(pg);
        };
        layer.addEventListener("pointermove", move);
        layer.addEventListener("pointerup", up);
        return;
      }
      if (tool === "highlight" || tool === "whiteout" || SHAPES.includes(tool)) {
        e.preventDefault();
        const box = document.createElement("div");
        box.className = "drag-rect";
        layer.appendChild(box);
        layer.setPointerCapture(e.pointerId);
        let rect = { left: x, top: y, width: 0, height: 0 };
        const move = (ev) => {
          const [mx, my] = localPoint(layer, ev);
          rect = { left: Math.min(x, mx), top: Math.min(y, my), width: Math.abs(mx - x), height: Math.abs(my - y) };
          Object.assign(box.style, { left: rect.left + "px", top: rect.top + "px", width: rect.width + "px", height: rect.height + "px" });
        };
        const up = () => {
          layer.removeEventListener("pointermove", move);
          layer.removeEventListener("pointerup", up);
          box.remove();
          if (rect.width < 4 || rect.height < 4) return;
          snapshot();
          const a = { id: uid(), page: pg.index, type: tool };
          if (SHAPES.includes(tool)) { a.color = color(); a.width = Math.max(1, size() / 6); }
          setRectFromView(pg, a, rect.left, rect.top, rect.width, rect.height);
          anns.push(a);
          renderAnns(pg);
        };
        layer.addEventListener("pointermove", move);
        layer.addEventListener("pointerup", up);
        return;
      }
      if (tool === "stamp" && pendingStamp) {
        e.preventDefault();
        snapshot();
        const k = zoom * PT_PX;
        const w = Math.min(pendingStamp.text.length * 21 + 40, 360) * k, h = 38 * k;
        const a = { id: uid(), page: pg.index, type: "stamp", text: pendingStamp.text, color: pendingStamp.color };
        setRectFromView(pg, a, x - w / 2, y - h / 2, w, h);
        anns.push(a);
        setTool("select");
        select(a.id);
        renderAnns(pg);
        return;
      }
      if ((tool === "image" || tool === "sign") && pendingImage) {
        e.preventDefault();
        snapshot();
        const w = Math.min(220 * zoom, pg.el.offsetWidth * 0.5);
        const h = w * (pendingImage.h / pendingImage.w);
        const a = { id: uid(), page: pg.index, type: "image", src: pendingImage.src };
        setRectFromView(pg, a, x - w / 2, y - h / 2, w, h);
        anns.push(a);
        setTool("select");
        select(a.id);
        renderAnns(pg);
        toast("Seret untuk memindahkan, tarik sudut biru untuk mengubah ukuran");
      }
    });
    layer.addEventListener("dblclick", (e) => {
      const annEl = e.target.closest(".ann-text");
      if (annEl) editText(pg, anns.find((n) => n.id === annEl.dataset.id));
    });
  }

  function startMove(pg, layer, a, e, resizing) {
    e.preventDefault();
    const [sx, sy] = localPoint(layer, e);
    const before = JSON.stringify(anns);
    let moved = false;
    let orig;
    if (a.type === "text") orig = toView(pg, a.x, a.y);
    else if (a.type === "draw") orig = a.points.map((p) => toView(pg, p[0], p[1]));
    else if (LINES.includes(a.type)) orig = [toView(pg, a.x1, a.y1), toView(pg, a.x2, a.y2)];
    else orig = viewRect(pg, a);
    layer.setPointerCapture(e.pointerId);
    const move = (ev) => {
      const [mx, my] = localPoint(layer, ev);
      const dx = mx - sx, dy = my - sy;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 2) return;
      moved = true;
      if (a.type === "text") [a.x, a.y] = toPdf(pg, orig[0] + dx, orig[1] + dy);
      else if (a.type === "draw") a.points = orig.map(([vx, vy]) => toPdf(pg, vx + dx, vy + dy));
      else if (LINES.includes(a.type)) {
        if (resizing) [a.x2, a.y2] = toPdf(pg, orig[1][0] + dx, orig[1][1] + dy);
        else { [a.x1, a.y1] = toPdf(pg, orig[0][0] + dx, orig[0][1] + dy); [a.x2, a.y2] = toPdf(pg, orig[1][0] + dx, orig[1][1] + dy); }
      } else if (resizing) {
        let w = Math.max(8, orig.width + dx), h = Math.max(8, orig.height + dy);
        if (a.type === "image") h = w * (orig.height / orig.width);
        setRectFromView(pg, a, orig.left, orig.top, w, h);
      } else setRectFromView(pg, a, orig.left + dx, orig.top + dy, orig.width, orig.height);
      renderAnns(pg);
    };
    const up = () => {
      layer.removeEventListener("pointermove", move);
      layer.removeEventListener("pointerup", up);
      if (moved) { history.push(before); if (history.length > 60) history.shift(); }
    };
    layer.addEventListener("pointermove", move);
    layer.addEventListener("pointerup", up);
  }

  function editText(pg, a, isNew) {
    const el = $(`.ann[data-id="${a.id}"]`, pg.el);
    if (!el) return;
    const before = isNew ? null : JSON.stringify(anns);
    el.contentEditable = "true";
    el.focus();
    const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
    getSelection().removeAllRanges(); getSelection().addRange(r);
    let done = false;
    const finish = (skipRender) => {
      if (done) return;
      done = true;
      editing = null;
      el.removeEventListener("blur", onBlur);
      el.contentEditable = "false";
      const txt = el.innerText.replace(/\n$/, "");
      if (!txt.trim()) { anns = anns.filter((n) => n.id !== a.id); if (isNew) history.pop(); }
      else if (txt !== a.text) { if (before) history.push(before); a.text = txt; }
      if (skipRender !== true) renderAnns(pg);
    };
    const onBlur = () => finish();
    editing = { finish };
    el.addEventListener("blur", onBlur);
    el.addEventListener("keydown", (ev) => { if (ev.key === "Escape") { ev.preventDefault(); el.blur(); } ev.stopPropagation(); });
  }

  // ---------- page ops ----------
  function rotatePage() {
    const pg = state.pages[activePage];
    pg.extraRot = (pg.extraRot + 90) % 360;
    state.dirty = true;
    renderAll();
    renderThumbs();
  }
  function deletePage() {
    const visible = state.pages.filter((p) => !p.deleted);
    if (visible.length <= 1) { toast("PDF minimal harus punya satu halaman"); return; }
    const pg = state.pages[activePage];
    if (!L.confirm(`Hapus halaman ${visibleNumber(activePage)}?`)) return;
    pg.deleted = true;
    state.dirty = true;
    anns = anns.filter((a) => a.page !== pg.index);
    const next = state.pages.findIndex((p, i) => i > activePage && !p.deleted);
    activePage = next !== -1 ? next : state.pages.findIndex((p) => !p.deleted);
    renderAll();
    renderThumbs();
    toast("Halaman dihapus. Berlaku saat PDF disimpan.");
  }

  // ---------- panel miniatur halaman ----------
  let thumbObs = null, dragFrom = null;
  function renderThumbs() {
    if (thumbObs) thumbObs.disconnect();
    thumbsEl.innerHTML = "";
    if (!state) return;
    thumbObs = new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) drawThumb(state.pages[+en.target.dataset.i], en.target); }), { root: thumbsEl, rootMargin: "300px" });
    state.pages.forEach((pg, i) => {
      if (pg.deleted) return;
      const el = document.createElement("div");
      el.className = "thumb" + (i === activePage ? " active" : "");
      el.draggable = true;
      el.dataset.i = i;
      el.innerHTML = `<canvas></canvas><span class="thumb-n">${visibleNumber(i)}</span>
        <div class="thumb-act"><button data-t="rot" title="Putar 90°"><svg><use href="#i-rotate"/></svg></button><button data-t="del" title="Hapus halaman"><svg><use href="#i-trash"/></svg></button></div>`;
      thumbsEl.appendChild(el);
      thumbObs.observe(el);
    });
  }
  async function drawThumb(pg, el) {
    if (!pg) return;
    const rot = rotationOf(pg);
    if (el._rot === rot) return;
    el._rot = rot;
    const vp1 = pg.page.getViewport({ scale: 1, rotation: rot });
    const vp = pg.page.getViewport({ scale: 104 / vp1.width, rotation: rot });
    const dpr = window.devicePixelRatio || 1;
    const cv = $("canvas", el);
    cv.width = Math.floor(vp.width * dpr); cv.height = Math.floor(vp.height * dpr);
    cv.style.width = vp.width + "px"; cv.style.height = vp.height + "px";
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    try { await pg.page.render({ canvasContext: ctx, viewport: vp }).promise; } catch (e) { el._rot = null; }
  }
  thumbsEl.addEventListener("click", (e) => {
    const t = e.target.closest(".thumb");
    if (!t || !state) return;
    const i = +t.dataset.i;
    const act = e.target.closest("[data-t]");
    if (act) {
      activePage = i;
      if (act.dataset.t === "rot") rotatePage(); else deletePage();
      return;
    }
    setActivePage(i);
    const pg = state.pages[i];
    if (pg.el) pg.el.scrollIntoView({ block: "start", behavior: "smooth" });
  });
  thumbsEl.addEventListener("dragstart", (e) => {
    const t = e.target.closest(".thumb");
    if (!t) return;
    dragFrom = +t.dataset.i;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", "halaman");
    t.classList.add("dragging");
  });
  thumbsEl.addEventListener("dragend", () => {
    dragFrom = null;
    $$(".thumb", thumbsEl).forEach((t) => t.classList.remove("dragging", "drag-before", "drag-after"));
  });
  thumbsEl.addEventListener("dragover", (e) => {
    if (dragFrom === null) return;
    e.preventDefault();
    const t = e.target.closest(".thumb");
    $$(".thumb", thumbsEl).forEach((x) => x.classList.remove("drag-before", "drag-after"));
    if (!t) return;
    const r = t.getBoundingClientRect();
    t.classList.add(e.clientY < r.top + r.height / 2 ? "drag-before" : "drag-after");
  });
  thumbsEl.addEventListener("drop", (e) => {
    if (dragFrom === null || !state) return;
    e.preventDefault();
    const t = e.target.closest(".thumb");
    if (!t) return;
    const r = t.getBoundingClientRect();
    let to = +t.dataset.i + (e.clientY < r.top + r.height / 2 ? 0 : 1);
    const actPg = state.pages[activePage];
    const [m] = state.pages.splice(dragFrom, 1);
    if (dragFrom < to) to--;
    state.pages.splice(to, 0, m);
    dragFrom = null;
    state.dirty = true;
    activePage = state.pages.indexOf(actPg);
    renderAll();
    renderThumbs();
    toast("Urutan halaman diubah. Berlaku saat PDF disimpan.");
  });
  // halaman aktif mengikuti posisi gulir
  let scrollRaf = 0;
  $("#canvas").addEventListener("scroll", () => {
    if (app.dataset.mode !== "pdf" || !state) return;
    cancelAnimationFrame(scrollRaf);
    scrollRaf = requestAnimationFrame(() => {
      const cr = $("#canvas").getBoundingClientRect();
      const line = cr.top + cr.height * 0.35;
      const idx = state.pages.findIndex((p) => !p.deleted && p.el && p.el.getBoundingClientRect().bottom > line);
      if (idx !== -1 && idx !== activePage) setActivePage(idx);
    });
  }, { passive: true });

  // ---------- ekstrak halaman & watermark ----------
  function parseRange(str, n) {
    const out = [];
    for (const part of String(str).split(/[,;\s]+/).filter(Boolean)) {
      const m = part.match(/^(\d+)(?:-(\d+))?$/);
      if (!m) return null;
      const a = +m[1], b = m[2] ? +m[2] : a;
      if (a < 1 || b < a || b > n) return null;
      for (let i = a; i <= b; i++) if (!out.includes(i - 1)) out.push(i - 1);
    }
    return out.length ? out : null;
  }
  async function extractPages() {
    const n = state.pages.filter((p) => !p.deleted).length;
    const r = await L.ask("Ekstrak halaman", [{ name: "range", label: `Halaman yang diambil (1–${n}), contoh: 1-3, 5, 8-10`, value: "1", placeholder: "1-3, 5" }], "Ekstrak");
    if (!r) return;
    const idx = parseRange(r.range, n);
    if (!idx) { toast("Rentang halaman tidak valid"); return; }
    busy("Mengekstrak halaman…");
    try {
      const src = await PDFLib.PDFDocument.load(await bake(), { ignoreEncryption: true });
      const out = await PDFLib.PDFDocument.create();
      (await out.copyPages(src, idx)).forEach((p) => out.addPage(p));
      const label = r.range.replace(/\s+/g, "").replace(/,/g, "_");
      download(`${safeName(state.name)}-hal-${label}.pdf`, new Blob([await out.save()], { type: "application/pdf" }));
      toast(`${idx.length} halaman diekstrak ke file baru`);
    } catch (e) {
      console.error(e);
      toast("Gagal mengekstrak: " + (e.message || e), 4500);
    } finally {
      busy(false);
    }
  }
  async function watermark() {
    const w = state.wm;
    const r = await L.ask("Watermark", [
      { name: "text", label: "Teks watermark (kosongkan untuk menghapus)", value: w ? w.text : "DRAFT" },
      { name: "opacity", label: "Kepekatan (5–100%)", type: "number", value: w ? Math.round(w.opacity * 100) : 20 },
      { name: "color", label: "Warna", type: "color", value: w ? w.color : "#888888" }
    ], "Terapkan");
    if (!r) return;
    const text = r.text.trim();
    state.wm = text ? { text, opacity: Math.max(5, Math.min(100, parseFloat(r.opacity) || 20)) / 100, color: /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : "#888888" } : null;
    state.dirty = true;
    renderAll();
    toast(text ? "Watermark dipasang. Berlaku saat PDF disimpan." : "Watermark dihapus");
  }

  // ---------- simpan ----------
  function dataUrlBytes(url) {
    const bin = atob(url.split(",")[1]);
    const b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return b;
  }
  const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return PDFLib.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };

  async function bake() {
    const { PDFDocument, StandardFonts, degrees, rgb, BlendMode } = PDFLib;
    const pdf = await PDFDocument.load(state.bytes, { ignoreEncryption: true });
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const safeOf = (f) => (t) => [...t].map((ch) => { try { f.encodeText(ch); return ch; } catch (e) { return "?"; } }).join("");
    const safe = safeOf(font), safeB = safeOf(bold);
    const imgCache = {};
    const pages = pdf.getPages();

    for (const pg of state.pages) {
      if (pg.deleted) continue;
      const page = pages[pg.index];
      const rot = rotationOf(pg);
      const vp1 = pg.page.getViewport({ scale: 1, rotation: rot });
      const view = (x, y) => vp1.convertToViewportPoint(x, y);
      const pdfPt = (x, y) => vp1.convertToPdfPoint(x, y);
      if (state.wm) {
        const { width: pw, height: ph } = page.getSize();
        const txt = safeB(state.wm.text);
        let fs = Math.min(pw, ph) * 0.16;
        const diag = Math.hypot(pw, ph) * 0.8;
        const tw0 = bold.widthOfTextAtSize(txt, fs);
        if (tw0 > diag) fs *= diag / tw0;
        const tw = bold.widthOfTextAtSize(txt, fs), th = Math.PI / 4;
        const ox = pw / 2 - ((tw / 2) * Math.cos(th) - fs * 0.3 * Math.sin(th));
        const oy = ph / 2 - ((tw / 2) * Math.sin(th) + fs * 0.3 * Math.cos(th));
        page.drawText(txt, { x: ox, y: oy, size: fs, font: bold, color: hexRgb(state.wm.color), opacity: state.wm.opacity, rotate: degrees(45) });
      }
      for (const a of anns.filter((n) => n.page === pg.index)) {
        if (a.type === "text") {
          const [vx, vy] = view(a.x, a.y);
          if (a.note) {
            const lines = a.text.split("\n");
            const mw = Math.max(...lines.map((l) => font.widthOfTextAtSize(safe(l), a.size)));
            const [bx1, by1] = pdfPt(vx - 4, vy - 3), [bx2, by2] = pdfPt(vx + mw + 4, vy + a.size * 1.2 * lines.length + 3);
            page.drawRectangle({ x: Math.min(bx1, bx2), y: Math.min(by1, by2), width: Math.abs(bx2 - bx1), height: Math.abs(by2 - by1), color: rgb(1, 0.96, 0.62), borderColor: rgb(0.85, 0.78, 0.3), borderWidth: 0.5 });
          }
          a.text.split("\n").forEach((line, i) => {
            const [x, y] = pdfPt(vx, vy + a.size * (0.85 + 1.2 * i));
            page.drawText(safe(line), { x, y, size: a.size, font, color: hexRgb(a.color), rotate: degrees(rot) });
          });
        } else if (a.type === "draw") {
          const d = a.points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${(-y).toFixed(2)}`).join(" ");
          page.drawSvgPath(d, { x: 0, y: 0, borderColor: hexRgb(a.color), borderWidth: a.width, borderLineCap: 1 });
        } else if (a.type === "highlight" || a.type === "whiteout") {
          const x = Math.min(a.x1, a.x2), y = Math.min(a.y1, a.y2);
          page.drawRectangle({
            x, y, width: Math.abs(a.x2 - a.x1), height: Math.abs(a.y2 - a.y1),
            color: a.type === "highlight" ? rgb(1, 0.9, 0) : rgb(1, 1, 1),
            opacity: a.type === "highlight" ? 0.4 : 1,
            blendMode: a.type === "highlight" ? BlendMode.Multiply : undefined
          });
        } else if (a.type === "rect") {
          page.drawRectangle({ x: Math.min(a.x1, a.x2), y: Math.min(a.y1, a.y2), width: Math.abs(a.x2 - a.x1), height: Math.abs(a.y2 - a.y1), borderColor: hexRgb(a.color), borderWidth: a.width });
        } else if (a.type === "ellipse") {
          page.drawEllipse({ x: (a.x1 + a.x2) / 2, y: (a.y1 + a.y2) / 2, xScale: Math.abs(a.x2 - a.x1) / 2, yScale: Math.abs(a.y2 - a.y1) / 2, borderColor: hexRgb(a.color), borderWidth: a.width });
        } else if (a.type === "line" || a.type === "arrow") {
          const c = hexRgb(a.color);
          page.drawLine({ start: { x: a.x1, y: a.y1 }, end: { x: a.x2, y: a.y2 }, thickness: a.width, color: c, lineCap: 1 });
          if (a.type === "arrow") {
            const ang = Math.atan2(a.y2 - a.y1, a.x2 - a.x1), L2 = Math.max(9, a.width * 4.5);
            for (const d of [0.4, -0.4]) page.drawLine({ start: { x: a.x2, y: a.y2 }, end: { x: a.x2 - L2 * Math.cos(ang + d), y: a.y2 - L2 * Math.sin(ang + d) }, thickness: a.width, color: c, lineCap: 1 });
          }
        } else if (a.type === "stamp") {
          const x = Math.min(a.x1, a.x2), y = Math.min(a.y1, a.y2), w = Math.abs(a.x2 - a.x1), h = Math.abs(a.y2 - a.y1);
          const c = hexRgb(a.color), bw = Math.max(2, h * 0.08), txt = safeB(a.text);
          page.drawRectangle({ x: x + bw / 2, y: y + bw / 2, width: w - bw, height: h - bw, borderColor: c, borderWidth: bw, opacity: 0.9, borderOpacity: 0.9 });
          let fs = h * 0.5;
          const tw0 = bold.widthOfTextAtSize(txt, fs);
          if (tw0 > w - 2 * bw - 8) fs *= (w - 2 * bw - 8) / tw0;
          const tw = bold.widthOfTextAtSize(txt, fs);
          page.drawText(txt, { x: x + (w - tw) / 2, y: y + (h - fs * 0.72) / 2, size: fs, font: bold, color: c });
        } else if (a.type === "image") {
          if (!imgCache[a.src]) imgCache[a.src] = a.src.startsWith("data:image/png") ? await pdf.embedPng(dataUrlBytes(a.src)) : await pdf.embedJpg(dataUrlBytes(a.src));
          const [v1x, v1y] = view(a.x1, a.y1), [v2x, v2y] = view(a.x2, a.y2);
          const left = Math.min(v1x, v2x), bottom = Math.max(v1y, v2y);
          const w = Math.abs(v2x - v1x), h = Math.abs(v2y - v1y);
          const [x, y] = pdfPt(left, bottom);
          page.drawImage(imgCache[a.src], { x, y, width: w, height: h, rotate: degrees(rot) });
        }
      }
      if (pg.extraRot) page.setRotation(degrees(rot));
    }
    const order = state.pages.filter((p) => !p.deleted).map((p) => p.index);
    if (order.every((v, i) => i === 0 || v > order[i - 1])) {
      state.pages.filter((p) => p.deleted).map((p) => p.index).sort((a, b) => b - a).forEach((i) => pdf.removePage(i));
      return pdf.save();
    }
    // urutan halaman diubah: susun ulang ke dokumen baru
    const out = await PDFDocument.create();
    (await out.copyPages(pdf, order)).forEach((p) => out.addPage(p));
    return out.save();
  }

  async function save() {
    if (!state) return;
    busy("Menyimpan PDF…");
    try {
      const out = await bake();
      download(safeName(state.name) + "-diedit.pdf", new Blob([out], { type: "application/pdf" }));
      toast("PDF hasil edit diunduh");
    } catch (e) {
      console.error(e);
      toast("Gagal menyimpan PDF: " + (e.message || e), 4500);
    } finally {
      busy(false);
    }
  }

  async function merge(file) {
    busy("Menggabungkan PDF…");
    try {
      const base = await PDFLib.PDFDocument.load(await bake(), { ignoreEncryption: true });
      const other = await PDFLib.PDFDocument.load(new Uint8Array(await readAs(file, "readAsArrayBuffer")), { ignoreEncryption: true });
      const copied = await base.copyPages(other, other.getPageIndices());
      copied.forEach((p) => base.addPage(p));
      const bytes = await base.save();
      await load(new Uint8Array(bytes), state.name);
      toast(`${copied.length} halaman ditambahkan dari "${file.name}"`);
    } catch (e) {
      console.error(e);
      toast("Gagal menggabungkan: " + (e.message || e), 4500);
    } finally {
      busy(false);
    }
  }

  // ---------- PDF → dokumen ----------
  async function extract() {
    if (!state) return;
    busy("Mengambil teks dari PDF…");
    try {
      const parts = [];
      let found = false;
      for (const pg of state.pages.filter((p) => !p.deleted)) {
        const tc = await pg.page.getTextContent();
        const lines = [];
        for (const it of tc.items) {
          if (!("str" in it)) continue;
          const y = Math.round(it.transform[5]);
          const h = Math.abs(it.transform[3]) || it.height || 10;
          let line = lines.find((l) => Math.abs(l.y - y) < h * 0.5);
          if (!line) { line = { y, h, items: [] }; lines.push(line); }
          line.items.push({ x: it.transform[4], s: it.str, w: it.width, eol: it.hasEOL });
          line.h = Math.max(line.h, h);
        }
        lines.sort((a, b) => b.y - a.y);
        if (!lines.length) continue;
        found = true;
        const heights = lines.map((l) => l.h).sort((a, b) => a - b);
        const median = heights[Math.floor(heights.length / 2)] || 10;
        let para = [], prev = null, html = "";
        const flushPara = () => {
          if (!para.length) return;
          const text = para.join(" ").replace(/\s+/g, " ").trim();
          if (text) html += `<p>${L.esc(text)}</p>`;
          para = [];
        };
        for (const l of lines) {
          l.items.sort((a, b) => a.x - b.x);
          let text = "";
          let lastEnd = null;
          for (const it of l.items) {
            if (lastEnd !== null && it.x - lastEnd > median * 0.25 && !text.endsWith(" ")) text += " ";
            text += it.s;
            lastEnd = it.x + it.w;
          }
          text = text.trim();
          if (!text) continue;
          const gap = prev ? prev.y - l.y : 0;
          if (l.h > median * 1.35 && text.length < 120) {
            flushPara();
            html += `<h${l.h > median * 1.8 ? 1 : 2}>${L.esc(text)}</h${l.h > median * 1.8 ? 1 : 2}>`;
          } else {
            if (prev && gap > prev.h * 1.7) flushPara();
            para.push(text.replace(/-$/, "\u00AD"));
          }
          prev = l;
        }
        flushPara();
        parts.push(html);
      }
      if (!found) { toast("Tidak ada teks yang bisa diambil. PDF ini kemungkinan hasil scan (gambar).", 5000); return; }
      const name = state.name;
      close(true);
      L.doc.newDoc(parts.join('<div class="page-break" contenteditable="false"></div>').replace(/\u00AD /g, ""), name);
      toast("Teks PDF dibuka sebagai dokumen. Tata letak asli mungkin berbeda.", 4000);
    } catch (e) {
      console.error(e);
      toast("Gagal mengambil teks: " + (e.message || e), 4500);
    } finally {
      busy(false);
    }
  }

  // ---------- signature pad ----------
  const pad = $("#signPad");
  const pctx = pad.getContext("2d");
  let drawing = false;
  function resetPad() { pctx.clearRect(0, 0, pad.width, pad.height); pctx.lineWidth = 2.6; pctx.lineCap = "round"; pctx.lineJoin = "round"; pctx.strokeStyle = "#0b2a6f"; }
  const padPoint = (e) => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * (pad.width / r.width), (e.clientY - r.top) * (pad.height / r.height)]; };
  pad.addEventListener("pointerdown", (e) => { drawing = true; pad.setPointerCapture(e.pointerId); const [x, y] = padPoint(e); pctx.beginPath(); pctx.moveTo(x, y); });
  pad.addEventListener("pointermove", (e) => { if (!drawing) return; const [x, y] = padPoint(e); pctx.lineTo(x, y); pctx.stroke(); });
  pad.addEventListener("pointerup", () => (drawing = false));
  $("#signClear").onclick = resetPad;
  $("#signCancel").onclick = () => $("#signDialog").close();
  $("#signUse").onclick = () => {
    const data = pctx.getImageData(0, 0, pad.width, pad.height).data;
    let minX = pad.width, minY = pad.height, maxX = 0, maxY = 0;
    for (let y = 0; y < pad.height; y++) for (let x = 0; x < pad.width; x++) {
      if (data[(y * pad.width + x) * 4 + 3] > 10) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    }
    if (maxX <= minX) { toast("Gambar tanda tangan dulu"); return; }
    const c = document.createElement("canvas");
    c.width = maxX - minX + 12; c.height = maxY - minY + 12;
    c.getContext("2d").drawImage(pad, minX - 6, minY - 6, c.width, c.height, 0, 0, c.width, c.height);
    pendingImage = { src: c.toDataURL("image/png"), w: c.width, h: c.height };
    $("#signDialog").close();
    setTool("sign");
    pendingImage = { src: c.toDataURL("image/png"), w: c.width, h: c.height };
    toast("Klik di halaman untuk menempatkan tanda tangan");
  };

  // ---------- ribbon wiring ----------
  const imgPicker = document.createElement("input");
  imgPicker.type = "file"; imgPicker.accept = "image/png,image/jpeg";
  imgPicker.onchange = async () => {
    const f = imgPicker.files[0]; imgPicker.value = "";
    if (!f) return;
    let src = await readAs(f, "readAsDataURL");
    const im = new Image(); im.src = src; await im.decode();
    if (!/^data:image\/(png|jpeg)/.test(src)) {
      const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
      c.getContext("2d").drawImage(im, 0, 0); src = c.toDataURL("image/png");
    }
    setTool("image");
    pendingImage = { src, w: im.naturalWidth, h: im.naturalHeight };
    toast("Klik di halaman untuk menempatkan gambar");
  };
  const mergePicker = document.createElement("input");
  mergePicker.type = "file"; mergePicker.accept = "application/pdf,.pdf";
  mergePicker.onchange = () => { const f = mergePicker.files[0]; mergePicker.value = ""; if (f) merge(f); };

  document.addEventListener("click", (e) => {
    const closeMenu = () => {
      $$(".dd-menu.open").forEach((m) => m.classList.remove("open"));
      $$("[data-dd][aria-expanded='true']").forEach((x) => x.setAttribute("aria-expanded", "false"));
    };
    const t = e.target.closest("button[data-tool]");
    if (t) { if (t.closest(".dd-menu")) closeMenu(); setTool(t.dataset.tool); return; }
    const stp = e.target.closest("[data-stamp]");
    if (stp && state) {
      closeMenu();
      setTool("stamp");
      const key = stp.dataset.stamp, lg = L.i18n.lang;
      pendingStamp = { text: lg === "id" ? key : (STAMP_EN[key] || key), color: STAMP_COLORS[key] || "#C93B3B" };
      toast(`Klik di halaman untuk menempatkan stempel "${pendingStamp.text}"`);
      return;
    }
    const b = e.target.closest("[data-pdf]");
    if (!b || !state) return;
    const act = b.dataset.pdf;
    if (act === "undo") undo();
    if (act === "deleteSel") deleteSelected();
    if (act === "image") imgPicker.click();
    if (act === "sign") { resetPad(); $("#signDialog").showModal(); }
    if (act === "rotate") rotatePage();
    if (act === "deletePage") deletePage();
    if (act === "merge") mergePicker.click();
    if (act === "save") save();
    if (act === "extract") extract();
    if (act === "extractPages") extractPages();
    if (act === "watermark") watermark();
    if (act === "thumbs") { app.classList.toggle("thumbs-off"); b.classList.toggle("on", !app.classList.contains("thumbs-off")); }
    if (act === "close") close();
  });

  $("#pdfColor").addEventListener("input", () => {
    const a = selected && anns.find((n) => n.id === selected);
    if (a && ["text", "draw", "rect", "ellipse", "line", "arrow", "stamp"].includes(a.type)) { snapshot(); a.color = color(); rerender(a.page); }
  });
  $("#pdfSize").addEventListener("change", () => {
    const a = selected && anns.find((n) => n.id === selected);
    if (a && a.type === "text") { snapshot(); a.size = size(); rerender(a.page); }
    if (a && ["draw", "rect", "ellipse", "line", "arrow"].includes(a.type)) { snapshot(); a.width = Math.max(1, size() / 6); rerender(a.page); }
  });

  document.addEventListener("keydown", (e) => {
    if (app.dataset.mode !== "pdf" || !state) return;
    if (e.target.closest("input,textarea,[contenteditable='true']")) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); return; }
    if (e.key === "Delete" || e.key === "Backspace") { if (selected) { e.preventDefault(); deleteSelected(); } return; }
    if (mod) return;
    const keys = { v: "select", t: "text", p: "draw", h: "highlight", w: "whiteout", r: "rect", o: "ellipse", l: "line", a: "arrow", n: "note" };
    if (keys[e.key.toLowerCase()]) setTool(keys[e.key.toLowerCase()]);
  });

  window.addEventListener("beforeunload", (e) => { if (changed()) { e.preventDefault(); e.returnValue = ""; } });

  return {
    open, close, save, setZoom,
    pageWidth: () => (state ? viewport(state.pages[activePage], PT_PX).width : 0),
    get isOpen() { return !!state; },
    summary: () => (state ? { name: state.name, pages: state.pages.filter((p) => !p.deleted).length, annotations: anns.length } : null)
  };
})();
