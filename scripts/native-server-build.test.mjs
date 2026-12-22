import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("Render installs the contracts compiler even in production and builds the runtime entry", async () => {
  const { scripts } = JSON.parse(await read("server/package.json"));
  assert.equal(scripts.postinstall, undefined);
  assert.deepEqual(scripts["build:render"]?.split(/\s*&&\s*/), [
    "npm --prefix ../packages/contracts ci --include=dev",
    "npm --prefix ../packages/contracts run build",
  ]);
});

test("CI loads the native v1 router from an isolated production install", async () => {
  const workflow = (await read(".github/workflows/ci.yml")).replaceAll("\r\n", "\n");
  const job = workflow.split("\n  server:\n")[1]?.split(/\n  [\w-]+:\n/)[0];
  assert.ok(job, "Missing server job");
  const step = job.split("      - ").find(block => block.startsWith("name: Verify native Render build\n"));
  assert.ok(step, "Missing native Render check");
  assert.doesNotMatch(step, /continue-on-error:|^\s*if:/m);
  assert.match(step, /^          NODE_ENV: production$/m);
  // Router v1 nạp HT Assistant; ở production server từ chối khởi động khi chưa chọn nhà cung cấp AI.
  assert.match(step, /^          AI_PROVIDER: mock$/m);
  const commands = step.split("        run: |\n")[1]?.trim().split(/\n\s*/);
  assert.deepEqual(commands, [
    'mkdir "$RUNNER_TEMP/render"',
    'git archive HEAD server packages/contracts | tar -x -C "$RUNNER_TEMP/render"',
    'cd "$RUNNER_TEMP/render/server"',
    "npm ci",
    "npm run build:render",
    "node src/routes/v1/index.js",
  ]);
});

test("the operational suite runs the Render regression tests", async () => {
  const { scripts } = JSON.parse(await read("package.json"));
  assert.ok(scripts["test:ops"].split(/\s+/).includes("scripts/native-server-build.test.mjs"));
});
