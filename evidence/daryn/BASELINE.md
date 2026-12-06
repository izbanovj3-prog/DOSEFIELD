# Базовая линия перед работой «Дарын» (2026-12-05)

Снята до каких-либо изменений, на `main` = `e3cd7d4` (merge PR #3, `audit/physics-review`).
Node v22.23.5, npm 10.9.9, Linux x64, 4 ядра.

| команда | код выхода | время | итог |
|---|---|---|---|
| `npm ci` | 0 | 2,5 с | |
| `npm run typecheck` | 0 | 1,6 с | оба tsconfig |
| `npm test` | 0 | 2,7 с | **221 / 221** тест в 12 файлах |
| `npm run validate:phase1` | 0 | 0,3 с | GATE: PASS; S 50/50, max 4,03 % (все), 1,55 % (≥ 10 МэВ); ΔR 45/45 |
| `npm run validate:phase2` | 0 | 0,3 с | отчёт без порога |
| `npm run validate:phase3` | 0 | 0,6 с | PASS, poly < Al при каждом t ≥ 5 г/см² |
| `npm run validate:phase4` | 0 | 0,4 с | GATE (в пределах 2×): PASS; H 0,75 |
| `npm run validate:phase5` | 0 | 0,4 с | GATE: PASS |
| `npm run verify:deployed` | 0 | 0,5 с | VERIFY: PASS (7 величин + 2 инварианта) |
| `npx tsx scripts/reproduce_paper1.ts` | 0 | 3,4 с | см. ниже |
| `npm run build` | 0 | 3,6 с | `dist/` собран; `prebuild` перезаписывает `src/ui/buildInfo.ts` (возвращён `git checkout`) |

## Заголовочные числа

`paper1_results.json` против `evidence/paper1_results_0130722.json`, сравнение каждого листа без
допуска (`python3 evidence/audit_2026-11/compare_json.py`): 4358 полей, 3 различия, все в
`provenance` (`generatedUTC`, `gitHead`, `node`). **Вне `provenance` различий 0.**

## Замеры для планирования

Один вызов `computeShieldedDose` (Al, 16 г/см², W = 47,5, perDecade = 100): 14 мс; при
perDecade = 50: 7 мс; `computeFragmentedDose`: 20 мс.

## Примечания

- `npm run build` не меняет физику, но правит отслеживаемый `src/ui/buildInfo.ts` (коммит, число
  тестов, дата). Этот файл не коммитится вместе с работой; его обновляет сборка в CI.
- Оба bundle-а беты сравниваются с этой сборкой в `evidence/daryn/beta_diff.md`.
