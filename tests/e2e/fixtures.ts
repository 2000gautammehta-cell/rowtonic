import { test as base, expect, type Page } from "@playwright/test";
import { resolve, sep } from "node:path";
import { readFileSync, existsSync } from "node:fs";
export { expect, type Page };
const dir = resolve("dist");
export const test = base.extend<{ requests: string[] }>({
  requests: async ({}, use) => {
    await use([]);
  },
  page: async ({ page, context, requests }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    if (process.env.ROWTONIC_PACKAGE === "1") {
      // Test the standalone distribution with no HTTP server. Only bundled static resources are available.
      const headers = Object.fromEntries(
        readFileSync(resolve(dir, "_headers"), "utf8")
          .trim()
          .split("\n")
          .slice(1)
          .map((line) => {
            const colon = line.indexOf(":");
            return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
          }),
      );
      await context.route(/^https?:/, (route) => {
        const url = new URL(route.request().url());
        const path = resolve(
          dir,
          url.pathname === "/" ? "index.html" : url.pathname.slice(1),
        );
        if (
          url.origin !== "https://rowtonic.test" ||
          !path.startsWith(dir + sep) ||
          !existsSync(path) ||
          route.request().method() !== "GET"
        )
          return route.abort();
        return route.fulfill({ path, headers });
      });
    }
    await page.goto("/");
    await expect(
      page.getByRole("button", { name: "Try a sample", exact: true }),
    ).toBeEnabled({ timeout: 10000 });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    context.on("request", (r) => {
      if (/^https?:/.test(r.url())) requests.push(r.url());
    });
    await use(page);
    expect(errors).toEqual([]);
    expect(requests).toEqual([]);
  },
});
export async function offline(page: Page) {
  const context = page.context();
  await context.unrouteAll({ behavior: "wait" });
  await context.setOffline(true);
}
