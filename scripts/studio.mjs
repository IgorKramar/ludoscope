import { rolldown } from "rolldown";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const read = (file) => readFile(file, "utf8");
const bundle = await rolldown({
  input: "studio/compute.mjs",
  platform: "browser",
  resolve: { alias: { "csv-parse/sync": "csv-parse/browser/esm/sync" } },
});
const { output } = await bundle.generate({ format: "iife", minify: true });
await bundle.close();
if (output.length !== 1) throw Error("Studio worker must be self-contained");
const data = { worker: output[0].code };
for (const [id, path] of Object.entries({
  workshop: "examples/lab/workshop.json",
  knowledge: "knowledge/registry.json",
  map: "examples/lab/map.json",
  curve: "examples/lab/curve.json",
  study: "examples/lab/study.json",
}))
  data[id] = JSON.parse(await read(path));
const script =
  "const bundleData=" +
  JSON.stringify(data).replaceAll("<", "\\u003c") +
  ";\n" +
  (await read("studio/app.mjs"));
const hash = createHash("sha256").update(script).digest("base64");
const licenses = (
  await Promise.all(
    [
      "LICENSE",
      "node_modules/zod/LICENSE",
      "node_modules/csv-parse/LICENSE",
    ].map(read),
  )
)
  .join("\n")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;");
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; worker-src blob:; base-uri 'none'; form-action 'none'"><title>LUDOSCOPE · Design Studio</title><style>${await read("studio/theme.css")}</style><body><pre hidden>${licenses}</pre><main></main><script>${script}</script></body></html>`;
await writeFile("dist/studio.html", html);
