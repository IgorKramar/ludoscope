# Two read-only game studies

Checked on 2026-12-12 from two separate detached Git snapshots. No client, game script, save or participant was involved. The following commands download public sources to **new** directories outside LUDOSCOPE. Skip a checkout and its flag to run just one case. Use trusted Git settings, byte-preserving checkouts and immutable directories under your control.

```sh
git clone --no-checkout https://github.com/IgorKramar/HydrocraftReinvented.git ../hydro-study
git -C ../hydro-study checkout --detach c2b72c30f52be23eb3d4d25d60d53a1974af6cea
git clone --no-checkout https://github.com/IgorKramar/sun-haven-create.git ../sun-study
git -C ../sun-study checkout --detach 19373895efa01d0bb5bf308bbf7d5c73f8752723
npm ci --ignore-scripts
npm run build
node scripts/game-cases.mjs --hydro ../hydro-study --sun ../sun-study
npm run pilot:hydrocraft -- --source ../hydro-study
```

The first report emits JSON to stdout and fails on unexpected fingerprints, missing literal bindings or regression checks. It reads a plain detached `.git/HEAD` and one named source per checkout. This verifies the selected bytes and HEAD text only. It cannot certify repository integrity, untouched files elsewhere, or the absence of concurrent writers. The second command separately checks the original five-file pilot including callback sources.

## Hydrocraft Reinvented

In the [tailoring script](https://github.com/IgorKramar/HydrocraftReinvented/blob/c2b72c30f52be23eb3d4d25d60d53a1974af6cea/common/media/scripts/HydrocraftReinvented/HCR_Tailoring.txt#L950-L1020), 68 of 84 recipe declarations fit the literal profile. The 16 excluded declarations include tag selectors and fluid operations. Their locators remain in `unsupported`. Producers and consumers sharing exact item IDs give 209 possible connections, including alternatives and kept tools. Six recipe pairs connect in both directions. For example, three ropes become one thick rope and can be reversed at the same ratio. Reciprocal edges alone establish neither duplication nor reachability.

| One batch, no prior intermediates | Raw cotton | Starting spindles | Sum of declared times | Explicit learning flag |
|---|---:|---:|---:|---|
| Cotton cloth | 9 | 3 | 1180 | absent |
| Gym towel | 18 | 6 | 1360 | true |

Assume access to a gin, a permitted spinning station, a permitted loom and any required learning. Each thread takes three processing actions and one spinning action. The script time sum excludes movement and waits and has no assumed conversion to seconds. [Lua helpers](https://github.com/IgorKramar/HydrocraftReinvented/blob/c2b72c30f52be23eb3d4d25d60d53a1974af6cea/common/media/lua/server/HCExtra.lua#L481-L487) and [registrations](https://github.com/IgorKramar/HydrocraftReinvented/blob/c2b72c30f52be23eb3d4d25d60d53a1974af6cea/common/media/lua/server/zzz_HCR42_RecipeCode.lua#L286-L287) suggest returns of three or six spindles on completion. This observation does not establish runtime dispatch. Other recipes may supply spindles. In a separate client profile, vary the stock just below and at each threshold. Record actual item consumption, callback returns and the possibility of completing a second batch. Ask participants separately whether they understood the prerequisite.

The runner changes one spinning quantity from one to two in memory. The original revision remains the base of this hypothetical snapshot. A field-level comparison detects the ingredient change and traces three possible immediate consumers, including a thin-rope variant. This is a regression probe, not a reported defect.

## Sun Haven Create

The [kinetic solver](https://github.com/IgorKramar/sun-haven-create/blob/19373895efa01d0bb5bf308bbf7d5c73f8752723/src/Kinetics.cs#L38-L114) supplies literal gear factors, 32 rpm, stress coefficients, capacity and progress thresholds. For one connected drive with all consumers downstream of at most one gear pair, the model compares absolute rpm × (8 × mills + belts) against 1024 × wheels. Equality permits operation. The comparison uses integer cross-products before division.

| Wheels | Mills | Belts | Drive | Demand | Capacity | Ideal flour/s |
|---:|---:|---:|---|---:|---:|---:|
| 1 | 1 | 1 | direct | 288 | 1024 | 1/3 |
| 1 | 4 | 0 | direct | 1024 | 1024 | 4/3 |
| 1 | 4 | 1 | direct | 1056 | 1024 | 0 |
| 2 | 4 | 1 | direct | 1056 | 2048 | 4/3 |
| 1 | 5 | 0 | direct | 1280 | 1024 | 0 |
| 1 | 2 | 1 | large → small | 1088 | 1024 | 0 |
| 1 | 5 | 0 | small → large | 640 | 1024 | 5/6 |

At wheel speed the ideal milling rate is one wheat transformed into one flour per three seconds per mill. Powering an extra belt may stop the entire line. A second wheel restores nominal capacity but a single common outbound belt could still limit delivery to one item per second. Test with an empty downstream chest and again with a full one. Record wheat, flour, transfer times, overload and routing. No spatial layout solving, cycle conflicts, losses, input starvation, tick quantization, unlocks or player observations are inferred here.

## API and boundaries

`tailoringAdapter.inspect(bytes, { path, revision })` and `kineticsAdapter.inspect(bytes, { path, revision })` accept UTF-8 bytes and caller-supplied source coordinates. Each binding includes the file SHA-256, one-based inclusive lines, symbol, revision and method ID. Inputs are limited to 2 MiB, 25,000 lines and 2,048 UTF-16 code units per line. The recipe profile accepts up to 512 uniquely named blocks of up to 256 lines, with positive integer quantities, explicit alternative IDs and optional retained tools. The C# profile requires unique, exact statement patterns. Neither parses arbitrary syntax, resolves scopes or evaluates code. Use new revisions only after reviewing their grammar and semantics. Treat all outputs as untrusted data.

`recipeDrift(previous, current)` compares fields by exact recipe symbol across two reports from the same source. A lost binding can mean exclusion or renaming. Unchanged fields give no guarantee of semantic equivalence. `compareFactoryLoad(parameters, layout)` models an idealized common drive. The script shows the mapping from extracted values to these inputs.

No upstream assets or game files are bundled. See the [Hydrocraft provenance notes](../examples/hydrocraft-pilot/sources.json) and [Sun Haven Create license](https://github.com/IgorKramar/sun-haven-create/blob/19373895efa01d0bb5bf308bbf7d5c73f8752723/LICENSE).

## Как повторить проверку

Выполни команды в начале страницы в рабочей копии LUDOSCOPE. Для каждой игры нужен отдельный снимок на указанной версии. После загрузки проверка работает локально. В отчёте `declarations` содержит исходные факты, `model` — результат расчёта при заданных допущениях, `hypothetical_change` — пробное изменение в памяти. Сохранения и игровые файлы остаются нетронутыми.

В Hydrocraft три веретена позволяют подготовить нити для ткани, а для полотенца нужны шесть. Расчёт предполагает наличие станков, изученных рецептов и сырья. Возврат веретён после изготовления нужно проверить в игре. В Sun Haven Create четыре мельницы исчерпывают запас мощности одного колеса. При подключении конвейера нагрузка превышает предел на 32 единицы. Проверь в отдельном профиле, как меняются выпуск муки и её доставка при добавлении второго колеса и заполнении выходного сундука. Эти расчёты сами по себе не подтверждают ошибку игры или затруднения у игроков.
