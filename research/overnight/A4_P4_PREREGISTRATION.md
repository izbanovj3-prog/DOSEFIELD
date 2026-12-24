# A4 — П4, law of solar modulation of the missing dose

> **PROPOSED TEXT, DRAFT 3 — AWAITING AUTHOR APPROVAL. П4 IS NOT PREREGISTERED AND IS NOT A CONFIRMED HYPOTHESIS.**
> `prereg/09_modulation.md` does not exist in the repository, although the audit names it. Files in `prereg/`
> cannot be changed after commit, so the text stays here until the author has read and approved it.
> Draft 1 was committed (`f9eb373`) before any calculation for П4 on this branch. Draft 2 changes it after a power
> study on synthetic data only; the changes are listed below. Figures 5–6 of reference [3] were not opened,
> and I do not know what they show. Draft 3 (23 December 2026) changes which spectra step 0 may use; see the next section.

> **Author's answer, 23 December 2026: rework.** Draft 3 is not approved. The author has not seen figures 5–6 of [3] or the Liulin-MO time series.
> No analysis may be run. The author has not yet said what to change, so the text below is unchanged.

## What draft 3 changes

The original paper of the GCR model (Matthiä et al. 2013, read through its reprint in the Kiel thesis of A. I. Mrigakshi) says that the model's
modulation was fitted to **ACE/CRIS carbon spectra of 1997–2012**. Step 0 estimates how wrong the model's response to modulation is. With the same
carbon spectra it would compare the fit with its own input and give a g that is too small, and a small g makes П4 easier to "confirm". So:

1. Step 0 excludes ACE/CRIS and every other data set used to build the model. Candidates are BESS, PAMELA and AMS-02:
   Matthiä et al. compare with BESS but do not fit to it. Whether the ISO 15390 model under it was built on early BESS data is `UNVERIFIED`; check before use.
2. The list of what has already been seen now includes the post-hoc ACE/CRIS comparison of 2012 (`evidence/free_space_check_2026-12`).
3. The verdict rule, the thresholds and the power study are the same as in draft 2. The study was re-run: its output is identical.

No spectrum was read for П4 and no analysis script was written: the preregistration must be committed first.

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

## What the synthetic power study showed, and what changed in draft 2

`npx tsx research/overnight/scripts/a4_power_study.ts` (seeded, about 12 s; output in `scripts/a4_power_study.out.txt`).
It builds series with a known law at 16 g/cm² Al and counts verdicts. **It contains no measurement and says nothing
about whether П4 is true.**

| Finding (60 bins, 3 % per bin, unless stated) | Change |
|---|---|
| If the model's response is off by −10 % and g is ignored, a purely multiplicative truth is "confirmed" as intermediate in 70 % of series; with g = 0.10, in 1 % | step 0 (g) stays mandatory |
| If the true response error is −15 % and g is set to 0.10, the false rate is 23 % | g must be an upper bound; limit lowered from 0.15 to 0.10 |
| 20 or 40 bins almost never decide | at least 60 bins (was 20) |
| At 5 % per bin the rule confirms in ≤ 3 % of cases, at 3 % in 34–48 %, at 1 % in 99–100 % | median σ ≤ 3 % per bin required |
| A P ratio of 1.46 gives no confirmation at all; 1.75 gives 13–21 % | lever at least 1.7 (was 1.3) |
| Draft 1 called a true α = 0.8 "refuted" | П4 now states a minimum effect; roughly 0.28 < α < 0.76 for n = 1, g = 0.10 |
| False confirmation at the multiplicative boundary: 5 % with blocks of 3, 1 % with blocks of 6 | blocks of 6 |
| False confirmation at the additive boundary stays 5–6 % for blocks of 3–9 (nominal 2.5 %) | stated as a known limit |

**Collision counts do not support П4 by themselves.** Exponent of each quantity against the primary dose (W = 10 vs 90):

| t, g/cm² | N, collisions | M, nucleons in them | K, their kinetic energy |
|---|---|---|---|
| → 0 | 0.90 | 0.80 | 0.33 |
| 5 | 0.98 | 0.86 | 0.37 |
| 16 | 1.05 | 0.92 | 0.40 |
| 30 | 1.09 | 0.96 | 0.42 |
| 50 | 1.14 | 1.00 | 0.45 |

If the secondary dose followed the number of collisions, Δ would be nearly multiplicative and this test could not see
the difference. П4 is a claim that the *energy* of the collisions matters. This is also why the audit's exponent m carried the
whole result.

**Consequence.** With a realistic instrument the most likely outcome is "inconclusive". The series is worth requesting only
if its random error per 27 days is about 3 % or better and it spans most of a solar cycle.

## Proposed text of `prereg/09_modulation.md`

<!-- BEGIN prereg/09_modulation.md (proposal, draft 3) -->

# 09 · П4: закон солнечной модуляции недостающей дозы — предрегистрация

Записано и закоммичено **до** открытия данных для проверки и до кода анализа. После коммита не меняется;
поправки — только `prereg/09_modulation.addendum-<k>.md` с причиной.

## Гипотеза П4

Недостающая доза Δ = D_изм − D_перв меняется с солнечной активностью **слабее**, чем доза первичных частиц,
но **не остаётся постоянной**. Физическая причина: вторичные рождаются в ядерных столкновениях, где весит
энергия частицы, а Солнце сильнее всего подавляет частицы малых энергий. Одно лишь *число* столкновений в модели
меняется почти так же, как D_перв, поэтому П4 — утверждение именно о роли энергии.

П4 говорит о **различимом** эффекте: отклонение от обеих крайних гипотез больше собственной ошибки модели
(g и s ниже). При g = 0,10 и точном масштабе это примерно 0,28 < α < 0,76 для Δ ∝ D_перв^α.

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
  перелёте и на поверхности, спектры ACE/CRIS за окно перелёта MSL (сравнение после расчётов,
  `evidence/free_space_check_2026-12`).
- **Защита t** — по источнику, г/см² Al; центральное значение и крайние.
- **Дни солнечных событий** — те, что исключает сам источник. По величине остатка ничего не исключается.
- Интервал годится, если есть данные дозы и монитора не меньше чем за 70 % его дней.
- **Допуск ряда к проверке:** не меньше 60 интервалов, max(P_i)/min(P_i) ≥ 1,7 и медиана σ_i/D_i ≤ 3 %.
  Иначе исход — «не различимо».

## Шаг 0, до открытия ряда доз: ошибка отклика модели g

Доза P(t, W) пересчитывается по **измеренным спектрам** ГКЛ (протоны, He, более тяжёлые ядра) не меньше чем для
двух периодов с разной активностью, max(P)/min(P) ≥ 1,3. Отношение доз по измеренным спектрам сравнивается с
отношением модели: g₀ = |ln(отношение по спектрам) / ln(отношение модели) − 1|, **g = g₀ + 2σ(g₀)**.
Спектры, по которым строилась сама модель, не годятся: её модуляция подогнана под углерод ACE/CRIS 1997–2012 (Matthiä et al. 2013),
и сравнение с ними занизит g. Берутся измерения, не использованные при построении модели (например, PAMELA, AMS-02), и это проверяется по её описанию. Если для тяжёлых ядер
таких измерений за оба периода нет, g определяется по протонам и He, и это ограничение пишется в выводе.
Спектры вносит и сверяет автор. Число g коммитится до чтения доз. Если g > 0,10 или спектров нет, гипотеза М не
проверяется, и исход П4 — «не различимо».

**Ошибка масштаба** модели: s = 0,205 (`evidence/uq_mc`, опубликованная оценка), задана заранее.

## Статистика

1. Взвешенные наименьшие квадраты, веса 1/σ_i² (σ_i — случайная погрешность источника; если её нет — равные веса).
2. Регрессия делается в обе стороны (D по P и P по D), потому что P_i тоже известно с ошибкой. Вывод засчитывается,
   только если он верен для **обеих** прямых.
3. Интервалы 95 % — блочный бутстрэп: блоки по 6 интервалов, 10 000 повторов, seed 20261223.
4. Всё повторяется при крайних t. Вывод засчитывается, только если он верен при центральном и обоих крайних t.

## Критерии

- **М исключена**, если нижняя граница c̃ > g. **А исключена**, если нижняя граница b > 1 + s.
- **П4 подтверждена**, если исключены обе.
- **П4 опровергнута** (различимого эффекта нет), если верно одно из двух: (i) А исключена, а верхняя граница c̃ < g
  (данные согласны с М); (ii) М исключена, а верхняя граница b < 1 + s (данные согласны с А). Более слабое отклонение
  от А или М этим не исключается, и так и пишется.
- **Не различимо** — во всех остальных случаях. Это полноценный результат, он публикуется так же.

**Известные ошибки правила** (синтетические ряды, 60 интервалов, 3 %): ложное подтверждение на границе М — около 1 %,
на границе А — около 5–6 %; мощность при α = 0,4–0,6 — 34–48 %, при 120 интервалах — 78 %.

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

1. Approve, change or reject the text. Only then place it in `prereg/09_modulation.md` and commit it alone, before any spectrum, dose
   or analysis code. This command copies the text between the two markers:

```bash
sed -n '/^<!-- BEGIN prereg/,/^<!-- END prereg/p' research/overnight/A4_P4_PREREGISTRATION.md | sed '1,2d;$d' > prereg/09_modulation.md
```

2. Confirm that they have not seen the Liulin-MO orbit series or figures 5–6 of [3]. *Answered on 23 December 2026: neither has been seen.*
3. Accept the numbers that are my choices, guided by the power study: 27-day bins, 60 bins, 1.7 lever, σ ≤ 3 %, g ≤ 0.10,
   blocks of 6.
4. After approval, the analysis script must implement exactly this rule. `decide()` in the power study is a prototype of it.

**Status: BLOCKED — AUTHOR REVISION REQUIRED.** After approval it is blocked by data: measured spectra for step 0 and a dose series of at least
60 intervals of 27 days, both entered by the author.
