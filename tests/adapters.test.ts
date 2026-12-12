import { compareFactoryLoad } from "../src/analysis/adapters.js";
import { describe, it, expect } from "vitest";
import {
  kineticsAdapter,
  tailoringAdapter,
  recipeDrift,
} from "../src/analysis/adapters.js";
import { createHash } from "node:crypto";
const ref = { path: "data/own.txt", revision: "a".repeat(40) };
const synthetic = `craftRecipe Cart
{
    time = 7,
    OnCreate = Garden.extra,
    NeedToBeLearn = true,
    inputs
    {
        item 2 [Garden.Wood;Garden.Bamboo],
        item 1 [Garden.Saw] mode:keep,
    }
    outputs
    {
        item 1 Garden.Cart,
    }
}`;
const inspect = (text: string) =>
  tailoringAdapter.inspect(Buffer.from(text), ref);
describe("bounded game declarations", () => {
  it("binds exact bytes, alternatives, tools, callbacks and source range", () => {
    const source = "\r\n" + synthetic.replaceAll("\n", "\r\n");
    const { recipes, unsupported } = inspect(source);
    expect(unsupported).toEqual([]);
    expect(recipes).toMatchObject([
      {
        binding: {
          ...ref,
          lines: { start: 2, end: 16 },
          sha256: createHash("sha256").update(source).digest("hex"),
          symbol: "Cart",
          method: "pz.craftRecipe.literal.v1",
        },
        time: 7,
        ingredients: [
          {
            count: 2,
            alternatives: ["Garden.Wood", "Garden.Bamboo"],
            kept: false,
          },
          { count: 1, alternatives: ["Garden.Saw"], kept: true },
        ],
        products: [{ count: 1, item: "Garden.Cart" }],
        learn: true,
        callback: "Garden.extra",
      },
    ]);
  });
  it("distinguishes declaration changes from source movement and lost extraction", () => {
    const base = inspect(synthetic);
    expect(recipeDrift(base, inspect("\n\n" + synthetic))).toEqual([]);
    const revised = inspect(
      synthetic.replace("item 2", "item 9").replace("time = 7", "time = 3"),
    );
    expect(recipeDrift(base, revised)).toMatchObject([
      { status: "changed_declaration", changed: ["time", "ingredients"] },
    ]);
    for (const input of [
      "item 1 tags[base:wood]",
      "item -2 [Garden.Wood]",
      "item 1 [*]",
      "item 1 [Garden.Wood] flags[Special]",
    ]) {
      const skipped = inspect(
        synthetic.replace("item 2 [Garden.Wood;Garden.Bamboo]", input),
      );
      expect(skipped.recipes).toHaveLength(0);
      expect(skipped.unsupported).toHaveLength(1);
      expect(recipeDrift(base, skipped)).toMatchObject([
        { status: "lost_binding", after: null },
      ]);
    }
  });
  it("rejects malformed, ambiguous or oversized snapshots", () => {
    for (const input of [
      synthetic + "\n" + synthetic,
      synthetic.slice(0, -1),
      synthetic.replace("item 2", "item 1000001"),
      "/*\n" + synthetic + "\n*/",
      "a".repeat(2049) + "\n" + synthetic,
    ]) {
      expect(() => inspect(input)).toThrow();
    }
    expect(() => tailoringAdapter.inspect(Buffer.from([0xff]), ref)).toThrow();
    expect(() =>
      tailoringAdapter.inspect(Buffer.from(synthetic), {
        ...ref,
        path: "../other.txt",
      }),
    ).toThrow();
    expect(() =>
      tailoringAdapter.inspect(Buffer.from(synthetic), {
        ...ref,
        revision: "HEAD",
      }),
    ).toThrow();
  });
  it("never interprets C# branches or implied literal values", () => {
    for (const snippet of [
      "#if DEBUG\n#endif",
      "/* opaque */",
      "class Empty {}",
      "// literal value 12",
      'string x = "input";',
    ]) {
      expect(() =>
        kineticsAdapter.inspect(Buffer.from(snippet), ref),
      ).toThrow();
    }
  });
});

it("compares load at the exact limit, with overload and a reversed shaft", () => {
  const v = {
    rpm: 10,
    gear_input: 3,
    gear_output: 3,
    mill_load: 4,
    belt_load: 1,
    capacity: 40,
    progress_divisor: 5,
    mill_threshold: 2,
    transport_divisor: 10,
  };
  const setup = { wheels: 1, mills: 1, belts: 0 };
  expect(compareFactoryLoad(v, setup)).toMatchObject({
    demand: 40,
    overloaded: false,
    ideal_flour_per_second: 1,
  });
  expect(compareFactoryLoad(v, { ...setup, belts: 1 })).toMatchObject({
    demand: 50,
    overloaded: true,
    signed_rpm: 0,
    ideal_flour_per_second: 0,
  });
  expect(
    compareFactoryLoad(v, { ...setup, mills: 3, drive: "small_to_large" }),
  ).toMatchObject({ demand: 40, signed_rpm: -10 / 3, overloaded: false });
  expect(
    compareFactoryLoad(v, { ...setup, wheels: 3, drive: "large_to_small" }),
  ).toMatchObject({ demand: 120, signed_rpm: -30, overloaded: false });
  expect(() => compareFactoryLoad({ ...v, rpm: NaN }, setup)).toThrow();
  expect(() =>
    compareFactoryLoad(v, { ...setup, mills: 127, drive: "small_to_large" }),
  ).toThrow();
});
