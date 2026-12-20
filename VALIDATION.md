# WhereWasI 0.11.1 workspace buttons and notifications

All 45 Chromium checks passed across runs, including an in-place upgrade from 0.11.0. The draft lifecycle test reached its 30-second limit on the first run and passed twice in fresh profiles. All 37 files extracted from the release ZIP matched the production build.

The new layout test passed in Chromium and Brave. It checks workspace button spacing at 1280 and 360 pixels, then verifies that notification text leaves room for the close button on the right. It dismisses success messages in the popup and dashboard and errors in the side panel and welcome screen.

# WhereWasI 0.11.0 highlights and recaps

All 44 Chromium suite checks passed on Windows, including upgrade from 0.10.0. The eight highlight and recap scenarios passed in installed Chrome, Edge and Brave, including the live documentation check. The additional offline title regression and the Rewind test passed in all three. All 37 files from the ZIP matched the production build. A clean Chromium profile loaded the extracted build without host grants and showed the empty Rewind section on both the dashboard and side panel.

## Check Workspace Rewind

1. With **Remember recently closed pages** enabled, freeze a new workspace containing two different pages. Expand **Rewind · 0** below **View tabs** on the card and below **Saved tabs** in the side panel. Both should show a short explanation with no restore or clear controls.
2. Choose **New window · auto-save** and resume. Close one of the two pages. Both counts should become **Rewind · 1**. Restore it from the side panel. The tab should reopen and both counts should return to zero.
3. In a disposable profile, repeat the close and choose **Clear Rewind** on the dashboard. Confirm the empty section stays visible after reload. Turning off Rewind hides the section and clears history across all workspaces. Re-enabling it shows an empty list again.

Run `npm test -- tests/rewind.spec.ts tests/continuity.spec.ts` after building to check both the empty state and recovery.

## What to try

1. Allow developer.chrome.com under **Settings → Deep Resume**. Open [Content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts), freeze the page in a workspace, close the tab and resume the workspace.
2. Select a sentence across a link or bold text. In the extension popup click **Highlight selection**, add “Check how isolated worlds work” and save. Expect a yellow mark and your note on hover. Selecting it again should offer guidance on editing the existing note.
3. Close the workspace window, restart the browser and resume the workspace. Look for the last page, position, quote and note in **Session recap**. **Continue to task** should restore your working tab. **Jump to passage** in the side panel should move to the exact quote and show it in green.
4. Search the dashboard for “isolated worlds”. Edit the note in **Highlights**. Open a different workspace with the same URL and check that the other workspace has no mark. Remove the original highlight and verify that it disappears from the page and the library.
5. Try an article and a partially watched YouTube video, with one item in Read later. Add your own next action. A recap should show saved positions and the unread count. Your written action takes precedence over a suggestion. With no highlights or action, a quick return opens the task directly. A break of 24 hours triggers a recap.

## Reproducing the checks

Run `npm run build` and `npm test -- tests/memory.spec.ts`. Set `WHEREWASI_BROWSER` to a browser executable to test an installed browser in disposable profiles. Set `WHEREWASI_LIVE=1` for the opt-in live developer.chrome.com check. The normal tests use a local HTTP server and a YouTube-shaped fixture playing a real local MP4. The two-day break is simulated by dating the test records back two days.

The production ZIP has optional site access only. Tests use temporary site grants in throwaway extension copies. Chromium and Brave also exercise actual revocation after switching back to the optional manifest. Chrome and Edge drop temporary CDP installations on shutdown, so the corresponding tests use fixed grants and verify domain exclusion. Native approval prompts are outside these automated checks.

# WhereWasI 0.10.0 Smart Onboarding

The production build and all 35 Playwright tests passed on Windows. The upgrade test used the 0.9.0 unpacked build and compared exports before and after upgrading. The ZIP was extracted, compared with all 32 production files, and loaded in a clean Chromium profile.

The onboarding tests cover first install, restart, skipping setup, closing the tab, dismissing the reminder across dashboards, declining access, invalid sites, all-site access, selected websites, the YouTube shortcut, defaults, article restoration and an unavailable local database. Seven onboarding tests also passed in Chrome, Edge and Brave before the storage error and retry case was added. Storage failure and retry were verified in Chromium.

Permission tests simulate a decline at the browser API and use preapproved sites for acceptance. Chromium and Brave switch back to the production manifest before testing access and revocation. Chrome and Edge use temporary fixed test grants for positive cases. The distribution uses optional host permissions only.

## Manual browser permission check

1. Load the extracted ZIP in a new browser profile. Keep your everyday installation in place. The welcome tab should appear once.
2. Click **Enable Deep Resume on all sites** and decline the browser prompt. The dashboard should open with Deep Resume off. Reopen the dashboard and check that the reminder stays hidden.
3. In a second fresh profile, approve the same prompt. Check **Settings → Deep Resume** for **All sites**, with reading position, YouTube time and speed enabled and autoplay off.
4. Scroll partway through an article and pause a YouTube watch page. Freeze the workspace, close its saved tabs, and resume it. The article should return to the saved position and the video should resume paused near the saved time.
5. In a third fresh profile, choose **Choose specific websites** and approve one hostname. Repeat with articles on that site and another site. Only the approved site should restore progress. Restart the browser and check that setup does not open again.

# WhereWasI 0.7.0 dashboard card grid & on-device context suggestions validation

On November 28, 2026:
- The dashboard workspace card grid (`.cards` / `WorkspaceCard`) was updated so cards in each grid row share equal height (`align-items: stretch`) and each card is collapsible via a compact chevron icon toggle. In the collapsed state, long workspace titles, context notes, and next-action text clamp to two lines with an ellipsis while keeping the operations buttons, next action, `View tabs`, and `Read later` controls visible.
- Added local **Suggest context** support (`src/services/suggestContext.ts` + `src/domain/suggest.ts`) in `FreezeForm` and `WorkspaceEditor` using zero-download keyword/intent extraction from sanitized titles and hostnames (zero network calls).
- Added `16x16`, `48x48`, and `128x128` extension icons in `public/icons/` and wired them into `public/manifest.json` for Chrome Web Store readiness.

Strict TypeScript checks, the Vite production build (`npm run build`), and the 3 browser-independent domain tests (`tests/domain.spec.ts`) passed on Windows. Full Playwright browser tests require `npx playwright install chromium` in the local environment before running `npm test`.

# WhereWasI 0.6.0 restored reading validation

On November 28, 2026, strict TypeScript checks, the production build and all 16 Playwright tests passed on Windows in 1.6 minutes. Chrome for Testing verified the native cyan Read later group, background focus, reuse of a user-grouped tab, and preservation of a user-created group with the same name. Completion from the popup removed the reading entry and released its tab from the group. The article stayed open and an unrelated tab change did not add it to the saved working list. A subsequent resume and dashboard reload confirmed the removal. Dashboard completion of a workspace entry kept an independently saved copy of the same URL. The in-place upgrade from 0.5.1 preserved the extension ID and full exported data.

# WhereWasI 0.5.1 layout validation

The previous release overflowed the toolbar popup by 184 CSS pixels with a long workspace name selected. In 0.5.1, the same data produced zero horizontal overflow at popup widths of 320 and 390 pixels, side-panel widths of 280 and 400 pixels, and dashboard widths of 360, 1024 and 1600 pixels. Expanded reading cards kept their controls, full link titles and URLs inside the card bounds. The native Chrome toolbar popup and the upgrade from 0.5.0 also passed.

On November 28, 2026, the production build passed and all 16 automated cases passed across two runs on Windows. The reading-resume test now waits for its fixture tab to finish opening. The local-server crash recovery case passed with loopback access on the first run and was blocked by the network sandbox on the second run.

# WhereWasI 0.5.0 workspace reading validation

On November 28, 2026, strict TypeScript checks, the production build and all 15 Playwright tests passed on Windows. The full suite took 1.5 minutes. The 0.4.1 upgrade test preserved the full exported data and confirmed that a legacy bookmark still resumed as a working tab.

In Chrome for Testing, saving an article with two copies open produced one workspace reading entry. Both browser tabs stayed open. Auto-save skipped the article on later tab events and restored the remaining working pages after window closure. The tests checked unassigned saves, workspace isolation, a single background open after opting in, and reuse of an existing destination tab. Blocked links and an injected Chrome tab creation failure kept their one-time request. A reading-only workspace could retry successfully without taking focus and then resume with zero tabs to open.

# WhereWasI 0.4.1 popup validation

On November 28, 2026, strict TypeScript checks, the production build and all 13 Playwright tests passed on Windows. The suite took 1.1 minutes. The Chrome tests included an in-place upgrade from 0.4.0 that preserved the extension ID and the exported workspace data.

The popup test created two workspaces, resumed one from the dashboard and checked its name and next action in the resumed window. It verified that the long title fit a 390-pixel viewport, the unrelated workspace and resume picker were absent, and pausing auto-save changed the label to **Last resumed here**. The original window still offered Freeze. Separate coverage exercised the native toolbar and side panel, plus the shortcut setting when no shortcut is assigned.

# WhereWasI 0.4.0 drafts validation

On November 28, 2026, strict TypeScript checking, the Vite production build, and all 12 Playwright tests passed on Windows in Chrome for Testing. The suite included an in-place upgrade from 0.3.0 with the same extension ID and saved user data.

The draft recovery test started with capture disabled. With capture enabled it opened a new payment research window and verified per-window duplicate handling, exclusions, navigation, tab order, and preservation on window close and browser restart. It resumed the draft, selected two pages, assigned a workspace name and next action, and verified one Frozen workspace and no extra draft after workspace resume.

Other tests exercised per-window pause, discard, global opt-out, preservation of existing drafts, and explicit erasure. The expiry test aged fixture records by eight days and triggered the real Chrome cleanup alarm. A forced IndexedDB failure during a saved-tab insert rolled back workspace creation and kept the original draft available. Existing workspace regression tests restored all 20 permitted URLs in order.

# WhereWasI 0.3.0 auto-save validation

On November 28, 2026 the production build and all nine tests passed on Windows with Chrome for Testing. The complete test suite took 54.6 seconds.

The two-window scenario resumed “Test” and “Researching payment Gateways” in separate dedicated windows. Closing the second window moved only that workspace to Frozen and preserved its ordered URL list. The first workspace stayed Active. The tests also covered adding tabs, navigation, reordering, duplicate removal, Undo, exclusions, pause, archive, restart, and restoring 20 of 20 permitted URLs.

An in-place upgrade from 0.2.1 reset a legacy Active label to Frozen without changing the saved tasks, reading links, notes, URLs or exclusions. Physical OS hotkey conflicts and multi-week participant outcomes remain outside this automated run.

# WhereWasI 0.2.1 migration validation

On November 28, 2026, strict TypeScript checks and the Vite production build passed. All eight Playwright tests passed in 48.2 seconds, including two browser-independent rule tests and six Chrome tests.

The in-place upgrade test created a workspace, a saved tab, an associated reading item, and an excluded domain using the released 0.2.0 extension. It closed Chrome, replaced the bundle at the same installation path, and reopened the same profile using 0.2.1. Chrome reported the same extension ID. The full JSON exports before and after the upgrade were deeply equal, and the original workspace resumed with the correct next-action reminder.

The regression suite restored 20 of 20 distinct URLs in order. Median automated save time across five 20-tab freezes was 2.061 seconds. Prior coverage limits for actual OS hotkey conflicts, retention and participant feedback still apply.

See the [architecture and function guide](docs/ARCHITECTURE.md) for the migration layout. Historical results follow.

# WhereWasI 0.2.0 validation

On November 27, 2026, the production build passed TypeScript checking and all five Playwright browser tests in 47.9 seconds on Windows. The tests loaded the packaged extension in Chrome for Testing using isolated profiles.

| Scenario | Observed result |
| --- | --- |
| Task naming | An unrelated page title was absent from the initial name field. A context note supplied its first sentence as the suggested name. A typed task name survived subsequent note edits. |
| Resume with a next action | The current-window and new-window flows both opened a reminder for the correct workspace and next action. Continue dismissed the reminder. The restored URLs remained in order. |
| Resume without a next action | Chrome opened the requested URLs directly. No reminder tab appeared. |
| Freeze with tab closure | After save, the confirmation appeared with all three eligible tabs still open. Close saved tabs then closed them. Keep tabs open preserved a second fixture. A forced quota failure left all 20 original tabs open. |
| Crash, discarded tabs, redirects and offline mode | A discarded page's final redirected URL survived capture and a forced crash of the test browser. After reopening the same profile, Chrome opened both stored URLs while offline. These checks measure URL restoration, not offline page availability. |
| Privacy and permissions | The extension had no incognito access and could not enumerate a private fixture page. A test installation without tab permission showed a recovery message and disabled Freeze. |
| Keyboard and browser surfaces | The real Chrome action opened its popup and launched the native side panel. A test installation with no shortcut assignment showed the Set shortcut control. Physical key delivery and conflicts with global OS hotkeys require a desktop check. |
| Regression suite | Search, edits, exclusions, archiving, Read later, export, deletion, session recovery and duplicate suppression passed. All 20 distinct fixture URLs reopened in order. Median automated freeze time was 2.093 seconds over five saves. |

Human pilot retention and perceived reorientation-time targets require multi-day observation with real users; existing workspace names can be corrected through Edit, and new naming suggestions apply when freezing a task.

## Reproduce

Run npm ci, npm run build, npx playwright install chromium, and npm test in the repository root. The tests use disposable profiles and local fixture pages.

---

## Historical results for version 0.1.0

The three automated browser tests passed in 34.9 seconds on Windows using Chrome for Testing 159.0.8154.6. The test run followed a clean npm install from the lockfile, TypeScript checking, and a production build. Tests loaded that build as an unpacked extension in disposable profiles.

| Delivery phase | Product behavior exercised | Result |
| --- | --- | --- |
| Freeze and Resume | Capture the current window with a name, note and next action. Skip internal pages and recognized credential URLs. Keep source tabs open by default. Reuse two matching URLs in the current window and skip a duplicate. Restore to a new window in saved order. | Passed |
| Library and reading list | Search by note and URL, rename, append/remove a tab, archive/unarchive, add a domain exclusion that also covers its subdomains, save an active page to a workspace, mark it read and export the database. | Passed |
| Recovery and deletion | Close three eligible tabs with explicit consent. Relaunch with the same profile and recover both workspaces. Delete one workspace and retain its reading link as unassigned. Clear all saved data. | Passed |
| Browser integration | Open Chrome's toolbar action and launch its native side panel. Inspect and resume a workspace through the panel document. Verify the extension command is registered. | Passed |
| Storage failure | Force the extension origin's storage quota to one byte, request Freeze with tab closure, and observe a visible error, an empty library, and all 20 original URLs still open. Restore quota and retry successfully. | Passed |
| Privacy | Export fixture data and check that neither the page's form value nor the credential from a skipped URL appears in the export. | Passed for supplied fixtures |

## Acceptance targets

- The five automated save times after naming a 20-tab workspace were 2.116, 2.074, 2.069, 2.093 and 2.039 seconds. The median was **2.074 seconds** from clicking Freeze until the workspace appeared in the dashboard. This measures browser operation time. A human's time to name a task and write useful context requires observation.
- **20 of 20 distinct permitted fixture URLs** reopened in the requested order in a new window. This meets the 95% target for this fixture set. The separate duplicate case reused both existing URLs without opening extra tabs.
- The weekly usage, week-two retention and perceived reorientation-time targets require a multi-day pilot with real users. No participants were recruited and no telemetry was added.

## Coverage limits

The tests use controlled HTTPS fixture pages and Chrome for Testing on one operating system. They cover an orderly browser restart and a failed storage transaction. Hard process crashes, OS shortcut conflicts, third-party sign-ins, discarded tabs, redirects, offline destinations, and private browsing were not independently exercised. Incognito is disabled in the manifest. Page load success on external sites depends on network and account state.

Timeline, AI suggestions and cross-device sync are post-validation roadmap items in the specification. The delivered extension implements the local MVP and its optional side panel and shortcut.

## Reproduce

Use the build and test commands in the README. The test cases are in `tests/product.spec.ts`, `tests/reliability.spec.ts`, and `tests/surfaces.spec.ts`.

