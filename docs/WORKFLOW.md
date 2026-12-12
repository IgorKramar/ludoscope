# A design decision in one session

Start in a built checkout, using Node.js 22.12+ or 24 LTS. All examples use synthetic data. You can run the packaged CLI from another project by replacing `node dist/cli/index.js` with the installed `ludoscope` command. Inputs are project-relative except the manifest path for `trace`. The latter resolves from the working directory.

## Start with a question

Should a second pair of mining attempts make crafting easier? Keep the furnace rate fixed, compare tool output over 40 ticks and check a storage warning at 12 ore. Look for overflow and downstream starvation. This is a question about a model. Whether people notice the trade-off is a separate hypothesis.

```sh
node dist/cli/index.js doctor
node dist/cli/index.js studio
npm run lab
node dist/cli/index.js lab examples/lab/arbitrage.json
node dist/cli/index.js tool ludoscope_compare_progression examples/lab/curve.json
node dist/cli/index.js tool ludoscope_inspect_map examples/lab/map.json
node dist/cli/index.js study examples/lab/study.json
```

Open the file printed by `studio` in a browser. No server is needed. Under Economy, switch from tools to ore, then change the second smelter's `limit` to 2 in Edit input and run again. Export JSON before closing the page. The input field of an exported economy result is a replayable model. The distribution table covers every seed. The chart samples the first seed. Lines between sampled ticks are guides. A warning does not remove ore.

[Tools](assets/workshop.png) · [Ore](assets/ore.png) · [Systems map](assets/map.png)

The furnace has capacity for 40 ingots in the unmodified model. Three ingots per tool cap production at 13. Output improved from a mean of 8.5 to 12.875 but 15 of 16 assisted runs exceeded the ore threshold. A larger inventory alone cannot raise this capacity. For the market model the final token counts are 5, 1 and 0. Only the first variant completed a profitable path. [Arithmetic, replay limits and examples](LAB.md).

## Preserve the reasoning

```sh
mkdir study-workshop
cp examples/lab/workshop.json study-workshop/
cp examples/lab/decision.json study-workshop/
node dist/cli/index.js --project study-workshop init --language en
node dist/cli/index.js --project study-workshop lab workshop.json --save trial.one
node dist/cli/index.js --project study-workshop decision decision.json
```

Review the decision preview. The [example](../examples/lab/decision.json) is a fictional designer's decision to prototype a second furnace. Only in this disposable exercise, if you agree to save it, run the following.

```sh
node dist/cli/index.js --project study-workshop decision decision.json --commit
node dist/cli/index.js --project study-workshop context
```

A later session can reread the decision and `.ludoscope/reports/trial.one.json`. Use a new ID for a revised decision. To test a survival mechanic instead, use the [survival example](../examples/survival/) and [WORLD FORGE workflow](../examples/world-forge/workflow.mjs). Separate food depletion from the hypothesis that it changes route choice.

## Study and playtest protocol

Use the [study schema](../schemas/tools/ludoscope_summarize_study.input.json) or a CSV with exact header `scenario,subject,metric,value`. The CLI accepts `study trial.csv --origin engineering_test --unit ms`. Supply only one unit per file. Empty values are missing. Use stable anonymized IDs across repeated trials. Each scenario and metric receives a median per measured subject before quartiles are computed. Total IDs include subjects with missing data. Rows from bots remain simulation or engineering evidence. No confidence interval is inferred. Keep subjective text and free-form observations in the existing [playtest workflow](../skills/playtest-design/SKILL.md).

For a human study, recruit consenting first-time players and balance order across variants. Hold session length, instructions, input devices and goals fixed. Before revealing inventory limits, ask players to predict which station will block next. Record first prediction, correction after feedback, time to recover, abandonment and a separate spoken explanation. Compare the fraction of correct first predictions per participant in the two conditions. A directional improvement supports a clearer cue in this sample. An equal or lower fraction contradicts that directional prediction. Prespecify how ties, missing responses and practice effects will be treated. Run a fresh comparison if order dominates. No such observations are included here.

## Systems, traceability and writing

- Use `ludoscope_inspect_map` for a draft with `graph`, optional `previous` and `changed`. Edge identity includes both endpoints and type. Review missing targets and cycles before `graph --commit`. Storage still rejects prerequisite cycles. Link arrows follow the declared predicate. The affected set is conservative. See the [schema](../schemas/Graph.schema.json).
- Try [the game studies](GAME-CASES.md) for declaration-level changes. Use [trace](TRACEABILITY.md) to review file fingerprints. A new hash warrants inspection and re-running linked tests. A current hash says nothing about whether a test passed.
- `revise patch.json` accepts a validated `document`, exact level-two `heading` without the prefix, exact `expected` section body and `replacement`. It returns a new draft and refuses ambiguous headings or fences. Wrap the result in a new [document artifact](../schemas/Artifact.schema.json) and preview with `artifact` before any explicit commit. This restricted editor does not parse general Markdown.
- In a narrative review, check Boolean conditions and reachability before editing prose. Keep disputed lore separate from voice preferences. Read dialogue aloud, record who knows each fact at the exact scene, and preserve intentional ambiguity. See the [Russian editing pass](../skills/narrative-design/SKILL.md).

## API and clients

The [core operations](../src/core/operations.ts) share validated inputs and outputs with MCP. Each entry below works through `tool NAME INPUT.json`. Use a trusted Node process for direct imports. Direct methods are synchronous. Use `isolated(name, input, signal, timeoutMs)` for the economy lab when an asynchronous deadline is required.

| Core operation | Library export | Example input |
|---|---|---|
| `ludoscope_run_lab` | `runLab` | [workshop](../examples/lab/workshop.json) |
| `ludoscope_compare_progression` | `compareProgression` | [curve](../examples/lab/curve.json) |
| `ludoscope_inspect_map` | `inspectMap` | [map](../examples/lab/map.json) |
| `ludoscope_summarize_study` | `summarizeStudy` | [study](../examples/lab/study.json) |

For a different stdio client, use `node`, an absolute path to `dist/mcp/index.js` and the trusted host environment variable `LUDOSCOPE_PROJECT_ROOT`. The [Claude Code syntax](https://code.claude.com/docs/en/mcp) is `claude mcp add --env LUDOSCOPE_PROJECT_ROOT=/absolute/game --transport stdio ludoscope -- node /absolute/ludoscope/dist/mcp/index.js`. This is a documentation example only. No external model or account was used to review the code. Review a client's data sharing terms before granting project access.

## Практикум

Открой файл, путь к которому выводит команда `studio`. Нажми RU и выбери руду. При усилении добычи выпуск вырос, но печь по-прежнему выплавляет не более одного слитка за такт. В редакторе параметров увеличь `limit` второй печи до двух. Сравни выпуск и число прогонов с переполнением. Сохрани результат до закрытия страницы. Повторить расчёт можно по полю `input`.

В примере выше `init` создаёт память отдельного учебного проекта. Команда `lab --save` сохраняет результат, а `decision` без флага записи показывает предлагаемый текст решения. После осознанной записи через `--commit` открой проект заново командой `context`. Для новой версии решения используй другой идентификатор.

Для проверки интерфейса попроси новичков предсказать, где остановится производство. Меняй порядок вариантов между участниками. Записывай первый ответ, исправления, время восстановления и причины отказа. Заранее определи, какая доля верных ответов подтвердит гипотезу. В таблице разделяй людей, модельные прогоны и технические проверки. Несколько замеров одного человека дают одну медиану в каждой группе. Пропуски не заменяются нулями.
