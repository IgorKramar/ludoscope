import { describe, it, expect } from "vitest";
import { mkdir, mkdtemp, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  KnowledgeRegistry,
  registry,
  projectRegistry,
} from "../src/core/knowledge.js";
import { selectLenses } from "../src/core/lenses.js";
import { invoke } from "../src/core/operations.js";
import { ProjectStore } from "../src/project/store.js";
import { terms } from "../src/core/retrieval.js";

describe("evidence and contextual inquiry", () => {
  it("keeps all protocols separate from their underlying reference material", async () => {
    const k = await registry();
    for (const entry of k.data.entries.filter((e) => e.kind === "Lens")) {
      expect(entry.inquiry, entry.id).toBeDefined();
      expect(entry.verification_status).toBe("EXPERT_INFERENCE");
    }
    const data = structuredClone(k.data);
    const paper = data.sources.find((s) => s.id === "source.sdt_games_2006")!;
    expect(paper.provenance?.coverage).toBe("abstract");
    paper.provenance!.coverage = "bibliography";
    expect(() => new KnowledgeRegistry(data)).toThrow();
    paper.provenance = undefined;
    expect(() => new KnowledgeRegistry(data)).toThrow();
    const wrong = structuredClone(k.data);
    wrong.entries.find(
      (e) => e.id === "knowledge.lens_input_route",
    )!.verification_status = "VERIFIED_SOURCE";
    expect(() => new KnowledgeRegistry(wrong)).toThrow(/inquir/i);
  });
  it("keeps manual order, project filters and system requirements", async () => {
    const k = await registry();
    const context = {
      query: "",
      system: "Tutorial",
      lens_ids: ["knowledge.lens_expiry", "knowledge.lens_signal_pair"],
    };
    expect(selectLenses(k, context).map((e) => e.id)).toEqual(context.lens_ids);
    for (const patch of [
      { disabled_sources: ["source.wcag22"] },
      { disabled_schools: ["ludoscope_original_lens"] },
      { limit: 1 },
      { lens_ids: ["knowledge.web_gesture"] },
      { lens_ids: ["knowledge.lens_generator_contract"] },
      { lens_ids: [context.lens_ids[0], context.lens_ids[0]] },
    ])
      expect(() => selectLenses(k, { ...context, ...patch })).toThrow();
    expect(
      selectLenses(k, {
        ...context,
        lens_ids: ["knowledge.lens_generator_contract"],
        system_types: ["procedural"],
      }),
    ).toHaveLength(1);
    expect(
      terms("constructor __proto__").every((t) => typeof t === "string"),
    ).toBe(true);
  });
  it("ranks only topical matches and explains the choice through the operation contract", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "ludo-inquiry-"));
    try {
      const store = new ProjectStore(root);
      await store.init();
      const request = {
        query: "доступность",
        system: "Map",
        language: "en",
        audience: "motor",
        platform: "mobile",
        author_goals: ["gesture"],
        limit: 1,
      };
      const response = await invoke("ludoscope_get_lenses", request, store);
      expect(response).toMatchObject([
        {
          id: "knowledge.lens_input_route",
          relevance: {
            reasons: expect.arrayContaining([
              "Audience · motor",
              "Platform · mobile",
              "Intent · gesture",
            ]),
          },
        },
      ]);
      const k = await registry();
      expect(
        selectLenses(k, {
          ...request,
          language: "ru",
          query: "монетизация",
          author_goals: [],
        })[0]?.id,
      ).toBe("knowledge.lens_wallet_gap");
      expect(
        selectLenses(k, {
          ...request,
          language: "ru",
          query: "no_topic_6289",
          author_goals: [],
        }),
      ).toEqual([]);
      const old = structuredClone(k.data);
      old.schema_version = "1.0";
      old.entries = [
        {
          ...old.entries[0],
          id: "knowledge.legacy",
          source_ids: ["source.legacy"],
          description: "Unique text of a synthetic legacy claim",
          related_entry_ids: [],
          conflicting_entry_ids: [],
        },
      ];
      old.sources = [
        { ...old.sources[0], id: "source.legacy", provenance: undefined },
      ];
      await mkdir(path.join(root, ".ludoscope/knowledge"));
      await writeFile(
        path.join(root, ".ludoscope/knowledge/legacy.registry.json"),
        JSON.stringify(old),
      );
      const merged = await projectRegistry(root);
      expect(merged.get(["knowledge.legacy"]).missing_ids).toEqual([
        "knowledge.legacy",
      ]);
      expect(merged.get(["knowledge.web_gesture"]).entries).toHaveLength(1);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
