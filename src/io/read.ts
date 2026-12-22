import * as XLSX from "xlsx";
import Papa from "papaparse";
import { ZipReader, Uint8ArrayReader } from "@zip.js/zip.js/lib/zip-native.js";
import {
  fail,
  limits,
  InputError,
  type Table,
  type ExcelValue,
  type SourceOptions,
} from "../contracts/types";
import { sample } from "./sample";

function shape(n: number, m: number) {
  if (n > limits.rows + 1 || m > limits.cols || (n - 1) * m > limits.cells)
    fail(
      "Use at most 50,000 rows, 200 columns and one million cells. No partial file was opened.",
    );
}
export function decode(bytes: Uint8Array, requested = "auto") {
  const bom =
    bytes[0] === 255 && bytes[1] === 254
      ? "utf-16le"
      : bytes[0] === 254 && bytes[1] === 255
        ? "utf-16be"
        : "utf-8";
  const encoding = requested === "auto" ? bom : requested;
  let text = "";
  try {
    text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    fail(
      "This CSV contains unreadable characters. Choose a different encoding and retry.",
    );
  }
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text))
    fail(
      "Unrecognized characters in this CSV. Check the encoding or use a plain CSV export.",
    );
  return { text, encoding };
}
export function parseCSV(text: string, delimiter = "auto") {
  const data: string[][] = [];
  let size = 0;
  // Reject pathological records before the parser expands a delimiter flood.
  let quoted = false,
    n = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '"') quoted = !quoted;
    if (!quoted && /\r|\n/.test(text[i])) n = 0;
    if (!quoted && ",;\t|".includes(text[i]) && ++n > 10000)
      fail("This record has too many fields.");
  }
  const withoutFinalNewline = text.replace(/(?:\r\n|\n|\r)$/, "");
  let detected = "";
  const parsed = Papa.parse<string[]>(withoutFinalNewline, {
    header: false,
    dynamicTyping: false,
    skipEmptyLines: false,
    delimiter: delimiter === "auto" ? "" : delimiter,
    delimitersToGuess: [",", ";", "\t", "|"],
    step: (r, p) => {
      detected = r.meta.delimiter;
      const error = r.errors.find((e) => e.code !== "UndetectableDelimiter");
      if (error) {
        p.abort();
        fail(
          "Broken quoting near record " +
            (data.length + 1) +
            ". Check the delimiter and quotes.",
        );
      }
      size = Math.max(size, r.data.length);
      shape(data.length + 1, size);
      data.push(r.data);
    },
  });
  return {
    data,
    delimiter:
      detected ||
      parsed.meta?.delimiter ||
      Papa.parse(text, {
        preview: 2,
        delimiter: delimiter === "auto" ? "" : delimiter,
        delimitersToGuess: [",", ";", "\t", "|"],
      }).meta.delimiter,
  };
}
export async function preflight(bytes: Uint8Array) {
  const archive = new ZipReader(new Uint8ArrayReader(bytes), {
    useWebWorkers: false,
    useCompressionStream: true,
  });
  let declared = 0,
    actual = 0;
  const seen = new Set<string>();
  try {
    for await (const entry of archive.getEntriesGenerator()) {
      const name = entry.filename.toLowerCase();
      if (
        seen.has(name) ||
        seen.size >= limits.entries ||
        entry.encrypted ||
        /vbaproject|macrosheets/.test(name)
      )
        fail(
          "Use an unencrypted workbook without macros or duplicate entries.",
        );
      seen.add(name);
      if (entry.directory) continue;
      declared += entry.uncompressedSize;
      if (declared > limits.expanded)
        fail("The expanded workbook exceeds 48 MB. Export one sheet as a CSV.");
      let size = 0;
      const sheet = /^xl\/worksheets\/[^/]+\.xml$/.test(name),
        parts: Uint8Array[] = [];
      await entry.getData(
        new WritableStream<Uint8Array>({
          write(chunk) {
            actual += chunk.byteLength;
            size += chunk.byteLength;
            if (actual > limits.expanded || size > entry.uncompressedSize)
              fail("The workbook exceeds the safe expansion limit.");
            if (sheet) parts.push(chunk.slice());
          },
        }),
        { checkSignature: true, checkOverlappingEntry: true },
      );
      if (size !== entry.uncompressedSize)
        fail("This workbook has an incomplete entry.");
      if (sheet) {
        const decoder = new TextDecoder();
        const text =
          parts
            .map((chunk) => decoder.decode(chunk, { stream: true }))
            .join("") + decoder.decode();
        for (const m of text.matchAll(
          /<(?:\w+:)?(?:c|dimension)\s[^>]*?\b(?:r|ref)="(?:[A-Z]+\d+:)?([A-Z]+)(\d+)"/g,
        )) {
          const col = m[1]
            .split("")
            .reduce((v, c) => v * 26 + c.charCodeAt(0) - 64, 0);
          shape(+m[2], col);
        }
      }
    }
    if (!seen.has("xl/workbook.xml"))
      fail("This file is not an XLSX workbook.");
  } catch (e) {
    if (e instanceof InputError) throw e;
    fail(
      "Unable to verify this workbook. Use an unencrypted XLSX file or export the sheet as CSV.",
    );
  } finally {
    await archive.close();
  }
}
function excelRows(
  bytes: Uint8Array,
  options: SourceOptions,
  typed: Table["typed"],
  annotations: Table["annotations"],
) {
  const names = XLSX.read(bytes, {
    type: "array",
    bookSheets: true,
  }).SheetNames;
  const name = names[options.sheet];
  if (!Number.isInteger(options.sheet) || !name)
    fail("Choose an existing worksheet.");
  const workbook = XLSX.read(bytes, {
    type: "array",
    sheets: options.sheet,
    cellFormula: true,
    cellNF: true,
    sheetStubs: true,
    cellHTML: false,
    cellText: true,
    nodim: true,
  });
  const sheet = workbook.Sheets[name];
  if (!sheet?.["!ref"])
    fail("This worksheet is empty. Choose a different worksheet.");
  if (sheet["!merges"]?.length)
    fail(
      "This sheet contains merged cells. Unmerge them or choose another worksheet.",
    );
  const range = XLSX.utils.decode_range(sheet["!ref"]);
  shape(range.e.r + 1, range.e.c + 1);
  const date1904 = Boolean(workbook.Workbook?.WBProps?.date1904);
  const data = Array.from({ length: range.e.r + 1 }, () =>
    Array<string>(range.e.c + 1).fill(""),
  );
  let formulaCount = 0,
    formatted = 0,
    characters = 0;
  for (const pos of Object.keys(sheet)) {
    if (pos[0] === "!") continue;
    const cell = sheet[pos] as XLSX.CellObject;
    const { r, c } = XLSX.utils.decode_cell(pos);
    if (r < options.header - 1) continue;
    if (cell.f || cell.F) {
      if (cell.v == null || cell.t === "e")
        fail(
          "Formula " +
            pos +
            " has no usable saved result. Recalculate and save the workbook before opening it.",
        );
      formulaCount++;
      annotations.set(r + 1 + ":" + c, "Saved formula result");
    }
    if (cell.t === "e")
      fail("Excel error in " + pos + ". Correct it before importing.");
    if (cell.v == null || cell.t === "z") continue;
    let value = String(cell.v);
    if (typeof cell.v === "number" || typeof cell.v === "boolean") {
      const raw: ExcelValue = { value: cell.v };
      const fmt = String(cell.z || "General");
      if (typeof cell.v === "number" && XLSX.SSF.is_date(fmt)) {
        const d = XLSX.SSF.parse_date_code(cell.v, { date1904 });
        if (
          !d ||
          !Number.isInteger(cell.v) ||
          (!date1904 && cell.v <= 0) ||
          (!date1904 && cell.v === 60) ||
          /[hs]/i.test(fmt)
        ) {
          raw.warning =
            "Excel time or ambiguous serial. Review before changing it.";
          value = cell.w || value;
          raw.format = fmt;
        } else {
          raw.calendar = true;
          value = [
            String(d.y).padStart(4, "0"),
            String(d.m).padStart(2, "0"),
            String(d.d).padStart(2, "0"),
          ].join("-");
        }
      } else if (
        cell.t === "n" &&
        fmt !== "General" &&
        cell.w !== undefined &&
        cell.w !== value
      ) {
        if (/^0+$/.test(fmt)) value = cell.w;
        const key = r + 1 + ":" + c;
        annotations.set(
          key,
          [annotations.get(key), "Stored " + cell.v + " · Displayed " + cell.w]
            .filter(Boolean)
            .join(" · "),
        );
        raw.format = fmt;
        formatted++;
      }
      typed.set(r + 1 + ":" + c, raw);
    }
    if ((characters += value.length) > limits.characters)
      fail("This workbook contains too much text. Export a smaller selection.");
    data[r][c] = value;
  }
  return { names, data, formulaCount, formatted };
}
export async function open(
  file: Pick<File, "name" | "arrayBuffer" | "size"> | undefined,
  opt: SourceOptions,
): Promise<Table> {
  const options = { ...opt };
  if (file && (!file.size || file.size > limits.bytes))
    fail("Use a nonempty file up to 10 MB.");
  if (!Number.isInteger(opt.header) || opt.header < 1)
    fail("Choose a valid header row.");
  let sheets = ["Registrations"],
    encoding = "",
    delimiter = "",
    formulaCount = 0,
    needsConfirmation = false;
  const notes: string[] = [],
    typed: Table["typed"] = new Map(),
    annotations = new Map<string, string>();
  let data: string[][];
  if (!file) data = sample();
  else if (/\.csv$/i.test(file.name)) {
    sheets = ["CSV"];
    const decoded = decode(
      new Uint8Array(await file.arrayBuffer()),
      opt.encoding,
    );
    encoding = decoded.encoding;
    const parsed = parseCSV(decoded.text, opt.delimiter);
    data = parsed.data;
    delimiter = parsed.delimiter;
    if (/�|Ã[\u0080-\u00bf]|Â[\u0080-\u00bf]|â€/.test(decoded.text)) {
      notes.push(
        "Possible encoding mismatch. Check names and symbols before continuing.",
      );
      needsConfirmation = true;
    }
    const width = data[opt.header - 1]?.length;
    if (width === 1) {
      notes.push("Only one column detected. Confirm the delimiter.");
      needsConfirmation = true;
    }
    if (
      data
        .slice(opt.header)
        .some((r) => r.length !== width && !(r.length === 1 && !r[0]))
    )
      fail(
        "Uneven column counts. Check the header row, separator or quoted fields.",
      );
  } else if (/\.xlsx$/i.test(file.name)) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    await preflight(bytes);
    const parsed = excelRows(bytes, opt, typed, annotations);
    data = parsed.data;
    sheets = parsed.names;
    formulaCount = parsed.formulaCount;
    if (parsed.formatted)
      notes.push(
        "Check formatted numbers and codes. Number columns keep their numeric values. ID columns export as text.",
      );
    if (formulaCount) {
      needsConfirmation = true;
      notes.push(
        "This sheet contains " +
          formulaCount +
          " formula cells. Saved values can be stale. The copy will contain values only.",
      );
    }
    notes.push(
      "The copy contains this table only, including hidden rows. Other sheets, formulas, links and styling are excluded.",
    );
  } else
    fail(
      "Choose a CSV or XLSX file. Legacy XLS and macro-enabled workbooks are unsupported.",
    );
  if (data.length <= opt.header)
    fail("Choose a header with at least one data row below it.");
  const cols = data[opt.header - 1];
  if (!cols.some((c) => c.trim()))
    fail("The header row is empty. Choose the row with column names.");
  if (new Set(cols).size !== cols.length || cols.some((c) => !c.trim()))
    notes.push(
      "Repeated or blank column names are shown with their positions. The original headers are preserved.",
    );
  if (opt.header > 1)
    notes.push("Rows above the heading are excluded from the copy.");
  const rows = data.slice(opt.header).map((values, i) => {
    if (values.length === 1 && values[0] === "" && cols.length > 1)
      values = Array(cols.length).fill("");
    if (values.length !== cols.length)
      fail("The data does not match the selected header.");
    return { id: i + opt.header + 1, values };
  });
  if (
    [cols, ...rows.map((r) => r.values)].some((row) =>
      row.some((v) => v.length > limits.field),
    )
  )
    fail("A field exceeds Excel’s 32,767 character limit.");
  return {
    annotations,
    typed,
    rows,
    meta: {
      name: file?.name || "Event registrations.xlsx",
      sheets,
      options,
      cols,
      count: rows.length,
      notes,
      encoding,
      delimiter,
      formulaCount,
      sample: !file,
      needsConfirmation,
    },
  };
}
