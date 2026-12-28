// A lazy file browser for the focused pane's folder, with bounded read-only previews.
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, Editor, EditorState } from "gpui-base";
import { spaces, panes, focused, exec, readTextFile, watchFolder, theme, settings, window, run, setShared, openOverlay } from "herdr";

// herdr-ben: files a click in this panel keeps here instead of opening in file-editor (the
// binaries it can't show; the same list as editor-links' BINARY).
const EDITOR_SKIPS = /\.(psd|sketch|fig|zip|gz|tgz|bz2|xz|zst|7z|rar|dmg|pkg|iso|exe|dll|so|dylib|a|o|class|jar|wasm|pyc|woff2?|ttf|otf|eot|mp3|mp4|m4a|mov|avi|mkv|webm|wav|flac|ogg|sqlite3?|db)$/i;

// The panels share data in one VM, but their host tasks belong to separate copies.
const scans = globalThis[Symbol.for("herdr.repoStatus.v2")] ??= new Map();

async function repoStatus(root, on, { after, visiting, urgent, allowInactive }, cx, current) {
  const repo = JSON.stringify([on, root]), now = Date.now();
  for (const [key, scan] of scans) {
    if (scan.pollAt <= now || (!scan.pollAt && scan.task.is_done())) scans.delete(key);
  }
  while (current()) {
    let scan = scans.get(repo);
    const pending = scan && !scan.pollAt && !scan.task.is_done();
    const reusable = scan?.status?.code === 0 && Date.now() < scan.pollAt
      && (scan.started >= after || (!urgent && Date.now() < scan.watchAt));
    if (!reusable && (!pending || (visiting && scan.started !== undefined && scan.started < after))) {
      if (!allowInactive && window()?.active === false) return null;
      const next = {};
      next.task = cx.spawn(async cx => {
        await cx.sleep(25); // Let both listeners for a watch batch join before starting Git.
        if (!allowInactive && window()?.active === false) return;
        next.started = Date.now();
        try {
          next.status = await exec("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", "status", "--porcelain=v1", "-z", "--no-renames", "--untracked-files=all"], { cwd: root, on });
        } catch (error) {
          next.error = error;
        } finally {
          const finished = Date.now(), duration = finished - next.started;
          const delay = duration < 500 ? 0 : Math.min(60000, 5 * duration);
          next.watchAt = finished + delay;
          next.pollAt = finished + Math.max(10000, delay);
          if (next.status?.code !== 0 && scans.get(repo) === next) scans.delete(repo);
        }
      });
      scans.set(repo, next);
      scan = next;
    }
    // Resume through our own host task, so another copy's close cannot cancel our follow-up work.
    while (current() && !scan.pollAt && !scan.task.is_done()) await cx.sleep(50);
    if (!current()) return null;
    if (!scan.pollAt) continue; // The scanning copy closed or reloaded.
    return scan;
  }
  return null;
}

function location() {
  const space = spaces().find(s => s.active), f = focused();
  const pane = f?.pane ? panes().find(p => p.pane === f.pane) : null;
  const on = f?.pane === null ? (f.terminal?.includes("/") ? f.terminal.split("/")[0] : null) : space?.machine ?? null;
  return { cwd: pane?.cwd || f?.cwd || space?.folder, on, space: space?.id };
}
const key = () => JSON.stringify(location());
const LANG = { ts: "js", tsx: "js", mts: "js", cts: "js", jsx: "js", mjs: "js", toml: "yaml", jsonc: "json", svelte: "html", vue: "html" };
const PER_FOLDER = 500, TOTAL = 5000;
// herdr-ben: how many unopened folders one read-ahead lists.
const READ_AHEAD = 60;

// herdr-ben: several folders listed by one shell, here through Git's sh.exe on Windows
// (~0.3 s for a handful of folders) instead of a PowerShell per folder (~1.4 s each).
// Output: `D\0<n>\0` starts the n-th folder, `E\0<n>\0` says it isn't a folder, then
// `<d|f>\0<name>\0` for each of its entries (at most 501, `.git` left out).
const GIT_SH = "C:/Program Files/Git/bin/sh.exe";
const LIST = 'i=0; for d in "$@"; do i=$((i+1)); if [ ! -d "$d" ]; then printf "E\\0%s\\0" "$i"; continue; fi; printf "D\\0%s\\0" "$i"; n=0; for p in "$d"/* "$d"/.[!.]* "$d"/..?*; do [ -e "$p" ] || [ -L "$p" ] || continue; name=${p##*/}; [ "$name" = .git ] && continue; if [ -d "$p" ]; then kind=d; else kind=f; fi; printf "%s\\0%s\\0" "$kind" "$name"; n=$((n+1)); [ "$n" -gt 500 ] && break; done; done';
// A quote as '"'"' (not '\''): the backslash doesn't survive into Git's sh.exe (`it's` missed).
const shq = a => `'${String(a).replace(/'/g, `'"'"'`)}'`;

// Each of `paths` as its entries, or an Error, in the same order.
async function directories(paths, on) {
  if (!paths.length) return [];
  let r;
  try {
    // A native program starting sh.exe has its unquoted arguments glob-expanded, so the
    // folders go into the script, single-quoted.
    r = !on && window()?.platform === "windows"
      ? await exec(GIT_SH, ["-c", `set -- ${paths.map(p => shq(p.replace(/\\/g, "/"))).join(" ")}\n${LIST}`], { timeout: 20000 })
      : await exec("sh", ["-c", LIST, "files", ...paths], { on });
  } catch (e) {
    if (on && !String(e).includes("cannot start sh: program not found")) throw e;
    return Promise.all(paths.map(p => directory(p, on).catch(e => e instanceof Error ? e : new Error(String(e)))));
  }
  if (r.code !== 0 && !r.stdout) throw new Error(r.stderr || "Cannot list this folder");
  const out = paths.map(() => new Error("Cannot list this folder")), fields = r.stdout.split("\0");
  let list = null;
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const a = fields[i], b = fields[i + 1];
    if (a === "D") { list = []; out[Number(b) - 1] = list; }
    else if (a === "E") { list = null; out[Number(b) - 1] = new Error("This folder is no longer there"); }
    else if (list) list.push({ name: b, dir: a === "d" });
  }
  return out;
}

async function directory(path, on) {
  const windowsDirectory = async () => {
    // Windows PowerShell otherwise uses the console code page; exec decodes UTF-8.
    // Links keep directory attributes even when dangling; check their target.
    // Other reparse points (OneDrive's folders) have no LinkType and are folders.
    // PowerShell reads curly single quotes as quotes too, so they're doubled like '.
    const r = await exec("powershell", ["-NoProfile", "-Command", "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); & { param($p) @(Get-ChildItem -LiteralPath $p -Force -ErrorAction Stop | Where-Object Name -ne '.git' | Select-Object -First 501 | ForEach-Object { @{ name=$_.Name; dir=($_.PSIsContainer -and (-not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -or -not $_.LinkType -or ($_.Target -and [IO.Directory]::Exists(([IO.Path]::Combine([IO.Path]::GetDirectoryName($_.FullName), $_.Target[0])))))) } }) | ConvertTo-Json -Compress } '" + path.replace(/['‘’‚‛]/g, "$&$&") + "'"], { on });
    if (r.code !== 0) throw new Error(r.stderr || "Cannot list this folder");
    const result = JSON.parse(r.stdout || "[]");
    return Array.isArray(result) ? result : [result];
  };
  if (!on && window()?.platform === "windows") return windowsDirectory();
  const script = 'n=0; for p in "$1"/* "$1"/.[!.]* "$1"/..?*; do [ -e "$p" ] || [ -L "$p" ] || continue; name=${p##*/}; [ "$name" = .git ] && continue; if [ -d "$p" ]; then kind=d; else kind=f; fi; printf "%s\\0%s\\0" "$kind" "$name"; n=$((n+1)); [ "$n" -gt 500 ] && break; done; test -d "$1"';
  let r;
  try { r = await exec("sh", ["-c", script, "files", path], { on }); }
  catch (e) {
    if (on && String(e).includes("cannot start sh: program not found")) return windowsDirectory();
    throw e;
  }
  if (r.code !== 0) throw new Error(r.stderr || "Cannot list this folder");
  const fields = r.stdout.split("\0"), out = [];
  for (let i = 0; i + 1 < fields.length; i += 2) out.push({ name: fields[i + 1], dir: fields[i] === "d" });
  return out;
}

export default class Files extends View {
  init(_props, cx) {
    this.saved = new Map();
    this.entries = new Map(); this.folders = new Set(); this.pending = new Set(); this.marks = {};
    this.refresh(cx);
    cx.timer.every(500, cx => this.refreshIfDue(cx));
  }

  refreshIfDue(cx) {
    const active = window()?.active !== false, context = this.context;
    const refocused = active && this.windowActive === false;
    this.windowActive = active;
    if (!context) return;
    if (refocused && (context.dirtyAt || !context.watch)) context.catchUp = true;
    if (!active || this.loading) return;
    const now = Date.now();
    if (context.catchUp || (context.dirtyAt && now >= context.watchAt) || now >= context.pollAt) this.refresh(cx);
  }

  watch(root, context, cx) {
    if (context.on || context.watch?.root === root) return;
    context.watch?.pending?.cancel();
    const watch = { root };
    context.watch = watch;
    cx.spawn(async cx => {
      try {
        while (this.context === context && context.watch === watch) {
          watch.pending = watchFolder(root);
          const paths = await watch.pending;
          if (paths.length && context.watch === watch && this.current(context)) {
            context.dirtyAt = Date.now() + 1;
            this.refreshIfDue(cx);
          }
        }
      } catch {
        if (context.watch === watch) context.watch = null;
      }
    });
  }

  current(context) {
    return this.context === context && key() === context.key;
  }

  // herdr-ben: the folders (relative paths, "" the root) listed by one shell (directories()).
  // A folder that is open takes its entries at once; the others go to `cache`, and so does
  // every list read: what a folder held when last seen, shown at once when it is opened.
  async loadFolders(paths, context) {
    const { on, cwd: root } = context;
    const lists = await directories(paths.map(p => (p ? `${root}/${p}` : root)), on);
    if (!this.current(context)) return;
    paths.forEach((path, i) => {
      const entries = lists[i];
      if (entries instanceof Error) {
        if (!path) throw entries;
        context.cache.delete(path);
        if (this.folders.has(path)) { this.folders.delete(path); this.entries.delete(path); } // gone from disk
        return;
      }
      const sorted = entries.sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
      context.cache.set(path, sorted);
      if (path && !this.folders.has(path)) return;
      this.place(path, sorted);
    });
  }

  // Puts a folder's entries in the tree, within the limits.
  place(path, entries) {
    const used = [...this.entries.entries()].filter(([p]) => p !== path).reduce((n, [, e]) => n + e.length, 0);
    this.entries.set(path, entries.slice(0, Math.max(0, Math.min(PER_FOLDER, TOTAL - used))));
    if (entries.length > PER_FOLDER || used + entries.length > TOTAL) this.limited = true;
  }

  // herdr-ben: the folders inside the open ones that haven't been read yet, read ahead in
  // the background (one shell, at most READ_AHEAD), so opening one shows it at once.
  async readAhead(context) {
    const want = [];
    for (const [path, entries] of this.entries) {
      for (const e of entries) {
        if (!e.dir) continue;
        const sub = path ? `${path}/${e.name}` : e.name;
        if (!this.folders.has(sub) && !context.cache.has(sub)) want.push(sub);
        if (want.length >= READ_AHEAD) break;
      }
      if (want.length >= READ_AHEAD) break;
    }
    if (want.length) await this.loadFolders(want, context).catch(() => {});
  }

  refresh(cx) {
    const { cwd, on } = location(), next = key();
    const visiting = next !== this.context?.key;
    if (visiting) {
      if (this.context) {
        this.saved.set(this.context.key, { folders: this.folders, file: this.file });
        this.context.watch?.pending?.cancel();
      }
      const saved = this.saved.get(next);
      this.context = { key: next, cwd, on, dirtyAt: 0, cache: new Map() }; this.root = cwd; this.on = on; this.entries = new Map(); this.folders = new Set(saved?.folders);
      this.pending = new Set(); this.marks = {}; this.show(null); this.error = null; this.limited = false;
      this.loading = false;
      if (saved?.file) this.show(saved.file, cx);
    }
    const context = this.context;
    const now = Date.now();
    if (!cwd) {
      context.catchUp = false;
      context.dirtyAt = 0;
      context.pollAt = now + 10000;
      return;
    }
    if (this.loading) return;
    if (context.catchUp && !context.dirtyAt) context.dirtyAt = now + 1;
    const request = {
      after: visiting ? now + 1 : context.dirtyAt || (context.lastStatus ?? -1) + 1,
      visiting,
      urgent: visiting || context.catchUp,
      allowInactive: visiting,
    };
    context.catchUp = false;
    context.pollAt = context.watchAt = now + 10000;
    this.loading = true;
    this.limited = false;
    cx.spawn(async cx => {
      try {
        this.watch(cwd, context, cx);
        const dirtyAtListing = context.dirtyAt;
        await this.loadFolders(["", ...this.folders], context); // herdr-ben: one shell for all
        if (!this.current(context)) return;
        cx.notify(); // the tree now, Git's marks when they come
        cx.spawn(async cx => { await this.readAhead(context); cx.notify(); });
        const top = await exec("git", ["rev-parse", "--show-toplevel"], { cwd, on }).catch(() => null);
        if (!this.current(context)) return;
        const marks = {};
        let covered = dirtyAtListing;
        if (top?.code === 0) {
          const root = top.stdout.trim();
          const scan = await repoStatus(root, on, request, cx, () => this.context === context);
          if (!scan || !this.current(context)) return;
          const { status, started, pollAt, watchAt } = scan;
          context.lastStatus = started;
          context.pollAt = pollAt;
          context.watchAt = watchAt;
          covered = Math.min(dirtyAtListing, started);
          if (request.urgent && request.after > started) context.catchUp = true;
          if (status?.code === 0) for (const entry of status.stdout.split("\0").filter(Boolean).slice(0, TOTAL)) {
            const xy = entry.slice(0, 2);
            marks[`${root}/${entry.slice(3)}`] = xy === "??" || xy.includes("A") ? "A" : xy.includes("U") ? "U" : xy.includes("D") ? "D" : "M";
          }
        } else {
          context.watchAt = Date.now();
        }
        if (!this.current(context)) return;
        if (context.dirtyAt <= covered) context.dirtyAt = 0;
        this.marks = marks; this.error = null;
      } catch (e) { if (this.current(context)) this.error = String(e); }
      finally {
        if (this.context === context) this.loading = false;
        cx.notify();
      }
    });
  }

  // herdr-ben: an opened folder shows what it held when last read (read ahead, or before it
  // was closed) at once, and is read again behind it; then the folders in it are read ahead.
  toggle(path, cx) {
    const context = this.context;
    if (this.folders.has(path)) {
      for (const folder of [...this.folders]) if (folder === path || folder.startsWith(path + "/")) {
        this.folders.delete(folder);
        this.entries.delete(folder);
      }
    } else {
      this.folders.add(path);
      const known = context?.cache?.get(path);
      if (known) this.place(path, known);
      if (!this.pending.has(path)) {
        this.pending.add(path);
        cx.spawn(async cx => {
          try { await this.loadFolders([path], context); cx.notify(); await this.readAhead(context); }
          catch (e) { if (this.current(context)) this.error = String(e); }
          finally { if (this.context === context) this.pending.delete(path); cx.notify(); }
        });
      }
    }
    cx.notify();
  }

  // herdr-ben: a file clicked (`clicks`: 1 or 2) opens in the shown tab's file-editor instead
  // of the text preview: in the tab's editor pane, else one split in to the right of the
  // focused pane. Asked as file-editor's link handler asks. A single click reuses one temporary
  // (italic) tab, a double click keeps the file open; Markdown opens rendered. Binaries in
  // EDITOR_SKIPS keep this panel's own view, and so does the file restored when the panel loads.
  // herdr-ben: a middle click opens the file in a floating Herdr window of its own: the title
  // bar `ben-editor-window` over a `file-editor` whose `tab` is the window's key, one window
  // per file (`file-editor:<machine>:<path>`; the same file again replaces it in place).
  float(path) {
    if (!path || EDITOR_SKIPS.test(path)) return;
    const file = `${this.root}/${path}`.replace(/\\/g, "/"), on = this.on ?? null;
    const key = `file-editor:${on ?? ""}:${file}`, title = file.slice(file.lastIndexOf("/") + 1);
    setShared("file-editor.open", { tab: key, path: file, on, at: Date.now(), preview: /\.(md|markdown|mdx)$/i.test(path) });
    openOverlay({
      kind: "window", key, width: 880, height: 0.75,
      layout: { type: "column", children: [
        { type: "block", size: { px: 30 }, content: { mod: "ben-editor-window", props: { title, path: on ? `${on}:${file}` : file } } },
        { type: "block", content: { mod: "file-editor", props: { tab: key } } },
      ] },
    });
  }

  show(path, cx, clicks = 0) {
    const tab = focused()?.tab, here = panes().filter(p => p.tab === tab);
    const editor = here.find(p => p.mod === "file-editor"), beside = here.find(p => p.focused) ?? here[0];
    if (path && cx && clicks && tab && (editor || beside) && !EDITOR_SKIPS.test(path)) {
      const file = `${this.root}/${path}`.replace(/\\/g, "/");
      setShared("file-editor.open", { tab, path: file, on: this.on ?? null, at: Date.now(),
        preview: /\.(md|markdown|mdx)$/i.test(path), temporary: clicks < 2 });
      if (editor) return run("pane.focus", { pane: editor.pane });
      return run("pane.split", { pane: beside.pane, direction: "right", mod: "file-editor", props: { tab } });
    }
    this.code?.release(); this.code = null; this.file = path; this.fileError = null;
    if (!path || !cx) return;
    const context = this.context, root = this.root, on = this.on;
    cx.spawn(async cx => {
      try {
        const text = await readTextFile(`${root}/${path}`, { on });
        if (this.file !== path || !this.current(context)) return;
        if (text === null) { this.fileError = "This file is no longer available"; return; }
        if (text.includes("\0")) { this.fileError = "Binary file · no text preview"; return; }
        const t = theme(), ext = path.includes(".") ? path.split(".").pop() : "txt";
        this.code = EditorState.new({ language: LANG[ext] ?? ext, readonly: true,
          value: text.length > 400000 ? text.slice(0, 400000) + "\n… (file truncated)" : text,
          syntax: { keyword: t.ansi5, string: t.ansi2, comment: t.dim, function: t.ansi4, type: t.ansi3, number: t.ansi1, constant: t.ansi6 } });
      } catch { if (this.file === path && this.current(context)) this.fileError = "Cannot preview this file (binary, too large, or unreadable)"; }
      finally { cx.notify(); }
    });
  }

  rows(prefix, depth, out, t) {
    if (out.length >= TOTAL || depth > 40) return out;
    for (const entry of this.entries.get(prefix) ?? []) {
      if (out.length >= TOTAL) break;
      const path = prefix ? `${prefix}/${entry.name}` : entry.name, open = this.folders.has(path), mark = this.marks[`${this.root}/${path}`];
      out.push(h_flex().id(`file-${path}`).h(28).flex_none().pl(8 + depth * 18).pr(8).gap(7).items_center().rounded(7).cursor_pointer().hover(s => s.bg(t.hover))
        .on_click((e, cx) => entry.dir ? this.toggle(path, cx) : this.show(path, cx, Math.min(2, e?.click_count || 1)))
        .when(!entry.dir, el => el.on_mouse_down("middle", (_e, cx) => { cx.stop_propagation(); this.float(path); }))
        .child(entry.dir ? svg(`mods/ben-files/chevron-${open ? "down" : "right"}.svg`).size(12).flex_none().text_color(t.dim) : div().w(12).flex_none())
        .child(svg(`mods/ben-files/${entry.dir ? "folder" : "file"}.svg`).size(14).flex_none().text_color(t.muted))
        .child(div().flex_1().min_w(0).truncate().child(entry.name))
        .when(Boolean(mark), el => el.child(div().text_size(11).text_color(mark === "A" ? t.ansi2 : mark === "D" || mark === "U" ? t.ansi1 : t.blocked).child(mark))));
      if (entry.dir && open) this.rows(path, depth + 1, out, t);
    }
    return out;
  }

  render(cx) {
    if (key() !== this.context?.key) this.refresh(cx);
    else this.refreshIfDue(cx);
    const t = theme();
    const font = this.code ? settings() : null;
    return v_flex().id("files").size_full().min_h(0).rounded(10).overflow_hidden().bg(t.background).border_1().border_color(t.border).text_color(t.foreground).text_size(13)
      .child(h_flex().h(42).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
        .when(Boolean(this.file), el => el.child(div().id("files-back").w(20).cursor_pointer().text_color(t.muted).on_click((_e, cx) => { this.show(null); cx.notify(); }).child("←")))
        .child(div().font_semibold().child("Files"))
        .child(div().flex_1().min_w(0).truncate().text_right().text_size(12).text_color(t.dim).child(this.file ?? this.root?.split(/[\\/]/).pop() ?? "")))
      .when(!this.file, el => el.child(v_flex().id("files-tree").flex_1().min_h(0).overflow_y_scrollbar().p(6).children(this.rows("", 0, [], t))
        .when(Boolean(this.error) || !this.entries.get("")?.length, el => el.child(div().p(8).text_size(12).text_color(t.dim).child(this.error || (this.loading ? "Loading files…" : this.root ? "No files" : "No folder"))))
        .when(this.limited, el => el.child(div().p(8).text_size(11).text_color(t.dim).child("File list limited to 500 entries per folder and 5,000 total")))))
      .when(Boolean(this.file), el => el.child(this.code
        ? Editor.new(this.code).font_family(font.font_family).text_size(font.font_size).flex_1().min_h(0)
        : div().p(12).text_color(t.dim).child(this.fileError || "Loading file…")));
  }
}
