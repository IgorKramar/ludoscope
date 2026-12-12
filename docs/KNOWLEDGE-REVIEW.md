# Knowledge review and lens guide

Review date 2026-12-12 · [Registry](../knowledge/registry.json) · [Schema](../schemas/RegistrySchema.schema.json) · [Lens inputs](../schemas/tools/ludoscope_get_lenses.input.json)

## Scope of verification

The 1.2 registry contains 23 source records and 221 entries. Of these entries, 139 summarize source material and 82 are original interpretations, including 32 lenses. The baseline had 19 sources, 208 entries and 24 lenses. This review rechecked the structure and links of the inherited records. It did not repeat the original private book readings.

Read the source's `provenance.coverage` alongside its status. A source may be bibliographically verified even if nobody examined its text. Thirteen records are bibliography only, one covers an abstract, and nine cover selected sections. The latter include three distinct editions supplied for past review. Their PDF page ranges and fingerprints identify the reviewed material. The package excludes the files themselves. No source was read in full as part of this update.

| Directly consulted material | Scope | Use in the registry |
|---|---|---|
| [W3C WCAG 2.2, December 2024](https://www.w3.org/TR/2024/REC-WCAG22-20241212/) | 1.4.1 and 2.5.1 | Web colour cues and alternatives to gestures. Applying these ideas to a native game requires judgment. |
| [Microsoft XAG 116](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/116) | Archived Goal, Overview and Scoping questions | UI deadlines and the distinction from a core timed challenge. |
| [Ryan, Rigby and Przybylski, 2006](https://link.springer.com/article/10.1007/s11031-006-9051-8) | Publisher's abstract only | The authors report associations involving perceived autonomy and competence. The study methods and effect sizes remain unreviewed. |
| [CPC Network principles, March 2025](https://commission.europa.eu/document/download/8af13e88-6540-436c-b137-9853e7fe866a_en?filename=Key+principles+on+in-game+virtual+currencies.pdf) | Scope and Principle 1, pp. 1–2 | Price transparency in mock stores using purchased currency. No legal assessment. |

For the five new source entries, the description summarizes the cited material. Questions, advice and game examples are design interpretations. The eight added lenses are `EXPERT_INFERENCE`. A lens proposes a check and an experiment. Invoking it performs neither. A simulated action remains a model result. A file inspection remains an engineering observation. A conclusion about perception needs data from people.

## Pick an investigation

In an initialized project, send this input to `ludoscope_get_lenses` or call `selectLenses(await registry(), input)` in the TypeScript API.

```json
{
  "query": "accessibility",
  "system": "Map zoom",
  "platform": "mobile",
  "audience": "motor",
  "author_goals": ["gesture"],
  "language": "en",
  "limit": 1
}
```

The first match is `knowledge.lens_input_route`. Its reasons identify the audience, platform and intent. Inspect `inquiry.data` and compare reachable outcomes under a single-pointer route. Then judge whether tracing a path is itself part of the promised challenge. To test a zoom tool, compare unaided completion with buttons and with a pinch. A tracing puzzle is a counterexample to assuming that both controls should always be equivalent.

Topic matching uses query terms, tags and author goals. Genre, stage, mode, system requirements, source exclusions and school exclusions filter eligibility. Among matches, each of audience, platform and author-goal overlap adds one ranking preference. Ties keep lexical relevance order. These comparisons use normalized terms, not estimates of player behaviour. With an empty topic, general lenses are eligible. Ten is the hard result cap.

For manual selection, supply `lens_ids` in the desired order, for example `["knowledge.lens_expiry", "knowledge.lens_signal_pair"]`. Keep `query` and `system` in the request, use an empty query if appropriate, and set a sufficient limit. This overrides topic discovery and `any_tags` only. Duplicate, unavailable, disallowed or incompatible IDs fail the request. A procedural generation lens still requires the declared `procedural` system type.

## Compatibility and gaps

Registry 1.2 adds coverage and an optional inquiry protocol. Readers accept 1.0 and 1.1. Use the updated schemas for strict output consumers. Source versions changed to capture the coverage annotation. Older project packages load without modifying files. During the merge, legacy claims marked verified without source provenance become `SOURCE_REQUIRED` and are excluded from retrieval. Restore visibility by supplying actual content verification and a precise locator or by recording a genuine inference as such. The validator checks declarations, references and page bounds. It cannot authenticate an imported author's statements.

All bundled lenses now include inputs, a possible formal check, expert judgment, an experiment, an example and a counterexample. These fields are still missing from many non-lens entries. Across the catalogue, 68 entries have no explicit related entry and 195 have no recorded conflict. Absence of a link does not establish agreement. Authoritative reading for Adams, Schreiber and Romero, Bartle, Norman, flow research and the broader economic literature remains open. Selection explanations support English and Russian. Registry prose retains its source language and new protocols are in English.

## Как работать с линзами

Запрос из примера подбирает проверку управления картой на телефоне. Замени язык на `ru`, чтобы получить объяснение выбора по-русски. Перед сравнением двух способов увеличения карты зафиксируй доступные действия. Затем выясни, важен ли сам жест для замысла игры. В головоломке на точность движения замена жеста одной кнопкой может изменить смысл задания.

Для ручного выбора перечисли идентификаторы в `lens_ids`. Сохрани в запросе `system` и `query`, даже если строка поиска пуста. Проверь ограничения жанра и стадии проекта. Отключённые источники по-прежнему недоступны. У каждой линзы есть план проверки, пример и контрпример. Данные об ощущениях участников нужно получить отдельно.

Отметка `bibliography` означает проверку выходных данных, `abstract` указывает на прочитанную аннотацию, а `selected_sections` обозначает изученные фрагменты. У старой записи без сведений о проверке содержания может исчезнуть статус доступного утверждения при подключении к проекту. Исходный файл сохраняется. Для восстановления добавь проверяемую ссылку на изученный фрагмент и сведения о происхождении. Если речь идёт об авторской интерпретации, укажи это явно.
