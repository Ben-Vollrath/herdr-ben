// sh for Options (herdr-ben). On Windows Herdr's exec can't find "sh" (Git's isn't
// on the Windows PATH), so the Session footer switch and Logo did nothing there.
// There it runs Git's sh by its path, with HOME from Herdr's home(), and every
// argument moved into the script, single-quoted: MSYS glob-expands unquoted
// arguments a native program passes (a path with [ ] * ? would change).
import { exec, home } from "herdr";

export const WIN = /^[A-Za-z]:/.test(home());
const GIT_SH = "C:/Program Files/Git/bin/sh.exe";
// A quote inside as '"'"': a backslash doesn't survive the Windows command line.
const q = (s) => `'${String(s).replace(/'/g, `'"'"'`)}'`;
// Windows paths with forward slashes, which Git's sh and Herdr both take.
export const slash = (p) => (WIN ? String(p).replace(/\\/g, "/") : p);

// Runs `script` with $1… = args.
export function sh(script, args = []) {
  if (!WIN) return exec("sh", ["-c", script, "sh", ...args]);
  const pre = `HOME="$(cygpath -u ${q(slash(home()))})"; export HOME; set -- ${args.map(q).join(" ")}\n`;
  return exec(GIT_SH, ["-c", pre + script]);
}
