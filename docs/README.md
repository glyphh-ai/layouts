# layouts

**Requirements review · draft 6**
Ask Skydive to create a named layout or switch to a saved one. The standalone Electron app runs in the background and opens its configuration UI on demand. **The initial release arranges only installed desktop application windows, including browsers.** Open an editor only to configure workspaces.

**Current target — macOS.** Skydive currently runs on macOS. Keep layouts simple and local to the same machine. The Electron controller uses local SQLite and local interfaces. No HTTP API or remote application server is in scope. Preserve the Windows data format and existing cross-platform model tests for a possible later port. Windows runtime features are deferred.

The diagrams describe responsibilities and outcomes. The [data model and persistence](data-model.md) and the standalone background wrapper are implemented locally. See the [rollout record](build-rollout-plan.md) for verification and scope.

A **workspace** is a named rectangle that layouts defines on the desktop. A **layout panel** is a draggable region inside it. Initially, each occupied region holds an external app window. Built-in Electron panels and custom extensions remain later scope.

## 1 · What the user controls

Solid lines represent requested capabilities. Dotted lines show candidates. The initial workspace contains only external windows. Electron runs the local controller and provides the configuration UI.

```mermaid
flowchart LR
    S[Skydive] -->|Create when instructed or switch by name| C[Local background Electron controller]
    D["Typed .dip command"] -.-> S
    U[Workspace editor] -->|Set workspace bounds and arrange panels| C
    C <-->|Save bounds, panel positions, sizes and assignments| DB[(Local SQLite)]
    C -->|Fit windows within workspace bounds| A[Installed desktop apps]
    C -->|Pass configured starting command when requested| T[Default installed terminal app]
    C -->|Choose browser and tab behavior| B[Browser windows]
```

Skydive can request a switch without an agent round trip. The diagram shows browsers and the terminal separately to highlight their app-specific settings.

## 2 · What changes on screen

Each outer frame is a workspace. The space between windows is intentional. Terminal represents the user’s default installed terminal application. These examples use the same display at different workspace sizes.

```text
Email · full display area             Communications · smaller area
┌─────────────────────────────────┐   ┌───────────────────────────┐
│ ┌────────────────┐ ┌──────────┐ │   │ ┌──────────┐ ┌──────────┐ │
│ │                │ │ Safari   │ │   │ │ Slack    │ │ FaceTime │ │
│ │ Mail           │ │ Calendar │ │   │ │          │ │          │ │
│ │                │ │ current  │ │   │ └──────────┘ └──────────┘ │
│ └────────────────┘ └──────────┘ │   └───────────────────────────┘
└─────────────────────────────────┘
```

### Development · drag Chrome below Terminal

The workspace stays at the same screen position and size. Chrome and Terminal keep their dimensions as they trade positions. VS Code stays in place. This swap illustrates one proposed drop policy.

```text
Before                                After
┌─────────────────────────────────┐   ┌─────────────────────────────────┐
│ ┌────────────────┐ ┌──────────┐ │   │ ┌────────────────┐ ┌──────────┐ │
│ │                │ │ Chrome   │ │   │ │                │ │ Terminal │ │
│ │                │ └──────────┘ │   │ │                │ └──────────┘ │
│ │ VS Code        │              │   │ │ VS Code        │              │
│ │                │ ┌──────────┐ │   │ │                │ ┌──────────┐ │
│ │                │ │ Terminal │ │   │ │                │ │ Chrome   │ │
│ └────────────────┘ └──────────┘ │   │ └────────────────┘ └──────────┘ │
└─────────────────────────────────┘   └─────────────────────────────────┘
```

For example, switching from Development to Communications should put the conversation and call in view together. On return, placing a terminal window and deciding whether to run a command are separate actions. The session policy is open for review.

## 3 · One switch from the user's perspective

Proposed failure and recovery behavior for review. A successful request and a fully arranged desktop are separate milestones.

```mermaid
flowchart TD
    A[Choose Development in Skydive] --> B{Saved workspace exists?}
    B -->|No| N[Report unknown name and leave desktop alone]
    B -->|Yes| C[Acknowledge request]
    C --> D[Restore workspace bounds and saved panel geometry]
    D --> V[Match windows and check available space and size limits]
    V --> E[Place windows that fit and apply app settings under the selected policy]
    E --> F{Placements, bounds and gaps verified?}
    F -->|Yes| G[Development ready]
    F -->|Some| H[Show what worked and what needs attention]
    F -->|None| I[Report failure and preserve previous workspace]
    H --> J[Resolve permissions, window choice or fit]
    J --> K[Retry affected items only]
    K --> V
```

## Confirmed initial requirements

| ID | Required behavior | Acceptance evidence |
|---|---|---|
| R1 | The layouts app runs locally on the user's machine. Its lightweight Electron controller works alongside Skydive without a persistent workspace shell. | Verify the controller reads SQLite and applies the layout on that machine. With the editor closed, switch between two workspaces. No Glyphh Desktop window or agent session is required. |
| R2 | Skydive can quickly activate a named workspace across the desktop. | From another focused app, invoke Email, Communications and Development in turn. Each request applies the saved arrangement without opening the editor. Record timings against the agreed budget below. |
| R3 | A simple editor creates and edits named workspaces, screen regions, app assignments and per-item settings. SQLite retains these locally. | Save two different layouts, quit and reopen, edit one assignment, then reopen again. Both arrangements and settings survive independently and drive the next switch. |
| R4 | Arrange existing desktop application windows. | Save two layouts with different positions and sizes for the same two apps. Switch back and forth. Verify that the original windows occupy their assigned regions, retain unsaved work and have no duplicates. |
| R5 | Configure a browser, destination and current versus new tab per browser assignment. Chrome and Safari are candidate browsers. | For every supported browser, start with two windows. Current navigates the selected window's active tab without increasing its count. New opens one additional tab there and preserves existing pages. Verify the other window is unchanged. |
| R8 | Define and save each workspace’s position and dimensions. Support the full display area and smaller workspaces of different sizes. Only an explicit workspace change may alter its bounds. | Save a full-area workspace and two smaller ones at different positions. Switch among them and verify each restores its own outer edges. |
| R9 | Every layout panel supports drag and drop. Maintain the drag state through release or cancellation. Moving a panel preserves its width, height, app assignment and settings. | Drag each panel in turn. Verify the intended destination is visible during the drag. Cancel one move and verify the prior arrangement returns. Complete a valid move and verify all four workspace edges remain fixed. |
| R10 | Persist the completed arrangement in SQLite per workspace, including each panel’s position and size. | Move two differently sized panels, save, switch away and back, then restart layouts. Verify both positions, sizes and assignments are restored. Check that another workspace using the same apps is unchanged. |
| R11 | Keep every panel and its entire app window inside the workspace, with a small positive gap between neighboring components and no overlap. | Check all window edges and gaps after a drop, a workspace size change and a switch. Attempt an out-of-bounds drop and a placement smaller than an app’s minimum size. Neither may be recorded or reported as a valid fit. |
| R12 | For each terminal assignment, let the user save an optional starting command in the workspace and pass it to the default installed terminal application. | Save different commands in two workspaces and verify each survives restart. Using an explicit start request in a controlled test, verify the intended terminal receives the correct command and arguments. Clear the field and verify layouts sends no command. |

### R13 · Complete automated coverage

Require 100% automated line, branch and function coverage for all implemented local application and server-side logic. Apply this requirement as each component lands, including the model, validation, SQLite persistence and migrations, controller, and local interfaces such as Electron IPC or Skydive handlers. No separate server is required.

- **Acceptance.** Run the automated suite in CI and fail on test failures, missing production modules or coverage below any threshold. Include untested files in the coverage scope. Exercise successful operations, invalid input, failure handling and recovery. Verify SQL behavior against real temporary databases, including restart, constraints, migration and rollback.
- **Local interfaces.** As implemented, test request and response contracts, permission failures, cancellation and error propagation. Keep the existing end-to-end acceptance checks for actual desktop behavior.
- **Conditional MCP coverage.** If a local MCP server is added, apply the same thresholds to every tool and the protocol implementation. Test discovery, schemas, invocation, authorization, invalid requests, protocol negotiation and errors. MCP timing remains open.

### R14 · Per-placement settings

Keep panel identity and geometry typed. Each placement owns a versioned JSON configuration validated by panel kind. Store the selected local application in one `app_ref` field. Support choosing a macOS application bundle path while retaining existing bundle IDs. Preserve Windows executable paths in the model. The default terminal needs no selection.

**Acceptance.** Save two placements of one browser with distinct settings. Edit and move one, restart and verify that only its own configuration and position changed. Confirm that invalid keys, duplicate sources of application identity and unsupported versions are rejected without changing saved data.

**Future editor direction.** Drive controls from the supported configuration keys and their type definitions. Bind values to the selected placement. Adding a setting that uses an existing control should require no redesign. The local application picker edits `app_ref` directly.

### R15 · Workspace form validation

Validate both new and edited workspaces against the same rules used for persistence. Identify the affected field or panel and explain how to correct it. Show clear red validation messages directly underneath the affected text boxes, with consistent wording and formatting across forms. Keep the user's draft intact when validation fails.

**Acceptance** — Try a blank or duplicate name, invalid dimensions, overlapping or out-of-bounds panels, insufficient spacing, a missing application, and an invalid browser URL or tab choice. Verify the form identifies each problem without relying on color alone, blocks saving and leaves the last saved layout unchanged. Correct the errors and save without re-entering valid settings. A blank optional terminal command must be accepted as no command.

### R16 · Work panel appearance

Use Glyphh Desktop as the visual reference for the work panels that layouts draws, including the editor's panel representations. Match its typography, spacing, aligned headers, dividers, controls and interaction states. Keep external applications' own window decorations and contents intact. Built-in and custom panels remain deferred.

**Acceptance** — Compare adjacent app, browser and terminal representations with Glyphh Desktop at the same display scale. Check header alignment, consistent padding, full-width dividers, readable labels and clear focus, selection and drag states before and after resizing. Reference the shared panel header rules in Glyphh Desktop's `src/renderer/styles.css` (`--panel-row-h`).

### R17 · Standalone identity and background operation

Use the Glyphh Desktop application icon for layouts. Keep the app independently identifiable by name. The local Electron controller runs in the background without requiring Glyphh Desktop or an open configuration window.

**Acceptance** — Compare the installed app icon in Finder and any visible application icon with Glyphh Desktop's icon. Launch layouts with Glyphh Desktop closed. Verify the editor stays closed until requested. Open and close the editor, then switch through Skydive without reopening it or stealing focus for the editor. Verify explicit Quit stops the background controller.

### R18 · Create layouts through Skydive

When instructed by the user, Skydive must be able to create a named layout in the standalone app. Optimize for completing a sufficiently specified request in one pass with the editor closed. Reuse the same local validation and storage as manual creation. Give Skydive a clear outcome and identify only the missing or conflicting details when correction is needed. The interaction mechanism remains open.

**Acceptance** — With the editor closed, instruct Skydive to create a named workspace with specified bounds, app placements and browser settings. Verify it is saved once, can be switched to by name, survives restart and opens for editing with the requested values. No manual recreation is required. Repeat with an ambiguous app, an invalid placement and a conflicting name. Verify the problem is reported, no partial layout is saved and no existing workspace is silently overwritten. Correct the affected details and retry successfully.

### Terminal sessions · three distinct cases

| User intent | What happens | How to tell the difference |
|---|---|---|
| Start a new agent session | The terminal runs the configured command to start an agent. | The agent creates a new session. |
| Resume a saved agent session | The terminal runs the agent’s resume command with a saved session reference, for example `agent resume <session-id>` (illustrative syntax). | The agent reopens the selected history even if the previous process has exited. |
| Preserve a running session | The original shell and agent process stay alive while the user switches away. Returning brings the existing window back without issuing a command. | The same process continues its work without a second launch or resume. |

R12 covers passing the command. The agent determines which start and resume commands it supports. Preserving a live process is a separate behavior under review. The examples do not prescribe what happens automatically on activation.

**Scope boundary.** Recreating Glyphh Desktop's shell, agent setup and home screen is out of scope. A workspace describes a desktop arrangement. OS virtual desktop creation, session snapshots and continuous tiling are outside this draft.

## Proposed behavior and acceptance checks

These are recommendations pending review. They do not settle the architecture.

- **Offline operation (proposed acceptance check for review).** Disconnect the network and use a local control to switch between two saved layouts of already-running apps. Verify window placement. Assess Skydive availability, remote page loads and network-backed tools separately. Local execution is confirmed. Offline support remains undecided.
- **Editor.** Put a name and selected item's settings beside a visual grid. Allow split, merge and reassignment. Keep settings with the item when moved. Reject duplicate names and invalid regions before saving. Cancel leaves the saved version intact. This draws on Glyphh Desktop's `src/renderer/help/workspace-create.ts` and `workspace-grid.ts`.
- **Drag and drop.** Start with dragging in the layout editor. Preview a drop inside the workspace. Swap occupied positions only when both panels fit at their existing sizes. Otherwise reject the drop and restore the previous arrangement. If shrinking the workspace would break the fit, keep its previous bounds and identify the affected panels.
- **Spacing.** Try a gap of 8 logical pixels. For the Development example, a 1200 × 800 workspace fits an 800 × 800 left panel and two 392 × 396 right panels. The widths plus one gap total 1200 and the two right heights plus one gap total 800. Swapping the right panels changes only their vertical positions.
- **Window ownership.** Prefer an existing unambiguous match. If two windows qualify, request a choice and leave both untouched until resolved. Initially report absent apps and offer launch. Bring selected windows forward and leave unrelated apps running. Never close documents to make room. Show a partial result if another window prevents the requested view.
- **Displays.** Start on one display and treat full size as the usable area excluding system bars. Check actual window frames after placement. Allow rounding only if containment and spacing hold. If an app refuses the required size or position, flag the failed placement and preserve the saved layout. On display removal, keep reachable items visible and flag missing placements without overwriting saved positions.
- **Terminal safety.** Test repeated switches, a retry after partial placement and an already busy shell. Avoid duplicate execution and never type a command into an unrelated or busy session. If the default terminal cannot accept a command safely, report that separately from window placement.
- **Browser safety.** Make current-tab replacement explicit in the editor. Skip ambiguous targets. Never silently substitute the default browser or tab mode. A deliberate fresh activation in new-tab mode opens one tab. Retrying a partial switch must never open a second copy of a tab that already opened successfully.
- **Rapid changes.** For A → B → C in quick succession, C wins. Delayed work from B must not reclaim focus. Surface blocked items and remedies without opening the full editor. Test denial of window control, a missing app and a window that refuses resizing separately.
- **Speed.** Proposed warm p95 from Skydive submission to acknowledgement ≤100 ms and to verified placement ≤500 ms. Measure 100 alternating switches on an agreed reference machine with three running windows on one screen, permissions granted. Record hardware, OS, failures and timeouts. Measure cold launch and page load separately. A slow network must not delay other placements.
- **Overhead.** Measure idle CPU, resident memory and wakeups for ten minutes with the editor closed. Repeat after several switches to check for growth. Set numerical budgets after a baseline is available.

## Feasibility findings

**Recommendation for review** — start with a direct Skydive action and offer a configurable global shortcut opening a small workspace picker. Keep desktop-wide typed commands experimental. No Skydive invocation contract was verified in the local sources. These findings come from documentation and source inspection. No live input interception, app control or latency tests were performed.

| Area | Evidence and implication |
|---|---|
| Global invocation | Electron registers accelerators while unfocused. Registration can fail if another app owns the shortcut. It does not recognize arbitrary text sequences. Detect conflicts and keep the Skydive action available. [Electron globalShortcut](https://www.electronjs.org/docs/latest/api/global-shortcut) |
| macOS typed commands | Glyphh Desktop's `src/main/overlay/keytap.swift` uses a native event tap, intercepts Return and posts backspaces. Its fallback trigger is `.drip`. This is evidence of a possible technique, not universal support for `.dip <workspace>`. Monitoring is permission-controlled and secure entry can block observation. [Apple input monitoring](https://support.apple.com/guide/mac-help/mchl4cedafb6/mac) · [Secure keyboard entry](https://support.apple.com/guide/terminal/trml109/mac) |
| macOS window placement | Electron controls its own windows. External windows need separate OS or app support. Evaluate Accessibility with user consent and check whether position and size are writable per window. Treat full-screen windows, other Spaces and modal dialogs as unverified. [Apple attribute checks](https://developer.apple.com/documentation/applicationservices/1459972-axuielementisattributesettable) |
| Browser tabs | Installed Chrome and Safari scripting dictionaries expose active/current tabs and tab URLs. This makes targeted automation plausible on macOS. Verify permissions, tab creation, window matching and profile behavior for each browser. Opening a URL alone gives no reliable tab guarantee. [Chrome tabs](https://developer.chrome.com/docs/extensions/reference/api/tabs) · [Safari permissions](https://developer.apple.com/documentation/safariservices/managing-safari-web-extension-permissions) |
| Windows (future reference only) | Native positioning is available within a session. Foreground activation is restricted even when movement succeeds. Test elevated apps and mixed display scaling separately. [SetWindowPos](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowpos) · [SetForegroundWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setforegroundwindow) |
| Linux (outside current scope) | Wayland generally restricts programmatic placement and focus even for Electron windows. Portal shortcuts do not grant general keyboard capture. Qualify each compositor separately and evaluate X11 independently. [Electron window limitations](https://www.electronjs.org/docs/latest/api/browser-window) · [Global shortcuts](https://www.electronjs.org/docs/latest/api/global-shortcut) |

### Decision test for typed commands

A foreground app may receive the prefix before recognition. Deleting it cannot undo autosave, chat notifications or a terminal action. Focus changes can send synthetic deletion to the wrong field. Key events may differ from composed text.

Before enabling this option, require explicit opt-in, one trigger owner, immediate disable, no persistence or transmission of unrelated keystrokes and no monitoring in protected contexts. In a later controlled trial, cover editors, chat, terminals, secure fields, input methods, cancellation, focus changes, permission denial and simultaneous Desktop use. Verify exactly one switch for a valid command, no accidental submission or deletion, no false activation and no input leakage. Exclude contexts that cannot meet these conditions. If reliable exclusion is infeasible, retain the picker alone for keyboard access.

## Later scope · built-in panels and extensibility

When introduced, built-in and custom panels will follow the same drag, persistence, spacing and containment rules as desktop app regions. These capabilities are deferred. The initial editor, switch flow and acceptance checks require no panel host, plug-in loader or extension specification.

- **R6 · Custom panels.** Users and developers should eventually be able to add panels against a published specification. A future acceptance check is to configure, display and remove a third-party sample without changing the controller.
- **Built-in panels.** Decide later which optional panels to include. Terminal assignments use the default installed app and require no custom terminal panel.
- **Proposed safeguards.** Define compatibility, settings validation, size limits, lifecycle and permissions. Reject incompatible panels clearly and isolate failures so desktop windows remain usable.

## Desktop app tools · release timing open

**R7 · Agent access.** LLMs and coding agents should be able to discover and use tools offered by added desktop apps. This is independent of panel support. Window placement alone grants no tool access. A future check would verify that an authorized agent can invoke a read-only tool and loses access when the grant is revoked or the app is removed.

Defer rendering and editing layouts through an MCP App. The standalone editor and Skydive creation workflow must work independently of an MCP App. MCP server adoption, timing and hosting remain open. Terminal starting commands do not depend on MCP.

## Decisions for review

1. **Initial scope** — On macOS, should the first release cover one display and ordinary windows in the current Space? Which apps and browsers must pass at launch? Should offline switching be required?
2. **Skydive** — how should Skydive request creation or switching and receive results? If a shortcut is used, who owns it? Are the proposed warm switch timings fast enough?
3. **Switch semantics** — should missing apps launch automatically? Should outgoing native windows minimize, stay behind or follow a per-workspace rule? How should multiple documents and browser profiles be identified?
4. **Desktop app tools** — when should agent access ship? Which apps already publish tools, which agents need them, and should grants follow the active workspace or the installed app? Decide MCP placement after clarifying those boundaries.
5. **Layout interaction** — should dragging work directly on native windows as well as in the editor? Should layouts enforce bounds continuously after manual window moves? Should the gap be adjustable, and should users be able to resize individual panels directly?
6. **Terminal behavior** — should a command run on explicit request, on first launch or when switching in with no live match? How should users select a saved session, identify an existing shell or tab, and choose whether to preserve it across switches? What confirmation is needed before running a saved command?

**Review gate** — agree on scope, failure behavior and acceptance targets before implementing the next slice.
