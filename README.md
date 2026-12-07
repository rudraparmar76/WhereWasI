<p align="center">
  <img src="public/icons/icon-128.png" alt="WhereWasI Logo" width="84" height="84" />
</p>

<h1 align="center">WhereWasI</h1>

<p align="center">
  <strong>A local-first memory layer for your browser — freeze any task with context, clear the clutter, and pick up right where you left off.</strong>
</p>

<p align="center">
  <a href="https://github.com/rudraparmar76/WhereWasI/releases/latest">
    <img src="https://img.shields.io/github/v/release/rudraparmar76/WhereWasI?style=for-the-badge&label=Download&color=blue" alt="Download" />
  </a>
  <a href="https://github.com/rudraparmar76/WhereWasI/releases">
    <img src="https://img.shields.io/github/downloads/rudraparmar76/WhereWasI/total?style=for-the-badge&color=success" alt="Downloads" />
  </a>
  <a href="https://github.com/rudraparmar76/WhereWasI/stargazers">
    <img src="https://img.shields.io/github/stars/rudraparmar76/WhereWasI?style=for-the-badge&color=yellow" alt="GitHub Stars" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-purple?style=for-the-badge" alt="MIT License" />
  </a>
</p>

<p align="center">
  <a href="#quick-start">Quick Start</a> •
  <a href="#features">Features</a> •
  <a href="#product-promo">Product Promo</a> •
  <a href="#production-build--chrome-web-store">Production Build</a> •
  <a href="PRIVACY.md">Privacy</a> •
  <a href="CONTRIBUTING.md">Contributing</a> •
  <a href="https://buymeacoffee.com/rudrraa76">Buy Me a Coffee</a>
</p>

<p align="center">
  <strong>
    Available on
    <a href="https://microsoftedge.microsoft.com/addons/detail/hpbkflghglgbmpfimdnnpfdebjobcebd">Microsoft Edge</a>
    •
    <a href="https://github.com/rudraparmar76/WhereWasI/releases/download/v0.7.0/wherewasi-0.7.0.zip">Chrome via manual installation</a>
  </strong>
</p>

---

## Why WhereWasI?

Chrome remembers URLs. **WhereWasI** remembers *why* you opened them and *what to do next*.

When switching between research, debugging, or planning, leaving 25 tabs open creates clutter and memory pressure, while bookmarks lose the story behind the session. WhereWasI captures your open tabs alongside a **"Where you left off"** note and **"Next action"** — completely locally in your browser profile.

---

## Features

- **Freeze & Resume Tasks**: Capture all eligible tabs in a window in seconds, optionally close them after saving, and reopen them later in exact order without duplicates.
- **Instant Local Context Suggestions**: Click **Suggest context** to draft a task name, summary, and next action locally from sanitized tab titles and domains — zero downloads, zero API keys, and zero network calls.
- **Calm Dashboard Grid**: Search across workspace names, notes, next actions, tab titles, and URLs; expand/collapse long cards; edit tabs inline; archive or delete.
- **Dedicated-Window Auto-Save**: Resuming in **New window · auto-save** keeps your workspace tabs synced as you browse, with **Pause auto-save** and **Undo tab removal**.
- **Side Panel & Next-Action Reminder**: Keep your task context beside your work in Chrome's native side panel, and get a clean reminder tab on resume when a next action is set.
- **Smart Read Later**: Save articles to a workspace and reopen them in a native cyan **Read later** tab group without polluting working tabs.
- **Opt-In Recent Drafts**: Optionally auto-track newly opened windows so you can recover forgotten sessions even if you didn't freeze them.
- **100% Local-First Privacy**: Stored in IndexedDB (`wherewasi`), excludes incognito and sensitive/excluded domains, and supports full JSON export and one-click deletion.

---

## Quick Start

### Prerequisites
- **Node.js 24+** and **npm**
- **Google Chrome** or **Chromium**

### Install & Build

```sh
git clone https://github.com/rudraparmar76/WhereWasI.git
cd WhereWasI
npm ci
npm run build
```

### Load in Chrome
1. Open `chrome://extensions`.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select the generated `dist/` folder.
4. Pin **WhereWasI** from the toolbar Extensions menu (or press **Alt+Shift+W**).

> When updating an unpacked build, replace the files in the same folder and click **Reload** on the extension card at `chrome://extensions` to preserve your extension ID and saved workspaces.

---

## Running Tests

```sh
# Fast browser-independent domain & protocol unit tests
npm run test:unit

# Full Playwright end-to-end extension suite (requires Chromium)
npx playwright install chromium
npm test
```

Playwright loads the production `dist/` extension into isolated Chrome profiles and tests real extension storage, tabs, windows, tab groups, side panel, and service worker recovery.

---

## Production Build & Chrome Web Store

1. Ensure tests and production build pass:
   ```sh
   npm ci
   npm run build
   npm run test:unit
   ```
2. Package the `dist/` directory (containing `manifest.json`, `icons/`, and bundled assets) into a `.zip` archive for the Chrome Web Store Developer Dashboard:
   ```sh
   # PowerShell (Windows)
   Compress-Archive -Path dist\* -DestinationPath wherewasi-0.7.0.zip -Force

   # bash / macOS / Linux
   cd dist && zip -r ../wherewasi-0.7.0.zip .
   ```
3. Reference [PRIVACY.md](PRIVACY.md) for Chrome Web Store privacy disclosures and permission justifications.

---

## Product Promo

<p align="center">
  <a href="https://www.youtube.com/watch?v=TYyZzh8YhnU">
    <img src="https://img.youtube.com/vi/TYyZzh8YhnU/hqdefault.jpg" alt="Watch the WhereWasI product demo on YouTube" width="640" />
  </a>
</p>

<p align="center">
  <a href="https://www.youtube.com/watch?v=TYyZzh8YhnU"><strong>▶ Watch the product demo on YouTube</strong></a>
</p>

---

## Support

If **WhereWasI** saves you time and keeps your browser calm, consider supporting development:

[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/rudrraa76)

---

## License

[MIT](LICENSE) © 2026 Rudra Parmar
