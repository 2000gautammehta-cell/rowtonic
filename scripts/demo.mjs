// Capture a real Chromium session. Only the surrounding frame contains annotations.
// Keep this workflow isolated from personal files and external services.
import { chromium, expect } from "@playwright/test";
import { preview } from "vite";
import { execFileSync } from "node:child_process";
import {
  readFileSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";
import * as XLSX from "xlsx";
import Papa from "papaparse";

const folder = resolve("dist/demo");
const input = resolve("demo/trade-show-leads.csv");
const original = readFileSync(input, "utf8");
const temp = mkdtempSync(join(tmpdir(), "rowtonic-recording-"));
mkdirSync(folder, { recursive: true });
copyFileSync(input, join(folder, "trade-show-leads.csv"));
copyFileSync("demo/index.html", join(folder, "index.html"));
const server = await preview({
  preview: { host: "127.0.0.1", port: 4289, strictPort: true },
});
const browser = await chromium.launch();
try {
  const size = { width: 1600, height: 1200 };
  const context = await browser.newContext({
    viewport: size,
    recordVideo: { dir: temp, size },
    locale: "en-US",
  });
  const origin = "http://127.0.0.1:4289";
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/capture.html")
      return route.fulfill({
        path: resolve("demo/frame.html"),
        contentType: "text/html",
      });
    return route.continue();
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(9000);
  const frame = page.frameLocator("iframe");
  const button = (name) => frame.getByRole("button", { name, exact: true });
  const see = async (value) =>
    expect(frame.getByText(value, { exact: true })).toBeVisible();
  const show = async (step, text) => {
    console.log("Demo", step, text);
    await page.evaluate(
      ({ step, text }) => {
        document.querySelector("h1").innerText = text;
        document.querySelector("b").innerText = "0" + step + " / 07";
        document.querySelector("progress").value = step;
      },
      { step, text },
    );
  };
  const snap = async (name) => {
    await pause(350);
    await page.locator("iframe").screenshot({
      path: join(folder, name + ".png"),
      style: "#point{visibility:hidden}iframe{border-radius:0}",
    });
  };
  async function click(target) {
    const control = typeof target === "string" ? button(target) : target;
    await expect(control).toBeEnabled();
    await control.scrollIntoViewIfNeeded();
    const box = await control.boundingBox();
    assert(box);
    const x = box.x + box.width * 0.54,
      y = box.y + box.height * 0.52;
    await page.locator("#point").evaluate(
      (el, [x, y]) => {
        el.style.transform = "translate(" + x + "px," + y + "px)";
      },
      [x, y],
    );
    await pause(650);
    await page.mouse.move(x, y);
    await page.locator("#point svg").evaluate((el) => {
      el.animate([{ scale: 1 }, { scale: 0.78 }, { scale: 1 }], {
        duration: 320,
      });
    });
    await control.click({ delay: 85 });
    await pause(210);
  }
  async function save(label, name) {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      click(label),
    ]);
    const path = join(folder, name);
    await file.saveAs(path);
    return XLSX.read(readFileSync(path));
  }
  await page.goto(origin + "/capture.html");
  await expect(button("Choose file")).toBeEnabled();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await frame
    .locator("body")
    .evaluate(() => document.fonts.ready.then(() => true));
  const requests = [];
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url());
  });
  await context.setOffline(true);
  await pause(1650);
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    click("Choose file"),
  ]);
  await chooser.setFiles(input);
  await expect(button("Check data")).toBeEnabled();
  await show(2, "Ten badge scans. Use Lead ID to find repeats.");
  await expect(button("A · Lead ID")).toBeVisible();
  await snap("import");
  await pause(2500);
  await click("Check data");
  await see("7 issues in trade-show-leads.csv");
  await see("3 of 10 rows pass all selected checks.");
  await show(3, "Seven rows need attention. Three fixes are safe.");
  await snap("quality");
  await pause(3100);
  await click("Preview 3 safe fixes");
  await expect(button("Apply 3 safe fixes")).toBeVisible();
  await show(4, "Review two spacing fixes and one date change.");
  await snap("fixes");
  await pause(3300);
  await click("Apply 3 safe fixes");
  await see("4 issues remaining · Score 60/100");
  await pause(2100);
  await click(button("Compare").last());
  await expect(button("Remove row 9")).toBeVisible();
  await show(5, "Rows 4 and 9 match in every field. Remove one.");
  await snap("duplicate");
  await pause(3500);
  await click("Remove row 9");
  await see("2 issues remaining · Score 78/100");
  await show(6, "Leave the missing name and broken email for review.");
  await pause(2900);
  await snap("review");
  await click("View results");
  await see("78/100");
  await show(7, "Save a new Excel file and a report with values hidden.");
  await snap("results");
  await pause(2400);
  const clean = await save("Download copy", "leads-clean.xlsx");
  await pause(950);
  const report = await save(
    "Download quality report (.xlsx)",
    "quality-report.xlsx",
  );
  const rows = (sheet) =>
    XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
  const expected = Papa.parse(original.trimEnd()).data;
  assert.deepEqual(expected[3], expected[8]);
  expected.splice(8, 1);
  expected[1][1] = "Mira Patel";
  expected[2][4] = "2026-11-18";
  expected[6][3] = "Boston";
  assert.deepEqual(rows(clean.Sheets["Clean copy"]), expected);
  assert.deepEqual(report.SheetNames, ["Summary", "Issues", "Changes"]);
  const summary = Object.fromEntries(rows(report.Sheets.Summary));
  assert.equal(summary["Original score"], 30);
  assert.equal(summary["Current score"], 78);
  assert.equal(summary["Open findings"], 2);
  assert.equal(summary["Applied edits"], 4);
  assert.equal(summary.Values, "Hidden");
  assert.doesNotMatch(
    JSON.stringify(report.Sheets),
    /@example.org|Noé Martin|Mira Patel|trade-show-leads/,
  );
  assert.equal(readFileSync(input, "utf8"), original);
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  await show(7, "Both exports verified. Nine leads kept, two still flagged.");
  await pause(3050);
  const video = page.video();
  await context.close();
  const raw = await video.path();
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-y",
    "-ss",
    "0.45",
    "-i",
    raw,
    "-an",
    "-c:v",
    "libx264",
    "-preset",
    "fast",
    "-crf",
    "16",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    join(folder, "RowTonic-demo.mp4"),
  ]);
  // Load the published gallery independently of the recording frame.
  const gallery = await browser.newPage();
  await gallery.goto(origin + "/demo/");
  await expect(gallery.locator("video")).toHaveAttribute(
    "src",
    "./RowTonic-demo.mp4",
  );
  const probe = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "stream=codec_name,width,height,duration",
        "-of",
        "json",
        join(folder, "RowTonic-demo.mp4"),
      ],
      { encoding: "utf8" },
    ),
  );
  const stream = probe.streams[0];
  assert.equal(stream.codec_name, "h264");
  assert.equal(stream.width, 1600);
  assert.equal(stream.height, 1200);
  assert(Number(stream.duration) > 25, "The walkthrough is incomplete");
  console.log("Recording length", stream.duration);
  const images = gallery.locator("figure img");
  await expect(images).toHaveCount(6);
  await images.evaluateAll((elements) =>
    Promise.all(
      elements.map(async (image) => {
        image.loading = "eager";
        await image.decode();
        if (image.naturalWidth !== 1520 || image.naturalHeight !== 1040)
          throw Error("Wrong image size");
      }),
    ),
  );
  for (const width of [1440, 390, 320]) {
    await gallery.setViewportSize({ width, height: 850 });
    assert(
      await gallery.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "Gallery overflow at " + width,
    );
  }
  await gallery.close();
  console.log(
    "Verified both downloads against the original. No HTTP requests during processing.",
  );
} finally {
  await browser.close();
  server.httpServer.close();
  rmSync(temp, { recursive: true, force: true });
}
