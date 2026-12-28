// herdr-ben: Quick access, at the bottom of the lists view: my most-used spaces. A click
// starts a new Claude Code session in the space's main checkout and shows it; a right-click
// starts one in a new git worktree (ben-worktree: a new branch from the remote's main branch,
// fetched first, its own space nested under the repo's, Claude as its first tab). A space is added or removed
// with the star on its row (while hovered); a chip's x removes it too. Kept by folder
// (and machine), so a closed space opens again for its folder, with Claude in it.
import { div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { spaces, run, knownAgents, openOverlay } from "herdr";
import { TEXT } from "./ui.js";
import { CLOSE_ICON, rowButton } from "./session-actions.js";

const KEY = "quick.spaces";
const CLAUDE = { name: "Claude Code", run: ["claude"] };

// Folders compare as Herdr mixes them on Windows: C:\x, C:/x, c:/x/.
export const norm = (f) => String(f ?? "").replace(/\\/g, "/").replace(/\/+$/, "").replace(/^([a-z]):/, (_m, d) => `${d.toUpperCase()}:`);
const same = (item, s) => (s.machine ?? null) === (item.machine ?? null) && norm(s.folder) === norm(item.folder);

export class Quick {
  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
      this.items = Array.isArray(saved) ? saved.filter((x) => x && typeof x.folder === "string") : [];
    } catch {
      this.items = [];
    }
    this.claude = null;
    this.hovered = null;
  }

  // Claude Code as Herdr's agent menus start it (its `run` and icon), asked once.
  load(cx) {
    cx.spawn(async (cx) => {
      const list = await knownAgents().catch(() => []);
      this.claude = list.find((a) => a.run?.[0] === "claude" || /^claude code$/i.test(a.name ?? "")) ?? null;
      cx.notify();
    });
  }

  save() {
    localStorage.setItem(KEY, JSON.stringify(this.items));
  }

  has(w) {
    return this.items.some((x) => same(x, w));
  }

  toggle(w) {
    if (this.has(w)) this.items = this.items.filter((x) => !same(x, w));
    else this.items.push({ folder: w.folder, machine: w.machine ?? null, name: w.name });
    this.save();
  }

  // The item for an open space, if it is in Quick access.
  itemFor(space) {
    return this.items.find((x) => same(x, space)) ?? null;
  }

  // Each open space's avatar colour (space.colors), kept with its item so a closed space
  // keeps it here, and gets it back when opened again. Saved only when one changed.
  keepColors(sp, colors) {
    let changed = false;
    for (const item of this.items) {
      const there = sp.find((s) => same(item, s));
      const color = there ? colors[there.id] : null;
      if (color && item.color !== color) {
        item.color = color;
        changed = true;
      }
    }
    if (changed) this.save();
  }

  remove(item) {
    this.items = this.items.filter((x) => x !== item);
    this.save();
  }

  // A new Claude Code tab in the item's space, then that space shown; with no space
  // open for the folder, a new one with Claude in it.
  open(item) {
    const c = this.claude ?? CLAUDE;
    const there = spaces().find((s) => same(item, s));
    if (!there) return run("space.new", { name: item.name, folder: item.folder, machine: item.machine ?? "", tab: c.name, argv: c.run });
    run("tab.new", { space: there.id, folder: there.folder, name: c.name, argv: c.run });
    if (!there.active) run("space.select", { id: there.id });
  }

  // avatarOf(space, color?): the spaces view's avatar, the same as on its rows; a closed space
  // in the colour it had (grey if it never had one here).
  // A new branch claude/<date-time> and its worktree, made at once by ben-worktree (from
  // origin/main, fetched first: `base: "remote"`), opened as a space with Claude Code in it.
  openWorktree(item, now = new Date()) {
    const c = this.claude ?? CLAUDE;
    const there = spaces().find((s) => same(item, s));
    const two = (n) => String(n).padStart(2, "0");
    const branch = `claude/${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
    const where = there ? { space: there.id } : { folder: item.folder, machine: item.machine ?? null };
    openOverlay({ mod: "ben-worktree", kind: "dialog", width: 460, height: 280, props: { ...where, branch, base: "remote", tab: c.name, argv: c.run } });
  }

  render(t, avatarOf) {
    if (!this.items.length) return null;
    const sp = spaces();
    const c = this.claude;
    // A fresh icon per chip: an element can have only one parent.
    const pic = () => (c?.icon ? (c.tint ? svg(c.icon).size(13).flex_none().text_color(t.dim) : image(c.icon).w(13).h(13).flex_none()) : null);
    const chip = (item, i) => {
      const there = sp.find((s) => same(item, s));
      const name = there?.name ?? item.name;
      const hovered = this.hovered === i;
      return h_flex()
        .id(`quick-${i}`)
        .h(26)
        .max_w(150)
        .pl(4)
        .pr(4)
        .gap(6)
        .items_center()
        .rounded(7)
        .border_1()
        .border_color(t.border)
        .cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .tooltip(`${name}: click for Claude Code on main${there ? "" : " (opens the space)"}, right-click for Claude Code in a new worktree from origin/main`)
        .on_hover((on, cx) => {
          if (on) this.hovered = i;
          else if (this.hovered === i) this.hovered = null;
          cx.notify();
        })
        .on_click((_e, cx) => {
          this.open(item);
          cx.notify();
        })
        .on_mouse_down("right", (_e, cx) => {
          cx.stop_propagation();
          this.openWorktree(item);
        })
        .child(there ? avatarOf(there) : avatarOf({ id: null, name }, item.color ?? null))
        .child(div().min_w(0).truncate().text_size(TEXT.label).text_color(there ? t.foreground : t.muted).child(name))
        // One 18px slot for the icon or, while hovered, the x: the chip keeps its width. A
        // wider chip wrapped to the next line, lost the hover, shrank back: an endless jiggle.
        .child(
          hovered
            ? rowButton(`quick-remove-${i}`, CLOSE_ICON, 10, "Remove from quick access", t, (cx) => {
                this.hovered = null;
                this.remove(item);
                cx.notify();
              })
            : h_flex().size(18).flex_none().items_center().justify_center().children(c?.icon ? [pic()] : []),
        );
    };
    return v_flex()
      .id("quick-access")
      .flex_none()
      .px(8)
      .pt(6)
      .pb(8)
      .gap(6)
      .border_t(1)
      .border_color(t.border)
      .child(div().px(2).text_size(TEXT.caption).text_color(t.dim).child("Quick access · Claude Code"))
      .child(h_flex().flex_wrap().gap(6).children(this.items.map(chip)));
  }
}

