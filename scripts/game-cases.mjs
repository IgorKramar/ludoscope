#!/usr/bin/env node
import { parseArgs } from "node:util";
import { createHash } from "node:crypto";
import { lstat } from "node:fs/promises";
import assert from "node:assert/strict";
import {
  kineticsAdapter,
  compareFactoryLoad,
  tailoringAdapter,
  recipeDrift,
} from "../dist/analysis/adapters.js";
import { contained, readBufferBounded } from "../dist/core/files.js";
import { VERSION } from "../dist/core/version.js";

const {
  values: { hydro, sun },
} = parseArgs({
  options: { hydro: { type: "string" }, sun: { type: "string" } },
});
if (!hydro && !sun)
  throw Error(
    "Provide --hydro DETACHED_ROOT and/or --sun DETACHED_ROOT. See docs/GAME-CASES.md",
  );
async function file(root, path) {
  assert((await lstat(root)).isDirectory(), "Use a plain directory");
  assert(
    (await lstat(await contained(root, path))).isFile(),
    "Expected regular file",
  );
  return readBufferBounded(root, path);
}
async function inspect(root, path, revision, digest, adapter) {
  assert.equal(
    (await file(root, ".git/HEAD")).toString().trim(),
    revision,
    "Expected a pinned detached checkout",
  );
  const bytes = await file(root, path);
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    digest,
    "Source fingerprint mismatch. Review the new snapshot separately.",
  );
  return { bytes, report: adapter.inspect(bytes, { path, revision }) };
}

async function tailoring(root) {
  const revision = "c2b72c30f52be23eb3d4d25d60d53a1974af6cea";
  const path = "common/media/scripts/HydrocraftReinvented/HCR_Tailoring.txt";
  const { bytes, report } = await inspect(
    root,
    path,
    revision,
    "14cb175b40f1f084f10fbcd8e4310af1a0de3459b52da0ab01f8d0f02984fdd5",
    tailoringAdapter,
  );
  const { recipes } = report;
  assert.equal(recipes.length, 68);
  assert.equal(report.unsupported.length, 16);
  const edges = [];
  for (const producer of recipes)
    for (const { item } of producer.products)
      for (const consumer of recipes)
        for (const input of consumer.ingredients)
          if (input.alternatives.includes(item))
            edges.push({
              from: producer.binding.symbol,
              to: consumer.binding.symbol,
              item,
              kept: input.kept,
              alternative: input.alternatives.length > 1,
            });
  const reciprocal = edges.filter(
    (edge) =>
      edge.from < edge.to &&
      edges.some((back) => back.from === edge.to && back.to === edge.from),
  );
  assert.equal(edges.length, 209);
  assert.equal(reciprocal.length, 6);
  function recipe(name) {
    const rule = recipes.find((r) => r.binding.symbol === name);
    assert(rule);
    return rule;
  }
  function amount(name, item) {
    const inputs = recipe(name).ingredients.filter(
      (i) =>
        !i.kept && i.alternatives.length === 1 && i.alternatives[0] === item,
    );
    assert.equal(inputs.length, 1);
    return inputs[0].count;
  }
  const thread = recipe("Make Cotton Thread");
  const cotton = recipe("Process Cotton");
  assert.equal(thread.products[0].count, 1);
  assert.equal(cotton.products[0].count, 1);
  const spindle = amount(thread.binding.symbol, "Hydrocraft.HCSpindle");
  const perThread = amount(thread.binding.symbol, cotton.products[0].item);
  const raw = amount(cotton.binding.symbol, "Hydrocraft.HCCottonraw");
  const batches = ["Make Cotton Cloth", "Make Gym Towel"].map((symbol) => {
    const goal = recipe(symbol);
    const threads = amount(symbol, thread.products[0].item);
    return {
      symbol,
      threads,
      raw_cotton: threads * perThread * raw,
      starting_spindles_without_prior_returns: threads * spindle,
      declared_time_sum:
        goal.time + threads * (thread.time + perThread * cotton.time),
      requires_learning: goal.learn,
      callback_not_executed: goal.callback,
    };
  });
  assert.deepEqual(
    batches.map((row) => [
      row.raw_cotton,
      row.starting_spindles_without_prior_returns,
      row.declared_time_sum,
    ]),
    [
      [9, 3, 1180],
      [18, 6, 1360],
    ],
  );
  // Mutate a temporary copy in memory. No game files or invented Git revisions.
  const lines = bytes.toString().split("\n");
  const ix = lines.findIndex(
    (line, i) =>
      i + 1 >= thread.binding.lines.start &&
      i + 1 <= thread.binding.lines.end &&
      line.includes("Hydrocraft.HCSpindle]"),
  );
  assert(ix >= 0);
  lines[ix] = lines[ix].replace("item 1 ", "item 2 ");
  const changed = tailoringAdapter.inspect(Buffer.from(lines.join("\n")), {
    path,
    revision,
    hypothetical: true,
  });
  const drift = recipeDrift(report, changed);
  assert.deepEqual(
    drift.map((d) => d.changed),
    [["ingredients"]],
  );
  return {
    declarations: report,
    structural_only: { edges, reciprocal },
    model: {
      assumptions:
        "One serial batch, no prior intermediates or alternate sources, required tools and learning supplied, no inference of callback success. Time is summed script fields.",
      batches,
    },
    hypothetical_change: {
      base_revision: revision,
      after_is_uncommitted_in_memory: true,
      change: "Two spindles per thread",
      drift,
      direct_consumers: edges
        .filter((e) => e.from === thread.binding.symbol)
        .map((e) => e.to),
    },
  };
}
async function factory(root) {
  const { report } = await inspect(
    root,
    "src/Kinetics.cs",
    "19373895efa01d0bb5bf308bbf7d5c73f8752723",
    "780f6675c5639c8a8f552a171c15172574e75a8cf879457695d01597b088712a",
    kineticsAdapter,
  );
  const { buffer, ...loads } = report;
  assert.equal(buffer.value, 64);
  const v = Object.fromEntries(
    Object.entries(loads).map(([k, f]) => [k, f.value]),
  );
  const cases = [
    [1, 1, 1],
    [1, 4, 0],
    [1, 4, 1],
    [2, 4, 1],
    [1, 5, 0],
    [1, 2, 1, "large_to_small"],
    [1, 5, 0, "small_to_large"],
  ].map(([wheels, mills, belts, drive]) =>
    compareFactoryLoad(v, { wheels, mills, belts, drive }),
  );
  assert.deepEqual(
    cases.map((row) => [row.demand, row.overloaded]),
    [
      [288, false],
      [1024, false],
      [1056, true],
      [1056, false],
      [1280, true],
      [1088, true],
      [640, false],
    ],
  );
  return {
    declarations: report,
    model: {
      assumptions:
        "One connected drive, all consumers downstream of zero or one gear pair. No conflicts, starvation, blocked outputs or tick quantization. Nominal belt step only when powered. Flour rate is milling capacity, not delivered throughput.",
      cases,
    },
  };
}
const result = {
  version: VERSION,
  mode: "static_plus_model",
  human_participants: 0,
};
if (hydro) result.hydro = await tailoring(hydro);
if (sun) result.sun = await factory(sun);
console.log(JSON.stringify(result, null, 2));
