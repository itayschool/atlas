<p align="center">
  <a href="https://itayschool.github.io/atlas/">
    <img src="./public/icons/app-icon.svg" alt="Atlas" width="84" height="84" />
  </a>
</p>

<h1 align="center">Atlas</h1>

<p align="center">
  Local-first PDF and Word study workspace with Hebrew (RTL) and English (LTR) support, stylus annotations, split references, and a built-in scientific calculator.
</p>

<p align="center">
  <a href="https://itayschool.github.io/atlas/">Open app</a> ·
  <a href="#features">Features</a> ·
  <a href="#local-development">Local development</a> ·
  <a href="#project-structure">Project structure</a>
</p>

---

Atlas is a browser-based reading and study app designed around long sessions with textbooks, worksheets, formula sheets, and lecture notes. Everything runs client-side in the browser and stores data in IndexedDB — there are no accounts, no cloud sync, and no backend database.

The interface defaults to Hebrew (`dir="rtl"`) and switches cleanly to English (`dir="ltr"`). It works equally well on desktop browsers, tablets with a stylus, and mobile devices installed as a PWA.

## Features

### Library & Backups
- Import local PDF and `.docx` files directly into IndexedDB.
- Organize documents with custom shelves, favorites, search, sorting, and a recoverable trash view.
- Ships with bundled reference PDFs (`formulas.pdf` and `geometry.pdf`) ready to open side-by-side.
- Full-library backup and restore as a single `.zip` archive (metadata, documents, annotations, shelves, and assets) using `fflate`.

### Reader & Annotations
- Continuous scroll, single-page, and two-page spread layouts (`continuous`, `single`, `spread`) with cover-page pairing.
- 16 paper themes ranging from original and cream/sepia to charcoal, forest dark, amber night, midnight, and OLED.
- Virtualized PDF rendering via `pdfjs-dist` and `@tanstack/react-virtual`, with GPU-composited pinch-to-zoom on touch screens.
- Draggable reading ruler, bookmarks, preset and imported tables of contents, comments, text highlights, and area highlights.
- Freehand ink with pressure sensitivity, palm rejection, and Samsung S Pen barrel-button erasing (including erasing area highlights).
- Export document annotations to Markdown and print selected page ranges.

### Split References & Study Tools
- Open a reference pane alongside your active document — either a built-in/library PDF or an external study site (such as Tiktek) with independent zoom state.
- Study timer with customizable Pomodoro focus/break ranges and a stopwatch with lap splits.
- Floating, resizable Casio fx-991ES PLUS calculator with 8 modes (`COMP`, `CMPLX`, `STAT`, `BASE-N`, `EQN`, `MATRIX`, `TABLE`, `VECTOR`), calculation history, and constants/conversions.

### Docs Studio
- Rich-text note editor built into the workspace with tables, checklists, document outline, and custom word limits.
- 11 built-in templates: Study Summary, Lecture Notes, Cornell Notes, Essay Outline, Meeting Notes, Exam Prep Sheet, Lab Report, Vocabulary & Terms, Problem Set & Proofs, Research Brief, and Comparison Matrix.
- Export notes directly to `.docx` or print to PDF.

### Appearance, Controls & Simple Mode
- Two glass rendering engines: **Frosted** (default, lightweight translucent surfaces) and **Liquid** (SVG displacement/refraction filters with clean fallbacks).
- 23 UI themes and 15 bundled wallpapers, with independent opacity and dimming controls for general surfaces, popovers, and reader chrome.
- Configurable toolbar **Button Editor** covering 34 actions, so you can decide which controls stay visible.
- **Simple Mode** to strip away wallpapers and advanced controls when you want a plain, distraction-free reader.
- 11 splash animations (with an emblem-first startup sequence).

### Offline PWA
- Configured with `vite-plugin-pwa` and Workbox (`registerType: 'prompt'`) for offline use and in-app update notifications.
- Wallpapers and fonts use runtime caching (`CacheFirst`) so the initial precache stays manageable.

## Local Development

Requirements: **Node.js 22** (matching the deployment workflow) and `npm`.

```bash
git clone https://github.com/itayschool/atlas.git
cd atlas
npm install
npm run dev
```

The dev server starts on `http://localhost:3000`.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server on port `3000` (`0.0.0.0`). |
| `npm run build` | Type-check (`tsc --noEmit`) and produce the static bundle in `dist/`. |
| `npm run lint` | Run `tsc --noEmit` and syntax-check `server.js`. |
| `npm start` | Serve `dist/` locally via Express (`server.js`). |

### Tests

Pure logic modules live next to their unit tests under `src/services/` and run with Node's built-in test runner via `tsx`:

```bash
npx tsx --test src/services/*.test.ts src/services/casio/casioEngine.test.ts
```

## Storage & Privacy

All user data is stored locally in the browser's IndexedDB database (`DafLibraryDB`, managed with Dexie). Schema v2 defines six tables:

- `bookMeta` — titles, catalog IDs, shelf assignments, favorites, progress, and soft-delete timestamps.
- `books` — binary PDF and `.docx` payloads.
- `annotations` — highlights, area highlights, freehand ink, and comments indexed by book, type, and page.
- `shelves` — user-created shelf definitions.
- `assets` — thumbnails and auxiliary media.
- `calcHistory` — saved scientific calculator entries.

Because there is no remote server, clearing browser site data removes your library unless you export a backup `.zip` first.

## Stack

| Layer | Libraries |
| --- | --- |
| UI & Motion | React 19, TypeScript, Tailwind CSS v4, Framer Motion, Lucide Icons |
| Build & PWA | Vite 8, `vite-plugin-pwa` (Workbox) |
| Documents | `pdfjs-dist`, `mammoth`, `@tanstack/react-virtual`, `dompurify` |
| Storage & Archives | Dexie (IndexedDB), `fflate` |
| Math | `mathjs` + custom Casio fx-991ES PLUS engine |
| Static server | Express (`server.js`, used only for `npm start`) |

## Project Structure

```text
.
├── .github/workflows/deploy.yml   # GitHub Pages build & deploy workflow
├── public/
│   ├── books/                     # Bundled reference PDFs (formulas, geometry)
│   ├── icons/                     # SVG and PNG app/PWA icons
│   └── wallpapers/                # Bundled wallpapers + responsive variants
├── src/
│   ├── components/
│   │   ├── calculator/            # Casio UI & floating window
│   │   ├── common/                # Splash screen & shared controls
│   │   ├── glass/                 # Liquid/Frosted glass primitives
│   │   ├── layout/                # Top bar, navigation, side menu
│   │   ├── library/               # Library grid, book cards, thumbnails
│   │   ├── reader/                # PDF/DOCX viewers, ruler, timer, split pane, Docs Studio
│   │   └── settings/              # Settings view & Button Editor
│   ├── context/                   # Workspace state, preferences, glass CSS vars
│   ├── data/                      # Themes, button catalog, preset TOCs
│   ├── db/                        # Dexie database schema & built-in references
│   ├── hooks/                     # Shared React hooks
│   ├── i18n/                      # Hebrew & English translation strings
│   ├── services/                  # PDF/DOCX, backup, export, glass math, eraser, Casio engine
│   ├── styles/                    # Tailwind v4 entry & glass/theme rules
│   └── types/                     # TypeScript domain types
├── index.html
├── server.js
└── vite.config.ts
```

## Deployment

Atlas is built as a static site (`base: './'` in `vite.config.ts`) and deployed automatically to GitHub Pages via `.github/workflows/deploy.yml` on pushes to `main` or `master` (or manually via `workflow_dispatch`).

To host it elsewhere, run `npm run build` and serve the `dist/` directory with any static host — or run `npm start` to serve it with the included Express server.

## Browser Notes

- **Stylus & S Pen**: Pressure sensitivity and barrel-button erasing work best in Chromium-based browsers (Chrome, Edge, Samsung Internet) that expose Pointer Events stylus metadata.
- **Liquid Glass**: Full SVG displacement refraction depends on browser support for CSS `backdrop-filter: url(...)`. Other browsers fall back automatically to the frosted translucent look without breaking readability or contrast.
- **Safe areas**: Full-bleed wallpapers and overlays use `viewport-fit=cover` and CSS safe-area insets for devices with notches or camera cutouts.

## Contributing

Bug reports and focused pull requests are welcome. Before opening a PR, run `npm run lint`, `npm run build`, and the unit tests above so changes stay green across both Hebrew (RTL) and English (LTR) layouts.
