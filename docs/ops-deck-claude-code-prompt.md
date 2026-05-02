# Ops Deck v1 — Claude Code Kickstart Prompt

> Paste the section below into Claude Code at the start of the project, alongside the `Ops Deck v1 — Design Document` for full context. Adjust paths, repo name, and personal preferences before sending.

---

## Project kickstart prompt

You are helping me bootstrap a new project called **Ops Deck**, a desktop application for Linux that I am building from scratch. Before writing any code, read the design document I have shared with you (`Ops Deck v1 — Design Document`) end to end. Everything below is a summary; the design doc is the source of truth. If anything I say here contradicts the design doc, ask me which one wins before proceeding.

### What we are building, in one paragraph

Ops Deck is an Integrated Operations Environment (IOE) for Linux — a single desktop app that gives sysadmins and SREs a unified workspace combining SSH terminal sessions, embedded browser tabs, saved system definitions, and a global file shelf for transferring files between hosts. The v1 goal is to prove the core loop: open a workspace, SSH into systems, look at related web tools alongside, move files between hosts without typing scp commands, close the app, come back tomorrow, find everything where you left it.

### Hard constraints for v1

- **Target platform:** Debian 12 / Ubuntu 22.04, x86_64 only. Both X11 and Wayland.
- **Distribution:** `.deb` package and AppImage. No Snap or Flatpak.
- **Tech stack:** Electron, TypeScript, React, Tailwind CSS, xterm.js, node-pty, ssh2 (npm), Electron BrowserView, better-sqlite3, keytar (libsecret-backed), electron-builder.
- **Two pane types only:** terminal panes and browser panes. Nothing else.
- **One system type only:** SSH host. No Kubernetes, databases, Windows, or cloud accounts.
- **Layout model:** workspaces (named, persistent layouts) with tiled, non-overlapping recursive splits. Not a free-form canvas. Not floating windows.
- **File shelf is in scope** but only the minimum version (drag-and-drop, scp under the hood, no encryption, no dedup, no diff).
- **No native LLM pane.** Users run their preferred CLI in a terminal pane.

### What is explicitly out of scope

Read section 8.2 of the design doc and treat that list as a hard rejection list. If during development I propose anything from that list, push back and remind me it is deferred. The litmus test for any addition: does this help someone fix a broken system faster?

### How I want you to work

1. **Start with questions, not code.** Before generating any files, ask me clarifying questions about: my Node and Electron version preferences, monorepo vs single package, testing framework choice, linting/formatting preferences, and whether I want a CI pipeline scaffolded from day one. Do not assume — ask.

2. **Project structure first.** Once questions are answered, propose a directory layout for me to approve before generating any code. I want to see the structure as a tree with a one-line comment per directory explaining its purpose. Wait for my "yes" before writing files.

3. **Build in milestone order.** The design doc defines six milestones (M1 through M6). Work through them in order. Do not jump ahead. Each milestone has a defined exit criterion in the doc — verify it with me before moving on.

4. **Spike the risky things first inside each milestone.** Specifically: in M1, validate that Electron boots with our target Node version on Debian 12. In M2, before building the Add System modal, write a minimal SSH-connect-and-print-banner spike to confirm ssh2 + node-pty + xterm.js work together. In M3, prototype a single BrowserView resizing inside a React layout before building the full pane wrapper. The design doc lists these risks in section 10 — treat them as work to do, not warnings to ignore.

5. **Write tests as you go, but proportionally.** Unit tests for pure logic (SSH config parsing, layout tree manipulation, YAML serialization). Integration tests for things that cross the main/renderer boundary. No tests for trivial UI components. Aim for confidence, not coverage numbers.

6. **Persistence schema is load-bearing.** When you implement the workspace YAML schema and SQLite schema, version them from day one (a `schemaVersion` field on the YAML, a migrations table in SQLite). The design doc calls this out — please honor it.

7. **Define the broken-pane state explicitly.** When a workspace references a deleted system or a missing key file, the pane must render as a labeled error state with reconnect-after-fix and remove options. This is not an edge case to handle later; it is part of the schema.

8. **One language across the codebase.** TypeScript everywhere — main process, renderer, build scripts. No mixing in plain JS files unless there is a hard reason.

9. **No premature abstraction.** Two pane types in v1 means the pane interface should be designed to allow more later, but I do not want a plugin system, a generic pane registry, or a pane SDK in v1. Add the indirection only when the third pane type lands.

10. **When in doubt, ship the boring choice.** Stable, well-documented, widely-used libraries beat clever new ones. v1 is about reaching working software, not about resume-driven development.

### What I want you to deliver in this first session

Once we have agreed on the directory structure, generate the M1 skeleton:

- A working Electron app that boots cleanly on Debian 12.
- A React renderer with the basic chrome from the design doc's information architecture sketch: top bar with workspace switcher and "Add System" button, left sidebar with a placeholder systems tree, main area with placeholder tabs, right edge collapsible shelf panel (empty), bottom status bar.
- An in-memory workspace switcher (no persistence yet).
- Tailwind configured with a dark mode default.
- A SQLite database file created on first run at `~/.config/opsdeck/opsdeck.db` with empty tables matching the v1 schema for systems, workspaces, and shelf metadata.
- A README with setup instructions, dev commands, and a pointer to the design doc.
- Basic linting and formatting configured.
- A minimal smoke test confirming the app launches.

Do not implement SSH, the file shelf, browser panes, splits, or persistence beyond the empty SQLite schema in this first session. Those come in M2 and beyond.

### Things I want you to flag as you build

- Any place where the design doc is ambiguous or where you make a judgment call. Surface the call so I can correct it.
- Any library or dependency that has known issues on Debian/Ubuntu specifically (libsecret edge cases, native module compilation problems, etc.).
- Any time the work you are about to do would meaningfully expand v1 scope. Stop and confirm before proceeding.

### Things I do not want

- Cute mascots, marketing copy, or branding work. Just the engineering.
- Suggested features beyond the v1 scope, even good ones. Note them in a `FUTURE.md` if you must, but do not pitch them mid-build.
- Documentation that restates the design doc. The design doc exists; do not duplicate it.

Acknowledge that you have read the design doc and this prompt, then ask me your clarifying questions.

---

## Notes for me (delete before sending to Claude Code)

- Make sure the design doc is attached or that Claude Code has been pointed at it before sending the prompt.
- If running in a fresh repo, run `git init` first so Claude Code can commit incrementally.
- Consider doing M1 in one session, then starting a fresh session for M2 with the prompt above plus a "where we left off" note.
- If a question Claude Code asks reveals an actual gap in the design doc, update the doc rather than answering inline — the doc should stay the source of truth.
