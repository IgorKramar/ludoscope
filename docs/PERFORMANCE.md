# Local performance study

2026-12-12 · Linux x64 · Node.js 26.12.0 · warm filesystem and Node compile cache · single machine under ordinary shared load.

The most useful change for an agent is responsiveness during a calculation. We submitted a simulation and immediately requested project context over the same MCP stdio connection. Median time to the context response fell from 93.41 to 5.17 ms. The trade-off is measurable. A single simulation through MCP took 164.24 ms instead of 89.87 ms and server peak memory rose by about 64 MiB. Starting a worker per call adds overhead. Use the direct API for trusted offline batches. Test a bounded warm worker pool with cancellation and project isolation before considering it for the server.

## Reproduction

Use two **trusted** source trees, the [0.6.0 baseline](https://github.com/IgorKramar/ludoscope/tree/2c2b99979d2e49d9a241384f0a40cb193a9be7d2) and the beta under test. Run `npm ci --ignore-scripts` and `npm run build` in each with the same Node version. From the beta tree run the same [driver](../scripts/benchmark.mjs) against both builds. The argument is a LUDOSCOPE checkout, never an untrusted game folder. The driver imports that build and runs its CLI and MCP server.

```sh
node scripts/benchmark.mjs ../ludoscope-0.6 --limits
node scripts/benchmark.mjs . --limits
```

Each invocation creates and cleans up its own synthetic temporary project. Use a disk-backed temporary directory with room for at least 64 MiB and 10,100 files. JSON on stdout includes individual observations. Each timed task has two warmups and seven measurements, except CLI startup with five measurements. Assertions on outputs run inside the timed interval. The table shows medians and observed ranges in milliseconds. One run per build, baseline first. No confidence intervals, no controlled CPU scheduling or cross-platform inference.

| Workload | 0.6.0 | 0.8.0-beta.1 |
|---|---:|---:|
| Fresh CLI process through exit, `--version` | 89.59 [82.90–91.88] | 91.92 [88.24–94.75] |
| Loaded registry, query `choice`, limit 10 | 7.70 [7.29–9.67] | 8.23 [8.08–9.90] |
| Parse and validate 300 nodes, 299 prerequisite links | 0.55 [0.45–0.76] | 0.50 [0.43–0.59] |
| Systems analysis including validation, same chain | 1.53 [1.49–1.69] | 1.52 [1.46–1.82] |
| Direct simulation, 500,000 firings | 90.96 [89.48–92.08] | 25.47 [19.79–74.70] |
| Inventory and hash 128 TypeScript files, 2 MiB total | 24.72 [23.86–26.85] | 27.79 [25.31–32.38] |
| Read context with the graph and no decisions | 1.99 [1.93–2.24] | 2.48 [2.20–3.56] |
| MCP context alone | 4.30 [4.17–6.37] | 5.19 [4.62–7.48] |
| MCP simulation alone | 89.87 [88.46–102.49] | 164.24 [159.73–181.63] |
| Two simultaneous simulations, both complete | 180.90 [175.36–186.14] | 187.49 [167.39–206.32] |
| Simulation and context, both complete | 93.41 [92.75–150.79] | 161.22 [160.30–165.12] |
| Context leg of the preceding pair | 93.41 [92.74–150.76] | 5.17 [4.72–5.51] |

The inventory uses eight subdirectories under a fresh project without a Git repository. The registry grows from 208 to 221 entries. The simulator starts with 24 resources, one unit each, and consumes and returns one unit of the first resource 500 times per tick over 1,000 ticks with seed 1. MCP measurements include protocol validation, serialization and deserialization. Node, the SDK and the build's dependencies contribute to the measured times. The initial stdio connection took 141.15 and 178.45 ms respectively, one observation each. Linux server peak RSS from `VmHWM` was 181.69 and 246.02 MiB. The driver including the client peaked at 193.15 and 192.03 MiB. These peaks may occur at different times.

## Limit checks

Both builds passed the optional `--limits` checks after timing and RSS collection. The scanner accepted 10,000 entries including unindexed files and rejected 10,001. It accepted depth 25 and rejected depth 26. Ten files at 2 MiB each passed. A file one byte over the individual limit was skipped. One extra eligible byte caused rejection at the aggregate scan boundary. Context loading accepted 20 MiB of space-padded decision records and rejected an extra decision. The latter is a **decision-only** byte limit. Profiles, graph, vision, principles and artifact metadata also take space. No claim is made about throughput on arbitrarily large games.

## Краткий вывод

В запросе по MCP, отправленном сразу после запуска модели, проектная память вернулась за 5,17 мс вместо 93,41 мс по медиане. За отзывчивость приходится платить временем запуска отдельного потока и памятью. Для одиночной симуляции через MCP медиана выросла с 89,87 до 164,24 мс. Это локальные замеры на синтетическом проекте. Сканер по-прежнему ограничивает глубину и объём обхода. Лимит в 20 МиБ при чтении решений не охватывает весь контекст проекта.
