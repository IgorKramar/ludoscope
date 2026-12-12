import { z } from "zod";
import { Graph, Id } from "../core/schemas.js";
import { ensure } from "../core/errors.js";
export const MapInput = z.strictObject({
  graph: Graph,
  previous: Graph.optional(),
  changed: Id.optional(),
});
const list = z.array(z.string());
export const MapReport = z.strictObject({
  isolated: list,
  missing: list,
  cycles: z.array(list),
  possible_impact: list,
  added: list,
  removed: list,
  modified: list,
  limitations: list,
});
// Direction models the possible propagation of a change, not the grammar of the link.
export function inspectMap(input: unknown) {
  const { graph, previous, changed } = MapInput.parse(input);
  const index = (g: z.infer<typeof Graph>) => {
    const entries = new Map<string, string>();
    for (const n of g.nodes) {
      ensure(!entries.has(n.id), "DUPLICATE", n.id);
      entries.set(n.id, JSON.stringify(n));
    }
    for (const e of g.edges) {
      const key = [e.from, e.type, e.to].join(":");
      ensure(!entries.has(key), "DUPLICATE", key);
      entries.set(key, JSON.stringify(e));
    }
    return entries;
  };
  const now = index(graph),
    old = previous ? index(previous) : now;
  const ids = new Set(graph.nodes.map((n) => n.id)),
    connected = new Set<string>(),
    missing = new Set<string>();
  const adjacency = new Map<string, string[]>(),
    prereqs = new Map<string, string[]>();
  function add(m: Map<string, string[]>, a: string, b: string) {
    if (!m.has(a)) m.set(a, []);
    m.get(a)!.push(b);
  }
  for (const e of graph.edges) {
    for (const id of [e.from, e.to]) if (!ids.has(id)) missing.add(id);
    if (!ids.has(e.from) || !ids.has(e.to)) continue;
    connected.add(e.from);
    connected.add(e.to);
    const req = ["Requires", "DependsOn"].includes(e.type);
    if (req) add(prereqs, e.from, e.to);
    if (req || ["Consumes", "ConflictsWith", "CompetesWith"].includes(e.type))
      add(adjacency, e.to, e.from);
    if (!req) add(adjacency, e.from, e.to);
  }
  const seen = new Set<string>(),
    cycles: string[][] = [],
    active = new Map<string, number>();
  for (const start of ids) {
    if (seen.has(start)) continue;
    const stack = [{ id: start, i: 0 }];
    while (stack.length) {
      const frame = stack.at(-1)!;
      active.set(frame.id, stack.length - 1);
      seen.add(frame.id);
      const to = prereqs.get(frame.id)?.[frame.i++];
      if (!to) {
        active.delete(frame.id);
        stack.pop();
        continue;
      }
      if (active.has(to) && cycles.length < 32)
        cycles.push([...stack.slice(active.get(to)).map((f) => f.id), to]);
      if (!seen.has(to)) stack.push({ id: to, i: 0 });
    }
  }
  const reach = new Set<string>();
  if (changed) {
    ensure(ids.has(changed), "REFERENCE", changed);
    reach.add(changed);
    for (const id of reach)
      for (const next of adjacency.get(id) ?? []) reach.add(next);
    reach.delete(changed);
  }
  return MapReport.parse({
    isolated: [...ids].filter((k) => !connected.has(k)),
    missing: [...missing],
    cycles,
    possible_impact: [...reach],
    added: [...now.keys()].filter((k) => !old.has(k)),
    removed: [...old.keys()].filter((k) => !now.has(k)),
    modified: [...now.keys()].filter(
      (k) => old.has(k) && now.get(k) !== old.get(k),
    ),
    limitations: [
      "At most 32 DFS back-edge witnesses for Requires/DependsOn. Impact reverses prerequisites and follows consumption, competition and conflict both ways. Structural candidates only.",
    ],
  });
}
