import assert from "node:assert/strict";
import * as path from "node:path";
import test from "node:test";
import { bundledName, chosenServer, configuredServer, onPath, serverProblem } from "../src/serverPath.ts";

const context = { home: path.resolve("/home/me"), folders: [path.resolve("/work/app")] };
const folder = context.folders[0];

test("the setting names the server: a home folder, a path in the workspace, or a full path", () => {
  assert.equal(configuredServer("", context), undefined);
  assert.equal(configuredServer("   ", context), undefined);
  assert.equal(configuredServer(undefined, context), undefined);
  assert.equal(configuredServer("~/bin/phoxite-lsp", context), path.join(context.home, "bin", "phoxite-lsp"));
  assert.equal(configuredServer(" target/debug/phoxite-lsp ", context), path.resolve(folder, "target/debug/phoxite-lsp"));
  const absolute = path.resolve("/opt/phoxite-lsp");
  assert.equal(configuredServer(absolute, context), absolute);
  // No folder is open: a relative path is left for the system to find.
  assert.equal(configuredServer("phoxite-lsp", { home: context.home, folders: [] }), "phoxite-lsp");
});

test("a relative path is taken in the workspace folder that has the file", () => {
  const folders = [path.resolve("/work/site"), path.resolve("/work/tools")];
  const built = path.resolve(folders[1], "bin/phoxite-lsp");
  const exists = (file: string) => file === built;
  assert.equal(configuredServer("bin/phoxite-lsp", { home: context.home, folders, exists }), built);
  // No folder has it: the first, so the message names a path the user recognizes.
  assert.equal(
    configuredServer("bin/phoxite-lsp", { home: context.home, folders, exists: () => false }),
    path.resolve(folders[0], "bin/phoxite-lsp"),
  );
});

test("a server that isn't there is named before it is started", () => {
  const bundled = path.resolve("/ext/server", bundledName("linux"));
  const only = (file: string) => (candidate: string) => candidate === file;
  assert.equal(serverProblem(undefined, bundled, only(bundled)), null);
  assert.match(serverProblem(undefined, bundled, () => false) ?? "", /no language server for your platform/);
  const configured = path.resolve("/opt/phoxite-lsp");
  assert.equal(serverProblem(configured, bundled, only(configured)), null);
  // The setting wins: a bundled server doesn't hide a wrong path.
  assert.match(serverProblem(configured, bundled, only(bundled)) ?? "", /phoxite\.server\.path.*doesn't exist/);
  assert.equal(bundledName("win32"), "phoxite-lsp.exe");
  assert.equal(bundledName("darwin"), "phoxite-lsp");
});

test("without a bundled server, the one on PATH is started", () => {
  const only = (...files: string[]) => (candidate: string) => files.includes(candidate);
  assert.equal(onPath("/usr/bin:/opt/phoxite/bin", "linux", only("/opt/phoxite/bin/phoxite-lsp")), "/opt/phoxite/bin/phoxite-lsp");
  assert.equal(onPath("/usr/bin::", "linux", () => false), undefined);
  assert.equal(onPath(undefined, "linux", () => true), undefined);
  // Windows: its separator, its file name, a folder in quotes.
  const tools = "C:" + String.fromCharCode(92) + "Tools";
  const exe = tools + String.fromCharCode(92) + "phoxite-lsp.exe";
  assert.equal(onPath('C:/Windows;"' + tools + '"', "win32", only(exe)), exe);

  const bundled = path.resolve("/ext/server/phoxite-lsp");
  const found = "/opt/phoxite/bin/phoxite-lsp";
  const configured = path.resolve("/home/me/phoxite-lsp");
  // The bundled server first; the one on PATH when the package has none.
  assert.deepEqual(chosenServer(undefined, bundled, found, only(bundled)), { command: bundled, source: "bundled", problem: null });
  assert.deepEqual(chosenServer(undefined, bundled, found, () => false), { command: found, source: "path", problem: null });
  assert.match(chosenServer(undefined, bundled, undefined, () => false).problem ?? "", /none is on .PATH./);
  // The setting wins, also when it is wrong.
  assert.equal(chosenServer(configured, bundled, found, only(configured, bundled)).source, "setting");
  assert.match(chosenServer(configured, bundled, found, only(bundled)).problem ?? "", /doesn't exist/);
});
