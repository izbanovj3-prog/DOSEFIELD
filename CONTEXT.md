# DOSEFIELD — контекст работы «Дарын: пакет доказательств + перенос редизайна»

Рабочий документ для автора, ИИ-агентов и проверяющих. План — [`PLAN.md`](PLAN.md), контракт
между частями — [`ARCHITECTURE.md`](ARCHITECTURE.md).

## Цель

DOSEFIELD — открытая одномерная модель дозы галактических космических лучей за защитой, сравнённая
с NIST PSTAR и NASA MSL/RAD. Проект защищается на республиканском конкурсе «Дарын» как научный
(секция «Астрономия», 2 автора-школьника), у стенда; жюри стоит в 1–2 м от экрана.

Аудит конкурсной готовности — 67,5/100. Эта работа закрывает потери по критериям:

| критерий | что добавляется |
|---|---|
| 1.3 гипотеза | предрегистрация прогнозов П1–П3, машинная проверка порядка коммитов |
| 2.2 методы, контроль | журнал прогонов (manifest), контрольные расчёты как отчёт |
| 3.2 повторяемость | отчёт повторяемости; каркас второго независимого измерения |
| 3.3 статистика | статистика отклонений от PSTAR, индексы Соболя, робастность ранжирования |
| 4.1/4.2 новизна | водопад дефицита D, проверка прогнозов |
| 5.2 стенд | 10 нумерованных русских рисунков в палитре сайта |
| 5.x демонстрация | перенос светлого бета-редизайна сайта |

Готово, когда выполнены критерии приёмки ниже и автор сказал «да» на выпуск.

## Стек

TypeScript 5.7, Node 22 (`engines`, `.nvmrc`), Vite 6 (три страницы: `index.html`, `methods.html`, `evidence.html`),
Web Worker для расчёта, рукописный Canvas 2D без библиотек графиков, vitest 2, tsx,
`@napi-rs/canvas` 1.0 (PNG и SVG рисунков на Node), marked. Python 3 только стандартной библиотекой
(сверочные скрипты). GitHub Actions: `ci.yml` (все проверки на каждый push), `deploy.yml`
(Pages с `main`).

## Жёсткие ограничения

1. **Заголовочные числа заморожены** (`0130722`, тег `paper1-v1.0.1`): PSTAR ≤ 1,554 % (≥ 10 МэВ),
   ≤ 4,026 % (все); RAD при W = 47,50, Al 16 г/см²: D 0,264, H 1,318, ⟨Q⟩ 4,995; отношения
   0,58 / 0,75 / 1,31; неопределённость ±20,5 %; фрагментация ⟨Q⟩ 4,598; полиэтилен 11,6 → 33,3 %.
   После каждого шага: `npx tsx scripts/reproduce_paper1.ts` и
   `python3 evidence/audit_2026-11/compare_json.py paper1_results.json evidence/paper1_results_0130722.json`
   — различия только в `provenance`, иначе откат и остановка.
2. **Никакой подгонки** к MSL/RAD. Новые расчёты — только дополнительные анализы.
3. **Предрегистрация**: `prereg/NN_<name>.md` — отдельным коммитом раньше кода и результатов;
   после коммита не меняется. Результат против прогноза записывается как есть.
4. Данные из литературы и внешних баз (вторая миссия, записи нейтронных мониторов) вносит человек
   из первоисточника. ИИ делает шаблон и останавливается.
5. Не трогать `src/physics/`, `src/dose/`, `data/pstar|astar|gcr|rad|nist/` (допустим только
   необязательный параметр с нейтральным значением по умолчанию).
6. Перенос дизайна не меняет вычисления: каждый расчётный вызов и формат числа в `main.ts`
   эквивалентен прежнему (`evidence/daryn/ui_port_check.md`).
7. Тяжёлые прогоны (Монте-Карло, Соболь) не входят в `npm test`; в CI только `--quick`.
8. Каждый коммит заканчивается `Co-Authored-By: Claude <noreply@anthropic.com>`;
   `AI_USAGE_LOG.md` дополняется разделом об этой сессии.
9. Без секретов, без новых внешних сервисов; новые npm-зависимости только с согласия автора.
10. Ветка `daryn/evidence-and-redesign` от `main`. Push, PR, Pages, теги, Zenodo — только после
    явного «да». Тег `paper1-v1.0.1` и запись Zenodo не трогать.

## Структура (существующая и новая)

```
src/physics/  src/dose/        физика — только чтение
src/validation/                 харнессы фаз, monteCarlo.ts, shieldingDistribution.ts, uncertainty.ts
  + experimentLog.ts preregistration.ts hypotheses.ts pstarStats.ts sobol.ts benchmarks/   (новое)
src/ui/                         сайт: main.ts, theme.ts, styles.css, dose.worker.ts, spectrum.ts …
src/report/                     generateReport.ts (+ standFigures.ts, palette.ts — новое)
scripts/                        reproduce_paper1.ts, uq_monte_carlo.ts, shielding_distribution.ts …
  + ranking_robustness.ts deficit_budget.ts repeatability.ts w_from_monitor.ts perf_bench.ts check_numbers_ru.py
prereg/                         NN_<name>.md — предрегистрации (новое)
evidence/                       замороженный JSON, uq_mc/, shell_distribution/, audit_2026-11/
  daryn/                        результаты этой работы: NN_<name>/results.json, hypotheses.{json,md}, screens/ …
data/benchmarks/TEMPLATE.ts     шаблон второго измерения (новое, без данных)
figures/stand/                  Рис. 1–10, SVG + PNG 300 dpi, INDEX.md (новое)
runs/                           журнал прогонов, в .gitignore (новое)
test/daryn/  test/ui/           тесты по контракту (новое)
```

## Команды

```bash
npm ci && npm run typecheck && npm test           # 221 тест на main (226 после слияния self-checks)
npm run validate:phase1 … validate:phase5
npm run verify:deployed
npx tsx scripts/reproduce_paper1.ts               # → paper1_results.json (git-ignored)
npm run build && npm run preview                  # сайт на http://localhost:4173/DOSEFIELD/
# новые (после реализации): prereg:check, hypotheses [-- --quick], figures:stand,
# validate:benchmark -- --id=<id>, runs:list
```

## Что выяснено на шаге контекста

- **Базовая линия зелёная** (`evidence/daryn/BASELINE.md`): 221/221, фазы 1–5, verify:deployed,
  build; `reproduce_paper1` совпадает с эталоном, 0 различий вне `provenance`.
- **Папки `redesign-beta/` нет.** Найден только артефакт claude.ai «DOSEFIELD — бета-редизайн»
  с **собранным** сайтом (минифицированные JS/CSS), без исходников `.ts` и без `screens/*.png`.
- **База беты — неслитая ветка автора `fix/ui-self-checks-colophon`**, а не `main`: воркер беты
  побайтно равен воркеру этой ветки, встроенные METHODS.md и README совпадают с ней, 226 = 221 + 5
  тестов `selfChecks`. Подробно: `evidence/daryn/beta_diff.md`.
- Отличия беты от своей базы: (а) разметка, доступность, CSS, тема по умолчанию; (б) отрисовка
  canvas, подписи кривых, подсказка на Fig. 1; **(в) вычисления — пусто.**
- Относительно `main` к категории (в) относится содержимое `fix/ui-self-checks-colophon`
  (замена двух самопроверок, перенос их из воркера в `selfChecks.ts`).
- **Записи Оулу (5-минутный ряд) в репозитории нет**, только четыре средних. Воспроизвести 47,50 и
  49,88 «по записи» без данных нельзя; ряд скачивает `scripts/check_oulu_db.py` (внешняя база —
  вносит человек).
- В системе нет шрифтов IBM Plex и Source Serif 4; есть DejaVu и Liberation (с кириллицей). Для
  `@napi-rs/canvas` это значит фолбэк-шрифты, если автор не положит свои.
- Playwright и Chromium предустановлены — ставить ничего не нужно.
- `CLAUDE.md` и `audit-daryn/DOSEFIELD_audit_Daryn.md` в репозитории отсутствуют; таблица критериев
  взята из задания.

## Решения

- 2026-12-05. Сравнение сборок вместо сравнения исходников: исходников беты нет, а нормализованный
  bundle даёт проверяемый критерий «перенос = бета» (0 строк разницы). Альтернатива — исходники от
  автора — предложена в плане.
- 2026-12-05. Рабочая ветка создана локально как `daryn/evidence-and-redesign` от `main`
  (`e3cd7d4`). Сессионная ветка `claude/gracious-allen-qt2ldm` указывает на тот же коммит; куда
  пушить — решается при выпуске.
- 2026-12-05. Опровергнутые П1 и прогноз 07 и невыполненная часть прогноза 04 записаны как есть;
  решение автора — продолжать без нового анализа. Линии кривых — тёмные варианты цветов Al, CH₄,
  ПЭ (решение автора, `ARCHITECTURE.md` §5).
- 2026-12-05. Три круга починки после критиков (1/4, 2/4, 3/4); 4/4 не понадобился.
- 2026-12-05. П3: W только по записи Оулу и дни SEP из источника (prereg/08); W вручную или
  `--sep-days` дают официальный вердикт только при аддендуме к пререгу 08, закоммиченном до
  результатов; вердикт П3 пересчитывается из `manifest.inputs`.
- 2026-12-05. Тесты не наследуют `GIT_DIR` и др. от родительского git (`test/setup/isolateGit.ts`):
  прогон под `git rebase -x` однажды записал `core.bare = true` в `.git/config` (исправлено).

## Критерии приёмки

Проверено заново при ревью 2026-12-05 на свежем клоне (`npm ci`), HEAD `5d0357e`.

- [x] `npm ci && npm run typecheck && npm test` — зелёные; 636 тестов (634 прошли, 2 пропущены:
      нет записи Оулу; медленная пересборка Рис. 5).
- [x] `validate:phase1..5`, `verify:deployed`, `npm run build` — зелёные.
- [x] `reproduce_paper1` совпадает с `evidence/paper1_results_0130722.json` (кроме provenance).
- [x] `npm run prereg:check` — 0; `npm run hypotheses` даёт таблицу П1–П3 (П3 — «нет данных»).
- [x] `evidence/daryn/`: BASELINE, pstar_stats, sobol, ranking_robustness, repeatability,
      deficit_budget, perf_bench, ui_port_check, screens, SUMMARY.
- [x] `figures/stand/`: 10 рисунков SVG+PNG и INDEX.md; каждый открыт и просмотрен; повторный
      `npm run figures:stand` даёт побайтно те же файлы.
- [x] Сайт: светлая тема по умолчанию, Fig. 1–4, hover-подсказка, тёмная тема, 390 px, офлайн —
      проверено скриншотами (`offline.png` снят до того, как кривые стали непрозрачными).
- [x] `ui_port_check.md`: все расчётные вызовы эквивалентны.
- [x] README: «Пакет доказательств для конкурса» и раздел о дизайне и офлайн-запуске; число
      тестов совпадает с фактическим.
- [x] `CONTEXT.md`, `PLAN.md`, `ARCHITECTURE.md` актуальны.
- [x] `AI_USAGE_LOG.md` дополнен; все коммиты ИИ с трейлером `Co-Authored-By` (два слитых коммита
      автора — без него).
- [x] Diff прочитан критиками в трёх кругах и оркестратором; нет секретов, отладочного вывода и
      мёртвого кода (в `src/physics`, `src/dose`, `data/pstar|astar|gcr|rad` изменений нет; новых
      зависимостей нет).

## Открытые вопросы (к автору)

См. раздел «Нужны решения» в `PLAN.md`.
