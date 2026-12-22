import LocalEngine from "../worker/engine?worker&inline";
import { useEffect, useRef, useReducer } from "react";
import type {
  Command,
  Reply,
  Snapshot,
  SourceOptions,
} from "../contracts/types";
import { defaults, limits } from "../contracts/types";
type State = {
  ready: boolean;
  busy: string;
  snapshot?: Snapshot;
  error: string;
  detail?: Reply;
  toast: string;
};
const idle: State = { ready: false, busy: "", error: "", toast: "" };
export function useSession() {
  const [state, update] = useReducer(
    (v: State, d: Partial<State>) => ({ ...v, ...d }),
    idle,
  );
  const workerRef = useRef<Worker | null>(null),
    requestId = useRef(0),
    lastCommand = useRef<Command | undefined>(undefined),
    file = useRef<File | undefined>(undefined);
  const activeSessionId = useRef(0),
    busy = useRef(false),
    sessionId = useRef(0);
  function boot() {
    workerRef.current?.terminate();
    busy.current = false;
    requestId.current++;
    lastCommand.current = undefined;
    file.current = undefined;
    update({ ...idle, snapshot: undefined, detail: undefined });
    // The bundle contains the worker so a hard cancellation also works offline.
    const worker = new LocalEngine();
    workerRef.current = worker;
    worker.onerror = () => {
      if (worker !== workerRef.current) return;
      busy.current = false;
      update({
        busy: "",
        error:
          "The processing worker stopped. Reload the page and reopen your file.",
        ready: false,
      });
    };
    worker.onmessage = ({ data: r }: MessageEvent<Reply>) => {
      if (worker !== workerRef.current) return;
      if ("progress" in r) {
        update({ ready: true });
        return;
      }
      if (r.request !== requestId.current) return;
      busy.current = false;
      update({ busy: "" });
      if ("error" in r) {
        if (lastCommand.current?.op === "open")
          sessionId.current = activeSessionId.current;
        update({ error: r.error });
        return;
      }
      if ("snapshot" in r) {
        const op = lastCommand.current?.op;
        if (op === "open") activeSessionId.current = sessionId.current;
        const toast =
          op === "undo"
            ? "Last action undone"
            : op === "batch"
              ? "Safe fixes applied"
              : op === "reset"
                ? "Original restored"
                : op === "remove"
                  ? "Duplicate removed"
                  : op === "edit" || op === "apply"
                    ? "Change applied"
                    : "";
        update({ snapshot: r.snapshot, detail: undefined, toast });
      } else if ("buffer" in r) {
        const a = document.createElement("a");
        const mime = r.filename.endsWith(".csv")
          ? "text/csv;charset=utf-8"
          : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        const url = URL.createObjectURL(new Blob([r.buffer], { type: mime }));
        a.href = url;
        a.download = r.filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        update({ toast: "Download requested" });
      } else update({ detail: r });
    };
  }
  useEffect(() => {
    boot();
    return () => workerRef.current?.terminate();
  }, []);
  useEffect(() => {
    if (!state.toast) return;
    const t = setTimeout(() => update({ toast: "" }), 2700);
    return () => clearTimeout(t);
  }, [state.toast]);
  async function send(cmd: Command) {
    if (!state.ready || busy.current) return;
    busy.current = true;
    lastCommand.current = cmd;
    update({
      busy:
        cmd.op === "open"
          ? "Opening file…"
          : cmd.op === "export"
            ? "Preparing download…"
            : cmd.op === "scan"
              ? "Checking rows…"
              : "Updating…",
      error: "",
      toast: "",
    });
    const request = ++requestId.current;
    const worker = workerRef.current;
    if (!worker) return;
    const revision = state.snapshot?.revision ?? 0;
    if (cmd.op !== "open") {
      worker.postMessage({
        request,
        revision,
        sessionId: sessionId.current,
        cmd,
      });
      return;
    }
    try {
      // WebKit may lose access to File objects cloned into module workers.
      // Read asynchronously in the picker context, then transfer ownership.
      const f = cmd.file;
      if (f && (!f.size || f.size > limits.bytes)) {
        busy.current = false;
        update({ busy: "", error: "Use a nonempty file up to 10 MB." });
        return;
      }
      const source = f
        ? { name: f.name, bytes: await f.arrayBuffer() }
        : undefined;
      if (worker !== workerRef.current || requestId.current !== request) return;
      sessionId.current = request;
      worker.postMessage(
        {
          sessionId: request,
          request,
          revision,
          cmd: { op: "open", source, options: cmd.options },
        },
        source ? [source.bytes] : [],
      );
    } catch {
      if (worker !== workerRef.current || requestId.current !== request) return;
      busy.current = false;
      sessionId.current = activeSessionId.current;
      update({
        busy: "",
        error:
          "The file could not be read. Save a local copy and choose it again.",
      });
    }
  }
  function start(f?: File, options: SourceOptions = defaults) {
    file.current = f;
    send({ op: "open", file: f, options });
  }
  return { state, send, start, boot, update, file, lastCommand };
}
