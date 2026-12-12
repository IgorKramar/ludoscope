import { Worker } from "node:worker_threads";
import { LudoscopeError, ensure } from "../core/errors.js";
let active = 0;
export const isolatedNames = new Set([
  "ludoscope_run_lab",
  "ludoscope_simulate_system",
  "ludoscope_compare_variants",
  "ludoscope_sensitivity_analysis",
  "ludoscope_analyse_economy",
  "ludoscope_narrative_consistency",
]);
export async function isolated(
  name: string,
  input: unknown,
  signal?: AbortSignal,
  timeoutMs = 10000,
) {
  signal?.throwIfAborted();
  ensure(isolatedNames.has(name), "OPERATION", "Unsupported computation");
  ensure(
    Number.isInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 30000,
    "TIMEOUT",
    "Expected 1–30000 ms",
  );
  ensure(active < 2, "BUSY", "Two local computations are already running");
  ensure(
    Buffer.byteLength(JSON.stringify(input)) <= 262144,
    "SIZE",
    "Computation input exceeds 256 KiB",
  );
  const worker = new Worker(
    new URL("../../dist/simulation/worker.js", import.meta.url),
    {
      workerData: { name, input },
      env: {},
      execArgv: [],
      resourceLimits: {
        maxOldGenerationSizeMb: 128,
        maxYoungGenerationSizeMb: 16,
      },
    },
  );
  active++;
  let cancel: () => void = () => {},
    timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<unknown>((resolve, reject) => {
      cancel = () => reject(signal!.reason);
      signal?.addEventListener("abort", cancel, { once: true });
      timer = setTimeout(
        () =>
          reject(
            new LudoscopeError("TIMEOUT", "Calculation deadline exceeded"),
          ),
        timeoutMs,
      );
      worker.once("error", reject);
      worker.once("exit", () =>
        reject(new Error("Computation ended without result")),
      );
      worker.once("message", (m) =>
        m.error
          ? reject(new LudoscopeError(m.code, m.error))
          : resolve(m.result),
      );
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
    try {
      await worker.terminate();
    } finally {
      active--;
    }
  }
}
