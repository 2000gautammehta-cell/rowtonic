import * as XLSX from "xlsx";
import { expect, test } from "vitest";
import { open } from "../src/io/read";
import { defaults } from "../src/contracts/types";
import { Session } from "../src/core/session";
import { writeFile } from "../src/io/export";
for (const ext of ["csv", "xlsx"] as const)
  for (const [n, m] of [
    [1000, 10],
    [10000, 25],
    [50000, 20],
  ])
    test(
      ext + " " + n + " x " + m,
      async () => {
        const header = [
          "ID",
          "City",
          ...Array.from({ length: m - 2 }, (_, i) => "Field " + i),
        ].join(",");
        const body = Array.from(
          { length: n },
          (_, i) =>
            String(i).padStart(6, "0") +
            "," +
            (i % 100 === 0 ? "  Pune " : "Pune") +
            ",xyz".repeat(m - 2),
        );
        let file = new File([[header, ...body].join("\r\n")], "cities.csv");
        if (ext === "xlsx") {
          const wb = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(
            wb,
            XLSX.utils.aoa_to_sheet(
              [header, ...body].map((r) => r.split(",")),
              { dense: true },
            ),
            "Cities",
          );
          file = new File(
            [
              XLSX.write(wb, {
                type: "array",
                bookType: "xlsx",
                compression: true,
                bookSST: true,
              }),
            ],
            "cities.xlsx",
          );
        }
        const start = performance.now();
        const s = new Session(await open(file, defaults));
        const parsed = performance.now();
        s.run({ op: "scan", settings: s.settings });
        const scanned = performance.now();
        expect(s.current?.stats.total).toBe(n / 100);
        s.run({ op: "batch" });
        const fixed = performance.now();
        expect(s.current?.stats.score).toBe(100);
        const copy = writeFile(s, { op: "export", format: ext, redact: false });
        const saved = performance.now();
        expect(copy.buffer.byteLength).toBeGreaterThan(1000);
        const report = writeFile(s, {
          op: "export",
          format: "report",
          redact: true,
        });
        expect(report.buffer.byteLength).toBeGreaterThan(1000);
        const reported = performance.now();
        s.run({ op: "undo" });
        expect(s.current?.stats.score).toBe(99);
        console.log(
          ext,
          n,
          m,
          file.size,
          "bytes | import, scan, batch, output, report, undo in ms",
          [
            parsed - start,
            scanned - parsed,
            fixed - scanned,
            saved - fixed,
            reported - saved,
            performance.now() - reported,
          ].map(Math.round),
        );
      },
      120000,
    );
