import * as XLSX from "xlsx";
import Papa from "papaparse";
import { type Session } from "../core/session";
import {
  column,
  fail,
  limits,
  labels,
  rules,
  type Command,
} from "../contracts/types";
type Value = string | number | boolean;
export function writeFile(
  session: Session,
  cmd: Extract<Command, { op: "export" }>,
) {
  const { table, settings, current, original } = session,
    { meta } = table;
  if (!current || !original) return fail("Run the checks before downloading.");
  const workbook = XLSX.utils.book_new();
  let size = 0;
  const add = (name: string, body: Value[][]) => {
    for (const row of body)
      for (const v of row) {
        size += 55 + String(v).length * 3;
        if (size > limits.output)
          fail(
            "This download is too large. Choose CSV for the data or hide report values.",
          );
      }
    const ws = XLSX.utils.aoa_to_sheet(body);
    ws["!cols"] = body[0].map((_, i) => ({
      wch: Math.min(
        50,
        Math.max(
          14,
          ...body.slice(0, 100).map((row) => String(row[i]).length + 2),
        ),
      ),
    }));
    if (body.length > 1) ws["!autofilter"] = { ref: ws["!ref"]! };
    XLSX.utils.book_append_sheet(workbook, ws, name);
    return ws;
  };
  const base = meta.name
    .replace(/\.[^.]*$/, "")
    .replace(/[\\/:*?"<>|]/g, "_")
    .slice(0, 90);
  const filename =
    (cmd.format === "report" && cmd.redact ? "RowTonic" : base) +
    (cmd.format === "report" ? "-quality-report.xlsx" : "-clean." + cmd.format);
  if (cmd.format === "report") {
    const field = (i: number) =>
      i < 0
        ? "Entire row"
        : column(i) + (cmd.redact ? "" : " · " + meta.cols[i]);
    const src = cmd.redact
      ? ["Hidden", "Hidden"]
      : [meta.name, meta.sheets[meta.options.sheet]];
    const summary: Value[][] = [
      ["RowTonic quality report", "Result"],
      ["Source", src[0]],
      ["Worksheet", src[1]],
      ["Header record", meta.options.header],
      ["Original score", original.score ?? "No score"],
      ["Current score", current.stats.score ?? "No score"],
      ["Original rows", meta.count],
      ["Remaining rows", current.stats.rows],
      ["Passing rows", current.stats.passed],
      ["Optional blanks", current.stats.optionalBlanks],
      ["Incomplete keys", current.stats.incompleteKeys],
      ["Original findings", original.total],
      ["Open findings", current.stats.total],
      ["Skipped findings", current.stats.skipped],
      ["Applied edits", session.log.length],
      ["Values", cmd.redact ? "Hidden" : "Included"],
      ["Date order", settings.order],
      ["Date output", settings.output],
      ["Phone region", settings.country || "International only"],
      [
        "Unique key",
        settings.keys.length
          ? settings.keys.map(column).join(", ")
          : "Entire row",
      ],
    ];
    for (const k of rules)
      summary.push([
        labels[k],
        settings.enabled[k] ? current.stats.byRule[k].n : "Disabled",
      ]);
    settings.types.forEach((v, i) =>
      summary.push([
        field(i),
        [
          v,
          settings.required[i] ? "required" : "optional",
          settings.trim[i] ? "trim" : "preserve",
        ].join(" · "),
      ]),
    );
    add("Summary", summary);
    add("Issues", [
      [
        "File",
        "Sheet",
        "Record",
        "Column",
        "Rule",
        "Reason",
        "Status",
        "Value",
        "Suggestion",
      ],
      ...current.issues.map((x) => [
        ...src,
        x.row,
        field(x.col),
        labels[x.rule],
        x.why,
        x.skipped ? "Skipped" : x.safe ? "Proposed" : "Review",
        cmd.redact ? "" : x.old,
        cmd.redact ? "" : (x.proposed ?? ""),
      ]),
    ]);
    add("Changes", [
      [
        "File",
        "Sheet",
        "Record",
        "Column",
        "Rule",
        "Action",
        "Before",
        "After",
      ],
      ...session.log.map((x) => [
        ...src,
        x.row,
        field(x.col),
        x.reason,
        x.removed ? "Removed" : "Edited",
        cmd.redact ? "" : x.before,
        cmd.redact ? "" : x.after,
      ]),
    ]);
  } else {
    const rows = session.rows;
    if (cmd.format === "csv") {
      const data = [meta.cols, ...rows.map((r) => r.values)];
      for (let j = 0; j < data.length; j++)
        for (let i = 0; i < data[j].length; i++) {
          const v = data[j][i];
          if (
            (/^\s*[=+@\-＝＋－＠]/u.test(v) || /^[\t\r\n]/.test(v)) &&
            !/^-\d+(\.\d+)?$/.test(v)
          )
            fail(
              "Spreadsheet software may interpret " +
                column(i) +
                (j === 0 ? meta.options.header : rows[j - 1].id) +
                " as a formula. Choose XLSX to preserve the text.",
            );
        }
      const bytes = new TextEncoder().encode(
        "\uFEFF" + Papa.unparse(data, { quotes: true, newline: "\r\n" }),
      );
      return { filename, buffer: bytes.buffer };
    }
    const formats = new Map<string, string>();
    const body = rows.map((r, index) =>
      r.values.map((v, i) => {
        const raw = table.typed.get(r.id + ":" + i);
        if (
          !raw ||
          table.rows[r.id - meta.options.header - 1].values[i] !== v ||
          ["ID", "Email", "Name", "Phone", "Notes", "Text"].includes(
            settings.types[i],
          )
        )
          return v;
        if (raw.calendar) return v;
        if (raw.format) formats.set(column(i) + (index + 2), raw.format);
        return raw.value;
      }),
    );
    const ws = add("Clean copy", [meta.cols, ...body]);
    for (const [pos, fmt] of formats) if (ws[pos]) ws[pos].z = fmt;
  }
  const buffer = XLSX.write(workbook, {
    type: "array",
    bookType: "xlsx",
    compression: true,
    ignoreEC: false,
  }) as ArrayBuffer;
  if (buffer.byteLength > limits.output)
    fail("This file exceeds the download budget. Split the source table.");
  return { filename, buffer };
}
