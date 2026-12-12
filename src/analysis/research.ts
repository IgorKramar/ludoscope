import { z } from "zod";
import { parse } from "csv-parse/sync";
import { Id, Document } from "../core/schemas.js";
import { ensure } from "../core/errors.js";

const scalar = z.number().finite().min(-1e100).max(1e100);
const Origin = z.enum(["simulation", "engineering_test", "human_playtest"]);
const Sample = z.strictObject({
  scenario: Id,
  subject: Id,
  metric: Id,
  value: scalar.nullable(),
});
export const Study = z.strictObject({
  origin: Origin,
  unit: z.string().trim().min(1).max(40),
  rows: z.array(Sample).min(1).max(10000),
});
const Distribution = z.strictObject({
  min: scalar,
  q25: scalar,
  median: scalar,
  q75: scalar,
  max: scalar,
});
export const StudyReport = z.strictObject({
  origin: Origin,
  unit: z.string(),
  participants: z.number().nullable(),
  subjects: z.number(),
  rows: z.number(),
  groups: z.array(
    z.strictObject({
      scenario: Id,
      metric: Id,
      rows: z.number(),
      missing: z.number(),
      measured_subjects: z.number(),
      distribution: Distribution.nullable(),
    }),
  ),
  limitations: z.array(z.string()),
});
function distribution(xs: number[]) {
  if (!xs.length) return null;
  xs.sort((a, b) => a - b);
  const q = (p: number) => {
    const x = p * (xs.length - 1),
      lo = Math.floor(x),
      f = x - lo;
    return xs[lo] * (1 - f) + xs[Math.ceil(x)] * f;
  };
  return {
    min: xs[0],
    q25: q(0.25),
    median: q(0.5),
    q75: q(0.75),
    max: xs.at(-1)!,
  };
}
export function summarizeStudy(input: unknown) {
  const s = Study.parse(input);
  const groups = new Map<string, typeof s.rows>();
  for (const row of s.rows) {
    const key = row.scenario + ":" + row.metric;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  const subjects = new Set(s.rows.map((r) => r.subject)).size;
  return StudyReport.parse({
    origin: s.origin,
    unit: s.unit,
    participants: s.origin === "human_playtest" ? subjects : null,
    subjects,
    rows: s.rows.length,
    groups: Array.from(groups.values(), (rows) => {
      const values = new Map<string, number[]>();
      let missing = 0;
      for (const r of rows) {
        if (r.value === null) {
          missing++;
          continue;
        }
        if (!values.has(r.subject)) values.set(r.subject, []);
        values.get(r.subject)!.push(r.value);
      }
      return {
        scenario: rows[0].scenario,
        metric: rows[0].metric,
        rows: rows.length,
        missing,
        measured_subjects: values.size,
        distribution: distribution(
          [...values.values()].map((xs) => distribution(xs)!.median),
        ),
      };
    }),
    limitations: [
      "Source declared by caller. Quartiles interpolate at p(n−1) across within-subject medians. Missing measurements excluded. Groups can overlap. No inference, causality or population estimate.",
    ],
  });
}
export function importStudyCsv(
  text: string,
  origin: z.infer<typeof Origin>,
  unit: string,
) {
  ensure(
    new TextEncoder().encode(text).length <= 1024 * 1024,
    "SIZE",
    "CSV exceeds 1 MiB",
  );
  const [header, ...data] = parse(text, {
    bom: true,
    skip_empty_lines: true,
    max_record_size: 2048,
    to: 10002,
  }) as string[][];
  ensure(
    JSON.stringify(header) ===
      JSON.stringify(["scenario", "subject", "metric", "value"]),
    "CSV",
    "Expected scenario,subject,metric,value",
  );
  return Study.parse({
    origin,
    unit,
    rows: data.map(([scenario, subject, metric, raw]) => {
      const value = raw.trim();
      ensure(
        !value || /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value),
        "CSV",
        "Expected decimal or missing value",
      );
      return { scenario, subject, metric, value: value ? Number(value) : null };
    }),
  });
}
const Count = z.number().int().min(0).max(1e6);
export const Progression = z.strictObject({
  stages: z
    .array(
      z.strictObject({
        id: Id,
        cost: Count,
        practice: Count,
        requires: z.array(Id).max(16),
        teaches: z.array(Id).max(16),
        reward: Count,
      }),
    )
    .min(1)
    .max(100),
  strategies: z
    .array(
      z.strictObject({
        id: Id,
        initial: Count,
        gain: Count,
        seconds_per_action: Count.min(1),
        skills: z.array(Id).max(100),
        budget_seconds: Count.optional(),
      }),
    )
    .min(1)
    .max(20),
});
export const ProgressionReport = z.strictObject({
  claim_type: z.literal("MODEL_RESULT"),
  curves: z.array(
    z.strictObject({
      strategy: Id,
      points: z.array(
        z.strictObject({
          stage: Id,
          blocked: z.enum(["skill", "resource", "time"]).nullable(),
          grind_actions: z.number().nullable(),
          elapsed_seconds: z.number(),
          balance: z.number(),
          action_delta: z.number().nullable(),
        }),
      ),
    }),
  ),
  limitations: z.array(z.string()),
});
export function compareProgression(input: unknown) {
  const { stages, strategies } = Progression.parse(input);
  for (const items of [stages, strategies])
    ensure(
      new Set(items.map((x) => x.id)).size === items.length,
      "DUPLICATE",
      "Repeated stage or strategy",
    );
  return ProgressionReport.parse({
    claim_type: "MODEL_RESULT",
    curves: strategies.map((s) => {
      let balance = s.initial,
        elapsed = 0,
        previous: number | null = null;
      const skills = new Set(s.skills),
        points = [];
      for (const stage of stages) {
        const gap = Math.max(0, stage.cost - balance);
        const grind = gap === 0 ? 0 : s.gain ? Math.ceil(gap / s.gain) : null;
        const actions = (grind ?? 0) + stage.practice;
        const next = elapsed + actions * s.seconds_per_action;
        ensure(
          Number.isSafeInteger(next),
          "OVERFLOW",
          "Time exceeds safe integer precision",
        );
        const blocked = stage.requires.some((k) => !skills.has(k))
          ? "skill"
          : grind === null
            ? "resource"
            : next > (s.budget_seconds ?? Infinity)
              ? "time"
              : null;
        if (!blocked) {
          elapsed = next;
          balance += (grind ?? 0) * s.gain + stage.reward - stage.cost;
          stage.teaches.forEach((k) => skills.add(k));
        }
        points.push({
          stage: stage.id,
          blocked,
          grind_actions: grind,
          elapsed_seconds: elapsed,
          balance,
          action_delta:
            previous === null || blocked ? null : actions - previous,
        });
        if (blocked) break;
        previous = actions;
      }
      return { strategy: s.id, points };
    }),
    limitations: [
      "One currency, fixed income, ordered stages. Blocked stages are not executed. Compare action counts with observed retries and recovery time. No estimate of perceived difficulty.",
    ],
  });
}
export function reviseSection(
  input: unknown,
  heading: string,
  expected: string,
  replacement: string,
) {
  z.tuple([
    z
      .string()
      .min(1)
      .max(200)
      .regex(/^[^\r\n]+$/),
    z.string().max(20000),
    z.string().max(20000),
  ]).parse([heading, expected, replacement]);
  const d = Document.parse(input);
  ensure(
    !/^(?: {0,3}(?:~~~|```|=+\s*$|-+\s*$)|[ \t]+#{1,2}(?:\s|$))/m.test(
      d.body + "\n" + replacement,
    ),
    "SECTION",
    "Ambiguous Markdown structure",
  );
  const lines = d.body.split("\n");
  const matches = lines.flatMap((line, i) =>
    line === "## " + heading ? [i] : [],
  );
  ensure(
    matches.length === 1 && !/^(?:~~~|```)/m.test(d.body),
    "SECTION",
    "Require one unambiguous level-two heading outside fenced documents",
  );
  const start = matches[0] + 1;
  let end = start;
  while (end < lines.length && !/^#{1,2}(?:\s|$)/.test(lines[end])) end++;
  ensure(
    lines.slice(start, end).join("\n") === expected &&
      !/^#{1,2}(?:\s|$)/m.test(replacement),
    "CONFLICT",
    "Section changed or replacement contains sibling heading",
  );
  lines.splice(start, end - start, replacement);
  return Document.parse({
    ...d,
    version: d.version + 1,
    status: "draft",
    body: lines.join("\n"),
    history: [...d.history, `v${d.version} → draft · ${heading}`],
  });
}
