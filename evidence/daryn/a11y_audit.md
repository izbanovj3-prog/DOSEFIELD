# Доступность сайта после переноса редизайна

Проверялась production-сборка (`npx vite build`, base `/DOSEFIELD/`), раздаваемая локально под
`/DOSEFIELD/`, в Chromium из Playwright. Для сравнения той же программой проверена сборка базы
`33e3277` (старый тёмный дизайн). Скрипты лежат в `/tmp/claude-0/s/508183519164/scratchpad/ui-shots/`
(`a11y.cjs`, `a11y2.cjs`, `ovf.cjs`, `focus.cjs`) и `/tmp/claude-0/s/508183519164/scratchpad/ui-a11y/contrast.py`.

## Итог

| проверка | результат |
|---|---|
| обход с клавиатуры | порядок логичный, ловушек нет; у всех 35 остановок виден фокус (кольцо 2 px `--accent`) |
| ссылка «Skip to the calculator» | первая остановка Tab; Enter переводит фокус на `#deck`, следующий Tab — на первый элемент калькулятора |
| контраст текста в DOM (каждый видимый текстовый узел против фактического фона) | 0 нарушений: светлая и тёмная тема, обе страницы |
| контраст пар токенов из `styles.css` | весь текст ≥ 4,5:1 на своих фонах. Линии кривых: кривые Fig. 1 рисуются отдельными токенами `--*-line`, **непрозрачно** (раунд исправлений 2, см. 2.4): как нарисовано, в светлой теме ≥ 3,35:1 на `--bg` и ≥ 3,65:1 на `--panel`, в тёмной ≥ 5,08:1. Базовые цвета материалов (§5) не менялись: ими закрашены только плашки, легенда и заливки, рядом всегда есть текст |
| `prefers-reduced-motion: reduce` | 0 элементов с анимацией; максимальная длительность перехода 0,01 мс |
| доступные имена | 31 элемент управления, у всех есть имя; у 4 графиков (`role="img"`) и у схемы — текстовое описание |
| 390 px, главная страница | `scrollWidth` = 390 (обе темы) |
| 390 px, Methods | **было 432 → стало 390** после исправления 01 |
| `lang` | `en`; на странице Evidence русские фрагменты (рисунки целиком, тексты гипотез, вердикты, обозначения П1–П3) помечены `lang="ru"` |
| заголовки страницы Evidence | один `h1` («Evidence»); название в шапке — не заголовок (раунд исправлений 2) |

## 1. Клавиатура

Порядок Tab на главной странице (светлая тема, 1440 × 900): Skip to the calculator → Methods &
Limitations → кнопка темы → ссылка «full methods & limitations» → «What this instrument computes» →
пресеты Mars Cruise, Lunar Gateway, Artemis Transit, Custom → Copy link → Single layer / Two layers →
пять кнопок материалов → ползунок толщины → ползунок W → Primaries only / + Fragmentation →
ползунок длительности → две раскрывашки (органы, чувствительность) → Export report → четыре «PNG ·
print» и «Show H·He·C·O·Fe» → Run validation → «Automated self-checks» → ссылки в подвале (коммит,
SSRN, Zenodo) → снова Skip link. Порядок совпадает с визуальным. В старом дизайне он тот же, только
без skip-ссылки.

Фокус виден на каждой остановке: `outline: 2px solid var(--accent)` с отступом 2 px (`:focus-visible`).
Контраст кольца с фоном — 7,26:1 в светлой теме (`--accent` на `--bg`) и 8,84:1 в тёмной.

Кнопка темы работает с клавиатуры: Enter переключает тему (`data-theme="dark"`), подпись становится
«Light», выбор сохраняется в `dosefield.theme.v3`. Подпись называет действие, поэтому `aria-pressed`
у кнопки нет (убран в раунде исправлений 1: раньше читалось «Light, pressed»). Ползунок толщины
со стрелками: четыре нажатия → вместо 10,0 стало 12,0 г/см², показание пересчитано (1,96 → 1,86 мЗв/сут).

Снимки: `screens/focus_skip.png` — skip-ссылка в фокусе; `screens/focus.png` — ползунок толщины
в фокусе после пути skip → Tab.

## 2. Контраст

### 2.1 Фактический контраст в DOM

Для каждого видимого текстового узла считались цвет текста (с учётом `opacity` предков) и
фон (полупрозрачные слои смешиваются до первого непрозрачного), порог 4,5:1, для крупного текста
3:1. Подробности раскрыты (`<details open>`). Нарушений 0 в четырёх сочетаниях (index и methods ×
светлая и тёмная тема). Для старой сборки тоже 0.

### 2.2 Все пары токенов

Значения взяты из `src/ui/styles.css`: светлая тема — `:root`, тёмная — `:root[data-theme=dark]`
поверх `:root`. «`--bg` + paper-major» — фон страницы под линией миллиметровки (`--paper-major`
поверх `--bg`, худший случай). Порог 4,5:1 для текста, 3:1 для графики и элементов управления
(WCAG 1.4.3, 1.4.11).

| тема | цвет | фон | контраст | порог | роль | итог |
|---|---|---|---|---|---|---|
| light | `--ink` | `--bg` | 16.76:1 | 4.5:1 | text | да |
| light | `--ink` | `--bg + paper-major` | 15.02:1 | 4.5:1 | text | да |
| light | `--ink` | `--panel` | 18.28:1 | 4.5:1 | text | да |
| light | `--ink` | `--well` | 16.44:1 | 4.5:1 | text | да |
| light | `--ink` | `--accent-soft` | 15.73:1 | 4.5:1 | text | да |
| light | `--text` | `--bg` | 13.53:1 | 4.5:1 | text | да |
| light | `--text` | `--bg + paper-major` | 12.13:1 | 4.5:1 | text | да |
| light | `--text` | `--panel` | 14.76:1 | 4.5:1 | text | да |
| light | `--text` | `--well` | 13.28:1 | 4.5:1 | text | да |
| light | `--text` | `--accent-soft` | 12.70:1 | 4.5:1 | text | да |
| light | `--body` | `--bg` | 9.25:1 | 4.5:1 | text | да |
| light | `--body` | `--bg + paper-major` | 8.29:1 | 4.5:1 | text | да |
| light | `--body` | `--panel` | 10.09:1 | 4.5:1 | text | да |
| light | `--body` | `--well` | 9.08:1 | 4.5:1 | text | да |
| light | `--body` | `--accent-soft` | 8.68:1 | 4.5:1 | text | да |
| light | `--dim` | `--bg` | 5.54:1 | 4.5:1 | text | да |
| light | `--dim` | `--bg + paper-major` | 4.97:1 | 4.5:1 | text | да |
| light | `--dim` | `--panel` | 6.05:1 | 4.5:1 | text | да |
| light | `--dim` | `--well` | 5.44:1 | 4.5:1 | text | да |
| light | `--dim` | `--accent-soft` | 5.20:1 | 4.5:1 | text | да |
| light | `--accent` | `--bg` | 7.26:1 | 4.5:1 | text | да |
| light | `--accent` | `--bg + paper-major` | 6.51:1 | 4.5:1 | text | да |
| light | `--accent` | `--panel` | 7.92:1 | 4.5:1 | text | да |
| light | `--accent` | `--well` | 7.12:1 | 4.5:1 | text | да |
| light | `--accent` | `--accent-soft` | 6.81:1 | 4.5:1 | text | да |
| light | `--warn` | `--bg` | 5.44:1 | 4.5:1 | text | да |
| light | `--warn` | `--bg + paper-major` | 4.88:1 | 4.5:1 | text | да |
| light | `--warn` | `--panel` | 5.94:1 | 4.5:1 | text | да |
| light | `--warn` | `--well` | 5.34:1 | 4.5:1 | text | да |
| light | `--warn` | `--accent-soft` | 5.11:1 | 4.5:1 | text | да |
| light | `--ok` | `--bg` | 4.93:1 | 4.5:1 | text | да |
| light | `--ok` | `--bg + paper-major` | 4.42:1 | 4.5:1 | text | **нет** |
| light | `--ok` | `--panel` | 5.38:1 | 4.5:1 | text | да |
| light | `--ok` | `--well` | 4.84:1 | 4.5:1 | text | да |
| light | `--ok` | `--accent-soft` | 4.63:1 | 4.5:1 | text | да |
| light | `--hydrogen` | `--panel` | 5.61:1 | 3:1 | graphics / large text / control | да |
| light | `--hydrogen` | `--bg` | 5.14:1 | 3:1 | graphics / large text / control | да |
| light | `--methane` | `--panel` | 2.88:1 | 3:1 | graphics / large text / control | **нет** |
| light | `--methane` | `--bg` | 2.64:1 | 3:1 | graphics / large text / control | **нет** |
| light | `--poly` | `--panel` | 3.20:1 | 3:1 | graphics / large text / control | да |
| light | `--poly` | `--bg` | 2.93:1 | 3:1 | graphics / large text / control | **нет** |
| light | `--water` | `--panel` | 4.13:1 | 3:1 | graphics / large text / control | да |
| light | `--water` | `--bg` | 3.78:1 | 3:1 | graphics / large text / control | да |
| light | `--al` | `--panel` | 2.55:1 | 3:1 | graphics / large text / control | **нет** |
| light | `--al` | `--bg` | 2.33:1 | 3:1 | graphics / large text / control | **нет** |
| light | `--hydrogen-line` | `--panel` | 5.61:1 | 3:1 | graphics / large text / control | да |
| light | `--hydrogen-line` | `--bg` | 5.14:1 | 3:1 | graphics / large text / control | да |
| light | `--methane-line` | `--panel` | 3.66:1 | 3:1 | graphics / large text / control | да |
| light | `--methane-line` | `--bg` | 3.36:1 | 3:1 | graphics / large text / control | да |
| light | `--poly-line` | `--panel` | 3.68:1 | 3:1 | graphics / large text / control | да |
| light | `--poly-line` | `--bg` | 3.37:1 | 3:1 | graphics / large text / control | да |
| light | `--water-line` | `--panel` | 4.13:1 | 3:1 | graphics / large text / control | да |
| light | `--water-line` | `--bg` | 3.78:1 | 3:1 | graphics / large text / control | да |
| light | `--al-line` | `--panel` | 3.65:1 | 3:1 | graphics / large text / control | да |
| light | `--al-line` | `--bg` | 3.35:1 | 3:1 | graphics / large text / control | да |
| light | `--mark` | `--panel` | 18.28:1 | 3:1 | graphics / large text / control | да |
| light | `--mark` | `--bg` | 16.76:1 | 3:1 | graphics / large text / control | да |
| light | `--edge-bright` | `--panel` | 3.10:1 | 3:1 | graphics / large text / control | да |
| light | `--edge-bright` | `--bg` | 2.84:1 | 3:1 | graphics / large text / control | **нет** |
| light | `--accent` | `--panel` | 7.92:1 | 3:1 | graphics / large text / control | да |
| light | `--accent` | `--bg` | 7.26:1 | 3:1 | graphics / large text / control | да |
| light | `--warn` | `--panel` | 5.94:1 | 3:1 | graphics / large text / control | да |
| light | `--warn` | `--bg` | 5.44:1 | 3:1 | graphics / large text / control | да |
| light | `--panel` | `--ink` | 18.28:1 | 4.5:1 | skip link, active preset button (text --panel on --ink) | да |
| light | `--accent` | `--accent-soft` | 6.81:1 | 4.5:1 | Fig. N badge | да |
| dark | `--ink` | `--bg` | 17.16:1 | 4.5:1 | text | да |
| dark | `--ink` | `--bg + paper-major` | 15.73:1 | 4.5:1 | text | да |
| dark | `--ink` | `--panel` | 15.86:1 | 4.5:1 | text | да |
| dark | `--ink` | `--well` | 14.52:1 | 4.5:1 | text | да |
| dark | `--ink` | `--accent-soft` | 12.87:1 | 4.5:1 | text | да |
| dark | `--text` | `--bg` | 14.41:1 | 4.5:1 | text | да |
| dark | `--text` | `--bg + paper-major` | 13.20:1 | 4.5:1 | text | да |
| dark | `--text` | `--panel` | 13.31:1 | 4.5:1 | text | да |
| dark | `--text` | `--well` | 12.19:1 | 4.5:1 | text | да |
| dark | `--text` | `--accent-soft` | 10.80:1 | 4.5:1 | text | да |
| dark | `--body` | `--bg` | 11.01:1 | 4.5:1 | text | да |
| dark | `--body` | `--bg + paper-major` | 10.09:1 | 4.5:1 | text | да |
| dark | `--body` | `--panel` | 10.18:1 | 4.5:1 | text | да |
| dark | `--body` | `--well` | 9.32:1 | 4.5:1 | text | да |
| dark | `--body` | `--accent-soft` | 8.26:1 | 4.5:1 | text | да |
| dark | `--dim` | `--bg` | 7.36:1 | 4.5:1 | text | да |
| dark | `--dim` | `--bg + paper-major` | 6.74:1 | 4.5:1 | text | да |
| dark | `--dim` | `--panel` | 6.80:1 | 4.5:1 | text | да |
| dark | `--dim` | `--well` | 6.23:1 | 4.5:1 | text | да |
| dark | `--dim` | `--accent-soft` | 5.52:1 | 4.5:1 | text | да |
| dark | `--accent` | `--bg` | 8.84:1 | 4.5:1 | text | да |
| dark | `--accent` | `--bg + paper-major` | 8.10:1 | 4.5:1 | text | да |
| dark | `--accent` | `--panel` | 8.17:1 | 4.5:1 | text | да |
| dark | `--accent` | `--well` | 7.48:1 | 4.5:1 | text | да |
| dark | `--accent` | `--accent-soft` | 6.63:1 | 4.5:1 | text | да |
| dark | `--warn` | `--bg` | 6.76:1 | 4.5:1 | text | да |
| dark | `--warn` | `--bg + paper-major` | 6.20:1 | 4.5:1 | text | да |
| dark | `--warn` | `--panel` | 6.25:1 | 4.5:1 | text | да |
| dark | `--warn` | `--well` | 5.72:1 | 4.5:1 | text | да |
| dark | `--warn` | `--accent-soft` | 5.07:1 | 4.5:1 | text | да |
| dark | `--ok` | `--bg` | 9.79:1 | 4.5:1 | text | да |
| dark | `--ok` | `--bg + paper-major` | 8.97:1 | 4.5:1 | text | да |
| dark | `--ok` | `--panel` | 9.04:1 | 4.5:1 | text | да |
| dark | `--ok` | `--well` | 8.28:1 | 4.5:1 | text | да |
| dark | `--ok` | `--accent-soft` | 7.34:1 | 4.5:1 | text | да |
| dark | `--hydrogen` | `--panel` | 5.86:1 | 3:1 | graphics / large text / control | да |
| dark | `--hydrogen` | `--bg` | 6.34:1 | 3:1 | graphics / large text / control | да |
| dark | `--methane` | `--panel` | 5.26:1 | 3:1 | graphics / large text / control | да |
| dark | `--methane` | `--bg` | 5.69:1 | 3:1 | graphics / large text / control | да |
| dark | `--poly` | `--panel` | 5.78:1 | 3:1 | graphics / large text / control | да |
| dark | `--poly` | `--bg` | 6.26:1 | 3:1 | graphics / large text / control | да |
| dark | `--water` | `--panel` | 5.08:1 | 3:1 | graphics / large text / control | да |
| dark | `--water` | `--bg` | 5.50:1 | 3:1 | graphics / large text / control | да |
| dark | `--al` | `--panel` | 6.33:1 | 3:1 | graphics / large text / control | да |
| dark | `--al` | `--bg` | 6.85:1 | 3:1 | graphics / large text / control | да |
| dark | `--hydrogen-line` | `--panel` | 5.86:1 | 3:1 | graphics / large text / control | да |
| dark | `--hydrogen-line` | `--bg` | 6.34:1 | 3:1 | graphics / large text / control | да |
| dark | `--methane-line` | `--panel` | 5.26:1 | 3:1 | graphics / large text / control | да |
| dark | `--methane-line` | `--bg` | 5.69:1 | 3:1 | graphics / large text / control | да |
| dark | `--poly-line` | `--panel` | 5.78:1 | 3:1 | graphics / large text / control | да |
| dark | `--poly-line` | `--bg` | 6.26:1 | 3:1 | graphics / large text / control | да |
| dark | `--water-line` | `--panel` | 5.08:1 | 3:1 | graphics / large text / control | да |
| dark | `--water-line` | `--bg` | 5.50:1 | 3:1 | graphics / large text / control | да |
| dark | `--al-line` | `--panel` | 6.33:1 | 3:1 | graphics / large text / control | да |
| dark | `--al-line` | `--bg` | 6.85:1 | 3:1 | graphics / large text / control | да |
| dark | `--mark` | `--panel` | 15.86:1 | 3:1 | graphics / large text / control | да |
| dark | `--mark` | `--bg` | 17.16:1 | 3:1 | graphics / large text / control | да |
| dark | `--edge-bright` | `--panel` | 3.81:1 | 3:1 | graphics / large text / control | да |
| dark | `--edge-bright` | `--bg` | 4.13:1 | 3:1 | graphics / large text / control | да |
| dark | `--accent` | `--panel` | 8.17:1 | 3:1 | graphics / large text / control | да |
| dark | `--accent` | `--bg` | 8.84:1 | 3:1 | graphics / large text / control | да |
| dark | `--warn` | `--panel` | 6.25:1 | 3:1 | graphics / large text / control | да |
| dark | `--warn` | `--bg` | 6.76:1 | 3:1 | graphics / large text / control | да |
| dark | `--panel` | `--ink` | 15.86:1 | 4.5:1 | skip link, active preset button (text --panel on --ink) | да |
| dark | `--accent` | `--accent-soft` | 6.63:1 | 4.5:1 | Fig. N badge | да |

### 2.3 Что ниже порога и почему не исправлено

- **`--ok` на `--bg` + линия миллиметровки, 4,42:1.** Цвет `--ok` не используется как текст на фоне
  страницы. Зелёный текст стоит только на панелях (`.vs-ok`, `.sc-sum`, «OK» в валидации): там
  5,38:1 и выше. Ложная тревога; в DOM-проверке нарушений нет.
- **`--edge-bright` на `--bg`, 2,84:1.** Это граница кнопок «Copy link» и «Dark» на фоне страницы.
  Кнопка опознаётся по тексту (контраст текста ≥ 10:1), граница не несёт информации. WCAG 1.4.11
  в этом случае контраста границы не требует. На панели граница 3,10:1.
- **Линии материалов в светлой теме — исправлено (этот коммит).** Было: кривые Fig. 1 рисовались
  базовыми цветами материалов, а у них на `--panel` Al 2,55:1 и CH₄ 2,88:1, на `--bg` Al 2,33:1,
  CH₄ 2,64:1, PE 2,93:1 при пороге 3:1 (WCAG 1.4.11). В `33e3277` было ≥ 4,7:1, так что это была
  регрессия переноса. Автор решил ввести отдельные цвета только для линий; базовые цвета §5 не
  меняются. Новые токены `--al-line`, `--methane-line`, `--poly-line`, `--water-line`,
  `--hydrogen-line`. Оттенок тот же (HLS-тон сохранён, уменьшена только светлота):

  | материал | база | линия | на `--panel` | на `--bg` | на `--bg` под линией миллиметровки |
  |---|---|---|---|---|---|
  | Al | `#d99500` | `#b37b00` | 3,65:1 | 3,35:1 | 3,00:1 |
  | CH₄ | `#f47230` | `#e7560c` | 3,66:1 | 3,36:1 | 3,01:1 |
  | ПЭ | `#00a383` | `#00977a` | 3,68:1 | 3,37:1 | 3,02:1 |
  | вода | `#257de0` | `#257de0` (без изменений) | 4,13:1 | 3,78:1 | — |
  | H₂ | `#6a4ce2` | `#6a4ce2` (без изменений) | 5,61:1 | 5,14:1 | — |

  В тёмной теме `--*-line` равны тёмным базовым цветам (там уже ≥ 5,08:1). Линейные цвета берут
  кривые Fig. 1, их точки под курсором, кольцо маркера текущей конфигурации, чёрточки прямых
  подписей и (с раунда исправлений 2) линии отдельных ионов в Fig. 3–4. Плашки материалов, легенда,
  строка подсказки и заливки остаются на базовых токенах. В `src/report/palette.ts` то же записано
  как `LINE_COLOR`.

  **Поправка (раунд исправлений 2).** Таблица выше — контраст токенов, а не того, что нарисовано.
  До раунда 2 `main.ts` рисовал невыбранные кривые Fig. 1 с `globalAlpha = 0.72`, и видимый цвет
  был смесью токена с фоном панели — см. 2.4. Утверждение «≥ 3:1» тогда было неверным для четырёх
  из пяти кривых.
- Базовые цвета материалов в таблице выше по-прежнему ниже 3:1 (Al, CH₄, ПЭ на светлом фоне). Ими
  теперь закрашены только элементы, у которых рядом есть текстовое имя: плашка материала, чёрточка
  легенды, строка подсказки, полоса под кнопкой материала. Цвет там не единственный носитель
  информации.

### 2.4 Контраст кривых как нарисовано (раунд исправлений 2)

Что было: невыбранные кривые Fig. 1 рисовались с `ctx.globalAlpha = 0.72`. Видимый цвет — токен
`--*-line`, смешанный с фоном (source-over), и контраст надо считать для смеси:

| тема | кривая | на `--panel` при α = 0,72 | на `--bg` при α = 0,72 |
|---|---|---|---|
| light | Al `#b37b00` | 2,45:1 | 2,32:1 |
| light | CH₄ `#e7560c` | 2,59:1 | 2,44:1 |
| light | ПЭ `#00977a` | 2,53:1 | 2,40:1 |
| light | вода `#257de0` | 2,69:1 | 2,54:1 |
| light | H₂ `#6a4ce2` | 3,27:1 | 3,10:1 |
| dark | все пять | 3,25–3,88:1 | 3,41–4,05:1 |

Четыре из пяти линий в светлой теме были ниже 3:1 (WCAG 1.4.11). Исправление: прозрачность убрана,
все кривые непрозрачные (`FIG1_CURVE.alpha = 1` в `src/ui/main.ts`). Выбранная кривая по-прежнему
выделена толщиной (3 px против 1,8 px) и жирной прямой подписью. Контраст как нарисовано теперь
равен контрасту токена:

| тема | кривая | на `--panel` | на `--bg` | на линии сетки `--grid` (место пересечения) |
|---|---|---|---|---|
| light | Al `#b37b00` | 3,65:1 | 3,35:1 | 2,92:1 |
| light | CH₄ `#e7560c` | 3,66:1 | 3,36:1 | 2,93:1 |
| light | ПЭ `#00977a` | 3,68:1 | 3,37:1 | 2,94:1 |
| light | вода `#257de0` | 4,13:1 | 3,78:1 | 3,30:1 |
| light | H₂ `#6a4ce2` | 5,61:1 | 5,14:1 | 4,49:1 |
| dark | Al `#d28e05` | 6,33:1 | 6,85:1 | 4,82:1 |
| dark | CH₄ `#e76624` | 5,26:1 | 5,69:1 | 4,00:1 |
| dark | ПЭ `#00a888` | 5,78:1 | 6,26:1 | 4,40:1 |
| dark | вода `#338ced` | 5,08:1 | 5,50:1 | 3,87:1 |
| dark | H₂ `#9887ef` | 5,86:1 | 6,34:1 | 4,46:1 |

Холст прозрачен и лежит на `--panel`; `--bg` — худший фон страницы, его порог тоже выполнен.
Линия сетки `--grid` толщиной 1 px пересекает кривую лишь в отдельных точках, фон кривой на всей
длине — панель; там, в светлой теме, 2,92–2,94:1 для Al, CH₄ и ПЭ — это касается только точек
пересечения, не линии.

Та же ошибка была у необязательных линий отдельных ионов в Fig. 3–4 (кнопка «Show H·He·C·O·Fe»):
базовые цвета материалов при `globalAlpha = 0.8` давали в светлой теме Al 2,10:1, CH₄ 2,35:1,
ПЭ 2,55:1 на `--panel`. Теперь они рисуются токенами `--*-line` непрозрачно
(`ION_OVERLAY_ALPHA = 1`) — те же числа, что в таблице выше.

Проверка в тестах: `test/daryn/palette.test.ts` («Fig. 1 curves as drawn») читает `FIG1_CURVE` и
`ION_OVERLAY_ALPHA` из исходника `main.ts`, проверяет, что цикл кривых использует именно их и токены
`--*-line`, смешивает цвет с фоном при этой прозрачности и требует ≥ 3:1 на `--panel` и `--bg` в
светлой и тёмной теме. С прежним 0,72 тест падает (проверено).

## 3. prefers-reduced-motion

Контекст Playwright `reducedMotion: 'reduce'`: `matchMedia('(prefers-reduced-motion: reduce)')`
= `true`. У всех элементов и псевдоэлементов `::before`/`::after`: анимаций 0 (входное появление
`rise` и пульс лампы включены только при `no-preference`), максимальная `transition-duration` —
0,01 мс (правило `*{transition-duration:.01ms !important}`). В старой сборке то же самое.

## 4. Доступные имена

Дерево доступности Chromium (`Accessibility.getFullAXTree`): 31 элемент управления (кнопки,
ссылки, ползунки, раскрывашки). Элементов без имени нет. Ползунки названы через `aria-label`:
«Layer 1 areal density, grams per square centimetre», «Solar modulation W (Matthiä 2013), 0 = solar
minimum…», «Mission duration, days». Ползунок второго слоя скрыт, пока выбран один слой. У четырёх
`<label>` теперь есть `for=` (из беты), поэтому клик по подписи тоже фокусирует ползунок. Четыре
холста имеют `role="img"` с текстовым описанием графика, схема геометрии — тоже. У подсказки Fig. 1
стоит `aria-hidden="true"`. Её значения (H пяти материалов в узле под курсором) текстом больше
нигде на странице нет. Текстом есть только H выбранного материала при выбранной толщине (главное
показание) и имена материалов (прямые подписи, легенда). Подсказка работает только от указателя,
с клавиатуры её не вызвать. Это дополнительный способ рассмотреть уже нарисованные кривые, а не
единственный источник чисел.

## 5. Ширина 390 px

Главная страница: `document.documentElement.scrollWidth` = 390 в обеих темах, при открытых
раскрывашках тоже. Нет ни одного элемента правее 390 px вне прокручиваемого контейнера.

Methods & Limitations: **было 432 px** — страница прокручивалась вбок. Причина: путь к файлу в
`<code>` в заголовке раздела (например, `src/physics/effectiveCharge.ts` в «## 4») — одно неразрывное
слово. В бете шрифт и поля страницы крупнее, чем в старом дизайне, поэтому оно перестало помещаться.
В `33e3277` было 390 — значит, это регрессия переноса. Таблицы не виноваты: они уже прокручиваются
внутри себя (`display:block; overflow-x:auto`).

## Исправления

| № | патч | что | до | после |
|---|---|---|---|---|
| 01 | `/tmp/claude-0/s/508183519164/scratchpad/ui-a11y/01_methods_heading_code_wrap.patch` | `src/ui/styles.css`: `.doc-page :is(h1, h2, h3, h4) code { overflow-wrap: anywhere; }` — путь в заголовке переносится, только если иначе не помещается | `scrollWidth` Methods при 390 px = 432 | 390 |

Исправление только стилевое, расчётов и форматирования чисел не касается. На десктопе ничего не
изменилось: полностраничные снимки главной (светлая, тёмная, 390 px) и Methods (1440 px) порт↔бета
совпадают попиксельно. Отличается только Methods при 390 px — ровно на это исправление.

Исправление `npm run preview` (вне доступности, `vite.config.ts`) применено отдельным коммитом
e4b1581. Подробности — в `offline_check.md`, раздел «`npm run preview`».

## Известное и не исправленное (вне доступности или вне зоны)

- При 390 px подписи внутри холстов Fig. 2–4 обрезаются правым краем: «Annual Limit (50 mSv) · NCRP
  occupationa…», «Limit reached on day 3…», «peak contribution: …», подпись оси Fig. 4. Это было и
  в `33e3277` (проверено снимками обеих сборок), то есть не регрессия. Исправление меняет код
  рисования в `main.ts` и нарушает критерий «перенос = бета» — оставлено на решение автора.
- В бете у Fig. 1 справа зарезервированы 104 px под прямые подписи. На 390 px сам график
  становится уже, подписи делений оси x стоят тесно, но не перекрываются.

## Снимки экрана и сравнение с бетой

Снимки сделаны с production-сборки после загрузки шрифтов и ответа воркера (статус READY).
Скрипт — `/tmp/claude-0/s/508183519164/scratchpad/ui-shots/shots.cjs`. В раунде исправлений 2
(непрозрачные кривые, страница Evidence) пересняты `desktop_light`, `desktop_dark`, `phone`,
`fig1_hover`, `projector_125`, `evidence_light`, `evidence_phone` и `docs/screenshot.png` тем же
скриптом через `npm run preview` (копия в `/tmp/claude-0/s/508183519164/scratchpad/r2shots/`), размеры прежние;
`focus*.png` не переснимались (кривых Fig. 1 на них нет). `offline.png` тоже не переснимался: это
запись проверки без интернета из `offline_check.md`, и невыбранные кривые Fig. 1 на нём ещё
полупрозрачные, как было до раунда 2.

| файл | что | размер |
|---|---|---|
| `screens/desktop_light.png` | 1440 × 900, светлая тема (по умолчанию) | 2880 × 1800 (DSF 2) |
| `screens/desktop_dark.png` | 1440 × 900, тёмная тема | 2880 × 1800 |
| `screens/phone.png` | 390 × 844, `isMobile`, вся страница (переснят через `npm run preview`) | 780 × 15622 (DSF 2) |
| `screens/fig1_hover.png` | панель Fig. 1, курсор у 16 г/см²: перекрестие, точки и подсказка (Al 1,70; вода 1,56; PE 1,52; CH₄ 1,45; H₂ 1,13 мЗв/сут) | 1304 × 1126 |
| `screens/projector_125.png` | проектор 1280 × 720 при масштабе 125 % (окно 1024 × 576, DSF 1,25) | 1280 × 720 |
| `screens/focus.png`, `screens/focus_skip.png` | фокус с клавиатуры | DSF 2 |
| `screens/offline.png` | без интернета (см. `offline_check.md`) | 2880 × 1800 |
| `docs/screenshot.png` | заменён светлым десктопным снимком, ширина как была (2000 × 1250) | 2000 × 1250 |

Сравнение с бетой: обе сборки (порт и `beta/`) сняты одинаково — полная страница, DSF 1,
`reducedMotion: 'reduce'`. Попарная разница пикселей:

| снимок | различающихся пикселей |
|---|---|
| главная, 1440 px, светлая (1440 × 3152) | 0 |
| главная, 1440 px, тёмная | 0 |
| главная, 390 px (390 × 7777) | 0 |
| Methods, 1440 px (1440 × 22292) | 0 |
| Methods, 390 px | у беты ширина 432 px, у порта 390 px: это исправление 01, иначе то же |

Снимки беты из `shots/` (`beta-desktop-top.png`, `beta-desktop-full.png`) совпадают с новыми по
содержанию. Других визуальных отличий нет.

На проекторе при 125 % (`projector_125.png`) первый экран — шапка, итоговая строка, пресеты;
Fig. 1 и показание начинаются ниже, их надо прокрутить. Это раскладка беты, не ошибка, но для
стенда стоит заранее прокрутить страницу к калькулятору или открыть ссылку `#deck`.
