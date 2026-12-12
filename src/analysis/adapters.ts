import { createHash } from "node:crypto";
import { z } from "zod";
import { ensure } from "../core/errors.js";
import { MAX_FILE } from "../core/files.js";

/** A revision supplied here is a caller's assertion, never a Git attestation. */
const Reference = z.strictObject({
  path: z
    .string()
    .max(512)
    .regex(/^[A-Za-z0-9_.\/-]+$/)
    .refine((path) =>
      path.split("/").every((p) => p && p !== "." && p !== ".."),
    ),
  hypothetical: z.boolean().optional(),
  revision: z.string().regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/),
});
export type SourceReference = z.infer<typeof Reference>;
export type RuleBinding = SourceReference & {
  sha256: string;
  method: string;
  symbol: string;
  lines: { start: number; end: number };
};
export interface DeclarationAdapter<T> {
  readonly method: string;
  inspect(bytes: Uint8Array, ref: SourceReference): T;
}
function snapshot(bytes: Uint8Array, ref: SourceReference, method: string) {
  ensure(
    bytes instanceof Uint8Array && bytes.length > 0 && bytes.length <= MAX_FILE,
    "SIZE",
    "Expected up to 2 MiB of UTF-8",
  );
  const source = {
    ...Reference.parse(ref),
    method,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
  const text = new TextDecoder("utf8", { fatal: true }).decode(bytes);
  ensure(
    !/[\0\u2028\u2029]|\r(?!\n)/.test(text),
    "FORMAT",
    "Unsupported line or NUL character",
  );
  const rows = text.split(/\r?\n/);
  ensure(
    rows.length <= 25000 && rows.every((row) => row.length <= 2048),
    "SIZE",
    "Too many or long lines",
  );
  function bind(symbol: string, first: number, last: number): RuleBinding {
    return { ...source, symbol, lines: { start: first + 1, end: last + 1 } };
  }
  return { rows: rows.map((row) => row.trim()), bind };
}
function positive(value: string) {
  const n = Number(value);
  ensure(
    Number.isSafeInteger(n) && n > 0 && n <= 1000000,
    "RANGE",
    "Invalid positive integer literal",
  );
  return n;
}
type Ingredient = { count: number; alternatives: string[]; kept: boolean };
export type RecipeFact = {
  binding: RuleBinding;
  time: number;
  ingredients: Ingredient[];
  products: { count: number; item: string }[];
  learn: boolean;
  skill: string | null;
  callback: string | null;
  tags: string[];
  xpAward: string | null;
  category: string | null;
  timedAction: string | null;
};
export type RecipeReport = {
  recipes: RecipeFact[];
  unsupported: RuleBinding[];
};

/** One deliberately narrow grammar. A skipped recipe contributes no partial edges. */
function recipeBody(
  body: string[],
  binding: RuleBinding,
): RecipeFact | undefined {
  const fields = new Map<string, string>();
  let i = 0;
  while (i < body.length && body[i] !== "inputs") {
    const match =
      /^(time|Tags|category|timedAction|NeedToBeLearn|SkillRequired|xpAward|OnCreate)\s*=\s*([\w.;:]+),$/.exec(
        body[i++],
      );
    if (!match || fields.has(match[1])) return;
    fields.set(match[1], match[2]);
  }
  const time = fields.get("time");
  const learn = fields.get("NeedToBeLearn") ?? "false";
  if (!time || !/^\d+$/.test(time) || !["false", "true"].includes(learn))
    return;
  if (body[i++] !== "inputs" || body[i++] !== "{") return;
  const ingredients: Ingredient[] = [];
  while (i < body.length && body[i] !== "}") {
    const part = /^item\s+([0-9]+)\s+\[([\w.;]+)\]( mode:keep)?,$/.exec(
      body[i++],
    );
    if (!part) return;
    const alternatives = part[2].split(";");
    if (!alternatives.every((x) => /^\w+\.\w+$/.test(x))) return;
    ingredients.push({
      count: positive(part[1]),
      alternatives,
      kept: !!part[3],
    });
  }
  if (body[i++] !== "}" || body[i++] !== "outputs" || body[i++] !== "{") return;
  const products: RecipeFact["products"] = [];
  while (i < body.length && body[i] !== "}") {
    const product = /^item\s+([0-9]+)\s+(\w+\.\w+),$/.exec(body[i++]);
    if (!product) return;
    products.push({ count: positive(product[1]), item: product[2] });
  }
  if (
    !ingredients.length ||
    !products.length ||
    body[i++] !== "}" ||
    i !== body.length
  )
    return;
  return {
    binding,
    time: positive(time),
    ingredients,
    products,
    learn: learn === "true",
    xpAward: fields.get("xpAward") ?? null,
    category: fields.get("category") ?? null,
    timedAction: fields.get("timedAction") ?? null,
    skill: fields.get("SkillRequired") ?? null,
    callback: fields.get("OnCreate") ?? null,
    tags: fields.get("Tags")?.split(";") ?? [],
  };
}
export const tailoringAdapter: DeclarationAdapter<RecipeReport> = {
  method: "pz.craftRecipe.literal.v1",
  inspect(bytes, ref) {
    const { rows, bind } = snapshot(bytes, ref, this.method);
    const recipes: RecipeFact[] = [],
      unsupported: RuleBinding[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < rows.length; i++) {
      // No multi-line comments or quoted strings in this line-oriented profile.
      const row = rows[i].replace(/\/\*[^*]*\*\//g, " ").trim();
      ensure(!/\/\*|\*\/|"/.test(row), "FORMAT", "Unsupported text construct");
      if (!/^craftRecipe\b/.test(row)) continue;
      const symbol = /^craftRecipe\s+([\w() '-]{1,128})$/.exec(row)?.[1];
      ensure(
        symbol && !seen.has(symbol) && seen.size < 512 && rows[i + 1] === "{",
        "FORMAT",
        "Ambiguous or unsupported recipe declaration",
      );
      seen.add(symbol);
      const start = i;
      let depth = 1;
      i += 2;
      for (; i < rows.length; i++) {
        const token = rows[i];
        ensure(
          !/\/\*|\*\/|"|^craftRecipe\b/.test(token) && i - start < 256,
          "FORMAT",
          "Malformed recipe",
        );
        if (token === "{") depth++;
        if (token === "}") {
          depth--;
          if (depth === 0) break;
        }
      }
      ensure(depth === 0, "FORMAT", "Unclosed recipe");
      const binding = bind(symbol, start, i);
      const recipe = recipeBody(
        rows.slice(start + 2, i).filter(Boolean),
        binding,
      );
      if (recipe) recipes.push(recipe);
      else unsupported.push(binding);
    }
    ensure(seen.size > 0, "FORMAT", "No craftRecipe declarations");
    return { recipes, unsupported };
  },
};

export type KineticsReport = Record<
  | "gear_input"
  | "gear_output"
  | "buffer"
  | "rpm"
  | "mill_load"
  | "belt_load"
  | "capacity"
  | "progress_divisor"
  | "mill_threshold"
  | "transport_divisor",
  { binding: RuleBinding; value: number }
>;
/** Syntactic literal bindings only, no evaluation of arbitrary C#. */
export const kineticsAdapter: DeclarationAdapter<KineticsReport> = {
  method: "csharp.factory.literal.v1",
  inspect(bytes, ref) {
    const { rows, bind } = snapshot(bytes, ref, this.method);
    ensure(
      !rows.some(
        (row) =>
          /["'#]/.test(row.replace(/\/\/.*$/, "")) ||
          row.includes("/*") ||
          row.includes("*/"),
      ),
      "FORMAT",
      "Unsupported C# lexical context",
    );
    function literal(symbol: string, pattern: RegExp, group = 1) {
      const hits = rows.flatMap((row, index) => {
        const m = pattern.exec(row);
        return m
          ? [{ binding: bind(symbol, index, index), value: positive(m[group]) }]
          : [];
      });
      ensure(
        hits.length === 1,
        "FORMAT",
        "Missing or ambiguous literal: " + symbol,
      );
      return hits[0];
    }
    const loads =
      /^\(m\.Kind == MachineKind\.Mill \? (\d+) : m\.Kind == MachineKind\.Belt \? (\d+) : 0\)\);$/;
    return {
      gear_input: literal(
        "Factory.Ratio.input",
        /^return -\(a\.Kind == MachineKind\.LargeCog \? (\d+)\.0 : 1\.0\) \/$/,
      ),
      gear_output: literal(
        "Factory.Ratio.output",
        /^\(b\.Kind == MachineKind\.LargeCog \? (\d+)\.0 : 1\.0\);$/,
      ),
      buffer: literal(
        "Machine.BufferLimit",
        /^public const int BufferLimit = (\d+);$/,
      ),
      rpm: literal(
        "Factory.Solve.initialSpeed",
        /^speeds\[sources\[0\]\] = (\d+); q\.Enqueue\(sources\[0\]\);$/,
      ),
      mill_load: literal("Factory.Solve.stress.mill", loads),
      belt_load: literal("Factory.Solve.stress.belt", loads, 2),
      capacity: literal(
        "Factory.Solve.overloaded",
        /^bool overloaded = stress > sources\.Count \* (\d+);$/,
      ),
      progress_divisor: literal(
        "Factory.Tick.progress",
        /^m\.Progress \+= seconds \* Math\.Abs\(m\.Rpm\) \/ (\d+);$/,
      ),
      mill_threshold: literal(
        "Factory.Tick.threshold",
        /^if \(m\.Progress >= (\d+)\)$/,
      ),
      transport_divisor: literal(
        "Factory.Tick.transport",
        /^a\.Transport = Math\.Min\(1, a\.Transport \+ seconds \* Math\.Abs\(a\.Rpm\) \/ (\d+)\);$/,
      ),
    };
  },
};

/** Compares extracted fields only. An absent binding can be an unsupported declaration. */
export function recipeDrift(previous: RecipeReport, current: RecipeReport) {
  function index(report: RecipeReport) {
    return new Map(
      report.recipes.map(({ binding, ...fields }) => [
        binding.symbol,
        { binding, fields },
      ]),
    );
  }
  const before = index(previous),
    after = index(current);
  return [...new Set([...before.keys(), ...after.keys()])].flatMap((symbol) => {
    const a = before.get(symbol),
      b = after.get(symbol);
    const changed =
      a && b
        ? (Object.keys(a.fields) as (keyof typeof a.fields)[]).filter(
            (key) =>
              JSON.stringify(a.fields[key]) !== JSON.stringify(b.fields[key]),
          )
        : [];
    if (a && b && !changed.length) return [];
    return [
      {
        symbol,
        before: a?.binding ?? null,
        after: b?.binding ?? null,
        status: !a
          ? "new_binding"
          : !b
            ? "lost_binding"
            : "changed_declaration",
        changed,
      },
    ];
  });
}

const FactoryParameters = z.strictObject({
  rpm: z.int().min(1).max(1000),
  mill_load: z.int().min(1).max(1000),
  belt_load: z.int().min(1).max(1000),
  capacity: z.int().min(1).max(1000000),
  progress_divisor: z.int().min(1).max(1000),
  mill_threshold: z.int().min(1).max(1000),
  transport_divisor: z.int().min(1).max(1000),
  gear_input: z.int().min(1).max(100),
  gear_output: z.int().min(1).max(100),
});
const FactoryLayout = z.strictObject({
  wheels: z.int().min(1).max(128),
  mills: z.int().min(0).max(128),
  belts: z.int().min(0).max(128),
  drive: z
    .enum(["direct", "large_to_small", "small_to_large"])
    .default("direct"),
});

/** Idealized common shaft. All consumers downstream of at most one gear pair.
 * Compare integer cross-products before dividing so exact capacity is admitted.
 */
export function compareFactoryLoad(
  inputs: z.input<typeof FactoryParameters>,
  layout: z.input<typeof FactoryLayout>,
) {
  const v = FactoryParameters.parse(inputs);
  const { wheels, mills, belts, drive } = FactoryLayout.parse(layout);
  ensure(
    wheels + mills + belts + (drive === "direct" ? 0 : 2) <= 128,
    "SIZE",
    "Factory exceeds 128 machines",
  );
  const numerator = v.rpm * (drive === "large_to_small" ? v.gear_input : 1);
  const denominator = drive === "small_to_large" ? v.gear_output : 1;
  const demandUnits = numerator * (v.mill_load * mills + v.belt_load * belts);
  const capacity = v.capacity * wheels;
  const overloaded = demandUnits > capacity * denominator;
  const speed = numerator / denominator;
  return {
    wheels,
    mills,
    belts,
    drive,
    demand: demandUnits / denominator,
    capacity,
    overloaded,
    signed_rpm: overloaded ? 0 : drive === "direct" ? speed : -speed,
    ideal_flour_per_second: overloaded
      ? 0
      : (mills * speed) / (v.progress_divisor * v.mill_threshold),
    nominal_seconds_per_belt_step:
      overloaded || !belts ? null : v.transport_divisor / speed,
  };
}
