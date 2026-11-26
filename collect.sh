#!/bin/sh
# Copies changes made live in the Herdr app back into this repo (app -> repo).
# Picks up: layouts already in this repo, every mod already in this repo, and any
# new mods/ben-*/ in the app. Files the app writes itself (jsconfig.json, *.d.ts)
# are left out. Nothing else from the app home is read.
#   sh collect.sh
set -eu
repo=$(cd "$(dirname "$0")" && pwd)
home=${HERDR_APP_HOME:-$HOME/.config/herdr-app}

for f in "$repo"/layouts/*.json "$repo"/layouts/*.svg; do
  [ -f "$f" ] || continue
  src="$home/layouts/$(basename "$f")"
  [ -f "$src" ] && cp "$src" "$f" && echo "collected: layouts/$(basename "$f")"
done

names=$( (ls -d "$home"/mods/ben-*/ 2>/dev/null; ls -d "$repo"/mods/*/ 2>/dev/null) | xargs -r -n1 basename | sort -u)
for name in $names; do
  src="$home/mods/$name"
  [ -d "$src" ] || { echo "not in app (skipped): mods/$name" >&2; continue; }
  rm -rf "${repo:?}/mods/${name:?}"
  # Without what mods build at runtime (.cache/, node_modules/).
  mkdir -p "$repo/mods/$name"
  (cd "$src" && tar cf - --exclude=.cache --exclude=node_modules .) | (cd "$repo/mods/$name" && tar xf -)
  find "$repo/mods/$name" \( -name jsconfig.json -o -name '*.d.ts' \) -type f -delete
  echo "collected: mods/$name"
done

git -C "$repo" status --short
