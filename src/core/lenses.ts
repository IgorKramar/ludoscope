import { ensure } from "./errors.js";
import {
  KnowledgeRegistry,
  type KnowledgeEntry,
  type SearchContext,
} from "./knowledge.js";
import { terms, metadataMatches } from "./retrieval.js";

export interface LensSelectionContext extends SearchContext {
  query: string;
  system: string;
  audience?: string;
  platform?: string;
  author_goals?: string[];
  lens_ids?: string[];
  language?: "en" | "ru";
}

export function selectLenses(k: KnowledgeRegistry, c: LensSelectionContext) {
  const ru = c.language !== "en";
  const goals = terms((c.author_goals ?? []).join(" "));
  const tags = [...new Set([...(c.tags ?? []), ...terms(c.query), ...goals])];
  const limit = Math.max(0, Math.min(c.limit ?? 10, 10));
  const context = {
    ...c,
    tags,
    kind: "Lens" as const,
    mode: c.mode ?? "design",
  };
  const manual = c.lens_ids;
  let candidates: KnowledgeEntry[];
  if (manual) {
    ensure(
      manual.length > 0 &&
        manual.length <= limit &&
        new Set(manual).size === manual.length,
      "LIMIT",
      ru
        ? "Укажи уникальные линзы в пределах лимита."
        : "Choose unique lens IDs within the limit.",
    );
    const found = k.get(manual, context, false).entries;
    candidates = manual.map((id) => {
      const entry = found.find((e) => e.id === id);
      // Explicit selection supplies the topic, never privileges or missing preconditions.
      ensure(
        entry &&
          k.applicable(
            {
              ...entry,
              selection: entry.selection && {
                ...entry.selection,
                any_tags: [],
              },
            },
            context,
          ),
        "INAPPLICABLE_LENS",
        ru
          ? "Линза недоступна или неприменима в этом контексте."
          : "Lens is unavailable or inapplicable in this context.",
      );
      return entry;
    });
  } else {
    candidates = k.search(c.query, { ...context, limit: 10000 });
  }

  const audience = terms(c.audience ?? "");
  const platform = terms(c.platform ?? "");
  const ranked = candidates.map((lens) => {
    const audiences = metadataMatches(lens.inquiry?.audiences ?? [], audience);
    const platforms = metadataMatches(lens.inquiry?.platforms ?? [], platform);
    const intent = metadataMatches(lens.tags, goals);
    const affinity = [audiences, platforms, intent].filter(
      (values) => values.length > 0,
    ).length;
    return { lens, audiences, platforms, intent, affinity };
  });
  // Only rank within the topic matches. Platform alone cannot activate unrelated lenses.
  if (!manual) ranked.sort((a, b) => b.affinity - a.affinity);
  return ranked
    .slice(0, limit)
    .map(({ lens, audiences, platforms, intent }) => {
      const matchedTags = metadataMatches(lens.tags, tags);
      const matchedSystems = metadataMatches(
        lens.selection?.required_system_types ?? [],
        c.system_types ?? [],
      );
      const reasons = [
        manual
          ? ru
            ? "Линза выбрана вручную."
            : "Selected by ID."
          : matchedTags.length
            ? ru
              ? "Совпали тематические признаки запроса."
              : "Topic tags match."
            : ru
              ? "Линза прошла фильтры контекста."
              : "Passed the context filters.",
      ];
      for (const [label, matches] of [
        [ru ? "Аудитория" : "Audience", audiences],
        [ru ? "Платформа" : "Platform", platforms],
        [ru ? "Замысел" : "Intent", intent],
        [ru ? "Тип системы" : "System type", matchedSystems],
      ] as const) {
        if (matches.length)
          reasons.push(
            [label, ...matches.slice(0, 8).map((tag) => tag.slice(0, 64))].join(
              " · ",
            ),
          );
      }
      if (lens.selection?.modes.length)
        reasons.push(
          ru ? "Режим работы подходит для линзы." : "Mode allowed by the lens.",
        );
      reasons.push(
        ru
          ? "Релевантность линзы не доказывает её эффект."
          : "Relevance does not establish an effect.",
      );
      return {
        ...lens,
        bound_questions: lens.questions.map((q) => [c.system, q].join(": ")),
        relevance: {
          matched_tags: matchedTags,
          matched_system_types: matchedSystems,
          reasons,
        },
      };
    });
}
