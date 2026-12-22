import { build } from "vite";
import { gzipSync } from "node:zlib";
import { SourceMapConsumer } from "source-map-js";

// Collect both maps in memory. The worker is also embedded in the UI bundle.
const totals = new Map();
let delivered = 0,
  compressed = 0,
  worker = 0;
let workerPrefix;
function measure(part) {
  return {
    name: "rowtonic-size-" + part,
    enforce: "post",
    generateBundle(_, output) {
      for (const chunk of Object.values(output)) {
        if (chunk.type !== "chunk") continue;
        if (!chunk.map)
          throw new Error("Missing source map for " + chunk.fileName);
        if (part === "ui") {
          delivered += Buffer.byteLength(chunk.code);
          compressed += gzipSync(chunk.code).length;
        } else {
          worker += Buffer.byteLength(chunk.code);
          workerPrefix = chunk.code.slice(0, 40);
        }
        // The inline worker can share a line with the final React mapping.
        // Stop attributing that line at the worker boundary to avoid double counting.
        if (
          part === "ui" &&
          (!workerPrefix || !chunk.code.includes(workerPrefix))
        )
          throw new Error("Expected one inline worker");

        const lines = chunk.code.split("\n");
        let previous;
        function finish(end) {
          if (!previous?.source) return;
          const source = previous.source;
          const dependency = source.split("node_modules/").pop();
          const group = source.includes("node_modules/")
            ? dependency.match(/^(@[^/]+\/[^/]+|[^/]+)/)[1]
            : source.includes("/src/")
              ? "RowTonic"
              : "runtime";
          const line = lines[previous.generatedLine - 1];
          const segment = line.slice(previous.generatedColumn, end);
          const boundary = part === "ui" ? segment.indexOf(workerPrefix) : -1;
          const bytes = Buffer.byteLength(
            boundary < 0 ? segment : segment.slice(0, boundary),
          );
          totals.set(group, (totals.get(group) || 0) + bytes);
        }
        new SourceMapConsumer(chunk.map.toString()).eachMapping((m) => {
          finish(
            previous?.generatedLine === m.generatedLine
              ? m.generatedColumn
              : undefined,
          );
          previous = m;
        });
        finish();
      }
    },
  };
}
await build({
  worker: { plugins: () => [measure("worker")] },
  plugins: [measure("ui")],
  build: { write: false, sourcemap: "hidden" },
});
console.log({ delivered, compressed, worker });
totals.set(
  "Unmapped and wrapper bytes",
  delivered - [...totals.values()].reduce((a, b) => a + b, 0),
);
for (const [name, bytes] of [...totals].sort((a, b) => b[1] - a[1]))
  console.log(name, bytes, ((100 * bytes) / delivered).toFixed(1) + "%");
