Ops Deck v1 — Design Document

Document status: Design draft, ready for engineering review.  
Target: v1 ship on Debian 12 / Ubuntu 22.04, x86\_64.

1\. Product Summary

Ops Deck is an Integrated Operations Environment (IOE) — a single application that gives SDEs, sysadmins, and SREs a unified workspace for the work they actually do day-to-day: SSH'ing into systems, pulling up dashboards and tickets, and moving files between hosts. Where IDEs unified editing, debugging, and source control around a project, Ops Deck unifies the work of operating a fleet of systems around persistent, named workspaces.

The v1 goal is narrow and deliberate: prove the core loop. Open a workspace. SSH into the systems relevant to that workspace. Look at the related web tools alongside. Move files between hosts without typing scp commands. Close the app, come back tomorrow, find everything where you left it.

Anything beyond that core loop — LLM panes, K8s integration, runbook capture, structured terminal output, team sharing — is explicitly deferred to later versions.

2\. Design Decisions and Rationale

2.1. Workspaces instead of an infinite canvas

An earlier design proposed a free-form 2D infinite canvas where panes could be placed anywhere. We rejected this for v1. A truly free-form canvas demands a lot of UX scaffolding (zoom, minimap, search, region labels, layout management) that does not directly help anyone fix a system faster. It also tends to get messy in practice — the user spends time arranging panes instead of fixing things.

Instead, v1 uses workspaces: named, persistent layouts that the user switches between. Each workspace is its own bounded environment with tiled panes. The "infinite" aspect is now how many workspaces you can have, not where panes live within one. Spatial memory still works ("the prod stuff is in the prod-incident workspace") but the chaos is bounded.

2.2. Tiled, non-overlapping layouts within a workspace

Within a workspace, panes tile. They never overlap. This is the i3 / tmux mental model. It avoids z-order management entirely and reinforces the "everything is visible and predictable" feel.

2.3. Electron, not Tauri

Tauri offers smaller binaries and lower memory use, but uses WebKitGTK for embedded webviews on Linux. Browser panes built on WebKitGTK have meaningful compatibility problems with modern web apps (Grafana, Datadog, cloud consoles), which are exactly the sites users will pin. Electron's bundled Chromium guarantees the same rendering engine across every user's machine and every site they pin.

Electron is also faster to develop in: one language across frontend and backend, larger ecosystem for SSH and platform integration. v1 is about shipping a working product, not optimizing binary size. A Tauri port may be considered for v2 once the product surface is validated.

2.4. SSH-only system type for v1

System types like Kubernetes, databases, Windows hosts, and cloud accounts each require their own connection model and pane UI. Including any of them in v1 doubles the surface area. v1 ships SSH only, which is sufficient for the majority of the target user's daily work. Other system types come in v1.1 and beyond.

2.5. LLM access via CLI in a terminal pane

Native LLM panes (with canvas-aware context, action affordances, etc.) are deferred. For v1, users who want LLM access run their preferred CLI (Gemini CLI, Claude Code, aichat, etc.) in a pinned terminal pane. This delivers most of the practical value with none of the engineering cost, and avoids building a generic chat pane that would be made obsolete by the eventual context-aware version.

2.6. File shelf is in scope, in minimum form

The file shelf addresses the "long complicated scp commands" pain that originally motivated the product. Without it, v1 would feel like a polished SSH client and nothing more. v1 ships a minimum viable shelf — global, drag-and-drop, no encryption or dedup — and defers the more sophisticated features.

3\. Target Platform

  \- Operating system: Debian 12 (bookworm) and derivatives (Ubuntu 22.04 LTS and later).  
  \- Architecture: x86\_64. ARM64 deferred to a later release.  
  \- Display server: X11 and Wayland both supported via Electron.  
  \- Distribution: .deb package and AppImage. No Snap or Flatpak in v1.  
  \- System dependencies: libsecret-1-0 (for credential storage via GNOME Keyring or KWallet), openssh-client (for fallback SSH spawning).

4\. Tech Stack

  \- Application shell: Electron (latest stable at start of development).  
  \- Frontend framework: TypeScript \+ React, Tailwind CSS for styling.  
  \- Terminal rendering: xterm.js, with the fit and search addons.  
  \- PTY layer: node-pty.  
  \- SSH library: ssh2 (npm) for in-process SSH connections, with a fallback path that spawns the system ssh binary via node-pty for users who want their existing agent / config behavior.  
  \- Browser pane: Electron BrowserView (preferred over webview tag for performance and supported lifecycle). One BrowserView per pane, with isolated session partitions so logins do not bleed between panes.  
  \- Local storage: better-sqlite3 for metadata, flat YAML files in \~/.config/opsdeck/ for workspace layouts.  
  \- Credentials: keytar (npm), backed by libsecret on Debian/Ubuntu.  
  \- Packaging: electron-builder for .deb and AppImage targets.

5\. Information Architecture

The main window has the following regions:

  \- Top bar: workspace name and switcher dropdown (left), "Add System" button (right).  
  \- Left sidebar (collapsible): tree of saved systems grouped by tag, plus a quick-connect entry. About 250px wide by default.  
  \- Main area: the active workspace's tabs and split panes.  
  \- Right edge panel (collapsible): the file shelf. Global — same content visible across all workspaces.  
  \- Bottom status bar: connection status, transfer progress, active pane count.

Rough layout sketch:

  \+-----------------------------------------------------------------+  
  | Ops Deck   \[Workspace: prod-incident v\]      \[+ Add System\]      |  
  \+-----------------------------------------------------------------+  
  | Systems   |                                              | Shelf|  
  |  v prod   | \+-------------------------+----------------+ | \---- |  
  |   db-1    | | tab: db-1 ssh           | tab: grafana   | | log1 |  
  |   web-1   | \+-------------------------+----------------+ | log2 |  
  |   web-2   | |                         |                | | dump |  
  |  v stage  | | $ tail \-f /var/log/...  |  \[ Grafana \]   | |      |  
  |   stage-1 | |                         |                | |      |  
  |           | |                         |                | |      |  
  | Quick:    | \+-------------------------+----------------+ |      |  
  |  \+ System |                                              |      |  
  \+-----------+----------------------------------------------+------+  
  | Connected to db-1 (10.0.1.5)   3 panes open   shelf 412MB / 5GB |  
  \+-----------------------------------------------------------------+

6\. Core Concepts

6.1. Workspaces

A workspace is a named, persistent layout. It contains a set of tabs and split panes with their state.

  \- Each workspace has: a name, an optional color, a layout tree, and a creation timestamp.  
  \- Workspaces persist across app restarts. Reopening the app restores the workspace that was active at close, with all panes recreated.  
  \- One default workspace called "Scratch" always exists and cannot be deleted.  
  \- A workspace overview screen, opened via Cmd+Shift+O, shows all workspaces as tiles with thumbnails of their layouts. Clicking a tile switches to that workspace.  
  \- Workspaces are also reachable via Cmd+1 through Cmd+9 for the first nine, and via the top-bar dropdown for all of them.  
  \- Soft cap: 50 workspaces. The cap exists to prevent pathological cases; it is not enforced as a hard limit.

6.2. Saved Systems

System definitions are global — they exist independently of workspaces and are available to open in any workspace.

  \- System type in v1: SSH host only.  
  \- Fields: display name, hostname, port (default 22), username, authentication method (key file path, SSH agent, or password), optional jump host (a reference to another saved system), tags (free-form strings).  
  \- The "Add System" button in the top bar opens a modal. The modal performs a connection test on save and shows a green check or red error inline.  
  \- On first launch, the app offers to import entries from \~/.ssh/config. Import is opt-in, not automatic.  
  \- Credentials are stored in libsecret via keytar. Key file paths are stored as plain paths in SQLite, not the key contents themselves. Passwords, when used, are stored in libsecret.  
  \- The sidebar tree groups systems by tag. Right-clicking a system offers "Open in current workspace" and "Open in new workspace."  
  \- A quick-connect path exists alongside saved systems for one-shot SSH that should not pollute the saved list.

6.3. Panes

v1 ships two pane types:

Terminal pane.  
  \- Backed by xterm.js with an SSH connection to a saved system, or a local shell for ad-hoc work.  
  \- SSH connections are multiplexed per host: opening a second terminal to the same host reuses the existing connection, so it is instant and does not re-prompt for credentials.  
  \- Scrollback buffer: 10,000 lines per pane, configurable in settings.  
  \- Standard features: copy and paste with Ctrl+Shift+C/V, in-pane search with Cmd+F, font size adjustment with Cmd+= / Cmd+-.  
  \- A "Reconnect" affordance appears prominently if the SSH connection drops.

Browser pane.  
  \- Backed by an Electron BrowserView.  
  \- Has a minimal chrome: address bar, back, forward, reload.  
  \- Each pane uses its own session partition by default, so logging into Grafana in one pane does not affect another. An option exists to use a "shared session" partition for cases where SSO should stick across panes.  
  \- URLs can be pinned to a workspace: opening that workspace recreates the pane with the pinned URL.

6.4. Layout

Within a workspace, panes are organized as tabs and recursive splits.

  \- Tabs across the top of the main area allow switching between panes when only one is visible.  
  \- Drag a tab onto the left, right, top, or bottom edge of an existing pane to split horizontally or vertically. Splits are recursive: a 2x2 grid is achieved by splitting twice.  
  \- Splits are resizable by dragging the divider.  
  \- Panes never float and never overlap. There is no z-order to manage.

6.5. File Shelf

The shelf is a global, persistent file holding area that bridges hosts. It is rendered as a panel pinned to the right edge of the app, collapsible, and visible from any workspace.

v1 shelf behavior:

  \- Drag a file path from a terminal pane onto the shelf: the app shells out to scp using the host pane's connection parameters and stores the file locally.  
  \- Drag a file from the shelf into a terminal pane: the file is scp'd to that host's current working directory.  
  \- Drag a local OS file (from a file manager) onto the shelf: the file is copied into shelf storage.  
  \- Each shelf item shows: filename, source host, source path, size, timestamp.  
  \- Right-click a shelf item: rename, delete, reveal in system file manager, copy local path to clipboard.  
  \- Storage location: \~/.local/share/opsdeck/shelf/ holds the files; SQLite holds metadata.  
  \- Default soft cap: 5GB. The status bar shows current usage. When usage exceeds 80% of the cap, a warning appears. v1 does not auto-evict; eviction is user-driven.  
  \- Jump host transfers reuse the host's saved jump host configuration (passing \-J to scp).

Explicitly deferred from v1: encryption at rest, content-addressed deduplication, cross-version diff, generated-output capture from command output, cross-host paste via Cmd+C/Cmd+V on highlighted paths, rsync with resume, ephemeral vs pinned distinction, provenance metadata beyond source host/path/time.

6.6. Command Palette

Cmd+K opens a fuzzy-search command palette. v1 commands include:

  \- Switch to workspace \<name\>  
  \- Open system \<name\> in current workspace  
  \- Open system \<name\> in new workspace  
  \- New workspace  
  \- Add system  
  \- Focus pane \<index\>  
  \- Toggle shelf  
  \- Toggle sidebar

7\. State Persistence

7.1. Storage layout

  \- \~/.config/opsdeck/opsdeck.db — SQLite. Stores: list of saved systems, list of workspaces, recent connections, command history per host, shelf metadata.  
  \- \~/.config/opsdeck/workspaces/\<workspace-name\>.yml — YAML. One file per workspace, holding the layout tree (splits, tabs, pane definitions).  
  \- \~/.local/share/opsdeck/shelf/ — flat directory of shelf files.  
  \- Credentials live in libsecret, never in any of the above.

7.2. Restore semantics

  \- On app launch: read all workspace metadata, restore the workspace that was active at last close, lazy-load other workspaces only when the user switches to them.  
  \- SSH connections do not persist across app restart. Reopening a workspace re-establishes connections using saved system definitions and libsecret-stored credentials. In-flight processes (such as a running tail \-f) are not preserved. This is an honest trade-off: pretending to preserve them without server-side support would break user trust on the first failure.  
  \- Browser panes restore to their last-visited URL.

7.3. Schema robustness

  \- The workspace YAML schema includes versioning from day one to allow forward-compatible migrations.  
  \- When a workspace references a saved system that has been deleted, the corresponding pane renders as a "broken pane" placeholder offering reconnect-after-fix or remove options. This state is defined explicitly in the schema rather than being an implicit error.

8\. Scope

8.1. In scope for v1

  \- Debian 12 / Ubuntu 22.04 .deb package and AppImage.  
  \- Add System modal: SSH only, libsecret credentials, optional \~/.ssh/config import, jump host support, connection test on save.  
  \- Workspaces: create, rename, delete, switch, overview screen with thumbnails.  
  \- Tabs and recursive splits within a workspace.  
  \- Terminal panes via xterm.js plus ssh2 (or fallback to spawned ssh).  
  \- Browser panes via Electron BrowserView with isolated session partitions.  
  \- File shelf, minimum version (drag/drop, scp under the hood, no encryption or dedup).  
  \- Layout persistence to YAML and SQLite, with a defined "broken pane" state.  
  \- Cmd+K command palette covering workspace switching, system opening, pane focus, and shelf/sidebar toggles.  
  \- Keyboard shortcuts for workspace switching (Cmd+1..9, Cmd+Shift+O for overview).

8.2. Out of scope for v1

  \- Native LLM pane (use a CLI tool in a terminal pane instead).  
  \- Kubernetes, database, Windows, and cloud account system types.  
  \- Sleep/wake of inactive panes.  
  \- Capture-to-runbook recording.  
  \- Snapshot-before-change for remote file edits.  
  \- Structured terminal output (JSON pretty-print, table sort, log timeline view, clickable errors).  
  \- Cross-pane interactions (click a hostname in a browser pane to open SSH).  
  \- Minimap, search across pane contents.  
  \- Shelf encryption at rest, dedup, diff, generated-output capture, cross-host paste.  
  \- Team sharing, sync across devices, export/import of workspaces or systems.  
  \- Pane-to-pane event bus.  
  \- macOS, Windows, and ARM Linux builds.  
  \- Themes and plugin system.

9\. Milestones

  M1 — Skeleton (2 weeks).  
    Electron app boots cleanly on Debian 12\. Sidebar renders systems from SQLite. Main area renders tabs with placeholder content. Workspace switcher works in-memory.

  M2 — Terminal pane (2 weeks).  
    Add System modal complete with libsecret integration. SSH connections established via ssh2. xterm.js rendering. Jump host support. Connection multiplexing per host.

  M3 — Browser pane (1 week).  
    BrowserView integration. Address bar, back/forward, reload. Per-pane session partitions.

  M3.5 — File shelf, minimum version (3 weeks).  
    Right-edge panel UI. Drag-and-drop to and from terminal panes. scp shelling. Local storage and SQLite metadata. Status bar capacity indicator. Right-click context menu.

  M4 — Splits and persistence (2 weeks).  
    Recursive splits with drag-to-split. Resizable dividers. YAML serialization of layouts. Restore on app start. Broken-pane state.

  M5 — Workspace overview (1 week).  
    Overview screen with thumbnails. Switcher dropdown. Cmd+1..9 and Cmd+Shift+O shortcuts.

  M6 — Polish and package (2 weeks).  
    Command palette. .deb packaging. AppImage. Basic user docs. Internal dogfooding.

  Total: \~13 weeks for one focused engineer who knows the Electron stack. Add 2-4 weeks of buffer for the team's actual ramp-up.

10\. Risks and Mitigations

  \- xterm.js rendering performance on large outputs. Mitigation: spike in week one with a baseline test (cat of a large log file). Consider alternative renderers if blocking.  
  \- libsecret on minimal Debian installs without GNOME Keyring or KWallet. Mitigation: detect and show a clear "install gnome-keyring or kwalletmanager" message rather than silently failing. Do not roll a custom credential store.  
  \- BrowserView lifecycle integration with React layout. Mitigation: prototype split-pane resizing with a BrowserView early to confirm it tracks position correctly.  
  \- Workspace YAML schema corner cases (deleted systems, moved key files, renamed workspaces). Mitigation: define the broken-pane state in the schema upfront and write tests for the migration paths.  
  \- Shelf disk usage growth. v1 only warns; does not auto-evict. Mitigation: clear status bar indicator at 80% and 100% of cap. Auto-eviction policy is a v1.1 feature.  
  \- Scope creep during development. Mitigation: every proposed addition during the build must pass the litmus test "does this help someone fix a broken system faster?" Use it ruthlessly.

11\. Naming and Framing

The product name is Ops Deck. The category label, used in marketing copy and external explanations, is IOE — Integrated Operations Environment. The parallel to IDE is intentional and useful: "VS Code is an IDE; Ops Deck is an IOE." This framing tells a technical user immediately what kind of tool this is and what to expect.

12\. Open Questions

  \- Should v1 ship with a basic theme system (light/dark mode) or defer entirely? Recommendation: ship dark mode only in v1, add light mode in v1.1.  
  \- Should we collect anonymous usage telemetry from day one? Recommendation: no telemetry in v1; revisit when there are more than a handful of users.  
  \- Is BrowserView the right call versus webview tag? BrowserView is the technically correct choice but layout integration is fiddlier. Plan to prototype both in M3 and pick definitively.  
  \- Should the shelf have an "undo delete" within some grace period? Not in v1; revisit if users report accidental deletions.