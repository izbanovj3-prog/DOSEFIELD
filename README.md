# DOSEFIELD

DOSEFIELD estimates, in your browser, the cosmic-ray radiation dose an astronaut receives behind a
spacecraft wall on a deep-space trip, and checks itself against the dose NASA's Curiosity rover
measured on its way to Mars (MSL/RAD).

![DOSEFIELD in the browser](docs/screenshot.png)

**Try it:** https://izbanovj3-prog.github.io/DOSEFIELD/

## Quick start

1. Open the demo and scroll to **Validation Suite**. It fills in on load with the model next to the
   MSL/RAD measurement (W = 47.50, 16 g/cm² aluminium).
2. In **Mission Configuration**, pick a material under **Layer 1 · structural** (Aluminium,
   Polyethylene, Water, Hydrogen, Methane) and drag **Areal density**. The **Dose-Equivalent (behind
   shield)** readout and the **Dose-Equivalent vs Shield Areal Density** chart update.
3. Switch **Nuclear model** to **+ Fragmentation**, then open **Methods & Limitations** in the top
   bar for the equations and the limitations table.

## Features

- Five shield materials, **Single layer** or **Two layers**, areal density 0 to 40 g/cm², solar
  modulation W 0 to 130, mission duration 10 to 1000 days.
- Proton stopping power within 1.55 % of NIST PSTAR from 10 to 1000 MeV, for all five materials, and within 4.09 % from
  1 to 1000 MeV (all PSTAR energies; the largest deviation is aluminium at 1.25 MeV).
- MSL/RAD cruise comparison at W = 47.50 behind 16 g/cm² Al: dose equivalent 1.318 vs
  1.75 mSv/day (0.75×), mean quality factor ⟨Q⟩ 4.995 vs 3.82 (1.31×).
- Known limitation, shown in the app: secondary particles made in the shield are not transported,
  so absorbed dose is 0.264 vs 0.458 mGy/day (0.58× of the measured value).
- Five live self-checks, a cumulative-dose chart with a 600 mSv mark (for scale only, see the headline), PNG export,
  a plain-text report (**Export report**) and shareable links (**Copy link**).
- Russian and English on every page (**EN** / **RU** button; Russian by default, numbers
  formatted the same in both). The Methods page has a full Russian translation, kept in step with
  `METHODS.md` by tests — see «Язык сайта» below.
- 866 tests (unit, contract, evidence-integrity and translation) and the headless validation scripts run in CI on every push; CI also checks the pre-registration order and the frozen published numbers.

## Run locally

Node.js 22 — the version CI uses, pinned in `package.json` (`engines`) and `.nvmrc`. No
environment variables.

```bash
npm ci
npm run dev            # Vite dev server at http://localhost:5173
```

Other commands, all from `package.json`:

```bash
npm test                  # 866 tests (vitest; 2 skipped: Oulu record not yet in data/, slow Рис. 5 rebuild)
npm run typecheck
npm run validate:phase1   # PASS/FAIL table vs NIST PSTAR
npm run validate:phase2   # GCR dose / LET / Q / dose-equivalent report (no pass/fail gate)
npm run validate:phase3   # shielding sweep + poly<Al trend
npm run validate:phase4   # model vs measured MSL/RAD cruise dose
npm run validate:phase5   # simplified fragmentation → movement toward RAD
npm run verify:deployed   # UI compute path vs frozen published values
npm run report            # regenerate report/ (markdown + 4 PNG plots)
npm run build             # runs the tests first and rewrites src/ui/buildInfo.ts, then builds dist/
npx tsx scripts/reproduce_paper1.ts   # recomputes the paper's numbers into paper1_results.json (git-ignored)
```

## How it works

- **Straight-ahead CSDA transport through a uniform spherical shell.** Each galactic cosmic-ray ion
  (Z = 1 to 28) crosses the same areal density from every direction and slows continuously
  (Bethe stopping power with the Sternheimer density effect; heavy ions by effective-charge
  scaling). What is left deposits dose in a thin water target, and ICRP-60 Q(L) turns that into
  dose equivalent. The model is 1-D by design, not a 3-D field calculation.
- **No constant is tuned to the validation data.** The constants behind the default dose come from cited
  sources (CODATA, PDG, NIST, Matthiä et al. 2013); the original source of two constants of the optional
  fragmentation mode is not confirmed (METHODS §10.1). The solar modulation W = 47.50 is computed from the Oulu
  neutron-monitor record over the RAD averaging window, with solar-particle-event days excluded,
  not from the measured dose. It was not fixed in advance: the first comparison with RAD used W ≈ 30, and
  47.50 replaced it afterwards, which lowered the agreement in dose. The 0.58× absorbed-dose gap stays
  visible instead of being fitted away.

## Paper and code archive

- Paper (SSRN): https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7202101 (DOI 10.2139/ssrn.7202101)
  - An earlier SSRN record of the same paper, 7200778, gives the numbers of an earlier calculation: absorbed dose 0.308 mGy/day
    (0.67×), dose equivalent 1.473 mSv/day (0.84×), ⟨Q⟩ 4.78 (1.25×). The current ones are 0.264 (0.58×), 1.318 (0.75×) and
    4.995 (1.31×). The DOI registry (Crossref, checked 27 December 2026) still lists that older abstract for 7202101 as well.
  - The repository copy (`DOSEFIELD_SSRN_Paper.md`, `.pdf`, `DOSEFIELD_SSRN_abstract.txt`) is an earlier text. It attributes the RAD
    absorbed-dose gap to secondary particles more firmly than the evidence allows and says that the comparison conditions were not
    adjusted afterwards; W was in fact corrected from ≈ 30 to 47.50. Where it differs, this README and [`METHODS.md`](METHODS.md) apply.
- Code archive (Zenodo): https://doi.org/10.5281/zenodo.23433384

## Пакет доказательств для конкурса «Дарын»

Дополнительные анализы к опубликованной модели. Модель и её числа не менялись (`reproduce_paper1`
совпадает с `evidence/paper1_results_0130722.json` во всех полях, кроме `provenance`), ничего не
подгонялось к MSL/RAD. Сводка — [`evidence/daryn/SUMMARY.md`](evidence/daryn/SUMMARY.md); на
сайте — страница **Evidence**.

**Как устроено.** Для каждого анализа сначала закоммичена предрегистрация `prereg/NN_<name>.md`
(допущения, распределения, seed, прогноз, критерий опровержения), и только потом — код и
результаты. `npm run prereg:check` проверяет этот порядок по истории git. Результаты лежат в
`evidence/daryn/NN_<name>/` (`results.json` с манифестом прогона: коммит, чистота дерева, seed,
хеши файлов `data/`; `RESULTS.md` по-русски). Опровергнутые прогнозы записаны как есть.

| анализ | прогноз | вердикт |
|---|---|---|
| H0 (апостериорная, не прогноз) | D/D_изм < H/H_изм < 1 < ⟨Q⟩/⟨Q⟩_изм | 0,58 < 0,75 < 1 < 1,31 |
| 01 статистика PSTAR | отклонение убывает с энергией у всех 5 материалов | подтверждён |
| **П1** ранжирование материалов | порядок H₂ < CH₄ < ПЭ < вода < Al сохраняется ≥ 95 % | **опровергнута**: 82,7 % (ПЭ и вода) |
| **П2** дефицит D — недостающая физика | ни одна выборка входов/геометрии не даёт D ≥ 0,458 | подтверждена: max 0,424. Проверены только неточность входов и геометрия; причина разрыва не установлена |
| **П3** второе измерение | D-отношение ∈ [0,50; 0,70], ⟨Q⟩-отношение > 1 | нет данных |
| 04 индексы Соболя | главный вход — поток (S_T > 0,7), ΣS_i = 1,0 ± 0,1 | поток 0,90 / 0,85; ΣS_i 0,725 — эта часть не выполнена |
| 05 повторяемость | 4 проверки (повтор, seed, N, сетка) | подтверждён |
| 06 бюджет дефицита | остаток > 50 % дефицита (D_изм = 0,458) | подтверждён: 55,0 % при множителе «кремний → вода» 1,38, который принят для RAD. Проверка чувствительности: с множителями 1,21–1,45 из других работ (другие детекторы, поля и условия) было бы 37–60 %; это не доверительный интервал ([раздел F](evidence/free_space_check_2026-12/RESULTS.md)) |
| 07 скорость | кривая сайта < 1 с | **опровергнут**: 1,04 с |

**Команды.**

```bash
npm run prereg:check                    # порядок «пререг → результат» по истории git
npm run hypotheses                      # вердикты H0, П1–П3 из закоммиченных результатов → evidence/daryn/hypotheses.{json,md}
npm run hypotheses -- --quick           # быстрая проверка без записи (её запускает CI)
                                        # официальный прогон не перезапишет вердикт «подтверждена/опровергнута»
                                        # на «нет данных» (выход 1, причина в выводе); --force — перезаписать всё равно
npm run figures:stand                   # рисунки стенда «Рис. 1–10» → figures/stand/ (SVG с текстом в кривых, 4,8 МБ, + PNG 300 dpi, ~1 мин)
npm run validate:benchmark -- --id=<id> # П3: второе измерение (пока «нет данных», код 0)
npm run runs:list                       # журнал прогонов (runs/, не в git)
npx tsx scripts/<analysis>.ts [--quick] [--out <папка>]   # pstar_stats, ranking_robustness, mc_deficit,
                                        # sobol_rad, repeatability, deficit_budget, perf_bench
python3 scripts/check_numbers_ru.py <файл.docx>          # числа в тексте работы против замороженных результатов
                                                         # («совпало» = нашлось такое же число где-то в JSON;
                                                         #  это подсказка, а не проверка — смотреть поле-источник)
```

Полные прогоны занимают от секунды до ~9 минут (`ranking_robustness`) и в `npm test` не входят; CI
запускает только `--quick` и проверки целостности. Официальные результаты получены в чистом дереве
(`dirty: false` в манифесте).

**Что вносит автор.** Данные второго измерения (Semkova et al. 2018, Liulin-MO / ExoMars TGO) —
по шаблону `data/benchmarks/TEMPLATE.ts`, с указанием страницы и таблицы; запись нейтронного
монитора Оулу за окно перелёта — в `data/monitors/` (формат — `data/monitors/README.md`). ИИ эти
числа не вводил.

## Новый дизайн и офлайн-режим

Сайт состоит из пяти экранов: «Расчёт», «Защита», «Анализ», «Проверка» и «Доклад» (по-английски Workspace, Shield,
Analytics, Validation, Talk). Адрес экрана — часть ссылки после `#`. Тема по умолчанию светлая, заголовки и крупные числа
набраны Source Serif 4, остальное — Golos Text; тёмная тема — кнопкой **Тёмная**, по-английски **Dark**. Графики
пронумерованы «График 1–4» (в английской версии — Fig. 1–4), у Графика 1 есть подсказка со значениями всех пяти материалов.
На экране «Защита» есть объёмный рисунок щита (three.js, загружается при первом открытии экрана). Это иллюстрация, а не
расчёт: траектории частиц не нарисованы. Без WebGL вместо него показывается разрез в SVG. «Доклад» рассчитан на проектор:
четыре шага, стрелки на клавиатуре, полный экран.
Под каждым графиком указано, какой рисунок стенда показывает то же самое («на стенде — Рис. 9» и т. д.). Расчёты при смене дизайна не менялись:
экраны показывают числа, которые считает тот же воркер, а строки, которые вызывают расчёт или форматируют число, проверяются
тестом `test/ui/formatCalls.test.ts` (первый перенос дизайна — `evidence/daryn/ui_port_check.md`). Доступность —
`evidence/daryn/a11y_audit.md`.

### Как открыть офлайн

Сайт целиком работает без интернета: расчёт идёт в браузере (Web Worker), данные встроены в
сборку. Из сети подгружаются только шрифты Google; без них текст рисуется системными шрифтами
(Georgia, Segoe UI, Consolas или их аналоги), числа и графики те же. Шрифты в репозиторий не
встроены.

1. Один раз, пока есть интернет: `npm ci`.
2. Собрать: `npm run build` (папка `dist/`).
3. Запустить локальный сервер: `npm run preview` и открыть http://localhost:4173/DOSEFIELD/.
   Подойдёт и любой статический сервер, если `dist/` отдаётся по пути `/DOSEFIELD/`, например:
   `mkdir -p site && cp -r dist site/DOSEFIELD && cd site && python3 -m http.server 8080` →
   http://localhost:8080/DOSEFIELD/.

Открыть `dist/index.html` двойным щелчком (`file://`) нельзя: браузер не загружает модульные
скрипты и воркер с локального диска, страница останется пустой. Проверка —
`evidence/daryn/offline_check.md`.

## Язык сайта: русский и английский

На каждой странице (дозиметр, «Методы и ограничения», «Доказательства») рядом с кнопкой темы
есть кнопка языка: на русской странице она подписана **EN**, на английской — **RU**. По умолчанию
сайт открывается на русском.

- Выбор запоминается в браузере (localStorage) и передаётся в адресе как `?lang=ru` или
  `?lang=en`. «Скопировать ссылку» тоже кладёт язык в ссылку, поэтому жюри откроет её на том же
  языке. Состояние калькулятора при переключении сохраняется: оно и так хранится в адресе.
- Язык открытой страницы определяется один раз при загрузке. Если язык сменили в другой вкладке,
  уже открытая страница его не подхватит: он применится при следующей загрузке.
- Числа не переводятся и не переформатируются: в обоих языках десятичная точка, те же знаки
  после точки. Переводятся только слова и единицы (мЗв/сут, г/см², МэВ/нукл.). Шаблоны
  форматирования чисел в `src/ui/main.ts` не менялись (`test/ui/formatCalls.test.ts`).
- Английская версия — тот же текст, что был до переключателя: словарь `src/ui/i18n/en.ts`
  сверен с прежним кодом и заморожен (`test/i18n/fixtures/en.frozen.json`). Подписи на графиках
  в английском на экранах от 768 до 1920 px рисуются в точности как раньше.
- Страница «Методы и ограничения» на русском показывает полный перевод: `METHODS.ru.md` и
  `LIMITATIONS.ru.md` (раздел README «Limitations, structured»). Первая строка каждого
  перевода хранит sha256 оригинала. Если `METHODS.md` или таблицу ограничений в README изменить,
  тест `test/i18n/translations.test.ts` упадёт, пока перевод не обновят и не перепишут хеш. Тот же
  тест сверяет числа (по строкам таблиц — в том же порядке), формулы, код, ссылки и структуру.
- Без JavaScript страница показывается на английском (текст в HTML — английский). Пока
  скрипт переводит страницу на русский, она скрыта, не дольше 2 с, — чтобы не мелькал английский.

Что осталось латиницей и в русской версии: названия стандартов и программ (NIST PSTAR, MSL/RAD,
HZETRN, ICRP-60), ссылки на литературу, формулы и обозначения, код и данные JSON на странице
«Доказательства». Превью ссылки в мессенджерах (`og:title`) остаётся английским: их сервисы не
выполняют скрипт страницы.

Как устроено: `src/ui/i18n.ts` (выбор языка, `t()`, `tu()` для единиц внутри готовых строк с
числами, перевод разметки по атрибутам `data-i18n`), словари `src/ui/i18n/{ru,en}.ts`, тесты
`test/i18n/`. Контракт — `ARCHITECTURE.md` §10.

## Credits

- GCR spectrum: D. Matthiä et al., *Adv. Space Res.* 51 (2013) 329, coefficients via the reference
  implementation [ssc-maire/CosRayModifiedISO](https://github.com/ssc-maire/CosRayModifiedISO).
- Proton stopping-power reference tables: NIST PSTAR.
- Neutron-monitor record: Oulu neutron monitor (https://cosmicrays.oulu.fi), as bundled with
  CosRayModifiedISO v1.2.12.
- Stopping-power formalism and material constants: Particle Data Group (PDG), "Passage of particles
  through matter".
- Measurement: MSL/RAD, Zeitlin et al., *Science* 340 (2013) 1080; Guo et al., *A&A* 577 (2015) A58.

---

# DOSEFIELD

**A scientifically-honest 1-D model of the radiation dose an astronaut absorbs behind shielding
on a deep-space mission — built from published, cited physics and compared with NASA's MSL/RAD
measurement, with no constant fitted to the validation data.**

### ▶ Live dosimeter — **https://izbanovj3-prog.github.io/DOSEFIELD/**

[![CI](https://github.com/izbanovj3-prog/DOSEFIELD/actions/workflows/ci.yml/badge.svg)](https://github.com/izbanovj3-prog/DOSEFIELD/actions/workflows/ci.yml)
&nbsp; CI runs typecheck · 866 tests · production build · **the five model-check scripts (comparison with NIST PSTAR and MSL/RAD; four with pass/fail gates, phase 2 report-only)** · and an integrity cross-check that the values the app's code path computes match a frozen snapshot of the published values (7 quantities + 2 direction invariants) — on every push.

> ### The headline
> **A Mars round trip means a dose equivalent of roughly 0.7 Sv.** From the dose rate NASA's
> MSL/RAD instrument measured on the one-way cruise to Mars, Zeitlin et al. (*Science* 2013)
> estimated **0.66 ± 0.12 Sv** of dose equivalent for the shortest round trip. For the same cruise DOSEFIELD
> gives 0.75× the measured dose-equivalent rate and 0.58× the measured absorbed-dose rate,
> straight from the Bethe stopping-power formula and a parametric GCR spectrum, so you can watch
> the dose build up in the live app as you change shielding material, thickness, and
> mission duration.
>
> **This is not a comparison with NASA's 600 mSv career limit.** That limit is set in *effective
> dose*: organ doses inside a body, weighted by tissue, with NASA's own quality factor. The numbers here are *dose
> equivalent* at a point in water with the ICRP-60 quality factor. The 600 mSv mark in the app shows
> the scale; it does not show that the limit is exceeded ([`METHODS.md`](METHODS.md) §1.1).

**Proof, not visuals.** The checks — agreement with NIST reference data, the RAD comparison with an honest
error discussion, and a Limitations section — are in the auto-generated report:
**[`report/DOSEFIELD_report.md`](report/DOSEFIELD_report.md)**. For the method itself,
[`METHODS.md`](METHODS.md) — every equation and constant, a worked example you can check by hand,
the provenance ledger (what is cited vs. implemented here), the validation results, and where this
model sits relative to published work &nbsp;·&nbsp; plots:
[NIST](report/plots/nist_validation.png) ·
[shielding curve](report/plots/shielding_curve.png) ·
[RAD comparison](report/plots/rad_comparison.png) ·
[fragmentation](report/plots/phase5_quality.png)

> **Scope — read this first.** A *tractable deterministic one-dimensional model* — a uniform
> spherical shell (the same areal density in every direction), with transport along each ray in the
> continuous-slowing-down approximation — **not** a reimplementation
> of HZETRN/OLTARIS. Every approximation is labeled in the code and the report; the credibility rests
> on the comparison numbers below, not on the UI. Top-line results: proton stopping power within **≤ 1.55 %** of
> NIST PSTAR (≥ 10 MeV), and an MSL/RAD cruise comparison of **0.58×** in absorbed dose and **0.75×** in dose equivalent (primaries only, at the
> Oulu-neutron-monitor-derived W = 47.50, SEP days excluded). Experimental validation of the dose is not established. The
> absorbed-dose gap is documented, not hidden. Secondary charged
> particles and target fragments produced in the spacecraft are not transported and may contribute substantially to it,
> but their dose is not calculated here, and the rest of the gap is not quantitatively explained. The measured cruise
> neutron dose rate, 3.8 ± 1.2 µGy/day, equals only ~2 % of the gap in size (~3 % for the 6 ± 2 µGy/day full-spectrum
> extrapolation, Köhler et al. 2015). No constant is fitted to the validation data.

## Status — MVP compared with NIST PSTAR and MSL/RAD + fragmentation · CI-gated · deployed live

### Phase 1 — physics core + NIST PSTAR benchmark

Phase 1 builds the energy-loss engine and checks it against NIST PSTAR (a calculated reference, not a measurement) **before** any
dose code, per the build plan.

- **Bethe–Bloch** electronic mass stopping power `−(1/ρ)dE/dx` with the **Sternheimer
  density-effect** correction — [`src/physics/stoppingPower.ts`](src/physics/stoppingPower.ts)
- **CSDA range** via integration of inverse stopping power — [`src/physics/range.ts`](src/physics/range.ts)
- Cited material data (Al / liquid water / polyethylene) — [`src/physics/materials.ts`](src/physics/materials.ts)
- Real NIST PSTAR reference tables, pulled 2026-06-16 — [`data/pstar/`](data/pstar/)
- Headless PASS/FAIL validation harness — [`src/validation/runPhase1.ts`](src/validation/runPhase1.ts)

### The model (Phase 1)

```
−(1/ρ) dE/dx = K·z²·(Z/A)·(1/β²)·[ ½·ln(2·m_e·c²·β²·γ²·T_max / I²) − β² − δ(βγ)/2 ]   [MeV·cm²/g]
R(T) = ∫ dE / [−(1/ρ)dE/dx]                                                          [g/cm²]
```

**Approximations (labeled, Phase 1):** shell correction (−C/Z), Barkas (z³) and Bloch (z⁴)
corrections are omitted. Consequence: agreement is sub-percent above ~50 MeV and degrades to
a few percent near 1 MeV, where the Bethe formula reaches its low-energy limit. We report this
honestly rather than tuning it away. Nuclear (elastic) stopping is excluded — it is <0.1% of
the total above 1 MeV — so we compare against PSTAR's *electronic* stopping-power column.

**Result:** stopping power **50/50** points within a few % (10 selected energies per material: ≤1.55% at 10–1000 MeV,
≤4.03% at 1–1000 MeV; over every PSTAR energy the second figure is ≤4.09%, aluminium at 1.25 MeV); CSDA range increment **45/45** (≤2.26% above 10 MeV). Counts are over all five shipped
materials — `npm run validate:phase1` prints them.

### Phase 2 — GCR spectrum → dose → LET → Q(LET) → dose-equivalent

- **GCR differential spectrum** (Z=1..28, solar modulation W) — Matthiä et al. (2013)
  model, the DLR modification of ISO 15390 — [`data/gcr/matthia2013.ts`](data/gcr/matthia2013.ts)
- **Heavy-ion stopping** via Barkas effective charge `z_eff²` scaling of the Phase-1 engine
  — [`src/physics/ionStopping.ts`](src/physics/ionStopping.ts), [`effectiveCharge.ts`](src/physics/effectiveCharge.ts)
- **ICRP-60 quality factor** `Q(LET)` — [`src/physics/qualityFactor.ts`](src/physics/qualityFactor.ts)
- **Free-space dose pipeline** (absorbed dose, LET, dose-equivalent, ⟨Q⟩, per-species) —
  [`src/dose/doseModel.ts`](src/dose/doseModel.ts), report [`src/validation/runPhase2.ts`](src/validation/runPhase2.ts)

```
S_ion(E/n) = z_eff(Z,β)² · S_proton(E/n)          z_eff = Z·[1 − exp(−125·β·Z^−2/3)]   (Barkas)
LET = S_water · ρ · 0.1 [keV/µm]                  Q(L): 1 (L<10), 0.32L−2.2 (10–100), 300/√L (>100)
D = 1.602e-10 · Σ_Z ∫ 4π·J_Z(E)·S_water(Z,E) dE   H = Σ Q(LET)·D
```

**Free-space solar-min result (W=0, primaries only):** absorbed dose **0.48 mGy/day** and
integral flux **5.5 /cm²/s** are of the expected order (checked only by coarse sanity ranges in
`runPhase2.ts`; no literature benchmark is claimed here); iron alone carries ~27%
of dose-equivalent. Point dose-equivalent **H ≈ 2.9 mSv/day** and **⟨Q⟩ ≈ 6.1** are *upper
bounds* — they exceed shielded measurements (RAD 1.75 mSv/day, ⟨Q⟩ 3.82) precisely because there
is no shielding yet to slow HZE ions or add low-Q secondaries (Phase 3 adds shielding, Phase 5 projectile
fragmentation; neither closes the RAD absorbed-dose gap).

**Approximations (labeled, Phase 2):** primaries only (no fragmentation/secondaries),
thin target (no self-shielding), `z_eff²` heavy-ion scaling (omits Barkas z³/Bloch z⁴).

### Phase 3 — shielding transport + interactive dosimeter UI

- **Straight-ahead CSDA transport through a uniform spherical shell** (each ray crosses the same
  areal density t; the one-layer maths along a ray is the familiar "slab" step) — ion range tables per shield material with range↔energy
  inversion, residual-energy `E_out(E_in,t)` ([`src/physics/ionRange.ts`](src/physics/ionRange.ts),
  [`src/dose/shieldedDose.ts`](src/dose/shieldedDose.ts)). Integrated in residual-energy space so
  the slow-exiting-particle LET spike cancels analytically (smooth, jitter-free curves).
- **Dose-equivalent vs shield areal density** for Al / polyethylene / water —
  [`src/validation/runPhase3.ts`](src/validation/runPhase3.ts).
- **Vite dosimeter UI** ([`src/ui/`](src/ui/)) — instrument-grade controls (material, thickness,
  solar condition, mission duration), live readout with a 600 mSv mark for scale, an
  overlaid dose-vs-thickness chart, and a live validation suite. Heavy integrations run in a
  Web Worker.

```
R_shield(E_in) ≤ t  → stops in shield;   else  E_out = R_shield⁻¹(R_shield(E_in) − t)
H(t) = κ · Σ_Z ∫ 4π·J_Z(E_in) · S_water(Z,E_out) · Q(LET(E_out)) dE_in
```

**Result (a model property, not a measurement):** in the model's central values dose-equivalent rises along
**hydrogen < methane < polyethylene < water < aluminium** at every areal density from 5 to 40 g/cm², the order of
hydrogen content (⟨Z/A⟩). Hydrogen is ~44% below aluminium at 40 g/cm², polyethylene, the best *solid*, ~12% at 20.
Input uncertainty leaves "hydrogen-rich shields beat aluminium" standing, but not "polyethylene beats water": with
an independent ±4.3% stopping-power error per material the full order holds in 82.7–85.5% of draws, below the
pre-registered 95% (П1 falsified, [`evidence/daryn/02_ranking_robustness`](evidence/daryn/02_ranking_robustness/RESULTS.md)).
That share has a sampling error of about ±1.2 points (1000 draws) and is conditional on the assumed error (about 98–99% at ±2%);
it is not the probability that the order is right. The same error put water level with or above aluminium in 33 of 2 million
draws and polyethylene in none (post-hoc, `research/overnight/scripts/a1_revision_checks.ts`).
The range table reproduces NIST PSTAR proton ranges in Al to <0.4% (9.98 vs 10.01, 412.2 vs
412.4 g/cm²), and t=0 reduces exactly to the Phase-2 free-space dose. Aluminium shows
diminishing returns (only ~60% reduction across 40 g/cm²). 

**Honest caveat: nuclear collisions are left out of this mode.** Four things have to be kept apart:

- *Interaction probability* (calculated): per g/cm², heavy ions collide sooner in polyethylene than in aluminium. Over
  20 g/cm² an iron nucleus interacts with a probability of 95% against 60%.
- *Fragments produced*: what comes out of a collision is an assumption of the Phase 5 mode, not a calculation.
- *Transport of secondaries* made in the shield itself (protons, target fragments, neutrons): not modelled in any mode.
- *Dose*: so the interaction probability alone does not give the dose of the secondary field, and the full advantage of
  polyethylene is not computed here. Full transport codes find more reasons for it, which this model lacks: hydrogen slows and
  absorbs neutrons better, and target fragmentation is smaller (Norman et al., NASA NTRS 20170005580, section I).

### Phase 4 — MSL/RAD cruise-dose comparison + auto-generated report

- **RAD comparison** — model dose-equivalent behind ≈16 g/cm² of aluminium at the cruise modulation
  W = 47.50 (Oulu neutron-monitor mean over the Zeitlin et al. 2013 averaging window, 6 Dec 2011 –
  14 Jul 2012, excluding the days of the five SEP events listed by Guo et al. 2015; SEP-masked
  full-cruise mean W = 49.88 as a check; unmasked 49.50 / 51.47). W comes from the monitor record, not from the measured dose, but it was
  corrected from W ≈ 30 after the first comparison, not fixed in advance —
  [`src/dose/radComparison.ts`](src/dose/radComparison.ts), [`src/validation/runPhase4.ts`](src/validation/runPhase4.ts).
- **Auto-generated portfolio report** — markdown + 4 PNG plots (NIST validation, shielding curve,
  RAD comparison, fragmentation ⟨Q⟩) — [`src/report/generateReport.ts`](src/report/generateReport.ts) → [`report/DOSEFIELD_report.md`](report/DOSEFIELD_report.md).

| quantity | model | measured (RAD) | ratio |
|---|---|---|---|
| absorbed dose | 0.264 | 0.458 mGy/day | **0.58** |
| dose-equivalent | 1.318 | 1.75 mSv/day | **0.75** |
| mean ⟨Q⟩ | 4.995 | 3.82 | **1.31** |

**Result (one comparison with a measurement; experimental validation not established):** absorbed dose 0.58×, 6.1σ of RAD low; the measured 1.75 mSv/day lies *above* the
model's W/shielding bracket (1.21–1.48 mSv/day for W 47.50–49.88 × 10–20 g/cm²). The disagreement is physically coherent:
absorbed dose is *under*-predicted (untransported spacecraft secondaries may contribute substantially) while ⟨Q⟩ is *over*-predicted
(no fragmentation to break HZE ions into lower-LET fragments) — partly cancelling in H. Both point
to Phase 5. Measured: Zeitlin et al., *Science* 340 (2013) 1080; Guo et al., *A&A* 577 (2015) A58.

#### Propagated input uncertainty

The dose-equivalent carries a **1σ-style input-uncertainty band of ≈20.5%**, propagated in
quadrature from cited sources (implemented in
[`src/validation/uncertainty.ts`](src/validation/uncertainty.ts), displayed live in the UI as a
shaded band and a ± readout):

- **GCR flux ±20%** — the DLR (Matthiä 2013) model's full-spectrum absolute relative difference
  vs AMS-02 hydrogen data (Norbury et al. 2018, *Life Sci. Space Res.* **18**, 64–71, Table 1:
  14% <1.5 GeV/n, 5.3% 1.5–4, 22% >4, 2.7% 4–20 GeV/n, 20% full spectrum; helium ≤ 2.8%
  everywhere). The full-spectrum value is used because the dose integral spans the whole
  spectrum; it is not the largest entry (22%). The Z ≥ 3 spectra are *assumed* comparable — a
  stated assumption: Whitman et al. 2019 (LSSR 22, 76) cover only Li–O. For Z ≥ 9 only limited
  comparisons exist: Matthiä et al. 2013 report 7% for Si and Fe (ACE/CRIS) and 11% for Fe
  (HEAO-3-C2), and a post-hoc check here against ACE/CRIS
  ([`evidence/free_space_check_2026-12/`](evidence/free_space_check_2026-12/RESULTS.md), 69–496 MeV/n,
  one solar condition) agrees within 20% for 16 of 19 species, while Mg, Na and P differ by 31–35%.
  None of this is a validation, and none of it supports the 20% figure for every heavy ion.
- **Stopping power ±4%** — ICRU Report 49's stated upper bound for compounds (applied to all materials, conservatively) in the high-energy
  region (via the NIST STAR documentation), plus this run's computed ≤1.55% implementation
  deviation vs PSTAR, in quadrature.
- **Not included, deliberately:** the un-modeled secondary-particle production (it may contribute
  substantially to the 0.58× gap below, by an amount not established; a model-form limit, not an input error), and ICRP-60 Q(L), which is
  a regulatory convention with no measurement uncertainty to propagate.

#### On the remaining absorbed-dose gap

The model computes **0.264 mGy/day** of absorbed dose behind the RAD configuration (W = 47.50)
against the measured **0.458 ± 0.032 mGy/day** (ratio 0.58), and **1.318 vs 1.75 ± 0.30 mSv/day**
of dose-equivalent (ratio 0.75). The gap is measured but not fully explained; its structure is consistent with a
model in which no constant was fitted to the comparison data:

- **Secondary charged particles may contribute substantially; their share is not established.** RAD's
  silicon detector counts the charged particles the spacecraft shell produces — secondary protons, target
  fragments — while this model transports primaries (plus simplified projectile fragmentation). The neutron
  component was measured directly during the same cruise: **3.8 ± 1.2 µGy/day** from the measured
  12–436 MeV spectrum (medium not stated in the abstract), **6 ± 2 µGy/day and 30 ± 10 µSv/day**
  extrapolated to 0.1–1000 MeV (Köhler et al. 2015) — ≈0.8 % (measured) and ≈1.3 % (extrapolated) of
  the measured absorbed dose, and ≈2 % / ≈3 % of the 0.194 mGy/day deficit — and, being neutral, it is largely not
  part of the silicon-detector dose RAD reports as D in the first place. Neutrons
  therefore do not explain the gap. By exclusion, secondary *charged* particles and target fragments produced in the
  shielding are a candidate for a substantial part of it; their dose is not calculated here. A post-hoc
  check that scales Artemis-I flight data to RAD's shielding gives 63, 69, 73 and 79 % of the gap in silicon for four
  choices of method (an older slab calculation: 41–60 %). These are a spread of central values, not a confidence
  interval: RAD's own ±23 µGy/day error moves them to 52–98 %, and the interpolation error is not included. So neither
  the share of the secondaries nor the remainder is quantitatively established ([evidence note](evidence/free_space_check_2026-12/RESULTS.md)).
- **The two errors are coherent and partially cancel.** Absorbed dose is *under*-predicted
  (secondary production is missing from the model) while ⟨Q⟩ is *over*-predicted at 4.995 vs 3.82 (no fragmentation
  softening of the HZE LET spectrum); their product H = ⟨Q⟩·D lands closer to the measurement
  (0.75×) than either factor alone.
- **Shielding uncertainty does not rescue the absorbed dose.** Over the plausible 10–20 g/cm²
  aluminium bracket (W = 47.50) the model spans 0.28–0.26 mGy/day; weighting the three RAD shielding
  bins (representative depths 2.5/9/54 g/cm², chosen by the author before the first comparison with MSL/RAD: the author's
  statement of 24 December 2026; git first shows them on 9 October 2026, together with their calculation)
  gives D ratio 0.59 (H 0.83) — the D gap survives the geometry
  uncertainty, which is consistent with missing particle *production* but does not prove it. (Dose-equivalent at the thin end, 1.48 mSv/day, is within the measurement's
  ±0.30.)

Finding out how much of this gap the secondaries account for requires full secondary-particle transport —
HZETRN / OLTARIS territory, deliberately outside this model's scope. It stays labeled, not patched.

#### Limitations, structured

Every omission, its expected direction, and its magnitude — citable, computed, or explicitly
marked as not quantified in this work. Nothing on this list is hidden in the UI: each item is
labeled where it matters.

| omission / approximation | direction of effect | magnitude | source |
|---|---|---|---|
| Secondary charged particles & target fragments not transported | absorbed dose **under**-predicted | may contribute substantially to the 0.58× RAD gap (0.264 vs 0.458 mGy/day at W = 47.50, computed); neither their share nor the remainder is quantitatively established | this work vs Guo et al. 2015 |
| Secondary neutrons not transported | dose **under**-predicted | small: 3.8 ± 1.2 µGy/day measured (12–436 MeV); 6 ± 2 µGy/day, 30 ± 10 µSv/day extrapolated to 0.1–1000 MeV — ≈0.8 % / ≈1.3 % of the measured D, ≈2 % / ≈3 % of the D deficit | Köhler et al. 2015 |
| No fragmentation softening of HZE LET (primaries mode) | ⟨Q⟩ **over**-predicted | 4.995 vs 3.82 measured (1.31×, computed); the fragmentation mode moves it to 4.60 | this work vs Zeitlin et al. 2013 |
| Shell, Barkas (z³), Bloch (z⁴) corrections omitted | stopping power error grows at low E | ≤1.55% at 10–1000 MeV; at 1–1000 MeV ≤4.03% at the 10 energies checked in every CI run and ≤4.09% over all PSTAR energies (aluminium, 1.25 MeV) | NIST PSTAR |
| High-Z shield materials excluded | n/a (deliberately not offered) | reproducible as of 2026-08-31: max stopping-power deviation ≥10 MeV is **6.19% for lead (Z=82)** and **2.50% for titanium (Z=22)** vs **1.55% for shipped aluminium (Z=13)**, against a 2.5% gate — lead fails decisively, titanium only marginally. PSTAR tables and the check now ship (`data/pstar/{lead,titanium}.ts`, `test/highZRejection.test.ts`); the far larger percentages quoted historically are **not** what this repo computes. | this work vs NIST PSTAR (matno 082 / 022) |
| Heavy-ion stopping via z_eff² scaling | few-% level at low E/n | not separately quantified in this work (subsumed in the RAD comparison) | Barkas 1963 convention |
| Straight-ahead 1-D geometry: one uniform areal density in every direction (spherical shell) | RAD sat behind an anisotropic distribution (most solid angle <10 g/cm²) | H over the 10–20 g/cm² bracket (W = 47.50): 1.48–1.23 mSv/day; three-bin check H 0.81–0.88×, D 0.59–0.61× (computed); D gap survives | Guo et al. 2015 shielding model |
| GCR spectra for Z ≥ 3 not directly constrained by AMS comparison | unknown sign | assumed comparable to H (±20%) — stated assumption | Norbury et al. 2018 covers H, He; Whitman et al. 2019 covers Li–O only |
| Constant GCR rate over the mission (no solar-cycle variation, no SPE) | mission totals are snapshots at fixed W | direction known, magnitude scenario-dependent — not quantified in this work | labeled in UI timeline |
| Thin-target tissue dose (point dose equivalent H in water — not effective dose E) | no body self-shielding in the headline number | organ panel adds 0.007/0.3/5 g/cm² depth-doses (computed); full phantom out of scope | NASA/NCRP depth convention |
| ICRP-60 Q(L) rather than ICRP-103 wR | convention choice, not an error | not applicable — definitional; stated to match RAD's Q-based reporting | ICRP-60; Zeitlin et al. 2013 |
| Multi-layer stacks beyond the single-layer limit | unvalidated (no NASA layered measurement) | reduces to the single-layer uniform-shell result (the one compared with PSTAR and MSL/RAD) at the limit: 0.05% in H, 0.13% in D in primaries mode, exactly with fragmentation (computed; the test asserts <0.5%) | this work |

#### Where this sits among published transport codes

Only real published values with real citations; a cell reads *not available* where no verified
published number for that configuration was found — it is not estimated to fill the table.
**The two configurations are different and not directly comparable** (cruise: inside the
spacecraft, ≈16 g/cm² Al-eq; surface: Gale crater under atmosphere + planetary shadowing) —
the surface rows are context for how full 3-D codes fare against the same instrument, not a
benchmark for this model.

| configuration | model | D [mGy/d] | H [mSv/d] | source |
|---|---|---|---|---|
| MSL **cruise** (16 g/cm² as Al, W = 47.50, 2011–12) | **DOSEFIELD** (1-D, primaries) — computed | 0.264 | 1.318 | this work |
| MSL cruise, same | measured, MSL/RAD | 0.458 ± 0.032 | 1.75 ± 0.30 | Zeitlin et al. 2013; Guo et al. 2015 |
| MSL cruise, same | HZETRN / OLTARIS / GEANT4 / PHITS | *not available* | *not available* | no verified published per-code cruise value found |
| Mars **surface** (Gale, GCR) | GEANT4, PHITS, HZETRN/OLTARIS (range over codes) | 0.16–0.20 (tissue) | 0.51–0.60 | Matthiä et al. 2016 |
| Mars surface, same | measured, MSL/RAD | 0.21 ± 0.04 | 0.64 ± 0.12 | Matthiä et al. 2016 |

Reading the context honestly: on their own surface benchmark the full 3-D transport codes land
at 0.76–0.95× of the measured tissue dose and 0.80–0.94× of the measured dose-equivalent, and
the 2016 blind-challenge workshop, also on surface data, reported that "differences of factors of
two are not uncommon with some differences an order of magnitude" (Hassler & Norbury 2017). Neither result
says how accurate a cruise calculation should be, so neither excuses the 0.58×/0.75× here. That gap is
judged on its own: the missing physics is named above, not absorbed into fitted parameters.

### Phase 5 — simplified nuclear fragmentation (optional, post-MVP)

A simplified projectile-fragmentation model (Bradt–Peters charge-changing cross-sections,
single-collision fragment buildup) — [`src/physics/fragmentation.ts`](src/physics/fragmentation.ts),
[`src/dose/fragmentedDose.ts`](src/dose/fragmentedDose.ts), [`src/validation/runPhase5.ts`](src/validation/runPhase5.ts).
HZE primaries attenuate (`λ = A_t/(N_A·σ)`) and break into fragments with an assumed, flat charge spectrum. Two
results, with no parameter fitted to RAD:

- **⟨Q⟩ softens** 4.995 → 4.598, toward the measured 3.82, behind 16 g/cm² Al at W = 47.50.
- **Polyethylene's advantage grows** 11.6% → **33.3%** at 20 g/cm² — iron's charge-changing mean
  free path is 6.8 g/cm² in poly vs 21.8 in Al (calculated: ~90% of Fe interacts within 16 g/cm² vs ~52%).
  Polyethylene already wins without fragmentation; in this model fragmentation widens the gap. Whether it is the main
  reason in reality is not shown here, because the secondaries made in the shield are not modelled.

**How firm is 33.3%?** It is the central output of this mode, not a physically validated estimate. The cross-section
formula is 1.2–1.85 times too large for hydrogen targets, measured with N, O, Ne, Mg and Si ions
([arXiv:1102.2848](https://arxiv.org/abs/1102.2848), [arXiv:0812.0236](https://arxiv.org/abs/0812.0236)), and
fragments are scored as if born at the exit face. Correcting these, and keeping the protons, one at a time or
together gives **26–33%** (post-hoc check,
[`a1_revision_checks.ts`](research/overnight/scripts/a1_revision_checks.ts)). This is a sensitivity range, not an
uncertainty interval or a bound: repeated collisions of fragments, which would probably raise it, and secondaries from
the shield are still missing.

**How the fragmentation mode treats protons:** protons are also removed by nuclear interactions
(λ = 77.9 g/cm² in Al), but their products — secondary protons, neutrons, target fragments — are
the field this model does not transport, so they are counted as lost. That is about half
(50.7%) of the drop of D from 0.264 to 0.221 mGy/day at the RAD point; keeping the protons would
give ⟨Q⟩ 4.278 and a polyethylene advantage of 30.4% (METHODS §7).

**Honest limitation:** absorbed dose does *not* rise toward 0.46 mGy/day — this model omits the
secondary charged particles and target fragments (and, to a minor extent, neutrons), which may carry a substantial part of the shielded dose. That is HZETRN's
job and is deliberately out of scope; Phase 5 isolates the ⟨Q⟩-softening and material-ordering.

### v2.0 — multi-layer shielding, mission presets, cumulative-dose timeline

Three product features built on the same CSDA engine — no new physics, no new
approximations beyond what's already labeled above.

- **Multi-layer shielding** — a shield stack (e.g. an aluminium structural layer plus a
  polyethylene inner lining), integrated sequentially outermost→innermost in the same
  residual-energy space as the single slab —
  [`src/dose/multiLayerDose.ts`](src/dose/multiLayerDose.ts). Reduces *exactly* to the
  single-layer result for a one-layer stack (0.05% in H / 0.13% in D in primaries mode, exact
  with fragmentation; asserted to <0.5%). **Honest caveat:
  unvalidated beyond the single-layer limit** — there is no NASA layered measurement to check
  a two-layer stack against, and the UI labels the result as such.
- **Mission presets** — Mars Cruise / Lunar Gateway / Artemis Transit: illustrative shield
  stacks for orientation, explicitly labeled in the UI as **not actual spacecraft specs**.
- **Cumulative-dose timeline** — a second hand-rolled canvas chart plotting dose-equivalent
  accumulated over the mission duration, with marks at 600 mSv (the NASA-STD-3001 career limit is
  set in effective dose, so the mark is for scale only) and at the NCRP 50 mSv occupational
  reference, and the day on which H reaches 600 mSv.

All three are covered by the existing test suite (multi-layer's single-layer-equivalence
invariant is asserted in `test/phase3.test.ts`); none of them touch or relax the Phase 1–5
validation gates.

## Project structure

```
src/
  physics/          energy-loss & nuclear engine (compared with NIST PSTAR first)
    constants.ts        CODATA 2018 physical constants
    materials.ts        cited material data (Al / water / PE / liquid H₂ / CH₄; Pb, Ti as references)
    stoppingPower.ts    Bethe–Bloch + Sternheimer density effect      (Phase 1)
    range.ts            CSDA range via ∫ dE / S                        (Phase 1)
    effectiveCharge.ts  Barkas z_eff(Z,β)                              (Phase 2)
    ionStopping.ts      heavy-ion stopping via z_eff² scaling          (Phase 2)
    qualityFactor.ts    ICRP-60 Q(LET)                                 (Phase 2)
    ionRange.ts         per-material ion range tables + inversion      (Phase 3)
    fragmentation.ts    Bradt–Peters charge-changing cross-sections    (Phase 5)
  dose/             dose pipelines built on the physics engine
    doseModel.ts        free-space GCR dose / LET / H / ⟨Q⟩            (Phase 2)
    shieldedDose.ts     CSDA transport through the shell, residual-energy space (Phase 3)
    radComparison.ts    model vs MSL/RAD cruise dose                   (Phase 4)
    fragmentedDose.ts   fragmentation-corrected shielded dose          (Phase 5)
  validation/       headless PASS/FAIL harnesses (runPhase1..5.ts)
  report/           generateReport.ts → markdown + PNG plots          (Phase 4)
  ui/               Vite dosimeter (main.ts, styles.css, dose.worker.ts)
data/
  pstar/            NIST PSTAR reference tables (accessed 2026-06-16)
  gcr/              Matthiä et al. (2013) GCR spectrum coefficients
  rad/              MSL/RAD measured cruise-dose values
test/               vitest regression lock (physics + phase2..5)
```

How to install and run everything is in [Run locally](#run-locally) at the top of this file.

## Data sources

- **NIST PSTAR** — stopping power & range tables for protons,
  <https://physics.nist.gov/PhysRefData/Star/Text/PSTAR.html>. Aluminium, water, and
  polyethylene tables accessed 2026-06-16; hydrogen and methane tables accessed 2026-06-27
  (see per-material source comments in [`data/pstar/`](data/pstar/)).
- **Sternheimer density-effect parameters** — PDG Atomic & Nuclear Properties (2023),
  from R.M. Sternheimer, M.J. Berger, S.M. Seltzer, *At. Data Nucl. Data Tables* **30**, 261 (1984).
- **GCR spectrum** — D. Matthiä, T. Berger, A.I. Mrigakshi, G. Reitz, "A ready-to-use galactic
  cosmic ray model", *Adv. Space Res.* **51** (2013) 329–338, doi:10.1016/j.asr.2012.09.022
  (DLR-modified ISO 15390; coefficients via reference implementation `ssc-maire/CosRayModifiedISO`).
- **Quality factor** — ICRP Publication 60 (1991), *Annals of the ICRP* 21(1–3).
- **Effective charge** — W.H. Barkas, *Nuclear Research Emulsions* (1963).
- **MSL/RAD measurements** — C. Zeitlin et al., *Science* **340** (2013) 1080, doi:10.1126/science.1235989;
  J. Guo et al., *A&A* **577** (2015) A58, doi:10.1051/0004-6361/201525680.
- **MSL/RAD cruise neutron spectrum** — J. Köhler et al., "Measurements of the neutron spectrum
  in transit to Mars on the Mars Science Laboratory", *Life Sci. Space Res.* **5** (2015) 6–12,
  doi:10.1016/j.lssr.2015.03.001.
- **GCR-model accuracy vs AMS-02** — J.W. Norbury, K. Whitman, K. Lee, T.C. Slaba, F.F. Badavi,
  "Comparison of space radiation GCR models to recent AMS data", *Life Sci. Space Res.* **18**
  (2018) 64–71.
- **Stopping-power accuracy** — ICRU Report 49 (1993), as quoted in the NIST STAR documentation
  (collision stopping powers: 1–2% elements, 1–4% compounds, high-energy region).
- **Transport-code context** — D. Matthiä et al., "The Martian surface radiation environment —
  a comparison of models and MSL/RAD measurements", *J. Space Weather Space Clim.* **6** (2016)
  A13, doi:10.1051/swsc/2016008; D.M. Hassler & J.W. Norbury, MSL/RAD modeling workshop
  proceedings, *Life Sci. Space Res.* **14** (2017) 1–2.
- **Physical constants** — CODATA 2018.

## Status: all phases complete

The required MVP (Phases 1–4) and the optional Phase 5 are **done and compared with NIST PSTAR
(agrees within 1.55 % at ≥ 10 MeV) and NASA MSL/RAD (absorbed dose 0.58×, dose-equivalent 0.75× of the
measurement)**; the v2.0 product features (multi-layer shielding, mission presets, dose
timeline — above) ship on top without touching the validation gates. Possible future extensions
(explicitly *not* attempted here): transport of the secondary field made in the shield (charged
secondaries, target fragments and neutrons; it may contribute substantially to the absorbed-dose gap, by an amount not established), multi-generation fragmentation cascades, 3-D geometry, and energy-dependent nuclear
cross-sections — i.e. the territory HZETRN/OLTARIS occupy.

**Version numbers.** `1.0.1` (`package.json`, `CITATION.cff`, tag `paper1-v1.0.1`, Zenodo) is the version of
the archived code and the frozen numbers. `v2.3` in the page header is the release label of the website
(`src/ui/version.ts`, `CHANGELOG.md`). They count different things and are not expected to match.

## Author

**Zhanbolat Izbanov**¹
¹ National School of Physics and Mathematics (RFMSH), Almaty, Kazakhstan

A Grade 11 student project with one author; it was also a NASA Stardance Challenge entry. The author set the direction of
the research, made the scientific decisions and is responsible for the project. The code, the tests, the search for sources
and the documentation were made with an AI coding assistant, Claude Code (see
[Tooling & AI-assistance disclosure](#tooling--ai-assistance-disclosure)).

Suggested citation: Izbanov, Z. (2026). *DOSEFIELD: a transparent 1-D deep-space radiation dose
and shielding model with source-traceable constants* (version 1.0.1). Zenodo.
<https://doi.org/10.5281/zenodo.23433384>

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.23433384.svg)](https://doi.org/10.5281/zenodo.23433384)
— archived code of tag `paper1-v1.0.1`. Source: <https://github.com/izbanovj3-prog/DOSEFIELD>. For a journal submission, match the
author/affiliation line to the venue's own submission template — it may require a different
format than the one above.

<!-- Keep it factual; do not claim anything about the process that the author cannot defend. -->
## Tooling & AI-assistance disclosure

The code, tests and documentation drafts in this repository were written with the help of an AI assistant (Anthropic
Claude, through Claude Code and the Claude desktop application), used throughout development.
By the author's statement (24 December 2026), no other AI tools were used at any point of the development.
[`AI_USAGE_LOG.md`](AI_USAGE_LOG.md) lists the assistant's sessions since August 2026; its sections on
what was done with AI, what the author decided and checked, and how the author explains it (§1–§3) are not filled in yet: only the
author can and must fill them in. Commit counts do not show who did
what: the assistant also made commits that carry the author's signature and no trailer (log §0.1, §0.2), and earlier work is
not itemised, so the exact split cannot be established.

By the author's own statement (23 December 2026), the author set the direction of the research and the physical statement
of the problem, chose the physical relations and formulas from the literature, found the NIST PSTAR values for the five
shielding materials and personally transferred all of them by hand (confirmed on 24 December 2026), interpreted the
results, and is responsible for the project. The ban on fitting the model to a comparison result, and the decision to report the dose gap instead of removing it, are the author's
own scientific decisions. Claude Code was used to write and change code, to carry out calculations, including automated
numerical integration, to run tests and compare the results with reference data, to find sources, extract information from
them and explain the physical relations, and to prepare documentation and text drafts. For sources other than the PSTAR
tables it is not recorded which the author found and which the assistant found. **The author did not derive all the formulas
independently and has not independently checked every source, formula, implementation and result.**
The automated tests show that the code reproduces its own numbers and stays within the set tolerances; they do not show
that the physics is correct. This repository holds no independent expert review.

The results rest on checks that anyone can run again, not on trust in the tool. Physical constants carry
a citation that predates the comparison they are used in, with exceptions whose origin is not established: r₀ and b
of the fragmentation cross-section and the density of liquid methane (METHODS §10.1). The NIST PSTAR reference tables for the five shielding
materials were entered by hand from NIST's own output, by the author personally, according to the author's
statement; the two high-Z
reference tables used only to document why lead and titanium are rejected were retrieved by the AI assistant from the same
NIST form (log §0.1; PSTAR publishes no bulk download either way); and the code behind every number reported on the
site, in the report and in this README runs on each push in the CI suite — typecheck, 866
tests, a production build, the five model-check scripts, and a cross-check of the app's
code path against a frozen snapshot of the published values (the prose itself is not parsed, so
a number typed into text is checked by re-running `scripts/reproduce_paper1.ts`).
A number that cannot be reproduced by running the code does not belong in this repository.

## License

The code is released under the **MIT License** — see [`LICENSE`](LICENSE). This applies to
the model and tooling only; the third-party scientific data it depends on (NIST PSTAR, the
Matthiä et al. GCR model, ICRP-60, and the MSL/RAD measurements) remains under its own terms
and is credited under [Data sources](#data-sources) above.
