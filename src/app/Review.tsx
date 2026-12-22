import { useState, type CSSProperties } from "react";
import {
  type Command,
  type Snapshot,
  type Finding,
  type Filter,
  type Reply,
  labels,
  rules,
  limits,
} from "../contracts/types";
import {
  B,
  Grid,
  Value,
  Notice,
  Title,
  Pager,
  Dialog,
  Toggle,
  Icon,
  colName,
  many,
} from "../ui/widgets";
import styles from "./Shell.module.css";

export function Review({
  s,
  send,
  detail,
  clear,
  scoreHelp,
}: {
  s: Snapshot;
  send: (cmd: Command) => void;
  detail?: Reply;
  clear: () => void;
  scoreHelp: () => void;
}) {
  const [editor, edit] = useState<Finding>(),
    [restore, setRestore] = useState(false);
  const [fmt, setFmt] = useState<"csv" | "xlsx">("xlsx"),
    [hide, setHide] = useState(true);
  const [pair, selectPair] = useState<Finding>();
  const m = s.meta,
    c = s.current!,
    orig = s.original!,
    at = s.at;
  const go = (screen: 2 | 3 | 4, filter: Filter = "all", page = 0) =>
    send({ op: "navigate", at: { screen, filter, page } });
  const pager = (
    <Pager
      n={s.shown}
      page={at.page}
      size={limits.page}
      set={(p) => go(at.screen as 2 | 3 | 4, at.filter, p)}
    />
  );
  const preview = c.safe > 0 && (
    <B ico="spark" onClick={() => send({ op: "preview", page: 0 })}>
      Preview {many(c.safe, "safe fix")}
    </B>
  );
  const info = (
    <B ico="info" className="txt" onClick={scoreHelp}>
      How it’s scored
    </B>
  );
  const undo = (
    <B
      ico="undo"
      className={at.screen === 4 ? "link" : "btn"}
      disabled={!s.undo}
      onClick={() => send({ op: "undo" })}
    >
      {at.screen === 4 ? "Undo last action" : "Undo"}
    </B>
  );
  const actions = (
    <B className="btn main" onClick={() => go(4)}>
      View results
    </B>
  );
  const stats: [string, number, string][] = [
    ["Passed", c.passed, "#1aa973"],
    ["Safe fixes only", c.affected - c.manualRows, "#8bc6bf"],
    ["Needs review", c.manualRows, "#f3bb48"],
  ];
  const filters: [Filter, string, number][] = [
    ["all", "All issues", c.total],
    ["safe", "Safe fixes", c.safe],
    ["review", "Needs review", c.review],
    ["skipped", "Skipped", c.skipped],
  ];
  const field = (x: Finding) => colName(m, x.col);
  const diff = (c.score ?? 0) - (orig.score ?? 0);
  function commit(x: Finding) {
    send({ op: "apply", id: x.id });
  }
  return (
    <>
      {at.screen === 2 && (
        <>
          <Title
            h="Data quality"
            description={many(c.total, "issue") + " in " + m.name}
          >
            {c.total ? (
              <B className="btn main" ico="edits" onClick={() => go(3)}>
                Review issues
              </B>
            ) : (
              actions
            )}
          </Title>
          <div className="stack">
            <div className="summary">
              <section className="box score">
                <div
                  className="ring"
                  style={{ "--p": c.score } as CSSProperties}
                >
                  <span>
                    {c.score ?? "—"}
                    <small>out of 100</small>
                  </span>
                </div>
                <div>
                  <h2>Quality score</h2>
                  <p>
                    {c.passed} of {c.rows} rows pass all selected checks.
                  </p>
                  {info}
                </div>
              </section>
              <section className="box pad">
                <h2>Row breakdown</h2>
                <p>
                  {many(c.affected, "row")}{" "}
                  {c.affected === 1 ? "needs" : "need"} attention
                </p>
                <div className="chart">
                  {stats.map(([k, n, color]) =>
                    n ? (
                      <span key={k} style={{ flex: n, background: color }} />
                    ) : null,
                  )}
                </div>
                <div className="legend">
                  {stats.map(([k, n, color]) => (
                    <div key={k}>
                      <i className="sw" style={{ background: color }} />
                      {k} <b>{n}</b>
                    </div>
                  ))}
                </div>
              </section>
            </div>
            {c.incompleteKeys > 0 && (
              <Notice warn>
                {many(c.incompleteKeys, "row")} excluded from duplicate matching
                because a key is empty. Required blanks count separately.
              </Notice>
            )}
            {c.optionalBlanks > 0 && (
              <p>
                {many(c.optionalBlanks, "optional blank")} excluded from the
                score.
              </p>
            )}
            {c.total ? (
              <section className="box">
                <div className="cap flex">
                  <div>
                    <h2>Issues found</h2>
                    <p>One row can have more than one issue.</p>
                  </div>
                  {preview}
                </div>
                <Grid
                  heads={["Check", "Count", "Action needed", ""]}
                  className="cards"
                >
                  {rules
                    .filter((k) => c.byRule[k].n)
                    .map((k) => {
                      const { n, safe } = c.byRule[k];
                      return (
                        <tr key={k}>
                          <td>
                            <div className="row">
                              <Icon name={k} />
                              <strong>{labels[k]}</strong>
                            </div>
                          </td>
                          <td>{many(n, "issue")}</td>
                          <td>
                            <span
                              className={"tag " + (safe === n ? "" : "warn")}
                            >
                              {safe === n
                                ? "Safe to fix"
                                : safe
                                  ? "Mixed"
                                  : "Needs review"}
                            </span>
                          </td>
                          <td>
                            <B
                              aria-label={"Review " + labels[k]}
                              className="txt"
                              onClick={() => go(3, k)}
                            >
                              Review
                            </B>
                          </td>
                        </tr>
                      );
                    })}
                </Grid>
              </section>
            ) : (
              <Notice>
                All selected checks passed. You can download a copy now.
              </Notice>
            )}
          </div>
        </>
      )}
      {at.screen === 3 && (
        <>
          <Title
            h="Review changes"
            description={
              many(c.total, "issue") + " remaining · Score " + c.score + "/100"
            }
          >
            <div className="actions">
              {undo}
              {actions}
            </div>
          </Title>
          <div className="stack">
            {c.total > 0 && (
              <div className="flex mobile">
                <div className="tabs">
                  {filters.map(([k, label, n]) => (
                    <B
                      key={k}
                      className={"tab " + (at.filter === k ? "active" : "")}
                      aria-pressed={at.filter === k}
                      onClick={() => go(3, k)}
                    >
                      {label} {n}
                    </B>
                  ))}
                </div>
                {preview}
              </div>
            )}
            {s.issues.length ? (
              <div className="box">
                <div className="cap flex">
                  <div>
                    <h2>
                      {typeof at.filter === "number"
                        ? "Issues in row " + at.filter
                        : at.filter in labels
                          ? labels[at.filter as keyof typeof labels]
                          : "Before and after"}
                    </h2>
                    <p>Dots at the edges of values show extra spaces.</p>
                  </div>
                  {(typeof at.filter === "number" || at.filter in labels) && (
                    <B className="txt" onClick={() => go(3)}>
                      Show all
                    </B>
                  )}
                </div>
                <Grid
                  heads={[
                    "Source",
                    "Issue",
                    "Original",
                    "Suggested",
                    "Decision",
                  ]}
                  className="review cards"
                >
                  {s.issues.map((x) => (
                    <tr key={x.id}>
                      <td>
                        <B
                          className="txt"
                          aria-label={"Show issues in row " + x.row}
                          onClick={() => go(3, x.row)}
                        >
                          Row {x.row}
                        </B>
                        <small>{field(x)}</small>
                      </td>
                      <td>
                        <b>{labels[x.rule]}</b>
                        <small>{x.why}</small>
                      </td>
                      <td data-label="Original">
                        <Value value={x.old} />
                      </td>
                      <td data-label="Suggested">
                        {x.proposed !== undefined ? (
                          <Value value={x.proposed} after />
                        ) : (
                          <span className="tag warn">
                            {x.rule === "copy" ? "Compare rows" : "Check value"}
                          </span>
                        )}
                      </td>
                      <td>
                        <div className="row">
                          <B
                            className="link"
                            onClick={() => send({ op: "skip", id: x.id })}
                          >
                            {x.skipped ? "Unskip" : "Skip"}
                          </B>
                          {x.rule === "copy" ? (
                            <B
                              className="btn tiny"
                              onClick={() => {
                                selectPair(x);
                                send({ op: "compare", id: x.id, page: 0 });
                              }}
                            >
                              Compare
                            </B>
                          ) : x.safe ? (
                            <B className="btn tiny" onClick={() => commit(x)}>
                              Apply
                            </B>
                          ) : (
                            <B className="btn tiny" onClick={() => edit(x)}>
                              {x.proposed ? "Review" : "Edit"}
                            </B>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </Grid>
                {pager}
              </div>
            ) : c.total ? (
              <section className="box pad">
                No remaining issues in this view.{" "}
                <B className="txt" onClick={() => go(3)}>
                  Show all
                </B>
              </section>
            ) : (
              <Notice>
                All issues resolved. View results to save a new copy.
              </Notice>
            )}
            <div className="flex mobile">
              <B className="txt" onClick={() => go(2)}>
                Quality dashboard
              </B>
              <B
                className="link"
                ico="undo"
                disabled={!s.undo}
                onClick={() => setRestore(true)}
              >
                Restore original
              </B>
            </div>
          </div>
        </>
      )}
      {at.screen === 4 && (
        <>
          <Title
            h="Your results"
            description={m.name + " · " + many(c.rows, "row") + " in this copy"}
          >
            <B ico="edits" onClick={() => go(3)}>
              {c.total ? "Review remaining issues" : "Back to workspace"}
            </B>
          </Title>
          <div className="summary">
            <section className="box pad">
              <div className="flex">
                <h2>Quality score</h2>
                <span className={"tag " + (diff < 0 ? "warn" : "")}>
                  {diff > 0 ? "+" : ""}
                  {many(diff, "point")}
                </span>
              </div>
              <div className="gap flex">
                <span>Original · {orig.rows} rows</span>
                <b>{orig.score}/100</b>
              </div>
              <div className="bar old">
                <div style={{ width: orig.score + "%" }} />
              </div>
              <div className="flex">
                <span>Current copy · {c.rows} rows</span>
                <b>{c.score}/100</b>
              </div>
              <div className="bar">
                <div style={{ width: c.score + "%" }} />
              </div>
              <Notice warn={!!c.total}>
                {many(s.changed, "change")} applied.{" "}
                {c.total
                  ? many(c.total, "issue") +
                    " still flagged, including any you skipped."
                  : "All selected checks passed."}
              </Notice>
              <div className="gap">{info}</div>
            </section>
            <section className="box pad downloads">
              <h2>Save your work</h2>
              <p>
                Only the selected table is included. Other sheets, formulas and
                styling are excluded.
              </p>
              <div className="row">
                <select
                  aria-label="Download format"
                  value={fmt}
                  onChange={(e) => setFmt(e.target.value as "csv" | "xlsx")}
                >
                  <option value="xlsx">XLSX</option>
                  <option value="csv">CSV</option>
                </select>
                <B
                  className="btn main"
                  ico="download"
                  onClick={() =>
                    send({ op: "export", format: fmt, redact: hide })
                  }
                >
                  Download copy
                </B>
              </div>
              {fmt === "csv" && (
                <p className="small">
                  Choose XLSX to keep leading zeros when opening in Excel.
                </p>
              )}
              <B
                ico="doc"
                onClick={() =>
                  send({ op: "export", format: "report", redact: hide })
                }
              >
                Download quality report (.xlsx)
              </B>
              <Toggle checked={hide} set={setHide}>
                Hide cell values and names in the report
              </Toggle>
              {!hide && (
                <p className="small">
                  Review the report before sharing. It includes original values
                  and source names.
                </p>
              )}
            </section>
          </div>
          <section className="box gap">
            <div className="flex cap">
              <h2>Change history</h2>
              {undo}
            </div>
            {s.history.length ? (
              <>
                <Grid heads={["Source", "Action", "Original", "Saved value"]}>
                  {s.history.map((x, i) => (
                    <tr key={i}>
                      <td>
                        Row {x.row} · {colName(m, x.col)}
                      </td>
                      <td>{x.removed ? "Removed" : x.reason}</td>
                      <td>
                        <Value value={x.before} />
                      </td>
                      <td>
                        <Value value={x.after} after />
                      </td>
                    </tr>
                  ))}
                </Grid>
                {pager}
              </>
            ) : (
              <p className="cap">
                No edits applied. Your copy contains the original values.
              </p>
            )}
          </section>
        </>
      )}
      {detail && "list" in detail && (
        <Dialog title="Preview safe fixes" close={clear}>
          <p>
            These {many(detail.total, "change")} cover the whole file. You can
            undo them together.
          </p>
          <Grid heads={["Source", "Original", "Suggested"]}>
            {detail.list.map((x) => (
              <tr key={x.id}>
                <td>
                  Row {x.row} · {field(x)}
                </td>
                <td>
                  <Value value={x.old} />
                </td>
                <td>
                  <Value value={x.proposed!} after />
                </td>
              </tr>
            ))}
          </Grid>
          <Pager
            page={detail.page}
            n={detail.total}
            size={limits.page}
            set={(page) => send({ op: "preview", page })}
          />
          <div className="actions">
            <B onClick={clear}>Cancel</B>
            <B
              className="btn main"
              ico="spark"
              onClick={() => send({ op: "batch" })}
            >
              Apply {many(detail.total, "safe fix")}
            </B>
          </div>
        </Dialog>
      )}
      {detail && "matches" in detail && pair && (
        <Dialog title="Compare duplicate rows" close={clear}>
          <p>
            Check the full records. Only remove row {pair.row} if it is
            redundant.
          </p>
          <Grid heads={["Field", ...detail.matches.map((r) => "Row " + r.id)]}>
            {m.cols.map((_, i) => (
              <tr key={i}>
                <th>{colName(m, i)}</th>
                {detail.matches.map((r) => (
                  <td key={r.id} className={styles.preserve}>
                    {r.values[i] !==
                    detail.matches.find((y) => y.id === pair.row)!.values[i] ? (
                      <Value value={r.values[i]} />
                    ) : (
                      r.values[i]
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </Grid>
          {detail.total > 5 && (
            <Pager
              size={4}
              page={detail.page}
              n={detail.total - 1}
              set={(page) => send({ op: "compare", id: pair.id, page })}
            />
          )}
          <div className="actions">
            <B onClick={clear}>Keep both</B>
            <B
              className="btn main"
              onClick={() => send({ op: "remove", id: pair.id })}
            >
              Remove row {pair.row}
            </B>
          </div>
        </Dialog>
      )}
      {restore && (
        <Dialog
          title="Restore original values?"
          close={() => setRestore(false)}
        >
          <p>
            This will clear all edits and undo history. Your check settings will
            stay the same.
          </p>
          <div className="actions">
            <B onClick={() => setRestore(false)}>Cancel</B>
            <B
              className="btn main"
              onClick={() => {
                setRestore(false);
                send({ op: "reset" });
              }}
            >
              Restore original
            </B>
          </div>
        </Dialog>
      )}
      {editor && (
        <Dialog title={"Edit row " + editor.row} close={() => edit(undefined)}>
          <p>{editor.why}</p>
          <p className={styles.preserve}>Original · {editor.old || "Empty"}</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const value = String(new FormData(e.currentTarget).get("value"));
              if (value !== editor.old)
                send({ op: "edit", id: editor.id, value });
              edit(undefined);
            }}
          >
            <label className="control">
              {field(editor)}
              <textarea
                name="value"
                maxLength={limits.field}
                defaultValue={editor.proposed ?? editor.old}
              />
            </label>
            <p className="small">RowTonic will check the new value again.</p>
            <div className="actions">
              <B type="button" onClick={() => edit(undefined)}>
                Cancel
              </B>
              <B type="submit" className="btn main">
                Save change
              </B>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
