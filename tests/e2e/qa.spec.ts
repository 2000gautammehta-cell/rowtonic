import { test, expect, offline, type Page } from "./fixtures";
import * as XLSX from "xlsx";
import { readFile } from "node:fs/promises";
const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const pick = (p: Page, buffer: Buffer, name = "audit.csv") =>
  p.locator("input[type=file]").setInputFiles({
    name,
    mimeType: name.endsWith(".csv")
      ? "text/csv"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer,
  });
const download = async (p: Page, label: string) => {
  const [f] = await Promise.all([
    p.waitForEvent("download", { timeout: 10000 }),
    btn(p, label).click(),
  ]);
  return XLSX.read(await readFile(await f.path()));
};
test("offline import, redacted report, reset and compressed workbook", async ({
  page,
  requests,
}) => {
  await offline(page);
  await pick(
    page,
    Buffer.from(
      "ID,Name,Email\n0001, Ana ,bad@@example.org\n0002,Sue,sue@example.org",
    ),
  );
  for (const n of [
    "Check data",
    "Preview 1 safe fix",
    "Apply 1 safe fix",
    "View results",
  ])
    await btn(page, n).click();
  const wb = await download(page, "Download quality report (.xlsx)");
  expect(JSON.stringify(wb.Sheets)).not.toMatch(/Ana|bad@@|audit\.csv/);
  expect(XLSX.utils.sheet_to_json(wb.Sheets.Changes)).toHaveLength(1);
  const clean = await download(page, "Download copy");
  expect(clean.Sheets["Clean copy"].A2.v).toBe("0001");
  expect(clean.Sheets["Clean copy"].B2.v).toBe("Ana");
  await btn(page, "Start over").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Start over" })
    .click();
  await expect(btn(page, "Choose file")).toBeEnabled();
  await pick(
    page,
    XLSX.write(clean, { type: "buffer", bookType: "xlsx", compression: true }),
    "copy.xlsx",
  );
  await btn(page, "Check data").click();
  await expect(page.getByText("1 issue in copy.xlsx")).toBeVisible();
  expect(requests).toEqual([]);
});
test("keyboard navigation, dialog escape, skip and restore", async ({
  page,
}) => {
  await btn(page, "How it works").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(btn(page, "How it works")).toBeFocused();
  for (const n of ["Try a sample", "Check data", "Review issues"])
    await btn(page, n).press("Enter");
  await btn(page, "Skip").first().press("Enter");
  await expect(btn(page, "Skipped 1")).toBeVisible();
  await btn(page, "Skipped 1").click();
  await btn(page, "Unskip").click();
  await btn(page, "Show all").click();
  await btn(page, "Apply").first().click();
  await expect(page.getByText(/8 issues remaining/)).toBeVisible();
  await btn(page, "Restore original").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Restore original" })
    .click();
  await expect(
    page.getByText("9 issues remaining · Score 70/100"),
  ).toBeVisible();
  await expect(btn(page, "Undo")).toBeDisabled();
});
test("bad encoding, manual retry and a correction", async ({ page }) => {
  await pick(page, Buffer.from("ID,Name,Email\n01,André,broken", "latin1"));
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByLabel("Text encoding").selectOption("windows-1252");
  await btn(page, "Reload preview").click();
  await expect(page.getByText("André", { exact: true })).toBeVisible();
  for (const n of ["Check data", "Review issues", "Edit"])
    await btn(page, n).click();
  await page.getByRole("textbox").fill("andre@example.org");
  await btn(page, "Save change").click();
  await expect(page.getByText(/All issues resolved/)).toBeVisible();
  await btn(page, "Undo").click();
  await expect(page.getByText(/1 issue remaining/)).toBeVisible();
});
test("all screens fit a small phone, long file name and full-width text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 650 });
  const fits = async () =>
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(1);
  await fits();
  await pick(
    page,
    Buffer.from("Code,Name,Notes\n00042, Ana ," + "A".repeat(120)),
    "customers".repeat(15) + ".csv",
  );
  for (const [name, heading] of [
    ["Check data", "Preview your file"],
    ["Review issues", "Data quality"],
    ["View results", "Review changes"],
  ]) {
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await fits();
    await btn(page, name).click();
  }
  await expect(
    page.getByRole("heading", { name: "Your results" }),
  ).toBeVisible();
  await fits();
});
test("spreadsheet formula text triggers a recoverable CSV warning", async ({
  page,
}) => {
  await pick(page, Buffer.from("ID,Notes\n0001,=1+1"));
  await btn(page, "Check data").click();
  await btn(page, "View results").click();
  await page.getByLabel("Download format").selectOption("csv");
  await btn(page, "Download copy").click();
  await expect(page.getByText(/as a formula/)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByLabel("Download format").selectOption("xlsx");
  const wb = await download(page, "Download copy");
  expect(wb.Sheets["Clean copy"].B2).toMatchObject({ v: "=1+1", t: "s" });
  expect(wb.Sheets["Clean copy"].B2.f).toBeUndefined();
});

test("mixed-case CSV headers set the preview defaults and survive export", async ({
  page,
}) => {
  await pick(
    page,
    Buffer.from(
      "firstName,customerId,DateOfBirth\n,42,1990-08-13\nMia,42,1995-02-26",
    ),
  );
  await expect(page.getByLabel("A · firstName type")).toHaveValue("Name");
  await expect(page.getByLabel("B · customerId type")).toHaveValue("ID");
  await expect(page.getByLabel("C · DateOfBirth type")).toHaveValue("Date");
  await expect(btn(page, "B · customerId")).toBeVisible();
  await btn(page, "Check data").click();
  await expect(page.getByText("3 issues in audit.csv")).toBeVisible();
  await btn(page, "Review issues").click();
  await expect(btn(page, "Compare")).toHaveCount(2);
  await btn(page, "View results").click();
  const book = await download(page, "Download copy");
  const sheet = book.Sheets["Clean copy"];
  expect([sheet.A1.v, sheet.B1.v, sheet.C1.v]).toEqual([
    "firstName",
    "customerId",
    "DateOfBirth",
  ]);
  expect(sheet.B2.v).toBe("42");
  expect(sheet.B3.v).toBe("42");
});
