# WhereWasI

WhereWasI is a local-first Chrome extension for pausing and resuming browser tasks. Freeze the tabs in a window with a context note and a next action. Use the library to search or edit a workspace, then resume it in the current window or a new one.

## Install the extension

Use Node.js 24 and npm. From the repository root, run:

```sh
npm ci
npm run build
```

Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the generated `dist` folder. Pin WhereWasI from Chrome's extensions menu. If using the unpacked release, select the folder containing its manifest directly.

## Use

- Open the toolbar popup or use **Alt+Shift+W**. Chrome lets you reassign the shortcut at `chrome://extensions/shortcuts`.
- Write the task name yourself, enter a context note or next action to suggest a name from its first sentence, or click **Suggest context** to draft a name, note, and next action on-device from your open tab titles and domains (using Chrome's built-in AI when available, with a local metadata fallback and zero network calls). You can also explicitly choose the current page title in the toolbar popup. A typed name stays as entered. If you select tab closure, Freeze first shows the saved workspace and waits for **Close saved tabs** or **Keep tabs open**. Resume the saved workspace to reopen them.
- After resuming a workspace, open the toolbar popup in its window to see its name and saved next action. A tracked window shows **Auto-saving**. A manual or paused window shows **Last resumed here**. Open **Dashboard** to resume another workspace, or **Settings** to change the toolbar shortcut.
- Open the dashboard to edit names, notes, next actions and saved URLs, archive workspaces, or search by remembered text.
- **Save this link for later** preselects the workspace resumed in this window. Saving to a workspace moves that URL to its **Read later** section. Open copies stay in the browser, and auto-save skips them. Choose **Unassigned** to bookmark the page independently.
- Select **Open on next resume** when saving or in the reading list to open the link once in a background tab. Resume reuses a matching tab in the destination window. Restored reading tabs appear in a cyan **Read later** group. Pinned or previously grouped tabs keep their place. Open the extension on an article or go to the reading list and choose **Mark done** to remove its entry and leave the tab open. **Mark read** keeps the entry. Bookmarks saved before 0.5.0 retain their original behavior until you move them or enable the one-time option.
- Select a resume destination above the cards. In the current window, matching URLs are reused. New windows preserve saved order and skip repeated URLs. When a next action is saved, Resume opens a temporary reminder tab in that window. **Continue to task** dismisses it and focuses the first restored page. An empty next action skips the reminder.
- Choose **Open side panel** from the popup for the current window's task context.
- Settings includes domain exclusions, JSON export and deletion. Removing a workspace keeps associated reading links as unassigned items.

When updating an existing unpacked installation, replace the files in the same extension folder and click **Reload** on its card at `chrome://extensions`. Keeping the folder and Chrome profile preserves the extension identity and saved workspaces.

## Active, Frozen and Archived

**Active** means a dedicated workspace window is open and WhereWasI is saving eligible tab changes. Resume with **New window · auto-save** to start. Opening another tab, navigating, or moving tabs updates the saved list. Each distinct URL has one entry. Close one copy of a duplicate and the other copy keeps its place in the workspace. Closing the final copy while the window remains open removes it. **Undo tab removal** can reopen the most recently removed eligible URL in the active window.

**Frozen** means the task is saved for later. Close the whole workspace window or choose **Pause auto-save** to keep its last saved list. Use **Go to window** to return to a live workspace. **Current window · manual** opens the pages without collecting unrelated tabs. Old Active labels from before 0.3.0 become Frozen on upgrade. Resume the desired task in a new window to begin tracking it.

**Finish workspace** archives a completed task. Use **Delete** to permanently remove it. A browser restart ends auto-saving sessions and retains their last saved lists.

## Recover a task you forgot to freeze

In **Settings**, turn on **Keep drafts of new windows**. It starts off. Only regular windows opened after enabling it qualify. A **D** on the extension icon marks a draft window. The toolbar popup shows **Draft saving is on** and **Pause for this window**.

Open three research pages in a new window, then close the whole window. Return to **Dashboard → Recent drafts** for the dated entry, count, titles and URLs. Choose **Resume draft**, or **Save as workspace** to select the pages, name the task and add an optional next action. Saving creates one Frozen workspace and removes the draft. Discard removes the draft and stops tracking that window. Named workspace windows have their own auto-save and never produce a second draft.

Drafts save eligible URLs in order, once per window. Closing one duplicate keeps the page if another copy remains. Closing its last copy removes the page if the window stays open. Closing the whole window preserves its last saved list. Incognito, restricted pages and excluded domains are skipped.

Drafts stay in the Chrome profile. After seven days without an edit or resume they expire; Chrome's alarms API handles cleanup, and the worker also prunes at startup. Turning off the setting stops capture in all draft windows and keeps saved drafts. **Erase existing drafts** removes them. JSON export and **Delete all data** include drafts.

## Data and recovery

Workspace records, tab metadata, reading links and exclusions live in IndexedDB. A transaction commits each workspace and its tabs together before the service worker can close captured tabs. A temporary session mapping links each browser window to its resumed workspace. Exported JSON contains private browsing metadata and notes.

Only HTTP and HTTPS pages qualify. Chrome internal pages, incognito, excluded domains and URLs with embedded credentials or recognized authentication parameters are skipped. Exclusions apply to subsequent captures and restores. Page bodies, cookies, and form fields are never accessed. URLs and titles can themselves contain private information. Tab events update only explicitly tracked workspace windows. The extension has no backend, analytics, browser-history listener or content scripts.

Resume recreates URLs. Page availability, authentication, live forms, media position and unsaved work depend on the site and browser.

## Run product tests

```sh
npm ci
npm run build
npx playwright install chromium
npm test
```

Playwright loads the production extension into a disposable Chrome for Testing profile. It routes fixture pages locally and uses real extension storage, tabs, windows and service worker APIs. The tests exercise all three delivery phases and relaunch the browser with the same profile to verify recovery.


## Architecture

See the [local services and function guide](docs/ARCHITECTURE.md) for the source layout, command flow, and responsibilities of each production function.
