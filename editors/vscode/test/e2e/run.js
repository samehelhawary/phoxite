// Runs the end-to-end suite (suite.js) inside VS Code on a copy of the Laravel
// fixture (and once on each of the WordPress, Drupal, CodeIgniter, Yii and Symfony ones), with only this
// extension loaded.
//
//   node test/e2e/run.js [path to Code executable]
//
// PHOXITE_E2E_ONLY=wordpress (or one-project, two-projects, subfolder, server-on-path, server-relative, drupal, codeigniter, yii, cakephp, laminas, magento, joomla, symfony) runs that
// part alone.
// Without a path it downloads a VS Code build. The extension needs a server:
// server/phoxite-lsp(.exe), or PHOXITE_SERVER pointing at one.

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { runTests } = require("@vscode/test-electron");

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dst);
    else fs.copyFileSync(src, dst);
  }
}

/**
 * Runs the suite in a fresh VS Code on a fresh copy of the fixture. In mode `two-projects`
 * the workspace has two folders, each a copy of the fixture, and the suite runs the
 * checks about that instead. In mode `subfolder` the Laravel project is in `backend/` of the
 * folder opened, beside a front end. In mode `server-on-path` no server is named and the
 * package's own is put aside for the run, so the one on `PATH` is started; in mode
 * `server-relative` the setting is a relative path only the second of two folders has. In modes `wordpress`, `drupal`, `codeigniter`, `yii`, `cakephp`, `laminas`, `magento`, `joomla` and `symfony` the project is that fixture.
 */
async function run(mode) {
  const extension = path.resolve(__dirname, "../..");
  const fixtures = path.resolve(extension, "../../fixtures");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "phoxite-e2e-"));
  const workspace = path.join(tmp, "site");
  const project = mode === "subfolder" ? path.join(workspace, "backend") : path.join(tmp, "app");
  if (mode === "wordpress" || mode === "drupal" || mode === "codeigniter" || mode === "yii" || mode === "cakephp" || mode === "laminas" || mode === "magento" || mode === "joomla" || mode === "symfony") {
    copyDir(path.join(fixtures, `${mode}-app`), project);
  } else {
    copyDir(path.join(fixtures, "laravel-app"), project);
    copyDir(path.join(fixtures, "laravel-stubs"), path.join(project, "vendor"));
  }
  const userData = path.join(tmp, "user-data");
  const settings = path.join(userData, "User", "settings.json");
  fs.mkdirSync(path.dirname(settings), { recursive: true });
  // A relative path is from where the suite is started, not from the project VS Code opens.
  let server = process.env.PHOXITE_SERVER && path.resolve(process.env.PHOXITE_SERVER);
  if (server && process.platform === "win32" && !fs.existsSync(server) && fs.existsSync(server + ".exe")) {
    server += ".exe";
  }
  const bundled = path.join(extension, "server", process.platform === "win32" ? "phoxite-lsp.exe" : "phoxite-lsp");
  const serverName = path.basename(bundled);
  const second = path.join(tmp, "shop");
  // Another Composer project, outside the workspace.
  const outside = path.join(tmp, "outside");
  fs.mkdirSync(path.join(outside, "src"), { recursive: true });
  fs.writeFileSync(path.join(outside, "composer.json"), JSON.stringify({ autoload: { "psr-4": { "Lone\\": "src/" } } }));
  fs.writeFileSync(path.join(outside, "src", "Helper.php"), "<?php\nnamespace Lone;\n\nclass Helper\n{\n}\n");
  fs.writeFileSync(
    path.join(outside, "src", "Lone.php"),
    "<?php\nnamespace Lone;\n\nclass Lone\n{\n    public function run(): Helper\n    {\n        $this->missing();\n        return new Helper();\n    }\n}\n",
  );
  let named = server;
  let restore = () => {};
  if (mode === "server-on-path") {
    // The server is found on PATH alone: none is named, and the package has none.
    const bin = path.join(tmp, "bin");
    fs.mkdirSync(bin);
    fs.copyFileSync(server ?? bundled, path.join(bin, serverName));
    const aside = bundled + ".e2e-aside";
    const before = process.env.PATH;
    if (fs.existsSync(bundled)) fs.renameSync(bundled, aside);
    process.env.PATH = bin + path.delimiter + before;
    restore = () => {
      process.env.PATH = before;
      if (fs.existsSync(aside)) fs.renameSync(aside, bundled);
    };
    named = undefined;
  } else if (mode === "server-relative") {
    named = path.join("tools", serverName);
  }
  fs.writeFileSync(
    settings,
    JSON.stringify({
      ...(named ? { "phoxite.server.path": named } : {}),
      "phoxite.warnAboutOtherServers": false,
      "workbench.startupEditor": "none",
      "security.workspace.trust.enabled": false,
    }),
  );
  let opened = project;
  if (mode === "subfolder") {
    fs.mkdirSync(path.join(workspace, "frontend", "src"), { recursive: true });
    fs.writeFileSync(path.join(workspace, "frontend", "package.json"), JSON.stringify({ name: "frontend", private: true }));
    fs.writeFileSync(path.join(workspace, "frontend", "src", "main.js"), "console.log('front end');");
    opened = workspace;
  }
  if (mode === "two-projects" || mode === "server-relative") {
    copyDir(project, second);
    if (mode === "server-relative") {
      fs.mkdirSync(path.join(second, "tools"));
      fs.copyFileSync(server ?? bundled, path.join(second, "tools", serverName));
    }
    opened = path.join(tmp, "two.code-workspace");
    fs.writeFileSync(opened, JSON.stringify({ folders: [{ path: "app" }, { path: "shop" }] }));
  }
  const options = {
    extensionDevelopmentPath: extension,
    extensionTestsPath: path.join(__dirname, "suite.js"),
    launchArgs: [opened, "--disable-extensions", `--user-data-dir=${userData}`, "--skip-welcome", "--skip-release-notes"],
    extensionTestsEnv: {
      PHOXITE_E2E_PROJECT: project,
      PHOXITE_E2E_SECOND: second,
      PHOXITE_E2E_OUTSIDE: outside,
      PHOXITE_E2E_WORKSPACE: workspace,
      PHOXITE_E2E_MODE: mode,
    },
  };
  if (process.argv[2]) options.vscodeExecutablePath = process.argv[2];
  console.log(`\n== ${mode} ==`);
  try {
    await runTests(options);
  } finally {
    restore();
  }
}

async function main() {
  try {
    const only = process.env.PHOXITE_E2E_ONLY;
    // A run that was killed left the package's server aside.
    const own = path.resolve(__dirname, "../../server", process.platform === "win32" ? "phoxite-lsp.exe" : "phoxite-lsp");
    if (fs.existsSync(own + ".e2e-aside") && !fs.existsSync(own)) fs.renameSync(own + ".e2e-aside", own);
    for (const mode of ["one-project", "two-projects", "subfolder", "server-on-path", "server-relative", "wordpress", "drupal", "codeigniter", "yii", "cakephp", "laminas", "magento", "joomla", "symfony"]) {
      if (!only || only === mode) await run(mode);
    }
  } catch (e) {
    console.error("the end-to-end tests failed", e);
    process.exitCode = 1;
  }
}

void main();
