# A4 — П4, law of solar modulation of the missing dose

> **PROPOSED TEXT, DRAFT 1 — AWAITING AUTHOR APPROVAL. П4 IS NOT PREREGISTERED.**
> `prereg/09_modulation.md` does not exist in the repository, although the audit names it. Files in `prereg/`
> cannot be changed after commit, so the text stays here until the author has read and approved it.
> This draft was committed before any calculation for П4 on this branch. Figures 5–6 of reference [3]
> were not opened, and I do not know what they show.

## Why the audit's draft (§5.4) was not used as it stood

| Problem in the audit's draft | Consequence | Here |
|---|---|---|
| Exponent m = ½ chosen after seeing Geant4 and DOSTEL | the "prediction" already contains the answer | no free exponent in the verdict |
| B(t) taken from Geant4 curves of [3] | the test inherits another code's absolute dose | no external scale: the series is compared with itself |
| "Closer than the two others" as the criterion | always names a winner, even with useless data | exclusion of both extremes at fixed confidence, plus "inconclusive" |
| m = 0 called "simple collision counting", but the formula keeps the weight A_Z | it counts projectile *nucleons*, not collisions | three separately defined quantities N, M, K |
| Error of the model's own response to W not considered | a response error of size g looks exactly like an intermediate law | explicit bound g, fixed before the dose data |

## Derivation used by the test

For one instrument behind a fixed shield, in one medium, write D_meas(W) = n·D_p(W) + Δ(W). D_p is the
model dose of primaries and n is an unknown constant close to 1 (flux normalisation, medium, geometry).
Regress D_meas on D_p: D_meas = c + b·D_p.

- Additive, Δ constant: b = n, c = Δ > 0.
- Multiplicative, Δ = k·D_p: b = n + k, c = 0 **for any n**.
- Intermediate, Δ ∝ D_p^α with 0 < α < 1: locally b = n + αΔ/D_p and c = (1 − α)Δ, so b > n **and** c > 0.

So c tests the multiplicative law without any absolute scale. b tests the additive law, but only as well as
n is known. If the model's relative response to modulation is wrong by a factor (1 + g)⁻¹, a purely
multiplicative truth gives c/D̄_meas ≈ g. The intercept therefore proves nothing unless it exceeds g.

## Proposed text of `prereg/09_modulation.md`

<!-- BEGIN prereg/09_modulation.md (proposal, draft 1) -->

# 09 · П4: закон солнечной модуляции недостающей дозы — предрегистрация

Записано и закоммичено **до** открытия данных для проверки и до кода анализа. После коммита не меняется;
поправки — только `prereg/09_modulation.addendum-<k>.md` с причиной.

## Гипотеза П4

Недостающая доза Δ = D_изм − D_перв меняется с солнечной активностью **слабее**, чем доза первичных частиц,
но **не остаётся постоянной**. Физическая причина: вторичные рождаются в ядерных столкновениях, где весит
энергия частицы, а Солнце сильнее всего подавляет частицы малых энергий.

Соперничающие гипотезы: **А** (аддитивная) — Δ постоянна; **М** (мультипликативная) — Δ пропорциональна D_перв.

## Величины и формулы

- D_i — измеренная поглощённая доза в интервале i (27 суток), в среде источника.
- W_i — параметр Matthiä по записи монитора Оулу за тот же интервал (`wFromOuluCountsPerMinute`), без тех же дней,
  что исключены из дозы.
- P_i = D_перв(t, W_i) — `computeShieldedDose('aluminum', t, W_i)`, режим «первичные», 100 точек на декаду.
  Если доза измерена в кремнии, P_i делится на 1,22 (отношение «вода / кремний» той же модели, раздел B
  `evidence/free_space_check_2026-12`); постоянный множитель на проверку М не влияет.
- Регрессия D_i = c + b·P_i. Главные статистики: **c̃ = c / среднее(D_i)** и **b**.
- Описательно, без вердикта: α = (b − 1)·P̄ / (D̄ − P̄).

## Данные

- **Источник:** ряд Liulin-MO на орбите Марса за несколько лет. Числа вносит автор из первоисточника.
  Окно перелёта 2016 г. не входит: оно отдано П3.
- Годится другой измеренный ряд одного прибора за одной защитой, если автор и ИИ-помощник его не видели. Выбор ряда
  записывается аддендумом до чтения чисел. Кривые расчётных кодов проверкой не считаются.
- **Уже увидены, только для разведки:** кривые Geant4 на рис. 4 статьи [3], DOSTEL на МКС, наклон RAD на
  перелёте и на поверхности.
- **Защита t** — по источнику, г/см² Al; центральное значение и крайние.
- **Дни солнечных событий** — те, что исключает сам источник. По величине остатка ничего не исключается.
- Интервал годится, если есть данные дозы и монитора не меньше чем за 70 % его дней.
- **Допуск ряда к проверке:** не меньше 20 интервалов и max(P_i)/min(P_i) ≥ 1,3. Иначе исход — «не различимо».

## Шаг 0, до открытия ряда доз: ошибка отклика модели g

Доза P(t, W) пересчитывается по **измеренным спектрам** ГКЛ (протоны, He, более тяжёлые ядра) не меньше чем для
двух периодов с разной активностью, max(P)/min(P) ≥ 1,3. Отношение доз по измеренным спектрам сравнивается с
отношением модели: g₀ = |ln(отношение по спектрам) / ln(отношение модели) − 1|, **g = g₀ + 2σ(g₀)**.
Спектры вносит и сверяет автор. Число g коммитится до чтения доз. Если g > 0,15 или спектров нет, гипотеза М не
проверяется, и исход П4 — «не различимо».

**Ошибка масштаба** модели: s = 0,205 (`evidence/uq_mc`, опубликованная оценка), задана заранее.

## Статистика

1. Взвешенные наименьшие квадраты, веса 1/σ_i² (σ_i — случайная погрешность источника; если её нет — равные веса).
2. Регрессия делается в обе стороны (D по P и P по D), потому что P_i тоже известно с ошибкой. Вывод засчитывается,
   только если он верен для **обеих** прямых.
3. Интервалы 95 % — блочный бутстрэп: блоки по 3 интервала, 10 000 повторов, seed 20261223.
4. Всё повторяется при крайних t. Вывод засчитывается, только если он верен при центральном и обоих крайних t.

## Критерии

- **М исключена**, если нижняя граница c̃ > g. **А исключена**, если нижняя граница b > 1 + s.
- **П4 подтверждена**, если исключены обе.
- **П4 опровергнута**, если верно одно из двух: (i) А исключена, а верхняя граница c̃ < g (данные согласны с М или
  с ещё более сильной зависимостью); (ii) М исключена, а верхняя граница b < 1 + s (данные согласны с А).
- **Не различимо** — во всех остальных случаях. Это полноценный результат, он публикуется так же.

## Вторичное, без вердикта: сравнение со скоростью столкновений

λ_Z — `interactionMFP`, R_Z(E) — пробег в алюминии, x = min(t, R_Z(E))/λ_Z, p = 1 − e^(−x):

- N(t, W) = Σ_Z ∫ 4πJ_Z p dE — число столкновений первичных ядер на единицу площади в сутки;
- M(t, W) = Σ_Z A_Z ∫ 4πJ_Z p dE — число нуклонов в столкнувшихся ядрах;
- K(t, W) = Σ_Z A_Z ∫ 4πJ_Z p E dE — их кинетическая энергия.

Предел малых t: p → t/λ_Z, поэтому все три пропорциональны t, а их зависимость от W перестаёт зависеть от t.
Показателя степени, который можно подобрать, нет. Публикуются все три кривые, лучшая не выбирается.

## Не делается

Ни t, ни g, ни s, ни длина интервала не меняются после чтения доз. Закон не становится поправкой к модели.
Вблизи Марса Δ включает и вторичные от планеты; вывод относится к Δ в этих условиях, а не к чистому перелёту.

<!-- END prereg/09_modulation.md -->

## What the author must decide

1. Approve, change or reject the text. Only then place it in `prereg/09_modulation.md` and commit it alone.
2. Confirm that they have not seen the Liulin-MO orbit series or figures 5–6 of [3].
3. Accept the numbers that are my choices and not derived: 27-day bins, 20 bins, 1.3 lever, g ≤ 0.15, blocks of 3.
