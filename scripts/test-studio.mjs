import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { runLab } from "../dist/simulation/lab.js";
const browser = await chromium.launch({ args: ["--disable-dev-shm-usage"] });
try {
  const page = await browser.newPage({
    viewport: { width: 1376, height: 930 },
    offline: true,
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message.slice(0, 240));
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(0, 240));
  });
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  await page.goto(new URL("../dist/studio.html", import.meta.url).href);
  const shot = async (n) => {
    if (process.argv[2])
      await page.screenshot({
        path: path.join(process.argv[2], n + ".png"),
        fullPage: true,
      });
  };
  await page.waitForSelector("#resource");
  await shot("workshop");
  await page.selectOption("#resource", "ore");
  await page.click("#theme");
  await page.click("#lang");
  await page.waitForSelector("#resource");
  await shot("ore");
  const pending = page.waitForEvent("download");
  await page.click("#save");
  const downloaded = JSON.parse(
    await readFile(await (await pending).path(), "utf8"),
  );
  assert.deepEqual(downloaded, runLab(downloaded.input));
  await page.click("summary");
  await page.fill("textarea", "{}");
  await page.click("#run");
  await page.waitForFunction(
    () => document.querySelector("#error").textContent.length > 20,
  );
  assert.equal(await page.locator("#out table").count(), 0);
  await page.click('[data-tab="map"]');
  await page.waitForSelector("svg.map");
  assert.equal(await page.locator("svg.map line").count(), 5);
  await shot("map");
  await page.click('[data-node="forge"]');
  await page.waitForSelector('[data-node="forge"][aria-pressed=true]');
  await page.click('[data-tab="curve"]');
  await page.getByText("time", { exact: true }).waitFor();
  await page.click('[data-tab="study"]');
  await page.getByText("18", { exact: true }).waitFor();
  await page.setInputFiles("#file", {
    name: "test.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("scenario,subject,metric,value\na,one,t,13"),
  });
  await page.fill("#unit", "ms");
  await page.click("#run");
  await page.waitForSelector("td");
  await page.click('[data-tab="knowledge"]');
  await page.fill("#query", "wallet_gap");
  await page.waitForSelector(".entry");
  await page.setViewportSize({ width: 390, height: 820 });
  await page.click('[data-tab="lab"]');
  await page.click("#reset");
  await page.waitForSelector("#resource");
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  assert.deepEqual(errors, []);
  console.log("Studio offline UI passed");
} finally {
  await browser.close();
}
