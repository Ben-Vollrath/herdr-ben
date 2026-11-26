// Over9k's help and options, trimmed to what the ben layout still uses (herdr-ben).
// Options: the Claude Code session footer (Over9k's status line, which
// usage-limits reads), asking before closing an idle agent (the close plans in
// over9k-tabs, over9k-menu, better-sidebar), the window's look and a company
// logo for the header (over9k-footer). Saved in shared "sidebar.options" as they
// change. Help: what's left of Over9k's own (help.js). Opened from the sidebar
// footer (over9k-footer). Esc closes. The title bar links to the repo, to star it.
//
// Gone with Over9k's sidebar list, To-do, Timeline and Usage (none in ben): the
// Folders page and setup mode, Space/Agent/Subagent rows, Usage, To-do, Timeline,
// Antigravity's footer, hand-off and Over9k's own updates (they'd pull upstream
// over this fork). Their values stay in "sidebar.options", unused.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { FilePick } from "./file-pick.js";
import { makeLogo, dropLogo, logoView } from "./logo.js";
import { helpTopics } from "./help.js";
import { props, closeOverlay, theme, shared, setShared, home, appHome, exec, readTextFile, notify, layout } from "herdr";

export const DEFAULTS = { claudeStatus: false, askIdle: false, translucent: false, logo: null };
// The mods folder as setup.sh gets it ($3): forward slashes, which sh takes on Windows too.
const MODS = () => `${appHome().replace(/\\/g, "/")}/mods`;
// What the Session footer switch sets up outside Herdr: setup.sh, next to this file.
const SETUP = () => `${MODS()}/over9k-options/setup.sh`;
// Windows: Herdr's exec can't find "sh" (Git's isn't on the Windows PATH), so the
// switch did nothing there. Run Git's sh by its path, with HOME from Herdr's home().
const WIN = /^[A-Za-z]:/.test(home());
const GIT_SH = "C:/Program Files/Git/bin/sh.exe";
const sh = (args) => (WIN
  ? exec(GIT_SH, ["-c", `HOME="$(cygpath -u '${home().replace(/\\/g, "/").replace(/'/g, `'\\''`)}')"; export HOME; exec sh "$@"`, "sh", ...args])
  : exec("sh", args));
// Options' pages (the navigator on the left).
const PAGES = [["claude", "Session footer"], ["closing", "Closing"], ["look", "Look"], ["logo", "Logo"]];
// Over9k on GitHub, where the title bar's Star on GitHub goes.
const REPO = "https://github.com/herunan/herdr-over9k";

// Whether this layout has Over9k's footer, which keeps the layout's look
// (Options › Look).
function hasFooter(node = layout()) {
  return Boolean(node) && (node.content?.mod === "over9k-footer" || (node.children ?? []).some((c) => hasFooter(c)));
}
// Whether this layout's header is Over9k's (over9k-footer without props.footer):
// only then is there somewhere for the logo.
function hasHeader(node = layout()) {
  if (node?.content?.mod === "over9k-footer" && !node.content.props?.footer) return true;
  return (node?.children ?? []).some((c) => hasHeader(c));
}

export default class SidebarOptions extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.tab = "options";
    this.page = "claude"; // Options' page (PAGES)
    this.claude = {}; // what ~/.claude/settings.json has of Over9k's (readClaude)
    this.readClaude();
    cx.timer.every(500, (cx) => { if (this.dirty) { this.dirty = false; cx.notify(); } });
    this.topic = 0; // Help's page (helpTopics)
    this.editing = null; // a logo being chosen: { key, pick }
  }

  // Whether Over9k's status line is really set up (the switch shows that, not
  // just the last click).
  readClaude() {
    readTextFile(`${home()}/.claude/settings.json`).then((text) => {
      let j = {};
      try { j = JSON.parse(text ?? "{}"); } catch {}
      this.claude = { claudeStatus: /over9k[^/"]*\/claude-statusline\.sh/.test(j.statusLine?.command ?? "") };
      this.dirty = true;
    }).catch(() => null);
  }

  set(key, value) {
    setShared("sidebar.options", { ...DEFAULTS, ...(shared("sidebar.options") ?? {}), [key]: value });
    if (key !== "claudeStatus") return;
    sh([SETUP(), "status", value ? "on" : "off", MODS()]).then((r) => {
      if (r?.code === 4) notify({ title: "Over9k needs jq", body: "Install jq (jqlang.org) for this switch, then try again.", level: "warning" });
      this.readClaude();
    }).catch(() => null);
  }

  // One page (PAGES): a heading and a line on what it's for, then its settings.
  options(t, o) {
    o = { ...o, ...this.claude }; // the Claude Code switch shows what's set up
    const group = (title, about) => v_flex().flex_none().pb(10).gap(3)
      .child(div().text_size(16).font_semibold().text_color(t.foreground).child(title))
      .when(Boolean(about), (el) => el.child(div().text_size(12).text_color(t.dim).child(about ?? "")));
    // A note beneath the label (under) when it needs one.
    const check = ([key, text, under]) => h_flex().id(`show-${key}`).min_h(30).py(5).px(4).gap(10).items_center().rounded(7).cursor_pointer()
      .hover((s) => s.bg(t.hover)).on_click(() => this.set(key, !o[key]))
      .child(h_flex().size(16).flex_none().rounded(4).items_center().justify_center()
        .border_1().border_color(o[key] ? t.accent : t.input).bg(o[key] ? t.accent : t.background)
        .when(o[key], (el) => el.child(svg("mods/workspace-chrome/check.svg").size(11).text_color(t.accent_foreground))))
      .child(v_flex().flex_1().min_w(0).child(div().text_color(t.foreground).child(text))
        .when(Boolean(under), (el) => el.child(div().text_size(11).text_color(t.dim).child(under ?? ""))));
    const page = v_flex().flex_none();
    if (this.page === "closing") return page
      .child(group("Closing", "A space, or an agent that's still working, always asks first."))
      .child(check(["askIdle", "Ask before closing an idle agent", "Off: it closes at once, and can be resumed from the + menu"]));
    if (this.page === "look") return page
      .child(group("Look", "The window itself. Colours stay your theme's."))
      .child(check(["translucent", "Translucent", "Frosted glass: the sidebar and bars show what's behind the window, blurred. Terminals stay solid. The blur needs macOS, Windows, or a Wayland desktop that does it, such as KDE"]));
    if (this.page === "logo") return page
      .child(group("Logo", "Your company's logo in the sidebar's header, in place of Herdr's icon and as high. SVG, PNG or JPEG."))
      .child(this.logoSlot(t, o, "light", "Light themes", "#ffffff"))
      .child(this.logoSlot(t, o, "dark", "Dark themes", "#1b1d23"))
      .child(div().pt(8).text_size(11).text_color(t.dim).child("Set just one and it shows on both."));
    return page
      .child(group("Session footer", "The line under Claude Code's prompt: model, effort, context, cache, and your 5-hour and weekly limits."))
      .child(check(["claudeStatus", "Claude Code", "Needed for the plan limits in the status bar (usage-limits reads what it writes)."]))
      .child(div().pt(8).text_size(11).text_color(t.dim).child("While it's on, it shows instead of any status line you set up yourself; yours comes back when it's off. Applies to sessions you start next."));
  }

  // One of Options › Logo's two: its name, the logo on a sample of that kind of
  // background (bg), Choose… / Change… (a file chooser under the row) and Remove.
  logoSlot(t, o, slot, text, bg) {
    const cur = o.logo?.[slot], key = `logo-${slot}`, editing = this.editing?.key === key;
    const button = (id, label, fn) => h_flex().id(id).h(22).px(8).flex_none().rounded(6).items_center().cursor_pointer()
      .border_1().border_color(t.input).text_size(11.5).text_color(t.dim).hover((s) => s.text_color(t.foreground))
      .on_click((_e, cx) => { fn(cx); cx.notify(); }).child(label);
    return v_flex().flex_none()
      .child(h_flex().id(key).min_h(40).px(4).gap(10).items_center().rounded(7)
        .child(div().w(100).flex_none().text_color(t.foreground).child(text))
        .child(h_flex().flex_1().min_w(0).items_center()
          .child(cur
            ? h_flex().h(32).px(10).flex_none().items_center().rounded(6).border_1().border_color(t.border).bg(bg)
              .child(logoView(cur, { ...t, foreground: slot === "dark" ? "#ffffff" : "#1b1d23" }))
            : div().text_color(t.muted).child("None")))
        .when(Boolean(cur) && !editing, (el) => el.child(button(`${key}-remove`, "Remove", () => this.setLogo(slot, null))))
        .child(button(`${key}-change`, editing ? "Cancel" : cur ? "Change\u2026" : "Choose\u2026", () => {
          this.editing = editing ? null : { key, pick: new FilePick({ home: home(), done: (f, cx) => this.addLogo(slot, f, cx) }) };
        })))
      .when(editing, (el) => el.child(div().px(4).pb(6).child(this.editing.pick.view(t))));
  }

  // A picked logo (logo.js makes it): saved, and the slot's earlier one goes.
  // Why it couldn't be used shows under the chooser.
  addLogo(slot, f, cx) {
    const pick = this.editing?.pick;
    cx.spawn(async (cx) => {
      const r = await makeLogo(slot, f);
      if (r.error) { if (pick) pick.error = r.error; return cx.notify(); }
      this.setLogo(slot, r.logo);
      this.editing = null;
      cx.notify();
    });
  }

  // A slot's logo set (or null: Remove), and its earlier copies gone.
  setLogo(slot, value) {
    const old = this.opts().logo?.[slot];
    this.set("logo", { ...(this.opts().logo ?? {}), [slot]: value });
    if (old) dropLogo(old);
  }

  // The left column: Options' pages, or Help's pages under their parts. The
  // picked one is highlighted.
  nav(t) {
    const item = (id, text, on, pick) => h_flex().id(`nav-${id}`).h(28).px(10).items_center().rounded(7).cursor_pointer()
      .text_color(on ? t.foreground : t.muted).when(on, (el) => el.bg(t.raised).font_medium()).hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_click((_e, cx) => { pick(); cx.notify(); }).child(div().truncate().child(text));
    const head = (text) => div().px(10).pt(12).pb(4).text_size(10.5).text_color(t.dim).child(text.toUpperCase());
    const col = v_flex().id("nav").w(176).flex_none().h_full().overflow_y_scrollbar().pr(10).border_r_1().border_color(t.border);
    if (this.tab !== "help") return col.children(PAGES.filter(([id]) => (id !== "logo" || hasHeader()) && (id !== "look" || hasFooter()))
      .map(([id, text]) => item(id, text, this.page === id, () => { this.page = id; })));
    const topics = helpTopics(t);
    return col.children(topics.flatMap((x, i) => [...(i === 0 || topics[i - 1].part !== x.part ? [head(x.part)] : []),
      item(`help-${i}`, x.title, this.topic === i, () => { this.topic = i; })]));
  }

  // One Help page: its part and title, the page, then Previous and Next.
  help(t) {
    const topics = helpTopics(t), i = Math.min(this.topic, topics.length - 1), x = topics[i];
    const step = (id, label, to) => h_flex().id(id).h(28).px(10).gap(6).items_center().rounded(7).cursor_pointer()
      .border_1().border_color(t.input).text_size(12).text_color(t.muted).hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_click((_e, cx) => { this.topic = to; cx.notify(); }).child(label);
    return v_flex().flex_none().gap(14)
      .child(v_flex().gap(3)
        .child(div().text_size(10.5).text_color(t.dim).child(x.part.toUpperCase()))
        .child(div().text_size(16).font_semibold().text_color(t.foreground).child(x.title)))
      .child(x.el)
      .child(h_flex().pt(10).gap(8)
        .when(i > 0, (el) => el.child(step("help-prev", `\u2190 ${topics[i - 1].title}`, i - 1)))
        .child(div().flex_1())
        .when(i < topics.length - 1, (el) => el.child(step("help-next", `${topics[i + 1].title} \u2192`, i + 1))));
  }

  // The options as they are now.
  opts() {
    return { ...DEFAULTS, ...(shared("sidebar.options") ?? {}) };
  }

  render(cx) {
    const t = theme();
    const o = this.opts();
    const tab = (id, text) => div().id(`tab-${id}`).px(10).h(26).flex().items_center().rounded(6).cursor_pointer()
      .text_color(this.tab === id ? t.foreground : t.dim).when(this.tab === id, (el) => el.bg(t.raised))
      .hover((s) => s.text_color(t.foreground)).on_click((_e, cx) => { this.tab = id; cx.notify(); }).child(text);
    return v_flex().id("over9k-options").track_focus(this.handle)
      .on_key_down((e, cx) => { if (e.key === "escape") { closeOverlay(props().overlay); cx.stop_propagation(); } })
      .size_full().min_h(0).p(18).bg(t.popover).text_size(12.8).text_color(t.foreground)
      .child(h_flex().items_center().gap(8)
        .child(div().text_size(15).font_semibold().child("Extension Settings"))
        .child(h_flex().flex_1().gap(2).pl(8).child(tab("options", "Options")).child(tab("help", "Help")))
        .child(h_flex().id("star-github").h(24).px(8).gap(5).flex_none().items_center().rounded(6).cursor_pointer()
          .text_size(11.5).text_color(t.dim).hover((s) => s.bg(t.hover).text_color(t.foreground))
          .on_click((_e, cx) => cx.open_url(REPO))
          .child(svg("mods/over9k-options/star.svg").size(12).flex_none()).child("Star on GitHub"))
        .child(div().text_size(11).text_color(t.dim).child("Esc")))
      // The navigator, then the page, which scrolls when it's long.
      .child(h_flex().flex_1().min_h(0).pt(14).gap(18).items_start()
        .child(this.nav(t))
        .child(v_flex().id(`body-${this.tab}-${this.tab === "help" ? this.topic : this.page}`).flex_1().min_w(0).h_full().overflow_y_scrollbar()
          // Room on the right for the scrollbar.
          .child(div().pr(14).pb(8).child(this.tab === "help" ? this.help(t) : this.options(t, o)))));
  }
}
