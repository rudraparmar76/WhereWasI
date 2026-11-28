# WhereWasI Privacy Policy

**Effective Date:** November 28, 2026

WhereWasI is a **100% local-first** Chrome extension. Your browsing tasks, saved tabs, notes, and reading links belong solely to you and never leave your browser profile.

## Data Storage
- All workspaces, saved tab metadata (`title`, `url`, `position`, timestamps), reading links, drafts, and domain exclusions are stored locally in your browser's **IndexedDB** (`wherewasi`) and temporary **Chrome session storage**.
- WhereWasI operates **zero backend servers**, **zero analytics**, and **zero third-party tracking**.

## What WhereWasI Never Accesses
- Page body content, passwords, cookies, authentication tokens, or live form inputs.
- Incognito / private browsing windows (`incognito: "not_allowed"` in `manifest.json`).
- Browser history outside explicitly frozen, auto-saved, or opted-in draft windows.
- Excluded domains configured in **Settings**, plus URLs with inline credentials or recognized authentication parameters.

## On-Device AI ("Suggest context")
- When you click **Suggest context**, WhereWasI only inspects sanitized tab titles and hostnames (never query strings or page content).
- If Chrome's built-in on-device `LanguageModel` is available, summarization runs locally on your device. Otherwise, it falls back to deterministic local domain grouping. No data is sent over the network.

## Your Controls
- **Export JSON**: Download all local data anytime from **Settings → Export JSON**.
- **Delete Data**: Delete individual workspaces, drafts, reading links, or wipe everything via **Settings → Delete all data**.

