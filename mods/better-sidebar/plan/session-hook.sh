#!/bin/sh
# herdr-ben: Claude Code SessionStart hook (startup, resume, clear, compact, fork), set up by
# setup.sh. Says which Claude session runs in which Herdr terminal, so the sidebar can show
# that session's task list (~/.claude/tasks/<session>/<id>.json) when its row is hovered:
# Herdr doesn't know Claude's session id. Writes ~/.cache/claude-plan/<terminal>.json =
# {"session": "...", "at": <seconds>}. Outside Herdr (no HC_TERMINAL_ID) it does nothing.
# Plain sh + sed (no jq): it runs on every session start and must stay quick and quiet.
in=$(cat)
t=${HC_TERMINAL_ID:-}
case "$t" in ""|*[!A-Za-z0-9_-]*) exit 0 ;; esac
# A sub-agent's own start carries agent_id: its parent's row keeps the parent's list.
case "$in" in *'"agent_id"'*) exit 0 ;; esac
s=$(printf '%s' "$in" | sed -n 's/.*"session_id"[[:space:]]*:[[:space:]]*"\([A-Za-z0-9_-]*\)".*/\1/p')
[ -n "$s" ] || exit 0
d="$HOME/.cache/claude-plan"
mkdir -p "$d" "$HOME/.claude/tasks" "$HOME/.cache/claude-pr" 2>/dev/null
printf '{"session":"%s","at":%s}\n' "$s" "$(date +%s)" > "$d/$t.json.$$" && mv -f "$d/$t.json.$$" "$d/$t.json"
# The PRs this terminal's sessions created (pr-hook.sh) stay on its row after /clear, compact
# or resume: the new session joins them. A fresh start doesn't: Herdr reuses terminal ids.
f="$HOME/.cache/claude-pr/$t"
src=$(printf '%s' "$in" | sed -n 's/.*"source"[[:space:]]*:[[:space:]]*"\([a-z]*\)".*/\1/p')
case "$src" in
  clear|compact|resume) [ -f "$f" ] && { grep -qxF "s $s" "$f" || printf 's %s\n' "$s" >> "$f"; } ;;
esac
exit 0
