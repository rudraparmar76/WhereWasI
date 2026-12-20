# WhereWasI Privacy Policy

**Applies to version 0.11.0**

WhereWasI is a **100% local-first** Chrome extension. Your browsing tasks, saved tabs, notes, and reading links belong solely to you and never leave your browser profile.

## Data Storage
- Smart Freeze suggests groups locally from eligible page titles, hostnames and repository paths. The workspace records which saved tab you last viewed.
- Workspace Rewind is enabled by default in auto-saving workspaces. It keeps the title, URL and removal time of up to 20 recently closed or replaced pages per workspace. Rewind is included in JSON exports. You can clear each list, exclude a domain to remove its entries, or turn off Rewind in Settings to clear all lists. Deleting a workspace deletes its Rewind list.
- All workspaces, saved tab metadata (`title`, `url`, `position`, timestamps), reading links, drafts, and domain exclusions are stored locally in your browser's **IndexedDB** (`wherewasi`) and temporary **Chrome session storage**.
- WhereWasI operates **zero backend servers**, **zero analytics**, and **zero third-party tracking**.

## Deep Resume

The first-install welcome page offers optional site access. Closing it or choosing **Maybe later** leaves access off. A local browser storage flag records that setup has run, so upgrades and restarts skip it. The dashboard reminder preference is stored with your other local settings. You can change site access anytime in **Settings → Deep Resume**.

Deep Resume is off until you grant website access. You can approve an individual website, YouTube, or all HTTP and HTTPS sites. The extension uses the browser's scripting API on eligible pages you save or resume and in auto-saving workspace windows. It measures the main document's scroll offsets and scrollable dimensions. On YouTube watch pages it checks the player state and records playback time, duration and optionally speed.

These measurements and their save time are stored locally with the corresponding tab or reading link. They can follow the page into Rewind and are included in a JSON export. Revoking access stops future capture and restoration for that site. **Clear saved progress** removes existing checkpoints. Adding a domain exclusion removes its checkpoints. **Delete all data** also revokes optional website access.

## Contextual Highlights and Session Recap

On an approved site, **Highlight selection** reads your selection in the main document. Saving records the selected passage, optional note, title, URL, timestamps, character offset, match count and two short numeric fingerprints of nearby text. WhereWasI examines page text locally to find the passage again. It does not store surrounding text. Editable fields are skipped. Avoid selecting sensitive material.

Saved highlights are part of your workspace and JSON export. Matching passages are marked on the page and hovering can display the note. A site can detect which ranges are marked. Revoking access stops on-page display and capture but keeps your excerpts. Remove a highlight, exclude its domain, delete its workspace or delete all data to erase it. Closing a tab or clearing saved progress does not erase notes.

Session recaps are generated locally from saved workspace information, last activity time, titles, positions, notes, highlights and reading links. There is no separate recap history or external AI service.

## What WhereWasI Never Collects
- Cookies, live form inputs or unselected article text in the saved library.
- Incognito / private browsing windows (`incognito: "not_allowed"` in `manifest.json`).
- Browser history outside explicitly frozen, auto-saved, or opted-in draft windows.
- Excluded domains configured in **Settings**, plus URLs with inline credentials or recognized authentication parameters.

## Local Context Suggestions ("Suggest context")
- When you click **Suggest context**, WhereWasI only inspects sanitized tab titles and hostnames (never query strings or page content).
- Summarization runs synchronously in-memory in your browser with zero external downloads and zero network calls.

## Your Controls
- **Export JSON**: Download all local data anytime from **Settings → Export JSON**.
- **Delete Data**: Delete individual workspaces, drafts, reading links, or wipe everything via **Settings → Delete all data**.

