const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const pages = {
  lab: ["Economy", "Экономика"],
  map: ["Systems map", "Карта систем"],
  curve: ["Progression", "Прогрессия"],
  study: ["Studies", "Исследования"],
  knowledge: ["Knowledge", "Знания"],
};
const inputs = {
  lab: bundleData.workshop,
  map: bundleData.map,
  curve: bundleData.curve,
  study: bundleData.study,
};
const drafts = Object.fromEntries(
  Object.entries(inputs).map(([k, v]) => [k, JSON.stringify(v, null, 2)]),
);
let ru = false,
  page = "lab",
  active,
  report,
  resource = "tool",
  source = "engineering_test",
  unit = "ms",
  csv = false;
const t = (a, b) => (ru ? b : a),
  fmt = (n) =>
    n == null
      ? "—"
      : n.toLocaleString(ru ? "ru" : "en", { maximumFractionDigits: 4 });
const colors = [
  "var(--green)",
  "var(--blue)",
  "var(--warn)",
  "#af65bb",
  "#708432",
  "#558ba9",
];
const table = (heads, rows) =>
  "<table><thead><tr>" +
  heads.map((h) => "<th>" + esc(h) + "</th>").join("") +
  "</tr></thead><tbody>" +
  rows
    .map(
      (r) =>
        "<tr>" + r.map((c) => "<td>" + esc(c) + "</td>").join("") + "</tr>",
    )
    .join("") +
  "</tbody></table>";
const options = (items, selected) =>
  items
    .map(
      (x) =>
        "<option " +
        (x === selected ? "selected" : "") +
        ">" +
        esc(x) +
        "</option>",
    )
    .join("");
function cancel() {
  if (active) {
    active.terminate();
    active = null;
  }
  clearTimeout(cancel.timer);
}
function run() {
  cancel();
  report = null;
  $("#out").replaceChildren();
  $("#save").disabled = true;
  const text = drafts[page];
  if (new TextEncoder().encode(text).length > 262144) {
    $("#error").textContent = t(
      "Input exceeds 256 KiB",
      "Объём больше 256 КиБ",
    );
    return;
  }
  const url = URL.createObjectURL(
    new Blob([bundleData.worker], { type: "text/javascript" }),
  );
  active = new Worker(url);
  URL.revokeObjectURL(url);
  $("#error").textContent = t("Computing…", "Идёт расчёт…");
  const fail = (s) => {
    cancel();
    $("#error").textContent = s;
  };
  cancel.timer = setTimeout(() => fail(t("Time limit", "Время вышло")), 10000);
  active.onerror = () => fail(t("Worker failed", "Ошибка вычисления"));
  active.onmessage = ({ data }) => {
    if (data.error) return fail(data.error);
    cancel();
    report = data.result;
    $("#error").textContent = "";
    $("#save").disabled = false;
    render();
  };
  active.postMessage({
    mode: page === "study" && csv ? "csv" : page,
    text,
    origin: source,
    unit,
  });
}
function chart(series) {
  const end = Math.max(1, ...series.map((s) => s.trajectory.at(-1).step));
  const max = Math.max(
    1,
    ...series.map((s) =>
      Math.max(...s.trajectory.map((p) => p.resources[resource])),
    ),
  );
  const x = (s) => 48 + (s / end) * 640,
    y = (v) => 252 - (230 * v) / max;
  return `<svg role="img" aria-label="${esc(resource)} · ${t("first seed", "первое зерно")}" viewBox="0 0 712 290">
 ${[0, 0.25, 0.5, 0.75, 1].map((f) => `<line x1="48" x2="688" y1="${y(max * f)}" y2="${y(max * f)}" stroke="var(--line)"/><text x="40" y="${y(max * f) + 4}" text-anchor="end">${(max * f).toPrecision(3).replace(/\.0+$/, "")}</text><text x="${x(f * end)}" y="278" text-anchor="middle">${fmt(f * end)}</text>`).join("")}
 ${series.map((s, i) => `<path fill="none" stroke="${colors[i]}" stroke-width="3" stroke-dasharray="${i % 2 ? "7 3" : "none"}" d="${s.trajectory.map((p, j) => (j ? "H" : "M") + x(p.step) + (j ? "V" : " ") + y(p.resources[resource])).join("")}"/>`).join("")}</svg>`;
}
function lab(r) {
  const keys = Object.keys(r.scenarios[0].summary);
  if (!keys.includes(resource)) resource = keys[0];
  const series = r.scenarios;
  return `<div class="grid"><section><div class="row"><h2>${t("Stock by tick", "Запас по тактам")}</h2><label class="push">${t("Resource", "Ресурс")} <select id="resource">${options(keys, resource)}</select></label></div>
 <div class="row">${series.map((s, i) => `<span><b class="dot" style="color:${colors[i]}">${i % 2 ? "┄" : "━"}</b> ${esc(s.id)}</span>`).join("")}<small class="push">seed ${r.input.seeds[0]}</small></div>
 ${chart(series)}</section><aside><h2>${t("Invariant violations", "Нарушения инвариантов")}</h2>
 ${series.map((s) => `<div class="row">${esc(s.id)}<b class="push mono">${s.runs.filter((x) => x.violation_count > 0).length} / ${s.runs.length}</b></div>`).join("")}
 <small>${t("Runs with at least one violation", "Прогоны хотя бы с одним нарушением")}</small><hr><h2>${t("Missing inputs", "Нехватка ресурсов")}</h2>
 ${table(
   [
     t("Scenario", "Вариант"),
     t("Process / input", "Процесс / вход"),
     t("Ticks", "Такты"),
   ],
   series.flatMap((s) =>
     s.bottlenecks.map((b) => [
       s.id,
       b.process + " / " + b.resource,
       b.blocked_ticks,
     ]),
   ),
 )}
 <small>${t("Blocked ticks summed across runs", "Такты простоя за все прогоны")}</small></aside></div>
 <section><div class="row"><h2>${t("Final inventory and gross flows", "Итоговые запасы и потоки")}</h2><small class="push">${r.input.seeds.length} × ${r.input.models[0].steps} ${t("ticks per scenario", "тактов на вариант")}</small></div>
 ${table(
   [
     t("Scenario", "Вариант"),
     t("Resource", "Ресурс"),
     t("Produced μ", "Выпуск μ"),
     t("Consumed μ", "Расход μ"),
     "P10",
     t("Median", "Медиана"),
     "P90",
     t("Mean", "Среднее"),
     "Δ μ",
   ],
   series.flatMap((s) =>
     keys.map((k) => {
       const v = s.summary[k];
       return [
         s.id,
         k,
         ...[
           v.produced_mean,
           v.consumed_mean,
           v.p10,
           v.median,
           v.p90,
           v.mean,
           v.delta_mean,
         ].map(fmt),
       ];
     }),
   ),
 )}</section>
 <details><summary>${t("Growth windows · first seed only", "Интервалы роста · только первое зерно")}</summary><p>${t("Observed gains may include intended sources. Search is bounded and cannot prove an exploit.", "Прирост может объясняться штатной добычей. Ограниченный поиск не доказывает наличие эксплойта.")}</p>${table(
   [
     t("Scenario", "Вариант"),
     t("Ticks", "Такты"),
     t("Sequence", "Порядок"),
     "Δ",
   ],
   series.flatMap((s) =>
     s.search.witnesses.map((w) => [
       s.id,
       w.start_step + " → " + w.end_step,
       w.processes.join(" → "),
       JSON.stringify(w.net),
     ]),
   ),
 )}</details>`;
}
function render() {
  const r = report;
  if (!r) return;
  let html;
  if (page === "lab") html = lab(r);
  if (page === "curve")
    html =
      "<section>" +
      table(
        [
          t("Strategy", "Стратегия"),
          t("Stage", "Этап"),
          t("Extra actions", "Добыча"),
          "Δ",
          t("Elapsed, s", "Время, с"),
          t("Balance", "Остаток"),
          t("Barrier", "Препятствие"),
        ],
        r.curves.flatMap((c) =>
          c.points.map((p) => [
            c.strategy,
            p.stage,
            fmt(p.grind_actions),
            fmt(p.action_delta),
            p.elapsed_seconds,
            p.balance,
            p.blocked ?? "—",
          ]),
        ),
      ) +
      "</section>";
  if (page === "study")
    html = `<section><h2>${esc(r.origin)} · ${esc(r.unit)} · ${r.subjects} ${t("unique IDs", "разных идентификаторов")}</h2>${table(
      [
        t("Scenario", "Вариант"),
        t("Metric", "Метрика"),
        t("Rows", "Строки"),
        t("Missing", "Пропуски"),
        "n",
        "Q1",
        t("Median", "Медиана"),
        "Q3",
      ],
      r.groups.map((g) => [
        g.scenario,
        g.metric,
        g.rows,
        g.missing,
        g.measured_subjects,
        fmt(g.distribution?.q25),
        fmt(g.distribution?.median),
        fmt(g.distribution?.q75),
      ]),
    )}</section>`;
  if (page === "map") {
    const { graph, changed } = JSON.parse(drafts.map);
    const edges = graph.edges.filter(
      (e) => !changed || [e.from, e.to].includes(changed),
    );
    html = `<section><h2>${t("Select a node to filter links", "Выбери узел для отбора связей")}</h2>${diagram(graph, changed, r.possible_impact)}<div class="flow">${graph.nodes.map((n) => `<button data-node="${esc(n.id)}" aria-pressed="${n.id === changed}">${esc(n.label)}</button>`).join("")}</div>
 <p>${t("Possible impact", "Возможное влияние")} · ${esc(r.possible_impact.join(" · ") || "—")}</p>
 ${table(
   [
     t("From", "Откуда"),
     t("Link", "Связь"),
     t("To", "Куда"),
     t("Evidence", "Основание"),
   ],
   edges.map((e) => [e.from, e.type + " →", e.to, e.evidence ?? "—"]),
 )}
 <code>${esc(graph.nodes.find((n) => n.id === changed)?.files?.join(", ") ?? "")}</code></section><section>${table(
   [t("Diagnostics", "Диагностика"), "ID"],
   ["cycles", "missing", "isolated", "added", "removed", "modified"].map(
     (k) => [k, r[k].join(", ") || "—"],
   ),
 )}</section>`;
  }
  $("#out").innerHTML = html;
  if ($("#resource"))
    $("#resource").onchange = (e) => {
      resource = e.target.value;
      render();
      $("#resource").focus();
    };
  document.querySelectorAll("[data-node]").forEach(
    (b) =>
      (b.onclick = () => {
        const data = JSON.parse(drafts.map);
        data.changed =
          data.changed === b.dataset.node ? undefined : b.dataset.node;
        $("#input").value = drafts.map = JSON.stringify(data, null, 2);
        run();
      }),
  );
}
function library() {
  const entries = bundleData.knowledge.entries.filter(
    (e) =>
      JSON.stringify(e)
        .toLowerCase()
        .includes($("#query").value.toLowerCase()) &&
      (!$("#lenses").checked || e.kind === "Lens"),
  );
  $("#out").innerHTML =
    "<p>" +
    entries.length +
    " · " +
    t("Showing up to 40 matches", "Показано до 40 совпадений") +
    "</p>" +
    entries
      .slice(0, 40)
      .map(
        (e) =>
          `<section class="entry"><code>${esc(e.id)} · ${esc(e.verification_status)}</code><h2>${esc(e.title)}</h2><p>${esc(e.description)}</p>${esc(e.inquiry?.experiment ?? "")}<hr>${esc(e.limitations.join(" "))}<p>${esc(e.source_ids.map((id) => bundleData.knowledge.sources.find((s) => s.id === id)?.title ?? id).join(" · "))}</p></section>`,
      )
      .join("");
}
function show() {
  cancel();
  report = null;
  const description = {
    lab: t(
      "Compare scenarios on the same seeds. The chart follows the first run. Δ compares mean final stock with the first scenario.",
      "Сравни варианты на одинаковых зёрнах. На графике первый прогон. Δ показывает разницу со средним запасом первого варианта.",
    ),
    study: t(
      "Quartiles across subject medians. Demo data are synthetic engineering measurements. Use anonymous IDs.",
      "Квартили по медианам отдельных наблюдаемых единиц. В примере синтетические технические замеры. Используй обезличенные идентификаторы.",
    ),
    map: t(
      "Inspect declared relationships. Provide previous in the input to compare versions.",
      "Здесь показаны заданные связи. Для сравнения версий добавь previous во входные данные.",
    ),
    curve: t(
      "Compare ordered gates and actions. Subjective difficulty needs observation.",
      "Сравни условия доступа и число действий. Восприятие сложности нужно исследовать отдельно.",
    ),
    knowledge: t(
      "Search the bundled registry. Entries retain their original language.",
      "Поиск по встроенному реестру. Записи даны на языке оригинала.",
    ),
  };
  document.documentElement.lang = ru ? "ru" : "en";
  $("main").innerHTML =
    `<header><svg class="logo" viewBox="0 0 42 42" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="18" cy="18" r="15"/><circle cx="18" cy="18" r="7"/><path d="M29 29L40 40M3 18h30M18 3v30"/></svg><b>LUDOSCOPE</b><span class="muted"> / Design Studio</span><small class="tag push">${t("OFFLINE", "ЛОКАЛЬНО")}</small><button id="lang">${ru ? "EN" : "RU"}</button><button id="theme">${t("Theme", "Тема")}</button></header>
 <nav>${Object.entries(pages)
   .map(
     ([k, n]) =>
       `<button data-tab="${k}" aria-current="${page === k}">${t(...n)}</button>`,
   )
   .join("")}</nav>
 <h1>${page === "lab" ? t("Production scenarios", "Сценарии производства") : t(...pages[page])}</h1><p>${description[page]}</p>
 ${
   page === "knowledge"
     ? `<div class="row"><input id="query" type="search" aria-label="${t("Search", "Поиск")}" placeholder="${t("Search", "Поиск")}"><label><input id="lenses" type="checkbox" checked> ${t("Only lenses", "Только линзы")}</label></div>`
     : `
 <div class="row"><button id="load">${t("Import", "Импорт")}</button><input id="file" type="file" hidden accept=".json${page === "study" ? ",.csv" : ""}"><button id="reset">${t("Restore demo", "Вернуть пример")}</button><button id="save" class="push">${t("Export result", "Сохранить результат")} ↓</button><button id="run" class="primary">▶ ${t("Run", "Рассчитать")}</button></div>
 <details id="editor"><summary>${t("Edit input", "Изменить параметры")} · ${page === "study" && csv ? "CSV" : "JSON"}</summary>
 ${page === "study" && csv ? `<label>${t("Origin", "Источник")} <select id="origin">${options(["engineering_test", "simulation", "human_playtest"], source)}</select></label> <label>${t("Unit", "Единица")} <input id="unit" value="${esc(unit)}"></label>` : ""}
 <textarea spellcheck="false" aria-label="Input">${esc(drafts[page])}</textarea></details><div role="alert" id="error"></div>`
 }
 <div id="out" aria-live="polite"></div>`;
  $("#lang").onclick = () => {
    ru = !ru;
    show();
  };
  $("#theme").onclick = () => document.documentElement.classList.toggle("dark");
  document.querySelectorAll("[data-tab]").forEach(
    (b) =>
      (b.onclick = () => {
        page = b.dataset.tab;
        show();
      }),
  );
  if (page === "knowledge") {
    $("#query").oninput = $("#lenses").onchange = library;
    library();
    return;
  }
  $("textarea").id = "input";
  function invalidate() {
    cancel();
    report = null;
    $("#out").replaceChildren();
    $("#save").disabled = true;
    $("#error").textContent = t(
      "Run to update.",
      "Запусти расчёт после правки.",
    );
  }
  $("#input").oninput = (e) => {
    drafts[page] = e.target.value;
    invalidate();
  };
  if ($("#origin")) {
    $("#origin").onchange = (e) => {
      source = e.target.value;
      invalidate();
    };
    $("#unit").oninput = (e) => {
      unit = e.target.value;
      invalidate();
    };
  }
  $("#run").onclick = () => {
    $("#editor").open = false;
    run();
  };
  $("#reset").onclick = () => {
    if (page === "study") csv = false;
    drafts[page] = JSON.stringify(inputs[page], null, 2);
    show();
  };
  $("#load").onclick = () => $("#file").click();
  $("#file").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    invalidate();
    if (f.size > 262144) {
      $("#error").textContent = t(
        "Input exceeds 256 KiB",
        "Объём больше 256 КиБ",
      );
      return;
    }
    const text = await f.text();
    if (!e.target.isConnected) return;
    if (page === "study") {
      csv = f.name.toLowerCase().endsWith(".csv");
      source = "engineering_test";
      unit = "";
    }
    drafts[page] = text;
    show();
    $("#editor").open = true;
  };
  $("#save").onclick = () => {
    if (!report) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
    );
    link.download = "ludoscope-" + page + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  if (page === "study" && csv && !unit) {
    invalidate();
    $("#editor").open = true;
  } else run();
}
show();

function diagram(graph, selected, impact) {
  if (graph.nodes.length > 32 || graph.edges.length > 100)
    return (
      "<p>" +
      t(
        "Diagram limit reached. Filter the edge table below.",
        "Схема слишком велика. Используй фильтр связей ниже.",
      ) +
      "</p>"
    );
  const positions = new Map(
    graph.nodes.map((n, i) => {
      const side = Math.floor(i / 4),
        column = side % 2 ? 3 - (i % 4) : i % 4;
      return [n.id, [112 + column * 230, 50 + side * 104]];
    }),
  );
  const height = 104 * Math.max(1, Math.ceil(graph.nodes.length / 4));
  return `<svg class="map" viewBox="0 0 914 ${height}" role="img" aria-label="${t("Declared links", "Заданные связи")}"><defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L7,4 L0,8 Z" fill="var(--green)"/></marker></defs>
 ${graph.edges
   .map((e) => {
     const a = positions.get(e.from),
       b = positions.get(e.to);
     if (!a || !b || a === b) return "";
     const dx = b[0] - a[0],
       dy = b[1] - a[1],
       f = Math.min(77 / Math.abs(dx), 25 / Math.abs(dy));
     return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0] - f * dx}" y2="${b[1] - f * dy}" stroke="var(--green)" stroke-width="2" marker-end="url(#arrow)" opacity="${!selected || [e.from, e.to].includes(selected) ? 1 : 0.35}"><title>${esc([e.from, e.type, e.to].join(" "))}</title></line>`;
   })
   .join("")}
 ${graph.nodes
   .map((n) => {
     const [x, y] = positions.get(n.id);
     return `<g transform="translate(${x},${y})"><rect x="-75" y="-23" width="150" height="46" rx="6" stroke="${n.id === selected ? "var(--green)" : "var(--line)"}" stroke-width="2" fill="${impact.includes(n.id) || selected === n.id ? "var(--wash)" : "var(--bg)"}"/><text text-anchor="middle" y="-3">${esc(n.label.slice(0, 17))}</text><text text-anchor="middle" y="14" style="font-size:11px">${esc(n.type)}</text></g>`;
   })
   .join("")}</svg>`;
}
