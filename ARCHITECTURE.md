# Архитектура

[Current execution and model decisions](docs/RESEARCH.md) · [Isolation and recovery](SECURITY.md). Browser and Node workers use the same validated models. The browser has no project store. Earlier sections describe the evolution of the API.

Версия пакета 0.8.0-beta.1. Knowledge Registry 1.2 (чтение 1.0 сохранено); проектные и MCP envelope-контракты 1.0. Архитектурные решения и проверенные официальные спецификации: [ADR](docs/architecture/decisions.md).

```mermaid
flowchart TD
  Codex[Codex + 17 Skills] --> MCP[MCP stdio]
  CLI[CLI] --> Ops[Validated operations]
  MCP --> Ops
  Ops --> Knowledge[Knowledge Registry]
  Ops --> Analysis[Mechanics / Systems / Experience]
  Ops --> Simulation[Seeded resource model / FSM / Boolean world]
  Ops --> Store[ProjectStore]
  Store --> Memory[.ludoscope JSON + YAML + Markdown]
```

`src/core/schemas.ts` — Zod-контракты. `schemas/` генерируется сборкой, включая отдельные input/output для каждого MCP-инструмента. `src/core/operations.ts` связывает аргументы, ядро и ProjectStore; `results.ts` проверяет результаты до передачи клиенту. CLI и MCP переиспользуют те же библиотеки; CLI файловые операции дополнительно ограничены корнем.

`src/core/knowledge.ts` лениво загружает реестр один раз за процесс. Поиск использует токены Unicode и веса совпадений заголовка, тегов, описания; это релевантность поиска, не истинность. Векторный поиск можно реализовать через RetrievalProvider. Локальные пользовательские пакеты читаются из `.ludoscope/knowledge/*.registry.json`; коллизии ID и одинаковые описания отклоняются.

`src/project/store.ts` создаёт project.yaml, vision.md, principles.md и design-graph.json. Остальные каталоги появляются при реальном использовании. Контекст содержит исходные требования, канон, mode, граф и утверждённые решения; черновики и исходные observations остаются отдельными артефактами пользователя. Решения не изменяются: новое решение получает новый ID и ссылается на пересматриваемый контекст.

Граф различает типы узлов и связей. Для Requires/DependsOn запрещены циклы. Reinforces/Counters и другие связи могут образовывать петли; анализ SCC выявляет компоненты, но не выводит знак и устойчивость без модели. Impact — консервативная связность с путями, не доказанная причинность.

При сканировании возвращаются инвентарь и хеши, а не содержимое всех файлов. Маркеры движков — только свидетельства структуры. Нет достоверного автоматического извлечения игровых правил из кода. Design-code traceability задаётся `nodes[].files`, связями Implements/Validates и утверждениями с evidence; полнота не предполагается.

С 0.6.0 `src/analysis/traceability.ts` дополнительно проверяет явный manifest: требование → механика → реализация → автоматический тест → плейтест. Общая функция `auditTraceability` используется CLI и MCP; строгие входы/выходы экспортируются как JSON Schema. Проверяются исходные байты, строки, ссылки и закреплённая ревизия. Связи остаются объявленными пользователем, полнота цепочки не доказывает соответствие кода спецификации. [ADR-009](docs/architecture/adr-009-traceability.md).

Запись осуществляется только init, explicit import/report и record_decision(commit=true). Временный файл синхронизируется, затем атомарно публикуется через hard link без перезаписи; существующее имя отклоняется. Путь проверяется на traversal и symlink. Поведение при конкурентной атаке на родительские каталоги и неполной инициализации описано в LIMITATIONS.

Публичные интерфейсы находятся в `src/core/extensions.ts`, SimulationProvider — в `src/simulation/index.ts`. Никакая запись знаний не загружается как исполняемый модуль. UniversalModderAdapter — интерфейс будущей интеграции, реальный API не предполагается.

Версионируемые артефакты сохраняются в `.ludoscope/{mechanics,experiments,playtests,hypotheses,documents}/<id>/v<version>.json` через record_artifact. Context включает индекс путей и версий, не загружая все тела. Mechanics Analysis по ID читает последнюю сохранённую версию. Версия утверждённого документа или наблюдение не изменяет статус гипотезы автоматически.

update_graph возвращает preview с expected_sha256. Commit требует этот хеш, использует эксклюзивный lockfile, сохраняет прежний текст в history/<sha256>.json и атомарно заменяет граф. Несовпадение хеша отклоняется: пользователь должен увидеть новый preview. После аварии lock может потребовать ручной проверки перед удалением.

## Углублённая база 0.2

Source.provenance и Entry.evidence отделяют проверку библиографии, конкретной пользовательской копии и содержания выбранного фрагмента. Новые записи ссылаются на 1-based PDF-позиции; хеши идентифицируют файл, не дают доступ к книге. Авторские методы и сравнения не могут иметь scope author_position автоматически.

`core/retrieval.ts` выполняет только лексическую нормализацию. `core/lenses.ts` применяет selection и объясняет контекстную привязку. Строковые conditions всё ещё требуют интерпретации Codex; они не объявляются вычисленными причинными правилами. Контекст механики ограничен восемью релевантными записями с резервом для разных школ; точечный knowledge_get загружает до 20 записей/источников.

Mastery operation переиспользует неизменённый structural mastery core, затем добавляет ограниченный context через registry и проектные фильтры. PDF/OCR не являются runtime-зависимостью. Optional source audit использует отдельный readability guard: повторяющиеся колонтитулы и watermark-only извлечения не принимаются за содержательный текст; это не доказательство OCR-точности или истинности авторских выводов.


## WORLD FORGE Integration Layer

`src/integration/` содержит публичный LudoscopeAgentApi, DesignKnowledgeEngine, AnalysisEngine, RecommendationEngine, EvaluationEngine, FIP schemas и ChroniclerAdapter. Это логические модули общего процесса, переиспользующие существующие mechanics/systems/labs/simulation. MCP сервер регистрирует 25 операций ядра и 16 агентных; совместимость старого wrapper сохранена. Агентные ответы используют отдельный FIP envelope непосредственно в structuredContent. CLI по-прежнему работает через прежнее ядро; агентная интеграция доступна MCP и библиотеке.

`contracts/fip/v1/` генерируется из Zod; api_version 1.0 предварительная, profile=ludoscope.fip-v1-draft.1. Новый API знает author_goals, creative_principles, constraints и project/task correlation. Он возвращает кандидатные спецификации и не переписывает авторские решения. Вызовы Chronicler ограничены timeout и требуют хостового клиента; публикация отдельно авторизуется. Конкретное официальное подключение не заявляется.

Подробности: [API](docs/API.md), [WORLD FORGE](docs/WORLD_FORGE_INTEGRATION.md), [Chronicler](docs/CHRONICLER_INTEGRATION.md).

## Целостность и представление 0.5.0

`src/integration/integrity.ts` дополняет Zod проверкой отношений между записями. Объединение по ID допускает только совпадающие неизменяемые записи; конфликты и превышение бюджета возвращают ошибку. Ссылки на прошлые артефакты и определения гипотез переходят в следующую итерацию. Доказательства знаний учитывают версии и содержимое.

Некорректная история необязательного адаптера отбрасывается до объединения с контекстом пользователя. Сохранённые оценки продолжают ссылаться на исходные вычисленные доказательства; новые наблюдения не выдумываются.

`src/integration/report.ts` отвечает за человекочитаемое представление того же JSON-результата. Отчёт включает условия, критерии, компромиссы и происхождение; внешний текст экранируется. Обратный экспорт `renderAnalysis` из API сохранён.

`scripts/demo.mjs` использует публичные модули во временном проекте, сохраняет расчёты и manifest. CI проверяет исходники и установленный пакет. Новых сервисов или runtime-зависимостей этот этап не добавляет.
