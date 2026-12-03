// Where the language server's executable is: plain logic, so it runs in the unit tests.

import * as path from "node:path";

/** What `phoxite.server.path` is resolved against. */
export interface PathContext {
  /** The user's home folder, for a leading `~`. */
  home: string;
  /** The workspace folders, for a relative path; none in an empty window. */
  folders: readonly string[];
  /** Whether a file is there: a relative path is taken in the first folder that has it. */
  exists?: (file: string) => boolean;
}

/**
 * The executable `phoxite.server.path` names, as an absolute path: `~` is the home
 * folder, a relative path is relative to the workspace folder that has the file (the
 * first one when none has). `undefined` when the setting is empty (the bundled server
 * is used).
 */
export function configuredServer(setting: string | undefined, context: PathContext): string | undefined {
  const typed = setting?.trim();
  if (!typed) return undefined;
  if (typed === "~" || typed.startsWith("~/") || typed.startsWith("~\\")) {
    return path.join(context.home, typed.slice(1));
  }
  if (path.isAbsolute(typed) || context.folders.length === 0) return typed;
  const candidates = context.folders.map((folder) => path.resolve(folder, typed));
  return candidates.find((candidate) => context.exists?.(candidate)) ?? candidates[0];
}

/** The file name of the server bundled for `platform`. */
export const bundledName = (platform: NodeJS.Platform) => (platform === "win32" ? "phoxite-lsp.exe" : "phoxite-lsp");

/** Why the server can't be started, in the words the user reads; `null` when it can. */
export function serverProblem(
  configured: string | undefined,
  bundled: string,
  exists: (file: string) => boolean,
): string | null {
  if (configured) {
    return exists(configured) ? null : `\`phoxite.server.path\` names ${configured}, which doesn't exist.`;
  }
  return exists(bundled)
    ? null
    : "this package has no language server for your platform, and none is on `PATH`. Install phoxite-lsp where `PATH` finds it, or set `phoxite.server.path` to the executable.";
}

/** The folders of `PATH` are separated by `;` on Windows, by `:` elsewhere. */
const separator = (platform: NodeJS.Platform) => (platform === "win32" ? ";" : ":");

/** `phoxite-lsp` in the first folder of `PATH` that has it. */
export function onPath(
  pathVariable: string | undefined,
  platform: NodeJS.Platform,
  exists: (file: string) => boolean,
): string | undefined {
  const join = platform === "win32" ? path.win32.join : path.posix.join;
  for (const raw of (pathVariable ?? "").split(separator(platform))) {
    // Windows allows a folder in quotes.
    const folder = raw.trim().replace(/^"(.*)"$/, "$1");
    if (!folder) continue;
    const candidate = join(folder, bundledName(platform));
    if (exists(candidate)) return candidate;
  }
  return undefined;
}

/** Where the server that runs comes from. */
export type ServerSource = "setting" | "bundled" | "path";

/**
 * The server to start: the one the setting names, else the bundled one, else the one on
 * `PATH` (`found`). A setting that names nothing there is a problem, not a reason to
 * run another server than the one asked for.
 */
export function chosenServer(
  configured: string | undefined,
  bundled: string,
  found: string | undefined,
  exists: (file: string) => boolean,
): { command: string; source: ServerSource; problem: string | null } {
  if (configured) return { command: configured, source: "setting", problem: serverProblem(configured, bundled, exists) };
  if (exists(bundled)) return { command: bundled, source: "bundled", problem: null };
  if (found) return { command: found, source: "path", problem: null };
  return { command: bundled, source: "bundled", problem: serverProblem(undefined, bundled, exists) };
}
