# WhereWasI MVP validation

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

