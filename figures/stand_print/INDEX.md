# Рисунки стенда для печати (135 × 125 см)

Сформировано командой `npm run figures:stand-print` (`src/report/standFigures.ts`, `renderPrintSet`). Не править вручную.

Каждый рисунок нарисован сразу под ширину своей колонки из `rknp/stand_layout_135x125.md`, 300 dpi.
Печатать **в 100 % масштаба** (без подгонки): тогда весь текст не меньше 100 px = 24 pt (нижние
индексы тоже), заголовки рисунков — 165 px = 39,6 pt. PNG содержит блок pHYs (300 dpi);
PDF векторный, размер страницы равен размеру рисунка на стенде.

Числа — те же, что в `figures/stand/` (тот же шаг данных и те же сверки с закоммиченными файлами);
подписи под рисунками на печатной версии не повторяются, их полный текст и ключи источников — в
`figures/stand/INDEX.md`.

| № | файлы | ширина, см | высота, см | пиксели |
|---|---|---|---|---|
| Рис. 1 | `fig01_model.png`, `fig01_model.pdf` | 38,0 | 51,4 | 4488 × 6076 |
| Рис. 2 | `fig02_gcr_spectrum.png`, `fig02_gcr_spectrum.pdf` | 38,0 | 54,8 | 4488 × 6471 |
| Рис. 3 | `fig03_pstar_residuals.png`, `fig03_pstar_residuals.pdf` | 38,0 | 38,8 | 4488 × 4581 |
| Рис. 4 | `fig04_rad_comparison.png`, `fig04_rad_comparison.pdf` | 29,5 | 43,2 | 3484 × 5103 |
| Рис. 5 | `fig05_mc_histograms.png`, `fig05_mc_histograms.pdf` | 29,5 | 52,1 | 3484 × 6157 |
| Рис. 6 | `fig06_sobol.png`, `fig06_sobol.pdf` | 29,5 | 43,3 | 3484 × 5115 |
| Рис. 7 | `fig07_thickness_family.png`, `fig07_thickness_family.pdf` | 29,5 | 34,5 | 3484 × 4071 |
| Рис. 8 | `fig08_deficit_waterfall.png`, `fig08_deficit_waterfall.pdf` | 29,5 | 34,0 | 3484 × 4017 |
| Рис. 9 | `fig09_shielding_curves.png`, `fig09_shielding_curves.pdf` | 29,0 | 66,6 | 3425 × 7870 |
| Рис. 10 | `fig10_hypotheses.png`, `fig10_hypotheses.pdf` | 29,0 | 85,1 | 3425 × 10047 |
