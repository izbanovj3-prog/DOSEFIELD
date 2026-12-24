# DOSEFIELD — предложения по документации

23 декабря 2026. Подготовил ИИ-ассистент (Claude, Claude Code). Это не независимый аудит. **Ни одно предложение не применено.**
База: ветка `research/overnight-audit-improvements`, коммит `c5035b9`. Номера строк — для этого коммита.
Доказательства и ход проверки — в [FINALIZATION_REPORT.md](FINALIZATION_REPORT.md), разделы 5 и 6.

**Как читать Confidence.** VERIFIED — проверено в этом проходе по исходным данным, коду или странице источника. PARTIALLY VERIFIED — часть
опирается на вторичный источник, это указано. UNVERIFIED — не подтверждено.

**Общее для всех предложений.** Физика, входные данные, замороженные числа, тесты и пороги не меняются. Правки `METHODS.md` требуют
обновить `METHODS.ru.md` и хеш в его первой строке: его проверяет `test/i18n/translations.test.ts`. После правок: `npm run typecheck && npm test`.

| ID | Файл | Суть | Confidence | До слияния? |
|---|---|---|---|---|
| FD-01 | `METHODS.md` | Z ≥ 9: сравнение есть, но ограниченное | VERIFIED; одна фраза PARTIALLY | да |
| FD-02 | `METHODS.ru.md` | то же | так же | да |
| FD-03 | `README.md` | то же, кратко | так же | да |
| FD-04 | `src/validation/uncertainty.ts` | то же, комментарий | VERIFIED | да |
| FD-05 | `JUDGE_PREP.md` | ответ о Z ≥ 9 | VERIFIED | желательно |
| FD-06 | `evidence/uq_mc/` | не менять | VERIFIED | — |
| FD-07 | Vault, 3 заметки | 194 дня, а не 205; неполная независимость CRIS | VERIFIED; PARTIALLY | желательно |
| FD-08 | `evidence/free_space_check_2026-12/RESULTS.md` | датированная оговорка | VERIFIED; PARTIALLY | желательно |
| FD-09 | `METHODS.md`, `METHODS.ru.md` §10.1 | источник плотности H₂, CH₄ и ⟨Z/A⟩ | VERIFIED; CH₄ UNVERIFIED | да |
| FD-10 | `METHODS.md`, `METHODS.ru.md` §2 | та же ошибка источника | VERIFIED | да |
| FD-11 | `src/physics/materials.ts` | шапка файла, комментарий | VERIFIED | да |
| FD-12 | `METHODS`, `README`, отчёт, сайт | «fit to Badhwar–O'Neill» | PARTIALLY | нет, решает автор |
| FD-13 | `CITATION.cff` | «every constant … cited primary source» | VERIFIED | решает автор |
| FD-14 | `README.md` | 806 → 807 тестов | VERIFIED | желательно |
| FD-15 | `AUTHOR_DECISIONS_REQUIRED.md` | внести вопрос о A2–A5 | VERIFIED | да |
| FD-16 | `AI_USAGE_LOG.md` | новая запись 0.13 | см. раздел | да |

---

> **Дополнение, 23 декабря 2026.** Автор поручил применить предложения. FD-01–FD-05 и FD-07–FD-16 внесены, часть — с лучшим источником: статья
> Matthiä et al. 2013 с тех пор прочитана, поэтому оценки «PARTIALLY VERIFIED» ниже для неё устарели. FD-06 не применялось намеренно: `evidence/uq_mc/` не меняется.
> Итог: [FINAL_PROJECT_COMPLETION_REPORT.md](../FINAL_PROJECT_COMPLETION_REPORT.md). Текст ниже оставлен как был.

## Тяжёлые ионы, Z ≥ 9

### FD-01

**File:** `METHODS.md`, §13, пункт 7, строки 542–546.

**Current text:**

> 16% (B). No comparison exists for Z ≥ 9, which carry ≈76% of the free-space dose-equivalent
> (W = 0). Applying 20% to all Z ≥ 3 remains a stated assumption.

**Proposed text:**

> 16% (B). For Z ≥ 9, which carry ≈76% of the free-space dose-equivalent (W = 0), the repository holds one limited
> comparison, made after the fact: ACE/CRIS daily fluxes in the MSL cruise window (194 days with data, W = 47.50), 19 species
> from F to Ni without Co, seven energy bands each, 69–496 MeV/n in total (`evidence/free_space_check_2026-12/`).
> The count-weighted measured/model ratio is 0.80–1.10 for 16 of the 19 (Fe 1.00, Si 0.96), but 1.35 for Mg, 0.69 for P and
> 0.67 for Na. This is not a validation of the heavy-ion spectrum: 70–91% of the model flux of each species lies above
> the measured bands, and only one solar condition is covered. It is not fully independent either: according to Whitman et al.
> (2019, §3.2) the modulation exponent of the DLR model was fitted to the carbon flux measured by ACE/CRIS. Applying 20% to all
> Z ≥ 3 remains a stated assumption.

**Evidence:**
- код сравнения: `evidence/free_space_check_2026-12/free_space_check.ts`, блок `[A]`; вывод: `free_space_check.out.txt`, строки `CRIS`;
- исходные файлы NASA `ac_h3_cris_20110101_v04.cdf`, `ac_h3_cris_20120101_v04.cdf` скачаны заново, SHA-256 совпали с записанными;
- все отношения пересчитаны отдельным скриптом с моделью из пакета CosRayModifiedISO 1.2.12 и совпали до двух знаков;
- 75,7 % эквивалентной дозы (W = 0, без защиты) пересчитано по `computeShieldedDose`;
- доля потока выше диапазона, 70–91 %, рассчитана в этом проходе: 10 МэВ/нукл. – 100 ГэВ/нукл., W = 47,50, 19 видов;
- Whitman et al. 2019, принятая рукопись, https://ntrs.nasa.gov/citations/20200002746, раздел 3.2.

**Reason:** нынешняя фраза неверна с 22 декабря 2026 (коммит `373a062`).

**Confidence:** VERIFIED — числа и охват. PARTIALLY VERIFIED — фраза о подгонке по углероду: вторичный источник, статья Matthiä et al. 2013 не прочитана.

**Author approval:** REQUIRED.

**Impact:** меняется описание проверки. Допущение 20 %, полоса ±20,5 % и все дозы не меняются.

### FD-02

**File:** `METHODS.ru.md`, §13, пункт 7, строки 548–549.

**Current text:**

> 16% (B). Для Z ≥ 9, на которые приходится ≈76% эквивалентной дозы в свободном пространстве
> (W = 0), сравнения нет. Применение 20% ко всем Z ≥ 3 остаётся заявленным допущением.

**Proposed text:**

> 16% (B). Для Z ≥ 9, на которые приходится ≈76% эквивалентной дозы в свободном пространстве (W = 0), в репозитории есть одно
> ограниченное сравнение, сделанное апостериорно: суточные потоки ACE/CRIS в окне перелёта MSL (194 дня с данными, W = 47.50),
> 19 видов от F до Ni без Co, по семь энергетических интервалов, всего 69–496 МэВ/нукл. (`evidence/free_space_check_2026-12/`).
> Отношение «измерено / модель», взвешенное по числу событий, — 0.80–1.10 для 16 видов из 19 (Fe 1.00, Si 0.96), но 1.35 для Mg, 0.69 для P
> и 0.67 для Na. Это не валидация спектра тяжёлых ионов: 70–91% модельного потока каждого вида лежит выше измеренных
> интервалов, а солнечные условия только одни. Сравнение и не вполне независимо: по Whitman et al. (2019, §3.2),
> показатель модуляции в модели DLR подобран по потоку углерода, измеренному ACE/CRIS. Применение 20% ко всем Z ≥ 3 остаётся
> заявленным допущением.

**Evidence:** как в FD-01.

**Reason:** перевод должен совпадать с оригиналом.

**Confidence:** как в FD-01.

**Author approval:** REQUIRED.

**Impact:** применять только вместе с FD-01, затем обновить хеш в строке 1.

### FD-03

**File:** `README.md`, раздел «Propagated input uncertainty», строки 389–391.

**Current text:**

> The Z ≥ 3 spectra are *assumed* comparable — a stated assumption: Whitman et al. 2019 (LSSR 22, 76) cover only Li–O, and no comparison exists for Z ≥ 9.

**Proposed text:**

> The Z ≥ 3 spectra are *assumed* comparable — a stated assumption: Whitman et al. 2019 (LSSR 22, 76) cover only Li–O. For Z ≥ 9 there is
> one limited post-hoc comparison with ACE/CRIS (69–496 MeV/n, one solar condition;
> [`evidence/free_space_check_2026-12/`](evidence/free_space_check_2026-12/RESULTS.md)): 16 of 19 species agree within 20%, while Mg, Na and P
> differ by 31–35%. It is not a validation and does not support the 20% figure.

**Evidence:** как в FD-01. Отклонения «измерено / модель» от единицы: Mg +35 %, P −31 %, Na −33 %; Cl — на границе, 0,800.

**Reason:** фраза устарела.

**Confidence:** VERIFIED.

**Author approval:** REQUIRED: публичный текст.

**Impact:** только текст.

### FD-04

**File:** `src/validation/uncertainty.ts`, комментарий в шапке, строки 20–22.

**Current text:**

> N 4.2%, Li 32%, Be 29%, B 16%. It covers Z = 3–8 only; Z ≥ 9 (≈76% of free-space H at W = 0)
> remains unconstrained, so the single 20% factor is kept — AUTHOR DECISION whether to adopt a
> species-resolved uncertainty.

**Proposed text:**

> N 4.2%, Li 32%, Be 29%, B 16%. It covers Z = 3–8 only. For Z ≥ 9 (≈76% of free-space H at W = 0) there is one
> post-hoc ACE/CRIS comparison, 69–496 MeV/n (evidence/free_space_check_2026-12): it gives ratios, not an uncertainty,
> and Mg, Na and P differ by more than 20%. The single 20% factor is kept as an assumption — AUTHOR DECISION
> whether to adopt a species-resolved uncertainty.

**Evidence:** как в FD-01.

**Reason:** «unconstrained» больше не точно.

**Confidence:** VERIFIED.

**Author approval:** REQUIRED: файл с расчётом, хотя меняется только комментарий.

**Impact:** константа `GCR_FLUX_REL_UNC = 0.2` не меняется.

### FD-05

**File:** `JUDGE_PREP.md`, ответ о Norbury et al. 2018, строки 131–133.

**Current text:**

> The honest caveat I state myself: AMS constrained H and He (and Li–O in Whitman et al. 2019); I *assume* the Z ≥ 9 spectra,
> which carry most of the dose-equivalent, have comparable error.

**Proposed text:**

> The honest caveat I state myself: AMS constrained H and He (and Li–O in Whitman et al. 2019); I *assume* the Z ≥ 9 spectra,
> which carry most of the dose-equivalent, have comparable error. One limited check against ACE/CRIS (69–496 MeV/n) agrees within 20% for 16 of 19
> species, but Mg, Na and P are off by 31–35%, and most of their flux lies above the instrument's range.

**Evidence:** как в FD-01. Доля потока выше диапазона: Mg 87 %, Na 82 %, P 84 %.

**Reason:** нынешний ответ не ложен, но умалчивает о результате, который жюри может найти в репозитории.

**Confidence:** VERIFIED.

**Author approval:** REQUIRED: автор говорит это от первого лица.

**Impact:** только подготовка к защите.

### FD-06

**File:** `evidence/uq_mc/ASSUMPTIONS.md`, строка 34; `evidence/uq_mc/RESULTS.md`, пункт 4.

**Current text:** «Z ≥ 9: no comparison exists; 20% is an **assumption**»; «The Z ≥ 9 flux width (20%) has no published comparison behind it.»

**Proposed text:** не менять.

**Evidence:** `ASSUMPTIONS.md` закоммичен до расчёта (`f55fa39`, 28 ноября 2026), то есть за 24 дня до сравнения с CRIS.

**Reason:** это запись о состоянии на дату расчёта. Правка задним числом испортила бы предрегистрацию.

**Confidence:** VERIFIED.

**Author approval:** NOT REQUIRED.

**Impact:** нет.

### FD-07

**File:** `research/DOSEFIELD_Vault/`: (а) `03 - Validation and Testing/Reference Comparisons.md`, строка 41 и список под таблицей;
(б) `03 - Validation and Testing/Claims Register.md`, строка 35; (в) `02 - Sources and References/Source Registry.md`, строка 48.

**Current text:**

> (а) … with ACE/CRIS, at 69–496 MeV/n depending on the species, over 205 days of the cruise window without solar events, W = 47.50.
>
> (б) | The heavy-ion spectrum was compared with ACE/CRIS | post hoc | 69–496 MeV/n, one solar condition; Mg, Na and P differ by more than 20 % |
>
> (в) | ACE/CRIS, daily level 2 flux | spectrum check, B to Ni | data files, NASA CDAWeb | checksums stored; the check cites no paper of the CRIS team |

**Proposed text:**

> (а) … with ACE/CRIS, at 69–496 MeV/n depending on the species, W = 47.50. The cruise window without solar events has 205 days; CRIS has data for 194 of them.
>
> (а, новый пункт списка) **Not fully independent.** Whitman et al. 2019, §3.2, say that the exponent of the DLR modulation was fitted to ACE/CRIS carbon, and that C, α and γ
> come from the ISO model. So for carbon the check is partly circular; for Z ≥ 9 it mostly tests the ISO coefficients. `UNVERIFIED` in Matthiä et al. 2013 itself.
>
> (б) | The heavy-ion spectrum was compared with ACE/CRIS | post hoc, not fully independent | 69–496 MeV/n, one solar condition; Mg, Na and P differ by more than 20 % |
>
> (в) | ACE/CRIS, daily level 2 flux | spectrum check, B to Ni | data files, NASA CDAWeb | checksums stored and confirmed on 23 December 2026; 194 days with data; the check cites no paper of the CRIS team |

**Evidence:** `observed_spectra.json`, поле `days` = 194 у всех 24 элементов; пересчёт по файлам NASA: 194 дня. Whitman et al. 2019, §3.2.

**Reason:** «205 дней» — длина окна, а не число дней с данными. Ошибку внёс ассистент в коммите `99644d7`.

**Confidence:** VERIFIED — 194 дня. PARTIALLY VERIFIED — неполная независимость.

**Author approval:** REQUIRED: в этом проходе Vault менять нельзя.

**Impact:** только заметки.

### FD-08

**File:** `evidence/free_space_check_2026-12/RESULTS.md`, раздел «A, B», после таблицы.

**Current text:** «Отношение «измерено / модель» в окне Zeitlin et al. 2013 (205 суток без дней солнечных событий):»

**Proposed text:** строку не менять, после таблицы добавить:

> **Оговорка (23 декабря 2026).** 205 суток — длина окна. Данные CRIS есть за 194 из них. Сравнение с CRIS не вполне независимо: по Whitman et al. 2019
> (§3.2), показатель модуляции в модели DLR подобран по потоку углерода ACE/CRIS. Для Z ≥ 9 проверяются в основном коэффициенты, взятые
> из модели ISO. Сравнение протонов и гелия с AMS-02 эта оговорка не затрагивает.

**Evidence:** как в FD-07.

**Reason:** заголовок «Спектр — не причина (измерения)» читается как независимая проверка всего спектра.

**Confidence:** VERIFIED — 194 дня; PARTIALLY VERIFIED — остальное.

**Author approval:** REQUIRED.

**Impact:** числа и вывод раздела не меняются. Вывод держится прежде всего на AMS-02 и на том, что приведение к измерениям дозу снижает: 0,264 → 0,250 мГр/сут.

---

## Плотность водорода и свойства материалов

### FD-09

**File:** `METHODS.md`, §10.1, строка 281; `METHODS.ru.md`, §10.1, строка 283.

**Current text:**

> | ⟨Z/A⟩, density, mean excitation energy I for all five shipped materials | NIST PSTAR composition pages (accessed 2026-06-16; H₂ and CH₄ 2026-06-27) | `src/physics/materials.ts` |
>
> | ⟨Z/A⟩, плотность, средняя энергия возбуждения I для всех пяти включённых в приложение материалов | страницы состава NIST PSTAR (обращение 2026-06-16; H₂ и CH₄ — 2026-06-27) | `src/physics/materials.ts` |

**Proposed text (EN):**

> | Mean excitation energy I for all five shipped materials; density of aluminium, water and polyethylene | NIST PSTAR composition pages (accessed 2026-06-16; H₂ and CH₄ 2026-06-27) | `src/physics/materials.ts` |
> | Density of liquid hydrogen, 0.0708 g/cm³ | PDG, *Atomic and Nuclear Properties of Materials*, hydrogen liquid: 0.07080 g/cm³. The NIST PSTAR entry 001 is the gas, 8.3748 × 10⁻⁵ g/cm³ | `src/physics/materials.ts` |
> | Density of liquid methane, 0.4226 g/cm³ | source not recorded (**unverified**); the NIST and PDG entries are for the gas | `src/physics/materials.ts` |
> | ⟨Z/A⟩ | aluminium, hydrogen, methane: calculated in the code from atomic masses; water 0.55509 and polyethylene 0.57034: equal to the PDG table | `src/physics/materials.ts` |

**Proposed text (RU):**

> | Средняя энергия возбуждения I для всех пяти включённых материалов; плотность алюминия, воды и полиэтилена | страницы состава NIST PSTAR (обращение 2026-06-16; H₂ и CH₄ — 2026-06-27) | `src/physics/materials.ts` |
> | Плотность жидкого водорода, 0.0708 г/см³ | PDG, *Atomic and Nuclear Properties of Materials*, жидкий водород: 0.07080 г/см³. Запись 001 в NIST PSTAR — газ, 8.3748 × 10⁻⁵ г/см³ | `src/physics/materials.ts` |
> | Плотность жидкого метана, 0.4226 г/см³ | источник не записан (**не подтверждено**); записи NIST и PDG относятся к газу | `src/physics/materials.ts` |
> | ⟨Z/A⟩ | алюминий, водород, метан: вычислено в коде из атомных масс; вода 0.55509 и полиэтилен 0.57034: совпадают с таблицей PDG | `src/physics/materials.ts` |

**Evidence** (страницы открыты 23 декабря 2026):
- NIST `compos.pl?ap001`: 8.37480E-05 г/см³, I = 19.2 эВ; `ap197` (метан): 6.67151E-04, 41.7 эВ; `ap013`, `ap276`, `ap221`: 2.6989, 1.0, 0.94;
- на этих страницах ⟨Z/A⟩ не напечатано;
- PDG 2023, `HTML/hydrogen_liquid.html`: 0.07080 г/см³; `MUE/muE_hydrogen_liquid.txt`: 7.080×10⁻²; обзорная таблица PDG 2023: 0.071 для жидкости;
- обзорная таблица PDG 2023: вода 0.55509, полиэтилен 0.57034. Таблица NIST XrayMassCoef даёт 0.55508 и 0.57033;
- `src/physics/materials.ts`, строки 78, 120, 138: ⟨Z/A⟩ вычисляется.

**Reason:** NIST не даёт плотности жидкого водорода; указанный источник отличается от значения в коде примерно в 845 раз.

**Confidence:** VERIFIED — водород, I, плотность трёх других материалов. UNVERIFIED — плотность метана. Откуда именно были введены ⟨Z/A⟩ воды и
полиэтилена, не записано: проверено только совпадение с PDG.

**Author approval:** REQUIRED: автор может помнить, откуда взял плотность метана.

**Impact:** ни одно значение не меняется. Доза от плотности H₂ и CH₄ не зависит. На сайте плотность переводит г/см² в сантиметры.

### FD-10

**File:** `METHODS.md`, §2, строки 87–89 и 93–95; `METHODS.ru.md`, §2, строки 89–91 и 95–97.

**Current text:**

> Material data (`src/physics/materials.ts`): ⟨Z/A⟩, density, mean excitation energy I, and Sternheimer density-effect parameters (a, m, x₀, x₁, C̄, δ₀) per material, from PDG (2023) / ICRU-49; …
>
> ⟨Z/A⟩ and the elemental composition are entered from two different NIST pages and cross-check each other to ≤ 0.006% (`test/materials.test.ts`).
>
> Данные материалов (`src/physics/materials.ts`): ⟨Z/A⟩, плотность, средняя энергия возбуждения I и параметры эффекта плотности Sternheimer (a, m, x₀, x₁, C̄, δ₀) для каждого материала, из PDG (2023) / ICRU-49; …
>
> ⟨Z/A⟩ и элементный состав введены с двух разных страниц NIST и сверяются друг с другом с точностью ≤ 0.006% (`test/materials.test.ts`).

**Proposed text:**

> Material data (`src/physics/materials.ts`): ⟨Z/A⟩, density, mean excitation energy I, and Sternheimer density-effect parameters (a, m, x₀, x₁, C̄, δ₀) per material; the source of each is in §10.1; …
>
> ⟨Z/A⟩ agrees with the elemental composition to ≤ 0.006% (`test/materials.test.ts`). This is a real cross-check only for water and polyethylene: for aluminium, hydrogen and methane ⟨Z/A⟩ is itself calculated from atomic masses.
>
> Данные материалов (`src/physics/materials.ts`): ⟨Z/A⟩, плотность, средняя энергия возбуждения I и параметры эффекта плотности Sternheimer (a, m, x₀, x₁, C̄, δ₀) для каждого материала; источник каждой величины — в §10.1; …
>
> ⟨Z/A⟩ согласуется с элементным составом с точностью ≤ 0.006% (`test/materials.test.ts`). Настоящая перекрёстная проверка это только для воды и полиэтилена: у алюминия, водорода и метана ⟨Z/A⟩ само вычислено из атомных масс.

**Evidence:** как в FD-09; `test/materials.test.ts`, тест «<Z/A> agrees with the elemental composition».

**Reason:** §2 и §10.1 называют для одних и тех же величин разные источники.

**Confidence:** VERIFIED.

**Author approval:** REQUIRED.

**Impact:** только текст. Такое же неточное описание есть в комментарии теста (`test/materials.test.ts`); тесты здесь не трогаются.

### FD-11

**File:** `src/physics/materials.ts`, шапка, строки 4–10.

**Current text:**

> Each material carries exactly what the Bethe–Bloch formula and the Sternheimer density-effect correction require, with the SAME values NIST PSTAR uses, so that
> agreement with PSTAR tests the *physics implementation* rather than the inputs.
>
> Sources (accessed 2026-06-16):
>  - <Z/A>, density, mean excitation energy I:
>      NIST PSTAR composition pages, https://physics.nist.gov/cgi-bin/Star/compos.pl?ap<matno>

**Proposed text:**

> Each material carries exactly what the Bethe–Bloch formula and the Sternheimer density-effect correction require. I is the value NIST PSTAR uses, so that
> agreement with PSTAR tests the *physics implementation* rather than the inputs.
>
> Sources (accessed 2026-06-16; hydrogen and methane 2026-06-27):
>  - mean excitation energy I, and the density of Al, water and polyethylene:
>      NIST PSTAR composition pages, https://physics.nist.gov/cgi-bin/Star/compos.pl?ap<matno>
>  - density of liquid H₂: PDG, hydrogen liquid (0.07080 g/cm³). NIST entry 001 is the gas.
>  - density of liquid CH₄: source not recorded (unverified).
>  - <Z/A>: Al, H₂, CH₄ calculated from atomic masses below; water and polyethylene equal the PDG table.

**Evidence:** как в FD-09. Строка 121 того же файла уже говорит «liquid H₂ (PDG)».

**Reason:** шапка противоречит строке 121.

**Confidence:** VERIFIED; для метана — UNVERIFIED.

**Author approval:** REQUIRED: файл с физическими константами.

**Impact:** только комментарий. Числовые поля не меняются.

---

## Прочие противоречия, найденные по ходу

### FD-12

**File:** `METHODS.md:285`, `METHODS.ru.md:287`, `README.md:291`, `src/report/generateReport.ts:248` и `:369` (отсюда `report/DOSEFIELD_report.md:38` и `:159`),
`src/ui/main.ts:2343`, `src/ui/i18n/ru.ts:475`, `src/validation/runPhase2.ts:28`.

**Current text:** «DLR-modified ISO 15390 fit to Badhwar–O'Neill»; «parametric fit to Badhwar–O'Neill»; «Matthia et al. 2013 (Badhwar-O'Neill fit)»;
«аппроксимация ISO 15390 в модификации DLR к модели Badhwar–O'Neill».

**Proposed text:** «DLR modification of the ISO 15390 model»; по-русски «модель ISO 15390 в модификации DLR». На сайте: «Matthia et al. 2013 (DLR-modified ISO 15390)» и «Matthia et al. 2013 (ISO 15390 в модификации DLR)».

**Evidence:** Whitman et al. 2019, §3.2: модель DLR основана на модели ISO, а постоянные показателя найдены минимизацией расхождения с потоком углерода ACE/CRIS. О подгонке к
Badhwar–O'Neill там не сказано. В `data/gcr/matthia2013.ts` сама модель названа «DLR modification of the ISO 15390 model».

**Reason:** описание, вероятно, неверно и скрывает связь модели с данными ACE/CRIS.

**Confidence:** PARTIALLY VERIFIED. Статья Matthiä et al. 2013 не открыта ни в этом проходе, ни, судя по записям, раньше.

**Author approval:** REQUIRED. Сначала прочитать §2–3 статьи (doi:10.1016/j.asr.2012.09.022).

**Impact:** только текст. Строки сайта — опубликованный материал: нужны отдельное разрешение, проверка фикстур `test/ui` и `test/i18n` и новый деплой.

### FD-13

**File:** `CITATION.cff`, `abstract`, строки 22–24.

**Current text:**

> Every constant is taken from a cited primary source and no parameter is fitted to any validation target.

**Proposed text:**

> Every constant is taken from a cited source, except two constants of the optional fragmentation mode whose original source is not confirmed, and no parameter is fitted to any validation target.

**Evidence:** `METHODS.md` §10.1, строка о Bradt–Peters: «the source of the r₀, b pair is not confirmed»; коэффициенты потока переписаны из пакета, а не из статьи (там же).

**Reason:** аннотация для цитирования говорит больше, чем METHODS.

**Confidence:** VERIFIED: противоречие между двумя файлами.

**Author approval:** REQUIRED: метаданные цитирования. Архив Zenodo и препринт SSRN это не меняет.

**Impact:** близкие по смыслу фразы есть в `README.md:70`, `index.html:33` и `:300`; заголовок конкурсной работы говорит о константах, «прослеживаемых до первоисточника».
Менять ли их, решает автор.

### FD-14

**File:** `README.md`, строки 35, 50, 217, 642.

**Current text:** «806 tests».

**Proposed text:** «807 tests». В строке 50: «807 tests (vitest; 2 skipped: …)».

**Evidence:** локальный прогон на `c5035b9`, 23 декабря 2026: 48 файлов, 805 пройдено, 2 пропущено, всего 807. CI: тоже 807.

**Reason:** число устарело.

**Confidence:** VERIFIED.

**Author approval:** REQUIRED: публичный текст.

**Impact:** в CI первый шаг пропускает 12 тестов, а не 2, потому что клон неполный. Тесты, которым нужна история, затем идут отдельным шагом с полной историей: 437 пройдено, 2 пропущено.

### FD-15

**File:** `AUTHOR_DECISIONS_REQUIRED.md`, таблица и новый раздел.

**Current text:** вопроса о A2–A5 в файле нет. Он есть только в `A1_FINAL_CLOSURE_REPORT.md`, раздел 8, пункт 2.

**Proposed text:** строка таблицы:

> | 10 | Do A2–A5 go in together with A1? | yes / no for each; they share this branch and were not independently reviewed | yes |

**Evidence:** `A1_FINAL_CLOSURE_REPORT.md`, раздел 8; `git diff main...HEAD` содержит `applicability.ts`, уведомление на сайте и METHODS §13, пункт 12.

**Reason:** ветка одна: слияние A1 внесёт и A2–A5, а главный список решений об этом молчит.

**Confidence:** VERIFIED.

**Author approval:** REQUIRED.

**Impact:** только список вопросов. Ответ не предлагается.

### FD-16

**File:** `AI_USAGE_LOG.md`, после записи 0.12, строка 268.

**Current text:** записи о проверке Vault и об этом проходе нет.

**Proposed text:**

> ### 0.13 Дополнение — проверка базы знаний и подготовка к решению автора (23.12.2026, ветка `research/overnight-audit-improvements`)
>
> Создание самой базы знаний записано в 0.12. Здесь — то, что было после.
>
> **1. Что сделал инструмент** (Claude, Claude Code).
> - Интеграционная проверка базы: сверил заметки с кодом, файлами результатов и документами; нашёл семь неточностей и исправил их только в заметках
>   (коммит `99644d7`), затем поправил строку о состоянии ветки (`c5035b9`).
> - Нашёл устаревшее утверждение, что для Z ≥ 9 сравнения с измерениями нет: сравнение с ACE/CRIS сделано 22.12.2026 (запись 0.7). Прочитал §3.2 Whitman et al. 2019
>   и отметил, что оно не вполне независимо.
> - Нашёл собственную ошибку: в заметке стояло 205 дней данных CRIS, на деле 194.
> - Сверил плотность жидкого водорода со страницами NIST и PDG: 0,0708 г/см³ есть в PDG, а запись NIST относится к газу. Источник плотности жидкого метана не найден.
> - Подготовил `research/overnight/FINALIZATION_DOCUMENTATION_PROPOSALS.md` и `FINALIZATION_REPORT.md`. Предложения не применял.
>
> **2. Автоматические проверки.** CI на `99644d7` и `c5035b9`: успешно. Локально: 805 тестов пройдено, 2 пропущено. Отношения ACE/CRIS пересчитаны из файлов NASA
> другим скриптом, с пакетом CosRayModifiedISO 1.2.12. Заметки базы знаний CI не проверяет.
>
> **3. Что сделал человек.** Поставил задачи; разрешил отправить оба коммита на GitHub; разрешил доступ к сайтам NIST и PDG.
> [АВТОР ПОДТВЕРЖДАЕТ ИЛИ ДОПОЛНЯЕТ: что ты прочитал и проверил сам]
>
> **4. Независимая экспертная проверка.** Не проводилась. Проверки пунктов 1 и 2 сделал тот же инструмент, который писал тексты, поэтому независимым аудитом их называть нельзя.
>
> **5. Не подтверждено.** Источник плотности жидкого метана; способ калибровки модели DLR по самой статье Matthiä et al. 2013; первоисточник r₀ и b; сверка чисел из
> литературы человеком (`AUTHOR_DECISIONS_REQUIRED.md`, пункт 7).
>
> **6. Рецензия на конкурс.** По просьбе автора инструмент написал проект рецензии на работу по образцу другой рецензии. Файл в репозиторий не внесён.
> [АВТОР ПОДТВЕРЖДАЕТ: что рецензент прочитал, изменил и подписал]

**Evidence:** `git log`; GitHub Actions, запуски 51283890761 и 51284109113; переписка этой сессии (в репозитории её нет).

**Reason:** `CLAUDE.md`, раздел «Коммиты»: работа ИИ за сессию записывается в журнал.

**Confidence:** VERIFIED — пункты 1, 2, 4, 5. Пункты 3 и 6 опираются на переписку, автор должен их подтвердить.

**Author approval:** REQUIRED. Поля в квадратных скобках заполняет только автор. Включать ли пункт 6, решает автор; ассистент советует включить.

**Impact:** `AI_USAGE_LOG.md` в этом проходе не изменён.
