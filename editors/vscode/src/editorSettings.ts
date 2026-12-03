/**
 * What the editor's own settings say about files, as the server reads it: the folders
 * `files.exclude` hides, and the extensions `files.associations` opens as PHP.
 */

/** The `editor` member of the settings sent to the server. */
export interface EditorSettings {
  exclude: string[];
  phpExtensions: string[];
}

/**
 * The entries of `files.exclude` that are on, as the server's exclude globs. One with a
 * `when` clause hides a file only beside another and is left out. VS Code reads a
 * pattern from the top of the workspace folder, so one that doesn't start with two stars and a
 * slash is anchored there (a leading `/`).
 */
export function editorExcludes(filesExclude: unknown): string[] {
  if (!filesExclude || typeof filesExclude !== "object") return [];
  const out: string[] = [];
  for (const [raw, value] of Object.entries(filesExclude)) {
    if (value !== true) continue;
    const pattern = raw.trim().split("\\").join("/").replace(/\/+$/, "");
    if (!pattern) continue;
    if (pattern.startsWith("**/")) out.push(pattern);
    else out.push(`/${pattern.replace(/^(\.?\/)+/, "")}`);
  }
  return out;
}

/** The extensions `files.associations` gives to PHP: its `*.ext` entries, without the dot. */
export function phpExtensions(associations: unknown): string[] {
  if (!associations || typeof associations !== "object") return [];
  const out: string[] = [];
  for (const [pattern, language] of Object.entries(associations)) {
    const found = /^(?:\*\*\/)?\*\.([A-Za-z0-9_-]{1,16})$/.exec(pattern.trim());
    if (language === "php" && found && !out.includes(found[1].toLowerCase())) out.push(found[1].toLowerCase());
  }
  return out;
}

/** The settings of the `phoxite` section with what the editor says about files. */
export function withEditor(
  section: unknown,
  files: { exclude: unknown; associations: unknown },
): Record<string, unknown> {
  // A copy: the section the editor hands out can't be written to.
  const own = (section && typeof section === "object" ? JSON.parse(JSON.stringify(section)) : {}) as Record<string, unknown>;
  const editor: EditorSettings = {
    exclude: own.useFilesExclude === false ? [] : editorExcludes(files.exclude),
    phpExtensions: phpExtensions(files.associations),
  };
  return { ...own, editor };
}
