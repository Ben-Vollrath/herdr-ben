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
# A background session (Claude's daemon) runs with the env of whichever terminal started the
# daemon, not the one showing it: its HC_TERMINAL_ID would map the wrong terminal. The
# sidebar finds those by name instead (views/plan.js, daemon roster + job files). Known by
# the worker's env, or by its job folder (~/.claude/jobs/<first 8 of the id>, made at dispatch).
[ -z "${CLAUDE_BG_SESSION_CREDENTIAL:-}" ] || exit 0
# A sub-agent's own start carries agent_id: its parent's row keeps the parent's list.
case "$in" in *'"agent_id"'*) exit 0 ;; esac
s=$(printf '%s' "$in" | sed -n 's/.*"session_id"[[:space:]]*:[[:space:]]*"\([A-Za-z0-9_-]*\)".*/\1/p')
[ -n "$s" ] || exit 0
[ ! -e "$HOME/.claude/jobs/${s%%-*}" ] || exit 0
d="$HOME/.cache/claude-plan"
mkdir -p "$d" "$HOME/.claude/tasks" "$HOME/.cache/claude-pr" 2>/dev/null
printf '{"session":"%s","at":%s}\n' "$s" "$(date +%s)" > "$d/$t.json.$$" && mv -f "$d/$t.json.$$" "$d/$t.json"
# The PRs this terminal's sessions created (pr-hook.sh) stay on its row after compact or
# resume: the conversation goes on, so the session joins them. /clear starts a new
# conversation, and a fresh start may be another one (Herdr reuses terminal ids): no PRs.
f="$HOME/.cache/claude-pr/$t"
src=$(printf '%s' "$in" | sed -n 's/.*"source"[[:space:]]*:[[:space:]]*"\([a-z]*\)".*/\1/p')
case "$src" in
  compact|resume) [ -f "$f" ] && { grep -qxF "s $s" "$f" || printf 's %s\n' "$s" >> "$f"; } ;;
esac
exit 0
