// "Show Laravel Log": an output channel that follows the newest file of storage/logs.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import type { Laravel } from "./api";
import { type LogFile, type Shown, nextStep, wholeLines } from "./logTail";

/** Where a project's logs are, from its workspace folder: at its top, or in the project inside it. */
const LOGS = "{storage/logs,*/storage/logs,*/*/storage/logs}/*.log";
const NOT_LOGS = "**/{vendor,node_modules}/**";
/** How often the logs are looked at: a write from outside the editor isn't always reported. */
const EVERY_MS = 2000;

class LogViewer implements vscode.Disposable {
  private readonly channel = vscode.window.createOutputChannel("Laravel Log", "log");
  private folder: vscode.Uri | undefined;
  private shown: Shown | undefined;
  private watcher: vscode.Disposable | undefined;
  private timer: NodeJS.Timeout | undefined;
  /** One look at a time, in order. */
  private last: Promise<void> = Promise.resolve();

  /** Shows the log of the project in `folder`, from now on. */
  async show(folder: vscode.Uri): Promise<void> {
    if (this.folder?.toString() !== folder.toString()) {
      this.stop();
      this.folder = folder;
      this.shown = undefined;
      this.channel.clear();
      const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, LOGS));
      const look = () => void this.look();
      this.watcher = vscode.Disposable.from(watcher, watcher.onDidChange(look), watcher.onDidCreate(look), watcher.onDidDelete(look));
      this.timer = setInterval(look, EVERY_MS);
    }
    this.channel.show(true);
    await this.look();
    if (!this.shown) this.channel.appendLine(`No log file in ${path.join(folder.fsPath, "storage", "logs")} yet.`);
  }

  private look(): Promise<void> {
    this.last = this.last.then(() => this.append()).catch(() => undefined);
    return this.last;
  }

  private async append(): Promise<void> {
    const folder = this.folder;
    if (!folder) return;
    const found = await vscode.workspace.findFiles(new vscode.RelativePattern(folder, LOGS), NOT_LOGS, 200);
    const files: LogFile[] = [];
    for (const uri of found) {
      const stat = await fs.promises.stat(uri.fsPath).catch(() => undefined);
      if (stat?.isFile()) files.push({ path: uri.fsPath, modified: stat.mtimeMs, size: stat.size });
    }
    const step = nextStep(this.shown, files);
    if (!step || folder !== this.folder) return;
    if (step.restarted) {
      if (this.shown) this.channel.appendLine("");
      this.channel.appendLine(`──── ${path.basename(step.path)} ────`);
    }
    if (step.to > step.from) {
      const handle = await fs.promises.open(step.path, "r");
      try {
        const bytes = Buffer.alloc(step.to - step.from);
        const { bytesRead } = await handle.read(bytes, 0, bytes.length, step.from);
        this.channel.append(wholeLines(bytes.subarray(0, bytesRead).toString("utf8"), step.restarted ? step.from : 0));
      } finally {
        await handle.close();
      }
    }
    this.shown = { path: step.path, offset: step.to };
  }

  private stop(): void {
    this.watcher?.dispose();
    if (this.timer) clearInterval(this.timer);
    this.watcher = undefined;
    this.timer = undefined;
  }

  dispose(): void {
    this.stop();
    this.channel.dispose();
  }
}

/** The Laravel project whose log is shown: the active editor's, else one that is picked. */
async function logFolder(laravel: Laravel): Promise<vscode.Uri | undefined> {
  const folders = laravel.folders;
  if (folders.length <= 1 || vscode.window.activeTextEditor?.document.uri.scheme === "file") {
    const folder = laravel.folder ?? folders[0];
    return folder ? vscode.Uri.parse(folder) : vscode.workspace.workspaceFolders?.[0]?.uri;
  }
  const picked = await vscode.window.showQuickPick(
    folders.map((folder) => ({ label: path.basename(vscode.Uri.parse(folder).fsPath), description: vscode.Uri.parse(folder).fsPath, folder })),
    { placeHolder: "Laravel project" },
  );
  return picked ? vscode.Uri.parse(picked.folder) : undefined;
}

export function registerLogs(context: vscode.ExtensionContext, laravel: Laravel): void {
  const viewer = new LogViewer();
  context.subscriptions.push(
    viewer,
    vscode.commands.registerCommand("phoxite.laravel.log", async () => {
      try {
        const folder = await logFolder(laravel);
        if (folder) await viewer.show(folder);
      } catch (e) {
        void vscode.window.showErrorMessage(`Phoxite: ${e instanceof Error ? e.message : String(e)}`);
      }
    }),
  );
}
