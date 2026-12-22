import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef } from "react";
import { useSession } from "./app/useSession";
import { Button, Dialog, Icon } from "./ui/widgets";
import { defaults, rules, labels, type ViewState } from "./contracts/types";
import { Preview, ImportOptions } from "./app/Preview";
import { Review } from "./app/Review";
import styles from "./app/Shell.module.css";
const faq = [
  [
    "Which files can I open?",
    "Choose a UTF-8 CSV or XLSX table up to 10 MB, 50,000 data rows, 200 columns and one million cells. A worksheet with a lot of formatting can reach the expansion limit sooner. Other CSV encodings are available in File settings.",
  ],
  [
    "Can I undo a fix?",
    "Yes. Use Undo for a single action or Restore original for all edits. Download your copy before closing the tab.",
  ],
  [
    "How does the quality score work?",
    "It’s the percentage of rows passing every selected check, rounded to a whole number. A row with several problems counts once. All members of a duplicate group fail the uniqueness check. Skipped issues still count.",
  ],
  [
    "Will RowTonic remove duplicates?",
    "Only when you select a specific row and confirm its removal after comparing the records. Safe fixes never delete rows.",
  ],
  [
    "Are formulas supported?",
    "Open a spreadsheet with stored formula results to review a values-only copy. Formulas are never run. Recalculate and save in Excel before importing to update stale results.",
  ],
  [
    "Where does my data go?",
    "RowTonic reads your file in this tab. Starting over or closing the tab clears the session. The app doesn’t upload spreadsheets or log their contents.",
  ],
];
const homeSteps = [
  ["scan", "", "Spot issues", "See which rows need attention and why."],
  [
    "edits",
    "yellow",
    "Review fixes",
    "Compare values side by side and undo any edit.",
  ],
  [
    "download",
    "blue",
    "Save a clean copy",
    "Download your spreadsheet and a quality report.",
  ],
] as const;
const titles = {
  home: "Start over?",
  privacy: "Private by design",
  help: "Frequently asked questions",
  how: "How RowTonic works",
  score: "How the score works",
  settings: "Return to file settings?",
  cancel: "Stop processing?",
};
function App() {
  const {
    state: { ready, snapshot, busy, error, detail, toast },
    send,
    start,
    boot,
    update,
    file,
    lastCommand,
  } = useSession();
  const [overlay, setOverlay] = useState<keyof typeof titles>(),
    [isDragging, setDragging] = useState(false),
    input = useRef<HTMLInputElement>(null);
  const step = snapshot?.view.screen ?? 0;
  function close() {
    setOverlay(undefined);
    update({ detail: undefined, error: "" });
  }
  function cancel() {
    close();
    boot();
  }
  function navigate(i: number) {
    if (step === i) return;
    if (!i) setOverlay("home");
    else if (i === 1 && snapshot?.undo) setOverlay("settings");
    else if (i === 1) send({ op: "settings" });
    else
      send({
        op: "navigate",
        view: { screen: i as ViewState["screen"], page: 0, filter: "all" },
      });
  }
  useEffect(() => {
    document.body.classList.toggle("home", !step);
    window.scrollTo(0, 0);
    document
      .querySelector<HTMLElement>(step ? ".shell h1" : ".hero h1")
      ?.focus({ preventScroll: true });
  }, [step]);
  useEffect(() => {
    function block(e: DragEvent) {
      e.preventDefault();
    }
    window.addEventListener("drop", block);
    window.addEventListener("dragover", block);
    return () => {
      window.removeEventListener("drop", block);
      window.removeEventListener("dragover", block);
    };
  }, []);
  useEffect(() => {
    const leave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    if (snapshot?.changed) window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [snapshot?.changed]);
  const demo = (
    <Button
      disabled={!ready}
      ico="demo"
      onClick={() => {
        close();
        start();
      }}
    >
      Try a sample
    </Button>
  );
  const help = (
    <Button
      className="link"
      ico={step ? "help" : undefined}
      onClick={() => setOverlay("help")}
    >
      {step ? "Help" : "FAQs"}
    </Button>
  );
  function openFile(f?: File) {
    setDragging(false);
    if (f && ready && !busy && !step) start(f);
  }
  return (
    <>
      <header>
        <div className="wrap flex">
          <button
            className="brand"
            aria-label="RowTonic home"
            onClick={() => navigate(0)}
          >
            <img alt="" src="./mark.svg" />
            RowTonic
          </button>
          <nav className="nav">
            {snapshot ? (
              <>
                <span className="file">{snapshot.meta.name}</span>
                {help}
                <Button className="link" onClick={() => setOverlay("home")}>
                  Start over
                </Button>
              </>
            ) : (
              <>
                <Button className="link" onClick={() => setOverlay("how")}>
                  How it works
                </Button>
                {help}
                <Button
                  className="link trust"
                  ico="shield"
                  onClick={() => setOverlay("privacy")}
                >
                  Private by design
                </Button>
              </>
            )}
          </nav>
        </div>
      </header>
      <main
        className={isDragging ? "drag" : ""}
        onDragOver={(e) => {
          e.preventDefault();
          if (!step && ready) setDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node))
            setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          openFile(e.dataTransfer.files[0]);
        }}
      >
        <div hidden={!!snapshot}>
          <section className="hero wrap">
            <div>
              <h1 tabIndex={-1}>
                Check your leads
                <br />
                <em>before you import.</em>
              </h1>
              <p>
                For sales teams bringing trade-show leads into a CRM. Spot
                duplicate badge scans, missing names and mistyped emails in your
                CSV or Excel file.
              </p>
              <div className="actions">
                <Button
                  ico="upload"
                  className="btn main"
                  disabled={!ready}
                  onClick={() => input.current?.click()}
                >
                  Choose file
                </Button>
                {demo}
              </div>
              <div className="small">
                {ready
                  ? "Or drop a CSV or Excel (.xlsx) file here · Up to 10 MB"
                  : "Preparing local tools…"}
              </div>
              <a
                className="walkthrough"
                href="https://2000gautammehta-cell.github.io/rowtonic/demo/"
              >
                <Icon name="demo" /> Watch the trade-show CSV demo
              </a>
            </div>
            <img alt="" src="./sheet.webp" />
          </section>
          <section className="tour">
            <div className="wrap">
              {homeSteps.map(([ic, c, t, p]) => (
                <div className="feature" key={t}>
                  <span className={"ico " + c}>
                    <Icon name={ic} />
                  </span>
                  <div>
                    <h2>{t}</h2>
                    <p>{p}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
        {snapshot && (
          <>
            <nav className="stages" aria-label="Cleaning steps">
              {["Open", "Preview", "Quality", "Clean", "Results"].flatMap(
                (name, i) => [
                  i ? <i key={"sp" + i} /> : null,
                  <button
                    className={i === step ? "on" : i < step ? "past" : ""}
                    aria-current={i === step ? "step" : undefined}
                    key={i}
                    onClick={() => navigate(i)}
                    disabled={i > 1 && !snapshot.current}
                  >
                    <b>{i < step ? <Icon name="check" /> : i + 1}</b>
                    {name}
                  </button>,
                ],
              )}
            </nav>
            <section className="shell wrap">
              {step === 1 ? (
                <Preview
                  snapshot={snapshot}
                  key={JSON.stringify(snapshot.meta.options)}
                  send={send}
                  reopen={(options) => start(file.current, options)}
                />
              ) : (
                <Review
                  snapshot={snapshot}
                  send={send}
                  clear={close}
                  scoreHelp={() => setOverlay("score")}
                  detail={detail}
                />
              )}
            </section>
          </>
        )}
      </main>
      <footer className="wrap flex">
        <span>RowTonic Beta · Local file processing</span>
        <a
          href="https://github.com/2000gautammehta-cell/rowtonic"
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub
        </a>
        <button onClick={() => setOverlay("privacy")}>
          Privacy &amp; file handling
        </button>
      </footer>
      <input
        type="file"
        hidden
        accept=".csv,.xlsx"
        ref={input}
        onChange={(e) => {
          openFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <aside aria-live="polite">{toast}</aside>
      {busy && (
        <div className={styles.overlay}>
          <div className={styles.busy} role="status">
            <h2>{busy}</h2>
            <p>Working locally in this tab.</p>
            <Button onClick={() => setOverlay("cancel")}>Cancel</Button>
          </div>
        </div>
      )}
      {overlay && (
        <Dialog title={titles[overlay]} close={close}>
          {overlay === "how" ? (
            <>
              <h3>Open a spreadsheet</h3>
              <p>
                Use your own file or try the fictional registration list.
                Confirm the column types and checks.
              </p>
              <h3>Review each suggestion</h3>
              <p>
                Apply safe fixes together. Decide how to handle unclear values
                and duplicates.
              </p>
              <h3>Save a new copy</h3>
              <p>
                Download the edited table and a separate quality report. Your
                original stays unchanged.
              </p>
              <div className="actions">{demo}</div>
            </>
          ) : overlay === "privacy" ? (
            <>
              <p>{faq[5][1]}</p>
              <p>
                Downloads stay on your device. Leave “Hide cell values and
                names” checked if you plan to share a quality report.
              </p>
            </>
          ) : overlay === "score" ? (
            <>
              <p>{faq[2][1]}</p>
              <p>
                {snapshot?.current?.passed} of {snapshot?.current?.rows} rows
                pass. The checks can’t establish whether the information is
                true.
              </p>
              {snapshot && (
                <>
                  <h3>Selected checks</h3>
                  <p>
                    {rules
                      .filter((k) => snapshot.settings.enabled[k])
                      .map((k) => labels[k])
                      .join(", ")}
                  </p>
                  <p>
                    Matching fields ·{" "}
                    {snapshot.settings.keys
                      .map((i) => snapshot.meta.cols[i])
                      .join(", ") || "Entire row"}
                  </p>
                </>
              )}
            </>
          ) : overlay === "help" ? (
            <div className="gap">
              {faq.map(([q, a]) => (
                <details key={q}>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          ) : (
            <>
              <p>
                {overlay === "settings"
                  ? "Returning to import settings clears edits and skipped decisions."
                  : overlay === "cancel"
                    ? "Stopping clears the current session and any unsaved edits."
                    : "Download your work first. Starting over clears edits and undo history."}
              </p>
              <div className="actions">
                <Button onClick={close}>Go back</Button>
                <Button
                  className="btn main"
                  onClick={() => {
                    if (overlay === "settings") {
                      close();
                      send({ op: "settings" });
                    } else cancel();
                  }}
                >
                  {overlay === "settings"
                    ? "Reset and return"
                    : overlay === "cancel"
                      ? "Stop and reset"
                      : "Start over"}
                </Button>
              </div>
            </>
          )}
        </Dialog>
      )}
      {error && (
        <Dialog
          title={
            lastCommand.current?.op === "open"
              ? "Check your file"
              : "Action incomplete"
          }
          close={close}
        >
          <p>{error}</p>
          {ready &&
          lastCommand.current?.op === "open" &&
          file.current &&
          /\.(xlsx|csv)$/i.test(file.current.name) &&
          file.current.size > 0 &&
          file.current.size <= 10000000 ? (
            <ImportOptions
              filename={file.current.name}
              opt={lastCommand.current.options ?? defaults}
              apply={(opt) => {
                close();
                start(file.current, opt);
              }}
            />
          ) : (
            <div className="actions">
              <Button onClick={ready ? close : cancel}>
                {ready ? "Close" : "Reset"}
              </Button>
            </div>
          )}
        </Dialog>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
