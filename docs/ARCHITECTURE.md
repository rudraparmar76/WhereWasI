# WhereWasI architecture and function guide

WhereWasI 0.7.0 ships as one Manifest V3 extension. Each service is an ordinary local TypeScript module with a defined responsibility. Chrome runs the popup, dashboard, side panel, reminder, and service worker in separate execution contexts. They share the extension's origin and the same IndexedDB database. All five contexts are released together.

## System architecture

```mermaid
flowchart TD
  subgraph UI["Extension UI Contexts (React + TypeScript)"]
    Popup["Popup (popup.html)"]
    Dashboard["Dashboard (dashboard.html)"]
    Panel["Side Panel (panel.html)"]
    Reminder["Reminder Tab (reminder.html)"]
  end

  subgraph Core["Shared Local Modules"]
    Services["Local Services (src/services/)"]
    Domain["Pure Domain Rules (src/domain/)"]
    Messaging["Typed Messaging Client (src/messaging/)"]
    AI["On-Device Suggest Context (LanguageModel + Local Fallback)"]
  end

  Worker["MV3 Service Worker (src/background/worker.ts)"]
  Chrome["Chrome APIs (tabs, windows, tabGroups, sidePanel, alarms, storage.session)"]
  DB[("IndexedDB (Dexie: wherewasi)")]

  UI --> Services
  UI --> Messaging
  UI --> AI
  Services --> Domain
  Services --> DB
  Messaging --> Worker
  Worker --> Services
  Worker --> Chrome
  Services --> Chrome
```

## Freeze & resume sequence

```mermaid
sequenceDiagram
  actor User
  participant UI as Popup / Dashboard
  participant Worker as MV3 Service Worker
  participant DB as IndexedDB (wherewasi)
  participant Chrome as Chrome Tabs & Windows

  User->>UI: Click "Freeze workspace"
  UI->>Worker: requestFreeze(windowId, fields, close)
  Worker->>Chrome: Query eligible tabs (skip incognito/excluded/credentials)
  Worker->>DB: Atomically insert Workspace + SavedTabs
  Worker-->>UI: Return receipt + closure candidates
  opt User confirms closing tabs
    UI->>Worker: requestTabClosure(workspaceId, candidates)
    Worker->>Chrome: Close verified candidate tabs
  end

  User->>UI: Click "Resume"
  UI->>Worker: requestResume(workspaceId, destination)
  Worker->>DB: Load Workspace, SavedTabs, ReadLater & Exclusions
  Worker->>Chrome: Reopen missing tabs in order + cyan Read later group
  opt Next action is set
    Worker->>Chrome: Open Reminder tab with Next Action
  end
  Worker->>DB: Update status & lastResumedAt
  Worker-->>UI: Return Opened / Reused / Skipped / Failed counts
```

## Workspace lifecycle

```mermaid
stateDiagram-v2
  [*] --> Frozen: Freeze window / Convert draft
  Frozen --> Active: Resume in New window (auto-save)
  Active --> Frozen: Close window / Pause auto-save / Browser restart
  Frozen --> Archived: Archive
  Active --> Archived: Finish workspace
  Archived --> Frozen: Unarchive
```

The UI calls services directly for durable library edits. The worker runs freeze, confirmed closure, and resume so those operations can continue when the popup loses focus. Service modules can share a database transaction where two records must change together. For example, deleting a workspace also deletes its saved tabs and unassigns its reading links.

## Directory ownership

| Directory | Responsibility |
| --- | --- |
| `src/entries/` | Four small React entry points mount one page each and load the stylesheet. The HTML entry URLs are stable. |
| `src/pages/` | Compose the dashboard, toolbar popup, side panel and reminder. Each file owns one surface. |
| `src/features/` | User-facing components for capture, resume, workspaces, reading and settings. |
| `src/services/` | Capture, restore, workspace editing, reading, settings, library queries and user-data operations. |
| `src/domain/` | Record types and pure naming, search and URL eligibility rules. These can be tested without Chrome. |
| `src/storage/` | The `database.ts` module opens the Dexie database and declares its tables and indexes. |
| `src/browser/` | Chrome-specific operations for tab restoration, dashboard navigation, and reminder presentation. |
| `src/messaging/` | Typed request and response contracts, runtime validation and client calls. |
| `src/background/` | One Manifest V3 service worker authenticates message origins and routes commands. |
| `src/shared/` | Shared React hooks, formatting and branding. |
| `tests/` | Pure rule tests, real Chrome workflows, native surfaces, recovery, storage failures and an in-place release upgrade. |

## Services and browser operations

| Module | Function | Responsibility |
| --- | --- | --- |
| capture | `capture` | Check tab permission, query one window, and return ordered eligible tabs, skipped tabs and the active tab. |
| capture | `freeze` | Validate the name, take a fresh snapshot, and atomically insert a workspace and its saved tabs. Return a receipt with closure candidates only when requested. |
| capture | `closeSavedTabs` | Recheck each candidate's ID, URL, window, eligibility and membership in the saved workspace before closing it. Return the count closed. |
| resume | `resume` | Load the task, apply current exclusions, deduplicate URLs, coordinate browser restoration, record the resume time and window context, and return the outcome. |
| browser/restoreTabs | `restoreTabs` | Choose or create the destination, reuse matching tabs, create missing tabs in saved order, and count successful, reused and failed operations. |
| browser/reminder | `showReminder` | Open or reuse the temporary reminder tab in the destination window and report whether Chrome displayed it. |
| browser/navigation | `openDashboard` | Open the library using the extension's dashboard URL. |
| workspaces | `getWorkspace` | Fetch one task by its durable ID. |
| workspaces | `updateWorkspace` | Validate and trim editable fields, then save the name, context, next action and modification time. |
| workspaces | `setArchived` | Set the task to archived, or return it to frozen on unarchive. |
| workspaces | `appendSavedTab` | Check the workspace and current exclusions, append the URL after its last stored position, and update the modification time in one transaction. |
| workspaces | `removeSavedTab` | Verify ownership of the saved tab, delete it, and update the parent task in one transaction. |
| workspaces | `deleteWorkspace` | Delete the workspace and its captured tabs, and keep associated reading items as unassigned links. |
| reading | `saveLater` | Validate the active tab and store one reading entry per workspace and URL. A workspace assignment moves the URL out of its working list in the same transaction. |
| reading | `assignReadingLink` | Move or unassign a reading entry and clear the previous one-time request. |
| reading | `setOpenOnNextResume` | Queue or cancel a one-time background open for a workspace reading entry. |
| reading | `setReadStatus` | Write the read or unread state chosen by the user. |
| autosave | `finishReading` | Delete one reading item by ID. |
| settings | `preferences` | Read the saved domain exclusions, using an empty list on first use. |
| settings | `addExclusion` | Normalize and validate a hostname, then merge it into the stored list in a transaction. |
| settings | `removeExclusion` | Remove one hostname from the latest stored exclusion list. |
| library | `readLibrary` | Return a consistent snapshot of workspaces, tabs, reading links and exclusions for the React views. |
| data | `exportData` | Read the four stores in one transaction and return the versioned JSON export object. |
| data | `clearData` | Clear the durable stores transactionally and clear Chrome's temporary window mappings. |

## Domain rules and worker commands

| Function | Responsibility |
| --- | --- |
| `suggestWorkspaceName` | Derive a candidate title of up to 160 characters from the first sentence of the note or next action. The form gives a typed name precedence. |
| `allowedUrl` | Parse and validate an HTTP(S) URL against inline credentials, recognized sensitive parameters and excluded domains. |
| `tabAllowed` | Apply the URL rule to a Chrome tab and reject incognito tabs. |
| `filterLibrary` | Filter workspaces by section and search tokens, including saved tab titles and URLs. Filter reading links by their title and URL. |
| `matches` inside `filterLibrary` | Require each query token to match at least one searchable field, ignoring case. |
| `isRecord` | Narrow unknown message input to a non-null object before reading its properties. |
| `isRequest` | Check the command discriminator and validate the fields required for that operation. |
| `command` | Send a request with Chrome messaging, return the result typed for that command, and propagate reported errors. |
| `requestFreeze` | Send a freeze command with the window, task fields and tab-closure preference. |
| `requestTabClosure` | Send a separate command with the confirmed workspace and candidate tabs. |
| `requestResume` | Send the workspace ID and optional destination window to the worker. |
| Worker message listener | Accept messages from the extension's pages, reject malformed requests, dispatch valid ones and return their asynchronous responses. |
| `dispatch` | Route each validated command to its service. Serialize resume operations for the same workspace using a Web Lock. |

## UI functions

| Function | Responsibility |
| --- | --- |
| `Popup` | Resolve the workspace for the popup window. Show its name, optional next action and live tracking controls, or offer task capture when the window has no workspace. |
| `Dashboard` | Own navigation, search input and creation state. Render the filtered workspace cards, reading list or settings. |
| `Panel` | Show task context beside the current window and allow another workspace to be selected. Its `change` listener observes the session mapping for this window and is removed when the panel unmounts. |
| `Reminder` | Load the selected workspace and show its context and next action. Its `proceed` handler activates the saved target tab if available in the same window, then closes the temporary reminder. |
| `FreezeForm` | Preview the window snapshot and manage the editable name, note, next action, close option and saved receipt. |
| `submit` inside `FreezeForm` | Send the freeze request. Either display the close confirmation or notify the parent that the workspace was saved. |
| `done` inside `FreezeForm` | Clear the confirmation receipt and notify the parent after the user chooses to close or keep tabs. |
| `Destination` | Render the current-window/new-window selector. |
| `reopen` | Translate the selected destination into a worker request and format the returned counts for the user. |
| `suggestContext` (`services/suggestContext.ts`) | Generate optional on-device task name, description, and next-action suggestions from sanitized tab titles and hostnames using Chrome's built-in `LanguageModel` when available, falling back to `suggestContextLocally` in `domain/suggest.ts`. |
| `WorkspaceCard` | Show one task in a uniform-height collapsible grid card (clamping long titles, notes, and next actions with an icon toggle while keeping operations buttons, next action, `View tabs`, and `Read later` visible), and coordinate resume, editing, archiving and delete confirmation. |
| `WorkspaceEditor` | Manage editable form values and invoke workspace update, tab append and tab removal services. |
| `Context` | Render the saved note and next action when present. Shared by cards and the panel. |
| `LaterForm` | Read the active page for the form and submit it with the selected workspace to the reading service. |
| `Assignment` | Render the workspace selector, including an unassigned option, and report selection changes. |
| `LaterRow` | Render a saved link with controls for association, read state and deletion. |
| `Settings` | Present controls for domain exclusions, JSON download and confirmed deletion of local data. |
| `useLibrary` | Subscribe to the live library query, update React state and unsubscribe on unmount. |
| `useAction` | Provide a busy flag and visible success/error feedback. Its `act` function runs the supplied operation and restores the idle state when it completes. |
| `Brand` | Render the shared WhereWasI wordmark. |
| `date` | Format a stored timestamp using the user's locale. |
| `errorText` | Convert an error or other thrown value into displayable text. |

## Dedicated-window auto-save

The worker installs the tab and window listeners in `services/autosave.ts`. Only a dedicated new-window resume begins tracking. The window-to-workspace binding and optional undo URL live in Chrome session storage. IndexedDB stores the actual saved tab list. A serialized queue orders snapshots, pause commands and window-close cleanup. Events from an unrelated window do not trigger a tab query. A window-closing event disables pending snapshots and leaves the last committed list intact.

| Function | Responsibility |
| --- | --- |
| `installTracking`, `initialize` | Register the MV3 listeners, restore live bindings after worker suspension, and freeze orphaned Active records. |
| `ordered` | Sequence browser events and explicit commands so stale snapshots cannot overwrite later changes. |
| `sessionForWindow`, `sessionForWorkspace` | Locate a binding by its browser window or saved task. |
| `startTracking`, `stopTracking`, `setFrozen` | Manage bindings and update the visible workspace status. |
| `synchronize` | Reconcile ordered, eligible unique URLs from one tracked window in one database transaction. |
| `freezeSession` | Save the latest snapshot and stop tracking while leaving the window open. |
| `undoRemoval` | Reopen the last removed eligible URL in its own workspace window. |
| `ShortcutSetting` | Show the assigned toolbar shortcut in dashboard Settings and open Chrome’s shortcut editor. |
| `TrackingControls` | Show auto-save status, Pause and Undo in the toolbar, dashboard and side panel. |

## Recent drafts

Drafts have a separate IndexedDB store keyed by a draft ID. Chrome session storage binds an eligible window ID to its draft. Enrollment happens on creation of a new regular window when the user has enabled drafts. Programmatically restored windows carry an internal-window marker before the creation event runs on the worker queue. A resumed draft can explicitly reconnect to its original ID. Existing windows never enroll merely because the preference changes.

| Module | Responsibility |
| --- | --- |
| `browser/windowSnapshot.ts` | Build the ordered unique URL list shared by drafts and workspace auto-save. Missing tab metadata or permissions preserve the last snapshot. |
| `services/drafts.ts` | Read preferences and recent drafts, update snapshots, enforce retention and convert a selected set of pages to a workspace in one transaction. |
| `background/draftWindows.ts` | Enroll new windows, maintain badge and binding state, pause, resume, discard, purge expired records and schedule the next expiry alarm. |
| `features/drafts/` | Render the opt-in setting, toolbar indicator, recent drafts, page selection and conversion form. |

Conversion rechecks exclusions and writes the workspace, saved tabs and draft deletion atomically. Whole-window closure discards only the binding. A draft can be recovered after a browser restart from the local database.

The browser groups newly restored reading tabs under **Read later**. Session storage records group IDs by window and workspace. Completion deletes the reading entry and excludes its open copies from auto-save for the rest of their time in that workspace window.

## Data compatibility and verification

New workspace reading entries use an optional `readingOnly` flag. Auto-save reads these entries in the same transaction that reconciles working tabs. A one-time open stores a request ID on the reading entry. Existing entries without these fields keep their previous resume behavior.

Schema version 3 adds the drafts store. Existing profiles start with window drafts turned off. JSON exports include an additional drafts array.

Schema version 2 changes legacy Active status to Frozen. This prevents old resumed tasks from silently opting existing windows into auto-save.

The database retains its name (`wherewasi`), table names, indexes and record formats. Existing workspace IDs also continue to identify their tabs and reading links. The browser-facing popup, panel, reminder, dashboard and worker paths are stable. Keeping the same installation directory and Chrome profile preserves the extension origin during an unpacked upgrade.

Run `npm ci`, `npm run build`, `npx playwright install chromium`, then `npm test`. To include the upgrade test, set `WHEREWASI_PREVIOUS_BUILD` to a separate unpacked copy of 0.6.0 before running the suite. The test copies it into a disposable directory, creates real records, updates that installation to the new bundle, compares the full export, and resumes the original task.
