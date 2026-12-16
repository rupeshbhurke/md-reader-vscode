# MD Reader — VS Code Extension

A reading-focused, fully customizable Markdown viewer for Visual Studio Code. Unlike other Markdown preview extensions, MD Reader correctly handles **multiple independent document windows** — each Markdown file gets its own fully isolated reader panel with independent state.

## Getting started

1. Right-click a `.md` file (in the Explorer, an editor tab, or inside the editor) → **Open in MD Reader**. The file does **not** need to be open in an editor: right-click it in the Explorer, or run the command from the Command Palette and pick a file. Select several `.md` files in the Explorer to open them all at once.
2. Once a reader panel is focused, its title bar shows a small toolbar: **Find**, **Table of Contents**, **Settings**, **Refresh**, and a **?** (keyboard shortcuts) icon.
3. Press **`?`** anywhere in the panel, or click the **?** icon, to see every keyboard shortcut without leaving the reader.
4. `Ctrl+Shift+P` → type **MD Reader** to see every command this extension adds, including the two not in the toolbar (**Export as PDF...**, **Export as HTML...**).

That command-palette list and the in-panel `?` overlay are the two fastest ways to discover everything below — this README is the fuller reference.

## Features

- 📖 **Multi-document support** — Open as many Markdown files as you want; each gets its own independent reader panel. No shared state, no conflicts.
- 🎨 **4 themes** — Light, Dark, Sepia, and Auto (follows VS Code's color theme automatically), plus an adjustable amber **Eye Care** blue-light filter.
- 🖌️ **Custom themes** — create, save, export and import your own colour themes; they live in your user settings, so they survive extension updates. See [Custom Themes](#custom-themes).
- 🖊️ **Fully customizable typography** — Pick from curated font families (serif, sans-serif, monospace), any font size from 10px to 72px, and line height.
- 📐 **6 reading widths** — Narrow, Medium, Wide, Wider, Ultra, and Full (100% window width).
- 📊 **Large tables** — a floating horizontal scrollbar and a sticky header row, so wide and tall tables scroll without hunting for the table's own scrollbar.
- 📋 **Table of Contents** — Auto-generated floating overlay with active heading highlight as you scroll.
- 📊 **Reading progress bar + estimated reading time** — A thin progress bar tracks scroll position; a small corner badge shows "N min read · N,NNN words" (configurable words-per-minute).
- 🔍 **Find in document** — `Ctrl`/`Cmd`+`F` opens an in-panel find bar (VS Code's own Find doesn't reach webview content) with match count, case toggle, and Enter/Shift+Enter navigation.
- ⌨️ **Full reading-mode keyboard map** — see [Keyboard Shortcuts](#keyboard-shortcuts) below, or press `?` in the panel.
- 💻 **Syntax highlighting** — Code blocks with language labels and one-click copy-to-clipboard, in five palettes (`mdReader.codeTheme`); themes can carry their own syntax colours.
- 📈 **Mermaid diagrams** — ` ```mermaid ` fenced code blocks render as diagrams (lazy-loaded, so documents without one pay no cost).
- 🕸️ **Graphviz diagrams** — ` ```dot ` / ` ```graphviz ` blocks render as SVG that follows your theme, and appear in HTML export and PDF with no internet needed.
- 🧮 **Math (KaTeX)** — `$inline$` and `$$block$$` math, rendered server-side.
- 📝 **GFM footnotes** — `[^1]` reference / `[^1]: definition` syntax, with back-reference links.
- 🗂️ **YAML front matter** — a leading `---` block renders as a metadata card (title/author/date/tags/...), or can be hidden or shown as a raw code block (`mdReader.frontMatter`).
- ☑️ **Interactive task lists** — click a `- [ ]` checkbox in the reader to toggle it in the source file.
- 🔗 **Smart link navigation** — a relative `.md`/`.markdown` link opens in another reader panel; external links open in your browser; `#anchor` links scroll locally.
- 🔖 **Heading anchor links** — hover a heading for a "copy link" button (`file.md#heading-id`).
- 🖼️ **Image lightbox** — click any image for a full-screen, scroll-to-zoom preview.
- 📌 **Scroll position persistence** — a save-triggered refresh doesn't jerk the reader back to the top.
- 🔄 **Auto-refresh** — panels update automatically on save, *and* when the file changes outside VS Code's editor (another program, `git checkout`, a second VS Code window) — whether or not the file is open in an editor. Closing the Markdown editor tab does not close the reader.
- 🔗 **Scroll sync** — two-way synchronization between the editor and reader panel.
- 🖨️ **Export as PDF** — via a dedicated print stylesheet and VS Code's native print dialog.
- 📤 **Export as HTML** — a standalone, self-contained `.html` file (styles + local images inlined).
- 🎨 **Custom CSS** — point `mdReader.customCssPath` at your own stylesheet for personal overrides.
- ⚡ **Live config** — change any drawer setting and all open panels update instantly without reloading.

## Usage

| Action | How |
|---|---|
| Open reader (split view) | Right-click a `.md` file (open in an editor or not) → **Open in MD Reader** |
| Open in new column | `Ctrl+Shift+P` → **MD Reader: Open in MD Reader (New Column)** |
| Refresh current / all panels | `Ctrl+Shift+P` → **MD Reader: Refresh Reader** / **Refresh All Reader Panels** |
| Export as PDF | `Ctrl+Shift+P` → **MD Reader: Export as PDF...** (opens VS Code's print dialog — choose "Save as PDF") |
| Export as HTML | `Ctrl+Shift+P` → **MD Reader: Export as HTML...** (prompts for a save location) |
| Show keyboard shortcuts | Press `?` in the panel, or `Ctrl+Shift+P` → **MD Reader: Show Keyboard Shortcuts** |

## Toolbar

When a reader panel is focused, a toolbar appears in the panel's title bar:

| Icon | Button | Action |
|---|---|---|
| `$(search)` | Find | Open the in-panel find bar (`Ctrl`/`Cmd`+`F`) |
| `$(list-tree)` | Table of Contents | Toggle the floating TOC overlay |
| `$(gear)` | Settings | Open the settings drawer |
| `$(refresh)` | Refresh | Re-render the current panel |
| `$(question)` | Shortcuts | Open the keyboard-shortcuts help overlay |

The settings drawer covers the most-adjusted options live (theme, font, size, line height, reading width, eye care, scroll sync); everything else — including export, custom CSS, and front matter handling — is a VS Code setting (`Ctrl+,` → search `mdReader`) or a command-palette command, per the tables below.

## Keyboard Shortcuts

Press `?` inside any reader panel to see this list without leaving it.

| Key | Action |
|---|---|
| `Ctrl`/`Cmd` + `F` | Find in document |
| `Enter` / `Shift`+`Enter` | Next / previous match (while the find bar is open) |
| `j` / `k` | Scroll down / up |
| `Space` / `Shift`+`Space` | Page down / up |
| `g` / `G` | Jump to top / bottom of the document |
| `n` / `p` | Next / previous heading |
| `t` | Toggle table of contents |
| `s` | Toggle settings drawer |
| `Ctrl`/`Cmd` + `+` / `-` / `0` | Increase / decrease / reset font size |
| `Esc` | Close whichever panel is open (find > shortcuts help > settings > TOC > image lightbox) |
| `?` | Toggle this shortcuts help |

Single-key shortcuts (`j`, `k`, `t`, `s`, etc.) are disabled while focus is in the find box or a settings control, so typing there is unaffected.

## Custom Themes

Besides Auto, Light, Dark and Sepia you can create your own colour themes.

**Create one:** open the settings drawer (gear icon or `s`) → expand **Customize theme**. Pick a *Based on* theme, change any of the 24 colours (14 for the page, 10 for code syntax) with the colour pickers (the page updates live as you go), give it a name and press **Save**. Only the colours you change are stored; everything else follows the base theme. The ↺ button next to a colour returns it to the base. **Save as new** keeps the original and saves a copy. Your themes appear under **My themes** in the Theme dropdown.

**Export and import:** the **Export**, **Export all** and **Import…** buttons in the same panel (or the commands **MD Reader: Export Themes…** / **Import Themes…**) write and read `.json` theme files. Use them to back up your themes, move them to another machine, or share them. When an imported theme has the same id as one you already have, you choose once to **Replace**, **Keep both** or **Skip** for all of them.

### Starter themes

MD Reader ships 20 ready-made themes, grouped by category (**Starter — Light**, **Starter — Dark**, **Starter — Accessible**) in the Theme dropdown: Solarized Light/Dark, Nord, Dracula, Gruvbox Light/Dark, One Dark, Monokai, Tokyo Night, Catppuccin Latte/Mocha, Rosé Pine and Dawn, GitHub Light/Dark, Ayu Light, Night Owl, Paper, Forest and High Contrast. Text, link, code and syntax colours in every one meet WCAG AA contrast, and body text meets AAA. Each carries its own matching syntax colours, and the light ones have light code blocks.

Starter themes are plain theme files in the extension's [`themes/`](themes) folder, in exactly the same format Export writes and Import reads. They are read-only, but you can **tweak** one without copying it: pick a starter, change the colours you want and press **Save as new**. Only your changes are saved, and the theme keeps following the starter (its other colours, and its light/dark base). Exporting such a theme writes the full colours, so the file works anywhere. Or press **Add starter themes** (or run **MD Reader: Add Starter Themes to My Themes…**) to copy them all into **My themes**.

**Contribute a theme:** export one of your own, or write a `*.mdtheme.json` file (the format is documented in [docs/THEME-FORMAT.md](docs/THEME-FORMAT.md)), and open a pull request adding it to `themes/`. Set `"author"` to credit yourself.

The palettes are adapted from, and inspired by, these open-source colour schemes: [Solarized](https://ethanschoonover.com/solarized/) (Ethan Schoonover), [Nord](https://www.nordtheme.com/) (Arctic Ice Studio), [Dracula](https://draculatheme.com/) (Zeno Rocha), [Gruvbox](https://github.com/morhetz/gruvbox) (Pavel Pertsev), [One Dark](https://github.com/atom/one-dark-syntax) (Atom), Monokai (Wimer Hazenberg), [Tokyo Night](https://github.com/enkia/tokyo-night-vscode-theme) (enkia), [Catppuccin](https://catppuccin.com/), [Rosé Pine](https://rosepinetheme.com/), GitHub's Primer colours, [Ayu](https://github.com/ayu-theme/ayu-colors) and [Night Owl](https://github.com/sdras/night-owl-vscode-theme) (Sarah Drasner). Paper, Forest and High Contrast are original. The colour values here are adaptations tuned for reading, not exact copies.

### Your themes and updates

Custom themes are saved in your VS Code **user settings** (`mdReader.customThemes`), not inside the extension. That means:

- **Updating the extension keeps your themes.** This holds for Marketplace updates and for installing a newer `.vsix` over the old one.
- **Uninstalling leaves your themes in your settings**, so they are back if you reinstall. To remove them, run **MD Reader: Delete All Custom Themes…** *before* uninstalling (it offers to export a backup first), or delete the `mdReader.customThemes` entry from your settings.
- Themes follow your VS Code settings: they sync if you use Settings Sync, but are per-profile, and VS Code, VS Code Insiders and other editors each keep their own copy. Export your themes if you need the same ones elsewhere.

## Layouts

A **layout** controls the typography of headings and paragraphs — heading font, weight, size scale, spacing, the rule under titles, paragraph spacing and first-line indent — and is **independent of the colour theme**: any theme works with any layout. Choose one with **Layout** in the settings drawer (or `mdReader.layout`).

| Layout | Look |
|---|---|
| Standard | The default look |
| Compact | Tighter headings and paragraphs |
| Book | Serif headings, indented paragraphs, no rules |
| Editorial | Strong hierarchy with a heavy rule under the title |
| Magazine | Large, bold sans-serif headings |
| Academic | Serif headings, restrained scale, no rules |

Your body font, font size, line height and reading width stay your own settings in the drawer — a layout never overrides them. Layouts are plain files in the extension's [`layouts/`](layouts) folder; to contribute one, see [docs/THEME-FORMAT.md](docs/THEME-FORMAT.md).

## Font Families

The font family picker is grouped by type:

| Group | Fonts |
|---|---|
| **Serif** | Georgia, Palatino, Times New Roman, Garamond, Book Antiqua |
| **Sans-Serif** | Segoe UI, Inter, Arial, Verdana, Calibri |
| **Monospace** | JetBrains Mono, Cascadia Code, Courier New |

## Reading Widths

| Option | Width | Best for |
|---|---|---|
| Narrow | 640px | Focused distraction-free reading |
| Medium *(default)* | 760px | Balanced layout |
| Wide | 960px | Tables and wide code blocks |
| Wider | 1100px | Large monitors |
| Ultra | 1400px | Maximum fixed column |
| Full | 100% | Edge-to-edge, no side margins |

## Graphviz Diagrams

Use a fenced code block tagged `dot` (or `graphviz`):

````markdown
```dot
digraph { rankdir=LR; Draft -> Review -> Published; Review -> Draft [label="changes"]; }
```
````

Diagrams are drawn by a bundled Graphviz engine, so they need no internet connection and work in HTML and PDF export. Black and white in a diagram are mapped onto your theme, so it stays readable in dark themes; colours a diagram sets itself are kept. Links and embedded images in a diagram are removed. If the source doesn't parse, it is shown as text with the error underneath.

## Mermaid Diagrams

Use a fenced code block with the `mermaid` language tag:

````markdown
```mermaid
graph TD
  A[Start] --> B{Decision}
  B -->|Yes| C[Continue]
  B -->|No| D[Stop]
```
````

The diagram-rendering script only loads for documents that actually contain one, and matches your current theme (light/dark). If a diagram fails to parse, its raw source stays visible instead of a blank panel.

## Math

```markdown
Inline math: $E = mc^2$

Block math:

$$
\int_0^1 x\,dx = \frac{1}{2}
$$
```

Malformed formulas render as a visible error span rather than breaking the rest of the document.

## Front Matter

A leading YAML block:

```markdown
---
title: My Post
author: Jane Doe
tags:
  - markdown
  - vscode
---
```

is rendered as a metadata card by default. Change this with `mdReader.frontMatter`:

| Value | Behavior |
|---|---|
| `card` *(default)* | Metadata card above the content |
| `hide` | Stripped silently |
| `raw` | Shown as an ordinary, syntax-highlighted `yaml` code block |

Only simple scalars and lists are understood (no nested objects or multi-line strings); anything else falls back to being treated as ordinary document content.

## Configuration

All settings are under `mdReader.*` in VS Code Settings (`Ctrl+,`):

| Setting | Default | Description |
|---|---|---|
| `mdReader.theme` | `auto` | Color theme: `auto` / `light` / `dark` / `sepia`, or `custom:<id>` for one of your own, or `starter:<id>` for a bundled starter theme |
| `mdReader.customThemes` | `{}` | Your saved custom themes (normally edited from the settings drawer; see [Custom Themes](#custom-themes)) |
| `mdReader.layout` | `standard` | Typography of headings and paragraphs: `standard` / `compact` / `book` / `editorial` / `magazine` / `academic`. See [Layouts](#layouts) |
| `mdReader.fontFamily` | `Georgia, 'Times New Roman', serif` | Body font family |
| `mdReader.fontSize` | `17` | Base font size in px (10–72) |
| `mdReader.lineHeight` | `1.85` | Line spacing multiplier |
| `mdReader.readingWidth` | `medium` | Reading column width |
| `mdReader.codeTheme` | `github-dark` | Syntax palette for code blocks: `github-dark` / `github-light` / `monokai` / `atom-one-dark` / `vs2015`. A theme that sets its own syntax colours overrides it; a palette whose light/dark polarity doesn't match the code block falls back to the matching GitHub palette. |
| `mdReader.blueLightFilter` | `0` | Eye Care overlay opacity, 0–100 (0 = off) |
| `mdReader.autoRefresh` | `true` | Refresh panel on save, and when the file changes outside VS Code |
| `mdReader.scrollSync` | `false` | Two-way scroll sync with the editor |
| `mdReader.openBeside` | `true` | Open reader beside the editor (split view) |
| `mdReader.showReadingTime` | `true` | Show the reading-time / word-count badge |
| `mdReader.readingSpeed` | `230` | Words per minute used to estimate reading time |
| `mdReader.frontMatter` | `card` | How to handle a leading `---` YAML block: `card` / `hide` / `raw` |
| `mdReader.customCssPath` | *(empty)* | Absolute path to a CSS file loaded after the reader's own stylesheet, for personal overrides. Takes effect on the next panel open. |
| `mdReader.export.embedImages` | `true` | When exporting as HTML, base64-embed local images so the file is self-contained |

## Commands

Every command below is reachable via `Ctrl+Shift+P` under the **MD Reader** category:

| Command | Also available as |
|---|---|
| Open in MD Reader | Right-click a `.md` file; from the Command Palette it uses the active Markdown editor, or asks you to pick a file |
| Open in MD Reader (New Column) | — |
| Toggle Table of Contents | Toolbar `$(list-tree)`, `t` |
| MD Reader Settings | Toolbar `$(gear)`, `s` |
| Refresh Reader | Toolbar `$(refresh)` |
| Refresh All Reader Panels | — |
| Find in MD Reader | Toolbar `$(search)`, `Ctrl`/`Cmd`+`F` |
| Export as PDF... | — |
| Export as HTML... | — |
| Show Keyboard Shortcuts | Toolbar `$(question)`, `?` |
| Export Themes... | Drawer → Customize theme → **Export all** |
| Import Themes... | Drawer → Customize theme → **Import…** |
| Add Starter Themes to My Themes... | Drawer → Customize theme → **Add starter themes** |
| Delete All Custom Themes... | — (run before uninstalling to clear your themes) |

## Context Menus

Right-clicking a `.md` file in the **Explorer** or **editor tab** also shows **Open in MD Reader**. Selecting several files in the Explorer opens one reader panel per file.

## Windows App

The project also includes a standalone companion desktop application for Windows located in the [windows-app](windows-app) directory. Built with Electron and Vite, it brings the Markdown previewing experience to your desktop with native OS integration. It's a separate app with its own feature set — not a wrapper around this extension — see [windows-app/](windows-app) for its own docs.

### Development Setup

To build and run the Windows app locally, ensure you have **Node.js** installed:

1. **Install Dependencies**:
   ```bash
   cd windows-app
   npm install
   ```

2. **Run in Dev Mode**:
   Starts the Electron app connected to the Vite development server.
   ```bash
   npm run dev
   ```

3. **Build the App**:
   Compile the app and package it into a Windows executable installer using `electron-builder`.
   ```bash
   npm run build
   ```

## License

MIT — See [LICENSE](LICENSE) for details.

## Contributing

Contributions are welcome! This project is open source under the MIT License.

```bash
npm ci                # install
npm run build         # copy vendor assets + bundle the extension
npm run compile       # type-check
npm test              # run the test suite
```

Press **F5** in VS Code to launch an Extension Development Host. Every pull request runs the same checks in CI on Linux and Windows, and attaches the built `.vsix` so you can install it. To add a **theme**, drop a `*.mdtheme.json` file into [`themes/`](themes) (the tests check its colours and contrast). Releases are described in [docs/RELEASING.md](docs/RELEASING.md).
