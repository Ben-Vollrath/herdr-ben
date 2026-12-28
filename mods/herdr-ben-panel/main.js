// The header over a sub-row herdr-ben shows in the panel (herdr-ben's showInPanel):
// what it is, and a close button that hides the panel (and ends the viewer
// herdr-ben started for it, if any). Reads shared "herdr-ben.panelView":
// { terminal, title, viewer }.

import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { theme, shared, setShared, run, hc } from "herdr";

export default class PanelHead extends View {
  close() {
    const v = shared("herdr-ben.panelView");
    run("layout.hide", { id: "panel" });
    run("layout.select", { stack: "panel-body", child: "files" });
    if (v?.viewer) hc(["kill", v.terminal]).catch(() => null);
    setShared("herdr-ben.panelView", null);
  }

  render() {
    const t = theme();
    const v = shared("herdr-ben.panelView");
    return h_flex().id("panel-head").size_full().px(10).gap(8).items_center().bg(t.chrome).border_b(1).border_color(t.border)
      .text_size(12).text_color(t.muted)
      .child(div().flex_1().min_w(0).truncate().child(v?.title ?? ""))
      .child(h_flex().id("panel-close").size(20).flex_none().items_center().justify_center().rounded(5).cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_click(() => this.close())
        .child(svg("mods/workspace-chrome/x.svg").size(12)));
  }
}
