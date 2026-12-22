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
  Button,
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
  snapshot,
  send,
  detail,
  clear,
  scoreHelp,
}: {
  snapshot: Snapshot;
  send: (cmd: Command) => void;
  detail?: Reply;
  clear: () => void;
  scoreHelp: () => void;
}) {
  const [editor, setEditor] = useState<Finding>(),
    [restore, setRestore] = useState(false);
  const [format, setFormat] = useState<"csv" | "xlsx">("xlsx"),
    [redact, setRedact] = useState(true);
  const [pair, selectPair] = useState<Finding>();
  const meta = snapshot.meta,
    current = snapshot.current!,
    original = snapshot.original!,
    view = snapshot.view;
  const go = (screen: 2 | 3 | 4, filter: Filter = "all", page = 0) =>
    send({ op: "navigate", view: { screen, filter, page } });
  const pager = (
    <Pager
      n={snapshot.shown}
      page={view.page}
      size={limits.page}
      onChange={(p) => go(view.screen as 2 | 3 | 4, view.filter, p)}
    />
  );
  const preview = current.safe > 0 && (
    <Button ico="spark" onClick={() => send({ op: "preview", page: 0 })}>
      Preview {many(current.safe, "safe fix")}
    </Button>
  );
  const info = (
    <Button ico="info" className="txt" onClick={scoreHelp}>
      How it’s scored
    </Button>
  );
  const undo = (
    <Button
      ico="undo"
      className={view.screen === 4 ? "link" : "btn"}
      disabled={!snapshot.undo}
      onClick={() => send({ op: "undo" })}
    >
      {view.screen === 4 ? "Undo last action" : "Undo"}
    </Button>
  );
  const actions = (
    <Button className="btn main" onClick={() => go(4)}>
      View results
    </Button>
  );
  const stats: [string, number, string][] = [
    ["Passed", current.passed, "#1aa973"],
    ["Safe fixes only", current.affected - current.manualRows, "#8bc6bf"],
    ["Needs review", current.manualRows, "#f3bb48"],
  ];
  const filters: [Filter, string, number][] = [
    ["all", "All issues", current.total],
    ["safe", "Safe fixes", current.safe],
    ["review", "Needs review", current.review],
    ["skipped", "Skipped", current.skipped],
  ];
  const field = (x: Finding) => colName(meta, x.col);
  const scoreChange = (current.score ?? 0) - (original.score ?? 0);
  function commit(x: Finding) {
    send({ op: "apply", id: x.id });
  }
  return (
    <>
      {view.screen === 2 && (
        <>
          <Title
            h="Data quality"
            description={many(current.total, "issue") + " in " + meta.name}
          >
            {current.total ? (
              <Button className="btn main" ico="edits" onClick={() => go(3)}>
                Review issues
              </Button>
            ) : (
              actions
            )}
          </Title>
          <div className="stack">
            <div className="summary">
              <section className="box score">
                <div
                  className="ring"
                  style={{ "--p": current.score } as CSSProperties}
                >
                  <span>
                    {current.score ?? "—"}
                    <small>out of 100</small>
                  </span>
                </div>
                <div>
                  <h2>Quality score</h2>
                  <p>
                    {current.passed} of {current.rows} rows pass all selected
                    checks.
                  </p>
                  {info}
                </div>
              </section>
              <section className="box pad">
                <h2>Row breakdown</h2>
                <p>
                  {many(current.affected, "row")}{" "}
                  {current.affected === 1 ? "needs" : "need"} attention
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
            {current.incompleteKeys > 0 && (
              <Notice warn>
                {many(current.incompleteKeys, "row")} excluded from duplicate
                matching because a key is empty. Required blanks count
                separately.
              </Notice>
            )}
            {current.optionalBlanks > 0 && (
              <p>
                {many(current.optionalBlanks, "optional blank")} excluded from
                the score.
              </p>
            )}
            {current.total ? (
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
                    .filter((k) => current.byRule[k].n)
                    .map((k) => {
                      const { n, safe } = current.byRule[k];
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
                            <Button
                              aria-label={"Review " + labels[k]}
                              className="txt"
                              onClick={() => go(3, k)}
                            >
                              Review
                            </Button>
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
      {view.screen === 3 && (
        <>
          <Title
            h="Review changes"
            description={
              many(current.total, "issue") +
              " remaining · Score " +
              current.score +
              "/100"
            }
          >
            <div className="actions">
              {undo}
              {actions}
            </div>
          </Title>
          <div className="stack">
            {current.total > 0 && (
              <div className="flex mobile">
                <div className="tabs">
                  {filters.map(([k, label, n]) => (
                    <Button
                      key={k}
                      className={"tab " + (view.filter === k ? "active" : "")}
                      aria-pressed={view.filter === k}
                      onClick={() => go(3, k)}
                    >
                      {label} {n}
                    </Button>
                  ))}
                </div>
                {preview}
              </div>
            )}
            {snapshot.issues.length ? (
              <div className="box">
                <div className="cap flex">
                  <div>
                    <h2>
                      {typeof view.filter === "number"
                        ? "Issues in row " + view.filter
                        : view.filter in labels
                          ? labels[view.filter as keyof typeof labels]
                          : "Before and after"}
                    </h2>
                    <p>Dots at the edges of values show extra spaces.</p>
                  </div>
                  {(typeof view.filter === "number" ||
                    view.filter in labels) && (
                    <Button className="txt" onClick={() => go(3)}>
                      Show all
                    </Button>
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
                  {snapshot.issues.map((x) => (
                    <tr key={x.id}>
                      <td>
                        <Button
                          className="txt"
                          aria-label={"Show issues in row " + x.row}
                          onClick={() => go(3, x.row)}
                        >
                          Row {x.row}
                        </Button>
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
                          <Button
                            className="link"
                            onClick={() => send({ op: "skip", id: x.id })}
                          >
                            {x.skipped ? "Unskip" : "Skip"}
                          </Button>
                          {x.rule === "copy" ? (
                            <Button
                              className="btn tiny"
                              onClick={() => {
                                selectPair(x);
                                send({ op: "compare", id: x.id, page: 0 });
                              }}
                            >
                              Compare
                            </Button>
                          ) : x.safe ? (
                            <Button
                              className="btn tiny"
                              onClick={() => commit(x)}
                            >
                              Apply
                            </Button>
                          ) : (
                            <Button
                              className="btn tiny"
                              onClick={() => setEditor(x)}
                            >
                              {x.proposed ? "Review" : "Edit"}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </Grid>
                {pager}
              </div>
            ) : current.total ? (
              <section className="box pad">
                No remaining issues in this view.{" "}
                <Button className="txt" onClick={() => go(3)}>
                  Show all
                </Button>
              </section>
            ) : (
              <Notice>
                All issues resolved. View results to save a new copy.
              </Notice>
            )}
            <div className="flex mobile">
              <Button className="txt" onClick={() => go(2)}>
                Quality dashboard
              </Button>
              <Button
                className="link"
                ico="undo"
                disabled={!snapshot.undo}
                onClick={() => setRestore(true)}
              >
                Restore original
              </Button>
            </div>
          </div>
        </>
      )}
      {view.screen === 4 && (
        <>
          <Title
            h="Your results"
            description={
              meta.name + " · " + many(current.rows, "row") + " in this copy"
            }
          >
            <Button ico="edits" onClick={() => go(3)}>
              {current.total ? "Review remaining issues" : "Back to workspace"}
            </Button>
          </Title>
          <div className="summary">
            <section className="box pad">
              <div className="flex">
                <h2>Quality score</h2>
                <span className={"tag " + (scoreChange < 0 ? "warn" : "")}>
                  {scoreChange > 0 ? "+" : ""}
                  {many(scoreChange, "point")}
                </span>
              </div>
              <div className="gap flex">
                <span>Original · {original.rows} rows</span>
                <b>{original.score}/100</b>
              </div>
              <div className="bar old">
                <div style={{ width: original.score + "%" }} />
              </div>
              <div className="flex">
                <span>Current copy · {current.rows} rows</span>
                <b>{current.score}/100</b>
              </div>
              <div className="bar">
                <div style={{ width: current.score + "%" }} />
              </div>
              <Notice warn={!!current.total}>
                {many(snapshot.changed, "change")} applied.{" "}
                {current.total
                  ? many(current.total, "issue") +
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
                  value={format}
                  onChange={(e) => setFormat(e.target.value as "csv" | "xlsx")}
                >
                  <option value="xlsx">XLSX</option>
                  <option value="csv">CSV</option>
                </select>
                <Button
                  className="btn main"
                  ico="download"
                  onClick={() => send({ op: "export", format, redact })}
                >
                  Download copy
                </Button>
              </div>
              {format === "csv" && (
                <p className="small">
                  Choose XLSX to keep leading zeros when opening in Excel.
                </p>
              )}
              <Button
                ico="doc"
                onClick={() => send({ op: "export", format: "report", redact })}
              >
                Download quality report (.xlsx)
              </Button>
              <Toggle checked={redact} onChange={setRedact}>
                Hide cell values and names in the report
              </Toggle>
              {!redact && (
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
            {snapshot.history.length ? (
              <>
                <Grid heads={["Source", "Action", "Original", "Saved value"]}>
                  {snapshot.history.map((x, i) => (
                    <tr key={i}>
                      <td>
                        Row {x.row} · {colName(meta, x.col)}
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
            onChange={(page) => send({ op: "preview", page })}
          />
          <div className="actions">
            <Button onClick={clear}>Cancel</Button>
            <Button
              className="btn main"
              ico="spark"
              onClick={() => send({ op: "batch" })}
            >
              Apply {many(detail.total, "safe fix")}
            </Button>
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
            {meta.cols.map((_, i) => (
              <tr key={i}>
                <th>{colName(meta, i)}</th>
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
              onChange={(page) => send({ op: "compare", id: pair.id, page })}
            />
          )}
          <div className="actions">
            <Button onClick={clear}>Keep both</Button>
            <Button
              className="btn main"
              onClick={() => send({ op: "remove", id: pair.id })}
            >
              Remove row {pair.row}
            </Button>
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
            <Button onClick={() => setRestore(false)}>Cancel</Button>
            <Button
              className="btn main"
              onClick={() => {
                setRestore(false);
                send({ op: "reset" });
              }}
            >
              Restore original
            </Button>
          </div>
        </Dialog>
      )}
      {editor && (
        <Dialog
          title={"Edit row " + editor.row}
          close={() => setEditor(undefined)}
        >
          <p>{editor.why}</p>
          <p className={styles.preserve}>Original · {editor.old || "Empty"}</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const value = String(new FormData(e.currentTarget).get("value"));
              if (value !== editor.old)
                send({ op: "edit", id: editor.id, value });
              setEditor(undefined);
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
              <Button type="button" onClick={() => setEditor(undefined)}>
                Cancel
              </Button>
              <Button type="submit" className="btn main">
                Save change
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
