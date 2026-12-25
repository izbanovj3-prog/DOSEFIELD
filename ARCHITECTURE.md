# ARCHITECTURE — контракт между частями работы «Дарын»

Опорный документ для агентов Science, UI, Tests и для критика. Если реализация и этот файл
расходятся, прав этот файл, и «подгонять» контракт нельзя. Расхождение в своих файлах, которое не
меняет ни чисел, ни формата результатов, агент исправляет по этому файлу и называет в отчёте. Если
пришлось бы менять контракт, чужие файлы, числа или формат результатов, агент останавливает эту
часть работы и сообщает, а не зависящее от неё доводит до конца.
Цель и ограничения — [`CONTEXT.md`](CONTEXT.md), шаги — [`PLAN.md`](PLAN.md).

Опорные коммиты: `main` = `e3cd7d4`; после слияния `fix/ui-self-checks-colophon` (решение Р1) —
`33e3277` (**база переноса**: `src/ui/main.ts` в этом коммите — «старый» main.ts для всех сверок).

## 0. Общие правила для всех агентов

1. Работать только в своих файлах (§1). Чужие файлы — только читать.
2. **Субагенты не коммитят.** Коммиты делает оркестратор (основная сессия) после проверки.
3. Не трогать `src/physics/`, `src/dose/`, `data/pstar|astar|gcr|rad|nist/`, `evidence/paper1_results_0130722.json`,
   `evidence/uq_mc/`, `evidence/shell_distribution/`, `prereg/` (пререги уже закоммичены и неизменны).
4. Никакой подгонки к MSL/RAD; формулы не копировать — вызывать существующие функции.
5. Не ослаблять и не удалять существующие тесты.
6. `npm run build` перезаписывает `src/ui/buildInfo.ts`. Собирать через `npx vite build …` или
   после сборки выполнить `git checkout src/ui/buildInfo.ts`.
7. Новых npm-зависимостей нет. Сетевых запросов в коде нет.
8. Перед отчётом прогнать: `npm run typecheck`, `npm test`, и (Science) `npx tsx scripts/reproduce_paper1.ts /tmp/p1.json
   && python3 evidence/audit_2026-11/compare_json.py /tmp/p1.json evidence/paper1_results_0130722.json` — 0 различий вне provenance.
9. Тексты для людей (результаты, подписи рисунков, md-отчёты в `evidence/daryn/`) — по-русски,
   десятичная запятая в прозе; в JSON — числа как числа. Код и комментарии в коде — по-английски,
   как во всём репозитории.
10. **Доводить порученное до конца.** Мелкий побочный эффект — строка в отчёте, а не повод
    остановиться. Предупреждения других агентов, заметки и собственные прежние планы проверять, а не
    считать правилами. Правила этого раздела, «Жёсткие ограничения» в `CONTEXT.md` и пререги —
    это правила, они действуют всегда. Спрашивать автора, когда этого требует правило или когда
    шаг может причинить серьёзный вред, о котором автор не знает. «Да» автора на названное действие
    достаточно, второй раз не переспрашивать. Пока ответа нет, сказать, чего ждёшь, и делать то,
    что от ответа не зависит.
11. **Отчёты и результаты писать полно и понятно.** Читатель не будет заново открывать исходники:
    всё, что найдено, но не записано, для него потеряно. Не сокращать работу за счёт пропущенных
    пунктов и не назначать себе предел по объёму; каждый пункт — по делу, без повторов. Писать
    полными предложениями, сокращения и обозначения раскрывать при первом упоминании. Вывод —
    коротко в начале, подробности — ниже.

## 1. Зоны файлов

| агент | владеет | читает, но не меняет |
|---|---|---|
| **Science** | `src/validation/{experimentLog,preregistration,hypotheses,pstarStats,sobol,rankingRobustness,mcDeficit,deficitBudget,monitorW,cliArgs}.ts`, `src/validation/benchmarks/**`, `scripts/{ranking_robustness,mc_deficit,sobol_rad,deficit_budget,repeatability,w_from_monitor,perf_bench,pstar_stats,prereg_check,hypotheses,validate_benchmark,benchmark_preflight,runs_list}.ts`, `scripts/check_numbers_ru.py`, `data/benchmarks/**`, `data/monitors/README.md`, `evidence/daryn/NN_*/**`, `evidence/daryn/hypotheses.{json,md}` | `src/physics`, `src/dose`, `data/*`, `prereg/**`, всё остальное |
| **UI** | `index.html`, `methods.html`, `evidence.html`, `vite.config.ts` (только новый вход `evidence`), `src/ui/**` (кроме `dose.worker.ts`, `selfChecks.ts`, `spectrum.ts` — их не менять), `src/report/standFigures.ts`, `src/report/palette.ts`, `figures/stand/**`, `docs/screenshot.png`, `evidence/daryn/ui_port_check.md`, `evidence/daryn/screens/**` | вся расчётная часть |
| **Tests** | `test/daryn/**`, `test/ui/**`, `.github/workflows/ci.yml` (только **новые** шаги после существующих) | всё остальное |
| **оркестратор** | `package.json` (скрипты), `README.md`, `AI_USAGE_LOG.md`, `CONTEXT.md`, `PLAN.md`, `ARCHITECTURE.md`, `.gitignore`, `prereg/**`, `evidence/daryn/{BASELINE,SUMMARY,beta_diff}.md` | — |

Скрипты в `package.json` (добавит оркестратор; агенты вызывают через `npx tsx …`, пока их нет):

```
prereg:check        tsx scripts/prereg_check.ts
hypotheses          tsx scripts/hypotheses.ts            [-- --quick]
validate:benchmark  tsx scripts/validate_benchmark.ts    -- --id=<id>
runs:list           tsx scripts/runs_list.ts
figures:stand       tsx src/report/standFigures.ts
figures:stand-print tsx src/report/standFigures.ts --print
stand:qr            tsx scripts/stand_qr.ts
stand:layout        tsx scripts/stand_layout.ts
paper:ru            python3 scripts/build_paper_ru_docx.py   (pandoc + python-docx; русский DRAFT работы)
```

## 2. Формат результатов и журнал прогонов

Каждый анализ пишет `evidence/daryn/<NN>_<name>/results.json` (и, по желанию, `RESULTS.md` рядом):

```ts
interface AnalysisResult {
  id: string;               // "04_sobol" — равен имени папки и имени пререга без .md
  preregCommit: string;     // полный 40-символьный хеш коммита, который СОЗДАЛ prereg/<id>.md
  manifest: RunManifest;
  summary: Record<string, number | string | boolean>; // плоские ключевые числа для рисунков и текста
  tables?: Record<string, Array<Record<string, number | string>>>;
}
interface RunManifest {
  gitSha: string;           // полный хеш HEAD на момент запуска
  dirty: boolean;           // есть ли незакоммиченные изменения в отслеживаемых файлах
  node: string;             // process.version
  os: string;               // `${platform} ${release} ${arch}`
  seed?: number;
  command: string;          // как запущено, напр. "npx tsx scripts/sobol_rad.ts"
  startedUtc: string;       // ISO-8601
  finishedUtc: string;
  inputs: Record<string, unknown>;
  dataSha256: Record<string, string>; // путь относительно корня → SHA-256, ВСЕ файлы под data/
}
```

Правила: `summary` — только конечные числа, строки, булевы (без `NaN`/`Infinity`, без вложенных
объектов); `tables` — массивы плоских строк. Ключи `summary` стабильны: на них ссылаются рисунки
(`figures/stand/INDEX.md`) и `hypotheses.ts`. Список обязательных ключей каждого анализа — §6.

`src/validation/experimentLog.ts`:

```ts
export interface Run { name: string; dir: string; manifest: Omit<RunManifest, 'finishedUtc'> }
export function startRun(name: string, inputs: Record<string, unknown>,
  opts?: { seed?: number; command?: string; runsDir?: string /* default <repo>/runs */ }): Run;
export function finishRun(run: Run, outputs: { id: string; preregCommit: string;
  summary: AnalysisResult['summary']; tables?: AnalysisResult['tables'] }): AnalysisResult;
  // пишет <run.dir>/manifest.json и <run.dir>/results.json, возвращает AnalysisResult
export function writeEvidence(result: AnalysisResult, repoRoot?: string): string;
  // копирует в evidence/daryn/<id>/results.json, возвращает путь
export function hashDataDir(repoRoot?: string): Record<string, string>;
export function preregCommitOf(id: string, repoRoot?: string): string; // ошибка, если пререг не закоммичен
export function validateAnalysisResult(x: unknown): string[];          // [] = валидно; иначе список ошибок
```

Папка прогона: `runs/<UTC в формате YYYYMMDDTHHMMSSZ>_<name>/`. `runs/` в `.gitignore`.
`npm run runs:list` печатает таблицу прогонов (время, имя, seed, gitSha[0:7], dirty).

## 3. Предрегистрация

Файлы `prereg/NN_<name>.md`, `NN` — две цифры. Поправки — только новым файлом
`prereg/NN_<name>.addendum-<k>.md` с причиной.

`src/validation/preregistration.ts`:

```ts
export interface PreregCheckItem {
  id: string;                    // "04_sobol"
  preregCommit: string | null;   // коммит, создавший prereg/<id>.md
  evidenceCommit: string | null; // первый коммит, добавивший файл под evidence/daryn/<id>/ (null — ещё нет)
  resultsPreregCommit: string | null; // поле preregCommit из закоммиченного results.json, если есть
  ok: boolean;
  problems: string[];
}
export function checkPreregistrations(repoRoot: string): { ok: boolean; items: PreregCheckItem[] };
```

`ok === false` для пункта, если хоть одно верно:
1. пререг не закоммичен (нет в HEAD) или в рабочем дереве отличается от HEAD;
2. содержимое пререга в HEAD отличается от содержимого в создавшем коммите (правили после);
3. есть закоммиченный `evidence/daryn/<id>/…`, но пререга нет;
4. создавший пререг коммит **не является строгим предком** первого коммита `evidence/daryn/<id>/`
   (`git merge-base --is-ancestor`, и хеши разные), или дата коммита пререга позже даты результатов;
5. `results.json` закоммичен, а его `preregCommit` не равен коммиту, создавшему пререг.

Аддендумы проверяются по правилам 1–2 и перечисляются отдельно (флаг «апостериорная правка»,
если аддендум создан после первого коммита результатов). `scripts/prereg_check.ts` печатает таблицу
и выходит с кодом 0, только если все пункты `ok`. Нужна полная история git (в CI — шаг
`git fetch --unshallow || true` перед проверкой).

## 4. Гипотезы

`src/validation/hypotheses.ts`:

```ts
export type Verdict = 'confirmed' | 'falsified' | 'no-data';
export interface HypothesisOutcome { verdict: Verdict; value: string; details: Record<string, number | string | boolean> }
export interface Hypothesis {
  id: 'H0' | 'P1' | 'P2' | 'P3';
  statement: string; prediction: string; falsifiedIf: string; // по-русски
  posthoc: boolean;          // true только у H0
  preregFile: string | null; // 'prereg/02_ranking_robustness.md' и т.д.; у H0 null
  compute(ctx: { repoRoot: string; quick: boolean }): HypothesisOutcome;
}
export const HYPOTHESES: Hypothesis[];
export const VERDICT_RU: Record<Verdict, string>; // подтверждена / опровергнута / нет данных
export function evaluateAll(ctx: { repoRoot: string; quick: boolean }): Array<Hypothesis & { outcome: HypothesisOutcome }>;
```

Официальные вердикты берутся из закоммиченных `evidence/daryn/02_*/results.json`,
`03_*/results.json`, `08_*/results.json` и `evidence/paper1_results_0130722.json` (H0). Если файла
нет — `no-data`. `--quick` (дымовой тест для CI) пересчитывает П1 и П2 на малых N **без записи**
и печатает пометку «quick, не официальный вердикт». `npm run hypotheses` (без `--quick`) пишет
`evidence/daryn/hypotheses.json` (массив `{id, statement, prediction, falsifiedIf, posthoc, preregFile,
preregCommit, verdict, verdictRu, value, details}`) и `hypotheses.md` (таблица).

Сценарий вердикта П1 — **независимая** погрешность S защиты по материалам (решение Р3); общий
сценарий считается и печатается рядом для сравнения.

**Поправка 2026-12-05 (круги починки 1–3).** Официальный вердикт П1–П3 даётся только по файлу,
который: проходит `checkPreregistrations` (в `prereg/` нет посторонних файлов; игнорируемые git,
как `.DS_Store`, не считаются), проходит схему `AnalysisResult`, ссылается на коммит, создавший
пререг, получен на чистом дереве (`manifest.dirty = false`) и не быстрым прогоном
(`summary.quick = false`); сохранённый булев вердикт должен совпасть с пересчитанным, иначе —
`no-data` с причиной «inconsistent: …». П3 дополнительно: `evaluateBenchmark` повторяется на
`manifest.inputs` (записи, W, дни SEP, сетка) и все поля summary должны совпасть; W вручную или
`--sep-days` дают вердикт только при аддендуме `prereg/08_second_measurement.addendum-<k>.md`,
закоммиченном до результатов. `npm run hypotheses` отказывается заменить вердикт «подтверждена /
опровергнута» на «нет данных» (`--force` — заменить). Флаги всех CLI анализа разбирает
`src/validation/cliArgs.ts` (неизвестный флаг или значение — выход 2; `--quick` с `--out` внутри
`evidence/` — выход 1). Тесты запускаются с `test/setup/isolateGit.ts` (vitest `setupFiles`).

## 5. Палитра и шрифты — единый источник

`src/report/palette.ts`:

```ts
export const PALETTE: {
  hydrogen: '#6a4ce2'; methane: '#f47230'; poly: '#00a383'; water: '#257de0'; al: '#d99500';
  accent: '#1f47b8'; warn: '#c0261d'; ok: '#1d7a3c'; ink: '#12151b';
  bg: string; panel: string; text: string; body: string; dim: string; grid: string; gridFaint: string; edge: string;
};
export const MATERIAL_COLOR: Record<'hydrogen'|'methane'|'polyethylene'|'water'|'aluminum', string>;
export const ROLE_COLOR: { model: string; measurement: string; warning: string; ok: string };
export const FONT_STACK: { serif: string[]; ui: string[]; mono: string[] }; // первым — Source Serif 4 / IBM Plex Sans / IBM Plex Mono
```

Каждое значение `PALETTE[k]` равно значению токена `--<kebab(k)>` в блоке `:root` светлой темы
`src/ui/styles.css` (сравнение без учёта регистра; `gridFaint` ↔ `--grid-faint`). Тест сверяет.
Имена CSS-токенов, которые читает `main.ts` (`--panel --well --edge --ink --text --body --dim
--accent --warn --mark --grid --grid-faint --band --al --poly --water --hydrogen --methane`), —
контракт: не переименовываются и определены и в `:root`, и в `:root[data-theme="dark"]`
(если тёмная тема их переопределяет — да; если нет — наследуются от `:root`).

**Поправка 2026-12-05 (решение автора после аудита доступности).** В светлой теме линии Al,
CH₄ и ПЭ цветами беты не достигали контраста 3:1 к фону (Al 2,33–2,55). Добавлены токены
**только для линий кривых** `--al-line #b37b00`, `--methane-line #e7560c`, `--poly-line #00977a`,
`--water-line` и `--hydrogen-line` (равны базовым); в тёмной теме каждый `*-line` равен своему
базовому цвету. `palette.ts` экспортирует их как `LINE_COLOR`. Базовые токены и `PALETTE` не
меняются: ими по-прежнему окрашены плашки, легенды и заливки. Старые имена токенов не
переименовываются; список токенов, которые читает `main.ts`, дополняется пятью `*-line`.

**Поправка 2026-12-24 (дизайн «Scientific Editorial», одобрен автором).** Сайт светлый по умолчанию
(ключ темы `dosefield.theme.v5`), тёмная тема — графит, сталь и один сдержанный голубой. Значения
светлого блока `:root`, которые сверяет тест, не изменились, поэтому `palette.ts` и рисунки стенда
прежние. Сменились только шрифты сайта (`--serif` — Source Serif 4, `--ui` — Golos Text); на
`FONT_STACK` рисунков стенда это не влияет. Новые токены: `--page --mut --rule --steel --hot` (синим
`--hot` отмечено только то, что можно изменить), `--night*` и `--f-*` для SVG-рисунков
(`figures.ts`). Блок `.night, .talk` переопределяет `--f-*` и `*-line` тёмными значениями в обеих темах.

Шрифты рисунков стенда: если в `fonts/` (в `.gitignore`) лежат TTF/OTF, генератор регистрирует
их через `GlobalFonts.registerFromPath`; иначе фолбэк: serif — Georgia → Liberation Serif → DejaVu
Serif; ui — Segoe UI → Liberation Sans → DejaVu Sans; mono — Consolas → Liberation Mono → DejaVu
Sans Mono. Генератор печатает, какие семейства реально использованы.

## 6. Анализы Science: идентификаторы, входы, обязательные ключи `summary`

Все случайные анализы — через `mulberry32`/`standardNormal`/`triangular`/`drawSamples` из
`src/validation/monteCarlo.ts`, seed из пререга. У каждого CLI есть `--out <path>` (по умолчанию
`evidence/daryn/<id>/results.json`) и `--quick`, где это имеет смысл.

| id | CLI | ядро (тестируемо, без побочных эффектов) | обязательные ключи `summary` |
|---|---|---|---|
| `01_pstar_stats` | `scripts/pstar_stats.ts` | `pstarStats.ts`: `computePstarStats()`, `linearRegression(x, y)` → `{slope, intercept, slopeSE, slopeCI95:[lo,hi], r2, n}`, `studentTQuantile(p, df)` | `maxAbsPct_ge10`, `maxAbsPct_all`, `maxEnergyMeV_ge10`, `maxMaterial_ge10`, `slopeNegativeAll` (bool), по материалу `<mat>_slope`, `<mat>_slopeLo`, `<mat>_slopeHi`, `<mat>_r2`, `<mat>_bias_lo`, `<mat>_mae_lo`, `<mat>_rmse_lo`, `<mat>_bias_hi`, `<mat>_mae_hi`, `<mat>_rmse_hi` (lo = 1–10 МэВ, hi = 10–1000) |
| `02_ranking_robustness` (П1) | `scripts/ranking_robustness.ts` | `rankingRobustness.ts`: `runRankingRobustness(cfg)` → доля сохранённого ранжирования по t и сценарию | `n`, `seed`, `verdictScenario` = `"independent"`, `minPreservedFraction_independent`, `minPreservedFraction_common`, `worstT_independent`, `worstPair_independent`, `preserved_<scen>_t<t>` для t ∈ {5,10,20,30,40}, scen ∈ {independent, common}, `fluxScenarioMin_*` при необходимости, `p1Holds` (bool, по сценарию вердикта, порог 0,95) |
| `03_mc_deficit` (П2) | `scripts/mc_deficit.ts` | переиспользует `runMonteCarlo`, `tabulateShellDose`, `familyWeights`, `applyWeights` | `n`, `seed`, `maxD_mc_correlated`, `maxD_mc_independent`, `p95D_mc_correlated`, `p95D_mc_independent`, `centralD`, `nAtOrAboveMeasured_mc`, `maxD_family_primaries`, `maxD_family_fragmentation`, `nFamilyAtOrAboveMeasured`, `measuredD` (0,458), `p2Holds` (bool) |
| `04_sobol` | `scripts/sobol_rad.ts` | `sobol.ts`: `saltelliMatrices`, `sobolFromEvaluations(fA, fB, fAB)` → `{S, ST}`, `bootstrapSobol(...)`, `sobolIndices(f, k, N, seed, opts?)` для скалярной f, `ishigami(x, a?, b?)` | для каждого out ∈ {H, D, Q} и входа i ∈ {flux, tissue, shield, W, t}: `<out>_S_<i>`, `<out>_S_<i>_lo`, `<out>_S_<i>_hi`, `<out>_ST_<i>`, `<out>_ST_<i>_lo`, `<out>_ST_<i>_hi`; `<out>_sumS`; `N`, `seed`, `fluxScenario`, `topInputH`, `ishigamiCheckPassed` (bool) |
| `05_repeatability` | `scripts/repeatability.ts` | — | `reproduceNonProvenanceDiffs` (0), `medianH_seed_<seed>` ×3, `halfWidth68H_seed_<seed>` ×3, `medianH_relSpreadPct`, `halfWidth_spreadPP`, `quantile_p16_relChangePct_2000to4000`, `quantile_p84_relChangePct_2000to4000`, `grid_H_pd100_vs_finest_pct` |
| `06_deficit_budget` | `scripts/deficit_budget.ts` | `deficitBudget.ts`: `buildDeficitBudget(inputs)` — чистая функция от уже посчитанных чисел | `model`, `neutronMeasured`, `neutronExtrapolated`, `mcP95Increment`, `geometryIncrement`, `explained`, `residual`, `measured`, `deficit`, `residualShareOfDeficit`, `residualHolds` (bool, остаток > 50 % дефицита) |
| `07_perf_bench` | `scripts/perf_bench.ts` | — | `point_median_ms`, `point_iqr_ms`, `curve_median_ms`, `curve_iqr_ms`, `mcSample_median_ms`, `mcSample_iqr_ms`, `repeats`, `cpu`, `curveUnder1s` (bool) |
| `08_second_measurement` (П3) | `scripts/validate_benchmark.ts` | `benchmarks/index.ts`: `loadBenchmark(id, repoRoot?)` → `Promise<Benchmark \| Benchmark[] \| null>` (async: динамический импорт записи), `validateBenchmarkRecord(x)` → ошибки, `evaluateBenchmark(b)` | пока данных нет — папки `evidence/daryn/08_*` нет; П3 = `no-data` |

Числа `06_deficit_budget` берутся из `03_mc_deficit/results.json` (p95 D, max D по семейству) и
`paper1_results_0130722.json` (модель, нейтроны Köhler 2015), а не пересчитываются.

### Каркас второго измерения

`data/benchmarks/TEMPLATE.ts` экспортирует тип и ничего не регистрирует:

```ts
export interface Benchmark {
  id: string; mission: string; detector: string; period: { startUtc: string; endUtc: string };
  quantity: 'D' | 'H' | 'Q'; value: number; sigma: number; units: string; medium: string;
  shielding: { description: string; arealDensity_gcm2?: number; material?: string };
  source: { citation: string; doi: string; page: string; tableOrFigure: string;
            extraction: 'table' | 'digitized'; digitizationUncertainty?: number };
  status: 'draft' | 'checked-by-author';
  sepDays?: string[]; qDefinition?: string;
}
```

Данные — файл `data/benchmarks/<id>.ts` с `export default` (массив `Benchmark` одного измерения
или один объект); его создаёт **человек**. `npm run validate:benchmark -- --id=<id>` без файла
печатает `нет данных: data/benchmarks/<id>.ts не найден` и выходит с кодом 0. Для записи `draft` отношения к модели не печатаются.

`npm run validate:preflight -- --id=<id>` (`benchmarks/preflight.ts`) — слепая проверка входов: схема, единицы и порядок величин, окно, дни SEP,
пропуски и повторы в записи Оулу, порядок коммитов. Модель она не вызывает. Правила `q-only-refutes` и `q-needs-icrp60` выключены; их включает
строка «Правила кода: …» в аддендуме к `prereg/08`, закоммиченном до результатов (`p3AddendumRules`).

`src/validation/monitorW.ts` + `scripts/w_from_monitor.ts`: разбор CSV формата формы
cosmicrays.oulu.fi (`Timestamp`, `CorrectedCountRate[cts/min]`; отрицательные/нулевые пропускаются),
среднее по окну с маской дней SEP, `W = wFromOuluCountsPerMinute(mean)`; калибровка другого
монитора на Оулу — линейная регрессия суточных средних за перекрывающийся период **с исключением
целевого окна**, наклон с 95 % ДИ. Запись Оулу человек кладёт в `data/monitors/` (описание —
`data/monitors/README.md`). Тест воспроизведения 47,50 / 49,88 пропускается с понятным сообщением,
если файла нет.

### Сверка чисел в .docx

`python3 scripts/check_numbers_ru.py <file.docx> [--json paper1_results.json] [--evidence evidence/daryn]`
— только stdlib (`zipfile`, `xml.etree`); распознаёт десятичные запятую и точку; для каждого числа
в тексте ищет совпадение среди листов JSON с допуском на округление до показанного числа знаков;
печатает найденные, расхождения и «не найдено в JSON» с контекстом ±40 символов; код выхода 0.

## 7. Перенос редизайна (UI)

Источник: собранная бета в `/tmp/claude-0/s/508183519164/scratchpad/beta/` и разбор
`evidence/daryn/beta_diff.md`. Форматированные bundle-ы и нормализатор —
`/tmp/claude-0/s/508183519164/scratchpad/fmt/`, `…/norm.py`.

Критерий эквивалентности (обязателен):

```
npx vite build --base ./ --outDir <tmp>      # из репозитория
esbuild-форматирование + norm.py для main/theme/dose.worker/methods JS
diff с beta: 0 строк в main.js, theme.js, dose.worker.js
CSS: минифицированный CSS сборки побайтно равен beta/assets/theme-BXvNbvHa.css
index.html, methods.html: равны после замены имён файлов с хешем
```

`evidence/daryn/ui_port_check.md` — таблица «функция/выражение → строка в `33e3277:src/ui/main.ts` →
строка в новом main.ts → эквивалентно да/нет» для каждого вызова `computeValidationSummary`,
`computeShieldedDose`, `computeFragmentedDose`, `computeMultiLayerDose` (и их сообщений воркеру),
функций неопределённости и каждого `toFixed`/`toPrecision`/`toLocaleString`/форматирующего
шаблона. Новые выражения (подсказка Fig. 1) — отдельным списком «добавлено: только отображение».

Безопасность: параметры URL («Copy link») валидируются; ничего из URL не попадает в `innerHTML`.

### Пять экранов (2026-12-24)

`index.html` — одна страница с пятью экранами (`#workspace #shield #analytics #validation #talk`).

| Файл в `src/ui/` | Роль |
|---|---|
| `main.ts` | состояние, запросы воркеру, Fig. 1–4, экспорт; после каждого изменения публикует снимок (`publishModel`) |
| `model.ts`, `reading.ts` | снимок и чтение готовых чисел (интерполяция между узлами воркера, суммы, сравнения); дозу не считают |
| `views.ts`, `studio.ts` | переключение экранов по `#`, перерисовка видимого экрана |
| `workspace.ts`, `shield.ts`, `analytics.ts`, `validationView.ts`, `talk.ts` | экраны; меняют конфигурацию только через элементы управления `main.ts` (`controls.ts`) |
| `figures.ts` | SVG-рисунки по снимку |
| `scene3d.ts` | рисунок щита на three.js; загружается только экраном «Защита» |

Правила: экран не вызывает расчёт и не содержит вписанных доз (`test/ui/editorialViews.test.ts`);
рядом с объёмным рисунком стоит подпись, что это иллюстрация, а не расчёт поля; при двух слоях
пометка «не проверено» видна на экранах «Расчёт», «Защита» и «Проверка»; значения глубже границы
применимости подчёркнуты точками, кривые там пунктирные.

## 8. Нумерация рисунков

- Сайт: «График 1–4» на русской странице, «Fig. 1–4» на английской (CSS-счётчик, слово — по
  `<html lang>`): 1 — доза от толщины; 2 — накопленная доза по дням; 3 — спектр без защиты;
  4 — спектр за защитой (порядок — как в DOM). Под каждым графиком строка «на стенде — Рис. N»
  (График 1 → Рис. 9, График 3 → Рис. 2; у Графиков 2 и 4 отдельного рисунка на стенде нет), под
  блоком «Проверка модели» — Рис. 3 и Рис. 4.
- Стенд и работа: «Рис. 1–10» (таблица в `PLAN.md`/задании).
- `figures/stand/INDEX.md`: номер, подпись, файлы, команда, JSON-источник, соответствие сайту. Если
  график есть и на сайте, в подписи на стенде: «На сайте — График N».
- Файлы: `figures/stand/fig01_model.{svg,png}` … `fig10_hypotheses.{svg,png}`.

Формат рисунка: ширина 45 см, PNG 300 dpi (≈ 5315 px), текст ≥ 24 pt при печати; русские подписи;
«Рис. N» + название; под рисунком мелко: источник данных и команда; числа только из
`results.json`; прямые подписи кривых; светлый фон, лёгкая миллиметровка; красный только для
«не прошло / лимит».

Печатный набор (`figures/stand_print/`, `npm run figures:stand-print`): те же рисунки, каждый нарисован
сразу под ширину своей колонки на стенде 135 × 125 см (`PRINT_WIDTH_CM`; раскладка —
`rknp/stand_layout_135x125.md`), PNG 300 dpi + векторный PDF того же размера. Печать в 100 %:
подписи ≥ 24 pt (нижние индексы тоже), заголовки 39,6 pt. Подпись под рисунком не печатается,
строка «Источник» — короткая (файлы без ключей). Числа и сверки — те же, что у 45-сантиметрового набора.

## 9. Тесты по контракту (Tests)

Писать по этому файлу, **не читая реализацию** Science/UI (кроме экспортируемых сигнатур, когда
они появятся). Если реализации ещё нет, тест всё равно пишется; оркестратор запустит его после
слияния частей.

- `test/daryn/`: детерминизм по seed (`runRankingRobustness` на крошечном N, `sobolIndices` на
  Ishigami, `drawSamples`); Ishigami: S₁ 0,3139, S₂ 0,4424, S₃ 0, S_T1 0,5576, S_T2 0,4424,
  S_T3 0,2437 — допуск ±0,02; `linearRegression` на синтетике (известный наклон, ДИ накрывает
  истину, R² = 1 на точной прямой); `checkPreregistrations` на временном git-репозитории (порядок
  верный → ok; результаты раньше пререга → не ok; пререг правлен после → не ok; `preregCommit`
  в results.json неверный → не ok); `loadBenchmark('нет-такого')` → `null`, CLI → «нет данных», код 0;
  схема `results.json` всех закоммиченных `evidence/daryn/NN_*/results.json` через
  `validateAnalysisResult` и обязательные ключи §6; `palette.ts` == токены `styles.css`.
- `test/ui/`: (1) **фиксатура** выражений форматирования из `33e3277:src/ui/main.ts`
  (`git show 33e3277:src/ui/main.ts`) — сохранить один раз в `test/ui/fixtures/format_calls.pre_port.json`;
  тест требует, чтобы каждое выражение из фикстуры присутствовало в текущем `main.ts`, а новые
  выражения были перечислены в `test/ui/fixtures/format_calls.allowed_additions.json` с причиной;
  (2) все `'--token'`, которые читает `main.ts`, определены в `styles.css`.
- CI (`.github/workflows/ci.yml`), **только новые шаги в конце**:
  `git fetch --unshallow || true` → `npm run prereg:check`;
  `npx tsx scripts/reproduce_paper1.ts /tmp/p1.json && python3 evidence/audit_2026-11/compare_json.py /tmp/p1.json evidence/paper1_results_0130722.json`;
  `npm run hypotheses -- --quick`.

## 10. Язык сайта RU / EN (этап 2, 2026-12-06)

**Модуль** `src/ui/i18n.ts` (без зависимостей, импортируется всеми тремя страницами):

```ts
export type Lang = 'ru' | 'en';
export const LANGS: readonly Lang[];                 // ['ru', 'en']
export const DEFAULT_LANG: Lang;                     // 'ru'
export function resolveLang(search: string, stored: string | null): Lang; // чистая: ?lang= → сохранённое → 'ru'; неверные значения пропускаются
export function currentLang(): Lang;                 // resolveLang(location.search, localStorage 'dosefield.lang.v1'); в Node (нет window) — 'ru'
export function t(key: string, lang?: Lang): string; // строка словаря; неизвестный ключ → Error
export function tu(s: string, lang?: Lang): string;  // перевод слов/единиц ВНУТРИ уже отформатированной строки; цифры, знаки и порядок чисел не меняет; в 'en' — тождество
export function applyStatic(root?: ParentNode): void; // data-i18n / data-i18n-attr → textContent / атрибуты; <html lang>, <title>
export function initLangToggle(): void;              // кнопка .lang-toggle: сохранить выбор, ?lang= в URL, перезагрузить страницу
```

- **Словари** `src/ui/i18n/{en,ru}.ts`: `Record<string, string>`, одинаковые наборы ключей, без пустых
  значений. Английские строки этапа 2 — прежний текст сайта; строки пяти экранов (2026-12-24)
  добавлены отдельным блоком в конце каждого словаря.
- **Разметка**: статический текст помечается `data-i18n="key"` (заменяется `textContent`),
  атрибуты — `data-i18n-attr="aria-label:key;title:key2"`. HTML несёт английский текст как запасной.
  `<html lang>` и `document.title` выставляются по языку.
- **Кнопка** `.lang-toggle` в шапке каждой страницы рядом с `.theme-toggle`: показывает язык, на
  который переключит (`EN` в русском режиме, `RU` в английском), `lang` и `aria-label` на том языке.
  Переключение: запись в localStorage, `?lang=` в адресе, `location.reload()` — состояние калькулятора
  уже в URL (`syncURL`), поэтому сохраняется. «Copy link» добавляет `lang=` текущего языка.
- **Числа не меняются**: каждое выражение форматирования чисел и шаблонная строка вокруг него в
  `main.ts` остаются байт в байт (`test/ui/formatCalls.test.ts`, фикстура порта не правится). Слова шаблона меняются только с
  одобрения автора, записью в `format_calls.approved_rewordings.json`; числа в нём — те же. Слова и
  единицы рядом с числом переводятся отдельной строкой словаря или обёрткой `tu(\`…\`)` снаружи
  шаблона. Расчётные вызовы, воркер и данные не трогаются. Русские единицы: мЗв/сут, мГр/сут,
  г/см², МэВ, ГэВ/нукл., Зв.
- `i18n.ts` и словари импортируются в Node без DOM (тесты). Чистая `extractSection(md, heading)` —
  в `src/ui/mdSection.ts` (без DOM); ею пользуются `methods.ts`, тесты и хеш перевода раздела README.
- **Methods**: `methods.ts` берёт `METHODS.md` и раздел README (EN) либо `METHODS.ru.md` и
  `LIMITATIONS.ru.md` (RU). Первая строка каждого перевода —
  `<!-- translation-of: <файл>[#<раздел>] sha256:<хеш исходного текста> -->` (хеш — sha256 hex
  UTF-8 текста: для `METHODS.md` — весь файл; для раздела README — результат
  `extractSection(README.md, 'Limitations, structured')`); тест сверяет хеш с
  текущим оригиналом (перевод устарел → красный тест), а также числа, формулы (`$…$`, блоки кода),
  ссылки и якоря `id` (одинаковые множества в оригинале и переводе). Якоря, на которые ссылаются
  страницы (`#limitations` и т. п.), есть на обоих языках.
- **Evidence**: рамка страницы переводится; тексты гипотез и подписи рисунков — русские в обоих
  режимах (как на стенде), в EN-режиме это оговорено.
- **Зоны**: агент UI — `src/ui/**`, `index.html`, `methods.html`, `evidence.html`; агент Перевод —
  `METHODS.ru.md`, `LIMITATIONS.ru.md`; агент Тесты — `test/i18n/**`. Остальное не трогают.
