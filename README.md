<div align="center">

<a href="https://itayschool.github.io/atlas/">
  <img src="./public/readme/hero-banner.svg" alt="Atlas · אטלס — Liquid Glass Study Workspace" width="100%" />
</a>

<br /><br />

<a href="https://itayschool.github.io/atlas/">
  <img src="https://img.shields.io/badge/OPEN%20ATLAS%20%E2%86%92-2563EB?style=for-the-badge&logoColor=white&labelColor=0A1026" alt="Open Atlas" height="44" />
</a>
&nbsp;
<a href="#features">
  <img src="https://img.shields.io/badge/EXPLORE%20FEATURES-0F172A?style=for-the-badge&logoColor=white&labelColor=1E293B" alt="Explore Features" height="44" />
</a>

<br /><br />

<sub>
  <b><a href="#about">About</a></b> &nbsp;&bull;&nbsp;
  <b><a href="#features">Features</a></b> &nbsp;&bull;&nbsp;
  <b><a href="#personalization--performance">Personalization</a></b> &nbsp;&bull;&nbsp;
  <b><a href="#privacy--offline">Privacy &amp; Offline</a></b> &nbsp;&bull;&nbsp;
  <b><a href="#shortcuts">Shortcuts</a></b> &nbsp;&bull;&nbsp;
  <b><a href="#setup--deploy">Setup &amp; Deploy</a></b>
</sub>

</div>

<br />

## About

**Atlas (אטלס)** is a calm, local-first reading and study workspace wrapped in an adaptive **liquid glass** interface. Read PDFs and Word documents side by side with reference sheets, annotate directly with a stylus or mouse, write structured notes in the built-in Docs Studio, and calculate with a floating **Casio fx-991ES PLUS**—all privately in your browser.

Built from day one for both **Hebrew (RTL)** and **English (LTR)**, Atlas stores your entire library, drawings, notes, themes, and preferences on your device—even completely offline.

<br />

## Features

<div align="center">
  <img src="./public/readme/features-bento.svg" alt="Atlas Liquid Glass Feature Bento" width="100%" />
</div>

<br />

| Area | What you get |
| :--- | :--- |
| **Document Reader** | PDF & Word (`.docx`) with continuous scroll, single-page, or two-page spread layouts, anchored zoom, search, rotation, reading ruler, focus mode, 8 paper themes, and PNG page export. |
| **Stylus & Freehand Ink** | Smooth drawing and highlighting with a built-in Liquid Glass color picker, pixel width control, `Ctrl+Z` undo, and full **Samsung S Pen** support (pressure ribbons, palm rejection, and barrel-button hold-to-erase). |
| **Docs Notes Studio** | Expandable fullscreen rich-text notes per book with templates, tables, interactive checklists, callout boxes, links, images, page citations, collapsible outline, find & replace, RTL/LTR toggle, live stats, and `.html` / `.md` / `.txt` export. |
| **Split References & Tiktek** | Pin `formulas.pdf`, `geometry.pdf`, any book from your library, or **Tiktek** right beside your document—each remembering its own scroll position and zoom level. |
| **Scientific Calculator** | Draggable, resizable **Casio fx-991ES PLUS** window with 8 modes (`COMP`, `CMPLX`, `STAT`, `BASE-N`, `EQN`, `MATRIX`, `TABLE`, `VECTOR`), keyboard input, history, and custom color casing. |
| **Table of Contents & Covers** | Native PDF outlines, custom chapter entries, `.txt` ToC import/export, and custom book cover images reflected across the library and Control Center. |

<br />

## Personalization & Performance

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Liquid Glass Controls</h3>
      <p>Tune <b>Glass Intensity</b> (<i>Clear</i>, <i>Subtle</i>, <i>Balanced</i>, <i>Frosted</i>), <b>Button Blur</b>, <b>Surface Opacity</b>, and <b>Button Dim</b> independently—right from the Control Center or Settings. Every control uses a built-in Liquid Glass color picker rather than the OS default.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Themes &amp; Custom Studio</h3>
      <p>Choose from <b>23 built-in themes</b> with matched surfaces and backgrounds, pick language-aware UI fonts (keeping PDF text untouched), customize toolbar buttons in the <b>Button Editor</b>, create custom themes, and upload or delete your own backgrounds and themes anytime.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Simple Mode &amp; Device Tuning</h3>
      <p>Toggle <b>Simple Mode</b> for a clean, zero-blur layout without visual clutter. Atlas also detects device memory (reporting <code>8GB+ RAM</code> where browsers cap values) to recommend the best default profile while keeping full manual control.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Cinema Splash Animations</h3>
      <p>Choose from multiple logo-centered opening animations—including starburst shine, horizon flare, prism sweep, spotlight, and kinetic typography—or adjust duration / disable the splash screen completely in Settings.</p>
    </td>
  </tr>
</table>

<br />

## Privacy & Offline

- **100% Local-First** — Books, highlights, ink strokes, Docs notes, progress, calculator state, themes, and uploaded assets live strictly in your browser's **IndexedDB**. Nothing is sent to a remote server.
- **Installable Offline PWA** — Prompt installation straight from Settings to use Atlas like a native desktop, tablet, or mobile app with offline access.
- **Full ZIP Backup & Restore** — Export your entire library (books, covers, tables of contents, notes, annotations, and settings) into a single `.zip` archive and restore or merge it anytime.
- **Direct Launch Flag** — Append `?autostart=1` to skip the splash screen and jump straight into your workspace.

<br />

## Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl` / `Cmd` + `Z` | Undo the last drawing stroke, highlight, or action |
| `Ctrl` / `Cmd` + `F` | Search inside the document or open Find & Replace in Docs Studio |
| `Ctrl` / `Cmd` + `K` | Open Quick Search across your library |
| `Esc` | Close active popover, inline bar, or exit Fullscreen Docs |

<br />

## Setup & Deploy

### Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### Build for production

```bash
npm run build
```

### Deploy to GitHub Pages

Atlas uses relative paths (`./`) and ships with `.github/workflows/deploy.yml`. Push to `main` or `master`, then enable **Settings &rarr; Pages &rarr; Source: GitHub Actions**.

### Repository assets

```text
public/
├── books/          # Bundled reference PDFs (formulas.pdf, geometry.pdf)
├── icons/          # App icon and preset SVG icons
├── readme/         # Liquid Glass SVG banners used in this README
└── wallpapers/     # Bundled backgrounds served inside the app
```

> **Note:** Only commit PDFs and images intended to be publicly accessible when hosting a public repository.

<br />

<div align="center">

<a href="https://itayschool.github.io/atlas/">
  <img src="./public/readme/footer-banner.svg" alt="Atlas · אטלס — Offline PWA, Zero Cloud, RTL & LTR" width="100%" />
</a>

</div>
