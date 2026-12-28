// herdr-ben: worktree removals in the background. The Remove dialog does its checks, ends the
// space's terminals, closes the space and hands the rest (waiting for those programs to end,
// `git worktree remove`, deleting what git left behind) to this block in the status row
// (`ben-worktree` with props { view: "jobs" } in layouts/ben.json), then closes at once.
// Jobs travel through shared state `ben-worktree.jobs`; the block says it's there with
// `ben-worktree.worker` = its id, which starts with this module run's BOOT: a value left by an
// earlier run (a crash, or another layout without the block) doesn't count, and then the dialog
// does the work itself, as before.
// A job left "running" by an earlier run of the app (quit mid-way) is started again: each step
// is safe to repeat.
import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { exec, setShared, shared, terminals, theme } from "herdr";

export const JOBS = "ben-worktree.jobs";
export const WORKER = "ben-worktree.worker";
// This run of the module: a "running" job of another run was cut off.
const BOOT = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
let workers = 0;
const DONE_SHOWN_MS = 6000;
const WAIT_TERMINALS_MS = 30_000;
const WIPE_FOR_MS = 30_000;

export async function git(cwd, args, on, timeout) {
  const r = await exec("git", args, { cwd, on, ...(timeout === undefined ? {} : { timeout }) });
  return { ok: r.code === 0, out: (r.stdout ?? "").trim(), err: (r.stderr ?? r.stdout ?? "").trim() };
}

// Deletes a folder git left behind; "" once it is gone.
export async function wipe(path, on) {
  const r = /^[A-Za-z]:\//.test(path)
    ? await exec("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
        `$p = '${path.replace(/'/g, "''")}'; if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction Stop }`], { on })
    : await exec("rm", ["-rf", "--", path], { on });
  return r.code === 0 ? "" : (r.stderr || r.stdout || "").trim() || "delete failed";
}

const list = () => (Array.isArray(shared(JOBS)) ? shared(JOBS) : []);

// Called by the dialog: true when a jobs block runs and took the job.
export function handOff(job) {
  if (!String(shared(WORKER) ?? "").startsWith(`${BOOT}:`)) return false;
  setShared(JOBS, [...list(), { ...job, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, state: "queued", at: Date.now() }]);
  return true;
}

function update(id, patch) {
  setShared(JOBS, list().map((j) => (j.id === id ? { ...j, ...patch } : j)));
}

// One removal: { main, top, force, on, terminals }. "" when done, else why not.
async function removeWorktree(job, cx) {
  const closing = new Set(job.terminals ?? []);
  for (const until = Date.now() + WAIT_TERMINALS_MS; Date.now() < until; await cx.sleep(200)) {
    if (!terminals().some((t) => t.state === "live" && closing.has(t.address))) break;
  }
  const registered = async () => {
    const l = await git(job.main, ["-c", "core.quotePath=false", "worktree", "list", "--porcelain"], job.on);
    return !l.ok || l.out.split("\n").includes(`worktree ${job.top}`);
  };
  let r = { ok: true, err: "" };
  if (await registered()) {
    r = await git(job.main, ["worktree", "remove", ...(job.force ? ["--force"] : []), job.top], job.on, 600_000);
    if (r.ok) return "";
    // git unregisters the worktree even when deleting its folder failed part-way (a program
    // that is still ending holds a file). Then only the leftovers remain.
    if (await registered()) return r.err || "git worktree remove failed.";
  }
  let last = r.err;
  for (const until = Date.now() + WIPE_FOR_MS; ; await cx.sleep(1000)) {
    last = await wipe(job.top, job.on);
    if (!last) return "";
    if (Date.now() >= until) break;
  }
  return `The worktree is removed, but its folder couldn't be deleted (a program may still use it): ${last}`;
}

export class Jobs {
  constructor(cx) {
    this.id = `${BOOT}:${++workers}`;
    setShared(WORKER, this.id);
    this.tick(cx);
    cx.timer.every(1000, (cx) => this.tick(cx));
  }

  close() {
    if (shared(WORKER) === this.id) setShared(WORKER, null);
  }

  tick(cx) {
    const now = Date.now();
    const jobs = list();
    let changed = false;
    const keep = [];
    for (const j of jobs) {
      if (j.state === "done" && now - (j.doneAt ?? 0) > DONE_SHOWN_MS) { changed = true; continue; }
      if (j.state === "queued" || (j.state === "running" && j.boot !== BOOT)) {
        // Claimed at once (shared state is read and set in one go), so another copy of this
        // block never starts it too.
        keep.push({ ...j, state: "running", boot: BOOT });
        changed = true;
        cx.spawn(async (cx) => {
          let error;
          try { error = await removeWorktree(j, cx); } catch (e) { error = String(e); }
          update(j.id, error ? { state: "failed", error } : { state: "done", doneAt: Date.now() });
        });
        continue;
      }
      keep.push(j);
    }
    if (changed) setShared(JOBS, keep);
  }

  dismiss(id) {
    setShared(JOBS, list().filter((j) => j.id !== id));
  }

  // Removals in progress and finished ones are each one item ("Removing <name>", or "Removing
  // 3 worktrees" with the names on hover); a failed one stays as its own item until clicked.
  items(jobs, t, icon) {
    const nameOf = (j) => j.name || String(j.top ?? "").split("/").pop();
    const group = (state) => jobs.filter((j) => j.state === state || (state === "running" && j.state === "queued"));
    const label = (verb, js) => (js.length === 1 ? `${verb} ${nameOf(js[0])}` : `${verb} ${js.length} worktrees`);
    // Names shorten (…) when the row is full, so every item keeps its icon in view.
    const item = (id) => h_flex().id(id).min_w(0).flex_shrink(1).gap(6).items_center();
    const text = (s) => div().min_w(0).truncate().child(s);
    const out = [];
    const running = group("running");
    if (running.length) {
      out.push(item("jobs-running")
        .tooltip(`Removing worktree${running.length > 1 ? "s" : ""}:\n${running.map((j) => j.top).join("\n")}`)
        .child(svg("mods/workspace-chrome/spinner.svg").size(13).flex_none().text_color(t.working).spin(900))
        .child(text(label("Removing", running))));
    }
    const done = group("done");
    if (done.length) out.push(item("jobs-done").text_color(t.dim).child(icon("circle-check", t.dim)).child(text(label("Removed", done))));
    for (const j of group("failed")) {
      out.push(item(`job-${j.id}`)
        .cursor_pointer()
        .text_color(t.blocked)
        .tooltip(`${j.error}\n\nClick to dismiss.`)
        .on_click(() => this.dismiss(j.id))
        .child(icon("x", t.blocked))
        .child(text(`Couldn't remove ${nameOf(j)}`)));
    }
    return out;
  }

  // Looks like the status row around it (workspace-status, usage-limits): the chrome
  // background with a top border, 11.8 text, 13px icons from workspace-chrome.
  render() {
    const t = theme();
    const icon = (name, color) => svg(`mods/workspace-chrome/${name}.svg`).size(13).flex_none().text_color(color);
    return h_flex()
      .id("worktree-jobs")
      .size_full()
      .px(14)
      .gap(16)
      .items_center()
      .overflow_hidden()
      .bg(t.chrome)
      .border_t(1)
      .border_color(t.border)
      .text_size(11.8)
      .text_color(t.muted)
      .children(this.items(list(), t, icon));
  }
}
