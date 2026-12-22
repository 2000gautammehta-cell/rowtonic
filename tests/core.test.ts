import { expect, test } from "vitest";
import * as XLSX from "xlsx";
import { open, parseCSV, decode, preflight } from "../src/io/read";
import { defaults, type Settings } from "../src/contracts/types";
import { dateText, tuple } from "../src/core/checks";
import { Session } from "../src/core/session";
import { writeFile } from "../src/io/export";
const csv = async (text: string) =>
  new Session(await open(new File([text], "test.csv"), defaults));
function start(s: Session) {
  s.run({ op: "scan", settings: s.settings });
  return s;
}
function fixture(missing = false) {
  const wb = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ["ID", "Date", "Amount", "Danger"],
    [42, 45123, 7, "=SUM(A1:A4)"],
    [43, 60, 9, "0"],
  ]);
  sheet.A2.z = "00000";
  sheet.B2.z = "m/d/yy";
  sheet.B3.z = "m/d/yy";
  sheet.C2 = missing ? { f: "2+5", t: "n" } : { f: "2+5", v: 7, t: "n" };
  XLSX.utils.book_append_sheet(wb, sheet, "Sales");
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([["ID"], ["00077"]]),
    "Orders",
  );
  return new File(
    [XLSX.write(wb, { bookType: "xlsx", type: "array", compression: true })],
    "test.xlsx",
  );
}
test("sample matches the design and one-click is idempotent", async () => {
  const s = start(new Session(await open(undefined, defaults)));
  expect(s.current!.stats).toMatchObject({ score: 70, total: 9, safe: 5 });
  const orig = structuredClone(s.rows);
  s.run({ op: "batch" });
  expect(s.current!.stats).toMatchObject({ score: 87, total: 4, safe: 0 });
  expect(s.rows[0].values[0]).toBe("00042");
  expect(s.table.rows).toEqual(orig);
  s.run({ op: "undo" });
  expect(s.rows).toEqual(orig);
});
test("duplicate record numbers, true zero and compound keys", async () => {
  const s = await csv(
    "A,B,Name\n1,23,0\n12,3,false\n1,23,Tom\n1,23,Ana\n,3,Bo",
  );
  s.settings.keys = [0, 1];
  s.settings.required[0] = true;
  start(s);
  expect(s.current!.duplicates).toEqual([[2, 4, 5]]);
  expect(s.current!.stats).toMatchObject({ total: 4, score: 20 });
  expect(tuple(["1", "23"], [0, 1])).not.toBe(tuple(["12", "3"], [0, 1]));
  expect(tuple(["", "3"], [0, 1])).toBeUndefined();
});
test("count rows once, skip without clearing, undo removal, reset", async () => {
  const s = start(
    await csv(
      "ID,Name,Email\n1,,bad@@bad\n2,Tom,a@example.org\n2,Amy,abc@example.org",
    ),
  );
  expect(s.current!.stats).toMatchObject({ total: 4, score: 0 });
  s.run({ op: "skip", id: "2-1-blank" });
  expect(s.current!.stats.skipped).toBe(1);
  s.run({ op: "remove", id: "3-0-copy" });
  expect(s.rows.map((r) => r.id)).toEqual([2, 4]);
  s.run({ op: "undo" });
  expect(s.rows.map((r) => r.id)).toEqual([2, 3, 4]);
  s.run({ op: "edit", id: "2-1-blank", value: "Ada" });
  s.run({ op: "reset" });
  expect(s.rows).toEqual(s.table.rows);
  expect(s.current!.stats.skipped).toBe(0);
});
test("dates never guess ambiguous days and preserve precision", () => {
  const s = { order: "auto", output: "iso" } as Settings;
  expect(dateText("03/04/2026", s)).toBeUndefined();
  expect(dateText("17/04/2026", s)).toBe("2026-04-17");
  expect(dateText("29/02/2025", s)).toBeUndefined();
  expect(dateText("29/02/2024", s)).toBe("2024-02-29");
  expect(dateText("2026-04-17 10:30", s)).toBeUndefined();
});
test("phone edits require region and approval", async () => {
  const s = start(await csv("Phone\n020 7946 0018"));
  expect(s.current!.issues[0].proposed).toBeUndefined();
  s.settings.country = "GB";
  start(s);
  expect(s.current!.issues[0]).toMatchObject({
    safe: false,
    proposed: "+442079460018",
  });
  s.run({ op: "apply", id: "2-0-phone" });
  expect(s.current!.stats.score).toBe(100);
});
test("trim proposals cannot collide with another key", async () => {
  const s = await csv("City,ZIP\n Rome,01\nRome ,02");
  s.settings.keys = [0];
  start(s);
  expect(s.current!.stats.safe).toBe(0);
});
test("UTF-8, CP1252 and multiline records", () => {
  expect(parseCSV('Name;Name\r\n"a;b";"x\ny"\r\n')).toMatchObject({
    delimiter: ";",
    data: [
      ["Name", "Name"],
      ["a;b", "x\ny"],
    ],
  });
  const b = Uint8Array.of(0xe9);
  expect(() => decode(b)).toThrow();
  expect(decode(b, "windows-1252").text).toBe("é");
});
test("manual header and repeated headings survive a CSV round trip", async () => {
  const s = start(
    new Session(
      await open(
        new File(['note\nCode,Code,City\n001,002,"San José"'], "test.csv"),
        { ...defaults, header: 2 },
      ),
    ),
  );
  const result = writeFile(s, { op: "export", format: "csv", redact: false });
  expect(parseCSV(decode(new Uint8Array(result.buffer)).text).data).toEqual([
    ["Code", "Code", "City"],
    ["001", "002", "San José"],
  ]);
});
test("CSV protection, typed workbook, formulas and worksheet selection", async () => {
  const s = start(new Session(await open(fixture(), defaults)));
  expect(s.table.meta.formulaCount).toBe(1);
  expect(s.rows[0].values).toEqual(["00042", "2023-07-16", "7", "=SUM(A1:A4)"]);
  expect(s.current!.issues.some((x) => x.row === 3 && x.rule === "date")).toBe(
    true,
  );
  expect(() =>
    writeFile(s, { op: "export", format: "csv", redact: false }),
  ).toThrow(/XLSX/);
  const file = writeFile(s, { op: "export", format: "xlsx", redact: false });
  const wb = XLSX.read(file.buffer);
  const ws = wb.Sheets[wb.SheetNames[0]];
  expect(ws.D2.t).toBe("s");
  expect(ws.D2.f).toBeUndefined();
  expect(ws.A2.v).toBe("00042");
  expect(ws.C2.f).toBeUndefined();
  expect(
    (await open(fixture(), { ...defaults, sheet: 1 })).rows[0].values[0],
  ).toBe("00077");
});
test("uncached formulas stop and invalid archives fail", async () => {
  await expect(open(fixture(true), defaults)).rejects.toThrow(/saved result/);
  await expect(preflight(new Uint8Array([1, 2]))).rejects.toThrow();
});
test("reports reconcile and redaction excludes source values", async () => {
  const s = start(new Session(await open(undefined, defaults)));
  s.run({ op: "batch" });
  const workbook = XLSX.read(
    writeFile(s, { op: "export", format: "report", redact: true }).buffer,
  );
  expect(workbook.SheetNames).toEqual(["Summary", "Issues", "Changes"]);
  expect(JSON.stringify(workbook.Sheets)).not.toMatch(
    /Toronto|example.org|Event registrations/,
  );
  expect(XLSX.utils.sheet_to_json(workbook.Sheets.Changes)).toHaveLength(5);
});
test("ragged inputs, oversize data and unclosed quotes are rejected", async () => {
  await expect(csv("A,B\n1,2,3")).rejects.toThrow();
  await expect(csv('Name\n"bad')).rejects.toThrow();
  await expect(csv("Name\n" + "a".repeat(33000))).rejects.toThrow();
});

test("six-row acceptance case, record filtering and undo", async () => {
  const s = await csv(
    "Code,Name,Email,City\n00042,Ana,ana@example.org, Lima \n00043,Jo,jo@example.org,Pune\n00043,Lee,lee@example.org,Pune\n00044,,bad@@example.org,Paris\n00045,Noé,noe@example.org,Nice\n00046,Alex,alex@example.org,Accra",
  );
  s.settings.required = [false, true, false, false];
  s.settings.trim = [false, false, false, true];
  start(s);
  expect(s.current!.stats).toMatchObject({
    total: 5,
    affected: 4,
    score: 33,
    safe: 1,
  });
  s.run({ op: "navigate", view: { screen: 3, page: 0, filter: 5 } });
  expect(s.snapshot().issues.map((x) => x.rule)).toEqual(["blank", "mail"]);
  s.run({ op: "batch" });
  expect(s.current!.stats).toMatchObject({ total: 4, score: 50, safe: 0 });
  expect(s.rows[0].values).toEqual(["00042", "Ana", "ana@example.org", "Lima"]);
  expect(s.rows).toHaveLength(6);
  s.run({ op: "undo" });
  expect(s.current!.stats.score).toBe(33);
  expect(s.rows[0].values[3]).toBe(" Lima ");
});
test("optional gaps and incomplete optional keys only trigger advisories", async () => {
  const s = await csv("Code,Notes\n,\n,\n0001,okay");
  s.settings.required = [false, false];
  start(s);
  expect(s.current!.stats).toMatchObject({
    total: 0,
    optionalBlanks: 4,
    incompleteKeys: 2,
    score: 100,
  });
});
test("formatted numbers and formula results have preview labels", async () => {
  const s = new Session(await open(fixture(), defaults));
  expect(s.snapshot().notes).toMatchObject({
    "2:0": "Stored 42 · Displayed 00042",
    "2:2": "Saved formula result",
  });
});
test("1904 workbooks preserve hidden data rows and serial zero", async () => {
  const wb = XLSX.utils.book_new();
  wb.Workbook = { WBProps: { date1904: true } };
  const ws = XLSX.utils.aoa_to_sheet([
    ["ID", "Date"],
    ["001", 0],
    ["002", 1],
  ]);
  ws.B2.z = ws.B3.z = "mm/dd/yyyy";
  ws["!rows"] = [{}, { hidden: true }];
  XLSX.utils.book_append_sheet(wb, ws, "Sales");
  const s = await open(
    new File(
      [XLSX.write(wb, { type: "array", bookType: "xlsx" })],
      "numbers.xlsx",
    ),
    defaults,
  );
  expect(s.rows.map((x) => x.values)).toEqual([
    ["001", "1904-01-01"],
    ["002", "1904-01-02"],
  ]);
});
test("redacted file name omits the spreadsheet name", async () => {
  const s = start(await csv("ID,Name\n1,Ana"));
  expect(
    writeFile(s, { op: "export", format: "report", redact: true }).filename,
  ).toBe("RowTonic-quality-report.xlsx");
});
test("reject over-limit rows or findings without a partial result", async () => {
  expect(() => parseCSV("ID,Name\n" + "1,A\n".repeat(50001))).toThrow(/50,000/);
  const s = await csv("ID,Name,Email\n" + ",,\n".repeat(21000));
  expect(() => start(s)).toThrow(/60,000/);
  expect(s.current).toBeUndefined();
});

test("mixed-case headers drive required fields and the duplicate key", async () => {
  const header = "firstName,customerId,DateOfBirth";
  const session = start(await csv(header + "\n,42,27/08/1994\nMia,42,invalid"));
  expect(session.settings.types).toEqual(["Name", "ID", "Date"]);
  expect(session.settings.required).toEqual([true, true, false]);
  expect(session.settings.keys).toEqual([1]);
  expect(session.current!.duplicates).toEqual([[2, 3]]);
  expect(session.current!.issues).toContainEqual(
    expect.objectContaining({ row: 2, col: 0, rule: "blank" }),
  );
  expect(session.table.meta.cols).toEqual(header.split(","));
});

test("acronyms, existing separators and whole words keep their meaning", async () => {
  const session = await csv(
    "customerID,IDNumber,DOBValue,phoneNumber,first_name,last-name,SKU,candidate,identity,surname\n" +
      "abc,def,x,x,x,x,x,x,x,x",
  );
  expect(session.settings.types).toEqual([
    "ID",
    "ID",
    "Date",
    "Phone",
    "Name",
    "Name",
    "ID",
    "Text",
    "Text",
    "Text",
  ]);
});
