// herdr-ben: a Claude Code session's plan, shown when its row in the lists view is hovered:
// its steps top to bottom as a flow (done, now, next) with how far it got.
//
// Where it comes from, all plain files (no exec, no polling):
//   ~/.claude/tasks/<session>/<id>.json   Claude Code's own task list (TaskCreate/TaskUpdate:
//       {id, subject, activeForm, status: pending|in_progress|completed, blockedBy}), kept by
//       Claude as it works. Those tools are off by default for this model; ../plan/setup.sh
//       turns them on (env CLAUDE_CODE_ENABLE_TODO_TOOLS=1 in ~/.claude/settings.json).
//   ~/.cache/claude-plan/<terminal>.json  {session}: which session runs in which Herdr
//       terminal (Herdr doesn't know), written by ../plan/session-hook.sh on every session
//       start (also /clear: a new session, an empty plan).
//   Background sessions (Claude Code's daemon: `/resume` of one "running in the background",
//       or one sent there) run in a worker whose hooks carry the env of whichever terminal
//       started the daemon, so the hook can't say where they're shown (it skips them). A
//       terminal shows one when its title is that session's name: ~/.claude/daemon/roster.json
//       lists the live workers, ~/.claude/jobs/<short>/state.json has each one's {name,
//       sessionId, cwd}. A terminal whose title and folder match exactly one of them gets
//       that session; else the hook's file counts.
// The folders are watched; a change re-reads only that terminal's file or that session's list.
// Task ids count up from 1 and files have no listing here, so a list is read by id until
// MISSES ids in a row past .highwatermark are missing (a deleted task leaves a gap). Claude
// keeps that mark when it deletes a finished list: the next list goes on from mark + 1.
import { div } from "gpui-kit";
import { v_flex, h_flex, Popup } from "gpui-base";
import { home, readTextFile, watchFolder, checking, focused, agents, panes } from "herdr";
import { TEXT, Icon } from "./ui.js";

const MISSES = 3;
const MAX_ID = 400;
const OPEN_DELAY = 350;
const CLOSE_DELAY = 200;
const CARD_W = 300;
const slash = (p) => String(p ?? "").replace(/\\/g, "/");
const ADDRESS = /^[A-Za-z0-9_-]+$/;
const SESSION = /^[A-Za-z0-9_-]+$/;
// Background job names are read again at most this often while a Claude terminal's title
// matches none of them (a job renamed itself; the roster only changes on spawn/retire).
const BG_REREAD = 15000;
// A title as Claude sets it may lead with a status glyph ("✳ name").
const bare = (t) => String(t ?? "").trim().replace(/^[^\p{L}\p{N}]+/u, "").trim();
const folderKey = (p) => slash(p).replace(/\/+$/, "").toLowerCase();

// What's focused and shown, to close an open card when it changes.
function where() {
  const f = focused();
  return f ? `${f.tab}|${f.pane}|${f.terminal}|${f.shown}` : "";
}

function parse(text) {
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
}

export class Plans {
  constructor() {
    this.sessionOf = new Map(); // terminal address -> session id (null: none known)
    this.tasksOf = new Map(); // session id -> tasks, sorted by id
    this.asked = new Set(); // addresses whose mapping file was read (or is being read)
    this.bg = []; // live background sessions: [{ short, session, name, cwd }]
    this.bgAt = 0; // when the job files were last read
    this.bgReading = false;
    this.open = null; // { address, shown }: the card shown (shown: its entrance has run)
    this.overRow = null; // the row under the pointer
    this.overCard = false;
  }

  load(cx) {
    if (checking()) return;
    const h = slash(home()).replace(/\/$/, "");
    this.mapDir = `${h}/.cache/claude-plan`;
    this.taskDir = `${h}/.claude/tasks`;
    this.daemonDir = `${h}/.claude/daemon`;
    this.jobDir = `${h}/.claude/jobs`;
    this.cx = cx;
    this.watch(cx, this.mapDir, (paths) => this.mapChanged(paths));
    this.watch(cx, this.taskDir, (paths) => this.tasksChanged(paths));
    this.watch(cx, this.daemonDir, (paths) => {
      if (paths === null || paths.some((p) => p.endsWith("/roster.json") || p === this.daemonDir)) this.readBackground();
    });
  }

  // The live background sessions: workers in the daemon's roster, each named by its job file
  // (the name it has now; the roster keeps the one it started with).
  async readBackground() {
    if (this.bgReading) return;
    this.bgReading = true;
    try {
      const roster = parse(await readTextFile(`${this.daemonDir}/roster.json`).catch(() => null));
      const workers = roster?.workers && typeof roster.workers === "object" ? roster.workers : {};
      const bg = [];
      for (const [short, w] of Object.entries(workers)) {
        if (!SESSION.test(short) || w?.dispatch?.source === "spare") continue;
        const job = parse(await readTextFile(`${this.jobDir}/${short}/state.json`).catch(() => null));
        const session = job?.sessionId ?? w?.sessionId;
        const name = job?.name ?? w?.dispatch?.seed?.name;
        if (typeof session !== "string" || !SESSION.test(session) || typeof name !== "string" || !bare(name)) continue;
        bg.push({ short, session, name: bare(name), cwd: folderKey(job?.cwd ?? w?.cwd ?? "") });
      }
      this.bgAt = Date.now();
      const was = JSON.stringify(this.bg);
      this.bg = bg;
      if (JSON.stringify(bg) === was) return;
      for (const b of bg) if (!this.tasksOf.has(b.session)) await this.readTasks(b.session);
      this.notify();
    } finally {
      this.bgReading = false;
    }
  }

  // The background session a terminal shows (its title is that session's name), or null.
  background(address, title) {
    if (!this.bg.length) return null;
    const t = bare(title);
    if (!t) return null;
    const named = this.bg.filter((b) => b.name === t);
    if (!named.length) {
      if (Date.now() - this.bgAt > BG_REREAD) this.readBackground();
      return null;
    }
    if (named.length === 1 && !named[0].cwd) return named[0].session;
    let cwd = null;
    try {
      cwd = panes().find((p) => p.terminal === address)?.cwd ?? null;
    } catch {
      cwd = null;
    }
    const here = cwd ? named.filter((b) => !b.cwd || b.cwd === folderKey(cwd)) : named;
    return here.length === 1 ? here[0].session : null;
  }

  // The session a local terminal runs: a background one it shows, else the hook's.
  sessionFor(address, title) {
    return this.background(address, title) ?? this.sessionOf.get(address) ?? null;
  }

  // One folder watched for as long as the sidebar lives; a missing folder (no Claude session
  // started since setup) is tried again every 10 s.
  watch(cx, dir, changed) {
    cx.spawn(async (cx) => {
      for (;;) {
        let paths = null;
        try {
          const w = watchFolder(dir);
          // A (re)started watch may have missed changes: everything shown is read again.
          changed(null);
          paths = await w;
        } catch {
          paths = null;
        }
        if (paths === null) {
          await cx.sleep(10000);
          continue;
        }
        changed(paths.map(slash));
      }
    });
  }

  mapChanged(paths) {
    const all = paths === null || paths.some((p) => p === this.mapDir || p === `${this.mapDir}/`);
    const which = all
      ? [...this.asked]
      : paths.map((p) => p.slice(this.mapDir.length + 1).replace(/\.json$/, "")).filter((a) => ADDRESS.test(a));
    for (const a of which) this.readSession(a);
  }

  tasksChanged(paths) {
    const all = paths === null || paths.some((p) => p === this.taskDir || p === `${this.taskDir}/`);
    const sessions = new Set([...this.sessionOf.values(), ...this.bg.map((b) => b.session)]);
    const which = all
      ? [...sessions]
      : [...new Set(paths.map((p) => p.slice(this.taskDir.length + 1).split("/")[0]))].filter((s) => sessions.has(s));
    for (const s of which) if (s) this.readTasks(s);
  }

  async readSession(address) {
    this.asked.add(address);
    const v = parse(await readTextFile(`${this.mapDir}/${address}.json`).catch(() => null));
    const s = v && typeof v.session === "string" && SESSION.test(v.session) ? v.session : null;
    if (this.sessionOf.get(address) === s && (s === null || this.tasksOf.has(s))) return;
    this.sessionOf.set(address, s);
    if (s) await this.readTasks(s);
    else this.notify();
  }

  async readTasks(session) {
    const dir = `${this.taskDir}/${session}`;
    const read = (name) => readTextFile(`${dir}/${name}`).catch(() => null);
    const mark = Number.parseInt((await read(".highwatermark")) ?? "", 10);
    const tasks = [];
    let missed = 0;
    // .highwatermark is the last id of an earlier list (Claude deleted it): a new list in the
    // same session goes on from mark + 1, so every id up to the mark may be missing.
    const top = (mark > 0 ? mark : 0) + MAX_ID;
    for (let id = 1; id <= top; id++) {
      const v = parse(await read(`${id}.json`));
      if (v && typeof v.subject === "string") {
        missed = 0;
        tasks.push({
          id: String(v.id ?? id),
          subject: v.subject,
          active: typeof v.activeForm === "string" && v.activeForm ? v.activeForm : null,
          status: ["pending", "in_progress", "completed"].includes(v.status) ? v.status : "pending",
          blockedBy: Array.isArray(v.blockedBy) ? v.blockedBy.map(String) : [],
        });
      } else if (++missed >= MISSES && !(id <= mark)) break;
    }
    const before = this.tasksOf.get(session) ?? null;
    const was = JSON.stringify(before);
    // Claude deletes the whole list once every step is done: the plan stays, all done, until
    // the session starts another (or /clear: another session).
    if (!tasks.length && before?.length) {
      this.tasksOf.set(session, before.map((x) => ({ ...x, status: "completed" })));
      if (before.some((x) => x.status !== "completed")) this.notify();
      return;
    }
    this.tasksOf.set(session, tasks);
    if (JSON.stringify(tasks) !== was) this.notify();
  }

  notify() {
    try {
      this.cx?.notify();
    } catch {
      // the view is gone
    }
  }

  // The plan of a local agent, or null (none known or no steps). Only Claude Code sessions
  // have a mapping file (the hook runs in Claude), so other programs never get one.
  for(a) {
    if (checking() || !this.mapDir || !a?.address) return null;
    if (a.address.includes("/")) return null;
    if (!this.asked.has(a.address)) {
      this.readSession(a.address);
      return null;
    }
    const s = this.sessionFor(a.address, a.title);
    const tasks = s ? this.tasksOf.get(s) : null;
    if (!tasks?.length) return null;
    const done = tasks.filter((x) => x.status === "completed").length;
    return { tasks, done, total: tasks.length };
  }

  // herdr-ben: the Claude session running in a local terminal, or null (not known yet: asked).
  session(address) {
    if (checking() || !this.mapDir || !address || !ADDRESS.test(address)) return null;
    if (!this.asked.has(address)) {
      this.readSession(address);
      return null;
    }
    let title = null;
    try {
      title = agents().find((x) => x.address === address)?.title ?? null;
    } catch {
      title = null;
    }
    return this.sessionFor(address, title);
  }

  // Open and close by hand (a HoverCard's own box around its trigger doesn't take the row's
  // width): open after the pointer rests OPEN_DELAY ms on the row; close CLOSE_DELAY ms after
  // it left both the row and the card. Once open, the steps come in one after another.
  hover(address, on, cx) {
    if (on) {
      this.overRow = address;
      if (this.open?.address === address) return;
      this.after(cx, OPEN_DELAY, (cx) => {
        if (this.overRow !== address) return;
        const open = (this.open = { address, shown: false, at: where() });
        cx.notify();
        this.after(cx, 30, (cx) => {
          if (this.open !== open) return;
          open.shown = true;
          cx.notify();
        });
      });
    } else {
      if (this.overRow === address) this.overRow = null;
      this.closeSoon(cx);
    }
  }

  closeSoon(cx) {
    this.after(cx, CLOSE_DELAY, (cx) => {
      if (!this.open || this.overCard || this.overRow === this.open.address) return;
      this.open = null;
      cx.notify();
    });
  }

  dismiss(cx) {
    const was = this.open;
    this.open = null;
    this.overRow = null;
    this.overCard = false;
    if (was && cx) cx.notify();
  }

  after(cx, ms, fn) {
    try {
      (cx?.timer ?? this.cx.timer).after(ms, fn);
    } catch {
      // the view is gone
    }
  }

  // `row` with its card while open (and a small "done/total" while unfinished, from `caption`).
  // A click on the row (it opens that session, often under an overlay: the row then never
  // hears the pointer leave) closes it at once, and so does any change of what's focused.
  wrap(row, a, plan, title, t) {
    if (this.open && this.open.at !== where()) this.dismiss();
    const open = this.open?.address === a.address;
    return Popup.new(`plan-pop-${a.address}`, row.w_full())
      .w_full()
      .min_w(0)
      .on_mouse_down("left", (_e, cx) => this.dismiss(cx))
      .on_mouse_down("right", (_e, cx) => this.dismiss(cx))
      .anchor("top_left")
      .when(open, (el) => el.content(this.card(a, plan, title, t)));
  }

  caption(plan, t) {
    if (plan.done >= plan.total) return null;
    return div()
      .flex_none()
      .text_size(TEXT.caption)
      .text_color(t.dim)
      .child(`${plan.done}/${plan.total}`);
  }

  card(a, plan, title, t) {
    const key = `plan-${a.address}`;
    const finished = plan.done >= plan.total;
    const ok = t.done ?? t.accent;
    const now = t.working ?? t.accent;
    const inner = CARD_W - 28;
    // Steps come in one by one when the card opens; on later updates they are just there.
    const entering = !this.open?.shown;
    const open = new Map(plan.tasks.map((x) => [x.id, x.status !== "completed"]));
    const rows = plan.tasks.map((x, i) => {
      const last = i === plan.tasks.length - 1;
      const waits = x.status === "pending" ? x.blockedBy.filter((b) => open.get(b)) : [];
      return this.step(`${key}-${x.id}`, x, last, waits, entering, i, { ok, now, t });
    });
    return v_flex()
      .id(`${key}-card`)
      .on_hover((on, cx) => {
        this.overCard = on;
        if (!on) this.closeSoon(cx);
      })
      .w(CARD_W)
      .p(14)
      .gap(12)
      .bg(t.popover ?? t.raised)
      .border_1()
      .border_color(t.border)
      .rounded(10)
      .shadow_lg()
      .text_size(TEXT.small)
      .child(
        h_flex()
          .gap(8)
          .items_center()
          .child(div().flex_1().min_w(0).truncate().font_semibold().text_color(t.foreground).child(title || "Plan"))
          .child(
            div()
              .flex_none()
              .text_size(TEXT.caption)
              .text_color(finished ? ok : t.muted)
              .child(finished ? "Done" : `${plan.done} of ${plan.total}`),
          ),
      )
      .child(
        div()
          .w(inner)
          .h(3)
          .rounded(2)
          .bg(t.border)
          .child(
            div()
              .id(`${key}-bar`)
              .h(3)
              .rounded(2)
              .bg(ok)
              .w(Math.round((inner * plan.done) / plan.total))
              .transition("width", { duration: 450, easing: "ease-out" }),
          ),
      )
      // pt(4) and the 24 px rail: room for the pulse (4 px around the dot), which the
      // scrolling list would clip
      .child(v_flex().id(`${key}-steps`).max_h(440).overflow_y_scroll().pt(4).children(rows));
  }

  // One step: its node on the line (filled when done, spinning while being done, a ring
  // while waiting) and what it is. Changes fade (opacity), so a step ticking over animates.
  step(id, x, last, waits, entering, i, { ok, now, t }) {
    const done = x.status === "completed";
    const doing = x.status === "in_progress";
    const fade = (el, ms = 320) => el.transition("opacity", { duration: ms, easing: "ease-out" });
    // Every layer of the node is the same 16 px box at its top left (the box has no border,
    // so nothing shifts them): the ring, the spinner, the fill; the pulse 4 px around it.
    const layer = () => div().absolute().top(0).left(0).size(16).rounded(8);
    const node = div()
      .relative()
      .size(16)
      .flex_none()
      // the pulse around the step being done
      .when(doing, (el) =>
        el.child(
          div()
            .absolute()
            .top(-4)
            .left(-4)
            .size(24)
            .rounded(12)
            .bg(now + "2e")
            .loop("opacity", { from: 0.2, to: 1, period: 1600 }),
        ),
      )
      // waiting: a ring; being done: the spinner (its own faint track is the ring)
      .when(!doing, (el) => el.child(layer().border(1.5).border_color(t.dim).bg(t.popover ?? t.raised)))
      .when(doing, (el) =>
        el.child(
          layer()
            .bg(t.popover ?? t.raised)
            .flex()
            .items_center()
            .justify_center()
            .child(Icon("spinner", 16).text_color(now).spin(1000)),
        ),
      )
      // done: a filled dot with a check, faded in when the step completes
      .child(
        fade(
          layer()
            .id(`${id}-fill`)
            .rounded(8)
            .bg(ok)
            .flex()
            .items_center()
            .justify_center()
            .opacity(done ? 1 : 0)
            .child(Icon("check", 11).text_color(t.popover ?? t.background)),
        ),
      );
    // The line down to the next step: grey, coloured in (faded) once this one is done.
    const line = div()
      .relative()
      .w(2)
      .flex_1()
      .min_h(8)
      .my(3)
      .rounded(1)
      .bg(t.border)
      .child(fade(div().id(`${id}-line`).absolute().inset_0().rounded(1).bg(ok).opacity(done ? 1 : 0), 500));
    const label = doing ? x.active ?? x.subject : x.subject;
    const text = v_flex()
      .flex_1()
      .min_w(0)
      .pt(0.5)
      .pb(last ? 0 : 12)
      .gap(2)
      .child(
        div()
          .text_size(TEXT.small)
          .when(doing, (el) => el.font_medium().text_color(t.foreground))
          .when(done, (el) => el.text_color(t.muted))
          .when(!doing && !done, (el) => el.text_color(t.dim))
          .child(label),
      )
      .when(waits.length > 0, (el) =>
        el.child(
          div()
            .text_size(TEXT.badge)
            .text_color(t.dim)
            .child(`waits for ${waits.map((b) => `#${b}`).join(", ")}`),
        ),
      );
    return h_flex()
      .id(id)
      .relative()
      .items_start()
      .gap(8)
      // the entrance: each step 40 ms after the one above, sliding up a little
      .opacity(entering ? 0 : 1)
      .top(entering ? 6 : 0)
      .transition("opacity", { duration: 260, delay: i * 40, easing: "ease-out" })
      .transition("top", { duration: 300, delay: i * 40, easing: "ease-out" })
      .child(v_flex().w(24).flex_none().self_stretch().items_center().child(node).when(!last, (el) => el.child(line)))
      .child(text);
  }
}
