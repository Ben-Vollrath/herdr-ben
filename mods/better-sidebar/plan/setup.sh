#!/bin/sh
# herdr-ben: one-time setup for the sidebar's plan card (views/plan.js), in
# ~/.claude/settings.json (a backup first: settings.json.before-plan):
#   - env CLAUDE_CODE_ENABLE_TODO_TOOLS=1: Claude Code's own task tools (TaskCreate,
#     TaskUpdate, …), off by default for this model, so each session keeps its plan and
#     progress in ~/.claude/tasks/<session>/<id>.json;
#   - a SessionStart hook (session-hook.sh) that says which session runs in which terminal.
#   sh setup.sh        set both up (again: nothing changes)
#   sh setup.sh off    take both out
# Running sessions pick it up on their next start (or /clear).
set -eu
settings="$HOME/.claude/settings.json"
home=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
hook="$home/mods/better-sidebar/plan/session-hook.sh"
command -v cygpath >/dev/null 2>&1 && hook=$(cygpath -m "$hook")
cmd="sh \"$hook\""
command -v jq >/dev/null 2>&1 || { echo "needs jq" >&2; exit 1; }
[ -f "$settings" ] || echo '{}' > "$settings"
[ -f "$settings.before-plan" ] || cp "$settings" "$settings.before-plan"
# Our hook entry is the one whose command names plan/session-hook.sh.
mine='(.command // "") | test("plan/session-hook[.]sh")'
tmp=$(mktemp)
if [ "${1:-}" = "off" ]; then
  jq "del(.env.CLAUDE_CODE_ENABLE_TODO_TOOLS)
    | if .hooks.SessionStart then .hooks.SessionStart |= map(select(any(.hooks[]?; $mine) | not)) else . end" \
    "$settings" > "$tmp"
else
  jq --arg cmd "$cmd" ".env.CLAUDE_CODE_ENABLE_TODO_TOOLS = \"1\"
    | .hooks.SessionStart = ((.hooks.SessionStart // []) | map(select(any(.hooks[]?; $mine) | not)))
      + [{matcher: \"^(startup|resume|clear|compact|fork)\$\", hooks: [{type: \"command\", command: \$cmd, timeout: 10}]}]" \
    "$settings" > "$tmp"
fi
[ -s "$tmp" ] && cat "$tmp" > "$settings"
rm -f "$tmp"
echo "${1:-on}: $settings"
