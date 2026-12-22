import { useState } from "react";
import { getCountries } from "libphonenumber-js/min";
import {
  labels,
  types,
  rules,
  limits,
  type Snapshot,
  type SourceOptions,
  type Settings,
  type Command,
  type Meta,
  type Kind,
} from "../contracts/types";
import {
  B,
  Title,
  Grid,
  Notice,
  Pager,
  Toggle,
  Field,
  Dialog,
  many,
  colName,
} from "../ui/widgets";
const display = new Intl.DisplayNames(["en"], { type: "region" });
const countries = getCountries()
  .map((c) => [c, display.of(c) || c])
  .sort((a, b) => a[1].localeCompare(b[1]));
export function ImportOptions({
  opt,
  meta,
  filename,
  apply,
}: {
  opt: SourceOptions;
  meta?: Meta;
  filename: string;
  apply: (o: SourceOptions) => void;
}) {
  const [o, set] = useState(opt);
  const csv = /\.csv$/i.test(filename);
  return (
    <>
      <p>
        Reopen the selected file using these settings. Column choices will
        reset.
      </p>
      {csv ? (
        <>
          <Field
            label="Text encoding"
            value={o.encoding}
            set={(encoding) => set({ ...o, encoding })}
            options={[
              ["auto", "Detect automatically"],
              ["utf-8", "UTF-8"],
              ["windows-1252", "Windows-1252"],
              ["utf-16le", "UTF-16 LE"],
              ["utf-16be", "UTF-16 BE"],
              ["shift_jis", "Japanese (Shift JIS)"],
              ["gb18030", "Chinese (GB18030)"],
            ]}
          />
          <Field
            label="Separator"
            value={o.delimiter}
            set={(delimiter) => set({ ...o, delimiter })}
            options={[
              ["auto", "Detect automatically"],
              [",", "Comma"],
              [";", "Semicolon"],
              ["\t", "Tab"],
              ["|", "Vertical bar"],
            ]}
          />
        </>
      ) : meta ? (
        <Field
          label="Worksheet"
          value={String(o.sheet)}
          set={(v) => set({ ...o, sheet: +v })}
          options={meta.sheets.map((s, i) => [String(i), s])}
        />
      ) : (
        <label className="control">
          Worksheet number
          <input
            type="number"
            min={1}
            value={o.sheet + 1 || ""}
            onChange={(e) => set({ ...o, sheet: +e.target.value - 1 })}
          />
        </label>
      )}
      <label className="control">
        Header row
        <input
          type="number"
          min={1}
          value={o.header || ""}
          onChange={(e) => set({ ...o, header: +e.target.value })}
        />
      </label>
      <div className="actions">
        <B className="btn main" onClick={() => apply(o)}>
          Reload preview
        </B>
      </div>
    </>
  );
}
export function Preview({
  s,
  send,
  reopen,
}: {
  s: Snapshot;
  send: (cmd: Command) => void;
  reopen: (options: SourceOptions) => void;
}) {
  const m = s.meta,
    [c, set] = useState(s.settings),
    [options, setOptions] = useState(""),
    [confirmed, confirm] = useState(false);
  const change = (next: Partial<Settings>) => set({ ...c, ...next });
  const check = (
    <B
      className="btn main"
      ico="scan"
      disabled={m.needsConfirmation && !confirmed}
      onClick={() => send({ op: "scan", settings: c })}
    >
      Check data
    </B>
  );
  const setType = (i: number, t: Kind) => {
    const a = c.types.slice(),
      trim = c.trim.slice();
    a[i] = t;
    trim[i] = ["Text", "Name", "Email"].includes(t);
    change({ types: a, trim });
  };
  const required = options === "Required fields",
    key = options === "Match duplicates by";
  const badge = m.encoding
    ? m.encoding.toUpperCase() +
      " · " +
      ({ ",": "Comma", ";": "Semicolon", "\t": "Tab", "|": "Vertical bar" }[
        m.delimiter
      ] || m.delimiter)
    : m.sheets[m.options.sheet];
  return (
    <>
      <Title
        h="Preview your file"
        description={
          m.name +
          " · " +
          many(m.count, "row") +
          " · " +
          many(m.cols.length, "column")
        }
      >
        {check}
      </Title>
      <div className="cols">
        <div className="stack">
          <section className="box">
            <div className="cap flex">
              <div>
                <h2>Column types</h2>
                <p>Check the suggested types before scanning.</p>
              </div>
              {!m.sample && (
                <B
                  className="btn tiny"
                  ico="edits"
                  onClick={() => setOptions("File settings")}
                >
                  File settings
                </B>
              )}
            </div>
            <div className="sourcebar">
              {badge} · Header row {m.options.header}
            </div>
            <Grid
              className="preview"
              heads={[
                "Row",
                ...m.cols.map((_, i) => (
                  <>
                    {colName(m, i)}
                    <select
                      aria-label={colName(m, i) + " type"}
                      value={c.types[i]}
                      onChange={(e) => setType(i, e.target.value as Kind)}
                    >
                      {types.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </>
                )),
              ]}
            >
              {s.data.map((r) => (
                <tr key={r.id}>
                  <td>{r.id}</td>
                  {r.values.map((v, i) => (
                    <td key={i}>
                      {v.trim() ? v : <span className="tag warn">Empty</span>}
                      {s.notes[r.id + ":" + i] && (
                        <small>{s.notes[r.id + ":" + i]}</small>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </Grid>
            <Pager
              n={m.count}
              page={s.at.page}
              size={limits.page}
              set={(page) => send({ op: "navigate", at: { ...s.at, page } })}
            />
          </section>
          <Notice>
            IDs stay as text so codes like 00042 keep their zeros. Scroll the
            table to check more columns.
          </Notice>
          {m.notes.map((n) => (
            <Notice key={n} warn>
              {n}
            </Notice>
          ))}
        </div>
        <div className="box pad">
          <h2>Import settings</h2>
          <div className="control">
            Match duplicates by
            <B
              className="btn tiny wide"
              onClick={() => setOptions("Match duplicates by")}
            >
              {c.keys.length === 0
                ? "Entire row"
                : c.keys.length === 1
                  ? colName(m, c.keys[0])
                  : many(c.keys.length, "column")}
            </B>
          </div>
          {c.types.includes("Date") && (
            <>
              <Field
                label="Dates in this file"
                value={c.order}
                options={[
                  ["auto", "Ask if unclear"],
                  ["dmy", "Day / month / year"],
                  ["mdy", "Month / day / year"],
                ]}
                set={(v) => change({ order: v as Settings["order"] })}
              />
              <Field
                label="Preferred date format"
                value={c.output}
                options={[
                  ["iso", "YYYY-MM-DD"],
                  ["dmy", "DD/MM/YYYY"],
                  ["mdy", "MM/DD/YYYY"],
                ]}
                set={(v) => change({ output: v as Settings["output"] })}
              />
            </>
          )}
          {c.types.includes("Phone") && (
            <Field
              label="Phone country or region"
              options={[["", "International numbers only"], ...countries]}
              value={c.country}
              set={(country) => change({ country })}
            />
          )}
          <div className="control">
            Required fields
            <B
              className="btn tiny wide"
              onClick={() => setOptions("Required fields")}
            >
              {c.required.filter(Boolean).length} selected
            </B>
          </div>
          <h3 className="gap">What to check</h3>
          {rules.map((k) => (
            <Toggle
              key={k}
              checked={c.enabled[k]}
              set={(v) => change({ enabled: { ...c.enabled, [k]: v } })}
            >
              {labels[k]}
            </Toggle>
          ))}
          {c.enabled.space && (
            <B className="txt gap" onClick={() => setOptions("Trim spaces in")}>
              Choose text columns
            </B>
          )}
          {m.needsConfirmation && (
            <Toggle checked={confirmed} set={confirm}>
              I reviewed the warnings and accept a values-only copy.
            </Toggle>
          )}
          <div className="mobileScan">{check}</div>
        </div>
      </div>
      {options && (
        <Dialog title={options} close={() => setOptions("")}>
          {options === "File settings" ? (
            <ImportOptions
              opt={m.options}
              meta={m}
              filename={m.name}
              apply={(o) => {
                setOptions("");
                reopen(o);
              }}
            />
          ) : (
            <>
              <p>
                {key
                  ? "Select one or more fields. Leave all unchecked to compare full rows."
                  : required
                    ? "Flag empty values in these fields."
                    : "Only spaces before or after text are removed. IDs and notes stay protected."}
              </p>
              {m.cols.map((_, i) =>
                !key &&
                !required &&
                !["Text", "Email", "Name"].includes(c.types[i]) ? null : (
                  <Toggle
                    key={i}
                    checked={
                      key
                        ? c.keys.includes(i)
                        : (required ? c.required : c.trim)[i]
                    }
                    set={(v) => {
                      if (key)
                        change({
                          keys: v
                            ? [...c.keys, i]
                            : c.keys.filter((x) => x !== i),
                        });
                      else {
                        const prop = required ? "required" : "trim";
                        change({
                          [prop]: c[prop].map((old, j) => (j === i ? v : old)),
                        });
                      }
                    }}
                  >
                    {colName(m, i)}
                  </Toggle>
                ),
              )}
              <div className="actions">
                <B className="btn main" onClick={() => setOptions("")}>
                  Done
                </B>
              </div>
            </>
          )}
        </Dialog>
      )}
    </>
  );
}
