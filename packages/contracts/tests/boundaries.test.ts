import { expect, it } from "vitest";
import { resolve } from "node:path";
import { checkSource } from "../scripts/check-boundaries.mjs";

const root = resolve("src");
const check = (source: string) => checkSource(root, resolve(root, "fixture.ts"), source);

it("cho phép Zod, import tương đối nội bộ và tên thuộc tính thông thường", () => {
  expect(check('import { z } from "zod"; export * from "./common.js"; const x = { window: z.string() };'))
    .toEqual([]);
});

it.each([
  'import fs from "node:fs";',
  'import "mongoose";',
  'import type { ReactNode } from "react";',
  'export * from "react-native";',
  'type A = import("fs").PathLike;',
  'const data = require("../../server/foo");',
  'import x = require("net");',
  'import("../../../mobile/model.js");',
  'import(name);',
  'export { api } from "../../../client/module";',
  'import "./../scripts/test.js";',
  'window.alert("x");', "process.cwd();", "document.body;", "globalThis.fetch(url);",
  '/// <reference types="node" />',
])("chặn fixture %s", (source) => {
  expect(check(source).length).toBeGreaterThan(0);
});
