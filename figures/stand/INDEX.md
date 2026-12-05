# Рисунки стенда

Сформировано командой `npm run figures:stand` (`src/report/standFigures.ts`). Не править вручную: файл
перезаписывается вместе с рисунками.

Формат: ширина 45 см, PNG 5315 px при 300 dpi (в PNG записан блок pHYs), SVG с текстом в виде
текста; весь текст не меньше 100 px = 24 pt при печати. Цвета — `src/report/palette.ts`
(кривые — `LINE_COLOR`, заливки — `MATERIAL_COLOR`). Шрифты этого запуска: заголовки —
Liberation Serif, подписи — Liberation Sans, хеши — Liberation Mono (первые доступные из `FONT_STACK`;
файлы TTF/OTF из `fonts/`, если папка есть, регистрируются первыми).

Числа на рисунках берутся только из закоммиченных файлов. То, что генератор пересчитывает
движком (свободное пространство при W = 0, выборки Монте-Карло 03), сверяется с сохранённым
значением; при расхождении генератор останавливается и ничего не пишет. Новые, не хранившиеся
в JSON величины — только кривые потока на Рис. 2 (`differentialFluxMatthia`) и доли групп Z
при W = 47,50 (`computeFreeSpaceDose`).

| № | рисунок | файлы | источник чисел (файл — ключи) | на сайте |
|---|---|---|---|---|
| Рис. 1 | Схема модели | `fig01_model.svg`, `fig01_model.png` (5315 × 5288 px) | `src/dose/shieldedDose.ts` — computeShieldedDose (схема, без чисел)<br>`src/dose/fragmentedDose.ts` — режим с фрагментацией<br>`src/dose/doseModel.ts` — E_LO_MEV, E_HI_MEV | — |
| Рис. 2 | Спектр ГКЛ и вклад групп ядер в эквивалентную дозу | `fig02_gcr_spectrum.svg`, `fig02_gcr_spectrum.png` (5315 × 5096 px) | `evidence/paper1_results_0130722.json` — W.headline; freeSpace.W0.perSpecies, freeSpace.W0.H; speciesShares_W0_pct (пересчёт computeFreeSpaceDose(0) сверен)<br>`data/gcr/matthia2013.ts` — differentialFluxMatthia(Z, E, W); доли при W = 47,50 — computeFreeSpaceDose(W_CRUISE_2012), в JSON не хранятся | Fig. 3 (спектр без защиты, вклад в H по энергии) |
| Рис. 3 | Отклонение тормозной способности от NIST PSTAR | `fig03_pstar_residuals.svg`, `fig03_pstar_residuals.png` (5315 × 5064 px) | `evidence/daryn/01_pstar_stats/results.json` — tables.points; summary.maxAbsPct_ge10, maxAbsPct_all, &lt;mat&gt;_slope, &lt;mat&gt;_intercept, &lt;mat&gt;_slopeHi, slopeNegativeAll<br>`evidence/paper1_results_0130722.json` — pstar[].dev_pct, nistSummary.maxSolidPct, maxAllPct (сверка) | — |
| Рис. 4 | Модель и измерения MSL/RAD на перелёте к Марсу | `fig04_rad_comparison.svg`, `fig04_rad_comparison.png` (5315 × 5034 px) | `evidence/paper1_results_0130722.json` — rad.model.{D,H,Q,W,shielding}, rad.measured, rad.ratioD/ratioH/ratioQ, radMeasured.\*_sigma<br>`evidence/uq_mc/results.json` — scenarios.{correlated,independent}.{D,H,Q}.{p2_5,p16,median,p84,p97_5}; config.n, config.seed<br>`evidence/daryn/hypotheses.json` — H0.details (сверка отношений) | — |
| Рис. 5 | Неточность входов: распределения D и H (Монте-Карло) | `fig05_mc_histograms.svg`, `fig05_mc_histograms.png` (5315 × 4672 px) | `evidence/daryn/03_mc_deficit/results.json` — summary.seed, n, maxD_mc_\*, p95D_mc_\*, medianD_mc_\*, nAtOrAboveMeasured_mc_\*, centralD, measuredD (выборки пересчитаны тем же кодом и seed, совпадение точное)<br>`evidence/paper1_results_0130722.json` — rad.measured.H, radMeasured.doseEquivalent_sigma, rad.model.H | — |
| Рис. 6 | Чувствительность H к входам: индексы Соболя | `fig06_sobol.svg`, `fig06_sobol.png` (5315 × 5398 px) | `evidence/daryn/04_sobol/results.json` — tables.indices (output = H); summary.&lt;scen&gt;_H_S_\*, &lt;scen&gt;_H_ST_\*, &lt;scen&gt;_H_sumS, predictionNotFalsified, predictionAllPartsHold, N, nBoot<br>`prereg/04_sobol.md` — прогноз 1,0 ± 0,1 и S_T &gt; 0,7 | — |
| Рис. 7 | Неравномерная защита: семейство толщин | `fig07_thickness_family.svg`, `fig07_thickness_family.png` (5315 × 4412 px) | `evidence/daryn/03_mc_deficit/results.json` — tables.family; summary.maxD_family_\*, uniform16D_primaries, nFamilyAtOrAboveMeasured, familyW<br>`evidence/shell_distribution/results.json` — modes.{primaries,fragmentation}.members[].{f,tL,D,H}, uniform16, measured | — |
| Рис. 8 | Бюджет дефицита поглощённой дозы | `fig08_deficit_waterfall.svg`, `fig08_deficit_waterfall.png` (5315 × 4404 px) | `evidence/daryn/06_deficit_budget/results.json` — tables.waterfall; summary.deficit, residualShareOfDeficit, variantMeasuredMinus1Sigma_\*, variantNeutronMeasured_\*, neutronMeasured, measuredSigma<br>`evidence/daryn/03_mc_deficit/results.json` — p95D_mc_correlated, maxD_family_primaries, uniform16D_primaries (сверка ступеней) | — |
| Рис. 9 | Эквивалентная доза за защитой и проверка П1 | `fig09_shielding_curves.svg`, `fig09_shielding_curves.png` (5315 × 7430 px) | `evidence/paper1_results_0130722.json` — sweep[].{material,t,H_prim,H_frag} (W = 0); unc.total<br>`evidence/daryn/02_ranking_robustness/results.json` — tables.preserved, tables.pairFlips (polyethylene&lt;water); summary.minPreservedFraction_independent, threshold, p1Holds, n | Fig. 1 (доза от толщины, при выбранном W) |
| Рис. 10 | Гипотезы, прогнозы и вердикты | `fig10_hypotheses.svg`, `fig10_hypotheses.png` (5315 × 7562 px) | `evidence/daryn/hypotheses.json` — H0, P1, P2, P3: value, verdict, verdictRu, preregCommit, details<br>`evidence/daryn/01…07/results.json` — preregCommit; 01 slopeNegativeAll, &lt;mat&gt;_slope(Hi); 04 predictionNotFalsified, predictionAllPartsHold, &lt;scen&gt;_H_sumS; 05 allChecksHold; 06 residualHolds; 07 curve_median_ms, curveUnder1s | — |
