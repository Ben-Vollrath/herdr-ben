// herdr-ben: Claude Code sessions come back after a reboot. Herdr's core brings a lost terminal
// back as a plain shell in its last folder (same address, same space and tab) and never runs its
// program again, so after a restart every space was there but without its Claude. This mod notes
// where Claude runs ({session, pid} per terminal, localStorage `running`; pid = the shell Claude
// runs in) and, when such a terminal shows its shell again with a *different* pid (a new shell:
// the terminal was lost and recovered), types `claude --resume <session>` into it, once.
// Same pid = the person ended Claude themselves: the note is dropped, nothing is typed.
// The session id comes from ~/.cache/claude-plan/<terminal>.json (better-sidebar's SessionStart
// hook, kept up to date on /clear, resume and compact). What it did: data/ben-resume/log.txt.
// It draws nothing, so the layout runs it as an empty floating block.
import { View, div } from "gpui-kit";
import { appHome, checking, hc, home, readTextFile, terminals } from "herdr";
import * as fs from "fs/promises";

const KEY = "running";
const TICK_MS = 10000;
// Right after the app starts (a reboot) every pass runs; later every third one.
const FAST_FOR_MS = 3 * 60 * 1000;
const SLOW_EVERY = 3;
const ID = /^[A-Za-z0-9-]+$/;
const CLAUDE = /^claude(\.exe)?$/i;
const LOG_LINES = 200;
const GONE_MS = 2 * 60 * 1000;

const slash = (p) => String(p).replace(/\\/g, "/");

function loadRunning() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

function stamp() {
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

class BenResume extends View {
  init(_props, cx) {
    if (checking()) return;
    this.running = loadRunning();
    this.started = Date.now();
    this.ticks = 0;
    this.busy = false;
    this.first = true;
    this.goneSince = new Map();
    this.mapDir = `${slash(home())}/.cache/claude-plan`;
    this.logDir = `${slash(appHome())}/data/ben-resume`;
    this.lines = null;
    cx.timer.every(TICK_MS, () => {
      this.ticks++;
      const fast = Date.now() - this.started < FAST_FOR_MS;
      if (fast || this.ticks % SLOW_EVERY === 0) this.pass();
    });
  }

  async pass() {
    if (this.busy) return;
    this.busy = true;
    try {
      const list = terminals();
      // The core may not be up yet right after a reboot: keep every note until it is.
      if (!list.length) return;
      const seen = new Set();
      const todo = new Set();
      for (const t of list) {
        if (!t?.address) continue;
        seen.add(t.address);
        const noted = !!this.running[t.address];
        if (noted && t.state !== "live") todo.add(t.address);
        if (String(t.address).includes("/") || t.parent || !t.labels?.["herdr.space"] || t.state !== "live") continue;
        const claude = t.program?.key === "claude";
        // New Claude to note; a noted one that shows something else now; and on the first
        // pass every noted one, in case the live data still names the lost program.
        if ((claude && !noted) || (noted && (!claude || this.first))) todo.add(t.address);
      }
      for (const a of Object.keys(this.running)) if (!seen.has(a)) todo.add(a);
      this.first = false;
      for (const a of todo) await this.look(a);
    } catch (error) {
      console.warn(`ben-resume: ${error}`);
    } finally {
      this.busy = false;
    }
  }

  async look(address) {
    let r;
    try {
      r = await hc(["get", address, "--json"]);
    } catch {
      return;
    }
    let t;
    try {
      t = JSON.parse(r?.stdout ?? "");
    } catch {
      return;
    }
    if (r.code !== 0) {
      if (t?.error?.kind === "not_found") this.gone(address, "terminal gone");
      return;
    }
    if (t.state !== "live") return this.gone(address, "terminal finished");
    this.goneSince.delete(address);
    const pid = t.pid, fg = t.foreground;
    if (!pid || !fg?.pid) return;
    const noted = this.running[address];
    if (CLAUDE.test(fg.name ?? "")) {
      const session = (await this.session(address)) ?? noted?.session ?? null;
      if (!noted) this.log(`${address}: Claude ${session ?? "(no session id)"} noted`);
      if (!noted || noted.pid !== pid || noted.session !== session) this.save(address, { session, pid });
      return;
    }
    if (!noted) return;
    // Something else runs in the shell (not Claude, not the bare shell): wait.
    if (fg.pid !== pid) return;
    if (pid === noted.pid) return this.drop(address, "Claude ended");
    // A new shell: the terminal was lost while Claude ran in it.
    const session = (await this.session(address)) ?? noted.session;
    this.drop(address, null);
    if (!session || !ID.test(session)) return this.log(`${address}: recovered, but no session id to resume`);
    const line = `claude --resume ${session}`;
    try {
      const sent = await hc(["send", address, line]);
      this.log(sent?.code === 0 ? `${address}: recovered, sent "${line}"` : `${address}: recovered, "${line}" failed: ${(sent?.stderr || sent?.stdout || "").trim()}`);
    } catch (error) {
      this.log(`${address}: recovered, "${line}" failed: ${error}`);
    }
  }

  // A terminal that ended (tab closed) loses its note, but only once it has stayed ended for
  // GONE_MS and the app has run for a while: a terminal the core is still bringing back after a
  // reboot must keep its note.
  gone(address, why) {
    if (!this.running[address]) return;
    const now = Date.now();
    if (!this.goneSince.has(address)) this.goneSince.set(address, now);
    if (now - this.started < FAST_FOR_MS || now - this.goneSince.get(address) < GONE_MS) return;
    this.goneSince.delete(address);
    this.drop(address, why);
  }

  async session(address) {
    try {
      const v = JSON.parse((await readTextFile(`${this.mapDir}/${address}.json`)) ?? "null");
      return typeof v?.session === "string" && ID.test(v.session) ? v.session : null;
    } catch {
      return null;
    }
  }

  save(address, value) {
    this.running[address] = value;
    localStorage.setItem(KEY, JSON.stringify(this.running));
  }

  drop(address, why) {
    if (!this.running[address]) return;
    delete this.running[address];
    localStorage.setItem(KEY, JSON.stringify(this.running));
    if (why) this.log(`${address}: ${why}, note dropped`);
  }

  // One write at a time, in order.
  log(text) {
    this.logging = (this.logging ?? Promise.resolve()).then(() => this.write(text));
  }

  async write(text) {
    try {
      if (!this.lines) {
        await fs.mkdir(this.logDir, { recursive: true });
        this.lines = ((await readTextFile(`${this.logDir}/log.txt`)) ?? "").split("\n").filter(Boolean);
      }
      this.lines.push(`${stamp()} ${text}`);
      this.lines = this.lines.slice(-LOG_LINES);
      await fs.writeFile(`${this.logDir}/log.txt`, this.lines.join("\n") + "\n");
    } catch (error) {
      console.warn(`ben-resume: ${text} (${error})`);
    }
  }

  render() {
    return div();
  }
}

export default BenResume;
