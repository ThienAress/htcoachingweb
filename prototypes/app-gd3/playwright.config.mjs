import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const baseURL = "http://127.0.0.1:4179";
const mobile = { isMobile: true, hasTouch: true };
export default defineConfig({
  testDir: "./tests",
  outputDir: join(tmpdir(), "htcoaching-gd3-playwright"),
  reporter: "list",
  workers: 2,
  expect: { timeout: 10000 },
  use: { baseURL, browserName: "chromium", locale: "vi-VN", actionTimeout: 10000 },
  projects: [
    { name: "ios", grep: /iOS |Mobile /, use: { ...mobile, viewport: { width: 390, height: 844 } } },
    { name: "android", grep: /Android |Mobile /, use: { ...mobile, viewport: { width: 360, height: 800 } } },
    { name: "web", grep: /Web /, use: { viewport: { width: 1440, height: 1040 } } },
  ],
  webServer: {
    cwd: fileURLToPath(new URL(".", import.meta.url)),
    command: `"${process.execPath}" serve.mjs --port 4179`,
    url: baseURL,
    reuseExistingServer: false,
  },
});
