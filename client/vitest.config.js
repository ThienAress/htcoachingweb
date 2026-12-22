import { defineConfig } from "vitest/config";
import { resolveContracts } from "./contracts.resolve.js";

export default defineConfig({
  resolve: resolveContracts,
  plugins: [],
  test: {
    environment: "node",
    include: [
      "src/**/__tests__/**/*.test.{js,jsx}",
      "scripts/**/__tests__/**/*.test.js",
    ],
    exclude: ["node_modules", "dist"],
  },
});
