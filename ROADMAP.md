# Road to 1.0

[Tracking issue](https://github.com/IgorKramar/ludoscope/issues/1) · [Verification](docs/verification-0.8.md) · [Known limits](LIMITATIONS.md)

The 0.8 beta is a usable checkpoint. Open items remain release gates where they affect claims of stability or research validity. No deadline or automatic stable release.

| Milestone | Available in this tree | Outstanding evidence or work |
|---|---|---|
| M0 Audit | Repeated 0.6 baseline, reviewed 0.7, [method comparison](docs/RESEARCH.md) | Validate further design methods against live workloads |
| M1 Reasoning | 23 sources, 221 entries, 32 inquiry lenses, typed map and diff | Primary studies of flow and learning, content review beyond selected passages, coverage audit for older entries |
| M2 Simulation | Reconciled flows, common seeds, shortages, bounded gain windows, worker cancellation | Dynamic markets and waiting-time models only with calibration cases |
| M3 Experience | Skill, time and resource gates, narrative truncation fix, voice review | Real input and animation traces, human perception and recovery studies |
| M4 Code | Two declaration adapters, recipe drift, review paths for stale bindings | Broader engine support, semantic tests, end-to-end evaluation records |
| M5 Studies | Subject-weighted descriptive summaries and protocol | Consenting participants, independent analysis of confounds and sampling |
| M6 Studio | Local economy, map, progression, study and knowledge views | Project and trace workspaces, accessible graph testing, complete localization |
| M7 Integration | npm, stdio, Codex installation, WORLD FORGE and isolated Chronicle | Cross-platform clients, upgrade testing, multi-agent field use |
| M8 Games | [Two versioned read-only studies](docs/GAME-CASES.md) | Runtime inventory/callback checks and mechanical overload tests on disposable saves |
| M9 Evaluation | Reproducible benchmarks, independent code review, local artifacts | Blind replicated agent tasks, human assessment, supported OS matrix and owner release decision |

## Что требуется для следующей проверки

Для Hydrocraft нужен отдельный профиль Project Zomboid с закреплённой версией мода. Для Sun Haven Create нужна совместимая сборка и отдельное сохранение. Условия и наблюдения перечислены в [разборе модов](docs/GAME-CASES.md). Для оценки понятности и темпа нужны согласившиеся участники по [протоколу](docs/WORKFLOW.md). До этого выводы относятся к коду и моделям. Выпуск стабильной версии требует отдельного решения автора.

## История дорожной карты 0.6

Ниже сохранён прежний план. Состояние задач на текущую дату указано в таблице выше.


## Завершённый этап 0.5.0

- Проверка целостности evidence/artifact/hypothesis ссылок и сохранение происхождения между итерациями.
- Совместная оценка нескольких критериев гипотезы и устойчивое среднее для конечных больших измерений.
- CI на Node.js 22/24 с MCP, установленным пакетом, схемами и документацией.
- Воспроизводимое демо с фактическими расчётами, JSON/Markdown и контрольными суммами.
- Портфолио-кейс, оформление GitHub и руководства на русском/английском.

## Завершённый этап 0.6.0

- Строгая трассировка объявленных цепочек и файловых fingerprints через библиотеку, CLI и MCP.
- Пилот Hydrocraft Reinvented: закреплённые исходники, чтение рецептов и callback, оригинальная модель, четыре сценария стартового запаса и проверка ресурсного учёта.
- Отдельные статусы пропущенных тестов и плейтестов; мод не изменяется.

## Следующий этап: проверка пилота в игре

На отдельном тестовом профиле Project Zomboid проверить инвентарь, callback и представление оборота веретён. Затем с реальными участниками исследовать понимание стартового запаса. До получения этих данных не утверждать дефект дизайна и не менять авторское решение. Игровая сборка и участники потребуют отдельного доступа и организации исследования.

## Требования к 1.0

1. Полная ru/en локализация вычислительных выводов; независимые оценки Skills с фиксацией разногласий.
2. Расширение проверенного содержания остальных школ и первичных исследований SDT, Flow, learning, accessibility.
3. Транзакционная инициализация, безопасные миграции, адресные diff документов.
4. Инкрементальный индекс, семантическая проверка объявленных design–code links и адаптеры подтверждённых API движков.
5. Дополнительные формальные модели и bounded worker jobs с отменой для тяжёлых вычислений.
6. Проверки установки/обновления на разных платформах и клиентах Codex.
7. Согласование FIP с официальным контрактом, реальный Chronicler API с авторизацией/idempotency и межплагинный цикл.

Визуальный редактор графа, интерактивный баланс, GitHub Issues и Universal Modder — после стабильного ядра и изучения реальных API. Полный WORLD FORGE не входит в эту доработку.

Критерии готовности определяются исходным ТЗ; интерес и оригинальность игры требуют авторской работы и исследований.
