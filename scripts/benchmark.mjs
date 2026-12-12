import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const exec = promisify(execFile);
const checkout = resolve(process.argv[2] ?? ".");
const dist = join(checkout, "dist");
const root = await mkdtemp(join(tmpdir(), "ludoscope-perf-"));
const env = Object.fromEntries(
  ["PATH", "SystemRoot", "TMP", "TEMP", "TMPDIR", "NODE_COMPILE_CACHE"]
    .filter((k) => process.env[k])
    .map((k) => [k, process.env[k]]),
);
env.LUDOSCOPE_PROJECT_ROOT = root;
const timings = {};
const report = {
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  clock: "performance.now",
  warmups: 2,
  timings_ms: timings,
};
async function measure(label, action, n = 7) {
  const samples = [];
  for (let i = -report.warmups; i < n; i++) {
    const start = performance.now();
    await action();
    if (i >= 0) samples.push(Number((performance.now() - start).toFixed(3)));
  }
  const sorted = samples.toSorted((a, b) => a - b);
  timings[label] = {
    median: sorted[Math.floor(n / 2)],
    min: sorted[0],
    max: sorted.at(-1),
    samples,
  };
}
const client = new Client({ name: "local-perf", version: "1" });
try {
  const api = await import(pathToFileURL(join(dist, "index.js")));
  report.version = api.VERSION;
  const knowledge = await api.registry();
  report.registry_entries = knowledge.data.entries.length;
  const project = new api.ProjectStore(root);
  await project.init("en");
  const graph = {
    schema_version: "1.0",
    nodes: Array.from({ length: 300 }, (_, i) => ({
      id: "n" + i,
      label: "Node " + i,
      type: "Mechanic",
    })),
    edges: Array.from({ length: 299 }, (_, i) => ({
      from: "n" + i,
      to: "n" + (i + 1),
      type: "Requires",
    })),
  };
  const preview = await project.updateGraph(graph, false);
  await project.updateGraph(graph, true, preview.expected_sha256);
  const model = {
    id: "benchmark",
    seed: 1,
    steps: 1000,
    initial: Object.fromEntries(
      Array.from({ length: 24 }, (_, i) => ["r" + i, 1]),
    ),
    processes: [
      { id: "loop", inputs: { r0: 1 }, outputs: { r0: 1 }, limit: 500 },
    ],
  };
  for (let i = 0; i < 8; i++) {
    const dir = join(root, "source" + i);
    await mkdir(dir);
    for (let j = 0; j < 16; j++)
      await writeFile(join(dir, j + ".ts"), "//" + "x".repeat(16381) + "\n");
  }
  await measure(
    "cli_version",
    async () => {
      const { stdout } = await exec(
        process.execPath,
        [join(dist, "cli/index.js"), "--version"],
        { env, cwd: root, timeout: 15000 },
      );
      assert.equal(stdout.trim(), api.VERSION);
    },
    5,
  );
  await measure("knowledge_search", () =>
    assert.ok(knowledge.search("choice", { limit: 10 }).length > 0),
  );
  await measure("graph_validate", () =>
    assert.equal(api.validateGraph(graph).edges.length, 299),
  );
  await measure("systems", () =>
    assert.equal(api.analyseSystems(graph).feedback_components.length, 0),
  );
  await measure("simulate", () =>
    assert.equal(api.simulate(model).executions.loop, 500000),
  );
  await measure("scan", async () => {
    const r = await api.scan(root);
    assert.equal(r.files.length, 128);
    assert.equal(r.bytes, 2097152);
  });
  await measure("project_context", async () =>
    assert.equal((await project.context()).graph.nodes.length, 300),
  );
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(dist, "mcp/index.js")],
    env,
    cwd: root,
    stderr: "inherit",
  });
  const start = performance.now();
  await client.connect(transport);
  report.stdio_connect_ms = Number((performance.now() - start).toFixed(3));
  const call = async (name, args = {}) => {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError, name + " returned an error");
    return result.structuredContent.result;
  };
  const context = async () =>
    assert.equal(
      (await call("ludoscope_project_context")).graph.nodes.length,
      300,
    );
  const simulation = async () =>
    assert.equal(
      (await call("ludoscope_simulate_system", { model })).executions.loop,
      500000,
    );
  await measure("stdio_context", context);
  await measure("stdio_simulate", simulation);
  await measure("stdio_pair", () => Promise.all([simulation(), simulation()]));
  const contextMs = [];
  await measure("stdio_mixed", async () => {
    const begin = performance.now();
    await Promise.all([
      simulation(),
      context().then(() =>
        contextMs.push(+(performance.now() - begin).toFixed(3)),
      ),
    ]);
  });
  report.context_during_simulation_ms = contextMs.slice(report.warmups);
  if (process.platform === "linux" && transport.pid) {
    const status = await readFile(
      "/proc/" + transport.pid + "/status",
      "utf8",
    ).catch(() => "");
    const peak = /^VmHWM:\s+(\d+) kB$/m.exec(status);
    if (peak) report.stdio_peak_rss_kib = Number(peak[1]);
  }
  report.driver_peak_rss_kib = process.resourceUsage().maxRSS;
  if (process.argv[3] === "--limits")
    report.boundaries = await checkLimits(api, project);
  console.log(JSON.stringify(report, null, 2));
} finally {
  try {
    await client.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

// Separate from all timed samples and RSS measurements.
async function checkLimits(api, project) {
  const block = " ".repeat(2 * 1024 * 1024);
  const bytesDir = join(root, "bytes");
  await mkdir(bytesDir);
  for (let i = 0; i < 10; i++)
    await writeFile(join(bytesDir, i + ".ts"), block);
  await writeFile(join(bytesDir, "large.ts"), block + " ");
  const exact = await api.scan(bytesDir);
  assert.equal(exact.bytes, 20 * 1024 * 1024);
  assert.deepEqual(exact.skipped, ["large.ts"]);
  await writeFile(join(bytesDir, "extra.ts"), "x");
  await assert.rejects(api.scan(bytesDir), /20 MiB/);
  const depthDir = join(root, "depth");
  const path25 = join(depthDir, ...Array(25).fill("a"));
  await mkdir(path25, { recursive: true });
  await api.scan(depthDir);
  await mkdir(join(path25, "b"));
  await assert.rejects(api.scan(depthDir), /nesting exceeds 25/);
  const entriesDir = join(root, "entries");
  await mkdir(entriesDir);
  for (let i = 0; i < 10000; i += 25)
    await Promise.all(
      Array.from({ length: 25 }, (_, j) =>
        writeFile(join(entriesDir, i + j + ".bin"), ""),
      ),
    );
  await api.scan(entriesDir);
  await writeFile(join(entriesDir, "extra.bin"), "");
  await assert.rejects(api.scan(entriesDir), /10,000 entries/);
  const decisions = join(root, ".ludoscope", "decisions");
  await mkdir(decisions, { recursive: true });
  const fixture = (i) =>
    JSON.stringify({
      id: "d" + i,
      problem: "fixture",
      context: "",
      alternatives: ["a"],
      chosen: "a",
      rationale: "test",
      consequences: [],
      mechanics: [],
      revisit_when: [],
      date: "2026-01-01T00:00:00Z",
      status: "approved",
    });
  for (let i = 0; i < 10; i++)
    await writeFile(
      join(decisions, i + ".json"),
      fixture(i).padEnd(block.length),
    );
  assert.equal((await project.context()).decisions.length, 10);
  await writeFile(join(decisions, "extra.json"), fixture(10));
  await assert.rejects(project.context(), /20 MiB/);
  return {
    scan_mib: 20,
    skipped_above_mib: 2,
    depth: 25,
    entries: 10000,
    decision_context_mib: 20,
  };
}
