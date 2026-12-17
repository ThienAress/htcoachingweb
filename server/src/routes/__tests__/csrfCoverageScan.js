import { readdirSync, readFileSync } from "node:fs";
import express from "express";
import multer from "multer";
import { vi } from "vitest";

import { csrfProtection } from "../../middlewares/csrf.js";
import { scanServerEntry } from "./apiNamingScan.js";

const writeMethods = ["post", "put", "patch", "delete"];
// Multer tạo hàm mới ở mỗi lần single/array/fields. Lấy tên từ bản đang cài.
const multipart = multer().single("image").name;

// Express 5 chỉ giữ matcher của use(path), nên ghi nhớ tiền tố lúc tạo router.
// Giới hạn spy trong lúc import hoặc dựng fixture và luôn khôi phục ngay sau đó.
async function withPrefixes(build) {
  const prefixes = new WeakMap();
  const original = express.Router.prototype.use;
  const spy = vi.spyOn(express.Router.prototype, "use").mockImplementation(function (...args) {
    const start = this.stack.length;
    const result = original.apply(this, args);
    for (const layer of this.stack.slice(start)) {
      if (layer.handle.stack) prefixes.set(layer, layer.slash ? "/" : args[0]);
    }
    return result;
  });
  try {
    return await build(prefixes);
  } finally {
    spy.mockRestore();
  }
}

function join(prefix, path) {
  if (typeof path !== "string") throw new Error("Expected a literal Express mount path");
  return (prefix + path).replace(/\/+/g, "/").replace(/\/$/, "") || "/";
}

function tally(exceptions, prefixes, fixture = false) {
  const totals = { writes: 0, protected: 0, exceptions: 0 };
  const samples = [];
  const exempt = new Set(exceptions.map(({ method, path }) => method + " " + path));
  if (exempt.size !== exceptions.length) throw new Error("Duplicate CSRF exception");
  const visited = new Set();

  function visit(router, prefix, inherited = []) {
    visited.add(router);
    const preceding = [...inherited];
    for (const layer of router.stack) {
      const { route, handle } = layer;
      if (!route && !handle.stack) {
        preceding.push({ prefix, layer });
        continue;
      }
      const paths = route ? route.path : prefixes.get(layer) ?? (layer.slash ? "/" : undefined);
      for (const path of [paths].flat()) {
        const fullPath = join(prefix, path);
        if (!route) {
          visit(handle, fullPath, preceding);
          continue;
        }
        // Express so khớp use() với cả phần đường dẫn còn lại, kể cả router con.
        const chain = [];
        for (const scope of preceding) {
          const remaining = fullPath.slice(scope.prefix.length) || "/";
          const step = scope.layer;
          if (step.slash || step.matchers.some(match => match(remaining))) chain.push(step.handle);
        }
        for (const method of writeMethods) {
          if (!route.methods[method] && !route.methods._all) continue;
          const steps = route.stack.filter(step => !step.method || step.method === method);
          const handlers = [...chain, ...steps.map(step => step.handle)];
          const label = method.toUpperCase() + " " + fullPath;
          totals.writes++;
          if (exempt.delete(label)) {
            totals.exceptions++;
            continue;
          }
          const first = handlers.find(fn => fn === csrfProtection || fn.name === multipart);
          if (first === csrfProtection) {
            totals.protected++;
          } else if (fixture) {
            const reason = first ? "multipart before CSRF" : "expected CSRF";
            samples.push(label + " (fixture.routes.js): " + reason);
          }
        }
      }
    }
  }

  function finish() {
    if (exempt.size) throw new Error("Unused CSRF exception");
    return fixture ? { ...totals, samples } : totals;
  }

  return { visit, visited, finish };
}

export function fixtureTotals(build, { mount = [], exceptions = [] } = {}) {
  return withPrefixes(prefixes => {
    const fixture = express.Router();
    build(fixture);
    const count = tally(exceptions, prefixes, true);
    const root = express.Router();
    root.use("/fixture", ...mount, fixture);
    count.visit(root, "");
    return count.finish();
  });
}

// Dựng lại các điểm gắn trong bộ nhớ theo thứ tự khai báo. Chỉ đọc server.js
// dưới dạng văn bản vì import trực tiếp sẽ khởi động ứng dụng.
function mountApi(routers) {
  const { mounts, inlineRoutes } = scanServerEntry();
  const source = readFileSync(new URL("../../../server.js", import.meta.url), "utf8");
  const names = new Map();
  for (const match of source.matchAll(/^import\s+(\w+)\s+from\s+"\.\/src\/routes\/([^"]+)"/gm)) {
    names.set(match[1], match[2]);
  }
  const root = express.Router();
  let mounted = 0;
  let direct = 0;
  const calls = /^\s*app\.(use|post|put|patch|delete)\(\s*"(\/api[^"]*)"\s*,([^;]*?)\)\s*;/gm;
  for (const [, method, path, args] of source.matchAll(calls)) {
    const steps = [];
    for (const arg of args.split(",").map(value => value.trim())) {
      if (arg === "csrfProtection") steps.push(csrfProtection);
      if (names.has(arg)) {
        const file = names.get(arg);
        if (!routers.has(file)) throw new Error("Unknown router in server.js: " + file);
        steps.push(routers.get(file));
        mounted++;
      }
    }
    if (method === "use") {
      if (steps.length) root.use(path, ...steps);
    } else {
      direct++;
      root[method](path, ...steps, () => {});
    }
  }
  const inlineWrites = inlineRoutes.filter(({ method }) => writeMethods.includes(method.toLowerCase()));
  if (mounted !== mounts.length || direct !== inlineWrites.length) {
    throw new Error("Inconsistent server.js mount table");
  }
  return root;
}

export function repositoryTotals(exceptions) {
  return withPrefixes(async prefixes => {
    const count = tally(exceptions, prefixes);
    const files = readdirSync(new URL("../", import.meta.url)).filter(file => file.endsWith(".routes.js"));
    const routers = new Map();
    for (const file of files) {
      try {
        const { default: router } = await import("../" + file);
        if (!Array.isArray(router?.stack)) throw new Error("Expected an Express router");
        routers.set(file, router);
      } catch (cause) {
        throw new Error("Cannot load router " + file, { cause });
      }
    }
    count.visit(mountApi(routers), "");
    for (const [file, router] of routers) {
      if (count.visited.has(router)) continue;
      const hasWrites = router.stack.some(({ route }) =>
        route && (route.methods._all || writeMethods.some(method => route.methods[method])),
      );
      if (hasWrites) throw new Error("Unmounted write router: " + file);
    }
    return count.finish();
  });
}
