// Prove that the dependency-cruiser rules accept and reject the intended imports.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { ESLint, Linter } from "eslint";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const BASE = {
  "apps/web/src/App.ts": "",
  "apps/web/src/domains/library/index.ts": 'export * from "./domain/entry";',
  "apps/web/src/domains/library/domain/entry.ts": "export const entry = 1;",
  "apps/web/src/domains/library/api.ts": 'export { entry } from "./domain/entry";',
  "apps/web/src/domains/settings/index.ts": "export const settings = 1;",
  "apps/web/src/domains/settings/domain/volume.ts": "export const volume = 1;",
  "packages/game-engine/src/index.ts": "export const engine = 1;",
  "packages/game-engine/src/score.ts": "export const score = 1;",
  "packages/shared/src/api.ts": "export const api = 1;",
  "node_modules/react/package.json": '{"name":"react","version":"1.0.0","main":"index.js"}',
  "node_modules/react/index.js": "",
};

function violations(file, target) {
  const directory = mkdtempSync(join(tmpdir(), "rules-"));
  try {
    const files = { ...BASE, [file]: `${BASE[file]}\nimport "${target}";` };
    for (const [name, content] of Object.entries(files)) {
      mkdirSync(dirname(join(directory, name)), { recursive: true });
      writeFileSync(join(directory, name), content);
    }
    const { stdout, stderr } = spawnSync(
      join(root, "node_modules/.bin/depcruise"),
      [
        "--config",
        join(root, ".dependency-cruiser.js"),
        "--output-type",
        "json",
        "apps",
        "packages",
      ],
      { cwd: directory, encoding: "utf8" },
    );
    assert.ok(stdout, stderr);
    return JSON.parse(stdout).summary.violations.map((violation) => violation.rule.name);
  } finally {
    rmSync(directory, { recursive: true });
  }
}

const web = "apps/web/src/";
const allowed = [
  [`${web}App.ts`, "./domains/library"],
  [`${web}App.ts`, "react"],
  [`${web}domains/library/api.ts`, "../settings"],
  [`${web}domains/library/domain/entry.ts`, "../../../../../../packages/game-engine/src/index"],
  ["packages/game-engine/src/index.ts", "./score"],
];
const rejected = [
  [`${web}domains/library/domain/entry.ts`, "react", "web-domain-stays-pure"],
  [`${web}domains/library/domain/entry.ts`, "../api", "web-domain-stays-pure"],
  [`${web}domains/library/domain/entry.ts`, "../api", "no-cycles"],
  [`${web}domains/library/api.ts`, "../settings/domain/volume", "contexts-through-index"],
  [`${web}App.ts`, "./domains/library/api", "app-uses-context-index"],
  [`${web}App.ts`, "./missing", "no-unresolved"],
  ["packages/game-engine/src/index.ts", "react", "engine-stays-pure"],
  ["packages/game-engine/src/index.ts", "node:fs", "engine-stays-pure"],
  ["packages/game-engine/src/index.ts", "../../shared/src/api", "engine-stays-pure"],
  ["packages/shared/src/api.ts", "../../../apps/web/src/App", "packages-do-not-use-apps"],
];

for (const [file, target] of allowed) {
  test(`accepts ${target} in ${file}`, () => {
    assert.deepEqual(violations(file, target), []);
  });
}
for (const [file, target, rule] of rejected) {
  test(`${rule} rejects ${target} in ${file}`, () => {
    assert.ok(violations(file, target).includes(rule));
  });
}

test("rules in domain folders and in the engine use no browser", async () => {
  const eslint = new ESLint({ cwd: root });
  const report = async (file) => {
    const { rules } = await eslint.calculateConfigForFile(join(root, file));
    const rule = rules["no-restricted-globals"];
    const config = { rules: rule ? { "no-restricted-globals": rule } : {} };
    return new Linter().verify('fetch("/api");', config).length;
  };
  assert.equal(await report(`${web}domains/library/domain/entry.ts`), 1);
  assert.equal(await report(`${web}domains/sounds/domain/score.ts`), 1);
  assert.equal(await report("packages/game-engine/src/index.ts"), 1);
  assert.equal(await report(`${web}domains/library/api.ts`), 0);
});
