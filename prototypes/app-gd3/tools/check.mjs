import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const bytes = await readFile(join(root, "data/routes.json"));
const catalog = JSON.parse(bytes);
const sha = createHash("sha256").update(bytes).digest("hex");
assert.equal(sha, "2083183e072c66a17840178742c57751c71f0cfcd3d261290df9ebe3e5f286b7");
const readme = await readFile(join(root, "README.md"), "utf8");
assert(readme.includes(sha), "README.md must include the routes.json SHA-256");
const routes = new Set(catalog.screens.flatMap(screen => screen.states.map(state => state.route)));
const transitions = await readFile(join(root, "src/transitions.js"), "utf8");
const targets = [...transitions.matchAll(/:\s*["']([^"']+)["']/g)].map(match => match[1]);
assert(targets.length > 0);
for (const route of [...targets, ...catalog.flows.map(flow => flow.start)]) {
  assert(routes.has(route), `Unknown route ${route}`);
}

const forbidden = /<select\b|\b(?:alert|confirm|prompt)\s*\(|\b(?:XMLHttpRequest|WebSocket|sendBeacon|getUserMedia|localStorage|sessionStorage|indexedDB)\b|type\s*=\s*["']?file\b/i;
const rawCopy = /\b(?:auth_required|queued|failed|undefined|null|NaN|HTTP|[45]\d{2})\b/i;
const files = await readdir(root, { recursive: true });
for (const filename of files) {
  const file = filename.replaceAll("\\", "/");
  if (!/\.(?:html|js|mjs|css)$/.test(file) || file === "assets/ht-canvas.css") continue;
  const source = await readFile(join(root, file), "utf8");
  assert(source.trimEnd().split("\n").length < 300, `File too long: ${file}`);
  if (["src/copy.js", "src/coach-copy.js", "src/sessions-copy.js"].includes(file)) {
    assert.doesNotMatch(source, rawCopy);
  }
  if (!file.startsWith("src/") && !file.startsWith("assets/") && file !== "index.html") continue;
  assert.doesNotMatch(source, forbidden, file);
  assert.doesNotMatch(source.replace(/\bfetch\(\s*(['"])\.\/data\/routes\.json\1\s*\)/g, ""), /\bfetch\s*\(/, file);
  for (const [url] of source.matchAll(/https?:\/\/[^\s"')]+/g)) {
    assert(["fonts.googleapis.com", "fonts.gstatic.com"].includes(new URL(url).hostname), file);
  }
}
console.log(`OK · ${routes.size} routes · ${sha}`);
