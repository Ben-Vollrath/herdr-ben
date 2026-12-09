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
| `layouts/ben.json` (+ `ben.svg`) | My layout: Over9k's layout with my theme, without the To-do and Timeline panels, with better-sidebar's list instead of Over9k's (`over9k` mod unused in `ben` now), the `usage-limits` status bar and `better-alerts`. Switch: `ctrl-shift-l` or `herdr-app do layout.switch '{"name":"ben"}'` |
| `mods/over9k*/` | The Over9k fork — **same folder names as upstream** (the mods reference each other, shared state `over9k.*`, data paths and the Claude status line by these names; renaming would break them silently) |
| `mods/usage-limits/` | Plan limits on the right of the status row (block `usage-limits`, weight 2.2, beside `workspace-status` in row `status-row` of `layouts/ben.json`), hover for the full panel, ⚙ for what the bar shows. From nozikov/herdr-usage-limits @ 0ea724c (MIT — `LICENSE-herdr-usage-limits`, description `docs/usage-limits-RECIPE.md`, upstream's `test/` left out). Nothing on a timer: limits come from the file Over9k's Claude status line writes on every Claude event (`~/.cache/over9k/usage/claude.json`, watched); `claude`'s internal `get_usage` (no model call, ~3 s) only runs when the mod loads and on ↻, for the plan and the per-model weeklies. "This session" is read on focus change and Claude events (≤ 1 per 10 s). Layout prop `providers: ["claude"]`: the Codex/OpenCode/Pi/Antigravity helpers never run. Changes, see below. Prefs and readings live in Herdr's shared state (`usage-limits.*`), no data folder |
| `mods/issues/` | GitHub issues side panel (block `issues` in `panel-body` of `layouts/ben.json`), from jankeesvw/herdr-issues @ 15ffaad (MIT — `LICENSE-herdr-issues`, description `docs/issues-RECIPE.md`). Changes: folders without a GitHub repo are remembered (localStorage `misses`) instead of asking `gh` on every space switch (seconds each on Windows, made typing lag); a "Check again" button in the "No repository yet" view asks anyway. And a space whose own folder has no GitHub repo shows none (`folderMiss` in `pick()`); upstream kept the space's last repo, so a terminal once in another repo left that repo's issues showing for good. Each list row also shows, under the title, its labels (small chips), "opened … by …", "updated …" (GitHub's `updatedAt`: any comment, label or edit), the comment count and up to 3 assignee avatars. Hovering a date shows its exact local time (`row`/`meta` in `main.js`; `labelChip(…, small)`, `avatar`, `stamp` exported from `viewer.js`). The filter also matches label names. Needs `gh` logged in. Its button is drawn by `over9k-tabs` (not upstream's `issues-button` block). Data: `~/.config/herdr-app/data/issues/` |
| `mods/herdr-md/` | Markdown viewer pane, from ryanthedev/herdr-md @ 0feca76 (MIT — `LICENSE-herdr-md`, description `docs/herdr-md-RECIPE.md`, keys and options in upstream's README). Not a layout block (`place: none`): it opens as a split — `ctrl-shift-m` (picker), or `mdh open FILE` / `mdh pick` from a shell. Agents drive it with `mdh hl/focus/clear/sel` (Python; `install.sh` writes the launchers `~/.local/bin/mdh` + `mdh.cmd`). Windows layer at the top of `main.js`, see below. Math/Mermaid: first figure runs `npm install` in the app's `mods/herdr-md/render/` (~400 MB; Mermaid uses the installed Chrome). Videos need `ffmpeg` (not installed). Data: `~/.cache/herdr-md/`, rendered figures and image copies in the app's `mods/herdr-md/.cache/` |
| `mods/ben-files/` | Clone of the app's built-in `files` mod 0.1.18 (`mod.clone`), used by the `files` block in `layouts/ben.json` (block id unchanged, so Over9k's Files button still works). One change, top of `show()`: clicking a local `.md`/`.markdown`/`.mdx` file opens it in herdr-md (in place if the tab has exactly one viewer, via shared `herdr-md.open`; else a split to the right) instead of the text preview. Clones never update: compare with the app's `mods/files` after Herdr updates |
| `mods/better-alerts/` | Windows notifications when an agent needs you, or finishes while you aren't looking (title, tab, and the question or how its reply began, read with `hc read`); a click opens that agent and brings Herdr forward. From munza/herdr-mods @ 35425e6, `better-alerts/` (Apache-2.0 — `LICENSE-munza-herdr-mods` + `NOTICE-munza-herdr-mods`, description `docs/better-alerts-RECIPE.md`). Runs as the empty floating block `better-alerts` at the root of `layouts/ben.json`. Herdr's own sound and in-window toast stay. Settings (`alerts.blocked`, `alerts.done`) in the app's installed `mod.json`. Windows support is ours, see below |
| `mods/better-sidebar/` | The sidebar list of `ben` (since 2026-11-26, replacing Over9k's): the `spaces` block on better-sidebar's `lists` view (Spaces/Agents tabs: branch beside each space, PR badge via `gh`, worktrees nested, tabs under each space). From munza/herdr-mods @ 35425e6 (Apache-2.0, see above; description `docs/better-sidebar-RECIPE.md`). Changes (lists view only, marked `herdr-ben`): sessions named by the terminal's live title (`settings.agent_name: "title"` in our `mod.json`); a space folds its sessions away (chevron, localStorage `spaces.folded`; folded it shows their count and the space's status; next-agent keys still include them); a session shows the PRs it created, not the space and not its folder's branch (`views/own-prs.js`: the sidebar's PR icon, coloured by the most urgent PR, with `#n` for one or the count for several; resting on it opens a card listing each PR's repo, number, state and title, a click opens it; most urgent first; who made which PR: the PostToolUse hook `plan/pr-hook.sh` notes each `gh pr create` in `~/.cache/claude-pr/<terminal>` (`s <session>`/`pr <owner/repo>#<n>`), shown while the terminal runs one of those sessions, compact/resume keep them, `/clear` doesn't; read with `gh pr view` ≤ 1/min, merged/closed ones once; PRs made before the hook or by hand show nowhere); Over9k's session actions in `views/session-actions.js`: + on a hovered space (`over9k-new-menu` with `space`: no switch until a session is made), right-click on a session (`over9k-menu`), x on a hovered session (closes, asking first via `views/close-plan.js`, copied from `mods/over9k/`). The header + (New space) opens the system folder picker (`pickFolder`): a folder with a space shows it, else `space.new` there named after the folder; cancel does nothing (machine headers' + unchanged). Quick access (`views/quick.js`): chips (the space's own avatar) at the bottom of the lists view (both tabs); right-click = Claude Code in a new worktree: Herdr's `worktree` mod with `{space|folder, branch: claude/<YYYYMMDD-HHMMSS>, tab, argv}` makes branch + checkout (`~/.herdr/worktrees/<repo>/<branch>`, from the main checkout's HEAD) and a space nested under the repo's, Claude as its first tab; left click = new Claude Code tab in that space (`knownAgents()`'s `run`, as the new menu starts it) and the space shown; a closed space reopens for its folder (`space.new` with Claude). Added/removed with the star on a hovered space, removed with a chip's x; kept by folder + machine in localStorage `quick.spaces` (file: the app's `data/better-sidebar/store-*.json`), each with its space's avatar colour (`updateColors` → `keepColors`), so a closed space keeps its colour there and gets it back when it opens again. Icons `plus`/`close`/`star`/`star-filled` are the mod's own. Upstream's 78 tests + 13 of ours pass (their UI stub made strict: an element has one parent, as in Herdr) (tests not copied here). Measured ~35 `git` + 3 `gh` starts per minute (15 s Git re-check per space while Herdr is in front; PRs ≤ 1/min per checkout), before session PRs: under the lists view the folder PR lookups no longer run, only `gh pr view` per open PR of a live session. `"settings": { "pull_request_status": false }` in the installed `mod.json` stops the `gh` calls. Plan card (`views/plan.js`, lists view only): hovering a Claude session row (also a sub-agent's) shows its task list as a vertical flow (done / spinning / waiting, progress bar, changes fade in), and the row shows "done/total" while unfinished. A `Popup` with its own hover delays (a `HoverCard`'s box around the trigger doesn't take the row's width). Claude deletes a list once all is done; the card keeps it (in memory) as done until the next plan or `/clear`. Data: Claude Code's own task files `~/.claude/tasks/<session>/<id>.json` (tools `TaskCreate`/`TaskUpdate`, off by default for this model: env `CLAUDE_CODE_ENABLE_TODO_TOOLS=1`) and `~/.cache/claude-plan/<terminal>.json` (session of each Herdr terminal, from the SessionStart hook `plan/session-hook.sh`); both folders watched, files read by id, no exec. Claude Code's background sessions (`/resume` of one "running in the background"): their worker runs hooks and status line with the env of whichever terminal started Claude's daemon, so both hooks skip them (`CLAUDE_BG_SESSION_CREDENTIAL` set, or a job folder `~/.claude/jobs/<first 8 of the session id>`); a terminal whose title and folder match exactly one live worker (`~/.claude/daemon/roster.json`, name/session/cwd from `~/.claude/jobs/<short>/state.json`) shows that session's plan instead of the hook's mapping. Their PRs show nowhere (`claude-pr` is per terminal) One-time `sh mods/better-sidebar/plan/setup.sh` (after install; `off` removes) puts the env var and both hooks (SessionStart `plan/session-hook.sh`, PostToolUse `plan/pr-hook.sh`) in `~/.claude/settings.json` (backup `settings.json.before-plan`); sessions started before it get it on `/clear` or restart. Also does what Over9k's sidebar did beyond its list (`views/lists.js` `over9kDuties`): the commands `better-sidebar.switcher` / `.close-tab` / `.close-pane` (keys in `keys.ben.json`) and shared `over9k.recentAgents` for `over9k-switcher`. Not taken over (they fall back): Over9k's projects list (`projects.*` for new-menu/search), `terminals.last` (tabs), `over9k.panelView` (agent output views) |
| `mods/ben-worktree/` | Clone of the app's `worktree` mod 0.1.18 (`mod.clone`): the New/Open/Remove worktree dialog, opened by `over9k-menu`, `over9k-new-menu` and better-sidebar's quick chips (right-click). better-sidebar's right-click on a space opens `over9k-menu` (prop `lists: false`: no Pin to list) instead of Herdr's `menu`, so its Remove worktree comes here too. Fix in `remove()`: upstream waited only for the space's own terminals, so a dev server an agent started with `hc run` (a child terminal, outside the space's tabs, ending after its parent) still held a file when `git worktree remove` ran; git then unregistered the worktree, left half the folder and said "Directory not empty". Now it waits for the children too (`family()`, by `parent`). Children `hc run` starts don't end with their parent (`die_with_parent: false`; a dev server stayed live and the removal timed out after the space was already closed), so it ends them itself with `terminal.kill`, plus any hidden live terminal whose folder is inside the checkout (local only; also when the dialog is opened again after the space is gone; terminals shown in another space's pane are left alone). If git unregistered the worktree but left its folder, deletes the rest (`wipe()`: PowerShell `Remove-Item` for `C:/…`, else `rm -rf`) every second for up to 15 s. Clones never update: compare with the app's `mods/worktree` after Herdr updates |
| `mods/ben-resume/` | Claude sessions come back after a reboot (since 2026-12-09). Herdr's core brings a lost terminal back as a bare shell in its last folder (same address, space, tab) and never re-runs its program. This mod (empty floating block `ben-resume` in `layouts/ben.json`, no UI) notes per terminal where Claude runs: `{session, pid}` in localStorage `running` (file: the app's `data/ben-resume/store-*.json`); pid = the terminal's root shell (`hc get --json`), session from `~/.cache/claude-plan/<terminal>.json` (better-sidebar's SessionStart hook). When a noted terminal shows its bare shell again: same pid = Claude was ended by hand, note dropped; other pid = the shell is new (recovered), so it types `claude --resume <session>` there once (`hc send`). Passes every 10 s for 3 min after the app starts, then every 30 s; `hc get` only for terminals whose Claude state changed (and every noted one on the first pass). An ended terminal's note goes only after 2 min ended and not in the first 3 min (the core may still be bringing it back). Local terminals in a space only, no sub-agents. Only sessions it saw running are resumed; a Claude never given a message has no transcript ("No conversation found"). Log of what it did: the app's `data/ben-resume/log.txt` (last 200 lines). Killing a terminal's shell doesn't simulate a reboot (the core counts it as an exit); the resume path was tested by calling `look()` from Node with a faked note |
| `mods/ben-*/` | Mods I add myself |
| `keys.ben.json` | Key sections merged into the app's `keys.json` by `install.sh` (Over9k's bindings, now sent to better-sidebar: `ctrl-tab` `better-sidebar.switcher`, `ctrl-shift-w`/`x` `better-sidebar.close-tab`/`close-pane`; plus `ctrl-shift-m` = herdr-md picker; upstream's `cmd-shift-o` is taken by `pane.split:right` here) |
| `docs/over9k-RECIPE.md` | Upstream's description of the layout |
| `install.sh` | repo -> app: layouts, every mod in `mods/` (app's `jsconfig.json`/`*.d.ts` and runtime `.cache/`/`node_modules/` kept), keys merge, `mdh` launchers, then `herdr-app check` + status |
| `collect.sh` | app -> repo: live edits of the layouts/mods in this repo, plus new `mods/ben-*` (without `.cache/`/`node_modules/`) |

## Changes vs. upstream 0.2.1
- To-do and Timeline removed: no `todos`/`prompts` blocks in `layouts/ben.json`; their
  buttons removed from `mods/over9k-tabs/main.js`. (`over9k-todos`, `over9k-prompts` still
  in `mods/` but unused.)
- `over9k-options` (Help & options), named "Extension Settings" (its title and the
  footer entry in `over9k-footer`), trimmed to what `ben` uses: Options has Session
  footer (Claude's status line only; the switch runs `setup.sh` through Git's
  `sh.exe` on Windows, so it works now), Closing (`askIdle`), Look, Logo. Help has
  Resume and Session footer. Gone: Folders and setup mode (`props.setup` from the
  unused `over9k` mod is ignored), Space/Agent/Subagent rows, Usage, To-do,
  Timeline, Antigravity, hand-off, Over9k's own updates (they'd pull upstream over
  this fork), `folder-pick.js`. Old keys stay unused in shared `sidebar.options`.
- Over9k's usage block (`usage`, mod `over9k-usage`) removed from `layouts/ben.json`;
  `usage-limits` in the status row replaces it. (`over9k-usage` still in `mods/` but
  unused in `ben`.) The earlier `claude-usage` sidebar card (PostHog/herdr) was removed
  2026-11-26, its `tap.sh` taken out of the Claude status line (backup:
  `~/.claude/settings.json.before-usage-limits`); it's in git history before that.
- `over9k-new-menu` (Windows): Add spaces → Select manually / Scan run through Git's
  `sh.exe` (helper `sh()`, HOME from `home()`), paths come back as `C:/…` (`fwd`);
  Scan reads Claude's folders with one `grep` instead of a loop (18 s → 1 s).
  Its other `exec("sh")` calls (past sessions, remote) are unchanged.
  Prop `space` (an id; better-sidebar's + on a space sends it): the menu is for that
  space without showing it; a new terminal/agent tab goes there and only then is the
  space selected (`shownSpace()`); Esc leaves the shown space as it was. Without the
  prop: the shown space, as upstream.
  Agents list: Herdr's `knownAgents()` takes 1–2 s on Windows (one PowerShell
  `Get-Command` per known agent name) and caches only a minute, so the menu showed
  "Checking installed agents…". The last list is kept per machine in shared
  `over9k-new-menu.agents`, shown at once and replaced when the check returns.
- `over9k-tabs`: an Issues button (`issue.svg`) after Files and Changes when the
  layout has an `issues` block; its `init` adds `issues` to shared `workspace.panels`.
- `over9k` (Windows): it compares folders with `/` only, while Herdr mixes `C:\…`
  (home, a pane's live folder) and `C:/…` (spaces from new-menu, git, hc). So
  `spaces()`, `panes()`, `terminals()` and `home()` are wrapped at the top of
  `main.js` to give local folders as `C:/…` (`slash`); otherwise a terminal in a
  space's folder missed its space and got a second row of the same name.
- `over9k-options/setup.sh`: the Claude status line is set without `refreshInterval`
  (upstream: 5). Re-running it every 5 s in every session started ~25 Git-bash programs
  per run; under load runs took minutes and piled up (140+ `sh`). It now runs on
  Claude events only; the footer countdown doesn't tick while a session is idle.

## Changes vs. upstream herdr-md (0feca76) — Windows layer, top of `mods/herdr-md/main.js`
Upstream is macOS-only. For local calls (`on` empty; remote machines unchanged), the
wrapped `exec` sends `sh` and the Unix tools (`mkdir test cp mv rm wc stat id find`)
through Git's `sh.exe` via `sh()`, turns BSD `stat -f` into GNU `-c`, `sips` into
Git's `file` (image size), `pbcopy` into `/dev/clipboard`, `open` into `explorer.exe`
(links in the browser; files shown in their folder, never launched). `home`,
`appHome`, `props`, `focused`, `shared` give `C:/…`; `readTextFile` turns CRLF into
LF (marked drops `\r`, which shifted every gutter line number). Flash texts say
"Explorer" instead of "Finder"/"QuickTime".

## Changes vs. upstream usage-limits (0ea724c)
- `io/sh.js`: upstream falls back to Git's `sh.exe` only when the error says
  "cannot run"; this Herdr says "cannot start sh: program not found", so on Windows
  every helper failed. It now matches `/cannot (run|start)/`.
- Watched, not polled (upstream: `claude` every 5 min, the session every minute, the
  other providers hourly). `io/saved.js` reads Over9k's status-line file into a report
  (source "Claude Code status line", observed at the file's `at`, so it dims after
  15 min without Claude activity). 5h/weekly come from the file; within the same window
  the higher percent stands (`claude` rounds, the line may not); per-model weeklies and
  the plan are kept from the last `claude` reading while their window runs. `main.js`:
  `watchLine`/`applyLine`/`readSessionSoon`, and `tick` skips Claude and the session
  while the file is there. Without the file (status line off) it polls as upstream.
  Only for a single Claude account (no `claudeAccounts`). `providers/index.js`: the
  `providers` prop. Needs Over9k's status line on (Options › Session footers › Claude Code).
- Verified with upstream's tests (in their repo, not copied here) plus 7 tests for the
  file mode: same 43 Windows-only helper-test failures as unmodified upstream, no others.
- Not fixed, unused here: `helpers/codex-limits.sh` (`… | head | while … break`) and
  `session.sh`'s Pi/OpenCode peers (`ps | awk '{ exit … }'`) pipe into readers that quit
  early (see Rules). Fix them before installing Codex, OpenCode or Pi. Those paths also
  need `lsof`/`sqlite3`, which Git doesn't ship.

## Changes vs. upstream better-alerts (35425e6) — Windows support
Upstream does nothing on Windows. `main.js` adds a `windows` branch: the toast goes
through `windows/toast.ps1` (PowerShell 5.1, WinRT `ToastNotificationManager`; all text
as one base64 UTF-8 JSON argument), under Herdr's Start-menu app ID (`Get-StartApps`,
once per load; PowerShell's ID as fallback), so it shows Herdr's name and icon; one
agent's alerts replace each other (tag = terminal). A click opens
`herdr-alerts:focus?t=<terminal>`: `install.sh` registers that per-user link handler
(`HKCU\Software\Classes\herdr-alerts` → `wscript.exe //B windows\open.vbs "%1"`), which
accepts only a terminal-shaped id, runs `herdr-app do agent.focus` hidden and
`AppActivate`s the "Herdr" window. Remove: `reg delete HKCU\Software\Classes\herdr-alerts /f`.
No Dock-style badge on Windows. Verified with upstream's tests (in their repo, not copied):
all pass except their "on Windows it does nothing", plus a Windows test of ours.

## Rules
- Never re-run upstream's `install.sh`/`install.ps1`: it would overwrite this fork in the app.
  Upstream updates: diff a fresh clone against `mods/` and merge by hand.
- The fork's `over9k*` mods also serve the app's original `over9k` layout (same names).
- Windows: Herdr's `exec("sh", …)` can't find Git's `sh` (not on the Windows PATH), so
  Over9k Options switches that run `setup.sh` fail silently. Run `setup.sh` by hand
  (`sh mods/over9k-options/setup.sh status on <mods dir>`) or fix that call.
- Windows: in `exec` shell scripts, no pipe whose reader quits early (`… | head`,
  `awk '{…; exit}'`). The writer (e.g. `tail`) is left running, that exec never
  returns (its timeout doesn't fire), and later execs of the mod hang until the
  app restarts. Read byte ranges with one `dd … iflag=skip_bytes,count_bytes`.
- Windows: when Herdr (a native program) starts Git's `sh.exe`, the MSYS runtime
  glob-expands every unquoted argument in the working folder (`-iname "*.md"` became
  `CLAUDE.md`). Arguments with spaces arrive quoted and are safe; anything with
  `* ? [` is not. herdr-md's `sh()` moves all arguments into the script, single-quoted.
- Windows: Herdr starts programs by name without PATHEXT: a `.cmd` shim (`npx`,
  `npm`) must be named in full (`npx.cmd`); `.exe` programs on the PATH are found.
- After every change: `sh install.sh` (it runs `herdr-app check` and shows errors),
  then look at it in the app (`herdr-app shot` for a screenshot).
- Escape hatch if the window breaks: `ctrl-alt-shift-escape` (back to `main`).
