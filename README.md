# herdr-ben

My setup for the [Herdr](https://herdr.dev) desktop app: one layout and the mods behind it,
built for running several Claude Code sessions side by side on Windows.

![The ben layout: spaces and agents on the left, a Claude Code session, the issues panel](docs/screenshots/overview.png)

## What it does

**Sidebar**
- Spaces with their Git branch, worktrees nested under their repo, and every agent session.
- Hover a Claude session to see its task list as it works through it.
- Each session shows the pull requests it opened, with their state.
- Quick access chips: click for a new Claude tab, right-click for Claude in a fresh worktree.

<img src="docs/screenshots/plan.png" alt="A session's task list, shown while hovering its row in the sidebar" width="560">

**Files and editing**
- A file editor pane with tabs, find and replace, Git change marks and drafts that survive restarts.
- Previews for Markdown, CSV, SVG, images and HTML.
- Opens from the Files panel, or with Ctrl-click on a path in a terminal.

![A changed file open in the editor beside the terminal](docs/screenshots/editor.png)

<details>
<summary>Markdown preview</summary>

![A README rendered in the editor pane](docs/screenshots/markdown.png)

</details>

**GitHub issues**
- A side panel for the current repo: filter, read, comment, label, assign, close.

![An issue open in its dialog](docs/screenshots/issue.png)

**Status row**
- Claude plan limits, always visible; hover for details.
- Worktrees are removed in the background, with progress shown here.

**In the background**
- Windows notifications when an agent needs you or finishes. Clicking one opens that agent.
- Claude sessions resume by themselves after a reboot.

The projects, people and numbers in these screenshots are made up.

## Requirements

- The Herdr desktop app
- [Git for Windows](https://gitforwindows.org), which also provides the `sh` that runs the scripts
- [`jq`](https://jqlang.org), used by the install script
- [Claude Code](https://code.claude.com), for plan limits, task lists and session resume
- [`gh`](https://cli.github.com), logged in, for issues and pull requests
- Python 3 as `python3` (optional), for HTML previews

I only use this on Windows 11. Many of the changes are Windows fixes, and other systems are untested.

## Install

In Git Bash:

```sh
git clone git@github.com:Ben-Vollrath/herdr-ben.git
cd herdr-ben
sh install.sh --dry-run   # shows what would be copied
sh install.sh
herdr-app do layout.switch '{"name":"ben"}'
```

`install.sh` copies the layout and mods into `~/.config/herdr-app`, merges `keys.ben.json` into the
app's `keys.json` (first run keeps a backup in `keys.json.before-ben`), registers the link handler
that notifications use, and runs Herdr's own checks. The app reloads by itself.

Task lists and pull requests per session also need two Claude Code hooks, set up once:

```sh
sh mods/better-sidebar/plan/setup.sh       # "off" removes them again
```

This edits `~/.claude/settings.json` and keeps a backup beside it.

If a change ever breaks the window, `ctrl-alt-shift-escape` goes back to Herdr's default layout.

## Keys

| Key | Does |
|---|---|
| `ctrl-tab` | Switch between recent agents |
| `ctrl-shift-k` | Search agents and spaces |
| `ctrl-shift-w` / `ctrl-shift-x` | Close tab / pane, asking first if an agent is working |
| `ctrl-shift-l` | Switch layout |
| `ctrl-s`, `ctrl-f`, `ctrl-h` | Save, find, replace (in the editor) |
| `ctrl-shift-v` | Toggle preview (in the editor) |

The full list is in [`keys.ben.json`](keys.ben.json).

## Repository

| Path | What |
|---|---|
| `layouts/` | The `ben` layout and its preview |
| `mods/herdr-ben*/` | Tabs, footer, menus, search, switcher, dialogs and settings |
| `mods/better-sidebar/` | The sidebar |
| `mods/file-editor/`, `mods/editor-links/`, `mods/ben-editor-window/` | The editor, terminal links into it, and its floating window |
| `mods/ben-files/` | The Files panel |
| `mods/issues/` | The GitHub issues panel |
| `mods/usage-limits/` | Plan limits in the status row |
| `mods/better-alerts/` | Windows notifications |
| `mods/ben-worktree/`, `mods/ben-resume/` | Worktree handling and session resume |
| `docs/` | How each part should look and behave |
| `install.sh`, `collect.sh` | Copy repo to app, and live edits in the app back to the repo |

This repo is the source of truth. After a change, run `sh install.sh` and look at it in the app.
[`CLAUDE.md`](CLAUDE.md) has the detailed notes on every mod.

## Credits

Several mods started as forks of MIT and Apache-2.0 projects. Origins and licence texts are in
[`licenses/`](licenses/README.md).
