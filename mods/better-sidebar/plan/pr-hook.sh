#!/bin/sh
# herdr-ben: Claude Code PostToolUse hook (Bash), set up by setup.sh. Notes which PRs a
# session created, so the sidebar shows each PR on the session that made it (views/own-prs.js),
# not on whichever session happens to sit in a folder that is on the PR's branch.
# Acts only on a `gh pr create` whose output names https://github.com/<owner>/<repo>/pull/<n>.
# Appends to ~/.cache/claude-pr/<terminal> (lines, each once):
#   s <session id>        a session of this terminal (session-hook.sh adds it after compact/resume)
#   pr <owner>/<repo>#<n>  a PR one of them created
# A sub-agent's PR counts for its terminal. Outside Herdr (no HC_TERMINAL_ID) it does nothing.
# Plain sh (no jq), no pipe whose reader quits early: it runs after every Bash call.
in=$(cat)
t=${HC_TERMINAL_ID:-}
case "$t" in ""|*[!A-Za-z0-9_-]*) exit 0 ;; esac
# A background session's HC_TERMINAL_ID is the terminal that started Claude's daemon, not
# the one showing it (see session-hook.sh): its PRs would land on the wrong row. Not shown.
# Known by the worker's env or its job folder (~/.claude/jobs/<first 8 of the session id>).
[ -z "${CLAUDE_BG_SESSION_CREDENTIAL:-}" ] || exit 0
case "$in" in *'gh pr create'*) ;; *) exit 0 ;; esac
# The URLs gh printed: what follows "tool_response" (not the command itself).
case "$in" in *'"tool_response"'*) out=${in#*\"tool_response\"} ;; *) exit 0 ;; esac
urls=$(printf '%s' "$out" | grep -oE 'https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/pull/[0-9]+')
[ -n "$urls" ] || exit 0
s=$(printf '%s' "$in" | sed -n 's/.*"session_id"[[:space:]]*:[[:space:]]*"\([A-Za-z0-9_-]*\)".*/\1/p')
[ -n "$s" ] || exit 0
[ ! -e "$HOME/.claude/jobs/${s%%-*}" ] || exit 0
d="$HOME/.cache/claude-pr"
f="$d/$t"
mkdir -p "$d" 2>/dev/null
add() { grep -qxF "$1" "$f" 2>/dev/null || printf '%s\n' "$1" >> "$f"; }
add "s $s"
for u in $urls; do
  r=${u#https://github.com/}
  add "pr ${r%/pull/*}#${r##*/}"
done
exit 0
