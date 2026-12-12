import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { simulate, economy, compare } from "../src/simulation/index.js";
import { LabInput, LabOutput, runLab } from "../src/simulation/lab.js";
import { z } from "zod";

const market = {
  id: "market",
  steps: 4,
  seed: 1,
  initial: { token: 1, item: 0 },
  processes: [
    { id: "buy", inputs: { token: 1 }, outputs: { item: 1 } },
    { id: "sell", inputs: { item: 1 }, outputs: { token: 2 } },
  ],
};
const input = { models: [market], seeds: [7, 11] };

describe("economy lab", () => {
  it("finds gains only along a replayed schedule with sufficient starting stock", () => {
    const noStock = { ...market, id: "locked", initial: { token: 0, item: 0 } };
    const [active, locked] = runLab({
      ...input,
      models: [market, noStock],
    }).scenarios;
    expect(active.search.witnesses[0]).toMatchObject({
      start_step: 0,
      end_step: 1,
      processes: ["buy", "sell"],
      net: { token: 1, item: 0 },
      includes_source: false,
    });
    expect(locked.search.witnesses).toEqual([]);
    expect(locked.summary.token.delta_mean).toBe(-5);
    expect(locked.bottlenecks).toContainEqual({
      process: "buy",
      resource: "token",
      blocked_ticks: 8,
    });
    const reverse = { ...market, processes: [...market.processes].reverse() };
    const reversed = runLab({ ...input, models: [reverse] }).scenarios[0];
    expect(reversed.search.witnesses[0].start_step).toBe(1);
    expect(reversed.runs[0].final).toEqual({ token: 3, item: 1 });
  });
  it("checks complete, multi-tick windows and never reports a clipped firing list", () => {
    const twoTicks = {
      ...market,
      initial: { token: 2, item: 0 },
      processes: [
        market.processes[0],
        { id: "sell", inputs: { item: 2 }, outputs: { token: 3 } },
      ],
    };
    const report = runLab({ ...input, models: [twoTicks] }).scenarios[0];
    const gain = report.search.witnesses.find(
      (w) => w.start_step === 0 && w.end_step === 2,
    );
    expect(gain?.processes).toEqual(["buy", "buy", "sell"]);
    const intensive = {
      ...market,
      processes: [
        { id: "faucet", inputs: {}, outputs: { token: 1 }, limit: 33 },
      ],
    };
    const { search } = runLab({ ...input, models: [intensive] }).scenarios[0];
    expect(search.witnesses).toHaveLength(0);
    expect(search.oversized_windows).toBeGreaterThan(0);
  });
  it("reconciles all inventories against a closed-form transfer over bounded input ranges", () => {
    for (let start = 0; start <= 16; start++)
      for (const limit of [0, 1, 2, 4, 8]) {
        const model = {
          ...market,
          initial: { token: start, item: 0 },
          processes: [{ ...market.processes[0], limit }],
        };
        const { summary, search } = runLab({ ...input, models: [model] })
          .scenarios[0];
        const moved = Math.min(start, limit * market.steps);
        expect(summary.item.produced_mean).toBe(moved);
        expect(summary.token.consumed_mean).toBe(moved);
        expect(summary.token.mean + summary.item.mean).toBe(start);
        expect(search.witnesses).toHaveLength(0);
      }
  });
  it("replays seeds and checks the binomial mean, variance and interpolated quantiles", () => {
    const model = {
      id: "loot",
      initial: { coin: 0 },
      steps: 200,
      seed: 10,
      processes: [
        { id: "drop", inputs: {}, outputs: { coin: 1 }, probability: 0.25 },
      ],
    };
    const report = runLab({
      models: [model],
      seeds: Array.from({ length: 64 }, (_, i) => i),
    });
    expect(runLab(JSON.parse(JSON.stringify(report.input)))).toEqual(report);
    const { runs, summary, search } = report.scenarios[0];
    const xs = runs.map((r) => r.final.coin).sort((a, b) => a - b);
    expect(Math.abs(summary.coin.mean - 50)).toBeLessThan(
      4 * Math.sqrt(37.5 / 64),
    );
    const variance =
      xs.reduce((s, x) => s + (x - summary.coin.mean) ** 2, 0) / 63;
    expect(Math.abs(variance - 37.5)).toBeLessThan(
      4 * 37.5 * Math.sqrt(2 / 63),
    );
    expect(summary.coin.p10).toBeCloseTo((7 * xs[6] + 3 * xs[7]) / 10);
    expect(summary.coin.median).toBe((xs[31] + xs[32]) / 2);
    expect(summary.coin.p90).toBeCloseTo((3 * xs[56] + 7 * xs[57]) / 10);
    expect(search.witnesses[0].includes_source).toBe(true);
  });
  it("fails closed on ambiguous, excessive, unsafe, cancelled or incomplete batches", () => {
    const models = [market];
    for (const bad of [
      { ...input, extra: 1 },
      {
        seeds: [1],
        models: [
          {
            ...market,
            initial: { token: Number.MAX_SAFE_INTEGER, item: 0 },
            processes: [
              { id: "faucet", inputs: {}, outputs: { token: 1 } },
              { id: "sink", inputs: { token: 10 }, outputs: {} },
            ],
          },
        ],
      },
      { ...input, models: [] },
      { ...input, seeds: [1, 1] },
      { ...input, seeds: [-1] },
      { ...input, seeds: [2 ** 32] },
      { ...input, models: [market, market] },
      { ...input, models: [market, { ...market, id: "other", steps: 2 }] },
      {
        ...input,
        models: [
          market,
          { ...market, id: "other", initial: { ...market.initial, extra: 2 } },
        ],
      },
      ...[1.1, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity, -1].map((token) => ({
        ...input,
        models: [{ ...market, initial: { token, item: 0 } }],
      })),
      {
        ...input,
        models: [
          {
            ...market,
            processes: [{ ...market.processes[0], limit: 10000 }],
            steps: 100,
          },
        ],
        seeds: [1, 2, 3],
      },
      {
        ...input,
        models: [
          {
            ...market,
            steps: 10000,
            invariants: [{ resource: "token", min: 20000 }],
          },
        ],
      },
    ])
      expect(() => runLab(bad)).toThrow();
    expect(() => runLab({ models, seeds: [3] }, AbortSignal.abort())).toThrow();
  });
  it("handles inherited object key names as ids, not counters from the prototype", () => {
    const m = {
      ...market,
      processes: [{ ...market.processes[0], id: "constructor" }],
    };
    expect(simulate(m).executions.constructor).toBe(1);
    expect(
      runLab({ ...input, models: [m] }).scenarios[0].summary.item.mean,
    ).toBe(1);
  });
  it("exports strict schemas and validates the example without treating storage violations as constraints", async () => {
    expect(z.toJSONSchema(LabInput).additionalProperties).toBe(false);
    expect(z.toJSONSchema(LabOutput).additionalProperties).toBe(false);
    const example = JSON.parse(
      await readFile("examples/lab/workshop.json", "utf8"),
    );
    const result = runLab(example);
    expect(LabOutput.parse(result)).toEqual(result);
    const [a, b] = result.scenarios;
    expect([a.summary.tool.mean, b.summary.tool.mean]).toEqual([8.5, 12.875]);
    expect([a.summary.ore.mean, b.summary.ore.mean]).toEqual([0.1875, 24.1875]);
    expect(b.runs.filter((run) => run.violation_count > 0)).toHaveLength(15);
    const marketReport = runLab(
      JSON.parse(await readFile("examples/lab/arbitrage.json", "utf8")),
    );
    expect(marketReport.scenarios.map((s) => s.summary.token.mean)).toEqual([
      5, 1, 0,
    ]);
    expect(
      marketReport.scenarios.map((s) => s.search.witnesses.length),
    ).toEqual([1, 0, 0]);
    for (const s of result.scenarios)
      for (const run of s.runs) {
        const { ore, ingot, tool } = run.final;
        expect(ore + 2 * ingot + 6 * tool).toBe(
          simulate({
            ...example.models.find((m: { id: string }) => m.id === s.id),
            seed: run.seed,
          }).executions.mine,
        );
      }
  });
  it("avoids inherited resource terms and rejects overflowing finite aggregates", () => {
    const model = { ...market, initial: { ...market.initial, constructor: 0 } };
    expect(economy(model).expected_unconstrained_net_per_tick.constructor).toBe(
      0,
    );
    const huge = Number.MAX_VALUE;
    const source = {
      id: "mint",
      inputs: {},
      outputs: { token: huge },
      limit: 2,
    };
    const generating = { ...market, processes: [source] };
    expect(() => simulate(generating)).toThrow(/Non-finite/);
    expect(() => economy(generating)).toThrow(/Non-finite/);
    expect(
      compare({ ...market, initial: { token: huge }, processes: [] }, [1, 2])
        .summary.token.mean,
    ).toBe(huge);
  });
  it("observes cancellation inside a high-limit tick", () => {
    const controller = new AbortController();
    let firings = 0;
    expect(() =>
      simulate(
        {
          ...market,
          steps: 1,
          processes: [
            { id: "mine", inputs: {}, outputs: { token: 1 }, limit: 10000 },
          ],
        },
        controller.signal,
        {
          blocked() {},
          fired() {
            firings++;
            controller.abort();
          },
        },
      ),
    ).toThrow();
    expect(firings).toBeGreaterThan(0);
    expect(firings).toBeLessThanOrEqual(256);
  });
});
