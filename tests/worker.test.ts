import { test, vi, expect } from "vitest";
import { defaults, type Request, type Reply } from "../src/contracts/types";
test("the worker rejects a stale batch and a different session without mutating the current revision", async () => {
  const replies: Reply[] = [];
  const worker = {
    postMessage: (r: Reply) => replies.push(r),
    onmessage: undefined as
      undefined | ((msg: { data: Request }) => Promise<void>),
  };
  vi.stubGlobal("self", worker);
  try {
    await import("../src/worker/engine");
    async function send(cmd: Request["cmd"], revision = 0, sessionId = 42) {
      await worker.onmessage!({
        data: { cmd, request: replies.length, sessionId, revision },
      });
      return replies.at(-1)!;
    }
    const opened = await send({ op: "open", options: defaults });
    if (!("snapshot" in opened)) throw Error("missing snapshot");
    await send({ op: "scan", settings: opened.snapshot.settings });
    expect(await send({ op: "preview", page: 0 }, 1)).toMatchObject({
      total: 5,
    });
    await send({ op: "batch" }, 1);
    expect(await send({ op: "batch" }, 1)).toMatchObject({
      error: expect.stringMatching(/review has changed/),
    });
    expect(
      await send({ op: "export", format: "csv", redact: false }, 2, 15),
    ).toMatchObject({ error: expect.stringMatching(/review has changed/) });
    expect(
      await send(
        { op: "navigate", view: { screen: 4, filter: "all", page: 0 } },
        2,
      ),
    ).toMatchObject({
      snapshot: { revision: 2, changed: 5, current: { score: 87 } },
    });
  } finally {
    vi.unstubAllGlobals();
  }
});
