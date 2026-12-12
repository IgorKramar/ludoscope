import { describe, it, expect } from "vitest";
import { readFile, mkdtemp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import {
  ProjectStore,
  isolated,
  runLab,
  inspectMap,
  importStudyCsv,
  summarizeStudy,
  reviseSection,
  compareProgression,
  compare,
  sensitivity,
  economy,
  procedural,
  narrative,
  evaluatePlaytest,
} from "../src/index.js";
const fixture = async (name: string) =>
  JSON.parse(await readFile("examples/lab/" + name + ".json", "utf8"));
describe("Research contracts", () => {
  it("preserves subject weighting, nulls and source separation", async () => {
    const sample = await fixture("study");
    for (const origin of ["engineering_test", "simulation", "human_playtest"]) {
      const r = summarizeStudy({ ...sample, origin });
      expect(r.participants).toBe(origin === "human_playtest" ? 3 : null);
      expect(r.groups[0]).toMatchObject({
        missing: 1,
        measured_subjects: 2,
        distribution: { min: 12, q25: 15, median: 18, q75: 21, max: 24 },
      });
    }
    expect(
      evaluatePlaytest(
        [1, 2].map((i) => ({
          participant: "p" + i,
          kind: "measurement",
          metric: "time",
          value: Number.MAX_VALUE,
        })),
      ).measurements.time.mean,
    ).toBe(Number.MAX_VALUE);
  });
  it("rejects malformed, oversized and ambiguous CSV, including generated fields", () => {
    const csv = (s: string) => importStudyCsv(s, "engineering_test", "ms");
    const prefix = "scenario,subject,metric,value\na,b,c,";
    expect(csv(prefix).rows[0].value).toBeNull();
    for (const s of [
      "0x20",
      "Infinity",
      "NaN",
      '"1,5"',
      "0e99999,0",
      "1e99999",
      '"',
      ...Array.from(
        { length: 64 },
        (_, i) => "x".repeat(i + 1) + '"'.repeat(i),
      ),
    ])
      expect(() => csv(prefix + s)).toThrow();
    expect(() =>
      csv("scenario,subject,metric,value\n" + "a,b,c,1\n".repeat(10001)),
    ).toThrow();
    expect(() => csv(prefix + "0".repeat(1024 * 1024))).toThrow();
  });
  it("models gates without spending on a blocked stage", async () => {
    const input = await fixture("curve");
    const { curves } = compareProgression(input);
    expect(curves[0].points.at(-1)).toMatchObject({
      elapsed_seconds: 188,
      grind_actions: 30,
      action_delta: 23,
    });
    expect(curves[1].points.at(-1)).toMatchObject({
      blocked: "time",
      balance: 2,
      elapsed_seconds: 60,
    });
    input.strategies[0].gain = 0;
    expect(compareProgression(input).curves[0].points[0].blocked).toBe(
      "resource",
    );
    input.stages[0].requires = ["later"];
    expect(compareProgression(input).curves[0].points[0].blocked).toBe("skill");
  });
  it("diagnoses missing endpoints, prerequisite cycles and structural edits without saving", async () => {
    const m = await fixture("map");
    expect(inspectMap(m).possible_impact).toContain("tool");
    m.previous = structuredClone(m.graph);
    m.graph.nodes[0].label = "Changed";
    for (const [from, to] of [
      ["ore", "mine"],
      ["mine", "ore"],
      ["mine", "missing"],
    ])
      m.graph.edges.push({ from, to, type: "Requires" });
    const r = inspectMap(m);
    expect(r.cycles).toEqual([["mine", "ore", "mine"]]);
    expect(r.modified).toEqual(["mine"]);
    expect(r.missing).toEqual(["missing"]);
    expect(r.added).toHaveLength(3);
  });
  it("revises only matching unambiguous sections in a new draft", () => {
    const d = {
      schema_version: "1.0",
      id: "doc",
      version: 1,
      type: "GameVision",
      language: "en",
      status: "approved",
      sources: [],
      links: [],
      history: [],
      body: "## One\nA\n## Two\nB",
    };
    expect(reviseSection(d, "One", "A", "C")).toMatchObject({
      version: 2,
      status: "draft",
      body: "## One\nC\n## Two\nB",
    });
    expect(d.status).toBe("approved");
    for (const body of [
      "## One\nZ",
      d.body + "\n## One",
      d.body + "\n ## Three",
    ])
      expect(() => reviseSection({ ...d, body }, "One", "A", "Z")).toThrow();
    expect(() => reviseSection(d, "One", "A", undefined as never)).toThrow();
  });
  it("rejects truncated outcomes and rounding artefacts", () => {
    const m = {
      id: "test",
      steps: 200,
      seed: 1,
      initial: { x: 0 },
      processes: [{ id: "make", inputs: {}, outputs: { x: 1 } }],
      invariants: Array.from({ length: 100 }, (_, i) => ({
        resource: "x",
        max: i * 0.001,
      })),
    };
    expect(() => compare(m, [1])).toThrow("Incomplete");
    expect(() => sensitivity(m, "make", [1])).toThrow("Incomplete");
    expect(
      economy({
        ...m,
        initial: { x: 0, y: 1, z: 1 },
        processes: [
          { id: "a", inputs: { y: 1 }, outputs: { x: 0.1 } },
          { id: "b", inputs: { z: 1 }, outputs: { x: 0.2 } },
          { id: "c", inputs: { x: 0.3 }, outputs: { y: 1, z: 1 } },
        ],
      }).gain_witnesses,
    ).toEqual([]);
  });
  it("keeps literal names safe and labels incomplete searches", () => {
    expect(() =>
      procedural({
        samples: [
          {
            id: "id",
            pattern: "__proto__",
            valid: true,
            reachable: true,
            solvable: true,
            resources: [],
          },
        ],
        required_resources: [],
      }),
    ).toThrow("Reserved pattern name");
    const event = { id: "e", requires: { constructor: true }, effects: {} };
    expect(() => narrative({ initial: {}, events: [event] })).toThrow();
    expect(
      narrative({
        initial: { flag: false },
        events: [
          { id: "on", requires: {}, effects: { flag: true } },
          { id: "next", requires: { flag: true }, effects: {} },
        ],
        max_states: 1,
      }),
    ).toMatchObject({ truncated: true, unreachable_events: [] });
    expect(
      procedural({
        samples: [
          {
            id: "s",
            pattern: "constructor",
            valid: true,
            reachable: true,
            solvable: true,
            resources: [],
          },
        ],
        required_resources: [],
      }).largest_pattern_share,
    ).toBe(1);
  });
  it("terminates workers on cancellation/deadline and frees slots", async () => {
    const data = await fixture("workshop"),
      op = "ludoscope_run_lab";
    const c = new AbortController(),
      first = isolated(op, data, c.signal),
      second = isolated(op, data, undefined, 1);
    const checks = [
      expect(first).rejects.toMatchObject({ name: "AbortError" }),
      expect(second).rejects.toThrow("deadline"),
      expect(isolated(op, data)).rejects.toThrow("already running"),
    ];
    c.abort();
    await Promise.all(checks);
    expect(await isolated(op, data)).toEqual(runLab(data));
    await expect(isolated("ludoscope_project_context", {})).rejects.toThrow(
      "Unsupported",
    );
    await expect(isolated(op, { x: "A".repeat(262145) })).rejects.toThrow(
      "256",
    );
  });
  it("keeps same-named independent projects distinct across sessions", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "scope-"));
    try {
      const ids = [];
      for (const dir of ["a", "b"]) {
        const target = path.join(root, dir, "game");
        await mkdir(target, { recursive: true });
        const p = await new ProjectStore(target).init("en");
        expect((await new ProjectStore(target).context()).profile.id).toBe(
          p.id,
        );
        ids.push(p.id);
      }
      expect(ids[0]).not.toBe(ids[1]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
it("publishes a single complete project when initializers race and leaves existing memory untouched", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "scope-"));
  try {
    const project = new ProjectStore(root);
    const attempts = await Promise.allSettled([project.init(), project.init()]);
    expect(attempts.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const initial = await project.context();
    await expect(project.init()).rejects.toThrow();
    expect(await project.context()).toEqual(initial);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
