// herdr-ben's Help tab, trimmed to what the ben layout still has of herdr-ben's own
// (herdr-ben): each thing as a page of its own (the navigator on the left picks
// one): a small picture of it (made up, nothing in it does anything), then a few
// short lines on how to use it. herdr-ben's sidebar list, To-do, Timeline, Usage,
// hand-off, Pi models and updates aren't in ben, so their pages are gone.
import { div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";

const CHROME = "mods/workspace-chrome";

// The pages, in order: [{ part, title, el }].
export function helpTopics(t) {
  const logo = (name, size = 14) => image(`icons/${name}.svg`).w(size).h(size).flex_none();
  const icon = (path, size = 12, color = t.dim) => svg(path).size(size).flex_none().text_color(color);
  // A picture: a piece of the window on its background.
  const frame = (...rows) => v_flex().flex_none().p(4).rounded(8).bg(t.chrome).border_1().border_color(t.border).text_size(13).children(rows.flat());
  // A piece of a menu (the + menu).
  const menu = (...rows) => v_flex().flex_none().p(4).rounded(8).bg(t.popover).border_1().border_color(t.border).text_size(12.8).children(rows.flat());
  const menuHead = (text) => div().px(9).pt(6).pb(3).text_size(11).text_color(t.dim).child(text);
  const menuRow = (lead, text, end = null, on = false) => h_flex().h(28).px(9).gap(10).items_center().rounded(7).when(on, (el) => el.bg(t.selected))
    .when(Boolean(lead), (el) => el.child(lead)).child(div().flex_1().min_w(0).truncate().child(text))
    .when(Boolean(end), (el) => el.child(end));
  const small = (text, color = t.dim) => div().flex_none().text_size(11).text_color(color).child(text);
  const chev = (dir = "right", size = 11) => icon(`${CHROME}/chevron-${dir}.svg`, size);
  const pct = (n) => div().text_color(n >= 80 ? t.ansi1 : n >= 50 ? t.ansi3 : t.ansi2).child(`${n}%`);
  // A session footer under an agent's prompt: its logo, then the line.
  const footerLine = (l, parts) => h_flex().h(26).px(8).gap(6).items_center().text_size(11.5).text_color(t.muted)
    .child(logo(l, 13)).children(parts);

  // A line under a picture: a key (a word, a key press, a sample) then what it does.
  const key = (k) => h_flex().h(18).px(5).flex_none().rounded(4).items_center().bg(t.raised).border_1().border_color(t.border).text_size(11).text_color(t.foreground).child(k);
  const line = (lead, text) => h_flex().gap(8).items_start().text_size(12).text_color(t.muted)
    .child(h_flex().w(74).flex_none().justify_end().pt(1).child(lead))
    .child(div().flex_1().min_w(0).line_height("18px").child(text));
  const note = (text) => line(div(), text);
  // A page: the picture, then the lines under it (main.js puts the title above).
  const topic = (title, picture, lines) => ({ title, el: v_flex().flex_none().gap(12)
    .child(picture)
    .child(v_flex().gap(6).children(lines)) });
  // A part of the help: a few pages under one name (the navigator's headings).
  const part = (name, ...topics) => topics.map((x) => ({ ...x, part: name }));
  const side = (...pics) => v_flex().gap(6).children(pics.map((p, i) => (i ? h_flex().child(div().w(300).flex_none().child(p)) : p)));

  return [
    part("Agents",
      topic("Resume",
        side(
          menu(menuHead("Resume a session"),
            menuRow(logo("claude"), "Claude Code", h_flex().gap(10).items_center().child(small("12")).child(chev()))),
          menu(menuRow(logo("claude"), "Fix the login bug", small("my-app · 2h"), true),
            menuRow(logo("claude"), "Plan the launch", small("my-app · 1d")),
            menuRow(logo("claude"), "Speed up search", small("my-app · 3d")))), [
          line(key("+"), "On a space in the sidebar: that space's past chats, under Resume a session"),
          line(key("Click"), "Opens it again in a new tab of that space"),
        ]),
      topic("Session footer",
        frame(
          footerLine("claude", [div().child("Opus 5.5 · high"), div().child("context"), pct(42), small("cache 59m"), div().child("5h"), pct(12), small("· 1h 59m"), div().child("week"), pct(83), small("· 2d 1h")])), [
          note("The line under Claude Code's prompt"),
          line(small("cache 59m"), "Until the prompt cache expires. After that the next message re-reads the whole chat"),
          line(small("5h · week"), "Your plan limits. The status bar's limits read them from here"),
          note("Turn it on in Options › Session footer. Any you set up yourself comes back when off"),
        ])),
  ].flat();
}
