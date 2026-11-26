#!/bin/sh
# herdr-ben: one-time setup for the sidebar's plan card (views/plan.js) and session PRs
# (views/own-prs.js), in ~/.claude/settings.json (a backup first: settings.json.before-plan):
#   - env CLAUDE_CODE_ENABLE_TODO_TOOLS=1: Claude Code's own task tools (TaskCreate,
#     TaskUpdate, …), off by default for this model, so each session keeps its plan and
#     progress in ~/.claude/tasks/<session>/<id>.json;
#   - a SessionStart hook (session-hook.sh) that says which session runs in which terminal;
#   - a PostToolUse hook on Bash (pr-hook.sh) that notes the PRs a session creates.
#   sh setup.sh        set all up (again: nothing changes)
#   sh setup.sh off    take all out
# Running sessions pick it up on their next start (or /clear).
set -eu
settings="$HOME/.claude/settings.json"
home=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
hook="$home/mods/better-sidebar/plan/session-hook.sh"
prhook="$home/mods/better-sidebar/plan/pr-hook.sh"
if command -v cygpath >/dev/null 2>&1; then hook=$(cygpath -m "$hook"); prhook=$(cygpath -m "$prhook"); fi
cmd="sh \"$hook\""
prcmd="sh \"$prhook\""
command -v jq >/dev/null 2>&1 || { echo "needs jq" >&2; exit 1; }
[ -f "$settings" ] || echo '{}' > "$settings"
[ -f "$settings.before-plan" ] || cp "$settings" "$settings.before-plan"
# The folders the sidebar watches (it waits for a missing one).
mkdir -p "$HOME/.cache/claude-plan" "$HOME/.cache/claude-pr" "$HOME/.claude/tasks"
# Our hook entries are the ones whose command names plan/session-hook.sh or plan/pr-hook.sh.
mine='(.command // "") | test("plan/session-hook[.]sh")'
minepr='(.command // "") | test("plan/pr-hook[.]sh")'
tmp=$(mktemp)
if [ "${1:-}" = "off" ]; then
  jq "del(.env.CLAUDE_CODE_ENABLE_TODO_TOOLS)
    | if .hooks.SessionStart then .hooks.SessionStart |= map(select(any(.hooks[]?; $mine) | not)) else . end
    | if .hooks.PostToolUse then .hooks.PostToolUse |= map(select(any(.hooks[]?; $minepr) | not)) else . end" \
    "$settings" > "$tmp"
else
  jq --arg cmd "$cmd" --arg prcmd "$prcmd" ".env.CLAUDE_CODE_ENABLE_TODO_TOOLS = \"1\"
    | .hooks.SessionStart = ((.hooks.SessionStart // []) | map(select(any(.hooks[]?; $mine) | not)))
      + [{matcher: \"^(startup|resume|clear|compact|fork)\$\", hooks: [{type: \"command\", command: \$cmd, timeout: 10}]}]
    | .hooks.PostToolUse = ((.hooks.PostToolUse // []) | map(select(any(.hooks[]?; $minepr) | not)))
      + [{matcher: \"^Bash\$\", hooks: [{type: \"command\", command: \$prcmd, timeout: 10}]}]" \
    "$settings" > "$tmp"
fi
[ -s "$tmp" ] && cat "$tmp" > "$settings"
rm -f "$tmp"
echo "${1:-on}: $settings"
