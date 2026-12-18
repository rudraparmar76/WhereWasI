# WhereWasI Privacy Policy

**Effective Date:** November 28, 2026

WhereWasI is a **100% local-first** Chrome extension. Your browsing tasks, saved tabs, notes, and reading links belong solely to you and never leave your browser profile.

## Data Storage
- Smart Freeze suggests groups locally from eligible page titles, hostnames and repository paths. The workspace records which saved tab you last viewed.
- Workspace Rewind is enabled by default in auto-saving workspaces. It keeps the title, URL and removal time of up to 20 recently closed or replaced pages per workspace. Rewind is included in JSON exports. You can clear each list, exclude a domain to remove its entries, or turn off Rewind in Settings to clear all lists. Deleting a workspace deletes its Rewind list.
- All workspaces, saved tab metadata (`title`, `url`, `position`, timestamps), reading links, drafts, and domain exclusions are stored locally in your browser's **IndexedDB** (`wherewasi`) and temporary **Chrome session storage**.
- WhereWasI operates **zero backend servers**, **zero analytics**, and **zero third-party tracking**.

## What WhereWasI Never Accesses
- Page body content, passwords, cookies, authentication tokens, or live form inputs.
- Incognito / private browsing windows (`incognito: "not_allowed"` in `manifest.json`).
- Browser history outside explicitly frozen, auto-saved, or opted-in draft windows.
- Excluded domains configured in **Settings**, plus URLs with inline credentials or recognized authentication parameters.

## Local Context Suggestions ("Suggest context")
- When you click **Suggest context**, WhereWasI only inspects sanitized tab titles and hostnames (never query strings or page content).
- Summarization runs synchronously in-memory in your browser with zero external downloads and zero network calls.

## Your Controls
- **Export JSON**: Download all local data anytime from **Settings → Export JSON**.
- **Delete Data**: Delete individual workspaces, drafts, reading links, or wipe everything via **Settings → Delete all data**.

