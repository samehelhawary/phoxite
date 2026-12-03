// What the Laravel log viewer shows next: plain logic, so it runs in the unit tests.

/** A log file as it is on disk. */
export interface LogFile {
  path: string;
  /** When it was last written, in milliseconds. */
  modified: number;
  size: number;
}

/** What was shown last: the file, and how far into it. */
export interface Shown {
  path: string;
  offset: number;
}

/** What to append: bytes `from..to` of `path`, after `heading` when the file is another. */
export interface Step {
  path: string;
  from: number;
  to: number;
  /** The file is another than the one shown, or the same one started again. */
  restarted: boolean;
}

/** How much of a file's end is shown when it is first opened. */
export const FIRST_BYTES = 64 * 1024;

/** The log written last (`laravel.log`, or today's `laravel-2026-01-02.log`). */
export function newest(files: readonly LogFile[]): LogFile | undefined {
  return files.reduce<LogFile | undefined>(
    (best, file) => (!best || file.modified > best.modified || (file.modified === best.modified && file.path > best.path) ? file : best),
    undefined,
  );
}

/**
 * What to show after `shown`, with the logs as `files` are now. Another file (the
 * daily log's next day) is shown from its start, a file that got shorter (cleared,
 * rotated) too; the first file is shown from its last `FIRST_BYTES`. `undefined` when
 * there is nothing new.
 */
export function nextStep(shown: Shown | undefined, files: readonly LogFile[]): Step | undefined {
  const file = newest(files);
  if (!file) return undefined;
  if (!shown) {
    return { path: file.path, from: Math.max(0, file.size - FIRST_BYTES), to: file.size, restarted: true };
  }
  if (shown.path !== file.path || file.size < shown.offset) {
    return { path: file.path, from: 0, to: file.size, restarted: true };
  }
  return file.size > shown.offset ? { path: file.path, from: shown.offset, to: file.size, restarted: false } : undefined;
}

/**
 * `text`, read from byte `from` of a file, without the line `from` cut in two: a file
 * shown from its end starts at a whole line.
 */
export function wholeLines(text: string, from: number): string {
  if (from === 0) return text;
  const end = text.indexOf("\n");
  return end < 0 ? "" : text.slice(end + 1);
}
