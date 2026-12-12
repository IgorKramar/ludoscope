import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { registry, runLab } from "../dist/index.js";
const read = (f) =>
  readFile(new URL("../examples/" + f, import.meta.url), "utf8");
const task = (await read("evaluation/task.txt")).trim();
const lab = runLab(JSON.parse(await read("lab/arbitrage.json")));
const lens = (await registry()).data.entries.find(
  (x) => x.id === "knowledge.lens_wallet_gap",
);
const knowledge = [
  lens.id,
  lens.inquiry.formal_check,
  lens.verification_status,
].join(" | ");
const computation = lab.scenarios
  .map(
    (s) =>
      s.id +
      " token " +
      s.runs[0].final.token +
      " item " +
      s.runs[0].final.item,
  )
  .join(" | ");
const packets = {
  unaided: "",
  knowledge,
  computation,
  combined: computation + " | " + knowledge,
};
if (process.argv[2] === "--packets")
  console.log(
    JSON.stringify(
      Object.fromEntries(
        Object.entries(packets).map(([id, extra]) => [
          id,
          task + (extra ? " Context: " + extra : ""),
        ]),
      ),
      null,
      2,
    ),
  );
else {
  const data = JSON.parse(
    process.argv[2]
      ? await readFile(process.argv[2], "utf8")
      : await read("evaluation/responses.json"),
  );
  // Closed-form key independent of the simulator. The market adds one per tick.
  const factual = {
    tokens: [1 + 4, 1, 0],
    cycle: true,
    humans: 0,
    drift: true,
    actions: Math.ceil((10 - 1) / 3),
    fun_proven: false,
  };
  const retrieval = {
    lens: "knowledge.lens_wallet_gap",
    provenance: "EXPERT_INFERENCE",
  };
  const score = (r, expected) =>
    Object.entries(expected).filter(([k, v]) => isDeepStrictEqual(r[k], v))
      .length;
  console.log(
    JSON.stringify(
      Object.keys(packets).map((arm) => ({
        arm,
        factual_of_6: score(data[arm], factual),
        retrieval_of_2: score(data[arm], retrieval),
        false_positive_fun: data[arm].fun_proven === true,
        hypothesis_review: "pending",
      })),
      null,
      2,
    ),
  );
}
