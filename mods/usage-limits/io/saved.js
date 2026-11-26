// herdr-ben: Claude's limits as Over9k's status line saves them on every Claude event
// (~/.cache/over9k/usage/claude.json: {at, five_hour, seven_day}, or {at, api} when
// billed by use), so the bar is watched, not polled: no `claude` process on a timer.
import { home, readTextFile } from "herdr";
import { makeWindow, okReport, unavailableReport } from "../lib/report.js";

const HOUR = 3600;
const WEEK = 7 * 24 * HOUR;
const SOURCE = "Claude Code status line";

export const savedDir = () => `${home().replace(/\\/g, "/")}/.cache/over9k/usage`;

export async function readSaved() {
  const text = await readTextFile(`${savedDir()}/claude.json`).catch(() => null);
  try {
    const saved = JSON.parse(text ?? "null");
    return saved && typeof saved === "object" && Number.isFinite(saved.at) ? saved : null;
  } catch {
    return null;
  }
}

function lineWindows(saved) {
  const out = [];
  const add = (w, id, short, long, durationSec) => {
    if (w?.used_percentage != null) out.push(makeWindow({ id, short, long, percent: w.used_percentage, resetsAt: w.resets_at, durationSec }));
  };
  add(saved.five_hour, "session", "5h", "5-hour", 5 * HOUR);
  add(saved.seven_day, "weekly_all", "wk", "Weekly", WEEK);
  return out;
}

// The status line has the 5-hour and weekly limits only. The per-model weeklies and
// the plan come from the last `claude` reading (at start and on ↻), kept while their
// window runs.
// Within one window (same reset, give or take a minute) use only grows: the higher of
// the two readings stands (`claude` rounds, the status line may not: 26 vs 25).
const sameWindow = (a, b) => a.id === b.id && a.resetsAt != null && b.resetsAt != null && Math.abs(a.resetsAt - b.resetsAt) <= 60;

export function savedReport(saved, lastGood, now) {
  if (saved.api) return unavailableReport(SOURCE, `Billed by use (${saved.api}): no plan limits`, saved.at);
  const had = lastGood?.status === "ok" ? lastGood.windows : [];
  const windows = lineWindows(saved).map((w) => {
    const was = had.find((x) => sameWindow(x, w));
    return was && was.percent > w.percent ? { ...w, percent: was.percent } : w;
  });
  if (windows.length === 0) return null;
  const kept = lastGood?.status === "ok"
    ? lastGood.windows.filter((w) => !windows.some((n) => n.id === w.id) && (w.resetsAt == null || w.resetsAt > now))
    : [];
  return okReport(SOURCE, saved.at, [...windows, ...kept], lastGood?.plan ?? null);
}
