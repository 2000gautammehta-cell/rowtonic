import { defineConfig } from "vitest/config";
export default defineConfig({
  base: "./",
  worker: { format: "es" },
  test: {
    dir: "tests",
    exclude: ["tests/e2e/**", "**/e2e/**", "node_modules/**", "dist/**"],
  },
  build: { target: "es2022", chunkSizeWarningLimit: 1600 },
});
