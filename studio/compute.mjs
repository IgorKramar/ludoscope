import { runLab } from "../dist/simulation/lab.js";
import {
  summarizeStudy,
  importStudyCsv,
  compareProgression,
} from "../dist/analysis/research.js";
import { inspectMap } from "../dist/analysis/map.js";
self.onmessage = ({ data: { mode, text, origin, unit } }) => {
  try {
    const input =
      mode === "csv" ? importStudyCsv(text, origin, unit) : JSON.parse(text);
    const result =
      mode === "lab"
        ? runLab(input)
        : mode === "map"
          ? inspectMap(input)
          : mode === "curve"
            ? compareProgression(input)
            : summarizeStudy(input);
    if (JSON.stringify(result).length > 4_000_000)
      throw Error("Result exceeds 4 MB");
    self.postMessage({ result });
  } catch (e) {
    self.postMessage({ error: e.message.slice(0, 600) });
  }
};
