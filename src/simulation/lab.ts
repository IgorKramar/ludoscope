import { z } from "zod";
import { Id, Model } from "../core/schemas.js";
import { VERSION } from "../core/version.js";
import { ensure } from "../core/errors.js";
import { simulate, type SystemModel } from "./index.js";

const MAX_ATTEMPTS = 2_000_000;
const MAX_WORK = 12_000_000;
const WINDOW = 8,
  MAX_FIRINGS = 32,
  MAX_WITNESSES = 8;
const Seed = z.number().int().min(0).max(0xffffffff);
const Count = z.number().int().nonnegative();
const Amounts = z.record(Id, Count);
const Summary = z.strictObject({
  min: Count,
  p10: z.number(),
  median: z.number(),
  p90: z.number(),
  max: Count,
  mean: z.number(),
  delta_mean: z.number(),
  produced_mean: z.number(),
  consumed_mean: z.number(),
});
const Witness = z.strictObject({
  start_step: Count,
  end_step: Count,
  processes: z.array(Id),
  net: Amounts,
  includes_source: z.boolean(),
});
const Scenario = z.strictObject({
  id: Id,
  runs: z.array(
    z.strictObject({ seed: Seed, final: Amounts, violation_count: Count }),
  ),
  summary: z.record(Id, Summary),
  trajectory: z.array(z.strictObject({ step: Count, resources: Amounts })),
  bottlenecks: z.array(
    z.strictObject({ process: Id, resource: Id, blocked_ticks: Count }),
  ),
  search: z.strictObject({
    seed: Seed,
    max_ticks: Count,
    max_firings: Count,
    max_witnesses: Count,
    windows_checked: Count,
    oversized_windows: Count,
    truncated: z.boolean(),
    witnesses: z.array(Witness),
  }),
});
export const LabInput = z.strictObject({
  models: z.array(Model).min(1).max(6),
  seeds: z.array(Seed).min(1).max(64),
});
export const LabOutput = z.strictObject({
  claim_type: z.literal("MODEL_RESULT"),
  provenance: z.strictObject({
    engine_version: z.string(),
    algorithm: z.literal("tick-lab.v1"),
    rng: z.literal("mulberry32"),
    attempts_upper_bound: Count,
    work_units: Count,
  }),
  input: LabInput,
  scenarios: z.array(Scenario),
  limitations: z.array(z.string()),
});
export type LabResult = z.infer<typeof LabOutput>;
type ScenarioResult = z.infer<typeof Scenario>;
type Stock = Record<string, number>;

function validateBatch({ models, seeds }: z.infer<typeof LabInput>) {
  ensure(
    new Set(seeds).size === seeds.length,
    "DUPLICATE",
    "Supply distinct seeds",
  );
  ensure(
    new Set(models.map((m) => m.id)).size === models.length,
    "DUPLICATE",
    "Supply distinct model ids",
  );
  const keys = Object.keys(models[0].initial);
  ensure(
    keys.length > 0 && keys.length <= 32,
    "LIMIT",
    "Use 1–32 resources per scenario",
  );
  let attempts = 0,
    work = 0,
    terms = 0;
  for (const m of models) {
    ensure(
      m.steps === models[0].steps &&
        Object.keys(m.initial).length === keys.length &&
        keys.every((r) => Object.hasOwn(m.initial, r)),
      "COMPARISON",
      "Match resource names and tick horizons across scenarios",
    );
    const ticks = m.steps * seeds.length;
    work +=
      ticks * (1 + m.invariants.length + keys.length + m.processes.length) +
      m.steps * WINDOW * keys.length;
    for (const p of m.processes) {
      const size = Object.keys(p.inputs).length + Object.keys(p.outputs).length;
      terms += size;
      attempts += ticks * p.limit;
      work += ticks * p.limit * (1 + size + keys.length);
    }
    // Reserve enough precision for *every* stock and gross flow across all runs,
    // even if all attempts succeed. No tolerance-based comparisons for inventory.
    const upper = Object.fromEntries(
      keys.map((key) => [key, checkAmount(m.initial[key], seeds.length)]),
    );
    for (const p of m.processes) {
      for (const amount of Object.values(p.inputs)) checkAmount(amount, 1);
      for (const [key, amount] of Object.entries(p.outputs))
        add(upper, key, checkAmount(amount, ticks * p.limit));
    }
  }
  ensure(
    attempts <= MAX_ATTEMPTS && work <= MAX_WORK && terms <= 1024,
    "LIMIT",
    "Batch exceeds attempt, work or recipe budget",
  );
  return { attempts_upper_bound: attempts, work_units: work };
}

function checkAmount(amount: number, count: number) {
  ensure(
    Number.isSafeInteger(amount) && Number.isSafeInteger(amount * count),
    "PRECISION",
    "Use safe whole resource units and smaller totals",
  );
  return amount * count;
}

function add(target: Stock, key: string, amount: number) {
  const next = target[key] + amount;
  ensure(Number.isSafeInteger(next), "PRECISION", "Unsafe aggregate flow");
  target[key] = next;
}

function quantify(
  values: number[],
  initial: number,
  baseline: number | undefined,
  produced: number,
  consumed: number,
) {
  const n = values.length;
  values.sort((a, b) => a - b);
  function percentile(p: number) {
    const index = (n - 1) * p;
    const i = Math.floor(index);
    return values[i] + (index - i) * (values[Math.ceil(index)] - values[i]);
  }
  const total = values.reduce((a, b) => a + b, 0);
  ensure(Number.isSafeInteger(total), "PRECISION", "Unsafe aggregate stock");
  ensure(
    total - initial * n === produced - consumed,
    "CONSERVATION",
    "Stock/flow reconciliation failed",
  );
  const mean = total / n;
  return {
    min: values[0],
    p10: percentile(0.1),
    median: percentile(0.5),
    p90: percentile(0.9),
    max: values[n - 1],
    mean,
    delta_mean: mean - (baseline ?? mean),
    produced_mean: produced / n,
    consumed_mean: consumed / n,
  };
}

// Only actual, contiguous, tick-aligned windows of the first replay qualify.
// A window crossing an oversized tick is discarded in full, never truncated.
function growthSearch(m: SystemModel, seed: number) {
  const keys = Object.keys(m.initial);
  const sources = new Set(
    m.processes
      .filter(
        (p) =>
          Object.values(p.inputs).every((x) => x === 0) &&
          Object.values(p.outputs).some((x) => x > 0),
      )
      .map((p) => p.id),
  );
  const result: ScenarioResult["search"] = {
    seed,
    max_ticks: WINDOW,
    max_firings: MAX_FIRINGS,
    max_witnesses: MAX_WITNESSES,
    windows_checked: 0,
    oversized_windows: 0,
    truncated: false,
    witnesses: [],
  };
  const seen = new Set<string>();
  let fired: string[] = [];
  const history = [{ step: 0, resources: m.initial, fired: [] as string[] }];
  function tick(step: number, resources: Readonly<Stock>) {
    if (result.witnesses.length === MAX_WITNESSES) {
      result.truncated = true;
      return;
    }
    let processes: string[] = [];
    for (let i = history.length - 1; i >= 0; i--) {
      const start = history[i];
      const next = history[i + 1]?.fired ?? fired;
      if (next.length + processes.length > MAX_FIRINGS) {
        result.oversized_windows += i + 1;
        break;
      }
      processes = next.concat(processes);
      result.windows_checked++;
      if (
        !keys.every((r) => resources[r] >= start.resources[r]) ||
        !keys.some((r) => resources[r] > start.resources[r])
      )
        continue;
      // Keep the shortest witness ending here; do not flood reports with repeats.
      const key = processes.join(",");
      if (!seen.has(key)) {
        seen.add(key);
        result.witnesses.push({
          start_step: start.step,
          end_step: step,
          processes,
          net: Object.fromEntries(
            keys.map((r) => [r, resources[r] - start.resources[r]]),
          ),
          includes_source: processes.some((id) => sources.has(id)),
        });
      }
      break;
    }
    history.push({ step, resources, fired });
    fired = [];
    if (history.length > WINDOW) history.shift();
  }
  return {
    result,
    tick,
    fired(id: string) {
      if (fired.length <= MAX_FIRINGS) fired.push(id);
    },
  };
}

function scenario(
  m: SystemModel,
  seeds: number[],
  baseline: ScenarioResult["summary"] | undefined,
  signal?: AbortSignal,
): ScenarioResult {
  const keys = Object.keys(m.initial);
  const zero = () => Object.fromEntries(keys.map((r) => [r, 0]));
  const produced = zero(),
    consumed = zero();
  const search = growthSearch(m, seeds[0]);
  const blocked = new Map<string, ScenarioResult["bottlenecks"][number]>();
  const trajectory: ScenarioResult["trajectory"] = [];
  const runs = seeds.map((seed, i) => {
    const run = simulate({ ...m, seed }, signal, {
      blocked(process, resource) {
        const id = process + ":" + resource;
        const row = blocked.get(id) ?? { process, resource, blocked_ticks: 0 };
        row.blocked_ticks++;
        blocked.set(id, row);
      },
      fired: i === 0 ? search.fired : undefined,
      tick: i === 0 ? search.tick : undefined,
    });
    ensure(
      !run.stopped_early,
      "LIMIT",
      "Incomplete trajectory: too many invariant violations",
    );
    for (const p of m.processes) {
      if (!Object.hasOwn(run.executions, p.id)) continue;
      const n = run.executions[p.id];
      for (const [r, x] of Object.entries(p.outputs)) add(produced, r, n * x);
      for (const [r, x] of Object.entries(p.inputs)) add(consumed, r, n * x);
    }
    if (i === 0) {
      const stride = Math.ceil(run.trajectory.length / 100);
      trajectory.push(
        ...run.trajectory.filter(
          ({ step }, j) => j % stride === 0 || step === m.steps,
        ),
      );
    }
    return { seed, final: run.final, violation_count: run.violations.length };
  });
  const summary = Object.fromEntries(
    keys.map((r) => [
      r,
      quantify(
        runs.map((run) => run.final[r]),
        m.initial[r],
        baseline?.[r].mean,
        produced[r],
        consumed[r],
      ),
    ]),
  );
  return {
    id: m.id,
    runs,
    summary,
    trajectory,
    search: search.result,
    bottlenecks: [...blocked.values()].sort(
      (a, b) => b.blocked_ticks - a.blocked_ticks,
    ),
  };
}

export function runLab(input: unknown, signal?: AbortSignal): LabResult {
  signal?.throwIfAborted();
  const parsed = LabInput.parse(input);
  const budget = validateBatch(parsed);
  const scenarios: ScenarioResult[] = [];
  for (const m of parsed.models)
    scenarios.push(scenario(m, parsed.seeds, scenarios[0]?.summary, signal));
  return {
    claim_type: "MODEL_RESULT",
    provenance: {
      engine_version: VERSION,
      algorithm: "tick-lab.v1",
      rng: "mulberry32",
      ...budget,
    },
    input: parsed,
    scenarios,
    limitations: [
      "Series seeds replace each model seed. Means and interpolated percentiles describe these runs only. Delta uses the first model.",
      "Blocked ticks sum per missing input across all runs. Shortage can follow a partial tick. Invariants report violations without preventing actions.",
      "Trajectory and gain windows use only the first seed. A realized gain can be intentional or random; it does not prove a repeatable exploit. Bounded search can miss gains.",
    ],
  };
}
