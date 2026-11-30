/* Lembar — ekspor dokumen */
L.exporters = (() => {
  "use strict";
  const { $$, esc, toast, busy, download, safeName, rgbToHex } = L;
  const D = window.docx;
  const CM_TW = 567;            // twips per cm
  const PX_TW = 15;             // twips per CSS px
  const CM_PX = 96 / 2.54;

  // ---------- helpers ----------
  const hex = (c) => {
    const h = rgbToHex(c);
    return h ? h.slice(1).toUpperCase() : null;
  };
  const toPt = (v) => {
    if (!v) return null;
    const n = parseFloat(v);
    if (isNaN(n)) return null;
    if (v.endsWith("pt")) return n;
    if (v.endsWith("px")) return n * 0.75;
    if (v.endsWith("em") || v.endsWith("rem")) return n * 11;
    const named = { "xx-small": 7, "x-small": 7.5, small: 10, medium: 12, large: 13.5, "x-large": 18, "xx-large": 24 };
    return named[v] || null;
  };
  const FONT_SIZE_TAG = { 1: 7.5, 2: 10, 3: 12, 4: 13.5, 5: 18, 6: 24, 7: 36 };
  const BLOCK_TAGS = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "PRE", "UL", "OL", "TABLE", "HR", "DIV", "SECTION", "ARTICLE", "LI", "HEADER", "FOOTER"]);
  const isBlock = (n) => n.nodeType === 1 && (BLOCK_TAGS.has(n.tagName) || n.classList.contains("page-break"));

  async function imageToPng(img) {
    const src = img.getAttribute("src");
    if (!src) return null;
    const el = new Image();
    el.crossOrigin = "anonymous";
    el.src = src;
    try { await el.decode(); } catch (e) { return null; }
    const c = document.createElement("canvas");
    c.width = el.naturalWidth; c.height = el.naturalHeight;
    const ctx = c.getContext("2d");
    try {
      ctx.drawImage(el, 0, 0);
      const data = c.toDataURL("image/png");
      const bin = atob(data.split(",")[1]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return { bytes, w: el.naturalWidth, h: el.naturalHeight };
    } catch (e) {
      return null; // gambar lintas-domain tanpa CORS
    }
  }

  // ---------- HTML → DOCX ----------
  function buildConverter(ctx) {
    let listInstance = 0;

    function runStyleFrom(el, base) {
      const s = { ...base };
      const tag = el.tagName;
      if (tag === "B" || tag === "STRONG") s.bold = true;
      if (tag === "I" || tag === "EM") s.italics = true;
      if (tag === "U" || tag === "INS") s.underline = {};
      if (tag === "S" || tag === "STRIKE" || tag === "DEL") s.strike = true;
      if (tag === "SUP") s.superScript = true;
      if (tag === "SUB") s.subScript = true;
      if (tag === "CODE") s.font = "Consolas";
      if (tag === "MARK") s.shading = { type: D.ShadingType.CLEAR, fill: "FFF176", color: "auto" };
      if (tag === "FONT") {
        if (el.getAttribute("color")) s.color = hex(el.getAttribute("color"));
        if (el.getAttribute("face")) s.font = el.getAttribute("face").split(",")[0].replace(/["']/g, "").trim();
        if (el.getAttribute("size")) s.size = FONT_SIZE_TAG[el.getAttribute("size")] * 2;
      }
      const st = el.style;
      if (st) {
        if (st.fontWeight === "bold" || parseInt(st.fontWeight) >= 600) s.bold = true;
        if (st.fontWeight === "normal" || st.fontWeight === "400") s.bold = false;
        if (st.fontStyle === "italic") s.italics = true;
        const deco = st.textDecorationLine || st.textDecoration || "";
        if (deco.includes("underline")) s.underline = {};
        if (deco.includes("line-through")) s.strike = true;
        if (st.color) { const c = hex(st.color); if (c) s.color = c; }
        if (st.backgroundColor) {
          const c = hex(st.backgroundColor);
          if (c && c !== "FFFFFF") s.shading = { type: D.ShadingType.CLEAR, fill: c, color: "auto" };
        }
        if (st.fontFamily) s.font = st.fontFamily.split(",")[0].replace(/["']/g, "").trim();
        const pt = toPt(st.fontSize);
        if (pt) s.size = Math.round(pt * 2);
        if (st.verticalAlign === "super") s.superScript = true;
        if (st.verticalAlign === "sub") s.subScript = true;
      }
      return s;
    }

    const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
    function textRuns(text, style) {
      if (!text) return [];
      if (RTL.test(text)) style = { ...style, rightToLeft: true };
      if (!ctx.pageTokens || !/\{(hal|jml)\}/.test(text)) return [new D.TextRun({ ...style, text })];
      const out = [];
      text.split(/(\{hal\}|\{jml\})/).forEach((part) => {
        if (part === "{hal}") out.push(new D.TextRun({ ...style, children: [D.PageNumber.CURRENT] }));
        else if (part === "{jml}") out.push(new D.TextRun({ ...style, children: [D.PageNumber.TOTAL_PAGES] }));
        else if (part) out.push(new D.TextRun({ ...style, text: part }));
      });
      return out;
    }

    async function inline(node, style, opts = {}) {
      const out = [];
      for (const n of node.childNodes) {
        if (n.nodeType === 3) {
          let t = n.nodeValue.replace(/\u200B/g, "");
          if (opts.pre) {
            t.split("\n").forEach((line, i) => {
              if (i > 0) out.push(new D.TextRun({ ...style, text: "", break: 1 }));
              out.push(...textRuns(line, style));
            });
          } else {
            t = t.replace(/[ \t\r\n]+/g, " ");
            out.push(...textRuns(t, style));
          }
          continue;
        }
        if (n.nodeType !== 1) continue;
        if (opts.skipBlocks && isBlock(n)) continue;
        const tag = n.tagName;
        if (tag === "BR") { out.push(new D.TextRun({ text: "", break: 1 })); continue; }
        if (tag === "IMG") { const r = await imageRun(n); if (r) out.push(r); continue; }
        if (tag === "A" && n.getAttribute("href")) {
          const href = n.getAttribute("href");
          const children = await inline(n, { ...runStyleFrom(n, style), style: "Hyperlink" }, opts);
          if (/^(https?:|mailto:|tel:)/i.test(href) && children.length) out.push(new D.ExternalHyperlink({ link: href, children }));
          else out.push(...children);
          continue;
        }
        out.push(...(await inline(n, runStyleFrom(n, style), opts)));
      }
      return out;
    }

    async function imageRun(img) {
      const data = await imageToPng(img);
      if (!data) return null;
      const z = ctx.zoom || 1;
      let w = img.getBoundingClientRect().width / z || data.w;
      let h = img.getBoundingClientRect().height / z || data.h;
      if (!w || !h) { w = data.w; h = data.h; }
      const max = ctx.contentWidthPx;
      if (w > max) { h = h * (max / w); w = max; }
      return new D.ImageRun({ data: data.bytes, transformation: { width: w, height: h } });
    }

    function paraOpts(el) {
      const o = {};
      const st = el.style || {};
      const align = st.textAlign || el.getAttribute?.("align");
      const AL = { left: D.AlignmentType.LEFT, center: D.AlignmentType.CENTER, right: D.AlignmentType.RIGHT, justify: D.AlignmentType.JUSTIFIED };
      if (AL[align]) o.alignment = AL[align];
      if (RTL.test(el.textContent || "")) o.bidirectional = true;   // paragraf Arab/Ibrani mengalir kanan-ke-kiri
      if (st.lineHeight) {
        const lh = parseFloat(st.lineHeight);
        if (lh && !st.lineHeight.endsWith("px") && !st.lineHeight.endsWith("pt")) o.spacing = { line: Math.round(lh * 240), lineRule: D.LineRuleType.AUTO };
      }
      const ml = st.marginLeft;
      if (ml && ml !== "auto") {
        const v = ml.endsWith("cm") ? parseFloat(ml) * CM_TW : ml.endsWith("pt") ? parseFloat(ml) * 20 : parseFloat(ml) * PX_TW;
        if (v > 0) o.indent = { left: Math.round(v) };
      }
      const ti = st.textIndent;
      if (ti) {
        const t = ti.endsWith("cm") ? parseFloat(ti) * CM_TW : ti.endsWith("pt") ? parseFloat(ti) * 20 : parseFloat(ti) * PX_TW;
        if (t > 0) o.indent = { ...o.indent, firstLine: Math.round(t) };
        else if (t < 0) o.indent = { ...o.indent, hanging: Math.round(-t) };
      }
      return o;
    }

    function headingOf(el) {
      const map = { H1: D.HeadingLevel.HEADING_1, H2: D.HeadingLevel.HEADING_2, H3: D.HeadingLevel.HEADING_3, H4: D.HeadingLevel.HEADING_4, H5: D.HeadingLevel.HEADING_5, H6: D.HeadingLevel.HEADING_6 };
      if (el.tagName === "H1" && el.classList.contains("doc-title")) return D.HeadingLevel.TITLE;
      return map[el.tagName];
    }

    async function blockParagraph(el, extra = {}) {
      const tag = el.tagName;
      const pre = tag === "PRE";
      const baseStyle = pre ? { font: "Consolas", size: 20 } : {};
      const runs = await inline(el, baseStyle, { pre, skipBlocks: true });
      const o = { ...paraOpts(el), ...extra, children: runs.length ? runs : [new D.TextRun("")] };
      const hl = headingOf(el);
      if (hl) o.heading = hl;
      if (tag === "BLOCKQUOTE") { o.style = "Quote"; }
      if (pre) o.shading = { type: D.ShadingType.CLEAR, fill: "F3F4F6", color: "auto" };
      return new D.Paragraph(o);
    }

    async function list(el, level, out) {
      const ordered = el.tagName === "OL";
      const instance = ++listInstance;
      for (const li of el.children) {
        if (li.tagName !== "LI") continue;
        const runs = await inline(li, {}, { skipBlocks: true });
        const blocksInside = [...li.children].filter((c) => isBlock(c) && c.tagName !== "UL" && c.tagName !== "OL");
        const numbering = { reference: ordered ? "numbers" : "bullets", level: Math.min(level, 8), instance: ordered ? instance : 0 };
        if (runs.length || !blocksInside.length) {
          out.push(new D.Paragraph({ ...paraOpts(li), numbering, children: runs.length ? runs : [new D.TextRun("")] }));
        }
        let first = !runs.length;
        for (const b of blocksInside) {
          if (b.tagName === "P" || /^H\d$/.test(b.tagName) || b.tagName === "DIV") {
            out.push(first ? await blockParagraph(b, { numbering }) : await blockParagraph(b, { indent: { left: 720 * (level + 1) } }));
            first = false;
          } else {
            out.push(...(await blocks(b)));
          }
        }
        for (const sub of li.children) if (sub.tagName === "UL" || sub.tagName === "OL") await list(sub, level + 1, out);
      }
    }

    async function table(el) {
      const rows = [...el.rows];
      if (!rows.length) return null;
      const cols = Math.max(...rows.map((r) => [...r.cells].reduce((n, c) => n + (c.colSpan || 1), 0)));
      const colW = Math.floor(ctx.contentWidthTw / cols);
      const header = el.classList.contains("t-header");
      const stripe = el.classList.contains("t-stripe");
      const border = el.classList.contains("t-noborder") ? { style: D.BorderStyle.NONE, size: 0, color: "FFFFFF" } : { style: D.BorderStyle.SINGLE, size: 4, color: "A6A6A6" };
      const tRows = [];
      for (let ri = 0; ri < rows.length; ri++) {
        const r = rows[ri];
        const cells = [];
        for (const c of r.cells) {
          let children = await blocks(c);
          if (!children.length || !children.some((x) => x instanceof D.Paragraph || x instanceof D.Table)) {
            const runs = await inline(c, {}, {});
            children = [new D.Paragraph({ children: runs.length ? runs : [new D.TextRun("")] })];
          }
          const isHead = (header && ri === 0) || c.tagName === "TH";
          let fill = null;
          const bg = hex(c.style.backgroundColor);
          if (bg) fill = bg;
          else if (isHead && header) fill = "DCE6F7";
          else if (stripe && ri % 2 === 1) fill = "F2F5FB";
          if (isHead) children = children.map((p) => p); // tebal diatur via run di bawah
          cells.push(new D.TableCell({
            children,
            columnSpan: c.colSpan > 1 ? c.colSpan : undefined,
            rowSpan: c.rowSpan > 1 ? c.rowSpan : undefined,
            width: { size: colW * (c.colSpan || 1), type: D.WidthType.DXA },
            shading: fill ? { type: D.ShadingType.CLEAR, fill, color: "auto" } : undefined,
            margins: { top: 60, bottom: 60, left: 110, right: 110 }
          }));
        }
        tRows.push(new D.TableRow({ children: cells, tableHeader: header && ri === 0 }));
      }
      return new D.Table({
        rows: tRows,
        width: { size: ctx.contentWidthTw, type: D.WidthType.DXA },
        columnWidths: Array(cols).fill(colW),
        borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border }
      });
    }

    async function blocks(container) {
      const out = [];
      let pending = [];
      const flush = async () => {
        if (!pending.length) return;
        const wrap = document.createElement("p");
        pending.forEach((n) => wrap.appendChild(n.cloneNode(true)));
        const hasContent = wrap.textContent.trim() || wrap.querySelector("img,br");
        if (hasContent) out.push(new D.Paragraph({ children: await inline(wrap, {}) }));
        pending = [];
      };
      for (const n of container.childNodes) {
        if (n.nodeType === 3) { if (n.nodeValue.trim()) pending.push(n); continue; }
        if (n.nodeType !== 1) continue;
        if (!isBlock(n)) { pending.push(n); continue; }
        await flush();
        if (n.classList.contains("page-break")) { out.push(new D.Paragraph({ children: [new D.PageBreak()] })); continue; }
        const tag = n.tagName;
        if (tag === "UL" || tag === "OL") { await list(n, 0, out); continue; }
        if (tag === "TABLE") { const t = await table(n); if (t) { out.push(t); out.push(new D.Paragraph({ children: [] })); } continue; }
        if (tag === "HR") { out.push(new D.Paragraph({ border: { bottom: { style: D.BorderStyle.SINGLE, size: 6, color: "A6A6A6", space: 1 } }, children: [] })); continue; }
        if (["DIV", "SECTION", "ARTICLE", "HEADER", "FOOTER", "LI"].includes(tag) && [...n.children].some(isBlock)) {
          out.push(...(await blocks(n)));
          continue;
        }
        out.push(await blockParagraph(n));
      }
      await flush();
      return out;
    }

    return { blocks };
  }

  async function toDocx() {
    const doc = L.doc;
    const s = doc.setup;
    const contentWidthCm = s.widthCm - s.margins.left - s.margins.right;
    const ctx = { zoom: doc.zoom, contentWidthPx: contentWidthCm * CM_PX, contentWidthTw: Math.round(contentWidthCm * CM_TW), pageTokens: false };
    const conv = buildConverter(ctx);
    const body = await conv.blocks(doc.editor);

    const tmp = document.createElement("div");
    let headers, footers;
    const hHtml = doc.headerHtml(), fHtml = doc.footerHtml();
    if (hHtml.replace(/<[^>]+>/g, "").trim() || fHtml.replace(/<[^>]+>/g, "").trim()) {
      ctx.pageTokens = true;
      tmp.innerHTML = hHtml;
      const hb = await conv.blocks(tmp);
      tmp.innerHTML = fHtml;
      const fb = await conv.blocks(tmp);
      if (hb.length) headers = { default: new D.Header({ children: hb }) };
      if (fb.length) footers = { default: new D.Footer({ children: fb }) };
      ctx.pageTokens = false;
    }

    const bullet = ["•", "◦", "▪"];
    const numFmt = [D.LevelFormat.DECIMAL, D.LevelFormat.LOWER_LETTER, D.LevelFormat.LOWER_ROMAN];
    const levels = (kind) => Array.from({ length: 9 }, (_, l) => ({
      level: l,
      format: kind === "b" ? D.LevelFormat.BULLET : numFmt[l % 3],
      text: kind === "b" ? bullet[l % 3] : `%${l + 1}.`,
      alignment: D.AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 360 + l * 360, hanging: 360 } } }
    }));

    const docx = new D.Document({
      creator: "Lembar",
      title: doc.name,
      styles: {
        default: {
          document: { run: { font: "Calibri", size: 22 }, paragraph: { spacing: { after: 160, line: 276 } } },
          title: { run: { font: "Calibri Light", size: 56, color: "000000" }, paragraph: { spacing: { after: 200 } } },
          heading1: { run: { font: "Calibri", size: 32, color: "1F4E9E", bold: false }, paragraph: { spacing: { before: 280, after: 120 } } },
          heading2: { run: { font: "Calibri", size: 26, color: "1F4E9E", bold: false }, paragraph: { spacing: { before: 200, after: 80 } } },
          heading3: { run: { font: "Calibri", size: 24, color: "1F3864", bold: false }, paragraph: { spacing: { before: 160, after: 60 } } },
          hyperlink: { run: { color: "0563C1", underline: { type: D.UnderlineType.SINGLE } } }
        },
        paragraphStyles: [{
          id: "Quote", name: "Quote", basedOn: "Normal", next: "Normal",
          run: { italics: true, color: "404040" }, paragraph: { indent: { left: 864, right: 864 }, spacing: { before: 200, after: 160 } }
        }]
      },
      numbering: { config: [{ reference: "bullets", levels: levels("b") }, { reference: "numbers", levels: levels("n") }] },
      sections: [{
        properties: {
          page: {
            size: {
              width: Math.round(Math.min(s.widthCm, s.heightCm) * CM_TW),
              height: Math.round(Math.max(s.widthCm, s.heightCm) * CM_TW),
              orientation: s.orient === "landscape" ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT
            },
            margin: {
              top: Math.round(s.margins.top * CM_TW), right: Math.round(s.margins.right * CM_TW),
              bottom: Math.round(s.margins.bottom * CM_TW), left: Math.round(s.margins.left * CM_TW),
              header: 708, footer: 708
            }
          }
        },
        headers, footers,
        children: body.length ? body : [new D.Paragraph("")]
      }]
    });
    return D.Packer.toBlob(docx);
  }

  // ---------- DOC (Word 97–2003, HTML berformat Word) ----------
  function toDoc() {
    const d = L.doc, s = d.setup, m = s.margins;
    let body = d.html()
      .replace(/<div class="page-break"[^>]*><\/div>/g, '<br clear=all style="page-break-before:always">');
    const hdr = d.headerHtml().replace(/\{hal\}/g, '<span style="mso-field-code: PAGE "></span>').replace(/\{jml\}/g, '<span style="mso-field-code: NUMPAGES "></span>');
    const ftr = d.footerHtml().replace(/\{hal\}/g, '<span style="mso-field-code: PAGE "></span>').replace(/\{jml\}/g, '<span style="mso-field-code: NUMPAGES "></span>');
    const hasHF = (hdr + ftr).replace(/<[^>]+>/g, "").trim();
    return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${esc(d.name)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->
<style>
@page Section1 { size: ${s.widthCm}cm ${s.heightCm}cm; margin: ${m.top}cm ${m.right}cm ${m.bottom}cm ${m.left}cm; mso-header-margin: 1.25cm; mso-footer-margin: 1.25cm; ${s.orient === "landscape" ? "mso-page-orientation: landscape;" : ""} ${hasHF ? "mso-header: h1; mso-footer: f1;" : ""} }
div.Section1 { page: Section1; }
body { font-family: Calibri, sans-serif; font-size: 11pt; }
p { margin: 0 0 8pt; line-height: 115%; }
h1 { font-size: 16pt; color: #1F4E9E; font-weight: normal; margin: 14pt 0 6pt; }
h1.doc-title { font-size: 28pt; color: #000; font-family: "Calibri Light"; }
h2 { font-size: 13pt; color: #1F4E9E; font-weight: normal; margin: 12pt 0 4pt; }
h3 { font-size: 12pt; color: #1F3864; font-weight: normal; }
blockquote { margin: 10pt 36pt; font-style: italic; color: #404040; }
pre { font-family: Consolas, monospace; font-size: 10pt; background: #F3F4F6; }
table { border-collapse: collapse; width: 100%; }
td, th { border: 1px solid #A6A6A6; padding: 3pt 6pt; vertical-align: top; }
table.t-header tr:first-child td { background: #DCE6F7; font-weight: bold; }
a { color: #0563C1; }
</style></head>
<body><div class="Section1">${body}
${hasHF ? `<div style="mso-element:header" id="h1"><p class="MsoHeader">${hdr}</p></div><div style="mso-element:footer" id="f1"><p class="MsoFooter">${ftr}</p></div>` : ""}
</div></body></html>`;
  }

  // ---------- PDF langsung (jsPDF + html2canvas) ----------
  async function toPdfDirect() {
    const d = L.doc, s = d.setup, m = s.margins;
    const contentWcm = s.widthCm - m.left - m.right;
    const contentHcm = s.heightCm - m.top - m.bottom;
    const contentWpx = contentWcm * CM_PX;
    const contentHpx = contentHcm * CM_PX;

    const root = document.documentElement;
    const hadDark = root.classList.contains("dark-paper");
    root.classList.remove("dark-paper");

    const host = document.createElement("div");
    host.className = "editor";
    host.style.cssText = `position:fixed;left:-20000px;top:0;width:${contentWpx}px;padding:0;background:#fff;color:#111;zoom:1;`;
    host.innerHTML = d.html();
    // html2canvas kurang rapi menggambar penanda list; ganti dengan teks biasa
    $$("ol, ul", host).forEach((list) => {
      let depth = 0;
      for (let a = list.parentElement; a && a !== host; a = a.parentElement) if (a.tagName === "OL" || a.tagName === "UL") depth++;
      let n = parseInt(list.getAttribute("start") || "1", 10);
      [...list.children].forEach((li) => {
        if (li.tagName !== "LI") return;
        const m = document.createElement("span");
        m.textContent = list.tagName === "OL" ? `${n++}.` : ["•", "◦", "▪"][depth % 3];
        m.style.cssText = "display:inline-block;width:0.63cm;margin-left:-0.63cm;";
        li.style.listStyle = "none";
        li.prepend(m);
      });
    });
    $$(".page-break", host).forEach((pb) => { pb.style.margin = "0"; pb.style.border = "0"; pb.textContent = ""; pb.className = "pb-mark"; pb.style.height = "0"; });
    document.body.appendChild(host);
    await Promise.all($$("img", host).map((i) => i.decode().catch(() => {})));

    const scale = 2;
    const forced = $$(".pb-mark", host).map((pb) => pb.offsetTop);
    const totalH = host.scrollHeight;
    const shot = await html2canvas(host, { scale, backgroundColor: "#ffffff", useCORS: true, logging: false, windowWidth: contentWpx + 100 });
    host.remove();
    if (hadDark) root.classList.add("dark-paper");

    const ctx2 = shot.getContext("2d", { willReadFrequently: true });
    const rowIsBlank = (y) => {
      const data = ctx2.getImageData(0, y, shot.width, 1).data;
      for (let i = 0; i < data.length; i += 16) if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) return false;
      return true;
    };

    const slices = [];
    let start = 0;
    while (start < totalH - 1) {
      let end = start + contentHpx;
      const f = forced.find((y) => y > start + 1 && y <= end);
      if (f !== undefined) end = f;
      else if (end < totalH) {
        // mundur sampai baris kosong supaya teks tidak terpotong
        const yEnd = Math.floor(end * scale);
        for (let y = yEnd; y > yEnd - 140 * scale && y > start * scale + 20; y--) {
          if (rowIsBlank(y)) { end = y / scale; break; }
        }
      }
      end = Math.min(end, totalH);
      slices.push([start, end]);
      start = end;
    }
    if (!slices.length) slices.push([0, Math.max(1, totalH)]);

    const { jsPDF } = window.jspdf;
    const wmm = s.widthCm * 10, hmm = s.heightCm * 10;
    const pdf = new jsPDF({ unit: "mm", format: [wmm, hmm], orientation: wmm > hmm ? "landscape" : "portrait" });
    const pxToMm = (contentWcm * 10) / contentWpx;
    const headerTxt = textOf(d.headerHtml()), footerTxt = textOf(d.footerHtml());

    slices.forEach(([a, b], i) => {
      if (i > 0) pdf.addPage([wmm, hmm], wmm > hmm ? "landscape" : "portrait");
      const c = document.createElement("canvas");
      c.width = shot.width;
      c.height = Math.max(1, Math.round((b - a) * scale));
      c.getContext("2d").drawImage(shot, 0, Math.round(a * scale), shot.width, c.height, 0, 0, shot.width, c.height);
      pdf.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", m.left * 10, m.top * 10, contentWcm * 10, (b - a) * pxToMm, undefined, "FAST");
      pdf.setFontSize(9);
      pdf.setTextColor(95, 99, 104);
      const fill = (t) => t.replace(/\{hal\}/g, String(i + 1)).replace(/\{jml\}/g, String(slices.length));
      if (headerTxt) pdf.text(fill(headerTxt), m.left * 10, Math.max(8, m.top * 10 / 2));
      if (footerTxt) pdf.text(fill(footerTxt), m.left * 10, hmm - Math.max(6, m.bottom * 10 / 2));
    });
    return pdf.output("blob");
  }
  const textOf = (html) => { const t = document.createElement("div"); t.innerHTML = html; return t.innerText.trim().replace(/\s*\n\s*/g, "  "); };

  function marginBoxCss(html, edge) {
    if (!html || !html.replace(/<[^>]+>/g, "").trim()) return "";
    const tmp = document.createElement("div");
    tmp.innerHTML = html;
    const groups = { left: [], center: [], right: [] };
    const nodes = tmp.children.length ? [...tmp.children] : [tmp];
    nodes.forEach((n) => {
      const t = (n.textContent || "").replace(/\s+/g, " ").trim();
      if (!t) return;
      const al = (n.style && n.style.textAlign) || "left";
      groups[al === "center" ? "center" : al === "right" ? "right" : "left"].push(t);
    });
    const q = (x) => `"${x.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
    const toContent = (txt) => txt.split(/(\{hal\}|\{jml\})/).filter(Boolean)
      .map((p) => (p === "{hal}" ? "counter(page)" : p === "{jml}" ? "counter(pages)" : q(p))).join(" ");
    return Object.entries(groups).filter(([, v]) => v.length).map(([pos, v]) =>
      `@${edge}-${pos} { content: ${toContent(v.join("  ·  "))}; font: 10pt Calibri, Carlito, "Segoe UI", Arial, sans-serif; color: #5f6368; vertical-align: middle; }`).join(" ");
  }

  // ---------- Print / PDF via dialog ----------
  function print() {
    if (document.getElementById("app").dataset.mode === "pdf") { toast("Di mode PDF, gunakan Simpan PDF lalu cetak dari penampil PDF"); return; }
    const s = L.doc.setup, m = s.margins;
    let st = document.getElementById("printPageStyle");
    if (!st) { st = document.createElement("style"); st.id = "printPageStyle"; document.head.appendChild(st); }
    if (L.doc.refreshLayout) L.doc.refreshLayout();
    // header/footer + nomor halaman lewat kotak margin @page (Chrome 131+), diulang di tiap halaman cetak
    const boxes = marginBoxCss(L.doc.headerHtml(), "top") + marginBoxCss(L.doc.footerHtml(), "bottom");
    st.textContent = `@page { size: ${s.widthCm}cm ${s.heightCm}cm; margin: ${m.top}cm ${m.right}cm ${m.bottom}cm ${m.left}cm; ${boxes} }`;
    const prevTitle = document.title;
    document.title = L.doc.name;
    window.print();
    document.title = prevTitle;
  }

  function toHtml() {
    const d = L.doc, s = d.setup, m = s.margins;
    return `<!doctype html>
<html lang="${L.i18n.lang}" dir="${L.i18n.dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(d.name)}</title>
<style>
body { margin: 0; background: #ECEEF1; font: 11pt/1.15 Calibri, Carlito, "Segoe UI", Arial, sans-serif; color: #111; }
main { max-width: ${s.widthCm}cm; margin: 24px auto; background: #fff; padding: ${m.top}cm ${m.right}cm ${m.bottom}cm ${m.left}cm; box-sizing: border-box; box-shadow: 0 1px 3px rgba(0,0,0,.1); }
p { margin: 0 0 8pt; } h1, h2, h3 { color: #1F4E9E; font-weight: 600; } h1 { font-size: 16pt; } h2 { font-size: 13pt; } h3 { font-size: 12pt; color: #1F3864; }
h1.doc-title { font-size: 28pt; font-weight: 300; color: #111; }
blockquote { margin: 10pt 36pt; font-style: italic; color: #404040; }
table { border-collapse: collapse; width: 100%; } td, th { border: 1px solid #A6A6A6; padding: 3pt 6pt; vertical-align: top; }
table.t-header tr:first-child > * { background: #DCE6F7; font-weight: 600; } table.t-stripe tr:nth-child(even) > td { background: #F2F5FB; }
img { max-width: 100%; } pre { font-family: Consolas, monospace; background: #F3F4F6; padding: 8pt; white-space: pre-wrap; }
.page-break { break-after: page; border-top: 1px dashed #ccc; margin: 18pt 0; }
@media print { body { background: #fff; } main { box-shadow: none; margin: 0; padding: 0; max-width: none; } .page-break { border: 0; margin: 0; } }
</style></head><body><main>${d.html()}</main></body></html>`;
  }

  // ---------- dispatcher ----------
  async function run(kind) {
    const app = document.getElementById("app");
    if (kind === "pdf-save" || (app.dataset.mode === "pdf" && kind !== "pdf-print")) { L.pdf.save(); return; }
    const name = safeName(L.doc.name);
    try {
      if (kind === "docx") {
        busy("Membuat file DOCX…");
        download(name + ".docx", await toDocx());
        toast("DOCX diunduh");
      } else if (kind === "doc") {
        download(name + ".doc", "\ufeff" + toDoc(), "application/msword");
        toast("DOC diunduh");
      } else if (kind === "pdf") {
        busy("Membuat PDF…");
        download(name + ".pdf", await toPdfDirect());
        toast("PDF diunduh");
      } else if (kind === "pdf-print") {
        toast('Pilih tujuan "Simpan sebagai PDF" di dialog cetak', 3500);
        setTimeout(print, 300);
      } else if (kind === "html") {
        download(name + ".html", toHtml(), "text/html;charset=utf-8");
        toast("HTML diunduh");
      } else if (kind === "txt") {
        download(name + ".txt", L.doc.text(), "text/plain;charset=utf-8");
        toast("TXT diunduh");
      }
    } catch (e) {
      console.error(e);
      toast("Ekspor gagal: " + (e.message || e), 4000);
    } finally {
      busy(false);
    }
  }

  return { run, print, toDocx, toDoc, toPdfDirect };
})();
