# Ops Deck

Ops Deck is an **Integrated Operations Environment (IOE)** for Linux — a single
desktop application that gives sysadmins and SREs a unified workspace combining
SSH terminal sessions, embedded browsers, saved system definitions, and a
global file shelf for transferring files between hosts.

This is the v1 build, currently at **M1 (Skeleton)**. See
[`docs/Ops Deck v1 — Design Document.md`](docs/Ops%20Deck%20v1%20%E2%80%94%20Design%20Document.md)
for the canonical design.

## Status

- Target: Debian 12 / Ubuntu 22.04, x86_64.
- Pane types in v1: terminal (M2) and browser (M3).
- No K8s/DB/Windows/cloud, no LLM panes, no infinite canvas — see design doc §8.2.

## Prerequisites

- Node.js ≥ 22
- pnpm ≥ 10 (`npm install -g pnpm`)
- On Linux runtime: `libsecret-1-0`, `openssh-client`

## Getting started

```bash
pnpm install
pnpm dev        # launches the Electron app via electron-vite
```

## Common scripts

| Command                | What it does                                              |
|------------------------|-----------------------------------------------------------|
| `pnpm dev`             | Run the app in dev mode (HMR for renderer)                |
| `pnpm build`           | Compile main, preload, and renderer to `out/`             |
| `pnpm typecheck`       | Type-check both Node and web tsconfigs                    |
| `pnpm lint`            | Run ESLint                                                |
| `pnpm format`          | Run Prettier                                              |
| `pnpm test`            | Run Vitest unit tests                                     |
| `pnpm test:e2e`        | Run Playwright E2E smoke (requires `pnpm build` first)    |
| `pnpm package:linux`   | Build `.deb` and `AppImage` artifacts under `release/`    |

## Layout

```
src/
├── main/        # Electron main process (window, IPC, SQLite, future SSH/shelf)
├── preload/     # contextBridge — typed API exposed to the renderer
├── renderer/    # React + Tailwind UI
└── shared/      # Types and zod schemas used across processes
```

## Storage locations

Following the design doc §7.1:

- `~/.config/opsdeck/opsdeck.db` — SQLite metadata
- `~/.config/opsdeck/workspaces/*.yml` — workspace layouts (M4)
- `~/.local/share/opsdeck/shelf/` — shelf files (M3.5)
- Credentials in `libsecret` (via `keytar`) — never written to disk by us

On macOS dev, the same `XDG_*` paths are used under `$HOME` so the layout
mirrors production exactly.

## macOS development caveats

The product targets Linux only. Daily dev on macOS works for the Electron +
React + SQLite surface; the Linux-specific bits exercise on a Debian 12 VM or
in CI:

- `keytar`/libsecret has no real backend on macOS — feature-detect before
  calling, do not crash the app.
- `node-pty` and `ssh2` (M2) work on macOS for spike work.
- `.deb` and `AppImage` artifacts must be produced from a Linux runner.

## Design doc precedence

If anything in this README, code comment, or commit message contradicts the
design doc, the design doc wins. Update the doc instead of working around it.
