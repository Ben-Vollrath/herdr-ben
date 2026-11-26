#!/bin/sh
# Copies this repo's layouts, mods and keys into the Herdr app's home (repo -> app).
# Only touches what lives in this repo: layouts/<name>.json (+ .svg), mods/<name>/
# (the Over9k fork over9k* and my own ben-*), and the key sections in keys.ben.json.
# Herdr reloads them within a second; no restart needed.
#   sh install.sh            install everything
#   sh install.sh --dry-run  only show what would be copied
set -eu
repo=$(cd "$(dirname "$0")" && pwd)
home=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
dry=${1:-}

[ -d "$home" ] || { echo "Herdr app home not found: $home" >&2; exit 1; }

for f in "$repo"/layouts/*.json "$repo"/layouts/*.svg; do
  [ -f "$f" ] || continue
  if [ "$dry" = "--dry-run" ]; then echo "would copy: layouts/$(basename "$f")"; else cp "$f" "$home/layouts/"; echo "copied: layouts/$(basename "$f")"; fi
done

# Mods: the app folder ends up with exactly the repo's files, plus the files the
# app writes itself (jsconfig.json, *.d.ts) and what mods build there at runtime
# (.cache/, node_modules/ — herdr-md's renderers are ~400 MB), which are left alone.
for d in "$repo"/mods/*/; do
  [ -d "$d" ] || continue
  name=$(basename "$d")
  src=${d%/}; dest="$home/mods/$name"
  if [ "$dry" = "--dry-run" ]; then echo "would sync: mods/$name"; continue; fi
  mkdir -p "$dest"
  (cd "$dest" && find . \( -name .cache -o -name node_modules \) -prune -o -type f ! -name jsconfig.json ! -name '*.d.ts' -print | while IFS= read -r f; do
    [ -e "$src/$f" ] || rm -f "$f"
  done)
  cp -R "$src/." "$dest/"
  echo "synced: mods/$name"
done

# My key sections (keys.ben.json) merged into the app's keys.json: those sections'
# keys are added or replaced, every other binding stays. First run keeps a backup.
if [ -f "$repo/keys.ben.json" ]; then
  if [ "$dry" = "--dry-run" ]; then echo "would merge: keys.ben.json"
  else
    command -v jq >/dev/null 2>&1 || { echo "jq missing: keys not merged" >&2; exit 1; }
    [ -f "$home/keys.json.before-ben" ] || cp "$home/keys.json" "$home/keys.json.before-ben"
    tmp=$(mktemp)
    jq -s '.[0] * .[1]' "$home/keys.json" "$repo/keys.ben.json" > "$tmp" && [ -s "$tmp" ] && cat "$tmp" > "$home/keys.json"
    rm -f "$tmp"
    echo "merged: keys.ben.json"
  fi
fi

[ "$dry" = "--dry-run" ] && exit 0

# better-alerts on Windows: clicking a toast opens herdr-alerts:focus?t=<terminal>, handled by
# the mod's windows/open.vbs (focuses that agent, brings Herdr forward). Per user, no admin.
# Remove: reg delete HKCU\Software\Classes\herdr-alerts /f
if [ -f "$home/mods/better-alerts/windows/open.vbs" ] && command -v cygpath >/dev/null 2>&1; then
  vbs=$(cygpath -w "$home/mods/better-alerts/windows/open.vbs")
  HERDR_ALERTS_VBS="$vbs" powershell -NoProfile -NonInteractive -Command '
    $k = "HKCU:\Software\Classes\herdr-alerts"
    New-Item -Path "$k\shell\open\command" -Force | Out-Null
    Set-Item -Path $k -Value "URL:Herdr alerts"
    New-ItemProperty -Path $k -Name "URL Protocol" -Value "" -Force | Out-Null
    Set-Item -Path "$k\shell\open\command" -Value ("wscript.exe //B //Nologo `"" + $env:HERDR_ALERTS_VBS + "`" `"%1`"")' \
    && echo "registered: herdr-alerts: link handler"
fi

# herdr-md's CLI `mdh` (a Python script in the mod) on the PATH: a launcher for Git
# bash and one for PowerShell/cmd in ~/.local/bin (no symlinks on Windows).
if [ -f "$home/mods/herdr-md/mdh" ]; then
  bin="$HOME/.local/bin"; mkdir -p "$bin"
  printf '#!/bin/sh\nexec python "%s/mods/herdr-md/mdh" "$@"\n' "$home" > "$bin/mdh"
  command -v cygpath >/dev/null 2>&1 && printf '@python "%s\\mods\\herdr-md\\mdh" %%*\r\n' "$(cygpath -w "$home")" > "$bin/mdh.cmd"
  echo "launchers: ~/.local/bin/mdh, mdh.cmd"
fi

# Check every mod of this repo once loaded, then any layout/keys errors.
if command -v herdr-app >/dev/null 2>&1; then
  for d in "$repo"/mods/*/; do
    [ -d "$d" ] || continue
    herdr-app check "$home/mods/$(basename "$d")" 2>&1 | grep -v "stranded script tasks\|runs for real" || true
  done
  herdr-app status | jq -c '{layout, errors}' 2>/dev/null || true
fi
exit 0
