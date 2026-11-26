// herdr-ben: the PRs a Claude session created, on its row in the lists view: one icon (the PR
// icons the sidebar always used), coloured by the most urgent PR, with its number (one PR) or
// the count (several). Resting on it opens a card listing them all; a click there opens one.
//
// Who made which PR: ~/.cache/claude-pr/<terminal>, written by ../plan/pr-hook.sh after each
// `gh pr create` (lines `s <session>`, `pr <owner>/<repo>#<n>`). A row shows the file's PRs only
// while the terminal runs one of the file's sessions (Plans knows which session that is), so a
// terminal id Herdr reuses later never inherits them. The folder's branch plays no part: an
// unrelated session in a folder that is on a PR's branch shows nothing.
// The folder is watched; the PRs themselves are read with `gh pr view` (PRStatusObserver).
import { div } from "gpui-kit";
import { v_flex, h_flex, HoverCard } from "gpui-base";
import { agents, home, readTextFile, checking } from "herdr";
import { TEXT, Icon } from "./ui.js";
import { prAppearance, byUrgency, ownKey } from "../git/pr-status.js";

const ADDRESS = /^[A-Za-z0-9_-]+$/;
const SESSION = /^[A-Za-z0-9_-]+$/;
const PR_LINE = /^pr ([\w.-]+\/[\w.-]+)#([1-9][0-9]*)$/;
const CARD_W = 340;
const slash = (p) => String(p ?? "").replace(/\\/g, "/");

export class OwnPRs {
  constructor(plans, observer) {
    this.plans = plans;
    this.observer = observer;
    this.files = new Map(); // terminal address -> { sessions: Set, prs: [{repository, number}] }
    this.asked = new Set(); // addresses whose file was read (or is being read)
  }

  load(cx) {
    if (checking()) return;
    this.dir = `${slash(home()).replace(/\/$/, "")}/.cache/claude-pr`;
    this.cx = cx;
    this.plans.watch(cx, this.dir, (paths) => this.changed(paths));
  }

  changed(paths) {
    const all = paths === null || paths.some((p) => p === this.dir || p === `${this.dir}/`);
    const which = all
      ? [...this.asked]
      : paths.map((p) => p.slice(this.dir.length + 1)).filter((a) => ADDRESS.test(a));
    for (const a of which) this.read(a);
  }

  async read(address) {
    this.asked.add(address);
    const text = await readTextFile(`${this.dir}/${address}`).catch(() => null);
    const sessions = new Set();
    const prs = new Map();
    for (const line of String(text ?? "").split(/\r?\n/)) {
      if (line.startsWith("s ") && SESSION.test(line.slice(2))) sessions.add(line.slice(2));
      const m = PR_LINE.exec(line);
      if (m) prs.set(ownKey(m[1], m[2]), { repository: m[1], number: Number(m[2]) });
    }
    const next = { sessions, prs: [...prs.values()] };
    const was = this.files.get(address);
    if (was && JSON.stringify([[...was.sessions], was.prs]) === JSON.stringify([[...sessions], next.prs])) return;
    this.files.set(address, next);
    try {
      this.cx?.notify();
    } catch {
      // the view is gone
    }
  }

  // The PRs a local agent's session created ([] when none, or not known yet: then asked).
  for(a) {
    const address = a?.address;
    if (!this.dir || !address || !ADDRESS.test(address)) return [];
    if (!this.asked.has(address)) {
      this.read(address);
      return [];
    }
    const f = this.files.get(address);
    if (!f?.prs.length) return [];
    const s = this.plans.session(address);
    return s && f.sessions.has(s) ? f.prs : [];
  }

  // Every live agent's PRs are kept read (cheap: nothing is due most of the time).
  refresh(cx) {
    if (!this.dir) return;
    const list = agents().flatMap((a) => (this.asked.has(a.address) ? this.for(a) : []));
    this.observer.refreshOwned(list, cx);
  }

  // The row's badge, or null: no PR of its own (or none read yet).
  badge(a, t) {
    const prs = this.for(a)
      .map((p) => this.observer.ownedEntries.get(ownKey(p.repository, p.number)))
      .filter(Boolean)
      .sort(byUrgency);
    if (!prs.length) return null;
    const lead = prAppearance(prs[0], t);
    const label = prs.length > 1 ? String(prs.length) : lead.ready ? `#${prs[0].number} ✓` : `#${prs[0].number}`;
    const trigger = h_flex()
      .id(`own-pr-${a.address}`)
      .flex_none()
      .gap(3)
      .px(3)
      .py(1)
      .rounded(5)
      .items_center()
      .text_color(lead.color)
      .cursor_pointer()
      .hover((s) => s.bg(t.selected))
      // The plan card and this one never show together.
      .on_hover((on, cx) => {
        if (on) this.plans.dismiss(cx);
      })
      .child(Icon(lead.icon).size(13).flex_none())
      .child(div().text_size(TEXT.caption).when(prs.length > 1, (el) => el.font_medium()).child(label));
    return HoverCard.new(`own-pr-card-${a.address}`)
      .anchor("top_right")
      .open_delay(250)
      .close_delay(250)
      .trigger(trigger)
      .content(this.card(a, prs, t));
  }

  card(a, prs, t) {
    return v_flex()
      .id(`own-pr-list-${a.address}`)
      .w(CARD_W)
      .p(8)
      .gap(2)
      .bg(t.popover ?? t.raised)
      .border_1()
      .border_color(t.border)
      .rounded(10)
      .shadow_lg()
      .text_size(TEXT.small)
      .child(
        div()
          .px(6)
          .pb(4)
          .text_size(TEXT.caption)
          .font_semibold()
          .text_color(t.muted)
          .child(prs.length > 1 ? `Pull requests · ${prs.length}` : "Pull request"),
      )
      .children(prs.map((pr) => this.entry(a, pr, t)));
  }

  // One PR: icon, repo and number, its state; its title below. A click opens it (and nothing
  // else: the row beneath focuses its session on a click).
  entry(a, pr, t) {
    const status = prAppearance(pr, t);
    const url = pr.url || `https://github.com/${pr.repository}/pull/${pr.number}`;
    const repo = pr.repository.split("/").pop();
    const urgent = ["Conflicts", "Checks failed", "Changes requested"].includes(status.label);
    const stop = (_e, cx) => cx.stop_propagation();
    return v_flex()
      .id(`own-pr-${a.address}-${pr.repository}-${pr.number}`)
      .px(6)
      .py(6)
      .gap(3)
      .rounded(7)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .tooltip(`${pr.repository}#${pr.number} · ${status.label}\n${url}`)
      .on_mouse_down("left", stop)
      .on_mouse_up("left", stop)
      .on_click((_e, cx) => {
        cx.stop_propagation();
        cx.open_url(url);
      })
      .child(
        h_flex()
          .gap(6)
          .items_center()
          .child(Icon(status.icon).size(13).flex_none().text_color(status.color))
          .child(div().flex_none().font_medium().text_color(t.foreground).child(repo))
          .child(div().flex_none().text_color(status.color).child(status.ready ? `#${pr.number} ✓` : `#${pr.number}`))
          .child(div().flex_1())
          .child(div().flex_none().text_size(TEXT.caption).text_color(urgent ? status.color : t.dim).child(status.label)),
      )
      .child(div().pl(19).min_w(0).truncate().text_color(t.muted).child(pr.title ?? ""));
  }
}
