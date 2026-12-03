// The end-to-end checks of what the extension does with the editor around the project:
// a project inside its workspace folder, settings per folder, untitled buffers, the
// editor's excludes and associations, the inlay hint kinds, the model annotations, the
// Laravel log and where the server comes from. suite.js runs them by mode.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vscode = require("vscode");

const project = process.env.PHOXITE_E2E_PROJECT;
const second = process.env.PHOXITE_E2E_SECOND;
const outside = process.env.PHOXITE_E2E_OUTSIDE;
const file = (rel) => vscode.Uri.file(path.join(project, rel));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const extension = () => vscode.extensions.getExtension("phoxite.phoxite");
const laravel = () => extension().exports.laravel;
const status = () => extension().exports.status();
const inFolder = (fsPath, root) => fsPath.toLowerCase().startsWith(root.toLowerCase() + path.sep);
const labelOf = (item) => (typeof item.label === "string" ? item.label : item.label.label);
const WORKSPACE = vscode.ConfigurationTarget.Workspace;
const GLOBAL = vscode.ConfigurationTarget.Global;

async function until(label, f, done, timeout = 90_000) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    last = await f();
    if (done(last)) return last;
    await sleep(300);
  }
  throw new Error(`${label}: gave up; last answer ${JSON.stringify(last)?.slice(0, 400)}`);
}

async function write(uri, text) {
  await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.dirname(uri.fsPath)));
  await vscode.workspace.fs.writeFile(uri, Buffer.from(text));
}

async function show(uri) {
  const doc = await vscode.workspace.openTextDocument(uri);
  await vscode.window.showTextDocument(doc);
  return doc;
}

function at(doc, needle, offset = 0) {
  const index = doc.getText().indexOf(needle);
  assert.ok(index >= 0, `${needle} not in ${doc.uri.fsPath}`);
  return doc.positionAt(index + offset);
}

/** The names of the classes the project's index has for `query`. */
async function classes(query) {
  const found = await vscode.commands.executeCommand("vscode.executeWorkspaceSymbolProvider", query);
  return (found ?? []).map((symbol) => symbol.name);
}

const problemsOf = (uri) => vscode.languages.getDiagnostics(uri);
const codeOf = (problem) => (typeof problem.code === "object" ? problem.code.value : problem.code);

/** What the output channels on screen show. */
const outputText = () =>
  vscode.workspace.textDocuments
    .filter((doc) => doc.uri.scheme === "output")
    .map((doc) => doc.getText())
    .join("\n");

/** Follows the log of the project in `root` through writes, a cleared file and the next day's file. */
async function followsTheLog(root) {
  const logs = path.join(root, "storage", "logs");
  fs.rmSync(logs, { recursive: true, force: true });
  await vscode.commands.executeCommand("phoxite.laravel.log");
  await until("the empty log", async () => outputText(), (text) => text.includes("No log file in"));
  fs.mkdirSync(logs, { recursive: true });
  const log = path.join(logs, "laravel.log");
  fs.writeFileSync(log, "[2026-01-01 10:00:00] local.ERROR: first e2e line\n");
  await until("the first line", async () => outputText(), (text) => text.includes("first e2e line") && text.includes("──── laravel.log ────"));
  fs.appendFileSync(log, "[2026-01-01 10:00:01] local.INFO: second e2e line\n");
  await until("the appended line", async () => outputText(), (text) => text.includes("second e2e line"));
  // Cleared and written again: shown from its start.
  fs.writeFileSync(log, "[2026-01-01 10:00:02] local.INFO: third\n");
  await until("the cleared file", async () => outputText(), (text) => text.includes("local.INFO: third"));
  // The next day's file of a daily log.
  await sleep(50);
  const next = path.join(logs, "laravel-2026-01-02.log");
  fs.writeFileSync(next, "[2026-01-02 08:00:00] local.INFO: next day\n");
  const later = new Date(Date.now() + 5000);
  fs.utimesSync(next, later, later);
  const text = await until("the next file", async () => outputText(), (shown) => shown.includes("next day"));
  assert.ok(text.includes("──── laravel-2026-01-02.log ────"), text.slice(-300));
  // Each line once.
  assert.equal(text.split("second e2e line").length - 1, 1, text);
  return `${text.split("\n").filter((line) => line.startsWith("[2026")).length} lines of 2 files`;
}

/** One project: what joins the Laravel fixture's checks. */
const oneProjectChecks = [
  ["An untitled PHP buffer has completion and problems, under its own name", async () => {
    const content = "<?php\n\nuse App\\Models\\Post;\n\nnew UnknownScratchThing();\n$post = new Post();\n$post->\n";
    const doc = await vscode.workspace.openTextDocument({ language: "php", content });
    await vscode.window.showTextDocument(doc);
    assert.equal(doc.uri.scheme, "untitled");
    const problems = await until("the buffer's problems", async () => problemsOf(doc.uri),
      (found) => found.some((problem) => problem.message.includes("UnknownScratchThing")));
    const list = await until("completion in the buffer",
      () => vscode.commands.executeCommand("vscode.executeCompletionItemProvider", doc.uri, doc.positionAt(content.length - 1)),
      (found) => (found?.items ?? []).some((item) => labelOf(item) === "author"));
    // The class goes to its file; the buffer's own variable to the buffer.
    const target = await until("definition from the buffer",
      () => vscode.commands.executeCommand("vscode.executeDefinitionProvider", doc.uri, at(doc, "new Post", 5)),
      (found) => (found ?? []).length > 0);
    assert.ok((target[0].uri ?? target[0].targetUri).fsPath.endsWith(path.join("Models", "Post.php")));
    await vscode.commands.executeCommand("workbench.action.revertAndCloseActiveEditor");
    await until("the problems taken back", async () => problemsOf(doc.uri), (found) => found.length === 0);
    return `${doc.uri.toString()}: ${problems.length} problems, ${list.items.length} items`;
  }],
  ["A file of another Composer project is read in that project", async () => {
    const doc = await show(vscode.Uri.file(path.join(outside, "src", "Lone.php")));
    // `Helper` is a file of that project nobody opened: found only if the project is indexed.
    const target = await until("definition in the other project",
      () => vscode.commands.executeCommand("vscode.executeDefinitionProvider", doc.uri, at(doc, "new Helper", 5)),
      (found) => (found ?? []).length > 0);
    const landed = (target[0].uri ?? target[0].targetUri).fsPath;
    assert.ok(landed.endsWith(path.join("src", "Helper.php")) && inFolder(landed, outside), landed);
    const problems = await until("its problems", async () => problemsOf(doc.uri),
      (found) => found.some((problem) => problem.message.includes("missing")));
    // The Laravel project is still the one of the workspace.
    assert.equal(laravel().folders.length, 1);
    await vscode.commands.executeCommand("workbench.action.closeActiveEditor");
    return `${path.basename(landed)}; ${problems.map((problem) => problem.message).join("; ")}`;
  }],
  ["files.exclude hides a folder from the index, unless phoxite.useFilesExclude is off", async () => {
    await write(file("app/Hidden/Ghost.php"), "<?php\nnamespace App\\Hidden;\n\nclass GhostThing {}\n");
    await write(file("resources/legacy/page.tpl"), "<?php\n\nclass TplThing {}\n");
    await until("the class", () => classes("GhostThing"), (found) => found.includes("GhostThing"));
    const files = vscode.workspace.getConfiguration("files");
    await files.update("exclude", { "app/Hidden": true, "**/*.never": true, "app/Models": false }, WORKSPACE);
    await until("the class gone", () => classes("GhostThing"), (found) => !found.includes("GhostThing"));
    // What is switched off in files.exclude stays indexed.
    assert.ok((await classes("PostCont")).includes("PostController"));
    assert.ok((await laravel().generationContext()).models.length > 0);
    await vscode.workspace.getConfiguration("phoxite").update("useFilesExclude", false, WORKSPACE);
    await until("the class back", () => classes("GhostThing"), (found) => found.includes("GhostThing"));
    await vscode.workspace.getConfiguration("phoxite").update("useFilesExclude", undefined, WORKSPACE);
    await until("the class gone again", () => classes("GhostThing"), (found) => !found.includes("GhostThing"));
    await vscode.workspace.getConfiguration("files").update("exclude", undefined, WORKSPACE);
    await until("the class back for good", () => classes("GhostThing"), (found) => found.includes("GhostThing"));
    return "hidden, shown with the setting off, hidden, shown";
  }],
  ["files.associations makes another extension PHP for the index", async () => {
    assert.ok(!(await classes("TplThing")).includes("TplThing"), "a .tpl file is no PHP file yet");
    await vscode.workspace.getConfiguration("files").update("associations", { "*.tpl": "php", "*.txt": "plaintext" }, WORKSPACE);
    await until("the class of the .tpl file", () => classes("TplThing"), (found) => found.includes("TplThing"));
    // And a change of such a file is followed: the server asked for it to be watched.
    await write(file("resources/legacy/more.tpl"), "<?php\n\nclass TplSecondThing {}\n");
    await until("the class of a new .tpl file", () => classes("TplSecondThing"), (found) => found.includes("TplSecondThing"));
    const doc = await show(file("resources/legacy/page.tpl"));
    assert.equal(doc.languageId, "php");
    await vscode.commands.executeCommand("workbench.action.closeActiveEditor");
    return "TplThing, TplSecondThing";
  }],
  ["Inlay hints: each kind has its setting, and the command toggles both", async () => {
    await write(file("app/Hints.php"), "<?php\n\nfunction lend(string $isbn, int $days): int { return $days; }\n\n$due = lend('1', 14);\n$n = strlen('a') + 1;\n");
    const doc = await show(file("app/Hints.php"));
    const range = new vscode.Range(0, 0, doc.lineCount, 0);
    const labels = async () => {
      const hints = await vscode.commands.executeCommand("vscode.executeInlayHintProvider", doc.uri, range);
      return (hints ?? []).map((hint) => (typeof hint.label === "string" ? hint.label : hint.label.map((part) => part.value).join("")));
    };
    const names = (found) => found.some((label) => label.includes("isbn:"));
    const types = (found) => found.some((label) => label.includes(": int"));
    const config = () => vscode.workspace.getConfiguration("phoxite.inlayHints");
    const both = await until("both kinds", labels, (found) => names(found) && types(found));
    await config().update("parameterNames", false, WORKSPACE);
    await until("types alone", labels, (found) => !names(found) && types(found));
    await config().update("parameterNames", undefined, WORKSPACE);
    await config().update("types", false, WORKSPACE);
    await until("names alone", labels, (found) => names(found) && !types(found));
    await config().update("types", undefined, WORKSPACE);
    await until("both again", labels, (found) => names(found) && types(found));

    await vscode.commands.executeCommand("phoxite.toggleInlayHints");
    await until("none after the toggle", labels, (found) => !names(found) && !types(found));
    assert.deepEqual([config().get("parameterNames"), config().get("types")], [false, false]);
    await vscode.commands.executeCommand("phoxite.toggleInlayHints");
    await until("both after the second toggle", labels, (found) => names(found) && types(found));
    assert.deepEqual([config().get("parameterNames"), config().get("types")], [true, true]);
    await config().update("parameterNames", undefined, GLOBAL);
    await config().update("types", undefined, GLOBAL);
    await vscode.commands.executeCommand("workbench.action.closeActiveEditor");
    return both.join(" ");
  }],
  ["Laravel: model annotations for one model, from the lightbulb, and for all", async () => {
    const models = fs.readdirSync(path.join(project, "app", "Models")).filter((name) => name.endsWith(".php"));
    const text = (name) => fs.readFileSync(path.join(project, "app", "Models", name), "utf8");
    const annotated = () => models.filter((name) => text(name).includes("@property"));
    assert.deepEqual(annotated(), []);
    const commands = await vscode.commands.getCommands(true);
    assert.ok(commands.includes("phoxite.laravel.modelAnnotations") && commands.includes("phoxite.laravel.modelAnnotations.all"));

    // The command asks which model: the first of the list is taken.
    await show(file("routes/web.php"));
    let done = false;
    const picked = vscode.commands.executeCommand("phoxite.laravel.modelAnnotations").then(() => (done = true));
    for (let i = 0; i < 60 && !done; i++) {
      await sleep(500);
      if (!done) await vscode.commands.executeCommand("workbench.action.acceptSelectedQuickOpenItem");
    }
    await picked;
    const one = await until("one model annotated", async () => annotated(), (found) => found.length === 1);
    assert.ok(/@property int \$id/.test(text(one[0])), text(one[0]).slice(0, 600));

    // The lightbulb of another model class.
    const other = models.find((name) => name !== one[0] && name !== "Post.php") ?? models.find((name) => name !== one[0]);
    const doc = await show(file(`app/Models/${other}`));
    // On the class's name, wherever the docblock moved it to.
    const on = () => {
      const name = at(doc, "class " + other.slice(0, -4), 7);
      return new vscode.Range(name, name);
    };
    const titled = (title) => (actions) => (actions ?? []).some((action) => action.title === title);
    const actions = await until("the Generate action",
      () => vscode.commands.executeCommand("vscode.executeCodeActionProvider", doc.uri, on()),
      titled("Generate model annotations"));
    assert.ok(await vscode.workspace.applyEdit(actions.find((action) => action.title === "Generate model annotations").edit));
    assert.ok(/\/\*\*\r?\n \* @property int \$id/.test(doc.getText()), doc.getText().slice(0, 600));
    assert.ok(/ \*\/\r?\n(final )?class /.test(doc.getText()));
    // A tag by hand that the model no longer gives stays; a wrong type is put right by Update.
    const edit = new vscode.WorkspaceEdit();
    const start = at(doc, "@property int $id");
    edit.replace(doc.uri, new vscode.Range(start, start.translate(0, "@property int $id".length)), "@property string $id\n * @property string $legacy_field\n * @mixin \\Eloquent");
    await vscode.workspace.applyEdit(edit);
    const update = await until("the Update action",
      () => vscode.commands.executeCommand("vscode.executeCodeActionProvider", doc.uri, on()),
      titled("Update model annotations"));
    assert.ok(await vscode.workspace.applyEdit(update.find((action) => action.title === "Update model annotations").edit));
    const updated = doc.getText();
    assert.ok(updated.includes("@property int $id") && !updated.includes("@property string $id"), updated.slice(0, 600));
    assert.ok(updated.includes("@property string $legacy_field") && updated.includes("@mixin \\Eloquent"), updated.slice(0, 900));
    await doc.save();

    // Every model; then there is nothing left to write.
    await vscode.commands.executeCommand("phoxite.laravel.modelAnnotations.all");
    await until("every model annotated", async () => annotated(), (found) => found.length === models.length);
    assert.ok(/@property-read /.test(text("Post.php")), text("Post.php").slice(0, 1200));
    const left = await until("nothing left to write", () => laravel().modelAnnotations(),
      (applied) => (applied.edit.documentChanges?.length ?? 0) + Object.keys(applied.edit.changes ?? {}).length === 0);
    assert.deepEqual(left.created, []);
    await assert.rejects(laravel().modelAnnotations("App\\Nope"), /not an Eloquent model/);
    await vscode.commands.executeCommand("workbench.action.closeActiveEditor");
    return `${one[0]} from the command, ${other} from the lightbulb, ${models.length} in all`;
  }],
  ["Laravel: Show Laravel Log follows the newest log file", async () => {
    await show(file("routes/web.php"));
    return followsTheLog(project);
  }],
  ["The status says which server runs", async () => {
    const view = await until("the status", async () => status(), (found) => found.detail.startsWith("phoxite-lsp"));
    // The package's own server is not remarked on; one the setting names is.
    const named = !!vscode.workspace.getConfiguration("phoxite").get("server.path");
    assert.equal(view.detail.includes("(phoxite.server.path)"), named, view.detail);
    assert.ok(!view.detail.includes("PATH"), view.detail);
    return view.detail;
  }],
];

/** Two projects: each folder has its own settings. */
const twoProjectChecks = [
  ["Two projects: a setting of one folder is that folder's alone", async () => {
    const broken = "<?php\nnamespace App;\n\nfunction brokenHere(): void {\n    new UnknownFolderThing();\n}\n";
    const first = vscode.Uri.file(path.join(project, "app", "BrokenHere.php"));
    const other = vscode.Uri.file(path.join(second, "app", "BrokenHere.php"));
    await write(first, broken);
    await write(other, broken);
    await show(first);
    await show(other);
    const unknown = (problems) => problems.find((problem) => problem.message.includes("UnknownFolderThing"));
    const one = await until("the problem in the first folder", async () => problemsOf(first), (found) => !!unknown(found));
    await until("the problem in the second folder", async () => problemsOf(other), (found) => !!unknown(found));
    const code = codeOf(unknown(one));
    // In the second folder's own .vscode/settings.json.
    const folder = vscode.workspace.getWorkspaceFolder(other);
    await vscode.workspace.getConfiguration("phoxite", folder.uri)
      .update("inspections", { [code]: { enabled: false } }, vscode.ConfigurationTarget.WorkspaceFolder);
    assert.ok(fs.readFileSync(path.join(second, ".vscode", "settings.json"), "utf8").includes(code));
    await until("no such problem in the second folder", async () => problemsOf(other), (found) => !unknown(found));
    assert.ok(unknown(problemsOf(first)), "the first folder keeps its own settings");
    // Hints too: off in the first folder alone.
    const hinted = "<?php\n\nfunction lendHere(string $isbn): void {}\n\nlendHere('1');\n";
    const hints = async (uri) => {
      const found = await vscode.commands.executeCommand("vscode.executeInlayHintProvider", uri, new vscode.Range(0, 0, 9, 0));
      return (found ?? []).map((hint) => (typeof hint.label === "string" ? hint.label : hint.label.map((part) => part.value).join("")));
    };
    const a = vscode.Uri.file(path.join(project, "app", "HintsHere.php"));
    const b = vscode.Uri.file(path.join(second, "app", "HintsHere.php"));
    await write(a, hinted);
    await write(b, hinted);
    await show(a);
    await show(b);
    await until("hints in both", async () => [await hints(a), await hints(b)], ([x, y]) => x.length > 0 && y.length > 0);
    await vscode.workspace.getConfiguration("phoxite", vscode.workspace.getWorkspaceFolder(a).uri)
      .update("inlayHints.parameterNames", false, vscode.ConfigurationTarget.WorkspaceFolder);
    await until("hints in the second alone", async () => [await hints(a), await hints(b)], ([x, y]) => x.length === 0 && y.length > 0);
    // And taken away, the folder is as the others again.
    await vscode.workspace.getConfiguration("phoxite", folder.uri).update("inspections", undefined, vscode.ConfigurationTarget.WorkspaceFolder);
    await until("the problem again", async () => problemsOf(other), (found) => !!unknown(found));
    return `[${code}] off in ${folder.name} alone; parameter names off in ${vscode.workspace.getWorkspaceFolder(a).name} alone`;
  }],
  ["Two projects: files.exclude of one folder hides nothing in the other", async () => {
    const ghost = "<?php\nnamespace App\\Hidden;\n\nclass GhostOfFolder {}\n";
    const first = vscode.Uri.file(path.join(project, "app", "Hidden", "Ghost.php"));
    const other = vscode.Uri.file(path.join(second, "app", "Hidden", "Ghost.php"));
    await write(first, ghost);
    await write(other, ghost);
    const places = async () => {
      const found = await vscode.commands.executeCommand("vscode.executeWorkspaceSymbolProvider", "GhostOfFolder");
      return (found ?? []).filter((symbol) => symbol.name === "GhostOfFolder").map((symbol) => symbol.location.uri.fsPath);
    };
    await until("the class in both folders", places, (found) => found.length === 2);
    const folder = vscode.workspace.getWorkspaceFolder(other);
    await vscode.workspace.getConfiguration("files", folder.uri)
      .update("exclude", { "app/Hidden": true }, vscode.ConfigurationTarget.WorkspaceFolder);
    const left = await until("the class in the first folder alone", places, (found) => found.length === 1);
    assert.ok(inFolder(left[0], project), left[0]);
    await vscode.workspace.getConfiguration("files", folder.uri).update("exclude", undefined, vscode.ConfigurationTarget.WorkspaceFolder);
    await until("the class in both again", places, (found) => found.length === 2);
    return path.relative(path.dirname(project), left[0]);
  }],
];

/** A workspace folder with the Laravel project in `backend/` beside a front end (run.js makes it). */
const workspace = process.env.PHOXITE_E2E_WORKSPACE;
const subfolderChecks = [
  ["Subfolder: the project in backend/ is found without a setting", async () => {
    await extension().activate();
    const folders = await until("the Laravel project", async () => laravel().folders, (found) => found.length === 1);
    // The project is known by its workspace folder, not by the folder it is in.
    assert.equal(vscode.Uri.parse(folders[0]).fsPath.toLowerCase(), workspace.toLowerCase());
    const routes = await until("routes", () => laravel().routes().catch(() => []), (found) => found.length > 0);
    assert.ok(routes.every((route) => inFolder(route.path, project)), routes[0].path);
    return `${routes.length} routes in ${path.relative(workspace, project)}`;
  }],
  ["Subfolder: Composer's packages and the project's classes resolve", async () => {
    const doc = await show(file("app/Models/Post.php"));
    const model = await until("the framework's Model",
      () => vscode.commands.executeCommand("vscode.executeDefinitionProvider", doc.uri, at(doc, "extends Model", 9)),
      (found) => (found ?? []).length > 0);
    const landed = (model[0].uri ?? model[0].targetUri).fsPath;
    assert.ok(inFolder(landed, path.join(project, "vendor")), landed);
    const web = await show(file("routes/web.php"));
    const controller = await until("a controller",
      () => vscode.commands.executeCommand("vscode.executeDefinitionProvider", web.uri, at(web, "HomeController::class", 2)),
      (found) => (found ?? []).length > 0);
    assert.ok((controller[0].uri ?? controller[0].targetUri).fsPath.endsWith("HomeController.php"));
    // Its vendor/ is no code of the project: the models are the application's.
    const context = await laravel().generationContext();
    assert.ok(context.models.includes("App\\Models\\Post"), context.models.join(", "));
    return `${path.relative(project, landed)}; ${context.models.length} models`;
  }],
  ["Subfolder: phoxite.root names the project, here and in phoxite.json", async () => {
    const config = () => vscode.workspace.getConfiguration("phoxite");
    await config().update("root", "frontend", WORKSPACE);
    await until("no Laravel project in frontend/", async () => laravel().folders, (found) => found.length === 0);
    await config().update("root", "backend", WORKSPACE);
    await until("the Laravel project again", async () => laravel().folders, (found) => found.length === 1);
    const routes = await until("routes", () => laravel().routes().catch(() => []), (found) => found.length > 0);
    // The file at the top of the workspace folder wins over the editor's setting.
    await config().update("root", "frontend", WORKSPACE);
    await until("frontend/ again", async () => laravel().folders, (found) => found.length === 0);
    await write(vscode.Uri.file(path.join(workspace, "phoxite.json")), JSON.stringify({ root: "backend" }));
    await until("the project the file names", async () => laravel().folders, (found) => found.length === 1);
    await vscode.workspace.fs.delete(vscode.Uri.file(path.join(workspace, "phoxite.json")));
    await config().update("root", undefined, WORKSPACE);
    await until("the project found on its own", () => laravel().routes().catch(() => []), (found) => found.length > 0);
    return `${routes.length} routes with "root": "backend"`;
  }],
  ["Subfolder: an open document follows the project when the root moves", async () => {
    const uri = file("app/Moved.php");
    await write(uri, "<?php\nnamespace App;\n\nfunction moved(): void {\n    new UnknownMovedThing();\n    \\App\\Models\\Post::query();\n}\n");
    const doc = await show(uri);
    const unknown = (found) => found.filter((problem) => problem.message.includes("UnknownMovedThing")).length;
    await until("its problem", async () => problemsOf(uri), (found) => unknown(found) === 1);
    await vscode.workspace.getConfiguration("phoxite").update("root", "backend", WORKSPACE);
    const target = await until("definition after the setting",
      () => vscode.commands.executeCommand("vscode.executeDefinitionProvider", doc.uri, at(doc, "Post::query", 2)),
      (found) => (found ?? []).length > 0);
    assert.ok((target[0].uri ?? target[0].targetUri).fsPath.endsWith(path.join("Models", "Post.php")));
    assert.equal(unknown(problemsOf(uri)), 1);
    await vscode.workspace.getConfiguration("phoxite").update("root", undefined, WORKSPACE);
    await vscode.commands.executeCommand("workbench.action.closeActiveEditor");
    return "problems and definitions hold";
  }],
  ["Subfolder: Show Laravel Log finds storage/logs in backend/", async () => {
    await show(file("routes/web.php"));
    return followsTheLog(project);
  }],
];

/** No server in the package and none named: the one on PATH (run.js sets that up). */
const serverOnPathChecks = [
  ["Server on PATH: it is started, and the status says where it comes from", async () => {
    await extension().activate();
    assert.equal(vscode.workspace.getConfiguration("phoxite").get("server.path"), "");
    const view = await until("the status", async () => status(), (found) => found.detail.includes("phoxite-lsp"));
    assert.ok(view.detail.includes("(from PATH)"), view.detail);
    assert.equal(view.severity, "information");
    await until("the index", () => classes("PostCont"), (found) => found.includes("PostController"));
    await until("the Laravel project", async () => laravel().folders, (found) => found.length === 1);
    return view.detail;
  }],
];

/** `phoxite.server.path` is relative, and only the second folder has the file. */
const serverRelativeChecks = [
  ["Relative server path: taken in the workspace folder that has the file", async () => {
    await extension().activate();
    const setting = vscode.workspace.getConfiguration("phoxite").get("server.path");
    assert.ok(!path.isAbsolute(setting), setting);
    assert.ok(!fs.existsSync(path.join(project, setting)) && fs.existsSync(path.join(second, setting)));
    const view = await until("the status", async () => status(), (found) => found.detail.includes("phoxite-lsp"));
    assert.ok(view.detail.includes("(phoxite.server.path)"), view.detail);
    await until("both Laravel projects", async () => laravel().folders, (found) => found.length === 2);
    return `${setting}: ${view.detail}`;
  }],
];

module.exports = { oneProjectChecks, twoProjectChecks, subfolderChecks, serverOnPathChecks, serverRelativeChecks };
