#!/bin/sh
# herdr-ben: Claude Code PostToolUse hook (Bash), set up by setup.sh. Notes which PRs a
# session created, so the sidebar shows each PR on the session that made it (views/own-prs.js),
# not on whichever session happens to sit in a folder that is on the PR's branch.
# Acts only on a `gh pr create` whose output names https://github.com/<owner>/<repo>/pull/<n>.
# Appends `pr <owner>/<repo>#<n>` (each once) to ~/.cache/claude-pr/<session id>: by session,
# not by terminal, so a /clear (a new session in the same terminal) starts with none, while
# compact and resume (same session id) keep them, in any terminal. A sub-agent's PR counts for
# its session. Outside Herdr (no HC_TERMINAL_ID) it does nothing. A background session's
# HC_TERMINAL_ID is the daemon's, but its session id is its own, so it is noted like any other.
# Plain sh (no jq), no pipe whose reader quits early: it runs after every Bash call.
in=$(cat)
t=${HC_TERMINAL_ID:-}
[ -n "$t" ] || exit 0
case "$in" in *'gh pr create'*) ;; *) exit 0 ;; esac
# The URLs gh printed: what follows "tool_response" (not the command itself).
case "$in" in *'"tool_response"'*) out=${in#*\"tool_response\"} ;; *) exit 0 ;; esac
urls=$(printf '%s' "$out" | grep -oE 'https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/pull/[0-9]+')
[ -n "$urls" ] || exit 0
s=$(printf '%s' "$in" | sed -n 's/.*"session_id"[[:space:]]*:[[:space:]]*"\([A-Za-z0-9_-]*\)".*/\1/p')
[ -n "$s" ] || exit 0
d="$HOME/.cache/claude-pr"
f="$d/$s"
mkdir -p "$d" 2>/dev/null
for u in $urls; do
  r=${u#https://github.com/}
  l="pr ${r%/pull/*}#${r##*/}"
  grep -qxF "$l" "$f" 2>/dev/null || printf '%s\n' "$l" >> "$f"
done
exit 0
