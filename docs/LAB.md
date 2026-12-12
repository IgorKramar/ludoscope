# Economy lab

[Русский](#лаборатория-экономики)

Run these synthetic experiments from a built checkout, or pass either JSON file to the MCP tool `ludoscope_run_lab`.

```sh
node dist/cli/index.js lab examples/lab/workshop.json
node dist/cli/index.js lab examples/lab/arbitrage.json
```

The TypeScript entry point `runLab({ models, seeds }, signal?)` returns the complete normalized input, engine version, algorithm, work estimate and scenarios. Replay with `runLab(report.input)` on the same release. The synchronous API checks cancellation cooperatively. To interrupt a running call from an event loop, use a worker or the MCP operation.

## A faster mine

The [workshop](../examples/lab/workshop.json) gives a mine two or four attempts per tick at a 65% chance of one ore each. A furnace turns two ore into one ingot at most once per tick. The forge uses three ingots per tool. No other sources or sinks exist. After 40 ticks over 16 seeds the measured means were as follows.

| Attempts | Ore mined | Ore remaining | Tools | Runs over 12 ore at any tick |
| ---: | ---: | ---: | ---: | ---: |
| 2 | 52.5625 | 0.1875 | 8.5 | 0/16 |
| 4 | 103.4375 | 24.1875 | 12.875 | 15/16 |

Expected extraction is 52 or 104 ore. The single furnace limits output to 13 complete tools in 40 ticks. A faster mine can increase stock far more than finished goods. Change only the second furnace's `limit` to 2 and repeat. Check residual ore and tool counts before deciding whether an upgrade fits the design.

The 12-ore limit is an **alarm**. It does not discard material. The engine checks invariants at step zero and after each full tick. For every run, mined ore must equal remaining ore plus twice the remaining ingots plus six times the finished tools. The regression suite checks that identity. These measurements describe the supplied rules, without players or timing observations.

## A gain that requires starting stock

In [arbitrage](../examples/lab/arbitrage.json), buying an item costs one token and selling it gives two. The first run starts with one token, executes `buy` then `sell` every tick, and ends with five tokens after four ticks. Paying one on resale leaves one. With zero starting tokens the original prices yield zero. Ask whether resale profit is intended before changing prices.

A witness records successful processes on the first seed between `start_step` (exclusive) and `end_step` (inclusive). Replay from the initial state with the same process order. The search accepts a rise in at least one resource with no loss in any other. It retains the shortest qualifying window per ending tick and deduplicates process sequences. It checks up to eight consecutive ticks, 32 firings per window and eight unique sequences. Read `oversized_windows` and `truncated` for skipped work. `includes_source` flags a firing with zero cost and some output. Gains can be random, designed, or unwanted. The scan cannot certify repeatability, unbounded growth or absence of exploits.

## Contract and arithmetic

- Supply 1–6 [models](../schemas/Model.schema.json) with unique IDs, equal tick horizons and the same 1–32 resource names. Match units and design assumptions yourself. Supply 1–64 different unsigned 32-bit seeds. Each replaces the model's required `seed` for one run. A shared seed initializes Mulberry32 identically, but different eligibility or limits can shift subsequent random draws.
- Use whole units for initial stocks, inputs and outputs. Scale fractional units explicitly. Initial inventory plus worst-case gross production summed over seeds must fit the JavaScript safe integer range per resource. Fractional probabilities remain supported. The single-run simulator still accepts fractional stocks.
- Gross production and consumption count successful firings, including returned tools. The engine reconciles aggregate changes to net flow before division. Statistics use floating-point arithmetic. Percentiles interpolate adjacent sorted final stocks at zero-based index `(n - 1) p`. A delta compares mean final stock to the first model. A quantile can be fractional. These summaries carry no confidence or significance claim.
- `blocked_ticks` counts once per process and missing input when a shortage stops further attempts that tick, even if an earlier attempt succeeded. Counts span all seeds and exclude disabled processes. Multiple missing inputs can overlap. The chart samples only the first seed.
- The lab rejects partial runs, more than 1,024 recipe input/output entries, over two million aggregate attempts or over twelve million work units. Per model, count one unit per tick across all runs plus one per invariant, resource and process per tick. Add one per attempted slot plus one per recipe term and resource per slot, and eight per resource per tick for the first-seed search. The estimate bounds dimensions of work and is independent of CPU speed.

## Лаборатория экономики

Обе команды в начале страницы запускают синтетические модели. Те же файлы принимает инструмент MCP `ludoscope_run_lab`. В TypeScript вызови `runLab({ models, seeds })`. Чтобы повторить расчёт, передай `runLab(report.input)` той же версии программы. Для отмены длительных вычислений из основного потока используй отдельный рабочий поток или MCP.

В [мастерской](../examples/lab/workshop.json) шахта делает две или четыре попытки за такт. Каждая даёт единицу руды с вероятностью 65 %. Печь за такт превращает две единицы руды в один слиток. На инструмент нужно три слитка. За 40 тактов одна печь позволяет изготовить максимум 13 инструментов. По 16 прогонам средний выпуск вырос с 8,5 до 12,875 инструмента, а средний запас руды с 0,1875 до 24,1875. Во втором варианте в 15 прогонах из 16 запас хотя бы раз превысил 12 единиц. Порог лишь сообщает о переполнении. Излишки остаются на складе. Проверь, что изменится, если во втором варианте увеличить `limit` у печи до двух.

В [торговой модели](../examples/lab/arbitrage.json) покупка за одну монету и продажа за две дают пять монет после четырёх тактов при стартовом запасе в одну монету. Если продавать за одну, останется одна. При нулевом запасе торговля вообще не начнётся. Решение о допустимости такой прибыли остаётся за автором.

Поиск берёт первый запуск и показывает успешные действия между состояниями после `start_step` и `end_step`. Запас хотя бы одного ресурса растёт, остальные не уменьшаются. Для каждого конца отрезка выбирается кратчайший подходящий отрезок, повторы последовательностей отбрасываются. Пределы поиска составляют восемь тактов, 32 действия на отрезок и восемь разных последовательностей. Поля `oversized_windows` и `truncated` показывают пропуски и досрочную остановку, а `includes_source` отмечает поступление без затрат. Рост может быть случайным или предусмотренным автором. Поиск не доказывает бесконечность цикла и может пропустить проблему.

Сравнивай от одной до шести моделей с разными именами, одинаковым числом тактов и одинаковым набором из 1–32 ресурсов. Согласуй единицы измерения. Укажи от одного до 64 разных целых начальных значений генератора в диапазоне от 0 до 4 294 967 295. Они заменяют `seed` каждой модели. Если порядок или число попыток различаются, даже одинаковый старт генератора не гарантирует совпадения случайных событий.

Переведи запасы и расходы в целые единицы, например в граммы. Вероятности могут быть дробными. Для каждого ресурса суммарный стартовый запас и максимально возможное производство по всем прогонам должны укладываться в диапазон точных целых чисел JavaScript. Перед вычислением средних движок сверяет изменение запасов с разницей между суммарным производством и расходом. Возврат инструмента учитывается с обеих сторон. Инварианты проверяются в начале и после каждого полного такта.

Изменение среднего конечного запаса считается относительно первой модели. Квантили вычисляются линейной интерполяцией по позиции `(n - 1) p` в упорядоченной выборке с нумерацией от нуля. График показывает только первый прогон. `blocked_ticks` суммирует по всем прогонам такты, в которых нехватка конкретного ресурса прервала попытки процесса, в том числе после частичного успеха. У одного процесса могут закончиться сразу несколько ресурсов. Выключенные процессы исключены.

Лаборатория отклоняет незавершённые прогоны, более 1024 позиций в рецептах, более двух миллионов попыток и оценку работы свыше двенадцати миллионов условных единиц. Оценка учитывает такты, ресурсы, процессы, инварианты, размеры рецептов и поиск роста. Это вычислительные эксперименты. Поведение людей и их впечатления требуют отдельной проверки.
