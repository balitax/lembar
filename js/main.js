/* Lembar — editor dokumen */
(() => {
  "use strict";
  const { $, $$, store, uid, esc, debounce, toast, busy, readAs, rgbToHex } = L;

  const app = $("#app");
  const editor = $("#editor");
  const page = $("#page");
  const canvas = $("#canvas");
  const hfHeader = $("#hfHeader");
  const hfFooter = $("#hfFooter");
  const docName = $("#docName");
  const saveState = $("#saveState");
  const root = document.documentElement;

  const CM = 96 / 2.54;
  const SIZES = { A4: [21, 29.7], F4: [21.5, 33], Letter: [21.59, 27.94], Legal: [21.59, 35.56], A5: [14.8, 21] };
  const MARGINS = {
    normal: [2.54, 2.54, 2.54, 2.54], narrow: [1.27, 1.27, 1.27, 1.27],
    moderate: [2.54, 1.91, 2.54, 1.91], wide: [2.54, 5.08, 2.54, 5.08], skripsi: [4, 3, 3, 4]
  }; // [top, right, bottom, left]

  const DEFAULT_SETUP = { size: "A4", orient: "portrait", margin: "normal" };
  // margin efektif [atas, kanan, bawah, kiri] dalam cm; mLeft/mRight = hasil seret di penggaris
  const marginsOf = (s) => {
    const [mt, mr, mb, ml] = MARGINS[s.margin] || MARGINS.normal;
    return [s.mTop ?? mt, s.mRight ?? mr, s.mBottom ?? mb, s.mLeft ?? ml];
  };
  let settings = { themePref: "system", zoom: 100, bounds: true, darkPaper: false, spell: false, ruler: true };
  let docs = {};
  let activeId = null;

  // =================== Templates ===================
  const today = () => new Date().toLocaleDateString(L.locale, { day: "numeric", month: "long", year: "numeric" });
const todayL = () => new Date().toLocaleDateString(L.locale, { day: "numeric", month: "long", year: "numeric" });
  const TPL_ID = {
    welcome: () => `<h1 class="doc-title">Selamat datang di Lembar</h1>
<p>Lembar adalah editor dokumen di browser dengan alat yang mirip Microsoft Word. Semua perubahan <b>tersimpan otomatis</b> di perangkat ini.</p>
<h1>Mulai dari mana?</h1>
<ul><li>Format teks dan paragraf ada di tab <b>Beranda</b>: font, ukuran, warna, sorotan, poin, perataan, dan galeri gaya.</li>
<li>Tabel, gambar, tautan, hentian halaman, header &amp; footer ada di tab <b>Sisipkan</b>.</li>
<li>Ukuran kertas (A4, F4, Letter), margin, dan orientasi ada di tab <b>Tata Letak</b>.</li>
<li>Simpan ke <b>DOCX, DOC, PDF</b>, HTML, atau TXT lewat menu <b>File → Simpan sebagai</b>.</li>
<li>Buka PDF lewat <b>File → Edit PDF</b> untuk menambah teks, coretan, sorotan, dan tanda tangan.</li></ul>
<h2>Asisten AI</h2>
<p>Klik tombol <b>Asisten</b> di kanan atas. Tanyakan cara memakai fitur, atau pilih sebuah paragraf lalu minta asisten memperbaiki ejaan, meringkas, atau mengubah gaya bahasanya.</p>
<table class="t-header"><tbody><tr><td>Pintasan</td><td>Fungsi</td></tr><tr><td>Ctrl + B / I / U</td><td>Tebal, miring, garis bawah</td></tr><tr><td>Ctrl + Enter</td><td>Hentian halaman</td></tr><tr><td>Ctrl + F / H</td><td>Cari / ganti</td></tr></tbody></table>
<p>Hapus teks ini dan mulai menulis.</p>`,
    blank: () => "<p><br></p>",
    letter: () => `<p style="text-align:center"><b>NAMA INSTANSI</b><br>Alamat lengkap instansi, Kota, Kode Pos<br>Telp. (021) 000000 | email@instansi.go.id</p><hr>
<p style="text-align:right">Jakarta, ${today()}</p>
<p>Nomor&nbsp;&nbsp;&nbsp;&nbsp;: 001/ABC/${new Date().getFullYear()}<br>Lampiran&nbsp;: -<br>Perihal&nbsp;&nbsp;&nbsp;&nbsp;: <b>Undangan Rapat</b></p>
<p>Kepada Yth.<br>Bapak/Ibu Penerima<br>di Tempat</p>
<p>Dengan hormat,</p>
<p style="text-align:justify">Sehubungan dengan … (tulis isi surat di sini).</p>
<p style="text-align:justify">Demikian surat ini kami sampaikan. Atas perhatian dan kerja samanya, kami ucapkan terima kasih.</p>
<p style="margin-left:9cm">Hormat kami,<br><br><br><br><b>Nama Penanda Tangan</b><br>Jabatan</p>`,
    report: () => `<h1 class="doc-title">Judul Laporan</h1><p><i>Disusun oleh: Nama | ${today()}</i></p>
<h1>Ringkasan</h1><p>Tuliskan ringkasan singkat temuan utama dalam 3–5 kalimat.</p>
<h1>Latar Belakang</h1><p>…</p><h1>Hasil</h1><h2>Temuan 1</h2><p>…</p><h2>Temuan 2</h2><p>…</p>
<h1>Rekomendasi</h1><ol><li>…</li><li>…</li></ol>`,
    minutes: () => `<h1 class="doc-title">Notulen Rapat</h1>
<table class="t-header"><tbody><tr><td>Tanggal</td><td>${today()}</td></tr><tr><td>Waktu</td><td>09.00–10.00 WIB</td></tr><tr><td>Tempat</td><td>Ruang rapat / daring</td></tr><tr><td>Notulis</td><td></td></tr></tbody></table>
<h2>Peserta</h2><ul><li></li></ul><h2>Agenda</h2><ol><li></li></ol><h2>Pembahasan</h2><p></p>
<h2>Tindak lanjut</h2><table class="t-header"><tbody><tr><td>Tugas</td><td>PIC</td><td>Tenggat</td></tr><tr><td></td><td></td><td></td></tr></tbody></table>`
  };

  const TPL_EN = {
    welcome: () => `<h1 class="doc-title">Welcome to Lembar</h1>
<p>Lembar is an in-browser document editor with tools similar to Microsoft Word. All changes are <b>saved automatically</b> on this device.</p>
<h1>Where do I start?</h1>
<ul><li>Text and paragraph formatting is on the <b>Home</b> tab: font, size, color, highlight, bullets, alignment, and the styles gallery.</li>
<li>Tables, pictures, links, page breaks, headers &amp; footers are on the <b>Insert</b> tab.</li>
<li>Paper size (A4, F4, Letter), margins, and orientation are on the <b>Layout</b> tab.</li>
<li>Save to <b>DOCX, DOC, PDF</b>, HTML, or TXT from <b>File → Save as</b>.</li>
<li>Open a PDF via <b>File → Edit PDF</b> to add text, drawings, highlights, and signatures.</li></ul>
<h2>AI assistant</h2>
<p>Click the <b>Assistant</b> button at the top right. Ask how to use a feature, or select a paragraph and ask the assistant to fix spelling, summarize, or change its tone.</p>
<table class="t-header"><tbody><tr><td>Shortcut</td><td>Function</td></tr><tr><td>Ctrl + B / I / U</td><td>Bold, italic, underline</td></tr><tr><td>Ctrl + Enter</td><td>Page break</td></tr><tr><td>Ctrl + F / H</td><td>Find / replace</td></tr></tbody></table>
<p>Delete this text and start writing.</p>`,
    blank: () => "<p><br></p>",
    letter: () => `<p style="text-align:center"><b>ORGANIZATION NAME</b><br>Full address, City, Postal Code<br>Tel. (021) 000000 | email@organization.com</p><hr>
<p style="text-align:right">${todayL()}</p>
<p>Ref.&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: 001/ABC/${new Date().getFullYear()}<br>Enclosure&nbsp;: -<br>Subject&nbsp;&nbsp;&nbsp;: <b>Meeting Invitation</b></p>
<p>To:<br>Recipient Name<br>Address</p>
<p>Dear Sir/Madam,</p>
<p style="text-align:justify">With regard to … (write the body of the letter here).</p>
<p style="text-align:justify">Thank you for your attention and cooperation.</p>
<p style="margin-left:9cm">Sincerely,<br><br><br><br><b>Signatory Name</b><br>Title</p>`,
    report: () => `<h1 class="doc-title">Report Title</h1><p><i>Prepared by: Name | ${todayL()}</i></p>
<h1>Summary</h1><p>Write a short summary of the key findings in 3–5 sentences.</p>
<h1>Background</h1><p>…</p><h1>Results</h1><h2>Finding 1</h2><p>…</p><h2>Finding 2</h2><p>…</p>
<h1>Recommendations</h1><ol><li>…</li><li>…</li></ol>`,
    minutes: () => `<h1 class="doc-title">Meeting Minutes</h1>
<table class="t-header"><tbody><tr><td>Date</td><td>${todayL()}</td></tr><tr><td>Time</td><td>09:00–10:00</td></tr><tr><td>Place</td><td>Meeting room / online</td></tr><tr><td>Note taker</td><td></td></tr></tbody></table>
<h2>Attendees</h2><ul><li></li></ul><h2>Agenda</h2><ol><li></li></ol><h2>Discussion</h2><p></p>
<h2>Follow-ups</h2><table class="t-header"><tbody><tr><td>Task</td><td>Owner</td><td>Deadline</td></tr><tr><td></td><td></td><td></td></tr></tbody></table>`
  };
  const TPL_AR = {
    welcome: () => `<h1 class="doc-title">مرحباً بك في Lembar</h1>
<p>Lembar محرر مستندات يعمل داخل المتصفح بأدوات تشبه Microsoft Word. تُحفظ جميع التغييرات <b>تلقائياً</b> على هذا الجهاز.</p>
<h1>من أين أبدأ؟</h1>
<ul><li>تنسيق النص والفقرات في تبويب <b>الرئيسية</b>: الخط والحجم واللون والتمييز والتعداد والمحاذاة ومعرض الأنماط.</li>
<li>الجداول والصور والروابط وفواصل الصفحات والرأس والتذييل في تبويب <b>إدراج</b>.</li>
<li>حجم الورق (A4 وF4 وLetter) والهوامش والاتجاه في تبويب <b>تخطيط الصفحة</b>.</li>
<li>احفظ بصيغة <b>DOCX وDOC وPDF</b> أو HTML أو TXT من <b>ملف ← حفظ باسم</b>.</li>
<li>افتح ملف PDF عبر <b>ملف ← تحرير PDF</b> لإضافة نص ورسم وتمييز وتوقيع.</li></ul>
<h2>مساعد الذكاء الاصطناعي</h2>
<p>انقر زر <b>المساعد</b> في الأعلى. اسأل عن كيفية استخدام ميزة، أو حدد فقرة واطلب من المساعد تصحيح الإملاء أو التلخيص أو تغيير الأسلوب.</p>
<table class="t-header"><tbody><tr><td>الاختصار</td><td>الوظيفة</td></tr><tr><td>Ctrl + B / I / U</td><td>غامق، مائل، تسطير</td></tr><tr><td>Ctrl + Enter</td><td>فاصل صفحة</td></tr><tr><td>Ctrl + F / H</td><td>بحث / استبدال</td></tr></tbody></table>
<p>احذف هذا النص وابدأ الكتابة.</p>`,
    blank: () => "<p><br></p>",
    letter: () => `<p style="text-align:center"><b>اسم الجهة</b><br>العنوان الكامل، المدينة، الرمز البريدي<br>هاتف: 000000 | البريد: email@organization.com</p><hr>
<p style="text-align:left">${todayL()}</p>
<p>الرقم: 001/ABC/${new Date().getFullYear()}<br>المرفقات: -<br>الموضوع: <b>دعوة لاجتماع</b></p>
<p>السيد/السيدة المحترم(ة)<br>اسم المستلم<br>العنوان</p>
<p>تحية طيبة وبعد،</p>
<p style="text-align:justify">بالإشارة إلى … (اكتب نص الخطاب هنا).</p>
<p style="text-align:justify">شاكرين لكم حسن اهتمامكم وتعاونكم.</p>
<p style="text-align:left">وتفضلوا بقبول فائق الاحترام،<br><br><br><br><b>اسم الموقّع</b><br>المسمى الوظيفي</p>`,
    report: () => `<h1 class="doc-title">عنوان التقرير</h1><p><i>إعداد: الاسم | ${todayL()}</i></p>
<h1>الملخص</h1><p>اكتب ملخصاً موجزاً لأهم النتائج في 3–5 جمل.</p>
<h1>الخلفية</h1><p>&rlm;…</p><h1>النتائج</h1><h2>النتيجة 1</h2><p>&rlm;…</p><h2>النتيجة 2</h2><p>&rlm;…</p>
<h1>التوصيات</h1><ol><li>&rlm;…</li><li>&rlm;…</li></ol>`,
    minutes: () => `<h1 class="doc-title">محضر اجتماع</h1>
<table class="t-header"><tbody><tr><td>التاريخ</td><td>${todayL()}</td></tr><tr><td>الوقت</td><td>09:00–10:00</td></tr><tr><td>المكان</td><td>قاعة الاجتماعات / عن بُعد</td></tr><tr><td>كاتب المحضر</td><td></td></tr></tbody></table>
<h2>الحضور</h2><ul><li></li></ul><h2>جدول الأعمال</h2><ol><li></li></ol><h2>النقاش</h2><p>&rlm;</p>
<h2>المتابعة</h2><table class="t-header"><tbody><tr><td>المهمة</td><td>المسؤول</td><td>الموعد النهائي</td></tr><tr><td></td><td></td><td></td></tr></tbody></table>`
  };
  const TEMPLATES = new Proxy({}, { get: (_, k) => (L.i18n.lang === "en" ? TPL_EN : L.i18n.lang === "ar" ? TPL_AR : TPL_ID)[k] });

  // =================== Theme ===================
  const mq = matchMedia("(prefers-color-scheme: dark)");
  function applyTheme() {
    const p = settings.themePref;
    root.dataset.pref = p;
    root.dataset.theme = p === "dark" || (p === "system" && mq.matches) ? "dark" : "light";
    try { localStorage.setItem("lembar:themePref", p); } catch (e) {}
    $("#themeBtn").title = { system: "Tema: ikuti sistem", light: "Tema: terang", dark: "Tema: gelap" }[p];
  }
  mq.addEventListener("change", applyTheme);
  $("#themeBtn").addEventListener("click", () => {
    const o = ["system", "light", "dark"];
    settings.themePref = o[(o.indexOf(settings.themePref) + 1) % 3];
    applyTheme(); saveSettings(); toast($("#themeBtn").title);
  });

  // =================== Ribbon tabs & dropdowns ===================
  function selectTab(name) {
    if (name === "file") { openBackstage(); return; }
    $$(".tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.tab === name)));
    $$(".panel").forEach((p) => p.classList.toggle("active", p.dataset.panel === name));
    closeMenus();
  }
  $("#tabs").addEventListener("click", (e) => {
    const t = e.target.closest(".tab");
    if (t) selectTab(t.dataset.tab);
  });
  const currentTab = () => ($(".tab[aria-selected='true']") || {}).dataset?.tab || "home";

  function closeMenus() {
    $$(".dd-menu.open").forEach((m) => m.classList.remove("open"));
    $$("[data-dd][aria-expanded='true']").forEach((t) => t.setAttribute("aria-expanded", "false"));
  }
  function placeMenu(trigger, menu) {
    // anchor ke grup tombol (split-button / dropdown), bukan hanya tombol caret
    const anchor = trigger.closest(".split-btn, .dd") || trigger;
    const r = anchor.getBoundingClientRect();
    const mw = menu.offsetWidth, mh = menu.offsetHeight, gap = 6, pad = 8;
    const left = Math.max(pad, Math.min(r.left, innerWidth - mw - pad));
    let top = r.bottom + gap;
    if (top + mh > innerHeight - pad && r.top - gap - mh > pad) top = r.top - gap - mh; // balik ke atas
    menu.style.left = Math.round(left) + "px";
    menu.style.top = Math.round(top) + "px";
    menu.style.maxHeight = Math.max(160, innerHeight - pad * 2) + "px";
    menu.dataset.side = top < r.top ? "up" : "down";
  }
  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-dd]");
    if (trigger) {
      const menu = document.getElementById(trigger.dataset.dd);
      const wasOpen = menu.classList.contains("open");
      closeMenus();
      if (!wasOpen) {
        menu.classList.add("open");
        trigger.setAttribute("aria-expanded", "true");
        placeMenu(trigger, menu);
      }
      return;
    }
    if (!e.target.closest(".dd-menu")) closeMenus();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $(".dd-menu.open")) { closeMenus(); } }, true);
  addEventListener("resize", closeMenus);
  $("#ribbon").addEventListener("scroll", closeMenus, { passive: true });
  $("#canvas").addEventListener("scroll", closeMenus, { passive: true });
  $$("[data-dd]").forEach((t) => { t.setAttribute("aria-haspopup", "true"); t.setAttribute("aria-expanded", "false"); });
  // menjaga seleksi editor saat klik ribbon
  $("#ribbon").addEventListener("mousedown", (e) => {
    if (e.target.closest("button") && !e.target.closest("select,input")) e.preventDefault();
  });
  $$(".dd-menu").forEach((m) => m.addEventListener("mousedown", (e) => e.preventDefault()));

  // =================== Selection ===================
  let savedRange = null;
  let lastScope = null; // ["header"|"editor"|"footer"]
  const editables = [editor, hfHeader, hfFooter];
  const inEditable = (node) => editables.find((el) => el.contains(node));

  document.addEventListener("selectionchange", () => {
    const sel = getSelection();
    if (!sel.rangeCount) return;
    const r = sel.getRangeAt(0);
    const host = inEditable(r.commonAncestorContainer);
    if (host) {
      savedRange = r.cloneRange();
      lastScope = host;
      refreshState();
    }
  });

  function restoreSelection() {
    // Jika seleksi aktif masih di dalam area edit, pakai yang itu (paling mutakhir)
    const cur = getSelection();
    if (cur.rangeCount && inEditable(cur.getRangeAt(0).commonAncestorContainer) && editables.includes(document.activeElement)) {
      savedRange = cur.getRangeAt(0).cloneRange();
      lastScope = inEditable(cur.getRangeAt(0).commonAncestorContainer);
      return;
    }
    const host = lastScope || editor;
    host.focus({ preventScroll: true });
    if (savedRange && host.contains(savedRange.commonAncestorContainer)) {
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(savedRange);
    }
  }

  function exec(cmd, val = null) {
    restoreSelection();
    document.execCommand("styleWithCSS", false, true);
    document.execCommand(cmd, false, val);
    afterChange();
  }

  function insertHTML(html) {
    restoreSelection();
    document.execCommand("insertHTML", false, html);
    afterChange();
  }

  // =================== State refresh ===================
  const fontNameSel = $("#fontName");
  const fontSizeSel = $("#fontSize");
  function refreshState() {
    $$("[data-state]").forEach((b) => {
      let on = false;
      try { on = document.queryCommandState(b.dataset.state); } catch (e) {}
      b.classList.toggle("on", on);
    });
    const sel = getSelection();
    if (!sel.rangeCount) return;
    let node = sel.getRangeAt(0).startContainer;
    if (node.nodeType === 3) node = node.parentElement;
    if (!node || !inEditable(node)) return;
    const cs = getComputedStyle(node);
    const fam = cs.fontFamily.split(",")[0].replace(/["']/g, "").trim();
    if (![...fontNameSel.options].some((o) => o.value === fam)) {
      fontNameSel.querySelector("[data-custom]")?.remove();
      const o = new Option(fam, fam);
      o.dataset.custom = "1";
      fontNameSel.add(o);
    }
    fontNameSel.value = fam;
    const pt = Math.round(parseFloat(cs.fontSize) * 0.75 * 2) / 2;
    if (![...fontSizeSel.options].some((o) => Number(o.value) === pt)) {
      fontSizeSel.querySelector("[data-custom]")?.remove();
      const o = new Option(String(pt), String(pt));
      o.dataset.custom = "1";
      fontSizeSel.add(o);
    }
    fontSizeSel.value = String(pt);
    // style gallery
    const block = blockOf(node);
    const tag = block ? block.tagName.toLowerCase() : "p";
    const style = tag === "h1" && block.classList.contains("doc-title") ? "title" : tag;
    $$("#styles .st").forEach((b) => b.classList.toggle("on", b.dataset.style === style));
    // table tab
    const cell = node.closest("td,th");
    const inTable = !!(cell && editor.contains(cell));
    $("#tableTab").hidden = !inTable;
    if (!inTable && currentTab() === "table") selectTab("home");
    if (inTable) {
      const t = cell.closest("table");
      $("#tblHeader").checked = t.classList.contains("t-header");
      $("#tblStripe").checked = t.classList.contains("t-stripe");
    $("#tblNoBorder").checked = t.classList.contains("t-noborder");
    }
  }

  const BLOCKS = "p,h1,h2,h3,h4,h5,h6,blockquote,pre,li,div";
  function blockOf(node) {
    if (node && node.nodeType === 3) node = node.parentElement;
    while (node && node !== editor && !inEditableRoot(node)) {
      if (node.matches && node.matches(BLOCKS)) return node;
      node = node.parentElement;
    }
    return null;
  }
  const inEditableRoot = (n) => editables.includes(n);

  function selectedBlocks() {
    restoreSelection();
    const sel = getSelection();
    if (!sel.rangeCount) return [];
    const range = sel.getRangeAt(0);
    const host = lastScope || editor;
    const all = $$(BLOCKS, host).filter((b) => !b.querySelector(BLOCKS.replace("div", "p")) || b.tagName === "LI");
    const hit = all.filter((b) => range.intersectsNode(b));
    if (!hit.length) {
      const b = blockOf(range.startContainer);
      return b ? [b] : [];
    }
    return hit;
  }

  // =================== Commands ===================
  const COLORS = ["#000000", "#404040", "#7F7F7F", "#BFBFBF", "#FFFFFF", "#C00000", "#FF0000", "#FFC000",
    "#FFFF00", "#92D050", "#00B050", "#00B0F0", "#0070C0", "#002060", "#7030A0", "#1F4E9E"];
  const HILITES = ["#FFF176", "#C5E1A5", "#80DEEA", "#F48FB1", "#CE93D8", "#FFCC80", "#B0BEC5", "#90CAF9"];
  let fontColor = "#D32F2F";
  let hiliteColor = "#FFF176";

  function buildPalettes() {
    $("#colorMenu").innerHTML = `<button class="none" data-color="auto">Otomatis</button>` + COLORS.map((c) => `<button style="--c:${c}" data-color="${c}" title="${c}"></button>`).join("");
    $("#hiliteMenu").innerHTML = `<button class="none" data-hilite="none">Tanpa warna</button>` + HILITES.map((c) => `<button style="--c:${c}" data-hilite="${c}" title="${c}"></button>`).join("");
    $("#colorMenu").addEventListener("click", (e) => {
      const b = e.target.closest("[data-color]"); if (!b) return;
      if (b.dataset.color === "auto") { exec("foreColor", "#000000"); }
      else { fontColor = b.dataset.color; $("#colorSwatch").style.setProperty("--c", fontColor); exec("foreColor", fontColor); }
      closeMenus();
    });
    $("#hiliteMenu").addEventListener("click", (e) => {
      const b = e.target.closest("[data-hilite]"); if (!b) return;
      if (b.dataset.hilite === "none") exec("hiliteColor", "transparent");
      else { hiliteColor = b.dataset.hilite; $("#hiliteSwatch").style.setProperty("--c", hiliteColor); exec("hiliteColor", hiliteColor); }
      closeMenus();
    });
    const SYMBOLS = "©®™°±×÷≠≤≥≈∞√∑πΩµ€£¥₹§¶•…–—“”‘’«»←→↑↓✓✗★☆♥☺αβγδ½¼¾²³".split("");
    $("#symbolMenu").innerHTML = SYMBOLS.map((s) => `<button data-sym="${s}">${s}</button>`).join("");
    $("#symbolMenu").addEventListener("click", (e) => {
      const b = e.target.closest("[data-sym]"); if (!b) return;
      exec("insertText", b.dataset.sym); closeMenus();
    });
  }

  function setFontSize(pt) {
    restoreSelection();
    const sel = getSelection();
    if (!sel.rangeCount) return;
    if (sel.isCollapsed) {
      // tanpa seleksi: sisipkan span kosong agar ketikan berikutnya memakai ukuran ini
      document.execCommand("insertHTML", false, `<span style="font-size:${pt}pt">\u200B</span>`);
    } else {
      document.execCommand("styleWithCSS", false, false);
      document.execCommand("fontSize", false, "7");
      $$('font[size="7"]', lastScope || editor).forEach((f) => {
        const span = document.createElement("span");
        span.style.fontSize = pt + "pt";
        span.innerHTML = f.innerHTML;
        // hapus ukuran lama di dalamnya
        $$("[style]", span).forEach((n) => n.style.removeProperty("font-size"));
        f.replaceWith(span);
      });
    }
    afterChange();
    refreshState();
  }
  function stepFont(dir) {
    const sizes = [...fontSizeSel.options].map((o) => Number(o.value)).sort((a, b) => a - b);
    const cur = Number(fontSizeSel.value) || 11;
    const next = dir > 0 ? sizes.find((s) => s > cur) || cur + 2 : [...sizes].reverse().find((s) => s < cur) || Math.max(1, cur - 1);
    setFontSize(next);
  }

  function setBlockStyle(style) {
    const map = { p: "P", title: "H1", h1: "H1", h2: "H2", h3: "H3", blockquote: "BLOCKQUOTE", pre: "PRE" };
    exec("formatBlock", map[style]);
    selectedBlocks().forEach((b) => {
      if (/^H[1-6]$/.test(b.tagName)) b.classList.toggle("doc-title", style === "title");
    });
    afterChange();
    refreshState();
  }

  function setLineSpacing(v) {
    selectedBlocks().forEach((b) => (b.style.lineHeight = v));
    afterChange();
    closeMenus();
  }

  function changeCase(mode) {
    restoreSelection();
    const sel = getSelection();
    const text = sel.toString();
    if (!text) { toast("Pilih teks yang ingin diubah dulu"); return; }
    let out = text;
    if (mode === "upper") out = text.toLocaleUpperCase("id");
    if (mode === "lower") out = text.toLocaleLowerCase("id");
    if (mode === "title") out = text.toLocaleLowerCase("id").replace(/(^|[\s(“"'-])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase("id"));
    if (mode === "sentence") out = text.toLocaleLowerCase("id").replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase("id"));
    document.execCommand("insertText", false, out);
    afterChange();
    closeMenus();
  }

  // Format painter
  let painter = null;
  function startPainter() {
    restoreSelection();
    const sel = getSelection();
    let node = sel.rangeCount ? sel.getRangeAt(0).startContainer : null;
    if (node && node.nodeType === 3) node = node.parentElement;
    if (!node || !inEditable(node)) { toast("Klik teks sumber formatnya dulu"); return; }
    const cs = getComputedStyle(node);
    const deco = (tag) => !!node.closest(tag);
    painter = {
      bold: parseInt(cs.fontWeight) >= 600, italic: cs.fontStyle === "italic",
      underline: deco("u") || cs.textDecorationLine.includes("underline"),
      strike: deco("s,strike,del") || cs.textDecorationLine.includes("line-through"),
      color: rgbToHex(cs.color), font: cs.fontFamily.split(",")[0].replace(/["']/g, ""),
      size: Math.round(parseFloat(cs.fontSize) * 0.75 * 2) / 2
    };
    $("#painterBtn").classList.add("on");
    toast("Format disalin. Pilih teks tujuan.");
  }
  function applyPainter() {
    if (!painter) return;
    const p = painter;
    painter = null;
    $("#painterBtn").classList.remove("on");
    const sel = getSelection();
    if (sel.isCollapsed) return;
    document.execCommand("removeFormat");
    document.execCommand("styleWithCSS", false, true);
    if (p.bold) document.execCommand("bold");
    if (p.italic) document.execCommand("italic");
    if (p.underline) document.execCommand("underline");
    if (p.strike) document.execCommand("strikeThrough");
    if (p.color && p.color !== "#000000") document.execCommand("foreColor", false, p.color);
    document.execCommand("fontName", false, p.font);
    setFontSize(p.size);
  }
  editor.addEventListener("mouseup", () => setTimeout(applyPainter, 0));

  // Clipboard
  function cleanPasteHtml(html) {
    const clean = DOMPurify.sanitize(html, {
      FORBID_TAGS: ["style", "script", "meta", "link", "title", "xml", "o:p"],
      FORBID_ATTR: ["class", "id", "lang", "dir"]
    });
    const tmp = document.createElement("div");
    tmp.innerHTML = clean;
    $$("[style]", tmp).forEach((el) => {
      const keep = ["font-weight", "font-style", "text-decoration", "color", "background-color", "text-align", "font-size", "font-family"];
      const s = el.style;
      const kept = keep.map((k) => (s.getPropertyValue(k) ? `${k}:${s.getPropertyValue(k)}` : "")).filter(Boolean).join(";");
      kept ? el.setAttribute("style", kept) : el.removeAttribute("style");
    });
    return tmp.innerHTML;
  }
  editor.addEventListener("paste", (e) => {
    const dt = e.clipboardData;
    const files = [...dt.files].filter((f) => f.type.startsWith("image/"));
    if (files.length) { e.preventDefault(); files.forEach(insertImageFile); return; }
    const html = dt.getData("text/html");
    if (html) {
      e.preventDefault();
      document.execCommand("insertHTML", false, cleanPasteHtml(html));
    }
  });
  async function pasteFromButton() {
    restoreSelection();
    try {
      const items = await navigator.clipboard.read();
      for (const it of items) {
        if (it.types.includes("text/html")) { insertHTML(cleanPasteHtml(await (await it.getType("text/html")).text())); return; }
        const img = it.types.find((t) => t.startsWith("image/"));
        if (img) { insertImageFile(await it.getType(img)); return; }
        if (it.types.includes("text/plain")) { exec("insertText", await (await it.getType("text/plain")).text()); return; }
      }
    } catch (e) {
      toast("Tidak bisa membaca clipboard. Gunakan Ctrl+V.");
    }
  }

  // Images
  async function insertImageFile(file) {
    const url = await readAs(file, "readAsDataURL");
    insertHTML(`<img src="${url}" alt="" style="width:50%">`);
  }

  // Links
  async function insertLink() {
    restoreSelection();
    const sel = getSelection();
    const text = sel.toString();
    let a = sel.anchorNode && (sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode).closest("a");
    const res = await L.ask(a ? "Edit tautan" : "Sisipkan tautan", [
      { name: "text", label: "Teks yang ditampilkan", value: a ? a.textContent : text },
      { name: "url", label: "Alamat (URL)", value: a ? a.getAttribute("href") : "https://", placeholder: "https://" }
    ], a ? "Simpan" : "Sisipkan");
    if (!res || !res.url.trim()) return;
    let url = res.url.trim();
    if (!/^(https?:|mailto:|tel:|#)/i.test(url)) url = "https://" + url;
    restoreSelection();
    if (a) { a.href = url; a.textContent = res.text || url; afterChange(); return; }
    insertHTML(`<a href="${esc(url)}">${esc(res.text || url)}</a>`);
  }

  // Table
  function buildTablePicker() {
    const grid = $("#tpGrid");
    grid.innerHTML = Array.from({ length: 80 }, (_, i) => `<span data-r="${Math.floor(i / 10) + 1}" data-c="${(i % 10) + 1}"></span>`).join("");
    grid.addEventListener("mouseover", (e) => {
      const s = e.target.closest("span"); if (!s) return;
      const r = +s.dataset.r, c = +s.dataset.c;
      $$("span", grid).forEach((x) => x.classList.toggle("hl", +x.dataset.r <= r && +x.dataset.c <= c));
      $("#tpLabel").textContent = `Tabel ${c} × ${r}`;
    });
    grid.addEventListener("click", (e) => {
      const s = e.target.closest("span"); if (!s) return;
      const r = +s.dataset.r, c = +s.dataset.c;
      const row = "<tr>" + "<td><br></td>".repeat(c) + "</tr>";
      const before = new Set($$("table", editor));
      insertHTML(`<table class="t-header"><tbody>${row.repeat(r)}</tbody></table><p><br></p>`);
      const t = $$("table", editor).find((x) => !before.has(x));
      if (t && t.rows.length) {
        const range = document.createRange();
        range.selectNodeContents(t.rows[0].cells[0]);
        range.collapse(true);
        getSelection().removeAllRanges();
        getSelection().addRange(range);
      }
      closeMenus();
    });
  }
  function tableOp(op) {
    restoreSelection();
    const sel = getSelection();
    let n = sel.anchorNode;
    if (n && n.nodeType === 3) n = n.parentElement;
    const cell = n && n.closest("td,th");
    if (!cell) return;
    const tr = cell.parentElement, table = cell.closest("table");
    const ci = [...tr.children].indexOf(cell);
    const newCell = () => Object.assign(document.createElement("td"), { innerHTML: "<br>" });
    if (op === "rowAbove" || op === "rowBelow") {
      const nr = document.createElement("tr");
      [...tr.children].forEach(() => nr.appendChild(newCell()));
      op === "rowAbove" ? tr.before(nr) : tr.after(nr);
    }
    if (op === "colLeft" || op === "colRight") {
      $$("tr", table).forEach((row) => {
        const ref = row.children[ci];
        if (!ref) return;
        op === "colLeft" ? ref.before(newCell()) : ref.after(newCell());
      });
    }
    if (op === "delRow") { tr.remove(); if (!$("tr", table)) table.remove(); }
    if (op === "delCol") { $$("tr", table).forEach((row) => row.children[ci] && row.children[ci].remove()); if (!$("td,th", table)) table.remove(); }
    if (op === "delTable") table.remove();
    afterChange();
    refreshState();
  }
  $("#tblHeader").addEventListener("change", (e) => { const t = currentTable(); if (t) { t.classList.toggle("t-header", e.target.checked); afterChange(); } });
  $("#tblStripe").addEventListener("change", (e) => { const t = currentTable(); if (t) { t.classList.toggle("t-stripe", e.target.checked); afterChange(); } });
  function currentTable() {
    if (!savedRange) return null;
    let n = savedRange.startContainer;
    if (n.nodeType === 3) n = n.parentElement;
    return n.closest("table");
  }

  function insertPageBreak() {
    insertHTML(`<div class="page-break" contenteditable="false"></div><p><br></p>`);
    setTimeout(() => {
      updateBounds();
      const sel = getSelection();
      if (!sel.rangeCount) return;
      const r = sel.getRangeAt(0), node = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
      node && node.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 60);
  }

  // Header & footer
  function toggleHeaderFooter(force) {
    const show = force ?? hfHeader.hidden;
    hfHeader.hidden = hfFooter.hidden = !show;
    $('[data-cmd="headerFooter"]').classList.toggle("on", show);
    if (show) { hfHeader.focus(); toast("Klik area header/footer untuk mengedit. Isi kosong tidak ikut diekspor."); }
    docs[activeId].showHF = show;
    persist();
    updateBounds();
  }

  // Speech
  function speak() {
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); $("#speakBtn").classList.remove("on"); return; }
    const sel = getSelection();
    const text = (sel.rangeCount && inEditable(sel.anchorNode) && sel.toString()) || editor.innerText;
    if (!text.trim()) return;
    const u = new SpeechSynthesisUtterance(text.slice(0, 30000));
    u.lang = { en: "en-US", id: "id-ID", ar: "ar-SA" }[L.i18n.lang];
    u.onend = () => $("#speakBtn").classList.remove("on");
    $("#speakBtn").classList.add("on");
    speechSynthesis.speak(u);
  }

  function wordCount() {
    const text = editor.innerText;
    const words = (text.match(/[\p{L}\p{N}'’-]+/gu) || []).length;
    const chars = text.replace(/\n/g, "").length;
    const noSpace = text.replace(/\s/g, "").length;
    const paras = $$("p,li,h1,h2,h3,h4,blockquote,pre", editor).filter((p) => p.innerText.trim()).length;
    $("#countGrid").innerHTML = `
      <dt>Halaman (perkiraan)</dt><dd>${pageCount}</dd><dt>Kata</dt><dd>${words.toLocaleString(L.locale)}</dd>
      <dt>Karakter (tanpa spasi)</dt><dd>${noSpace.toLocaleString(L.locale)}</dd><dt>Karakter (dengan spasi)</dt><dd>${chars.toLocaleString(L.locale)}</dd>
      <dt>Paragraf</dt><dd>${paras.toLocaleString(L.locale)}</dd>`;
    $("#countDialog").showModal();
  }

  const commands = {
    undo: () => exec("undo"), redo: () => exec("redo"),
    paste: pasteFromButton,
    cut: () => exec("cut"), copy: () => exec("copy"),
    painter: () => (painter ? (painter = null, $("#painterBtn").classList.remove("on")) : startPainter()),
    bold: () => exec("bold"), italic: () => exec("italic"), underline: () => exec("underline"),
    strikeThrough: () => exec("strikeThrough"), subscript: () => exec("subscript"), superscript: () => exec("superscript"),
    growFont: () => stepFont(1), shrinkFont: () => stepFont(-1),
    clear: () => { exec("removeFormat"); exec("unlink"); },
    color: () => exec("foreColor", fontColor),
    hilite: () => exec("hiliteColor", hiliteColor),
    insertUnorderedList: () => exec("insertUnorderedList"),
    insertOrderedList: () => exec("insertOrderedList"),
    outdent: () => exec("outdent"), indent: () => exec("indent"),
    justifyLeft: () => exec("justifyLeft"), justifyCenter: () => exec("justifyCenter"),
    justifyRight: () => exec("justifyRight"), justifyFull: () => exec("justifyFull"),
    find: () => openFind(false), replace: () => openFind(true),
    pageBreak: insertPageBreak,
    toc: () => insertToc(),
    tocUpdate: () => updateToc(),
    pageSetup: () => openPageSetup(),
    printPreview: () => openPreview(),
    image: () => $("#imgInput").click(),
    hr: () => insertHTML("<hr><p><br></p>"),
    link: insertLink,
    date: () => exec("insertText", today()),
    headerFooter: () => toggleHeaderFooter(),
    spell: () => {
      settings.spell = !settings.spell;
      editables.forEach((el) => (el.spellcheck = settings.spell));
      $("#spellBtn").classList.toggle("on", settings.spell);
      toast(settings.spell ? "Cek ejaan aktif (kata salah digaris bawahi merah)" : "Cek ejaan dimatikan");
      saveSettings();
    },
    wordCount, speak,
    focus: () => { app.classList.add("focus-mode"); toast("Mode fokus. Tekan Esc untuk keluar."); }
  };

  document.addEventListener("click", (e) => {
    const c = e.target.closest("[data-cmd]");
    if (c && commands[c.dataset.cmd]) { commands[c.dataset.cmd](); return; }
    const st = e.target.closest("[data-style]");
    if (st) { setBlockStyle(st.dataset.style); return; }
    const sp = e.target.closest("[data-spacing]");
    if (sp) { setLineSpacing(sp.dataset.spacing); return; }
    const cs = e.target.closest("[data-case]");
    if (cs) { changeCase(cs.dataset.case); return; }
    const tb = e.target.closest("[data-table]");
    if (tb) { tableOp(tb.dataset.table); return; }
    const mg = e.target.closest("[data-margin]");
    if (mg) { setSetup({ margin: mg.dataset.margin, mLeft: null, mRight: null, mTop: null, mBottom: null }); closeMenus(); return; }
    const or = e.target.closest("[data-orient]");
    if (or) { setSetup({ orient: or.dataset.orient }); closeMenus(); return; }
    const sz = e.target.closest("[data-size]");
    if (sz) { setSetup({ size: sz.dataset.size }); closeMenus(); return; }
    const z = e.target.closest("[data-zoom]");
    if (z) { zoomCmd(z.dataset.zoom); return; }
  });

  fontNameSel.addEventListener("change", () => { exec("fontName", fontNameSel.value); });
  fontSizeSel.addEventListener("change", () => setFontSize(Number(fontSizeSel.value)));
  $("#imgInput").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) insertImageFile(f); e.target.value = ""; });

  // Image selection tools
  const imgTools = $("#imgTools");
  let selImg = null;
  function selectImage(img) {
    if (selImg) selImg.classList.remove("sel-img");
    selImg = img;
    if (!img) { imgTools.hidden = true; return; }
    img.classList.add("sel-img");
    positionImgTools();
    imgTools.hidden = false;
  }
  function positionImgTools() {
    if (!selImg) return;
    const r = selImg.getBoundingClientRect();
    imgTools.style.left = Math.max(8, r.left) + "px";
    imgTools.style.top = Math.max(60, r.top - 44) + "px";
  }
  editor.addEventListener("click", (e) => selectImage(e.target.tagName === "IMG" ? e.target : null));
  canvas.addEventListener("scroll", positionImgTools);
  imgTools.addEventListener("mousedown", (e) => e.preventDefault());
  imgTools.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b || !selImg) return;
    if (b.dataset.imgw) selImg.style.width = b.dataset.imgw + "%";
    if (b.dataset.imga) {
      const al = b.dataset.imga;
      selImg.style.display = "block";
      selImg.style.float = "";
      selImg.style.marginLeft = al === "left" ? "0" : "auto";
      selImg.style.marginRight = al === "right" ? "0" : "auto";
    }
    if (b.dataset.imgwrap) {
      const w = b.dataset.imgwrap;
      selImg.style.display = w === "inline" ? "" : "inline";
      selImg.style.float = w === "inline" ? "" : w;
      selImg.style.margin = w === "left" ? "4px 14px 6px 0" : w === "right" ? "4px 0 6px 14px" : "";
    }
    if (b.hasAttribute("data-imgalt")) {
      const img = selImg;
      L.ask("Teks alternatif gambar", [{ name: "alt", label: "Deskripsi singkat gambar (untuk pembaca layar)", value: img.getAttribute("alt") || "" }], "Simpan").then((r) => {
        if (r) { img.setAttribute("alt", r.alt.trim()); afterChange(); toast("Teks alternatif disimpan"); }
      });
      return;
    }
    if (b.hasAttribute("data-imgdel")) { selImg.remove(); selectImage(null); }
    afterChange();
    positionImgTools();
  });

  // =================== Find & Replace ===================
  const findBar = $("#findBar"), findInput = $("#findInput"), replaceInput = $("#replaceInput");
  let hits = [], hitIdx = -1;
  function clearHits() {
    $$("mark.find-hl", editor).forEach((m) => m.replaceWith(...m.childNodes));
    editor.normalize();
    hits = []; hitIdx = -1;
  }
  function runFind() {
    clearHits();
    const q = findInput.value;
    if (!q) { $("#findCount").textContent = ""; return; }
    const ql = q.toLocaleLowerCase();
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((node) => {
      let text = node.nodeValue, idx, cur = node;
      while ((idx = cur.nodeValue.toLocaleLowerCase().indexOf(ql)) !== -1) {
        const match = cur.splitText(idx);
        cur = match.splitText(q.length);
        const mark = document.createElement("mark");
        mark.className = "find-hl";
        match.replaceWith(mark);
        mark.appendChild(match);
        hits.push(mark);
      }
    });
    $("#findCount").textContent = hits.length ? `0/${hits.length}` : "0 hasil";
    if (hits.length) gotoHit(0);
  }
  function gotoHit(i) {
    if (!hits.length) return;
    hits[hitIdx]?.classList.remove("current");
    hitIdx = (i + hits.length) % hits.length;
    const h = hits[hitIdx];
    h.classList.add("current");
    h.scrollIntoView({ block: "center", behavior: "smooth" });
    $("#findCount").textContent = `${hitIdx + 1}/${hits.length}`;
  }
  function openFind(withReplace) {
    findBar.hidden = false;
    $("#replaceRow").hidden = !withReplace;
    const sel = getSelection().toString();
    if (sel && sel.length < 80) findInput.value = sel;
    findInput.focus(); findInput.select();
    if (findInput.value) runFind();
  }
  function closeFind() { findBar.hidden = true; clearHits(); editor.focus(); }
  findInput.addEventListener("input", debounce(runFind, 200));
  findInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); gotoHit(hitIdx + (e.shiftKey ? -1 : 1)); }
    if (e.key === "Escape") closeFind();
  });
  replaceInput.addEventListener("keydown", (e) => { if (e.key === "Escape") closeFind(); });
  $("#findNext").onclick = () => gotoHit(hitIdx + 1);
  $("#findPrev").onclick = () => gotoHit(hitIdx - 1);
  $("#findClose").onclick = closeFind;
  $("#replaceOne").onclick = () => {
    if (!hits.length) return;
    const h = hits[hitIdx];
    h.replaceWith(document.createTextNode(replaceInput.value));
    hits.splice(hitIdx, 1);
    $("#findCount").textContent = hits.length ? `${hitIdx}/${hits.length}` : "0 hasil";
    afterChange();
    if (hits.length) gotoHit(hitIdx);
  };
  $("#replaceAll").onclick = () => {
    const n = hits.length;
    hits.forEach((h) => h.replaceWith(document.createTextNode(replaceInput.value)));
    hits = []; editor.normalize();
    $("#findCount").textContent = "0 hasil";
    afterChange();
    toast(`${n} teks diganti`);
  };

  // =================== Page setup, bounds, zoom ===================
  function setSetup(patch) {
    const d = docs[activeId];
    d.setup = { ...DEFAULT_SETUP, ...d.setup, ...patch };
    applySetup();
    persist();
  }
  function applySetup() {
    const s = { ...DEFAULT_SETUP, ...docs[activeId].setup };
    let [w, h] = SIZES[s.size] || SIZES.A4;
    if (s.orient === "landscape") [w, h] = [h, w];
    const [mt, mr, mb, ml] = marginsOf(s);
    const st = page.style;
    st.setProperty("--page-w", w * CM + "px");
    st.setProperty("--page-h", h * CM + "px");
    st.setProperty("--m-top", mt * CM + "px");
    st.setProperty("--m-right", mr * CM + "px");
    st.setProperty("--m-bottom", mb * CM + "px");
    st.setProperty("--m-left", ml * CM + "px");
    const customMargin = [s.mLeft, s.mRight, s.mTop, s.mBottom].some((v) => v != null);
    $$("[data-margin]").forEach((b) => b.classList.toggle("on", !customMargin && b.dataset.margin === s.margin));
    $$("[data-orient]").forEach((b) => b.classList.toggle("on", b.dataset.orient === s.orient));
    $$("[data-size]").forEach((b) => b.classList.toggle("on", b.dataset.size === s.size));
    updateBounds();
    renderRuler();
    syncPnMenu();
  }

  // ---- Paginasi: tiap lembar dipisah celah nyata, seperti Word ----
  const GAP = 28; // jarak antar lembar (px)
  let pageCount = 1;
  let boundaries = [];   // awal konten tiap halaman berikutnya (relatif ke awal konten halaman 1)
  let paginating = false;
  const clearPush = (el) => {
    el.classList.remove("pg-first");
    el.style.removeProperty("--pg-push");
    if (!el.getAttribute("style")) el.removeAttribute("style");
    if (!el.getAttribute("class")) el.removeAttribute("class");
  };
  function updateBounds() {
    if (paginating || app.dataset.mode !== "doc" || !docs[activeId]) return;
    paginating = true;
    try { paginate(); } finally { paginating = false; }
    updatePageStatus();
  }
  function paginate() {
    const s = { ...DEFAULT_SETUP, ...docs[activeId].setup };
    const size = SIZES[s.size] || SIZES.A4;
    const hCm = s.orient === "landscape" ? size[0] : size[1];
    const [mt, , mb] = marginsOf(s);
    const mtPx = mt * CM, mbPx = mb * CM;
    const contentH = (hCm - mt - mb) * CM;
    const gapTotal = mbPx + GAP + mtPx;
    $$(".pg-first", editor).forEach(clearPush);
    const top = editor.offsetTop + parseFloat(getComputedStyle(editor).paddingTop);

    const units = [];
    for (const el of editor.children) {
      if (el.matches("ul,ol")) units.push(...[...el.children].filter((c) => c.tagName === "LI"));
      else units.push(el);
    }
    boundaries = [];
    const bands = [];
    const sheets = [{ S: 0, hard: true }];
    let S = 0, force = false;
    // dorong blok ke awal halaman berikutnya lewat margin-top (hanya tampilan, dibuang saat simpan)
    const push = (b, t) => {
      const target = S + contentH + gapTotal;
      const m0 = parseFloat(getComputedStyle(b).marginTop) || 0;
      let p = m0 + target - t;
      b.classList.add("pg-first");
      b.style.setProperty("--pg-push", p + "px");
      let t2 = b.offsetTop - top;
      if (Math.abs(t2 - target) > 0.5) {
        p += target - t2;
        b.style.setProperty("--pg-push", p + "px");
        t2 = b.offsetTop - top;
      }
      bands.push({ y: S + contentH + mbPx, n: boundaries.length + 2 });
      S = target;
      boundaries.push(S);
      sheets.push({ S, hard: true });
      return t2;
    };
    for (const b of units) {
      if (b.classList.contains("page-break")) { force = true; continue; }
      let t = b.offsetTop - top;
      const h = b.offsetHeight;
      const off = t - S;
      if (force && off > 1) t = push(b, t);
      else if (off >= contentH - 1) t = push(b, t);
      else if (off > 1 && off + h > contentH + 1 && h <= contentH) t = push(b, t);
      force = false;
      // blok lebih tinggi dari satu halaman: mengalir lewat batas (garis putus-putus)
      while (t - S + h > contentH + 1) {
        S += contentH;
        boundaries.push(S);
        sheets.push({ S, hard: false });
        bands.push({ y: S, soft: true, n: boundaries.length + 1 });
      }
    }
    pageCount = boundaries.length + 1;
    page.style.setProperty("--page-min", Math.round(top + S + contentH + mbPx) + "px");
    // header/footer (termasuk nomor halaman) diulang di setiap lembar sebagai lapisan tampilan
    const hdr = hfHeader.hidden ? "" : DOMPurify.sanitize(hfHeader.innerHTML);
    const ftr = hfFooter.hidden ? "" : DOMPurify.sanitize(hfFooter.innerHTML);
    let ov = "";
    if ((hdr.replace(/<[^>]+>/g, "").trim()) || (ftr.replace(/<[^>]+>/g, "").trim())) {
      sheets.forEach((sh, k) => {
        if (!sh.hard) return;
        const fill = (h) => h.replace(/\{hal\}/g, k + 1).replace(/\{jml\}/g, pageCount);
        if (hdr) ov += `<div class="hf-ov hf-ov--header" style="top:${k === 0 ? 0 : top + sh.S - mtPx}px;height:${mtPx}px">${fill(hdr)}</div>`;
        const endsHard = k === sheets.length - 1 || sheets[k + 1].hard;
        if (ftr && endsHard) ov += `<div class="hf-ov hf-ov--footer" style="top:${top + sh.S + contentH}px;height:${mbPx}px">${fill(ftr)}</div>`;
      });
    }
    $("#bounds").innerHTML = bands.map((g) => g.soft
      ? `<i style="top:${top + g.y}px" data-n="${g.n}"></i>`
      : `<i class="gap" style="top:${top + g.y}px;height:${GAP}px" data-n="${g.n}"></i>`).join("") + ov;
  }
  function updatePageStatus() {
    if (app.dataset.mode !== "doc") return;
    let current = 1;
    const sel = getSelection();
    if (sel.rangeCount && editor.contains(sel.anchorNode)) {
      const r = sel.getRangeAt(0).getBoundingClientRect();
      const er = editor.getBoundingClientRect();
      const z = settings.zoom / 100;
      const y = (r.top - er.top) / z - parseFloat(getComputedStyle(editor).paddingTop);
      current = boundaries.filter((b) => b <= y + 2).length + 1;
    }
    $("#stPage").textContent = `Halaman ${Math.min(current, pageCount)} dari ${pageCount}`;
  }
  document.addEventListener("selectionchange", debounce(updatePageStatus, 120));

  function setZoom(z) {
    settings.zoom = Math.max(50, Math.min(200, Math.round(z)));
    page.style.zoom = settings.zoom / 100;
    $("#zoomRange").value = settings.zoom;
    $("#stZoom").textContent = settings.zoom + "%";
    if (L.pdf) L.pdf.setZoom(settings.zoom / 100);
    positionImgTools();
    renderRuler();
    saveSettings();
  }
  function zoomCmd(cmd) {
    if (cmd === "in") setZoom(settings.zoom + 10);
    else if (cmd === "out") setZoom(settings.zoom - 10);
    else if (cmd === "100") setZoom(100);
    else if (cmd === "fit") {
      const w = app.dataset.mode === "pdf" ? (L.pdf.pageWidth() || 800) : page.offsetWidth;
      setZoom(((canvas.clientWidth - 64) / w) * 100);
    }
  }
  $("#zoomRange").addEventListener("input", (e) => setZoom(+e.target.value));
  canvas.addEventListener("wheel", (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    setZoom(settings.zoom + (e.deltaY < 0 ? 10 : -10));
  }, { passive: false });

  $("#optBounds").addEventListener("change", (e) => { settings.bounds = e.target.checked; page.classList.toggle("hide-bounds", !settings.bounds); saveSettings(); });
  $("#optDarkPaper").addEventListener("change", (e) => { settings.darkPaper = e.target.checked; root.classList.toggle("dark-paper", settings.darkPaper); saveSettings(); });

  // =================== Nomor halaman ===================
  const PN_FMT = { n: "{hal}", halaman: "Halaman {hal}", slash: "{hal} / {jml}", dari: "Halaman {hal} dari {jml}" };
  function showHeaderFooter() {
    if (!hfHeader.hidden) return;
    hfHeader.hidden = hfFooter.hidden = false;
    $('[data-cmd="headerFooter"]').classList.add("on");
    docs[activeId].showHF = true;
  }
  function syncPnMenu() {
    const pn = docs[activeId] && docs[activeId].pn;
    $$("[data-pn]").forEach((b) => b.classList.toggle("on", !!pn && b.dataset.pn === pn.pos + ":" + pn.align));
    $$("[data-pnfmt]").forEach((b) => b.classList.toggle("on", !!pn && b.dataset.pnfmt === pn.fmt));
  }
  function setPageNumber(pos, align, fmt) {
    const d = docs[activeId];
    $$(".pn", hfHeader).concat($$(".pn", hfFooter)).forEach((n) => n.remove());
    if (pos === "remove") {
      d.pn = null;
      toast("Nomor halaman dihapus");
    } else {
      d.pn = { pos, align, fmt };
      showHeaderFooter();
      const p = document.createElement("p");
      p.className = "pn";
      p.style.textAlign = align;
      p.textContent = L.t(PN_FMT[fmt]);
      if (pos === "header") hfHeader.prepend(p); else hfFooter.append(p);
    }
    afterChange();
    syncPnMenu();
    persist();
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pn]");
    if (b) {
      closeMenus();
      if (b.dataset.pn === "remove") { setPageNumber("remove"); return; }
      const [pos, align] = b.dataset.pn.split(":");
      const cur = docs[activeId].pn;
      setPageNumber(pos, align, cur ? cur.fmt : "halaman");
      return;
    }
    const f = e.target.closest("[data-pnfmt]");
    if (f) {
      closeMenus();
      const cur = docs[activeId].pn || { pos: "footer", align: "center" };
      setPageNumber(cur.pos, cur.align, f.dataset.pnfmt);
    }
  });

  // =================== Pratinjau cetak ===================
  const pp = $("#printPreview"), ppPages = $("#ppPages"), ppBody = $("#ppBody");
  let ppZoom = 1;
  const pageWidthPx = () => parseFloat(page.style.getPropertyValue("--page-w")) || page.offsetWidth;
  function setPpZoom(z) {
    ppZoom = Math.max(0.3, Math.min(2.5, z));
    const c = $(".pp-page", ppPages);
    if (c) c.style.zoom = ppZoom;
    $("#ppZoomVal").textContent = Math.round(ppZoom * 100) + "%";
  }
  const ppFit = () => setPpZoom((ppBody.clientWidth - 64) / pageWidthPx());
  function openPreview() {
    if (app.dataset.mode !== "doc") { L.exporters.print(); return; }
    syncDoc.flush();
    updateBounds();
    const clone = page.cloneNode(true);
    clone.removeAttribute("id");
    clone.style.zoom = "";
    $$("[id]", clone).forEach((n) => n.removeAttribute("id"));
    $$("[contenteditable]", clone).forEach((n) => n.removeAttribute("contenteditable"));
    $$("mark.find-hl", clone).forEach((m) => m.replaceWith(...m.childNodes));
    $$(".sel-img", clone).forEach((i) => i.classList.remove("sel-img"));
    clone.classList.add("pp-page", "hide-bounds");
    clone.style.width = pageWidthPx() + "px";
    ppPages.innerHTML = "";
    ppPages.appendChild(clone);
    const st = L.doc.setup;
    $("#ppInfo").textContent = `${L.t("{n} halaman").replace("{n}", pageCount)} · ${st.size} ${L.t(st.orient === "landscape" ? "lanskap" : "potret")}`;
    pp.hidden = false;
    ppBody.scrollTop = 0;
    setPpZoom(Math.min(1, (ppBody.clientWidth - 64) / pageWidthPx()));
    $("#ppPrint").focus();
  }
  function closePreview() { pp.hidden = true; ppPages.innerHTML = ""; if (app.dataset.mode === "doc") editor.focus(); }
  $("#ppClose").addEventListener("click", closePreview);
  $("#ppPrint").addEventListener("click", () => L.exporters.print());
  $("#ppFit").addEventListener("click", ppFit);
  $("#ppIn").addEventListener("click", () => setPpZoom(ppZoom + 0.1));
  $("#ppOut").addEventListener("click", () => setPpZoom(ppZoom - 0.1));
  ppBody.addEventListener("wheel", (e) => { if (!e.ctrlKey) return; e.preventDefault(); setPpZoom(ppZoom + (e.deltaY < 0 ? 0.1 : -0.1)); }, { passive: false });
  addEventListener("resize", () => { if (!pp.hidden) ppFit(); });

  // =================== Ruler (penggaris) ===================
  const ruler = $("#ruler"), rulerPage = $("#rulerPage"), rulerGuide = $("#rulerGuide");
  const rs = { pxcm: 0, w: 0, ml: 0, mr: 0 };
  const INDENT_SEL = "p,h1,h2,h3,h4,blockquote,pre";
  const fmtCm = (v) => v.toLocaleString(L.locale, { maximumFractionDigits: 2 }) + " cm";
  const snap = (v) => Math.round(v * 10) / 10;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  rulerPage.innerHTML = `<div class="rz rz-l"></div><div class="rz rz-r"></div><svg class="rsvg" aria-hidden="true"></svg>
    <div class="rm rm-l" data-h="left" title="Margin kiri (seret)"></div><div class="rm rm-r" data-h="right" title="Margin kanan (seret)"></div>
    <div class="ri ri-first" data-h="first" title="Indentasi baris pertama"></div>
    <div class="ri ri-hang" data-h="hang" title="Indentasi menggantung"></div>
    <div class="ri ri-box" data-h="box" title="Indentasi kiri"></div>`;
  const rzL = $(".rz-l", rulerPage), rzR = $(".rz-r", rulerPage), rsvg = $(".rsvg", rulerPage);
  const rmL = $(".rm-l", rulerPage), rmR = $(".rm-r", rulerPage);
  const riFirst = $(".ri-first", rulerPage), riHang = $(".ri-hang", rulerPage), riBox = $(".ri-box", rulerPage);

  function placeRuler() {
    const left = page.getBoundingClientRect().left - ruler.getBoundingClientRect().left;
    rulerPage.style.transform = `translateX(${left}px)`;
  }
  function renderRuler() {
    if (ruler.hidden || app.dataset.mode !== "doc" || !docs[activeId]) return;
    const { widthCm: w, margins: m } = L.doc.setup;
    const pr = page.getBoundingClientRect();
    if (!pr.width) return;
    const pxcm = pr.width / w;
    Object.assign(rs, { pxcm, w, ml: m.left, mr: m.right });
    const W = pr.width, H = 26;
    rulerPage.style.width = W + "px";
    placeRuler();
    rzL.style.width = m.left * pxcm + "px";
    rzR.style.width = m.right * pxcm + "px";
    rmL.style.left = m.left * pxcm + "px";
    rmR.style.left = (w - m.right) * pxcm + "px";
    // skala: 0 di margin kiri, angka naik ke kedua arah (seperti Word)
    const step = pxcm >= 30 ? 0.25 : 0.5;
    let out = "";
    for (let i = Math.ceil(-m.left / step - 1e-6); i <= Math.floor((w - m.left) / step + 1e-6); i++) {
      const v = i * step, x = +((m.left + v) * pxcm).toFixed(2);
      const whole = Math.abs(v - Math.round(v)) < 1e-6;
      if (whole) { if (Math.round(v) !== 0) out += `<text x="${x}" y="13.5" text-anchor="middle" dominant-baseline="central">${Math.abs(Math.round(v))}</text>`; else out += `<path d="M${x} 9v8"/>`; }
      else {
        const half = Math.abs(v * 2 - Math.round(v * 2)) < 1e-6;
        out += half ? `<path d="M${x} 9.5v7"/>` : `<path d="M${x} 11v4"/>`;
      }
    }
    rsvg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    rsvg.style.width = W + "px";
    rsvg.innerHTML = out;
    updateIndents();
  }

  // target indentasi: blok (p, h1–h4, blockquote, pre) pada seleksi, di luar tabel/daftar
  function indentBlocks() {
    const r = savedRange;
    if (!r || !editor.contains(r.commonAncestorContainer)) return [];
    return $$(INDENT_SEL, editor).filter((b) => r.intersectsNode(b) && !b.querySelector(INDENT_SEL) && !b.closest("td,th,li,.toc"));
  }
  const readIndent = (b) => {
    const cs = getComputedStyle(b);
    return { left: (parseFloat(cs.marginLeft) || 0) / CM, ti: (parseFloat(cs.textIndent) || 0) / CM };
  };
  function updateIndents() {
    if (ruler.hidden || !rs.pxcm) return;
    const blocks = indentBlocks();
    ruler.classList.toggle("no-indent", !blocks.length);
    if (!blocks.length) return;
    const { left, ti } = readIndent(blocks[0]);
    riFirst.style.left = (rs.ml + left + ti) * rs.pxcm + "px";
    riHang.style.left = riBox.style.left = (rs.ml + left) * rs.pxcm + "px";
  }
  const updateIndentsSoon = debounce(updateIndents, 60);
  document.addEventListener("selectionchange", updateIndentsSoon);

  let rdrag = null;
  ruler.addEventListener("mousedown", (e) => e.preventDefault()); // jaga seleksi editor
  rulerPage.addEventListener("pointerdown", (e) => {
    const h = e.target.closest("[data-h]");
    if (!h || e.button !== 0) return;
    e.preventDefault();
    const kind = h.dataset.h;
    rdrag = { kind, h, left: page.getBoundingClientRect().left };
    if (!/left|right/.test(kind)) {
      rdrag.blocks = indentBlocks();
      rdrag.start = rdrag.blocks.map(readIndent);
      const s0 = rdrag.start[0];
      rdrag.rel0 = kind === "first" ? s0.left + s0.ti : s0.left;
    }
    h.setPointerCapture(e.pointerId);
    h.classList.add("drag");
  });
  rulerPage.addEventListener("pointermove", (e) => {
    if (!rdrag) return;
    const { kind } = rdrag;
    const cm = (e.clientX - rdrag.left) / rs.pxcm;
    let tip = "";
    if (kind === "left" || kind === "right") {
      const v = kind === "left" ? clamp(snap(cm), 0, rs.w - rs.mr - 3) : clamp(snap(rs.w - cm), 0, rs.w - rs.ml - 3);
      const d = docs[activeId];
      d.setup = { ...DEFAULT_SETUP, ...d.setup, mLeft: kind === "left" ? v : rs.ml, mRight: kind === "right" ? v : rs.mr };
      applySetup();
      tip = L.t(kind === "left" ? "Margin kiri:" : "Margin kanan:") + " " + fmtCm(v);
    } else {
      const textW = rs.w - rs.ml - rs.mr;
      const dx = snap(cm - rs.ml) - rdrag.rel0;
      rdrag.blocks.forEach((b, i) => {
        const { left, ti } = rdrag.start[i];
        let l = left, t = ti;
        if (kind === "first") t = Math.max(ti + dx, -left);
        else if (kind === "hang") { l = clamp(left + dx, 0, textW - 1); t = ti - (l - left); }
        else l = clamp(left + dx, 0, textW - 1);
        b.style.marginLeft = l > 0.004 ? l.toFixed(2) + "cm" : "";
        b.style.textIndent = Math.abs(t) > 0.004 ? t.toFixed(2) + "cm" : "";
        if (!b.getAttribute("style")) b.removeAttribute("style");
      });
      updateIndents();
      const s0 = readIndent(rdrag.blocks[0]);
      tip = kind === "first" ? L.t("Baris pertama:") + " " + fmtCm(s0.left + s0.ti) : L.t("Indentasi kiri:") + " " + fmtCm(s0.left);
    }
    const col = rulerGuide.parentElement.getBoundingClientRect();
    rulerGuide.style.left = e.clientX - col.left + "px";
    rulerGuide.dataset.tip = tip;
    rulerGuide.hidden = false;
  });
  const endRulerDrag = () => {
    if (!rdrag) return;
    rdrag.h.classList.remove("drag");
    const wasIndent = !/left|right/.test(rdrag.kind);
    rdrag = null;
    rulerGuide.hidden = true;
    if (wasIndent) afterChange(); else persist();
  };
  rulerPage.addEventListener("pointerup", endRulerDrag);
  rulerPage.addEventListener("pointercancel", endRulerDrag);
  rulerPage.addEventListener("dblclick", (e) => {
    if (e.target.closest(".rm")) openPageSetup();
  });

  let rulerRaf = 0;
  canvas.addEventListener("scroll", () => { cancelAnimationFrame(rulerRaf); rulerRaf = requestAnimationFrame(placeRuler); }, { passive: true });
  new ResizeObserver(() => renderRuler()).observe(canvas);
  $("#optRuler").addEventListener("change", (e) => {
    settings.ruler = e.target.checked;
    ruler.hidden = !settings.ruler;
    renderRuler();
    saveSettings();
  });


  // =================== Daftar isi otomatis ===================
  const TOC_SEL = "h1:not(.doc-title),h2,h3";
  function tocHeadings() {
    return $$(TOC_SEL, editor).filter((h) => !h.closest(".toc") && h.textContent.trim());
  }
  function buildToc() {
    const hs = tocHeadings();
    hs.forEach((h) => { if (!h.id) h.id = "h-" + uid(); });
    const rows = hs.map((h) => `<p class="toc-item toc-l${h.tagName[1]}" data-to="${h.id}"><span class="toc-t">${esc(h.textContent.trim())}</span><span class="toc-d"> </span><span class="toc-n">1</span></p>`).join("");
    return `<div class="toc" data-toc contenteditable="false"><p class="toc-title">${L.t("Daftar Isi")}</p>${rows || `<p class="toc-empty">${L.t("Belum ada judul. Pakai gaya Heading 1–3, lalu perbarui daftar isi.")}</p>`}</div>`;
  }
  function fillTocPages(toc) {
    updateBounds(); // perkiraan pembagian halaman, sama dengan "Halaman X dari Y"
    const top = editor.offsetTop + parseFloat(getComputedStyle(editor).paddingTop);
    $$(".toc-item", toc).forEach((p) => {
      const h = document.getElementById(p.dataset.to);
      if (h) p.querySelector(".toc-n").textContent = boundaries.filter((b) => b <= h.offsetTop - top + 2).length + 1;
    });
  }
  function updateToc(silent) {
    const old = $(".toc", editor);
    if (!old) { if (!silent) toast("Belum ada daftar isi. Pakai Sisipkan → Daftar isi."); return false; }
    const tmp = document.createElement("div");
    tmp.innerHTML = buildToc();
    const fresh = tmp.firstElementChild;
    old.replaceWith(fresh);
    fillTocPages(fresh);
    if (!silent) { afterChange(); toast("Daftar isi diperbarui"); }
    return true;
  }
  function insertToc() {
    if ($(".toc", editor)) { updateToc(); return; }
    insertHTML(buildToc() + "<p><br></p>");
    const t = $(".toc", editor);
    if (t) { fillTocPages(t); afterChange(); }
  }
  editor.addEventListener("click", (e) => {
    const it = e.target.closest(".toc-item");
    if (it) document.getElementById(it.dataset.to)?.scrollIntoView({ block: "start", behavior: "smooth" });
  });

  // =================== Dialog pengaturan halaman ===================
  const psd = $("#pageSetupDialog");
  const psField = (k) => $(`[name=${k}]`, psd);
  function fillPageSetup(vals) {
    ["top", "bottom", "left", "right"].forEach((k) => (psField(k).value = +vals[k].toFixed(2)));
  }
  function openPageSetup() {
    if (app.dataset.mode !== "doc") return;
    const { size, orient, margins: m } = L.doc.setup;
    fillPageSetup(m);
    psField("size").value = size;
    psField("orient").value = orient;
    psd.returnValue = "";
    psd.showModal();
  }
  psd.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ps]");
    if (!b) return;
    const [t, r, bt, l] = MARGINS[b.dataset.ps];
    fillPageSetup({ top: t, right: r, bottom: bt, left: l });
  });
  psd.addEventListener("close", () => {
    if (psd.returnValue !== "ok") return;
    const num = (k) => clamp(parseFloat(String(psField(k).value).replace(",", ".")) || 0, 0, 10);
    const size = psField("size").value, orient = psField("orient").value;
    let [w, h] = SIZES[size] || SIZES.A4;
    if (orient === "landscape") [w, h] = [h, w];
    const m = { top: num("top"), bottom: num("bottom"), left: num("left"), right: num("right") };
    if (m.left + m.right > w - 3 || m.top + m.bottom > h - 3) { toast("Margin terlalu besar untuk ukuran kertas ini"); return; }
    setSetup({ size, orient, mTop: m.top, mBottom: m.bottom, mLeft: m.left, mRight: m.right });
  });

  // =================== Properti sel tabel ===================
  const CELL_SHADES = ["#FFFFFF", "#F2F2F2", "#DCE6F7", "#D9EAD3", "#FFF2CC", "#FCE4D6", "#F4CCCC", "#E1D5E7", "#D0E0E3", "#FFE599", "#B6D7A8", "#9FC5E8", "#EA9999", "#B4A7D6", "#A2C4C9", "#CCCCCC"];
  $("#cellShadeMenu").innerHTML = `<button class="none" data-cell="none">Tanpa warna</button>` + CELL_SHADES.map((c) => `<button style="--c:${c}" data-cell="${c}" title="${c}"></button>`).join("");
  function selectedCells() {
    const t = currentTable();
    if (!t || !savedRange) return [];
    return $$("td,th", t).filter((c) => c.closest("table") === t && savedRange.intersectsNode(c));
  }
  function cellOp(op) {
    restoreSelection();
    const cells = selectedCells();
    if (!cells.length) return;
    if (op === "merge") {
      const a = cells[0];
      let b = cells.length > 1 ? cells[1] : a.nextElementSibling;
      if (!b || b === a || b.parentElement !== a.parentElement) { toast("Tidak ada sel di kanan untuk digabung"); return; }
      // gabungkan semua sel terpilih sebaris ke sel pertama
      const group = cells.length > 1 ? cells.filter((c) => c.parentElement === a.parentElement) : [a, b];
      let span = 0;
      group.forEach((c, i) => {
        span += c.colSpan || 1;
        if (i === 0) return;
        const txt = c.innerHTML.replace(/<br\s*\/?>/g, "").trim();
        if (txt) a.insertAdjacentHTML("beforeend", "<br>" + c.innerHTML);
        c.remove();
      });
      a.colSpan = span;
    }
    if (op === "split") {
      cells.forEach((c) => {
        const n = c.colSpan || 1;
        if (n < 2) return;
        c.removeAttribute("colspan");
        for (let i = 1; i < n; i++) c.after(Object.assign(document.createElement(c.tagName.toLowerCase()), { innerHTML: "<br>" }));
      });
    }
    afterChange();
    refreshState();
  }
  function cellShade(v) {
    restoreSelection();
    selectedCells().forEach((c) => {
      c.style.backgroundColor = v === "none" ? "" : v;
      if (!c.getAttribute("style")) c.removeAttribute("style");
    });
    afterChange();
  }
  document.addEventListener("click", (e) => {
    const op = e.target.closest("[data-cellop]");
    if (op) { cellOp(op.dataset.cellop); return; }
    const sh = e.target.closest("[data-cell]");
    if (sh) { cellShade(sh.dataset.cell); closeMenus(); }
  });
  $("#tblNoBorder").addEventListener("change", (e) => { const t = currentTable(); if (t) { t.classList.toggle("t-noborder", e.target.checked); afterChange(); } });

  // =================== Docs storage ===================
  function cleanHtml(el = editor) {
    const clone = el.cloneNode(true);
    $$("mark.find-hl", clone).forEach((m) => m.replaceWith(...m.childNodes));
    $$(".sel-img", clone).forEach((i) => i.classList.remove("sel-img"));
    $$(".pg-first", clone).forEach(clearPush);
    $$("[class='']", clone).forEach((n) => n.removeAttribute("class"));
    $$("p > p", clone).forEach((inner) => inner.parentElement.replaceWith(...inner.parentElement.childNodes));
    return clone.innerHTML.replace(/\u200B/g, "");
  }

  const persistNow = async () => {
    try {
      await store.set({ docs, activeId });
      saveState.dataset.state = "saved";
      saveState.textContent = "Tersimpan";
    } catch (e) {
      console.error(e);
      saveState.dataset.state = "error";
      saveState.textContent = "Gagal menyimpan";
    }
  };
  const persist = debounce(persistNow, 600);
  const saveSettings = debounce(() => store.set({ settings }), 300);

  const syncDoc = debounce(() => {
    const d = docs[activeId];
    if (!d) return;
    d.html = cleanHtml(editor);
    d.header = cleanHtml(hfHeader);
    d.footer = cleanHtml(hfFooter);
    d.updated = Date.now();
    persist();
  }, 400);

  // Chrome kadang membuat struktur tidak valid (mis. <ol> atau <table> di dalam <p>). Rapikan tanpa menghilangkan kursor.
  const BLOCK_RE = /^(OL|UL|TABLE|DIV|P|H[1-6]|BLOCKQUOTE|PRE|HR)$/;
  function normalizeBlocks() {
    const bad = $$("p", editor).filter((p) => [...p.children].some((c) => BLOCK_RE.test(c.tagName)));
    if (!bad.length) return;
    const sel = getSelection();
    const r = sel.rangeCount ? sel.getRangeAt(0) : null;
    const keep = r && [r.startContainer, r.startOffset, r.endContainer, r.endOffset];
    bad.reverse().forEach((p) => {
      if (!p.isConnected) return;
      const parts = [];
      let run = null;
      [...p.childNodes].forEach((n) => {
        if (n.nodeType === 1 && BLOCK_RE.test(n.tagName)) { run = null; parts.push(n); return; }
        if (!run) { run = p.cloneNode(false); parts.push(run); }
        run.appendChild(n);
      });
      p.replaceWith(...parts.filter((x) => !(x.tagName === "P" && x !== p && !x.textContent.trim() && !x.querySelector("img,br") && x.parentNode === null && !x.childNodes.length)));
    });
    if (keep && keep[0].isConnected && keep[2].isConnected) { try { sel.setBaseAndExtent(...keep); } catch (e) {} }
  }

  function afterChange() {
    normalizeBlocks();
    saveState.dataset.state = "saving";
    saveState.textContent = "Menyimpan…";
    syncDoc();
    updateWords();
    updateBoundsSoon();
  }
  const updateBoundsSoon = debounce(updateBounds, 250);
  editables.forEach((el) => el.addEventListener("input", afterChange));
  window.addEventListener("beforeunload", () => { syncDoc.flush(); persist.flush(); });

  const updateWords = debounce(() => {
    const n = (editor.innerText.match(/[\p{L}\p{N}'’-]+/gu) || []).length;
    $("#stWords").textContent = n.toLocaleString(L.locale) + " kata";
  }, 300);

  function loadDoc(id) {
    syncDoc.flush();
    const d = docs[id];
    if (!d) return;
    activeId = id;
    if (L.ai && L.ai.onDocChange) L.ai.onDocChange();
    editor.innerHTML = d.html || "<p><br></p>";
    hfHeader.innerHTML = d.header || "";
    hfFooter.innerHTML = d.footer || "";
    hfHeader.hidden = hfFooter.hidden = !d.showHF;
    $('[data-cmd="headerFooter"]').classList.toggle("on", !!d.showHF);
    docName.value = d.name;
    fitName();
    document.title = d.name + " | Lembar";
    selectImage(null);
    if (!findBar.hidden) closeFind();
    applySetup();
    updateWords();
    canvas.scrollTop = 0;
    savedRange = null;
    persist();
    requestAnimationFrame(updateBounds);
  }

  function newDoc(html = TEMPLATES.blank(), name = L.t("Dokumen tanpa judul"), extra = {}) {
    const id = uid();
    docs[id] = { id, name, html, header: "", footer: "", setup: { ...DEFAULT_SETUP }, created: Date.now(), updated: Date.now(), ...extra };
    loadDoc(id);
    if (app.dataset.mode === "pdf" && L.pdf) L.pdf.close(true);
    setTimeout(() => { editor.focus(); placeCaretStart(); }, 30);
    return id;
  }
  function placeCaretStart() {
    const r = document.createRange();
    r.selectNodeContents(editor);
    r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }

  const fitName = () => (docName.style.width = Math.min(48, Math.max(12, docName.value.length + 3)) + "ch");
  docName.addEventListener("input", fitName);
  docName.addEventListener("input-fit", fitName);
  docName.addEventListener("input", () => {
    docs[activeId].name = docName.value.trim() || L.t("Dokumen tanpa judul");
    document.title = docs[activeId].name + " | Lembar";
    persist();
  });
  docName.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); editor.focus(); } });

  // =================== Backstage ===================
  const backstage = $("#backstage");
  function openBackstage(section = "home") {
    syncDoc.flush();
    renderRecent();
    showBs(section);
    backstage.hidden = false;
  }
  function closeBackstage() { backstage.hidden = true; if (app.dataset.mode === "doc") editor.focus(); }
  function showBs(name) {
    $$(".bs-item").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.bs === name)));
    $$(".bs-sec").forEach((s) => (s.hidden = s.dataset.bsSec !== name));
  }
  $("#bsBack").onclick = closeBackstage;
  backstage.addEventListener("click", (e) => {
    const nav = e.target.closest("[data-bs]");
    if (nav) { showBs(nav.dataset.bs); return; }
    const act = e.target.closest("[data-bs-action]");
    if (act) {
      const a = act.dataset.bsAction;
      if (a === "new") { closeBackstage(); newDoc(); }
      if (a === "open") $("#openInput").click();
      if (a === "openPdf") $("#pdfInput").click();
      if (a === "print") { closeBackstage(); setTimeout(() => openPreview(), 50); }
      return;
    }
    const tpl = e.target.closest("[data-template]");
    if (tpl) {
      const names = { blank: L.t("Dokumen tanpa judul"), letter: L.t("Surat resmi"), report: L.t("Laporan"), minutes: L.t("Notulen rapat") };
      closeBackstage();
      newDoc(TEMPLATES[tpl.dataset.template](), names[tpl.dataset.template]);
      return;
    }
    const ex = e.target.closest("[data-export]");
    if (ex) { closeBackstage(); L.exporters.run(ex.dataset.export); return; }
    const del = e.target.closest("[data-del]");
    if (del) {
      e.stopPropagation();
      const d = docs[del.dataset.del];
      if (!L.confirm(`Hapus "${d.name}" dari daftar? Tindakan ini tidak bisa dibatalkan.`)) return;
      delete docs[del.dataset.del];
      if (del.dataset.del === activeId) {
        const next = sortedDocs()[0];
        next ? loadDoc(next.id) : newDoc();
      }
      persist();
      renderRecent();
      return;
    }
    const rec = e.target.closest("[data-open]");
    if (rec) {
      if (app.dataset.mode === "pdf") L.pdf.close(true);
      loadDoc(rec.dataset.open);
      closeBackstage();
    }
  });
  const sortedDocs = () => Object.values(docs).sort((a, b) => b.updated - a.updated);
  function renderRecent() {
    const list = sortedDocs();
    const fmt = (t) => new Date(t).toLocaleString(L.locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    $("#recentList").innerHTML = list.length ? list.map((d) => `
      <li data-open="${d.id}" class="${d.id === activeId ? "current" : ""}">
        <svg><use href="#i-size"/></svg>
        <div class="r-main"><b${d.id === activeId ? ` data-cur="${esc(L.t("Sedang dibuka"))}"` : ""}>${esc(d.name)}</b><small>Diubah ${fmt(d.updated)}</small></div>
        <button class="tb-btn r-del" data-del="${d.id}" title="Hapus"><svg><use href="#i-trash"/></svg></button>
      </li>`).join("") : `<li class="empty">Belum ada dokumen.</li>`;
  }

  // =================== Open files ===================
  async function openFile(file) {
    if (!file) return;
    const name = file.name.replace(/\.[^.]+$/, "");
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    try {
      if (ext === "pdf" || file.type === "application/pdf") { closeBackstage(); await L.pdf.open(file); return; }
      busy("Membuka " + file.name + "…");
      let html;
      if (ext === "docx") {
        const buf = await readAs(file, "readAsArrayBuffer");
        const res = await mammoth.convertToHtml({ arrayBuffer: buf }, {
          styleMap: ["p[style-name='Title'] => h1.doc-title:fresh", "p[style-name='Subtitle'] => p:fresh", "p[style-name='Quote'] => blockquote:fresh", "p[style-name='Intense Quote'] => blockquote:fresh"]
        });
        html = res.value;
        if (res.messages.some((m) => m.type === "warning")) console.info("mammoth:", res.messages);
      } else if (ext === "doc") {
        const text = await readAs(file, "readAsText");
        if (/<html|<body|<p[\s>]/i.test(text.slice(0, 5000))) html = extractBody(text);
        else throw new Error("DOC_BINARY");
      } else if (ext === "html" || ext === "htm") {
        html = extractBody(await readAs(file, "readAsText"));
      } else if (ext === "md") {
        html = marked.parse(await readAs(file, "readAsText"));
      } else {
        const text = await readAs(file, "readAsText");
        html = text.split(/\r?\n\r?\n/).map((p) => `<p>${esc(p).replace(/\r?\n/g, "<br>")}</p>`).join("");
      }
      html = DOMPurify.sanitize(html, { FORBID_TAGS: ["style", "script"], ADD_ATTR: ["contenteditable"] });
      closeBackstage();
      if (app.dataset.mode === "pdf") L.pdf.close(true);
      newDoc(html || "<p><br></p>", name);
      toast(`"${file.name}" dibuka`);
    } catch (e) {
      console.error(e);
      if (e.message === "DOC_BINARY") toast("File .doc lama (biner) belum didukung. Simpan ulang sebagai .docx di Word lalu buka lagi.", 5000);
      else toast("Gagal membuka file: " + (e.message || e), 4000);
    } finally {
      busy(false);
    }
  }
  function extractBody(text) {
    const d = new DOMParser().parseFromString(text, "text/html");
    $$("style,script,meta,link,title,xml", d).forEach((n) => n.remove());
    return d.body ? d.body.innerHTML : text;
  }
  $("#openInput").addEventListener("change", (e) => { openFile(e.target.files[0]); e.target.value = ""; });
  $("#pdfInput").addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) { closeBackstage(); L.pdf.open(f); } });

  // Drag & drop
  let dragDepth = 0;
  window.addEventListener("dragenter", (e) => { if ([...e.dataTransfer.types].includes("Files")) { dragDepth++; document.body.classList.add("dragging"); } });
  window.addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove("dragging"); } });
  window.addEventListener("dragover", (e) => { if ([...e.dataTransfer.types].includes("Files")) e.preventDefault(); });
  window.addEventListener("drop", (e) => {
    dragDepth = 0; document.body.classList.remove("dragging");
    const f = e.dataTransfer.files[0];
    if (!f) return;
    e.preventDefault();
    if (f.type.startsWith("image/") && app.dataset.mode === "doc") { insertImageFile(f); return; }
    openFile(f);
  });

  // =================== Keyboard ===================
  document.addEventListener("keydown", (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === "Escape") {
      if (!pp.hidden) { closePreview(); return; }
      if (app.classList.contains("focus-mode")) { app.classList.remove("focus-mode"); return; }
      if (!backstage.hidden) { closeBackstage(); return; }
      closeMenus();
    }
    if (!mod) return;
    const k = e.key.toLowerCase();
    if (k === "s") { e.preventDefault(); L.exporters.run(app.dataset.mode === "pdf" ? "pdf-save" : "docx"); return; }
    if (k === "o") { e.preventDefault(); $("#openInput").click(); return; }
    if (k === "p") { e.preventDefault(); if (!pp.hidden || app.dataset.mode !== "doc") L.exporters.print(); else openPreview(); return; }
    if (app.dataset.mode !== "doc") return;
    const inDoc = inEditable(document.activeElement) || document.activeElement === document.body;
    if (k === "f") { e.preventDefault(); openFind(false); return; }
    if (k === "h") { e.preventDefault(); openFind(true); return; }
    if (!inDoc) return;
    const map = { l: "justifyLeft", e: "justifyCenter", r: "justifyRight", j: "justifyFull", k: "link", "]": "growFont", "[": "shrinkFont" };
    if (map[k] && !e.shiftKey) { e.preventDefault(); commands[map[k]](); return; }
    if (e.key === "Enter") { e.preventDefault(); insertPageBreak(); return; }
    if (e.key === "=") { e.preventDefault(); commands[e.shiftKey ? "superscript" : "subscript"](); return; }
    if (e.key === "+") { e.preventDefault(); commands.superscript(); return; }
    if (e.shiftKey && k === "n") { /* biarkan browser */ }
  });

  // Tab untuk indentasi dalam list / sel tabel
  editor.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const sel = getSelection();
    let n = sel.anchorNode;
    if (n && n.nodeType === 3) n = n.parentElement;
    const cell = n && n.closest("td,th");
    e.preventDefault();
    if (cell) {
      const cells = $$("td,th", cell.closest("table"));
      let i = cells.indexOf(cell) + (e.shiftKey ? -1 : 1);
      if (i >= cells.length) { tableOp("rowBelow"); i = cells.length; }
      const target = $$("td,th", cell.closest("table"))[Math.max(0, i)];
      const r = document.createRange(); r.selectNodeContents(target); r.collapse(false);
      sel.removeAllRanges(); sel.addRange(r);
      return;
    }
    if (n && n.closest("li")) { document.execCommand(e.shiftKey ? "outdent" : "indent"); return; }
    document.execCommand("insertText", false, "\u00A0\u00A0\u00A0\u00A0");
  });

  // =================== Public API (dipakai export.js, pdf-editor.js, ai.js) ===================
  L.doc = {
    get name() { return docs[activeId]?.name || "dokumen"; },
    get id() { return activeId; },
    refreshLayout: () => updateBounds(),
    get setup() {
      const s = { ...DEFAULT_SETUP, ...docs[activeId].setup };
      let [w, h] = SIZES[s.size] || SIZES.A4;
      if (s.orient === "landscape") [w, h] = [h, w];
      const [mt, mr, mb, ml] = marginsOf(s);
      return { ...s, widthCm: w, heightCm: h, margins: { top: mt, right: mr, bottom: mb, left: ml } };
    },
    get zoom() { return settings.zoom / 100; },
    editor, page,
    html: () => { if ($(".toc", editor)) updateToc(true); return cleanHtml(editor); },
    headerHtml: () => (hfHeader.hidden ? "" : cleanHtml(hfHeader)),
    footerHtml: () => (hfFooter.hidden ? "" : cleanHtml(hfFooter)),
    text: () => editor.innerText,
    newDoc: (html, name) => newDoc(html, name),
    setMode(mode) {
      app.dataset.mode = mode;
      docName.readOnly = mode === "pdf";
      selectTab("home");
      if (mode === "doc") { setZoom(settings.zoom); updateBounds(); }
    },
    setZoomUi: (z) => setZoom(z),
    selection() {
      if (!savedRange || savedRange.collapsed || !editor.contains(savedRange.commonAncestorContainer)) return null;
      const div = document.createElement("div");
      div.appendChild(savedRange.cloneContents());
      $$("mark.find-hl", div).forEach((m) => m.replaceWith(...m.childNodes));
      return { html: div.innerHTML, text: savedRange.toString() };
    },
    captureRange: () => (savedRange && editor.contains(savedRange.commonAncestorContainer) ? savedRange.cloneRange() : null),
    /** scope: "selection" | "document" | "insert" */
    applyEdit(scope, html, range) {
      if (range && editor.contains(range.commonAncestorContainer)) savedRange = range;
      const clean = DOMPurify.sanitize(html, { FORBID_TAGS: ["style", "script", "iframe"], FORBID_ATTR: ["onerror", "onclick"] });
      if (app.dataset.mode !== "doc") { L.toast("Buka dokumen dulu untuk menerapkan perubahan"); return false; }
      editor.focus({ preventScroll: true });
      const sel = getSelection();
      if (scope === "document") {
        const r = document.createRange();
        r.selectNodeContents(editor);
        sel.removeAllRanges(); sel.addRange(r);
      } else if (savedRange && editor.contains(savedRange.commonAncestorContainer)) {
        sel.removeAllRanges(); sel.addRange(savedRange);
        if (scope === "insert") sel.collapseToEnd();
      } else {
        const r = document.createRange();
        r.selectNodeContents(editor); r.collapse(false);
        sel.removeAllRanges(); sel.addRange(r);
      }
      document.execCommand("insertHTML", false, clean);
      afterChange();
      return true;
    },
    hasHF: () => !hfHeader.hidden && (hfHeader.innerText.trim() || hfFooter.innerText.trim())
  };

  // =================== Bahasa ===================
  document.addEventListener("lembar:lang", () => {
    applyTheme();
    updateWords();
    updatePageStatus();
    if (!backstage.hidden) renderRecent();
    if (L.ai && L.ai.onLangChange) L.ai.onLangChange();
    renderRuler();
  });

  // =================== Init ===================
  async function init() {
    buildPalettes();
    buildTablePicker();
    const data = await store.get(["docs", "activeId", "settings"]);
    settings = { ...settings, ...(data.settings || {}) };
    docs = data.docs || {};
    applyTheme();
    $("#optBounds").checked = settings.bounds;
    page.classList.toggle("hide-bounds", !settings.bounds);
    $("#optDarkPaper").checked = settings.darkPaper;
    root.classList.toggle("dark-paper", settings.darkPaper);
    $("#optRuler").checked = settings.ruler;
    ruler.hidden = !settings.ruler;
    editables.forEach((el) => (el.spellcheck = settings.spell));
    $("#spellBtn").classList.toggle("on", settings.spell);
    document.execCommand("defaultParagraphSeparator", false, "p");
    setZoom(settings.zoom);
    selectTab("home");
    if (!Object.keys(docs).length) newDoc(TEMPLATES.welcome(), L.t("Selamat datang di Lembar"));
    else loadDoc(docs[data.activeId] ? data.activeId : sortedDocs()[0].id);
    new ResizeObserver(updateBoundsSoon).observe(editor);
    if (L.ai) L.ai.init();
  }
  init();
})();
