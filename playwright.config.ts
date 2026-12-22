import { defineConfig } from "@playwright/test";
const packaged = process.env.ROWTONIC_PACKAGE === "1";
const baseURL = packaged ? "https://rowtonic.test" : "http://127.0.0.1:4287";
const executablePath = process.env.ROWTONIC_TEST_CHROMIUM;
export default defineConfig({
  testDir: "tests/e2e",
  testIgnore: process.env.ROWTONIC_LOAD === "1" ? [] : ["**/load.spec.ts"],
  use: { baseURL, trace: "retain-on-failure" },
  webServer: packaged
    ? undefined
    : {
        command: "npm run preview -- --host 127.0.0.1 --port 4287 --strictPort",
        url: baseURL,
      },
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium", launchOptions: { executablePath } },
    },
    { name: "firefox", use: { browserName: "firefox" } },
    {
      name: "webkit",
      use: {
        browserName: "webkit",
        launchOptions: { executablePath: process.env.ROWTONIC_TEST_WEBKIT },
      },
    },
    {
      name: "narrow",
      use: {
        browserName: "chromium",
        launchOptions: { executablePath },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
        viewport: { width: 390, height: 844 },
      },
    },
  ],
});
