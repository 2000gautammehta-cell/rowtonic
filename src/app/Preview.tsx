import { useState } from "react";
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
  Button,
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
declare const __PHONE_REGIONS__: string[];
const display = new Intl.DisplayNames(["en"], { type: "region" });
const countries = __PHONE_REGIONS__
  .map((code) => [code, display.of(code) || code])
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
  apply: (sourceOptions: SourceOptions) => void;
}) {
  const [sourceOptions, setSourceOptions] = useState(opt);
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
            value={sourceOptions.encoding}
            onChange={(encoding) =>
              setSourceOptions({ ...sourceOptions, encoding })
            }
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
            value={sourceOptions.delimiter}
            onChange={(delimiter) =>
              setSourceOptions({ ...sourceOptions, delimiter })
            }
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
          value={String(sourceOptions.sheet)}
          onChange={(v) => setSourceOptions({ ...sourceOptions, sheet: +v })}
          options={meta.sheets.map((sheetName, i) => [String(i), sheetName])}
        />
      ) : (
        <label className="control">
          Worksheet number
          <input
            type="number"
            min={1}
            value={sourceOptions.sheet + 1 || ""}
            onChange={(e) =>
              setSourceOptions({ ...sourceOptions, sheet: +e.target.value - 1 })
            }
          />
        </label>
      )}
      <label className="control">
        Header row
        <input
          type="number"
          min={1}
          value={sourceOptions.header || ""}
          onChange={(e) =>
            setSourceOptions({ ...sourceOptions, header: +e.target.value })
          }
        />
      </label>
      <div className="actions">
        <Button className="btn main" onClick={() => apply(sourceOptions)}>
          Reload preview
        </Button>
      </div>
    </>
  );
}
export function Preview({
  snapshot,
  send,
  reopen,
}: {
  snapshot: Snapshot;
  send: (cmd: Command) => void;
  reopen: (options: SourceOptions) => void;
}) {
  const meta = snapshot.meta,
    [settings, setSettings] = useState(snapshot.settings),
    [options, setOptions] = useState(""),
    [confirmed, setConfirmed] = useState(false);
  const change = (next: Partial<Settings>) =>
    setSettings({ ...settings, ...next });
  const check = (
    <Button
      className="btn main"
      ico="scan"
      disabled={meta.needsConfirmation && !confirmed}
      onClick={() => send({ op: "scan", settings })}
    >
      Check data
    </Button>
  );
  const setType = (i: number, t: Kind) => {
    const a = settings.types.slice(),
      trim = settings.trim.slice();
    a[i] = t;
    trim[i] = ["Text", "Name", "Email"].includes(t);
    change({ types: a, trim });
  };
  const required = options === "Required fields",
    key = options === "Match duplicates by";
  const badge = meta.encoding
    ? meta.encoding.toUpperCase() +
      " · " +
      ({ ",": "Comma", ";": "Semicolon", "\t": "Tab", "|": "Vertical bar" }[
        meta.delimiter
      ] || meta.delimiter)
    : meta.sheets[meta.options.sheet];
  return (
    <>
      <Title
        h="Preview your file"
        description={
          meta.name +
          " · " +
          many(meta.count, "row") +
          " · " +
          many(meta.cols.length, "column")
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
              {!meta.sample && (
                <Button
                  className="btn tiny"
                  ico="edits"
                  onClick={() => setOptions("File settings")}
                >
                  File settings
                </Button>
              )}
            </div>
            <div className="sourcebar">
              {badge} · Header row {meta.options.header}
            </div>
            <Grid
              className="preview"
              heads={[
                "Row",
                ...meta.cols.map((_, i) => (
                  <>
                    {colName(meta, i)}
                    <select
                      aria-label={colName(meta, i) + " type"}
                      value={settings.types[i]}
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
              {snapshot.data.map((r) => (
                <tr key={r.id}>
                  <td>{r.id}</td>
                  {r.values.map((v, i) => (
                    <td key={i}>
                      {v.trim() ? v : <span className="tag warn">Empty</span>}
                      {snapshot.notes[r.id + ":" + i] && (
                        <small>{snapshot.notes[r.id + ":" + i]}</small>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </Grid>
            <Pager
              n={meta.count}
              page={snapshot.view.page}
              size={limits.page}
              onChange={(page) =>
                send({ op: "navigate", view: { ...snapshot.view, page } })
              }
            />
          </section>
          <Notice>
            IDs stay as text so codes like 00042 keep their zeros. Scroll the
            table to check more columns.
          </Notice>
          {meta.notes.map((n) => (
            <Notice key={n} warn>
              {n}
            </Notice>
          ))}
        </div>
        <div className="box pad">
          <h2>Import settings</h2>
          <div className="control">
            Match duplicates by
            <Button
              className="btn tiny wide"
              onClick={() => setOptions("Match duplicates by")}
            >
              {settings.keys.length === 0
                ? "Entire row"
                : settings.keys.length === 1
                  ? colName(meta, settings.keys[0])
                  : many(settings.keys.length, "column")}
            </Button>
          </div>
          {settings.types.includes("Date") && (
            <>
              <Field
                label="Dates in this file"
                value={settings.order}
                options={[
                  ["auto", "Ask if unclear"],
                  ["dmy", "Day / month / year"],
                  ["mdy", "Month / day / year"],
                ]}
                onChange={(v) => change({ order: v as Settings["order"] })}
              />
              <Field
                label="Preferred date format"
                value={settings.output}
                options={[
                  ["iso", "YYYY-MM-DD"],
                  ["dmy", "DD/MM/YYYY"],
                  ["mdy", "MM/DD/YYYY"],
                ]}
                onChange={(v) => change({ output: v as Settings["output"] })}
              />
            </>
          )}
          {settings.types.includes("Phone") && (
            <Field
              label="Phone country or region"
              options={[["", "International numbers only"], ...countries]}
              value={settings.country}
              onChange={(country) => change({ country })}
            />
          )}
          <div className="control">
            Required fields
            <Button
              className="btn tiny wide"
              onClick={() => setOptions("Required fields")}
            >
              {settings.required.filter(Boolean).length} selected
            </Button>
          </div>
          <h3 className="gap">What to check</h3>
          {rules.map((k) => (
            <Toggle
              key={k}
              checked={settings.enabled[k]}
              onChange={(v) =>
                change({ enabled: { ...settings.enabled, [k]: v } })
              }
            >
              {labels[k]}
            </Toggle>
          ))}
          {settings.enabled.space && (
            <Button
              className="txt gap"
              onClick={() => setOptions("Trim spaces in")}
            >
              Choose text columns
            </Button>
          )}
          {meta.needsConfirmation && (
            <Toggle checked={confirmed} onChange={setConfirmed}>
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
              opt={meta.options}
              meta={meta}
              filename={meta.name}
              apply={(sourceOptions) => {
                setOptions("");
                reopen(sourceOptions);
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
              {meta.cols.map((_, i) =>
                !key &&
                !required &&
                !["Text", "Email", "Name"].includes(
                  settings.types[i],
                ) ? null : (
                  <Toggle
                    key={i}
                    checked={
                      key
                        ? settings.keys.includes(i)
                        : (required ? settings.required : settings.trim)[i]
                    }
                    onChange={(v) => {
                      if (key)
                        change({
                          keys: v
                            ? [...settings.keys, i]
                            : settings.keys.filter((x) => x !== i),
                        });
                      else {
                        const prop = required ? "required" : "trim";
                        change({
                          [prop]: settings[prop].map((old, j) =>
                            j === i ? v : old,
                          ),
                        });
                      }
                    }}
                  >
                    {colName(meta, i)}
                  </Toggle>
                ),
              )}
              <div className="actions">
                <Button className="btn main" onClick={() => setOptions("")}>
                  Done
                </Button>
              </div>
            </>
          )}
        </Dialog>
      )}
    </>
  );
}
