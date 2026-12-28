// The title bar of a floating file-editor window. A file middle-clicked in Files (`ben-files`,
// its `float()`) opens as a Herdr window whose layout is this bar over a `file-editor` block.
// Dragging the bar moves the window (presses here aren't stopped); × closes it.
// props: { title, path, overlay (Herdr's, for closing) }.
import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { props, theme, closeOverlay } from "herdr";

const MOD = "ben-editor-window";
const BAR = 30;

export default class EditorWindow extends View {
  render() {
    const t = theme(), p = props() ?? {};
    return h_flex().id("bar").size_full().h(BAR).px(10).gap(8).items_center().bg(t.chrome)
      .border_b(1).border_color(t.border).text_size(12).cursor_grab()
      .child(svg(`mods/${MOD}/file.svg`).size(13).flex_none().text_color(t.muted))
      .child(div().flex_none().text_color(t.foreground).font_semibold().child(p.title ?? "File"))
      .child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(p.path ?? ""))
      .child(div().id("close").flex_none().size(20).rounded(5).flex().items_center().justify_center()
        .cursor_pointer().text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
        .tooltip("Close")
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click(() => { if (p.overlay) closeOverlay(p.overlay); })
        .child(svg(`mods/${MOD}/close.svg`).size(14)));
  }
}
