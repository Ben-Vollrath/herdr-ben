// herdr-ben (Windows): upstream runs on macOS and Linux. On Windows Herdr's exec can't find
// `sh` or the Unix tools (Git's usr/bin isn't on the Windows PATH), and Herdr gives local
// folders as `C:\…` while this mod builds paths with `/`. So, for local calls only (`on`
// empty; other machines unchanged):
//   - `exec` sends `sh -c SCRIPT name args…` and the Unix tools below through Git's sh.exe;
//   - `slash` turns a local `C:\…` path into `C:/…` (`home`, `appHome` give it so too).
// A native program starting sh.exe has every unquoted argument glob-expanded by the MSYS
// runtime (`preview.*` became a file name), so all arguments go into the script, single-quoted.
import { exec as herdrExec, home as herdrHome, appHome as herdrAppHome } from "herdr";

export const WIN = /^[A-Za-z]:/.test(herdrHome() ?? "");
const GIT_SH = "C:/Program Files/Git/bin/sh.exe";
const UNIX = new Set(["mktemp", "rm", "find", "od", "test", "head", "dd"]);

export const slash = p => (WIN && typeof p === "string" ? p.replace(/\\/g, "/") : p);
export const home = () => slash(herdrHome());
export const appHome = () => slash(herdrAppHome());

// A quote as '"'"' (not '\''): the backslash doesn't survive into Git's sh.exe.
const shq = a => `'${String(a).replace(/'/g, `'"'"'`)}'`;
const sh = (script, args, opts) => herdrExec(GIT_SH, ["-c", `set -- ${args.map(shq).join(" ")}\n${script}`], opts);

export function exec(cmd, args = [], opts = {}) {
  if (!WIN || opts?.on) return herdrExec(cmd, args, opts);
  // sh -c SCRIPT $0 args…: the script runs with args as $1…
  if (cmd === "sh" && args[0] === "-c") return sh(args[1], args.slice(3), opts);
  if (UNIX.has(cmd)) return sh('"$@"', [cmd, ...args], opts);
  return herdrExec(cmd, args, opts);
}
