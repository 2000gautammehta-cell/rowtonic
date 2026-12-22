import { offline, test, expect, type Page } from "./fixtures";
import * as XLSX from "xlsx";
import { readFile } from "node:fs/promises";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
test("preview and undo the sample offline", async ({ page }) => {
  await offline(page);
  for (const name of [
    "Try a sample",
    "Check data",
    "Review issues",
    "Preview 5 safe fixes",
    "Apply 5 safe fixes",
  ])
    await button(page, name).click();
  await expect(
    page.getByText("4 issues remaining · Score 87/100"),
  ).toBeVisible();
  await button(page, "View results").click();
  for (const name of ["Download copy", "Download quality report (.xlsx)"]) {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      button(page, name).click(),
    ]);
    const wb = XLSX.read(await readFile(await file.path()));
    if (name === "Download copy")
      expect(wb.Sheets["Clean copy"].A2.v).toBe("00042");
    else expect(wb.SheetNames).toEqual(["Summary", "Issues", "Changes"]);
  }
  await button(page, "Undo last action").click();
  await expect(page.getByText("70/100", { exact: true })).toHaveCount(2);
});
test("read a real CSV and preserve a multiline field", async ({ page }) => {
  await page.locator("input[type=file]").setInputFiles({
    name: "demo.csv",
    mimeType: "text/csv",
    buffer: Buffer.from('ID;Name;Notes\r\n0001; Kim ;"a\nb"\r\n0002;Li;hello'),
  });
  await expect(page.getByText("0001", { exact: true })).toBeVisible();
  await button(page, "Check data").click();
  await expect(page.getByText("1 issue in demo.csv")).toBeVisible();
  await button(page, "Preview 1 safe fix").click();
  await button(page, "Apply 1 safe fix").click();
  await button(page, "View results").click();
  await page.getByLabel("Download format").selectOption("csv");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    button(page, "Download copy").click(),
  ]);
  expect(await readFile(await file.path(), "utf8")).toContain(
    '"0001","Kim","a\nb"',
  );
});
test("open a workbook with a saved formula and compare duplicates", async ({
  page,
}) => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ["ID", "Amount"],
    ["01", 2],
    ["01", 7],
  ]);
  ws.B3.f = "2+5";
  XLSX.utils.book_append_sheet(wb, ws, "Sales");
  await page.locator("input[type=file]").setInputFiles({
    name: "sales.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: XLSX.write(wb, { type: "buffer", bookType: "xlsx" }),
  });
  await expect(button(page, "Check data")).toBeDisabled();
  await page.getByRole("checkbox", { name: /reviewed the warnings/ }).check();
  await button(page, "Check data").click();
  await button(page, "Review issues").click();
  await button(page, "Compare").first().click();
  await button(page, "Remove row 2").click();
  await expect(page.getByText(/All issues resolved/)).toBeVisible();
  await button(page, "Undo").click();
  await expect(button(page, "Compare")).toHaveCount(2);
});
