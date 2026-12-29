# layouts · Build rollout plan

**Review draft 1 · 29 December 2026**

[Requirements, draft 6](README.md) · [Data model and diagrams](data-model.md) · [Verified baseline](https://github.com/glyphh-ai/layouts/commit/65fd650bca30413410b5d1780852e00b8f1d246a)

**First release outcome.** On a Mac running Skydive, create Email, Communications and Development by form or by instruction. Open any saved layout with the editor closed. Arrange real application windows inside the saved bounds, preserve the user's work and explain any placement that could not be completed.

## Rollout status

| Group | Status | Evidence or next step |
|---|---|---|
| 1 · Local data model and persistence | **Verified** | [Baseline CI](https://github.com/glyphh-ai/layouts/actions/runs/52572286788) passed on macOS and Windows. Each platform passed 56/56 tests in both Node and Electron, with 100% model coverage. |
| 2 · Standalone Electron wrapper | **Locally accepted on macOS** | Node and Electron each passed 66/66 tests. Production JavaScript coverage reached 100% for lines, branches and functions. The packaged app passed the lifecycle smoke test. |
| 3 · Basic workspace form | **Next · not started** | After wrapper review, begin with step 3.1. List saved workspaces and open a new or existing draft. Cancel must leave storage unchanged. |

**Review checkpoint.** See [branch CI](https://github.com/glyphh-ai/layouts/actions/workflows/model.yml?query=branch%3Afeature%2Fstandalone-electron) for the wrapper test results. Both jobs run the automated suites. Only macOS packages and launches the wrapper. The Windows job checks compatibility without testing a native Windows app. The [configuration mockup](mockups/layout-configuration-mockup.png) is a design reference committed separately in `29aef5c`.

Groups 3–8 cover the remaining first-release work. Group 9 is deferred.

## How to use this plan

Each checkbox includes a dependency in parentheses and a result to demonstrate. Complete the listed dependencies first. At each group gate, rerun earlier checks and record evidence before advancing. A completed model step covers stored behavior only. It does not complete the corresponding UI or OS requirement.

- Keep the controller, configuration, SQLite and interfaces on the user's machine. Use the smallest local interface that meets the need. No HTTP API, cloud service, required agent session or persistent workspace shell.
- Build for macOS alongside Skydive. Retain the existing macOS and Windows model jobs. Keep OS-specific operations separate from portable configuration. No Windows runtime work in the original build.
- For every implementation step, require passing automated behavior tests and **100% lines, branches and functions** across all implemented local application and server-side logic (R13). Include unexecuted production files. Test successful, invalid, denied and interrupted actions where applicable. Exercise SQL against real temporary databases. Pair automated checks with visible acceptance on macOS for UI and native behavior.
- Keep confirmed requirements distinct from proposed defaults. Record each choice and its acceptance criteria before implementing the affected behavior. A failed or skipped required check leaves the step open.

## 1 · Local data model and persistence — verified

- [x] **1.1** (requirements R3–R5, R8–R12, R14) Define typed workspace bounds, panel IDs, sizes, gaps and platform references. Reject invalid geometry and prove that a move retains dimensions and assignments.
- [x] **1.2** (1.1) Validate versioned configuration per placement. Round-trip application references, both browser tab modes and optional terminal commands. Reject duplicate identity sources and unknown keys.
- [x] **1.3** (1.2) Persist named workspaces in SQLite. Verify independent edits, rename, lookup, deletion, restart and rollback after failed saves.
- [x] **1.4** (1.3) Upgrade v1 fixtures to v2. Confirm exact settings after reopening and retain the entire original database after an invalid migration.
- [x] **1.5** (1.1–1.4) Run the model in Node and Electron's bundled Node on macOS and Windows. Verify coverage and compare the CI commit with remote main.

### As-built results

[Model commit f0add21](https://github.com/glyphh-ai/layouts/commit/f0add21ac0af2953d5d00e3d362a9b7d879997ac) initially failed Windows test cleanup while SQLite files were open. [Fix 65fd650](https://github.com/glyphh-ai/layouts/commit/65fd650bca30413410b5d1780852e00b8f1d246a) closes test connections before directory removal. [CI run 52572286788](https://github.com/glyphh-ai/layouts/actions/runs/52572286788) passed at that exact remote revision.

| Step | Delivered and verified | Coverage evidence, lines / branches / functions |
|---|---|---|
| 1.1 | [Geometry and moves](../src/model/model.js) passed boundary, gap, swap and cancellation tests | model.js 100 / 100 / 100% |
| 1.2 | [Assignment rules](../src/model/model.js) passed path, JSON, independent placement and invalid version tests | model.js 100 / 100 / 100% |
| 1.3 | [Store](../src/model/store.js) and [schema](../src/model/schema.sql) passed file-backed restart, constraint, transaction and cascade tests | store.js 100 / 100 / 100%. SQL checked by behavior |
| 1.4 | [Migration](../src/model/migrate-v1.sql) passed upgrade, reopen and rollback against the [v1 fixture](../test/fixtures/v1.sql) | store.js 100 / 100 / 100%. SQL checked by behavior |
| 1.5 | [Workflow](../.github/workflows/model.yml) passed on [macOS](https://github.com/glyphh-ai/layouts/actions/runs/52572286788/job/162667241672) and [Windows](https://github.com/glyphh-ai/layouts/actions/runs/52572286788/job/162667240814) | Each OS passed 56/56 Node and 56/56 Electron tests. Node measured 100 / 100 / 100% across both model modules |

The percentages are module totals from the same [suite](../test/model.test.js). Electron repeated the behavior tests. Neither job tested a graphical app, native window manager or real Skydive session.

## 2 · Standalone Electron wrapper (R1, R13, R17) — locally accepted on macOS

- [x] **2.1** (1.5) Extend the coverage gate beyond the model before adding application logic. Prove that a deliberately untested module or branch fails CI, then remove the test probe. Retain both model jobs.
- [x] **2.2** (2.1) Start one background Electron instance without Glyphh Desktop. Cold start must leave the editor closed. A second launch must not create a second controller.
- [x] **2.3** (2.2) Open a dedicated database in local app storage. Verify first launch, restart, migration failure and an inaccessible location without replacing user data.
- [x] **2.4** (2.2) Use the Glyphh Desktop icon and a distinct layouts name. Compare Finder and visible app icons on an installed Mac build.
- [x] **2.5** (2.3) Provide a minimal way to open configuration on demand and explicitly quit. Closing the configuration window must keep the process alive. Quit must release the database and other resources.
- [x] **2.6** (2.5) Expose only the local operations the editor needs. Test allowed callers, rejected messages, errors and closure during a request. Keep the renderer isolated from arbitrary shell and database access.
- [x] **Gate 2** (2.1–2.6) Run a packaged macOS smoke test with Desktop closed. Launch, reopen configuration twice, close it, verify background availability, quit and restart. Record automated coverage and the observed icon and lifecycle.

## 3 · Basic workspace form (R3, R14–R17) — next, not started

- [ ] **3.1** (Gate 2) List saved names and open a new or existing draft. Cancel must leave storage unchanged.
- [ ] **3.2** (3.1) Collect the name, display and full or custom rectangle. Agree how usable screen bounds are determined. Verify negative screen origins and reject invalid dimensions.
- [ ] **3.3** (3.2) Add one external app assignment with a macOS application picker. Save its path in app_ref, retain an existing bundle ID until changed and leave selection intact on picker cancellation.
- [ ] **3.4** (3.3) Bind reusable form controls to the placement's kind, version and supported settings. Show optional keys missing from saved data. Reject unsupported versions without rewriting them.
- [ ] **3.5** (3.4) Validate on edit and before saving through the same local rules. Identify blank or duplicate names, missing apps, bad bounds and invalid settings directly underneath the affected text box. Use clear red error text with consistent wording, typography and spacing across all forms. Check keyboard focus and readable errors without relying on color.
- [ ] **3.6** (3.5) Save, rename, reopen and cancel. Simulate a storage failure. Retain the user's draft and prior saved version, then retry without re-entering valid fields.
- [ ] **Gate 3** (3.1–3.6) Create a one-app workspace, restart and edit it. Confirm an invalid edit cannot replace it. Run form, persistence and local interface tests. Opening a workspace for editing must not activate it.

## 4 · Visual layout editor (R8, R9, R10, R11, R14–R16)

- [ ] **4.1** (Gate 3) Draw a scaled workspace with a small positive gap. Compare full and custom rectangles. Review the proposed 8 logical pixel gap and whether it is adjustable.
- [ ] **4.2** (4.1) Add, remove and select external app regions. Show the selected placement's settings. Verify two placements of one app can be edited independently.
- [ ] **4.3** (4.2) Align headers, dividers, spacing, typography and controls with Glyphh Desktop's work panels. Compare focus, selection and drag states at the same scale. Leave external window decorations alone.
- [ ] **4.4** (4.2) Drag every region. Preview the destination and support cancellation. Verify the original draft survives cancellation and a valid move preserves size, settings and all four workspace edges.
- [ ] **4.5** (4.4) Decide how occupied drops and explicit resizing work. Test a valid swap, unequal sizes, a one-pixel gap violation, an out-of-bounds move and an impossible shrink. Invalid changes must leave the previous arrangement intact.
- [ ] **4.6** (4.5) Save a multi-app arrangement and restore it after restart. Confirm a second layout using the same apps retains its own positions and settings.
- [ ] **Gate 4** (4.1–4.6) Reproduce the Development before/after example in the requirements. Record geometry assertions, visual comparisons and tests for save, cancellation and correction.

## 5 · Open a layout and arrange the desktop (R1–R4, R8–R11)

- [ ] **5.1** (Gate 4) Add an explicit Open action distinct from Edit. Resolve a saved name with the editor closed. An unknown name must leave the desktop unchanged.
- [ ] **5.2** (5.1) Agree on the supported macOS versions, apps, display and Space scope. Check Accessibility access and report a remedy on denial. Test revocation during a switch.
- [ ] **5.3** (5.2) Locate running windows by application reference. Handle zero, one and multiple matches. Agree on optional launch and outgoing-window behavior before enabling either. Preserve unrelated windows and unsaved documents.
- [ ] **5.4** (5.3) Translate relative regions into display coordinates. Check usable bounds, minimum sizes and missing displays. Preserve saved geometry when placement is impossible.
- [ ] **5.5** (5.4) Use the macOS window manager to move and resize an existing window. Read back the actual frame. Verify containment and spacing or report the discrepancy.
- [ ] **5.6** (5.5) Apply all eligible windows and bring the intended arrangement into view. Distinguish ready, partial and failed outcomes. Retry only failed items and preserve prior work.
- [ ] **5.7** (5.6) Switch rapidly A → B → C. Ensure late operations cannot move focus back to an obsolete workspace. Verify no duplicate windows on retries.
- [ ] **Gate 5** (5.1–5.7) Switch between two real multi-app layouts with the editor closed. Check actual frames, focus, unsaved edits and failure remedies. Record automated controller tests and a real Mac run with both granted and denied permission.

## 6 · Add app-specific configuration incrementally (R5, R12, R14, R15)

- [ ] **6.1** (Gate 5) Agree on supported browsers and targeting rules. Add browser selection, HTTP(S) destination and current/new tab controls using the existing settings definitions. Block missing or malformed values before save.
- [ ] **6.2** (6.1) Exercise two windows in each supported browser. Current replaces only the chosen active tab. New adds exactly one tab. Test ambiguous targets, denied permission, retries and a slow page without blocking other placements.
- [ ] **6.3** (Gate 5) Configure the default installed terminal with an optional starting command. Verify quoted arguments survive restart, an empty field clears the command and editing alone never executes it.
- [ ] **6.4** (6.3) Review when commands may run, required confirmation and how to match a live session. Document separate expectations for starting, resuming saved history and preserving a running process before adding execution.
- [ ] **6.5** (6.4) Test the approved policy with a harmless command. Verify arguments and target, no duplicate execution on retries and no input into a busy or unrelated shell. Report command failure separately from placement.
- [ ] **Gate 6** (6.1–6.5) Save two workspaces with different browser and terminal settings, restart and activate each. Record automated outcomes, browser tab counts and terminal observations for every approved behavior.

## 7 · Skydive creation and switching (R2, R13, R18)

- [ ] **7.1** (Gate 5) Review Skydive's actual macOS integration options. Agree on a local interaction mechanism, caller trust, request fields and feedback. Leave global text capture, MCP and shortcuts optional.
- [ ] **7.2** (7.1, Gate 6) Route a complete creation instruction through the same validation and save behavior as the editor. With the editor closed, verify one saved layout without manual re-entry or unintended activation.
- [ ] **7.3** (7.2) Test missing details, ambiguous apps, invalid geometry, duplicate names and repeated submissions. Request only necessary corrections. Verify no partial saves or silent replacement.
- [ ] **7.4** (7.1, Gate 6) Switch by saved name from Skydive without opening the editor. Separate acknowledgement from verified placement. Return actionable results for unknown names, permission failures and partial switches.
- [ ] **7.5** (7.3, 7.4) Test cancelled, malformed and unauthorized requests, controller restarts and overlapping instructions. Confirm failures cannot bypass local validation or command consent.
- [ ] **Gate 7** (7.1–7.5) Use real Skydive to create Development, restart layouts, switch to it, inspect it in the editor and switch away. Record automated interface coverage and end-to-end observations. No MCP App required.

## 8 · Original build acceptance and rollout

- [ ] **8.1** (Gate 7) Install a clean packaged build on the agreed Mac and upgrade a separate copy with saved data. Verify icon, background startup, configuration access, permissions, restart and explicit quit.
- [ ] **8.2** (8.1) Run Email → Communications → Development → Email with unrelated apps open. Compare actual windows, gaps, selected tabs, terminal behavior and unsaved work against saved placements.
- [ ] **8.3** (8.2) Agree on timing budgets. The proposed warm check uses 100 alternating switches with three running windows. Record p95 acknowledgement and verified placement against 100 ms and 500 ms respectively, including failures and timeouts. Report cold launch and page load separately.
- [ ] **8.4** (8.1) Measure idle CPU, resident memory and wakeups for ten minutes with the editor closed. Repeat after switches and record agreed limits and any growth.
- [ ] **8.5** (8.1) Review the proposed offline check. If adopted, disconnect the network and switch between running apps locally. Record network-dependent app or Skydive limitations separately. Record the decision if deferred.
- [ ] **8.6** (8.2–8.5) Rehearse recovery from failed upgrades and restore a compatible database backup with the previous build. Confirm previous workspaces remain usable and no command runs during recovery.
- [ ] **Gate 8** (8.1–8.6) Review the as-built ledger against R1–R5 and R8–R18. Require passing macOS app checks, both model CI jobs, complete automated coverage and resolved release blockers. Record exact candidate revision, supported environments, known limits and rollback instructions before approving rollout.

## 9 · Later decisions and optional work

These items are outside original build acceptance. Review them separately before scheduling.

- [ ] **9.1** (Gate 8, separate approval) Evaluate Windows runtime support. Reuse stored assignments and model tests. Require real Windows tests for permissions, display scaling, focus, placement and recovery before claiming support.
- [ ] **9.2** (Gate 8, separate approval, R6) Define built-in panel scope and a custom panel specification. Test installation, permissions, version compatibility, crash isolation and the same geometry rules before enabling extensions.
- [ ] **9.3** (separate scope decision, R7) Review agent access, tool ownership, grants and revocation. MCP timing and placement remain open. If a local MCP server is added, require 100% line, branch and function coverage of tools and protocol, including negotiation, discovery, schemas, calls, consent, denial, revocation, cancellation and error responses before release.
- [ ] **9.4** (separate product decision) Revisit MCP App rendering and editing independently. Preserve standalone configuration and switching regardless of that decision.
- [ ] **9.5** (7.1, explicit opt-in proposal) Investigate typed commands only if requested. Apply the [secure-input and focus-change checks](README.md#decision-test-for-typed-commands). Reject unsafe contexts and retain the agreed local workflow.

## As-built ledger for subsequent steps

Append a row for **each** step and gate as it is completed. Use the verified model record above as the baseline. Link the exact revision and test report. Record measured coverage for the changed modules and the overall suite. For a decision-only step, link the decision, explain why code coverage does not apply and identify the next executable check. Reopen a checkbox if its evidence becomes invalid.

| Step and date | Revision and result delivered | Dependencies and decisions | OS, tests passed/total and CI link | Lines / branches / functions | Acceptance evidence, limitations and follow-up |
|---|---|---|---|---|---|
| 2.1 · Dec 29 | Per-file coverage across src | 1.5 | Local CI command rejected an unimported JS probe and passed after removal | 100 / 100 / 100% | Both matrix jobs retained. See branch CI above |
| 2.2 · Dec 29 | [Background lifecycle](../src/shell/controller.js) and [entry](../src/main.cjs) | 2.1 | Packaged cold start and duplicate launch passed | 100 / 100 / 100% | Zero initial windows, second process exited |
| 2.3 · Dec 29 | [Dedicated SQLite storage](../src/model/store.js) under Electron userData | 2.2 | Restart, v2 integrity, invalid file, missing directory and migration failure passed | 100 / 100 / 100% | Failed startup preserved original data and quit |
| 2.4 · Dec 29 | [Glyphh icon source](../src/brand/README.md) and [Mac packaging](../scripts/package-mac.js) | 2.2 | Layouts name and bundle ID, signature and ICNS comparison passed | Asset check, no application branches | Compared Finder artwork via NSWorkspace and the window header against Desktop artwork |
| 2.5 · Dec 29 | Application and Dock menus, activation, explicit Quit | 2.3 | Packaged open, focus, close twice, quit and restart passed | 100 / 100 / 100% | Controller survived closing the last window |
| 2.6 · Dec 29 | [Isolated preload](../src/shell/preload.cjs) and read-only storage status | 2.5 | Trusted top frame, invalid callers, arguments, navigation, late closure and errors tested | 100 / 100 / 100% | No renderer Node access, no database rows or paths exposed |
| Gate 2 · Dec 29 | Local wrapper review build | 2.1–2.6 | macOS arm64, Node 66/66, Electron 66/66 and packaged smoke passed | 100 / 100 / 100% | Local gate only. Stop before group 3 |

### Group 2 evidence · 29 December 2026

Wrapper branch `feature/standalone-electron` started from `7ea150c`. Local app.asar SHA-256 `b78bb5a0381c247316fdf9a948ab75de20302f99fda4f01ea4e8470901de4381`. The staged package passed the smoke test in an isolated clean install. Group 1 CI evidence applies only to that baseline.

- macOS 27.3 arm64, Node 26.13.1 and Electron 42.11.18. Run `npm ci`, `npm test` and `npm run test:electron`. Each suite ran 56 model tests and [10 wrapper tests](../test/wrapper.test.js). Coverage is from the Node run across all five production JS/CJS files, including preload. The Electron suite uses bundled Node and test doubles for UI. SQL, static assets and packaging are checked separately.
- Run `npm run package:mac` and `npm run smoke:mac` on macOS. The [smoke test](../scripts/smoke-mac.js) exercises the actual packaged app in a temporary profile. Glyphh Desktop was closed. The ad-hoc signature passed strict verification. This build is for local review only. Packaging skipped the optional .icon format and installed the verified ICNS.
- To inspect the shell, launch the built Layouts.app, then use **Layouts → Open Configuration…** (⌘,) or the Dock menu. Closing the window leaves the controller running. Quit with ⌘Q. The shell shows storage availability only. No configuration form or native placement is included.
