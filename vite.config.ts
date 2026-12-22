import { getCountries } from "libphonenumber-js/max";
import { defineConfig } from "vitest/config";
export default defineConfig({
  base: "./",
  // Only the worker needs the phone validation database.
  define: { __PHONE_REGIONS__: JSON.stringify(getCountries()) },
  worker: { format: "es" },
  test: {
    dir: "tests",
    exclude: ["tests/e2e/**", "**/e2e/**", "node_modules/**", "dist/**"],
  },
  build: { target: "es2022", chunkSizeWarningLimit: 1600 },
});
