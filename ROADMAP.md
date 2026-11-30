# Roadmap

This document describes where Lembar is heading after **v1.0.0**. It is a plan, not a promise: priorities may change as feedback comes in, and items can move between releases.

Effort estimates: **S** = up to 1 day, **M** = 2-4 days, **L** = more than 4 days.

| Release | Theme | Why this order |
|---|---|---|
| [v1.1](#v11--reliability-and-data) | Reliability and data | The biggest risks today are storage and maintainability, not missing features. |
| [v1.2](#v12--serious-document-writing) | Serious document writing | The features most requested for theses and formal reports. |
| [v1.3](#v13--pdf-ai-and-distribution) | PDF, AI, and distribution | Broaden reach once the foundation is solid. |

---

## v1.1 · Reliability and data

**Problems to solve**
- All documents are saved as a single object that is rewritten on every change. Large libraries or image-heavy documents will slow down, and two tabs can overwrite each other.
- `js/main.js` has grown past 1,700 lines and there are no automated tests, so every new feature risks breaking an existing one.

| Feature | Effort | Done when |
|---|---|---|
| Per-document storage in **IndexedDB**, with automatic migration from existing data | M | Existing documents open without loss, and saving one document does not rewrite the others. |
| **Cross-tab lock** | S | Opening the same document in two tabs shows a warning instead of overwriting. |
| **Version history**: automatic snapshots every few minutes, restorable from a list | M | A previous version can be restored from the UI; snapshots per document are capped. |
| **Backup and restore** of all documents as one ZIP file | S | Exporting and importing in another browser produces identical documents. |
| **Search and folders** in the recent documents list | M | Search titles and content; group documents into folders or tags. |
| **Split `main.js` into modules** (ruler, tables, preview, pagination, documents) | M | No file above roughly 700 lines, with no behavior change. |
| **Automated tests** using the headless-browser harness already used for the README screenshots | M | Core flows are covered: write, save, export DOCX, open PDF, switch language. |
| **GitHub Actions CI**: syntax check, tests, and a release zip built from `v*` tags | S | Every push runs the tests; tagging produces the release archive. |
| **Library hygiene**: record bundled versions, schedule updates for DOMPurify and PDF.js | S | A version manifest exists, with one command to check for updates. |

**Risk:** data migration. Mitigation: keep a copy of the old data for one release, and test the migration with documents that contain large images.

---

## v1.2 · Serious document writing

**Goal:** cover what thesis and formal report writers need.

| Feature | Effort | Notes |
|---|---|---|
| **Footnotes and endnotes** with automatic numbering | M | Rendered at the bottom of the page and included in DOCX export. |
| **Captions for pictures and tables**, with an automatic list of figures | M | Reuses the table-of-contents engine. |
| **Different first-page header**, and odd/even headers | M | Useful for cover pages and chapters. |
| **Tab stops** and a **vertical ruler** | M | Extends the existing ruler. |
| **Comments** on selected text | L | Side panel for comments, included in DOCX export. |
| **Track changes** (basic): mark insertions and deletions, accept or reject | L | Build after comments. |
| **Split paragraphs across pages** | L | Today a paragraph that does not fit moves to the next page as a whole. Needs line-level pagination. |
| **Draggable table column widths** and vertical cell merge | M | Columns are currently equal width. |
| **Command palette** (`Ctrl+Shift+P`) and a **mini toolbar** on text selection | S | Faster access without hunting through the ribbon. |
| **Indonesian spell checking** with a local dictionary | M | The browser's built-in spell check is weak for Indonesian. |

**Risk:** splitting paragraphs across pages is hard in a `contenteditable` editor. If it proves too complex, defer it and first reduce the blank space left at the bottom of pages.

---

## v1.3 · PDF, AI, and distribution

### PDF

| Feature | Effort | Notes |
|---|---|---|
| **Fill PDF forms** (AcroForm) | M | Fill, flatten, and save. |
| **OCR** for scanned PDFs (Tesseract.js, language data installed locally) | L | Adds tens of MB, so ship it as an optional download. |
| **Edit PDF text in place** | L | Detect text blocks and replace them. Start with simple cases. |
| **Compress PDF** and **password protection** | M | Encryption needs an additional library. |

### AI assistant

| Feature | Effort | Notes |
|---|---|---|
| **Long documents**: process in sections, then merge the result | M | Context is currently truncated at 9,000 to 60,000 characters depending on the provider. |
| **Native Anthropic support** | S | Its API format differs from OpenAI's. |
| **More quick commands**: table from text, terminology consistency check, translate to other languages | S | Mostly prompt additions. |

### Distribution

| Feature | Effort | Notes |
|---|---|---|
| **Publish to the Chrome Web Store** | M | Needs a privacy policy and promo assets (screenshots already exist). |
| **Firefox and Edge support** | M | Edge is nearly automatic; Firefox needs manifest adjustments. |
| **More interface languages** (for example Mandarin, Spanish) | S per language | The translation engine is ready; add a dictionary column. |

---

## Deliberately deferred

- **Real-time collaboration and cloud sync:** requires a server and accounts, which conflicts with the current no-backend, local-first design.
- **Shapes and charts inside documents:** large effort, smaller payoff than footnotes and comments.
- **Replacing `document.execCommand`:** worth doing, but only after the code is modularized and tests exist, so the change is safe.

## Suggested starting point

Begin with **v1.1**, in this order: automated tests, then splitting `main.js`, then IndexedDB with version history. With tests in place, reworking storage becomes much safer.

## Contributing

Ideas and bug reports are welcome through [GitHub Issues](https://github.com/balitax/lembar/issues). Please mention which release item your request relates to, if any.
