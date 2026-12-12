import { z } from "zod";
import { Model } from "../core/schemas.js";
import { ensure } from "../core/errors.js";
export type SystemModel = z.infer<typeof Model>;
export interface SimulationProvider {
  run(model: SystemModel, signal?: AbortSignal): ReturnType<typeof simulate>;
}
export function rng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
interface SimulationObserver {
  blocked(process: string, resource: string): void;
  fired?(process: string): void;
  tick?(step: number, resources: Readonly<Record<string, number>>): void;
}
export function simulate(
  input: unknown,
  signal?: AbortSignal,
  observer?: SimulationObserver,
) {
  signal?.throwIfAborted();
  const m = Model.parse(input);
  const random = rng(m.seed);
  const state = { ...m.initial };
  const trajectory: { step: number; resources: Record<string, number> }[] = [
    { step: 0, resources: { ...state } },
  ];
  const violations: {
    step: number;
    resource: string;
    value: number;
    min?: number;
    max?: number;
  }[] = [];
  const counts: Record<string, number> = Object.create(null);
  const ids = new Set<string>();
  // Compile recipe entries once per run. Only their outputs can overflow:
  // stocks start finite, and a deduction is bounded by the available stock.
  const recipes = m.processes.map((p) => {
    ensure(!ids.has(p.id), "DUPLICATE", p.id);
    ids.add(p.id);
    return {
      ...p,
      inputs: Object.entries(p.inputs),
      outputs: Object.entries(p.outputs),
    };
  });
  let overflow = false;
  function check(step: number) {
    for (const inv of m.invariants) {
      const value = state[inv.resource];
      if (
        (inv.min !== undefined && value < inv.min) ||
        (inv.max !== undefined && value > inv.max)
      )
        violations.push({ step, ...inv, value });
    }
  }
  check(0);
  for (let step = 1; step <= m.steps; step++) {
    signal?.throwIfAborted();
    for (const p of recipes)
      for (let i = 0; i < p.limit; i++) {
        if ((i & 255) === 0) signal?.throwIfAborted();
        if (!p.inputs.every(([r, a]) => state[r] >= a)) {
          if (observer && p.probability > 0)
            for (const [r, a] of p.inputs)
              if (state[r] < a) observer.blocked(p.id, r);
          break;
        }
        if (random() >= p.probability) continue;
        for (const [r, a] of p.inputs) state[r] -= a;
        for (const [r, a] of p.outputs) state[r] = finite(state[r] + a);
        counts[p.id] = (counts[p.id] ?? 0) + 1;
        observer?.fired?.(p.id);
      }
    check(step);
    observer?.tick?.(step, { ...state });
    if (violations.length > 10000) {
      overflow = true;
      break;
    }
    if (step % Math.max(1, Math.ceil(m.steps / 1000)) === 0 || step === m.steps)
      trajectory.push({ step, resources: { ...state } });
  }
  return {
    claim_type: "MODEL_RESULT" as const,
    model: m,
    seed: m.seed,
    final: state,
    executions: { ...counts },
    violations,
    stopped_early: overflow,
    trajectory,
    limitations: [
      "Sequential discrete ticks in declared process order; fixed per-tick limits. No proof of player enjoyment or general economic stability.",
    ],
  };
}
function finite(value: number) {
  ensure(Number.isFinite(value), "OVERFLOW", "Non-finite resource");
  return value;
}
function delta(p: SystemModel["processes"][number], resource: string) {
  const out = Object.hasOwn(p.outputs, resource) ? p.outputs[resource] : 0;
  const cost = Object.hasOwn(p.inputs, resource) ? p.inputs[resource] : 0;
  return out - cost;
}
export function economy(input: unknown) {
  const m = Model.parse(input);
  const resources = Object.keys(m.initial);
  const net = Object.fromEntries(
    resources.map((r) => [
      r,
      m.processes.reduce(
        (s, p) => finite(s + delta(p, r) * (p.limit * p.probability)),
        0,
      ),
    ]),
  );
  const freeSources = m.processes
    .filter(
      (p) =>
        p.limit > 0 &&
        p.probability > 0 &&
        Object.values(p.inputs).every((x) => x === 0) &&
        Object.values(p.outputs).some((x) => x > 0),
    )
    .map((p) => p.id);
  // Bounded exhaustive integer combinations certify a nonnegative net conversion, not reachability.
  const candidates = m.processes.filter(
    (p) =>
      p.probability === 1 &&
      p.limit > 0 &&
      [...Object.values(p.inputs), ...Object.values(p.outputs)].every(
        (x) => Number.isSafeInteger(x) && Number.isSafeInteger(x * 4),
      ),
  );
  const witnesses: { processes: string[]; net: Record<string, number> }[] = [];
  let searched = 0;
  const max = 5000;
  function search(
    start: number,
    chosen: number[],
    sum: Record<string, number>,
  ) {
    if (chosen.length) {
      searched++;
      if (
        resources.every((r) => sum[r] >= 0) &&
        resources.some((r) => sum[r] > 0)
      ) {
        witnesses.push({
          processes: chosen.map((i) => candidates[i].id),
          net: { ...sum },
        });
        return;
      }
    }
    if (chosen.length === 4 || searched >= max || witnesses.length >= 20)
      return;
    for (
      let i = start;
      i < candidates.length && searched < max && witnesses.length < 20;
      i++
    ) {
      const p = candidates[i];
      search(
        i,
        [...chosen, i],
        Object.fromEntries(
          resources.map((r) => [r, finite(sum[r] + delta(p, r))]),
        ),
      );
    }
  }
  search(0, [], Object.fromEntries(resources.map((r) => [r, 0])));
  return {
    claim_type: "MODEL_RESULT",
    expected_unconstrained_net_per_tick: net,
    free_sources: freeSources,
    gain_witnesses: witnesses,
    searched_combinations: searched,
    limitations: [
      "Net rates ignore availability. Witnesses use at most four firings and deterministic rules with safe whole units (including 4× amounts); require seed stock and feasible scheduling. Legitimate sources are not automatically exploits. Absence of witnesses does not prove absence of arbitrage.",
    ],
  };
}
export function compare(input: unknown, seeds: number[]) {
  ensure(
    seeds.length > 0 && seeds.length <= 100,
    "LIMIT",
    "1–100 seeds required",
  );
  const m = Model.parse(input);
  ensure(
    m.steps * m.processes.reduce((s, p) => s + p.limit, 0) * seeds.length <=
      2_000_000,
    "LIMIT",
    "Batch work budget exceeded",
  );
  const results = seeds.map((seed) => {
    const { stopped_early, final, violations } = simulate({ ...m, seed });
    ensure(!stopped_early, "LIMIT", "Incomplete trajectory");
    return { seed, final, violations };
  });
  return {
    claim_type: "MODEL_RESULT",
    runs: results.map((r) => ({
      seed: r.seed,
      final: r.final,
      violations: r.violations,
    })),
    summary: Object.fromEntries(
      Object.keys(m.initial).map((k) => {
        const xs = results.map((r) => r.final[k]);
        const total = xs.reduce((a, b) => a + b, 0);
        return [
          k,
          {
            min: Math.min(...xs),
            max: Math.max(...xs),
            mean: Number.isFinite(total)
              ? total / xs.length
              : xs.reduce((mean, x, i) => mean + (x - mean) / (i + 1), 0),
          },
        ];
      }),
    ),
    limitations: [
      "Descriptive Monte Carlo across supplied seeds; not an inference about real players.",
    ],
  };
}
export function sensitivity(
  input: unknown,
  processId: string,
  multipliers: number[],
) {
  const m = Model.parse(input);
  ensure(
    multipliers.length > 0 &&
      multipliers.length <= 20 &&
      multipliers.every((v) => Number.isFinite(v) && v >= 0 && v <= 100),
    "LIMIT",
    "Provide 1–20 finite multipliers in [0,100]",
  );
  ensure(
    m.processes.some((p) => p.id === processId),
    "NOT_FOUND",
    processId,
  );
  ensure(
    m.steps *
      m.processes.reduce((s, p) => s + p.limit, 0) *
      multipliers.length <=
      2_000_000,
    "LIMIT",
    "Sensitivity work budget exceeded",
  );
  return multipliers.map((multiplier) => {
    const result = simulate({
      ...m,
      processes: m.processes.map((p) =>
        p.id === processId
          ? {
              ...p,
              outputs: Object.fromEntries(
                Object.entries(p.outputs).map(([k, v]) => [k, v * multiplier]),
              ),
            }
          : p,
      ),
    });
    ensure(!result.stopped_early, "LIMIT", "Incomplete trajectory");
    return { multiplier, final: result.final, violations: result.violations };
  });
}
