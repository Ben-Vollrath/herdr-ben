// herdr-ben: the session actions in this sidebar: + on a space opens herdr-ben's new menu
// for it (a terminal or an agent), right-click on a session opens herdr-ben's session menu, and
// the x on a hovered session closes it, asking first as herdr-ben does (close-plan.js, copied
// from herdr-ben: mods can't import from each other). The menus are the herdr-ben-* mods.
import { h_flex } from "gpui-base";
import { run, openOverlay } from "herdr";
import { plan, asks } from "./close-plan.js";
import { Icon } from "./ui.js";

// Closes the picked { spaces, tabs, panes }; asks first when a whole space or a working
// agent would end (herdr-ben-close), else at once.
export function closeAsk(picked) {
  const p = plan(picked);
  if (!asks(p)) for (const c of p.commands) run(c.name, c.args);
  else openOverlay({ mod: "herdr-ben-close", kind: "dialog", width: 380, height: 150, props: picked });
}

export function sessionMenu(pane, terminal) {
  openOverlay({ mod: "herdr-ben-menu", kind: "popup", width: 220, height: 300, props: { tab: "pane", target: { pane, terminal } } });
}

// The menu is for this space without showing it: the shown space stays until a session
// is picked there (herdr-ben-new-menu's `space` prop); Esc leaves everything as it was.
export function newSession(space) {
  openOverlay({ mod: "herdr-ben-new-menu", kind: "popup", width: 340, height: 640, props: { space: space.id } });
}

// A small icon button that keeps its press from the row under it (rows select on mouse-up).
export function rowButton(id, icon, size, tooltip, t, fn) {
  return h_flex()
    .id(id)
    .size(18)
    .flex_none()
    .items_center()
    .justify_center()
    .rounded(5)
    .cursor_pointer()
    .text_color(t.dim)
    .hover((s) => s.bg(t.hover).text_color(t.foreground))
    .tooltip(tooltip)
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_mouse_up("left", (_e, cx) => cx.stop_propagation())
    .on_click((_e, cx) => {
      cx.stop_propagation();
      fn(cx);
    })
    .child(Icon(icon, size));
}

export const CLOSE_ICON = "close";
export const PLUS_ICON = "plus";
