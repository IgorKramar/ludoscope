# LUDOSCOPE 0.8.0-beta.1 • release evidence

Checked 2026-12-12 on Linux x64. This is a local pre-release. No stable publication, game runtime acceptance or human playtest is implied.

## Baselines

- [Public main 0.6.0](https://github.com/IgorKramar/ludoscope/tree/2c2b99979d2e49d9a241384f0a40cb193a9be7d2) in a detached tree with Node 26.12.0. Fresh `npm ci --ignore-scripts`, `npm run check` (111 tests), demo, offline and source-verified Hydrocraft pilot, WORLD FORGE workflow, stdio client, packed installation and both installed demos passed. Confirmed 19 sources, 208 records, 17 skills, 25 core and 16 agent tools, four demonstration projects and 30 templates across two languages.
- [Chronicle branch 0.7.0](https://github.com/IgorKramar/ludoscope/tree/777fe190ba3b4d1d1f2c79a608e9ef33aac496fe) passed 124 tests. It adds the HTTP host and adapter. The 0.6 documentation alone would have missed that work. The archived reports remain historical.
- The previous inventory and declared links could locate bytes but could not extract recipe parameters. The synchronous core stalled other MCP requests. Existing row means over-weight repeated trials for a participant-level question. Knowledge source status alone did not express which parts had been read. [Design choices and study](RESEARCH.md).

## Candidate checks

Clean, separate Linux builds under Node 22.24.0 and 24.24.0 passed 152 tests each, package/schema checks, both demo paths, source-pinned Hydrocraft, WORLD FORGE, stdio SDK, npm pack, install into empty prefix and installed smoke. Playwright drove offline Chromium, switched language and theme, edited invalid JSON, imported CSV, checked map selections and matched exported numbers to the direct API. The workshop output and the two public game adapter reports matched byte for byte between Node versions. The installed plugin copy was also exercised in a disposable Codex CLI 0.166.0 home. This checks registration and stdio, not the quality of agent conversations or other desktop clients. No paid endpoint was used.

The isolated [Chronicle](https://github.com/IgorKramar/codex_chronicle/tree/b24554048dcef4edf3e3c70bd42ba3cb5efb434b) loopback fixture ran again with synthetic projects. One accepted decision, one rejection and one simulation were recovered. A lost acknowledgement and concurrent retries yielded one verified record. Changed content returned 409, another project returned 404. The local FIP draft stays separate from [Chronicle FIP v1](https://github.com/IgorKramar/codex_chronicle/blob/b24554048dcef4edf3e3c70bd42ba3cb5efb434b/contracts/fip/v1/README.md). No live user data, deployed server or Notion publisher was involved.

## Mathematical checks and independent review

- [Laboratory tests](../tests/lab.test.ts) compare a finite transfer against an independent closed form across bounded combinations. Stock change must equal production minus consumption for every resource over all seeds. The stochastic test checks moments and percentiles against a binomial model. Thirty-two workshop trajectories also matched the original implementation. Quantiles interpolate at zero-based rank `(n−1)p`. Means and percentiles describe this seed list.
- [Regression tests](../tests/research.test.ts) cover cancellation, timeout, concurrent init, missing data, generated malformed CSV, same-named projects and graph changes. A truncated search cannot prove an event unreachable. A stopped simulation is rejected by comparisons. Algebraic gain search ignores non-integral and unsafe amounts because decimal cancellation could manufacture a positive residual.
- Independent Codex review found the partial-run, rounding, prototype-key, ambiguous document section and browser CSV issues. Fixes were applied and exercised locally. No external model reviewer, independent human assessment or real user study was used.
- `npm audit` initially reported three affected dependencies including a [Windows advisory](https://github.com/advisories/GHSA-ghv9-86vm-4v8m). Compatible lockfile updates produced zero reported vulnerabilities for the tested builds. This is a point-in-time dependency check. [Threat model](../SECURITY.md) · [Measurements](PERFORMANCE.md) · [Real-source cases](GAME-CASES.md) · [Evaluation](RESEARCH.md).

## Проверка и границы

В двух чистых сборках на Linux прошли все 152 проверки, установка пакета, вызовы MCP и работа интерфейса без сети. Сверены отдельные исходники двух модов. Выводы об игровом поведении требуют проверки в клиенте. Для проверки понятности интерфейса и ощущений нужны участники. Стабильная версия не заявлена.
