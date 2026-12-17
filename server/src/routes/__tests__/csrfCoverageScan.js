import { readdirSync, readFileSync } from "node:fs";
import express from "express";
import multer from "multer";
import { vi } from "vitest";

import { TODAY_PLATFORM_API_PREFIXES } from "../../config/todayPlatform.js";
import { requireAuthCutoverOpen } from "../../middlewares/authCutover.middleware.js";
import { csrfProtection } from "../../middlewares/csrf.js";
import { apiLimiter, authLimiter, contactLimiter, globalLimiter } from "../../middlewares/rateLimit.js";
import { requireTodayPlatform } from "../../middlewares/todayPlatform.middleware.js";
import { scanServerEntry } from "./apiNamingScan.js";

const writeMethods = ["post", "put", "patch", "delete"];
// Multer tạo hàm mới ở mỗi lần single/array/fields. Lấy tên từ bản đang cài.
const multerMiddlewareName = multer().single("image").name;

// Các hàm bọc Multer có tên riêng. So theo tham chiếu của export để loại
// đối tượng cấu hình, bộ lọc tệp và limiter cùng module.
const uploadSteps = new Set();
const middlewareDir = new URL("../../middlewares/", import.meta.url);
for (const file of readdirSync(middlewareDir, { withFileTypes: true })) {
  if (!file.isFile() || !file.name.includes("Upload") || !file.name.endsWith(".js")) continue;
  const middleware = await import("../../middlewares/" + file.name);
  for (const [name, value] of Object.entries(middleware)) {
    if (name.startsWith("upload") && typeof value === "function") uploadSteps.add(value);
  }
}

export const uploadExportCount = uploadSteps.size;

export function isMultipartStep(fn) {
  return typeof fn === "function" && (fn.name === multerMiddlewareName || uploadSteps.has(fn));
}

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

function tally(exceptions, prefixes, files, fixture = false) {
  const totals = { writes: 0, protected: 0, exceptions: 0 };
  const declarations = [];
  const samples = [];
  const exempt = new Set(exceptions.map(({ method, path }) => method + " " + path));
  if (exempt.size !== exceptions.length) throw new Error("Duplicate CSRF exception");
  const visited = new Set();

  function visit(router, prefix, inherited = [], file = "server.js") {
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
          visit(handle, fullPath, preceding, files.get(handle) ?? file);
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
          declarations.push({ method: method.toUpperCase(), fullPath, file, chain: handlers });
          const label = method.toUpperCase() + " " + fullPath;
          totals.writes++;
          if (exempt.delete(label)) {
            totals.exceptions++;
            continue;
          }
          const first = handlers.find(fn => fn === csrfProtection || isMultipartStep(fn));
          if (first === csrfProtection) {
            totals.protected++;
          } else if (fixture) {
            const reason = first ? "multipart before CSRF" : "expected CSRF";
            samples.push(label + " (" + file + "): " + reason);
          }
        }
      }
    }
  }

  function finish() {
    if (exempt.size) throw new Error("Unused CSRF exception");
    return { totals, declarations, samples };
  }

  return { visit, visited, finish };
}

export function fixtureTotals(build, { mount = [], exceptions = [] } = {}) {
  return withPrefixes(prefixes => {
    const fixture = express.Router();
    build(fixture);
    const count = tally(exceptions, prefixes, new Map([[fixture, "fixture.routes.js"]]), true);
    const root = express.Router();
    root.use("/fixture", ...mount, fixture);
    count.visit(root, "");
    const { totals, samples } = count.finish();
    return { ...totals, samples };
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
  const middleware = {
    globalLimiter, authLimiter, apiLimiter, contactLimiter,
    requireAuthCutoverOpen, requireTodayPlatform, csrfProtection,
  };
  const calls = /^\s*app\.(use|post|put|patch|delete)\(\s*(?:"(\/api[^"]*)"|TODAY_PLATFORM_API_PREFIXES)\s*,([^;]*?)\)\s*;/gm;
  for (const [, method, literal, args] of source.matchAll(calls)) {
    const path = literal ?? TODAY_PLATFORM_API_PREFIXES;
    const steps = [];
    for (const arg of args.split(",").map(value => value.trim())) {
      if (Object.hasOwn(middleware, arg)) steps.push(middleware[arg]);
      if (names.has(arg)) {
        const mount = mounts[mounted];
        if (mount?.file !== names.get(arg) || mount.prefix !== path.replace(/\/$/, "")) {
          throw new Error("Inconsistent server.js mount for " + arg);
        }
        const { file } = mount;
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
    const filesByRouter = new Map([...routers].map(([file, router]) => [router, file]));
    const count = tally(exceptions, prefixes, filesByRouter);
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
