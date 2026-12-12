import { parentPort, workerData } from "node:worker_threads";
import { operations, type OperationName } from "../core/operations.js";
import { isolatedNames } from "./isolated.js";
import { ensure, LudoscopeError } from "../core/errors.js";
async function compute() {
  const { name, input } = workerData;
  ensure(isolatedNames.has(name), "OPERATION", "Unsupported computation");
  const op = operations[name as OperationName];
  // Only pure operations on the explicit allowlist. No project store or host credentials.
  const result = await op.run(
    op.input.parse(input) as never,
    undefined as never,
  );
  ensure(
    Buffer.byteLength(JSON.stringify(result)) <= 4 * 1024 * 1024,
    "SIZE",
    "Result exceeds 4 MiB",
  );
  parentPort!.postMessage({ result });
}
compute().catch((e) =>
  parentPort!.postMessage({
    error: String(e.message || "Calculation failed").slice(0, 2000),
    code: e instanceof LudoscopeError ? e.code : "COMPUTE",
  }),
);
