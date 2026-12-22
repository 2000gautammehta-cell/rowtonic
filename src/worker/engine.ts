import { Session } from "../core/session";
import { open } from "../io/read";
import { writeFile } from "../io/export";
import { InputError, fail, type Request, type Reply } from "../contracts/types";

const ctx = self as unknown as {
  onmessage: (e: MessageEvent<Request>) => void;
  postMessage: (reply: Reply, transfer?: Transferable[]) => void;
};
let activeId = 0;
let session: Session | undefined;
ctx.onmessage = async ({ data: { request, cmd, revision, sessionId } }) => {
  try {
    if (cmd.op === "open") {
      const src = cmd.source;
      const input = src
        ? {
            name: src.name,
            size: src.bytes.byteLength,
            arrayBuffer: async () => src.bytes,
          }
        : undefined;
      const next = new Session(await open(input, cmd.options));
      activeId = sessionId;
      session = next;
      ctx.postMessage({ request, snapshot: next.snapshot() });
      return;
    }
    if (!session || sessionId !== activeId || revision !== session.revision)
      return fail("Your review has changed. Reopen the latest preview.");
    if (cmd.op === "export") {
      const out = writeFile(session, cmd);
      ctx.postMessage({ request, ...out }, [out.buffer]);
    } else ctx.postMessage({ request, ...session.run(cmd) });
  } catch (e) {
    ctx.postMessage({
      request,
      error:
        e instanceof InputError
          ? e.message
          : cmd.op === "open"
            ? "Could not read the file. Check the format or try exporting a values-only CSV."
            : "This action could not finish. Try a smaller file or a different format.",
    });
  }
};
ctx.postMessage({ request: 0, progress: "Ready" });
