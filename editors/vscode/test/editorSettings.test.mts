import assert from "node:assert/strict";
import test from "node:test";
import { editorExcludes, phpExtensions, withEditor } from "../src/editorSettings.ts";

test("what files.exclude hides is excluded: at any depth, or from the top of the folder", () => {
  const hidden = { "**/.git": true, "**/node_modules": false, "build": true, "./var/cache/": true, "**/*.js": { when: "$(basename).ts" }, " ": true };
  assert.deepEqual(editorExcludes(hidden), ["**/.git", "/build", "/var/cache"]);
  assert.deepEqual(editorExcludes(undefined), []);
});

test("the extensions files.associations gives to PHP", () => {
  const associations = { "*.tpl": "php", "**/*.INC2": "php", "*.html": "blade", "views/*.x": "php", "*.tpl ": "php" };
  assert.deepEqual(phpExtensions(associations), ["tpl", "inc2"]);
  assert.deepEqual(phpExtensions(null), []);
});

test("the settings sent carry both, unless the excludes are turned off", () => {
  const files = { exclude: { build: true }, associations: { "*.tpl": "php" } };
  assert.deepEqual(withEditor({ phpVersion: "8.2" }, files), {
    phpVersion: "8.2",
    editor: { exclude: ["/build"], phpExtensions: ["tpl"] },
  });
  assert.deepEqual(withEditor({ useFilesExclude: false }, files).editor, { exclude: [], phpExtensions: ["tpl"] });
  assert.deepEqual(withEditor(null, { exclude: undefined, associations: undefined }).editor, { exclude: [], phpExtensions: [] });
});
