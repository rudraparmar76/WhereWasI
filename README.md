<p align="center">
  <img src="public/icons/icon-128.png" alt="WhereWasI Logo" width="84" height="84" />
</p>

<h1 align="center">WhereWasI</h1>

<p align="center">
  <strong>A local-first memory layer for your browser — freeze any task with context, clear the clutter, and pick up right where you left off.</strong>
</p>

<p align="center">
  <a href="https://github.com/rudraparmar76/WhereWasI/raw/refs/heads/main/wherewasi-0.11.0.zip">
    <img src="https://img.shields.io/badge/Download-v0.11.0-blue?style=for-the-badge" alt="Download WhereWasI 0.11.0" />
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
    <a href="https://github.com/rudraparmar76/WhereWasI/raw/refs/heads/main/wherewasi-0.11.0.zip">Chrome via manual installation</a>
  </strong>
</p>

---

## Why WhereWasI?

Chrome remembers URLs. **WhereWasI** remembers *why* you opened them and *what to do next*.

When switching between research, debugging, or planning, leaving 25 tabs open creates clutter and memory pressure, while bookmarks lose the story behind the session. WhereWasI captures your open tabs alongside a **"Where you left off"** note and **"Next action"** — completely locally in your browser profile.

---

## Features

- **Contextual Highlights** keep selected passages and notes with a workspace. Search for a quote or note and jump back to its source.
- **Intelligent Session Recap** shows where you stopped, your latest highlight, unread references and the next step. It runs locally without an account or AI service.

- **Deep Resume** remembers your reading position, YouTube timestamp and playback speed on sites you approve. See progress in **View tabs**, the side panel, **Rewind** and **Read later**.

- **Smart Freeze** groups related pages by shared title words, site, or repository. Pick a group and adjust its pages before saving. Duplicate URLs count once.
- **Last viewed** takes you back to the last working tab while keeping your original tab order. If you set a next action, choose **Continue to task** to jump there.
- **Workspace Rewind** remembers up to 20 pages you closed or navigated away from in each auto-saving workspace. Look below **View tabs** on the dashboard or **Saved tabs** in the side panel. **Rewind · 0** means the list is empty. Choose **Restore** to reopen a page in the active workspace or add it to the next resume. If the section is missing, check **Settings → Workspace Rewind → Remember recently closed pages**.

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

For Chrome or Brave, [download the extension ZIP](https://github.com/rudraparmar76/WhereWasI/raw/refs/heads/main/wherewasi-0.11.0.zip) and extract it. Open the browser’s Extensions page, enable **Developer mode**, and choose **Load unpacked**. Select the folder containing `manifest.json`.

### Smart Onboarding

The welcome tab opens once on a fresh install. Choose **Enable Deep Resume on all sites** or **Choose specific websites** and approve the browser prompt. You can add more than one website or use the YouTube shortcut. Progress stays on this device.

**Maybe later** takes you straight to the dashboard. If you skip setup or close the welcome tab, the next dashboard visit offers a small reminder. Choose **Dismiss** to hide it. Declining the browser prompt also silences the reminder. Freeze and Resume work without access.

Upgrading keeps your existing library and site choices. If you haven't enabled Deep Resume, look for the suggestion under **All workspaces**. You can always manage access in **Settings → Deep Resume**.

### Try Deep Resume

1. Enable Deep Resume on the welcome page or in **Dashboard → Settings → Deep Resume**. Access starts off.
2. Scroll through an approved article or pause a regular YouTube video. Freeze the workspace, close its saved tabs, then choose **Resume**. Videos resume paused by default. The browser may limit optional autoplay.
3. Expand **View tabs** to see progress. While you work in an auto-saving window, positions update after scrolling, on tab switches, when playback pauses and about every five seconds during playback. Rewind and Read later carry the saved position with the page.

Scroll restoration tracks the main document. A page that changes size may return to the same fraction of its scroll range. Infinite feeds, nested scroll panes, live streams, ads and restricted pages can limit restoration. A sudden shutdown can lose the most recent changes.

### Try highlights and recaps in the 0.11.0 build

1. Allow a site under **Settings → Deep Resume**. Resume a workspace, select a sentence on a saved page and click **Highlight selection** in the popup or side panel. Review the excerpt, add an optional note and click **Save highlight**.
2. Hover over the marked text to see its note. Expand **Highlights** on the dashboard or side panel to jump, edit or remove. Each workspace can keep 100 highlights of up to 2,000 characters each, with notes of up to 1,000 characters.
3. Close the workspace window and resume it again. **Session recap** opens for a saved next action, any highlights or a break of at least 24 hours. For quick returns you can always expand **Session recap** on the dashboard card or in the side panel. Suggestions appear only if you left the next action empty.
4. **Continue to task** returns to your working tab. **Jump to passage** goes directly to a highlight. The URL must match. If the words changed or became ambiguous, the saved excerpt and note remain available.

Highlights work in the main document of approved HTML pages. Embedded documents, browser PDFs and editable fields are unsupported. Revoking site access keeps notes locally. Excluding a domain deletes its highlights.

### Prerequisites for building from source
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
   Compress-Archive -Path dist\* -DestinationPath wherewasi-0.11.0.zip -Force

   # bash / macOS / Linux
   cd dist && zip -r ../wherewasi-0.11.0.zip .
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
  · <a href="https://github.com/rudraparmar76/WhereWasI/raw/refs/heads/main/marketing/WhereWasI-Promo.mp4">Download the original MP4</a>
</p>

---

## Support

If **WhereWasI** saves you time and keeps your browser calm, consider supporting development:

[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/rudrraa76)

---

## License

[MIT](LICENSE) © 2026 Rudra Parmar
