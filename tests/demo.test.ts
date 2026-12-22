import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { Session } from "../src/core/session";
import { open } from "../src/io/read";
import { defaults } from "../src/contracts/types";
import { writeFile } from "../src/io/export";
import * as XLSX from "xlsx";
test("the published lead list keeps uncertain details for review", async () => {
  const source = readFileSync("demo/trade-show-leads.csv", "utf8");
  const session = new Session(
    await open(new File([source], "trade-show-leads.csv"), defaults),
  );
  session.run({ op: "scan", settings: session.settings });
  expect(session.current!.stats).toMatchObject({
    score: 30,
    total: 7,
    safe: 3,
  });
  session.run({ op: "batch" });
  expect(session.current!.duplicates).toEqual([[4, 9]]);
  session.run({ op: "remove", id: "9-0-copy" });
  expect(session.current!.stats).toMatchObject({
    score: 78,
    total: 2,
    rows: 9,
  });
  expect(session.rows[3].values[2]).toBe("dan@@example.org");
  expect(session.rows[4].values[1]).toBe("");
  const clean = XLSX.read(
    writeFile(session, { op: "export", format: "xlsx", redact: true }).buffer,
  );
  expect(clean.Sheets["Clean copy"].A2.v).toBe("00041");
});
