# layouts · SQLite model v2

[Requirements](README.md) · [Executable schema](../src/model/schema.sql) · [Tests](../test/model.test.js)

The current target is macOS alongside Skydive. This slice stores local configurations and retains Windows record compatibility for future use. A workspace owns a set of rectangular placements. Each placement carries one external app assignment and its settings. The same app can appear in multiple workspaces without sharing its URL, command or geometry.

## Relationships

```mermaid
erDiagram
    WORKSPACES ||--|{ PANELS : contains
    WORKSPACES {
        TEXT id PK
        TEXT name
        TEXT name_key UK
        TEXT platform
        TEXT display_id
        TEXT mode
        INTEGER x
        INTEGER y
        INTEGER width
        INTEGER height
        INTEGER gap
    }
    PANELS {
        TEXT workspace_id PK,FK
        TEXT id PK
        INTEGER x
        INTEGER y
        INTEGER width
        INTEGER height
        TEXT kind
        TEXT app_ref
        INTEGER config_version
        TEXT config
    }
```

## Tables for review

Both tables use SQLite STRICT typing. Fields are required unless marked nullable. IDs are stable, caller-supplied strings. Names can change without changing identity.

### workspaces

| Column | Type | Meaning and constraints |
|---|---|---|
| id | TEXT PK | Stable workspace identity |
| name | TEXT | Trimmed display name |
| name_key | TEXT UNIQUE | Indexed lookup by trimmed, NFC-normalized, lowercased name |
| platform | TEXT | `darwin` or `win32` for all assignments in this workspace |
| display_id | TEXT | Opaque local display reference |
| mode | TEXT | `full` or `custom` |
| x, y | INTEGER each | Global top-left in logical pixels. Negative coordinates are valid |
| width, height | INTEGER each | Positive saved dimensions for both modes |
| gap | INTEGER | Positive minimum separation between neighboring panels in logical pixels |

### panels

| Column | Type | Meaning and constraints |
|---|---|---|
| workspace_id | TEXT FK | References workspaces.id, cascades on delete |
| id | TEXT | Together with workspace_id forms the primary key |
| x, y | INTEGER each | Nonnegative offsets from the workspace top-left |
| width, height | INTEGER each | Positive panel dimensions in logical pixels |
| kind | TEXT | `app`, `browser` or `terminal` |
| app_ref | TEXT nullable | Single application reference. Required for app and browser, null for the default terminal |
| config_version | INTEGER | Version of the configuration for this kind. Currently 1 for each kind |
| config | TEXT | JSON object for this placement. Exposed as a plain object by the model |

### Selecting the application

On macOS, choosing an installed application writes its absolute bundle path (for example `/Applications/Visual Studio Code.app`) into `app_ref`. Existing bundle IDs such as `com.microsoft.VSCode` remain valid. Choosing a new target replaces that value. The model rejects a second path or ID in the configuration. A terminal always uses the system default.

The `win32` record format retains drive-qualified executable paths such as `C:\Program Files\Editor\Editor.exe`. These are strings for future compatibility. Validation checks syntax only. No filesystem lookup, picker, process launch or native Windows integration is included.

### Configuration by placement

| kind | config_version | Example config | Rules |
|---|---|---|---|
| app | 1 | `{}` | No extra settings yet. Identity belongs in app_ref |
| browser | 1 | `{"url":"https://example.org","tab_mode":"new"}` | Both keys required. HTTP(S) destination and either current or new |
| terminal | 1 | `{"start_command":"agent resume session-42"}` | Optional nonblank string. Use `{}` to clear it |

```mermaid
flowchart LR
    A["Email / docs"] --> B["browser · version 1"]
    C["Development / docs"] --> D["browser · version 1"]
    B --> E["app_ref = com.apple.Safari"]
    D --> F["app_ref = com.apple.Safari"]
    B --> G["url = https://mail.example.org · tab_mode = current"]
    D --> H["url = https://docs.example.org · tab_mode = new"]
```

Each row owns its own JSON. Editing one placement leaves other uses of the same app untouched. The model rejects unknown keys, mismatched kinds, unsupported versions and legacy top-level settings. SQLite checks JSON shape and core assignment rules. Store reads and writes apply the full key and value checks.

Commands and URLs are plain text. Avoid embedding credentials. Starting or resuming via a command is separate from preserving a running session. No commands execute here. No live window handles, session state, built-in panels, extensions or MCP records are stored.

### Upgrade from SQLite v1

The [migration](../src/model/migrate-v1.sql) retains IDs, references and bounds. It moves browser URL and tab mode into JSON and omits a null terminal command. The flat settings columns are removed. The store validates all upgraded workspaces before committing. Invalid records roll back the whole upgrade, leaving the original file at v1. The database version and each kind's configuration version evolve independently.

### Future editor direction

Use the kind and version to look up supported keys, expected types, labels, choices, required flags and defaults. Bind reusable controls to the placement's key-value pairs, including optional keys absent from the saved object. A new setting using a supported control should need only a field definition and validation tests. A new interaction may need a new control. Keep the app picker bound directly to `app_ref`. Validate on save and surface unsupported versions without silently rewriting them. No editor is implemented here.

## How a move changes the data

Development uses the example dimensions from the requirements. Panel coordinates stay relative to the workspace even on a display with a negative origin. Only the two highlighted positions change during this example swap.

```mermaid
flowchart TB
    W["dev · 1200 × 800 · gap 8"]
    W --> A["editor · app · 800 × 800"]
    W --> B["docs · browser · 392 × 396"]
    W --> C["shell · terminal · 392 × 396"]
    A --> D["(0, 0) unchanged"]
    B --> E["(808, 0) → (808, 404)"]
    C --> F["(808, 404) → (808, 0)"]
    style E fill:#ffefb5,color:#222
    style F fill:#ffefb5,color:#222
```

- **R8–R11.** The model accepts signed 32-bit logical coordinates and positive 32-bit sizes. All panels must fit within the saved rectangle. Each pair must have at least the gap along one axis. The example uses 8. There is no forced outer margin.
- **R9–R10.** `reposition(workspace, moves)` takes a list of panel IDs and new x/y coordinates. It validates the final arrangement as a unit. Discard the returned copy to cancel. Save to persist. Drag gestures, drop policy and window control remain outside this slice.
- **R1–R4.** `new WorkspaceStore(path)` opens a dedicated local file. Use `save(workspace)`, `get(name)`, `list()`, `delete(id)` and `close()`. Saving updates by ID and replaces that workspace's panels in one transaction. A failed insert restores the old name and all prior rows. Reads return panels top to bottom, then left to right. Missing names return undefined.
- **R5 and R12.** SQLite checks the assignment combinations above. The store validates names, URLs, nonempty panel sets and geometry. Use the store for writes because direct SQL can bypass cross-row checks. Database identity is LAYT, version 2. Unknown versions are refused.

## Decisions for review

One display and platform per workspace, at least one assigned panel, globally unique normalized names and HTTP(S) destinations are initial choices. Empty space needs no row. A full workspace retains the last saved bounds. Adapting to a display change, checking real app minimum sizes and matching multiple windows need platform input later. The model makes no prediction that the OS will accept a placement.

## Desktop reuse review

Inspected the local `desktop` checkout at `9079c28` and its 12 reachable commits. The relevant layout files trace to the initial release `6fdbc81`. No Desktop source or uncommitted edits were copied.

| Desktop path or history | Decision |
|---|---|
| `src/renderer/help/workspace-grid.ts`, `test/main/workspace-grid.test.ts` | Adapt the tested idea that configuration travels with an item. Preserve each panel's dimensions during a move. Desktop's grid validation requires an agent and rejects native apps. |
| `src/main/layout-manager.ts`, `src/main/stores/layout-store-db.ts`, `src/main/local-db.ts` | Keep named lookup and per-item settings. The manager uses member-library records and a separate SQLite store serializes grids as JSON. Dedicated relational rows allow local constraints and independent IDs. |
| `src/main/app-resolver.ts`, `src/main/screen-layout.ts` | Revisit platform-specific launch references later. The screen code handles Desktop's own rail and the available history contains no earlier docking implementation to restore. |
| `65dbf39`, `scripts/postinstall.mjs` | Desktop needed native SQLite binary installation. Electron 42.11.18 exposes Node's built-in SQLite in the tested runtime, so this slice has no native database package to rebuild. |

## Verification

Run `npm ci`, `npm test` and `npm run test:electron` from layouts with Node 24 or later. The Node suite gates lines, branches and functions at 100% for the model JavaScript. SQL is exercised against real in-memory and file databases, including constraints, rollback and reopening. The Electron suite runs the same tests under Electron's bundled Node without launching a UI. The [workflow](../.github/workflows/model.yml) retains both macOS and Windows jobs for model compatibility. Running Windows-format fixtures on macOS does not verify a Windows runtime. Neither suite automates other applications.
