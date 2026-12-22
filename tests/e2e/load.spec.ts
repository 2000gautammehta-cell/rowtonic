import { test, expect, type Page, offline } from "./fixtures";
import * as XLSX from "xlsx";
import { readFile } from "node:fs/promises";
const b = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
function file(rows: number, cols: number, ext: "csv" | "xlsx") {
  const data = [
    ["ID", "City", ...Array.from({ length: cols - 2 }, (_, i) => "T" + i)],
    ...Array.from({ length: rows }, (_, i) => [
      String(i).padStart(6, "0"),
      i % 100 ? "London" : " London ",
      ...Array(cols - 2).fill("xyz"),
    ]),
  ];
  if (ext === "csv")
    return {
      name: "load.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(data.map((r) => r.join(",")).join("\r\n")),
    };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet(data, { dense: true }),
    "Demo",
  );
  return {
    name: "load.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: XLSX.write(wb, {
      type: "buffer",
      bookType: "xlsx",
      compression: true,
      bookSST: true,
    }) as Buffer,
  };
}
const sizes = [
  [10000, 25, "xlsx"],
  [50000, 20, "csv"],
] as const;
for (const [n, m, ext] of sizes)
  test("browser load " + ext, async ({ page, browser, requests }, info) => {
    test.setTimeout(120000);
    const source = file(n, m, ext);
    await offline(page);
    const start = performance.now();
    await page.locator("input[type=file]").setInputFiles(source);
    await expect(
      page.getByRole("heading", { name: "Preview your file" }),
    ).toBeVisible({ timeout: 40000 });
    const preview = performance.now();
    await b(page, "Check data").click();
    await expect(b(page, "Preview " + n / 100 + " safe fixes")).toBeVisible({
      timeout: 20000,
    });
    const scan = performance.now();
    await b(page, "Preview " + n / 100 + " safe fixes").click();
    await b(page, "Apply " + n / 100 + " safe fixes").click();
    await expect(page.getByText(/All issues resolved/)).toBeVisible({
      timeout: 20000,
    });
    const fixed = performance.now();
    await b(page, "View results").click();
    await page.getByLabel("Download format").selectOption(ext);
    const [d] = await Promise.all([
      page.waitForEvent("download", { timeout: 40000 }),
      b(page, "Download copy").click(),
    ]);
    const copied = performance.now();
    await b(page, "Undo last action").click();
    await expect(page.getByText("99/100", { exact: true })).toHaveCount(2, {
      timeout: 10000,
    });
    const undone = performance.now();
    const bytes = await readFile(await d.path());
    if (ext === "csv") {
      const rows = bytes.toString("utf8").split("\r\n");
      expect(rows).toHaveLength(n + 1);
      expect(rows[1]).toContain('"000000","London"');
      expect(rows[n]).toContain('"049999","London"');
    } else {
      const ws = XLSX.read(bytes).Sheets["Clean copy"];
      expect(ws.B2.v).toBe("London");
      expect(ws.A10001.v).toBe("009999");
    }
    expect(requests).toEqual([]);
    console.log(
      "PROFILE",
      info.project.name,
      browser.version(),
      ext,
      [
        preview - start,
        scan - preview,
        fixed - scan,
        copied - fixed,
        undone - copied,
      ]
        .map(Math.round)
        .join(","),
    );
  });
test("cancel a large workbook and start again", async ({
  page,
  requests,
}, info) => {
  test.setTimeout(90000);
  const data = file(30000, 20, "xlsx");
  await offline(page);
  await page.locator("input[type=file]").setInputFiles(data);
  await b(page, "Cancel").click();
  await b(page, "Stop and reset").click();
  await expect(b(page, "Try a sample")).toBeEnabled({ timeout: 5000 });
  await b(page, "Try a sample").click();
  await expect(
    page.getByText(/Event registrations.xlsx · 30 rows/),
  ).toBeVisible();
  expect(requests).toEqual([]);
  console.log("CANCEL", info.project.name);
});
