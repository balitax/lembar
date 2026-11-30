<p align="center">
  <img src="icons/icon128.png" width="96" height="96" alt="Lembar logo">
</p>

<h1 align="center">Lembar</h1>

<p align="center">
  <b>A Word-style document editor, a full PDF annotator, and an AI writing assistant,<br>all running locally in your browser as a Chrome extension.</b>
</p>

<p align="center">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Chrome%20Extension-Manifest%20V3-2156C9?logo=googlechrome&logoColor=white">
  <img alt="Languages" src="https://img.shields.io/badge/UI-English%20%C2%B7%20Indonesia%20%C2%B7%20%D8%A7%D9%84%D8%B9%D8%B1%D8%A8%D9%8A%D8%A9-1E8E5A">
  <img alt="No backend" src="https://img.shields.io/badge/Backend-none-6B737D">
  <img alt="No build step" src="https://img.shields.io/badge/Build%20step-none-6B737D">
</p>

<p align="center">
  <img src="docs/screenshots/editor.png" alt="Lembar document editor with ribbon, ruler, table of contents and page numbers" width="900">
</p>

---

## Overview

Lembar (Indonesian for *sheet*) puts the everyday parts of an office suite into one browser tab: write and format documents, annotate and reorganize PDFs, and get help from an AI assistant. Documents live in your browser, nothing is uploaded unless you ask the assistant a question, and there is no account, server, or build step.

## Screenshots

| | |
|---|---|
| <img src="docs/screenshots/pages.png" alt="Real page separation with page numbers and repeating header"><br><sub><b>Real pages.</b> Sheets are separated like in a word processor, with a repeating header, footer and page numbers.</sub> | <img src="docs/screenshots/pdf-editor.png" alt="PDF editor with annotation tools and page thumbnails"><br><sub><b>PDF editor.</b> Highlight, draw shapes and arrows, stamp, sign, and reorder pages from the thumbnail panel.</sub> |
| <img src="docs/screenshots/assistant.png" alt="AI assistant showing a diff of proposed changes"><br><sub><b>AI assistant.</b> Streaming answers and a word-level diff you review before anything touches your document.</sub> | <img src="docs/screenshots/print-preview.png" alt="Print preview"><br><sub><b>Print preview.</b> See the sheets, header and page numbers before you print.</sub> |
| <img src="docs/screenshots/arabic-dark.png" alt="Arabic right-to-left interface in dark theme"><br><sub><b>English, Indonesian, Arabic.</b> Full right-to-left layout for Arabic, plus light and dark themes.</sub> | <img src="docs/screenshots/ai-settings.png" alt="AI provider selection"><br><sub><b>Bring your own AI.</b> Groq, OpenAI, Google Gemini, OpenRouter, or a local server such as Ollama.</sub> |

## Features

### Document editor
- **Ribbon interface** with Home, Insert, Layout, Review and View tabs, plus a contextual Table tab.
- **Text formatting:** font, size, color, highlight, bullets, numbering, alignment, line spacing, change case, a styles gallery (Title, Heading 1-3, Quote, Code), Format Painter, and Find & Replace.
- **Ruler** with draggable left/right margins and first-line, hanging and left indent markers.
- **Real page layout:** sheets are visually separated, and blocks move to the next page instead of being cut. Page setup dialog with exact margins, paper size (A4, F4/Folio, Letter, Legal, A5), orientation, and a thesis preset (4-4-3-3 cm).
- **Header, footer and page numbers** repeated on every sheet. Insert → Page number offers left/center/right in the header or footer, and four formats (`1`, `Page 1`, `1 / N`, `Page 1 of N`).
- **Table of contents** generated from Heading 1-3 with page numbers and click-to-jump.
- **Tables:** grid picker, add or remove rows and columns, merge and split cells, cell shading, borderless mode, header and banded rows. Tables always fit the page width.
- **Pictures:** resize, align, wrap text left or right, and alt text.
- **Page breaks** (`Ctrl+Enter`), links, symbols, dates, and horizontal rules.
- **Print preview** that shows the sheets with their header, footer and page numbers, and a print mode that repeats them on every printed page.
- **Review tools:** browser spell check, word and character count, and read-aloud.
- **Templates:** blank, official letter, report, and meeting minutes, localized per language.
- **View options:** zoom, page boundaries, dark paper, focus mode, light and dark theme.
- **Autosave** to browser storage, with a recent documents list.

### PDF editor
- **Annotate:** text, freehand pen, highlight, whiteout, rectangle, ellipse, line, arrow, sticky notes, stamps (Approved, Rejected, Paid, Confidential, Draft, Copy), images, and drawn signatures.
- **Thumbnail panel:** click to jump, drag to reorder, rotate or delete pages.
- **Page tools:** merge another PDF, extract a page range into a new file, add a text watermark, and rotate or delete the active page.
- **PDF to document:** pull the text of a PDF into an editable document.

### AI assistant (Klip)
- **Providers:** Groq (free tier), OpenAI, Google Gemini, OpenRouter, or any OpenAI-compatible server (Ollama, LM Studio, and others).
- **Streaming answers** that you can stop at any time.
- **Review before applying:** proposed edits show as a word-level diff, with Apply, Insert below, Copy and Dismiss. Applied changes can be undone with `Ctrl+Z`.
- **Quick commands:** proofread, formalize, casual tone, summarize, shorten, expand, translate, continue writing, outline, and turn into a table. Type `/` for the list, for example `/formal for a cover letter`.
- **Context aware:** works on the selected text or the whole document, and can also explain how to use any feature of the app.
- **Per-document conversation history.**
- **Klip,** a friendly paperclip mascot that offers context-aware suggestions (you can turn it off in the assistant settings).

### Languages
The interface is available in **English** (default), **Bahasa Indonesia**, and **العربية** with a full right-to-left layout. Switch from the globe icon in the title bar. The assistant replies in the interface language unless you write in another one, templates follow the chosen language, and Arabic paragraphs flow right-to-left per paragraph, including in DOCX export.

### Import and export

| | Formats |
|---|---|
| **Open** | DOCX, DOC (HTML flavor), HTML, TXT, Markdown, PDF |
| **Save as** | DOCX, DOC (Word 97-2003), PDF (direct download), PDF (print dialog), HTML, TXT |

## Installation

Lembar is an unpacked Chrome extension, so there is nothing to build.

1. Download or clone this repository.
2. Open `chrome://extensions` (also works in Edge, Brave and other Chromium browsers) and enable **Developer mode**.
3. Click **Load unpacked** and select the `lembar` folder.
4. Click the Lembar icon in the toolbar, or press `Alt+Shift+L`.

> For repeating header, footer and page numbers on printed pages, use Chrome 131 or newer (it relies on `@page` margin boxes).

## Setting up the AI assistant

1. Open **Assistant** (top right), then click the gear icon.
2. Choose a provider, paste your API key, pick a model, and press **Save**. Use **Test connection** to verify it.

| Provider | Notes |
|---|---|
| Groq | Free tier, no credit card. Get a key at [console.groq.com/keys](https://console.groq.com/keys). Default model `openai/gpt-oss-120b`. |
| OpenAI | Get a key at [platform.openai.com/api-keys](https://platform.openai.com/api-keys). |
| Google Gemini | Get a key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey). |
| OpenRouter | One key for many models: [openrouter.ai/keys](https://openrouter.ai/keys). |
| Custom | Any OpenAI-compatible endpoint, for example Ollama at `http://localhost:11434/v1`. Start Ollama with `OLLAMA_ORIGINS=chrome-extension://*`. The browser asks for permission to reach that address when you save. |

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Alt+Shift+L` | Open Lembar |
| `Ctrl+S` / `Ctrl+O` | Save as DOCX / Open file |
| `Ctrl+P` | Print preview (press again inside the preview to print) |
| `Ctrl+F` / `Ctrl+H` | Find / Replace |
| `Ctrl+B` `Ctrl+I` `Ctrl+U` | Bold, italic, underline |
| `Ctrl+L` `Ctrl+E` `Ctrl+R` `Ctrl+J` | Align left, center, right, justify |
| `Ctrl+K` | Insert link |
| `Ctrl+]` / `Ctrl+[` | Increase / decrease font size |
| `Ctrl+=` / `Ctrl+Shift+=` | Subscript / superscript |
| `Ctrl+Enter` | Page break |
| `Esc` | Exit focus mode, close preview or menu |
| PDF: `V` `T` `P` `H` `W` | Select, Text, Pen, Highlight, Whiteout |
| PDF: `R` `O` `L` `A` `N` | Rectangle, Ellipse, Line, Arrow, Note |

On macOS, `Cmd` also works in place of `Ctrl` for the shortcuts above.

## Privacy

- Everything runs in your browser. There is no Lembar server and no analytics.
- Documents are stored in the extension's local storage on this device. Export to DOCX if you need a backup.
- Your API key is stored in `chrome.storage.local` and is only sent to the provider you selected.
- Document text (or your selection) is sent to that provider **only when you ask the assistant something**.
- All third-party libraries are bundled locally, and the extension pages run under a strict `script-src 'self'` policy.

## Known limitations

- Legacy binary `.doc` files cannot be opened. Re-save them as `.docx`.
- DOCX import keeps structure (headings, lists, tables, images, bold and italic) but not every font or color.
- "PDF (direct download)" produces image-based pages. Use "PDF via print dialog" when you need selectable text.
- Pagination is block-based: a paragraph or table that does not fit moves to the next page as a whole (blocks taller than a page still flow across the boundary). Page counts can differ slightly from Word.
- Original text inside an existing PDF cannot be edited in place. Cover it with whiteout and add new text, or use "To document". Scanned PDFs have no text to extract, and password-protected PDFs cannot be opened.
- When the interface is Arabic, stamps use English text inside the saved PDF, because the standard PDF fonts have no Arabic glyphs.

## Project structure

```
lembar/
├── manifest.json        Extension manifest (Manifest V3)
├── background.js        Opens (or focuses) the app tab
├── app.html             Single-page UI: ribbon, editor, PDF view, dialogs
├── app.css              Styles, themes, RTL rules, print rules
├── js/
│   ├── core.js          Shared helpers (storage, dialogs, toast)
│   ├── i18n-data.js     Translations (English, Arabic) keyed by the Indonesian source text
│   ├── i18n.js          Translation engine and RTL switching
│   ├── main.js          Editor, ruler, pagination, tables, preview, documents
│   ├── export.js        DOCX / DOC / PDF / HTML / TXT export and printing
│   ├── pdf-editor.js    PDF viewer, annotations, page tools
│   ├── ai.js            AI assistant (providers, streaming, diff, history)
│   ├── clippy.js        Klip mascot and contextual suggestions
│   └── theme-init.js    Applies theme and language before first paint
├── lib/                 Bundled third-party libraries
├── icons/               Extension icons
└── docs/screenshots/    Images used in this README
```

## Development

There is no build step. Edit the files, then press the reload button on the extension card in `chrome://extensions`. A quick syntax check:

```bash
for f in js/*.js; do node --check "$f"; done
```

**Adding or fixing a translation.** UI text in the HTML and JS is written in Indonesian, and `js/i18n-data.js` maps each string to `[English, Arabic]`. Add or edit the entry, and any text that is not in the dictionary simply stays in Indonesian. To add a language, add an entry to `LANGS` in `js/i18n.js` and one value per dictionary entry.

## Bundled libraries

| Library | Version | Used for |
|---|---|---|
| [mammoth](https://github.com/mwilliamson/mammoth.js) | 1.8.0 | DOCX import |
| [docx](https://github.com/dolanmiu/docx) | 8.5.0 | DOCX export |
| [jsPDF](https://github.com/parallax/jsPDF) | 2.5.1 | Direct PDF export |
| [html2canvas](https://github.com/niklasvh/html2canvas) | 1.4.1 | Page rendering for PDF export |
| [PDF.js](https://github.com/mozilla/pdf.js) | 3.11.174 | PDF rendering |
| [pdf-lib](https://github.com/Hopding/pdf-lib) | 1.17.1 | Saving annotated PDFs |
| [DOMPurify](https://github.com/cure53/DOMPurify) | 3.1.6 | HTML sanitizing |
| [marked](https://github.com/markedjs/marked) | 12.0.2 | Markdown in assistant replies |

The paperclip shape used by Klip is based on the paperclip icon from [Feather Icons](https://feathericons.com) (MIT).

## Roadmap

See [ROADMAP.md](ROADMAP.md) for what is planned next (reliability and data, serious document writing, PDF and AI, distribution).

## Author

Created and maintained by **Agus Cahyono** ([@balitax](https://github.com/balitax)).

## License

No license has been specified yet. Please contact the maintainer before reusing the code.
