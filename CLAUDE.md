# herdr-ben

My own extension for the **Herdr app** (desktop app, `herdr-app`): a fork of
**Over9k v0.2.1** (https://github.com/herunan/herdr-over9k, MIT — `LICENSE-over9k`),
trimmed and changed to my taste. This repo is the source of truth; the app reads
from `~/.config/herdr-app`.

## The Herdr app's own guide
`~/.config/herdr-app/AGENTS.md` (rewritten by the app on every start) explains layouts,
mods, keys and commands; the type files there are the API truth: `herdr.d.ts`
(app data + commands) and `gpui-kit.d.ts` (UI elements). Read the relevant section
before changing anything. Setup notes for this machine: `~/.config/herdr-app/AGENTS.local.md`.
How Over9k is meant to look and behave: `docs/over9k-RECIPE.md`.

## What's in here
| Path | What |
|---|---|
| `layouts/ben.json` (+ `ben.svg`) | My layout: Over9k's layout with my theme, without the To-do and Timeline panels. Switch: `ctrl-shift-l` or `herdr-app do layout.switch '{"name":"ben"}'` |
| `mods/over9k*/` | The Over9k fork — **same folder names as upstream** (the mods reference each other, shared state `over9k.*`, data paths and the Claude status line by these names; renaming would break them silently) |
| `mods/claude-usage/` | Claude plan-limit card above the sidebar footer (140 px block `claude-usage` in `layouts/ben.json`), from PostHog/herdr (MIT — `LICENSE-posthog-herdr`, description `docs/claude-usage-RECIPE.md`). Keep the folder name: Connect finds itself in the statusline command by `/mods/claude-usage/tap.sh`. Windows patch in `data.js`: all shell calls via Git's `sh.exe` (`SH`), forward-slash paths. Data: `~/.config/herdr-app/data/claude-usage/sessions/` |
| `mods/ben-*/` | Mods I add myself (none yet) |
| `keys.ben.json` | Key sections merged into the app's `keys.json` by `install.sh` (currently Over9k's own bindings) |
| `docs/over9k-RECIPE.md` | Upstream's description of the layout |
| `install.sh` | repo -> app: layouts, every mod in `mods/` (app's `jsconfig.json`/`*.d.ts` kept), keys merge, then `herdr-app check` + status |
| `collect.sh` | app -> repo: live edits of the layouts/mods in this repo, plus new `mods/ben-*` |

## Changes vs. upstream 0.2.1
- To-do and Timeline removed: no `todos`/`prompts` blocks in `layouts/ben.json`; their
  buttons removed from `mods/over9k-tabs/main.js`. (`over9k-todos`, `over9k-prompts` still
  in `mods/` but unused; Options still has their pages.)

## Rules
- Never re-run upstream's `install.sh`/`install.ps1`: it would overwrite this fork in the app.
  Upstream updates: diff a fresh clone against `mods/` and merge by hand.
- The fork's `over9k*` mods also serve the app's original `over9k` layout (same names).
- Windows: Herdr's `exec("sh", …)` can't find Git's `sh` (not on the Windows PATH), so
  Over9k Options switches that run `setup.sh` fail silently. Run `setup.sh` by hand
  (`sh mods/over9k-options/setup.sh status on <mods dir>`) or fix that call.
- After every change: `sh install.sh` (it runs `herdr-app check` and shows errors),
  then look at it in the app (`herdr-app shot` for a screenshot).
- Escape hatch if the window breaks: `ctrl-alt-shift-escape` (back to `main`).
