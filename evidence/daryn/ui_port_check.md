# Перенос бета-редизайна: проверка эквивалентности

Что сделано: исходники сайта (`index.html`, `methods.html`, `src/ui/theme.ts`, `src/ui/styles.css`,
`src/ui/main.ts`) восстановлены по собранной бете так, что сборка репозитория совпадает со сборкой
беты. База переноса — `33e3277` (`src/ui/**` в `HEAD` до переноса с ней совпадает). Воркер,
`selfChecks.ts`, `spectrum.ts`, физика и данные не менялись.

## Метод

Исходников беты нет, есть только собранный сайт (`beta/index.html`, `beta/methods.html`,
`beta/assets/*`). Поэтому сравниваются **сборки**:

1. Сборка репозитория с тем же относительным `base`, с которым собрана бета:

   ```bash
   npx vite build --base ./ --outDir /tmp/claude-0/s/508183519164/scratchpad/port-build --emptyOutDir
   ```

2. Каждый JS-чанк обеих сборок форматируется тем же `esbuild` из `node_modules`, затем
   нормализуется `norm.py` (мангленные идентификаторы длиной 1–2 символа → `_`, имена файлов с
   хешем → без хеша) и сравнивается `diff`:

   ```bash
   node_modules/.bin/esbuild <чанк>.js --log-level=error > X.js
   python3 norm.py X.js > X.norm.js
   diff port.X.norm.js beta.X.norm.js | grep -c '^[<>]'
   ```

3. Для `methods-*.js` дополнительно: во встроенном METHODS.md беты строки кончаются CRLF (бета
   собиралась на Windows), в `esbuild`-форматировании это `\r` перед переводом строки внутри
   шаблонной строки. Перед нормализацией `\r` + перевод строки заменяется на перевод строки
   (`s.replace("\\r\n", "\n")`), больше ничего не трогается.

4. CSS: минифицированный файл сборки сравнивается с `beta/assets/theme-BXvNbvHa.css` побайтно (`cmp`).

5. `index.html`, `methods.html`: в обеих сборках имена `-<8 символов хеша>.js|css` убираются
   (`sed -E 's/-[A-Za-z0-9_-]{8}\.(js|css)/.\1/g'`), затем `diff`.

Все шаги собраны в скрипт `/tmp/claude-0/s/508183519164/scratchpad/uiport/cmp.sh <каталог сборки>`.

## Результат

| файл | сравнение | различающихся строк |
|---|---|---|
| `main-*.js` | esbuild-формат + norm.py | **0** |
| `theme-*.js` | esbuild-формат + norm.py | **0** (файл побайтно равен: то же имя `theme-DyMi1FQ3.js`, SHA-256 `768d33a553d99d96…`) |
| `dose.worker-*.js` | esbuild-формат + norm.py | **0** (побайтно равен: `dose.worker-DPXr5o0d.js`, SHA-256 `cfbb313ff6a30324…`) |
| `methods-*.js` | esbuild-формат + norm.py, CRLF во встроенном Markdown → LF | **0** (без замены CRLF — 2092 строки, все внутри встроенного METHODS.md: ожидаемо) |
| `theme-*.css` | побайтно (`cmp`) | **равен**: то же имя `theme-BXvNbvHa.css`, 27 586 байт, SHA-256 `d5678a918fe3c25d…` |
| `index.html` | после удаления хешей из имён | **0** |
| `methods.html` | после удаления хешей из имён | **0** |

Единственное, что не совпадает побайтно, — **имена мангленных идентификаторов** в `main-*.js`
(без нормализации 280 строк отличаются только ими, поэтому и хеш в имени файла другой:
`main-CL7JQ1lR.js` против `main-DkPFeYoo.js`). Причина: `esbuild` при минификации выбирает
короткие имена по частоте символов в исходном тексте модуля, куда входят и имена объявленных
локальных переменных. Имена локальных переменных нового кода беты (подписи кривых, подсказка) из
минифицированного файла восстановить нельзя. Проверено опытом: переименование одной локальной
переменной (`overflow`) меняет хеш `main-*.js` (`CL7JQ1lR` → `DYWv5eju`), а нормализованный
`diff` остаётся 0. Для `theme.js` старые имена совпали с бетой, и файл равен побайтно.

`npm run build` (с `base: '/DOSEFIELD/'` из `vite.config.ts`) отличается от сборки беты только
URL воркера (`/DOSEFIELD/assets/…` против `./assets/…`), как и описано в `beta_diff.md`.
В коммите переноса (`9c0b24d`) `vite.config.ts` не менялся. Позже, отдельным коммитом `e4b1581`,
в нём исправлен `base` для `vite preview`. К переносу это не относится, на вывод `vite build` не
влияет.

## Что изменено в исходниках

- `index.html` (11 строк), `methods.html` (3): `theme-color` `#f4f5f7`, шрифты Google (IBM Plex Sans
  400–700 + курсив, Source Serif 4; IBM Plex Sans Condensed убран), подпись кнопки темы «Dark»;
  в `index.html` ещё ссылка «Skip to the calculator», `id="deck" tabindex="-1"` у `<main>`,
  `translate="no"` у названия, `for=` у четырёх `<label>`, класс `spectrum-shielded`.
- `src/ui/theme.ts`: светлая тема по умолчанию (голый `:root`), тёмная — `data-theme="dark"`,
  ключ `dosefield.theme.v3`, `theme-color` `#f4f5f7` / `#0f1115`, новые подписи и `title` кнопки,
  `aria-pressed` = «включена тёмная». Комментарий в начале файла переписан под новое поведение.
- `src/ui/styles.css`: переписан по CSS беты (читаемый формат, комментарии-заголовки разделов:
  токены светлой и тёмной темы, раскладка, элементы управления, графики, счётчик рисунков,
  подсказка, доступность и `prefers-reduced-motion`, адаптивность). Имена токенов не менялись;
  все 18 токенов, которые читает `main.ts`, определены в `:root`.
- `src/ui/main.ts`: только отрисовка (см. ниже). `git diff 33e3277 -- src/ui/main.ts` удаляет
  11 строк, и все они — стиль: 8 строк `ctx.font` (`11px/13px IBM Plex Mono`, `bold 11px/12px`),
  поля Fig. 1 `{l:56, r:16, t:14, b:36}`, толщина линий `2.6 : 1.5` и прозрачность `0.62`.
  Остальные 1424 строки старого файла перенесены в новый без изменений (139 строк добавлено).

## Расчётные вызовы и форматирование чисел: старый и новый `main.ts`

`main.ts` не вызывает `computeValidationSummary`, `computeShieldedDose`, `computeFragmentedDose`,
`computeMultiLayerDose` и `doseRelUncertainty` напрямую. Их вызывает воркер
(`src/ui/dose.worker.ts`, строки 23, 56, 107, 112, 134), который не менялся, и его сборка побайтно
равна сборке беты и базы. В `main.ts` эти функции присутствуют через сообщения воркеру
(`postMessage`), принятую от воркера полуширину неопределённости `bandRel` и значения кривых
(`interp`, `readout`). Ниже перечислены все такие строки старого `main.ts` и все строки с
`toFixed`/`toPrecision`/`toLocaleString`, шаблонами `${…}`, `String(…)`, `Math.round`, `padEnd`
(комментарии не считаются). Соответствие строк найдено выравниванием файлов (`difflib`).
«Эквивалентно: да» значит, что строка нового файла совпадает со строкой старого символ в символ.
`toPrecision` и `toLocaleString` в файле не встречаются ни до, ни после переноса.

Получено строк: 145, неэквивалентных: **0**. Функция `layers()`, которая собирает слои для
сообщений `organs`, `multiLayer` и `shieldedSpectrum` (строки 256–259), тоже не изменилась и стоит
на тех же номерах строк.

| № | категория | выражение | строка в `33e3277` | строка в новом | эквивалентно |
|---|---|---|---|---|---|
| 1 | неопределённость | `` let bandRel = 0; `` | 109 | 109 | да |
| 2 | шаблон | `` const curveKey = (): string => `${state.W}:${state.mode}`; `` | 113 | 113 | да |
| 3 | значение кривой | `` function interp(pts: CurvePoint[], t: number): CurvePoint { `` | 146 | 146 | да |
| 4 | сообщение воркеру | `` worker.postMessage({ type: 'curves', W: state.W, mode: state.mode }); `` | 166 | 166 | да |
| 5 | сообщение воркеру | `` curveTimer = window.setTimeout(() => worker.postMessage({ type: 'curves', W: state.W, mode: state.mode }), 140); `` | 179 | 179 | да |
| 6 | сообщение воркеру | `` specTimer = window.setTimeout(() => worker.postMessage({ type: 'spectrum', W: state.W }), 140); `` | 185 | 185 | да |
| 7 | шаблон | `` return `${state.W}:${state.mode}:${layers().map((l) => `${l.material}@${l.thickness}`).join('+')}`; `` | 190 | 190 | да |
| 8 | сообщение воркеру | `` () => worker.postMessage({ type: 'shieldedSpectrum', layers: layers(), W: state.W, mode: state.mode, key }), `` | 198 | 198 | да |
| 9 | сообщение воркеру | `` worker.postMessage({ type: 'selfcheck', W: state.W }); `` | 207 | 207 | да |
| 10 | неопределённость | `` if (typeof msg.bandRel === 'number') bandRel = msg.bandRel; `` | 214 | 214 | да |
| 11 | шаблон | `` curveCache.set(`${msg.W}:${msg.mode}`, msg.series); `` | 215 | 215 | да |
| 12 | значение кривой | `` function readout(): { H: number; D: number; Q: number } { `` | 262 | 262 | да |
| 13 | значение кривой | `` const c = interp(curves[state.material]!, state.thickness); `` | 265 | 265 | да |
| 14 | сообщение воркеру | `` () => worker.postMessage({ type: 'organs', layers: layers(), W: state.W, mode: state.mode, key }), `` | 276 | 276 | да |
| 15 | формат числа | `` $('totalArealVal').textContent = (state.thickness + (state.singleLayer ? 0 : state.layer2.thickness)).toFixed(1); `` | 284 | 284 | да |
| 16 | сообщение воркеру | `` () => worker.postMessage({ type: 'multiLayer', layers: layers(), W: state.W, mode: state.mode }), `` | 289 | 289 | да |
| 17 | шаблон | `` parts.push(`<path class="g-beam" d="M4 ${y} H44" fill="none" />`); `` | 329 | 329 | да |
| 18 | шаблон | `` parts.push(`<path class="g-beam" d="M40 ${y - 3} L45 ${y} L40 ${y + 3}" fill="none" />`); `` | 330 | 330 | да |
| 19 | формат числа | `` `<rect class="g-slab" x="${x.toFixed(1)}" y="${yTop}" width="${w.toFixed(1)}" height="${GEOM.hSlab}" ` + `` | 341 | 341 | да |
| 20 | шаблон | `` `fill="${c}" fill-opacity="0.22" stroke="${c}" />`, `` | 342 | 342 | да |
| 21 | формат числа | `` if (w > 26) parts.push(`<text class="g-mat" x="${(x + w / 2).toFixed(1)}" y="${GEOM.yMid + 3}" text-anchor="middle">$… `` | 344 | 344 | да |
| 22 | формат числа | `` const label = stack.map((l) => `${MAT_SYMBOL[l.mat]} ${l.t.toFixed(1)}`).join(' + '); `` | 348 | 348 | да |
| 23 | шаблон | `` parts.push(`<text class="g-label" x="${GEOM.x0}" y="72">${esc(label)} g/cm²</text>`); `` | 349 | 349 | да |
| 24 | шаблон | `` parts.push(`<path class="g-gap" d="M${Math.max(x, GEOM.x0) + 4} ${GEOM.yMid} H${GEOM.xTarget - 9}" fill="none" />`); `` | 352 | 352 | да |
| 25 | шаблон | `` parts.push(`<circle class="g-target" cx="${GEOM.xTarget}" cy="${GEOM.yMid}" r="5" />`); `` | 353 | 353 | да |
| 26 | шаблон | `` parts.push(`<text class="g-label" x="${GEOM.xTarget}" y="72" text-anchor="middle">TARGET</text>`); `` | 354 | 354 | да |
| 27 | значение кривой | `` const cur = readout(); `` | 361 | 361 | да |
| 28 | формат числа | `` setReading('rateValue', cur.H.toFixed(2)); `` | 363 | 363 | да |
| 29 | формат числа | `` setReading('absVal', cur.D.toFixed(3)); `` | 364 | 364 | да |
| 30 | формат числа | `` setReading('qVal', cur.Q.toFixed(2)); `` | 365 | 365 | да |
| 31 | неопределённость | `` bandRel > 0 `` | 370 | 370 | да |
| 32 | неопределённость | `` ? `± ${(cur.H * bandRel).toFixed(2)} mSv/day input uncertainty (±${(bandRel * 100).toFixed(1)}% — GCR flux ⊕ stopping… `` | 371 | 371 | да |
| 33 | формат числа | `` setReading('totalVal', totalSv.toFixed(2)); `` | 375 | 375 | да |
| 34 | формат числа | `` $('careerPct').textContent = pct.toFixed(0) + '%'; `` | 379 | 379 | да |
| 35 | формат числа | `` note.textContent = `Exceeds NASA career limit by ${(pct - 100).toFixed(0)}% (${totalMsv.toFixed(0)} mSv)`; `` | 389 | 389 | да |
| 36 | формат числа | `` note.textContent = `${totalMsv.toFixed(0)} mSv of 600 mSv over ${state.duration} d`; `` | 392 | 392 | да |
| 37 | значение кривой | `` const cur = readout().H * state.duration; `` | 419 | 419 | да |
| 38 | значение кривой | `` const H2 = interp(curves[state.material]!, t2).H; `` | 427 | 427 | да |
| 39 | формат числа | `` label: `Areal density +20% (${state.thickness.toFixed(1)} → ${t2.toFixed(1)} g/cm²)`, `` | 429 | 429 | да |
| 40 | значение кривой | `` const Hb = interp(curves[bestKey]!, state.thickness).H; `` | 437 | 437 | да |
| 41 | формат числа | `` label: `Material → hydrogen @ ${state.thickness.toFixed(1)} g/cm²`, `` | 439 | 439 | да |
| 42 | формат числа | `` const fmt = (p: number): string => `${p >= 0 ? '+' : ''}${p.toFixed(1)}%`; `` | 464 | 464 | да |
| 43 | шаблон | `` return `<div class="organ-row"><div class="organ-head"><span class="o-name">${r.label}</span><span class="o-nums">—</… `` | 469 | 469 | да |
| 44 | шаблон | `` <div class="organ-head"><span class="o-name">${r.label}</span><span class="o-nums">${fmt(r.pct)} mission total</span>… `` | 474 | 474 | да |
| 45 | формат числа | `` <div class="organ-bar"><div class="organ-fill" data-band="${band}" style="width:${w.toFixed(1)}%"></div></div> `` | 475 | 475 | да |
| 46 | шаблон | `` <div class="organ-limit">${r.note}</div> `` | 476 | 476 | да |
| 47 | формат числа | `` const f = (x: number, n = 2): string => x.toFixed(n); `` | 500 | 500 | да |
| 48 | шаблон | `` <span class="o-name">${o.name} · ${o.depth} g/cm² depth</span> `` | 510 | 510 | да |
| 49 | формат числа | `` <span class="o-nums">${f(d.H)} mSv/d · mission ${totalMsv.toFixed(0)} mSv</span> `` | 511 | 511 | да |
| 50 | формат числа | `` <div class="organ-bar"><div class="organ-fill" data-band="${band}" style="width:${Math.min(100, pct).toFixed(1)}%"></… `` | 513 | 513 | да |
| 51 | формат числа | `` <div class="organ-limit">worst 30 d: ${f(d30, 1)} mGy vs ${o.limit30d} mGy-Eq NASA 30-day limit · ${pct.toFixed(1)}%<… `` | 514 | 514 | да |
| 52 | округление/строка | `` ctx.fillText(`DOSEFIELD — izbanovj3-prog.github.io/DOSEFIELD · generated ${new Date().toISOString().slice(0, 10)}`, 1… `` | 536 | 542 | да |
| 53 | формат числа | `` ? `${MAT_LABEL[state.material]} ${state.thickness.toFixed(1)} g/cm²` `` | 542 | 548 | да |
| 54 | формат числа | `` : `${MAT_LABEL[state.material]} ${state.thickness.toFixed(1)} + ${MAT_LABEL[state.layer2.material]} ${state.layer2.th… `` | 543 | 549 | да |
| 55 | шаблон | `` return `${chartTitle} — ${PRESET_LABEL[state.preset] ?? state.preset} preset · ${mats} · W = ${state.W} (Matthiä 2013… `` | 545 | 551 | да |
| 56 | формат числа | `` ctx.fillText(Number.isFinite(r.pct) ? `${r.pct >= 0 ? '+' : ''}${r.pct.toFixed(1)}% mission total` : '—', cssW - 16, … `` | 568 | 574 | да |
| 57 | шаблон | `` renderSpectrumChart(off, EXPORT_W, EXPORT_DPR, `Dose-rate contribution per decade of INCIDENT ion energy (GCR before … `` | 600 | 606 | да |
| 58 | округление/строка | `` a.download = `dosefield_${kind}_${PRESET_CODE[state.preset] ?? 'custom'}_${new Date().toISOString().slice(0, 10)}.png`; `` | 621 | 627 | да |
| 59 | формат числа | `` ctx.textAlign = 'right'; ctx.fillText(h.toFixed(1), pad.l - 8, y + 4); `` | 667 | 673 | да |
| 60 | округление/строка | `` ctx.textAlign = 'center'; ctx.fillText(String(t), x, cssH - pad.b + 18); `` | 673 | 679 | да |
| 61 | неопределённость | `` if (bandRel > 0) { `` | 682 | 689 | да |
| 62 | неопределённость | `` pts.forEach((p, i) => { const x = xOf(p.t); const y = yOf(Math.min(p.H * (1 + bandRel), hMax)); i ? ctx.lineTo(x, y) … `` | 686 | 693 | да |
| 63 | неопределённость | `` ctx.lineTo(xOf(p.t), yOf(p.H * (1 - bandRel))); `` | 689 | 696 | да |
| 64 | значение кривой | `` const rd = readout(); `` | 709 | 740 | да |
| 65 | значение кривой | `` const rate = readout().H; // mSv/day (constant) `` | 745 | 870 | да |
| 66 | формат числа | `` ctx.fillStyle = PAL.dim; ctx.textAlign = 'right'; ctx.fillText(v.toFixed(2), pad.l - 8, y + 4); `` | 761 | 886 | да |
| 67 | округление/строка | `` ctx.fillStyle = PAL.dim; ctx.textAlign = 'center'; ctx.fillText(String(Math.round(d)), xOf(d), cssH - pad.b + 18); `` | 765 | 890 | да |
| 68 | округление/строка | `` ctx.fillText(`Limit reached on day ${Math.round(crossDay)}`, x, pad.t + plotH - 8); `` | 797 | 923 | да |
| 69 | формат числа | `` if (T >= 1000) return `${(T / 1000).toFixed(T >= 10000 ? 0 : 1)}k`; `` | 815 | 941 | да |
| 70 | округление/строка | `` return String(Math.round(T)); `` | 816 | 942 | да |
| 71 | формат числа | `` ? `∫ over this axis = ${shieldedSpec.integral.toFixed(3)} mSv/day — the shielded dose rate of this configuration` `` | 840 | 966 | да |
| 72 | округление/строка | `` const xExpLo = Math.round(Math.log10(axis.lo)); `` | 867 | 993 | да |
| 73 | округление/строка | `` const xExpHi = Math.round(Math.log10(axis.hi)); `` | 868 | 994 | да |
| 74 | шаблон | `` ctx.fillText(`1e${ex}`, pad.l - 8, y + 4); `` | 888 | 1014 | да |
| 75 | шаблон | `` ctx.fillText(`peak contribution: ${fmtEnergy(data.peakT)} MeV/n`, px + (px > pad.l + plotW * 0.7 ? -6 : 6), pad.t + 12); `` | 935 | 1062 | да |
| 76 | шаблон | `` lamp.title = `Automated self-checks: ${nPass}/${selfChecks.length} pass — see Validation Suite`; `` | 947 | 1074 | да |
| 77 | шаблон | `` $('selfSummary').textContent = `${nPass}/${selfChecks.length} pass`; `` | 948 | 1075 | да |
| 78 | шаблон | `` `<div class="val-row ${c.pass ? 'pass' : 'fail'}"><span class="vr-icon">${c.pass ? 'OK' : 'FAIL'}</span>` + `` | 953 | 1080 | да |
| 79 | шаблон | `` `<span>${c.name}</span><span class="vr-detail">${c.detail}</span></div>`, `` | 954 | 1081 | да |
| 80 | формат числа | `` const f = (x: number, n = 2): string => x.toFixed(n); `` | 965 | 1092 | да |
| 81 | шаблон | `` `<div class="val-row ${ok ? 'pass' : 'fail'}"><span class="vr-icon">${ok ? 'OK' : 'FAIL'}</span>` + `` | 967 | 1094 | да |
| 82 | шаблон | `` `<span>${label}</span><span class="vr-detail">${detail}</span></div>`; `` | 968 | 1095 | да |
| 83 | шаблон | `` `<tr><td class="rt-q">${q}</td><td>${model}</td><td class="rt-meas">${meas}</td><td class="rt-ratio">${ratio}×</td></… `` | 971 | 1098 | да |
| 84 | шаблон | `` `max err ≥10 MeV ${f(d.nist.maxSolidPct)}% · all energies ${f(d.nist.maxAllPct)}%`, `` | 976 | 1103 | да |
| 85 | шаблон | `` `hydrogen beats aluminium by up to ${f(d.trend.maxBestBenefitPct, 1)}%`, `` | 981 | 1108 | да |
| 86 | формат числа | `` <div class="rad-note">W = ${d.cruiseW.toFixed(2)} (Oulu NM, SEP days excluded), behind ${d.cruiseShield} g/cm² Al-equ… `` | 985 | 1112 | да |
| 87 | шаблон | `` <div class="rad-note">φ ≈ ${d.phiLo}–${d.phiHi} MV (Guo et al. 2015a, context only)</div> `` | 986 | 1113 | да |
| 88 | шаблон | `` ${radRow('absorbed dose [mGy/d]', f(r.model.D, 3), `${f(r.measured.D, 3)} ± ${d.radSigma.D}`, f(r.ratioD))} `` | 994 | 1121 | да |
| 89 | шаблон | `` <tr class="rt-annot"><td colspan="4">${f(r.ratioD)}× is a declared scope limit, not a defect: secondary charged parti… `` | 995 | 1122 | да |
| 90 | шаблон | `` ${radRow('dose-equivalent [mSv/d]', f(r.model.H), `${f(r.measured.H)} ± ${d.radSigma.H}`, f(r.ratioH))} `` | 996 | 1123 | да |
| 91 | шаблон | `` ${radRow('mean quality ⟨Q⟩', f(r.model.Q), `${f(r.measured.Q)} ± ${d.radSigma.Q}`, f(r.ratioQ))} `` | 997 | 1124 | да |
| 92 | шаблон | `` <span class="lim-warn">no transport of secondary charged particles, target fragments or neutrons made in the shield</… `` | 1003 | 1130 | да |
| 93 | значение кривой | `` const defH = interp(series.aluminum!, 10).H; // dose-equivalent [mSv/day] at the default 10 g/cm² `` | 1012 | 1139 | да |
| 94 | округление/строка | `` const months = Math.round(days / 30.44); `` | 1015 | 1142 | да |
| 95 | формат числа | `` ? `A ${months}-month Mars round trip delivers <span class="hero-x">~${sv.toFixed(2)} Sv</span> of cosmic radiation — … `` | 1019 | 1146 | да |
| 96 | формат числа | `` : `A ${months}-month Mars round trip delivers <span class="hero-x">~${sv.toFixed(2)} Sv</span> of cosmic radiation — … `` | 1020 | 1147 | да |
| 97 | формат числа | `` $('heroNist').textContent = `${d.nist.maxSolidPct.toFixed(2)}%`; `` | 1026 | 1153 | да |
| 98 | формат числа | `` $('vsNist').innerHTML = `<span class="vs-ok">${d.nist.maxSolidPct.toFixed(2)}%</span> max error`; `` | 1027 | 1154 | да |
| 99 | формат числа | `` $('vsRad').innerHTML = `${r.model.H.toFixed(2)} vs ${r.measured.H.toFixed(2)} mSv/day · <span class="vs-ok">${r.ratio… `` | 1029 | 1156 | да |
| 100 | округление/строка | `` x.setAttribute('aria-pressed', String(on)); `` | 1054 | 1181 | да |
| 101 | шаблон | `` el.style.setProperty('--fill', `${pct}%`); `` | 1061 | 1188 | да |
| 102 | округление/строка | `` $<HTMLInputElement>('duration').value = String(state.duration); `` | 1073 | 1200 | да |
| 103 | округление/строка | `` $('durationVal').textContent = String(state.duration); `` | 1074 | 1201 | да |
| 104 | округление/строка | `` $<HTMLInputElement>('thickness').value = String(state.thickness); `` | 1075 | 1202 | да |
| 105 | формат числа | `` $('thicknessVal').textContent = state.thickness.toFixed(1); `` | 1076 | 1203 | да |
| 106 | округление/строка | `` $<HTMLInputElement>('thickness2').value = String(state.layer2.thickness); `` | 1077 | 1204 | да |
| 107 | формат числа | `` $('thickness2Val').textContent = state.layer2.thickness.toFixed(1); `` | 1078 | 1205 | да |
| 108 | округление/строка | `` $<HTMLInputElement>('wSlider').value = String(state.W); `` | 1079 | 1206 | да |
| 109 | округление/строка | `` $('wVal').textContent = String(state.W); `` | 1080 | 1207 | да |
| 110 | формат числа | `` $('totalArealVal').textContent = (state.thickness + (state.singleLayer ? 0 : state.layer2.thickness)).toFixed(1); `` | 1088 | 1215 | да |
| 111 | округление/строка | `` q.set('den1', String(state.thickness)); `` | 1144 | 1271 | да |
| 112 | округление/строка | `` q.set('den2', String(state.layer2.thickness)); `` | 1148 | 1275 | да |
| 113 | округление/строка | `` q.set('w', String(state.W)); `` | 1150 | 1277 | да |
| 114 | округление/строка | `` q.set('days', String(state.duration)); `` | 1152 | 1279 | да |
| 115 | округление/строка | `` return q.toString(); `` | 1153 | 1280 | да |
| 116 | шаблон | `` const url = `${location.pathname}?${buildQuery()}`; `` | 1158 | 1285 | да |
| 117 | округление/строка | `` const snapDen = (v: number): number => Math.min(40, Math.max(0, Math.round(v * 2) / 2)); `` | 1164 | 1291 | да |
| 118 | округление/строка | `` if (Number.isFinite(days)) state.duration = Math.min(1000, Math.max(10, Math.round(days / 10) * 10)); `` | 1195 | 1322 | да |
| 119 | формат числа | `` $('thickness2Val').textContent = state.layer2.thickness.toFixed(1); `` | 1234 | 1361 | да |
| 120 | округление/строка | `` $('wVal').textContent = String(state.W); `` | 1241 | 1368 | да |
| 121 | формат числа | `` $('thicknessVal').textContent = state.thickness.toFixed(1); `` | 1257 | 1384 | да |
| 122 | округление/строка | `` $('durationVal').textContent = String(state.duration); `` | 1264 | 1391 | да |
| 123 | значение кривой | `` const cur = readout(); `` | 1305 | 1432 | да |
| 124 | округление/строка | `` L.push(`Generated: ${new Date().toISOString().slice(0, 10)}`); `` | 1310 | 1437 | да |
| 125 | шаблон | `` L.push(`Mission preset:   ${PRESET_LABEL[state.preset] ?? state.preset} (illustrative config, not spacecraft specs)`); `` | 1312 | 1439 | да |
| 126 | формат числа | `` L.push(`Shield layer 1:   ${MAT_LABEL[state.material]} - ${state.thickness.toFixed(1)} g/cm2`); `` | 1313 | 1440 | да |
| 127 | формат числа | `` if (!state.singleLayer) L.push(`Shield layer 2:   ${MAT_LABEL[state.layer2.material]} - ${state.layer2.thickness.toFi… `` | 1314 | 1441 | да |
| 128 | формат числа | `` L.push(`Total density:    ${(state.thickness + (state.singleLayer ? 0 : state.layer2.thickness)).toFixed(1)} g/cm2`); `` | 1315 | 1442 | да |
| 129 | шаблон | `` L.push(`Solar modulation: W = ${state.W} (Matthia 2013; 0 = solar min / worst GCR, 130 = solar max)`); `` | 1316 | 1443 | да |
| 130 | шаблон | `` L.push(`Nuclear model:    ${state.mode === 'fragmentation' ? 'Primaries + simplified fragmentation (Bradt-Peters)' : … `` | 1317 | 1444 | да |
| 131 | шаблон | `` L.push(`Duration:         ${state.duration} days`); `` | 1318 | 1445 | да |
| 132 | формат числа | `` L.push(`Daily rate:       ${cur.H.toFixed(2)} mSv/day dose-equivalent`); `` | 1321 | 1448 | да |
| 133 | формат числа | `` L.push(`Mission total:    ${(totalMsv / 1000).toFixed(2)} Sv (${totalMsv.toFixed(0)} mSv)`); `` | 1322 | 1449 | да |
| 134 | формат числа | `` L.push(`Absorbed dose:    ${cur.D.toFixed(3)} mGy/day`); `` | 1323 | 1450 | да |
| 135 | формат числа | `` L.push(`Mean quality <Q>: ${cur.Q.toFixed(2)}`); `` | 1324 | 1451 | да |
| 136 | формат числа | `` L.push(`NASA career limit (600 mSv effective): ${((totalMsv / NASA_CAREER_LIMIT_MSV) * 100).toFixed(0)}%`); `` | 1325 | 1452 | да |
| 137 | формат числа | `` L.push(`${(o.name + ' (' + o.depth + ' g/cm2):').padEnd(34)}${d.H.toFixed(2)} mSv/day - mission ${(d.H * state.durati… `` | 1333 | 1460 | да |
| 138 | формат числа | `` L.push(`${''.padEnd(34)}worst 30 d ${d30.toFixed(1)} mGy vs ${o.limit30d} mGy-Eq NASA 30-day limit (${((d30 / o.limit… `` | 1334 | 1461 | да |
| 139 | формат числа | `` L.push(`Validation:       NIST PSTAR max err ${lastVal.nist.maxSolidPct.toFixed(2)}% (>=10 MeV); MSL/RAD H ratio ${la… `` | 1348 | 1475 | да |
| 140 | округление/строка | `` a.download = `dosefield_report_${PRESET_CODE[state.preset] ?? 'custom'}_${new Date().toISOString().slice(0, 10)}.txt`; `` | 1362 | 1489 | да |
| 141 | сообщение воркеру | `` worker.postMessage({ type: 'validate' }); `` | 1378 | 1505 | да |
| 142 | округление/строка | `` btn.setAttribute('aria-pressed', String(showIons)); `` | 1397 | 1524 | да |
| 143 | сообщение воркеру | `` if (!state.singleLayer) worker.postMessage({ type: 'multiLayer', layers: layers(), W: state.W, mode: state.mode }); `` | 1428 | 1556 | да |
| 144 | сообщение воркеру | `` worker.postMessage({ type: 'validate' }); // populate the validation panel on load `` | 1432 | 1560 | да |
| 145 | сообщение воркеру | `` if (curveKey() !== `${W_MIN}:primaries`) worker.postMessage({ type: 'curves', W: W_MIN, mode: 'primaries' }); `` | 1434 | 1562 | да |


## Добавлено: только отображение

Новые выражения в `main.ts`. Ни одно не вызывает расчётных функций и не посылает сообщений
воркеру. Все читают уже посчитанную кривую `curves`, ту же, что рисуется.

| строка в новом `main.ts` | выражение | что делает |
|---|---|---|
| 527–529 | `` const CURVE_LABEL: Record<MaterialKey, string> = { aluminum: 'Aluminium', … } `` | отображаемые имена материалов для подписей и подсказки |
| 531 | `` const AXIS_LABEL_FONT = '600 13px "IBM Plex Sans", system-ui, sans-serif' `` | шрифт подписей осей (Fig. 1–4) |
| 681, 892, 1025 | `` ctx.font = AXIS_LABEL_FONT `` | шрифт подписей осей перед их выводом |
| 717–724 | `` labels = (['aluminum', …] as const).map((m) => { …; const last = pts[pts.length - 1]!; return { m, y: yOf(last.H) }; }).sort(…) `` | ордината последней точки каждой кривой → место прямой подписи справа |
| 724 | `` labels[i]!.y = Math.max(labels[i]!.y, labels[i - 1]!.y + 15) `` | раздвижка подписей (шаг ≥ 15 px) |
| 725–726 | `` const overflow = labels[labels.length - 1]!.y - (pad.t + plotH); if (overflow > 0) … lab.y -= overflow `` | сдвиг блока подписей вверх, если он вышел за поле графика |
| 734 | `` ctx.fillText(CURVE_LABEL[lab.m], x + 14, lab.y + 4) `` | вывод подписи кривой (текст без чисел) |
| 755 | `` doseHoverGeom = { padL: pad.l, plotW, tMax } `` | геометрия поля графика для перевода координаты курсора в г/см² |
| 757 | `` const hx = xOf(doseHoverT) `` | абсцисса перекрестия |
| 762 | `` curves[m]!.find((q) => Math.abs(q.t - doseHoverT!) < 1e-9) `` | точка каждой кривой в выбранном узле сетки (без интерполяции) |
| 800 | `` const t = ((px - doseHoverGeom.padL) / doseHoverGeom.plotW) * doseHoverGeom.tMax `` | толщина под курсором (только для выбора узла) |
| 807–808 | `` let node = pts[0]!; for (const p of pts) if (Math.abs(p.t - t) < Math.abs(node.t - t)) node = p `` | ближайший к курсору узел уже посчитанной кривой |
| 813–815 | `` MATERIAL_KEYS.map((m) => ({ m, p: curves![m]!.find(…) })).filter(…).sort((a, b) => b.p.H - a.p.H) `` | значения пяти материалов в этом узле, по убыванию H |
| 820 | `` head.textContent = `${node.t.toFixed(1)} g/cm²` `` | заголовок подсказки: толщина узла, 1 знак, как у ползунка (`state.thickness.toFixed(1)`) |
| 825 | `` row.style.setProperty('--c', `var(${MAT_VAR[r.m]})`) `` | цвет метки строки = цвет кривой |
| 827 | `` name.textContent = CURVE_LABEL[r.m] `` | имя материала |
| 829 | `` val.textContent = r.p.H.toFixed(2) `` | H в узле, 2 знака, как у главного показания (`cur.H.toFixed(2)`) |
| 835 | `` unit.textContent = 'mSv/day, dose equivalent' `` | единицы |
| 843–845 | `` tip.style.left = `${flip ? x - 14 : x + 14}px` ``; `` tip.style.top = `${rect.top - host.top + 24}px` `` | положение подсказки (CSS-пиксели) |
| 1546 | `` initDoseTooltip() `` | создание подсказки при загрузке (до `initTheme()`, как в бете) |

Подсказка строится только через `createElement`, `textContent`, `append`/`appendChild`,
`replaceChildren`. `innerHTML` в новом коде нет. У узла подсказки стоит `aria-hidden="true"`.
Её значения (H пяти материалов в узле под курсором) текстом больше нигде на странице нет. Текстом
доступны: H выбранного материала при выбранной толщине (главное показание), имена материалов
(прямые подписи и легенда) и описание графика в `aria-label` холста. Подсказка работает только
от указателя: это дополнительный способ увидеть уже нарисованное.

## После переноса

Равенство с бетой, описанное выше, относится к коммиту переноса `9c0b24d`. Следующие правки
сознательно отходят от беты. Ни одна не трогает расчётные вызовы и форматирование чисел
(`test/ui/formatCalls.test.ts` зелёный).

Номера строк в таблицах выше даны по `src/ui/main.ts` коммита `9c0b24d`. Патч
`01_url_params_own_keys` добавляет 4 строки перед `snapDen`, поэтому строки после 1289 сдвигаются на
+4. Сами строки не меняются.

| коммит / патч | файлы | что | что перестаёт совпадать с бетой |
|---|---|---|---|
| `cbe7de6` | `src/ui/styles.css` | перенос `<code>` в заголовках Methods (`overflow-wrap: anywhere`); без него страница при 390 px шире экрана (432 px) | минифицированный CSS больше не равен `theme-BXvNbvHa.css` побайтно (одно новое правило) |
| `e4b1581` | `vite.config.ts` | `base` для `vite preview` | вывод `vite build` не меняется |
| раунд 1, `01_url_params_own_keys` | `src/ui/main.ts`, `applyURLParams` | ключи из URL (`preset`, `mat1`, `mat2`) ищутся только среди собственных свойств таблиц (`Object.hasOwn`): `?mat1=constructor` больше не подставляет функцию из `Object.prototype` и не роняет `postMessage` (`DataCloneError`) | `main.js` (новая функция `lookup`) |
| раунд 1, `02_theme_toggle_no_aria_pressed` | `src/ui/theme.ts`, `index.html`, `methods.html` | у кнопки темы убран `aria-pressed`: подпись и так называет действие («Dark» / «Light»), иначе читалось «Light, pressed»; `title` оставлен | `theme.js`, обе HTML-страницы |
| раунд 1, `03_methods_hash_by_id` | `src/ui/methods.ts` | якорь `methods.html#…` ищется через `getElementById`, а не `querySelector`: хеш вроде `#1x` или с одиночным `%` больше не бросает исключение | чанк `methods` |
| этот коммит (цвета линий) | `src/ui/styles.css`, `src/ui/main.ts` | новые токены `--*-line` для штрихов кривых Fig. 1 (тёмнее в светлой теме, ≥ 3:1); в `main.ts` только `readPalette` (читает `--*-line`) и цвет штриха/точек кривых; расчёт и форматирование не тронуты | CSS и `main.js` |

## Проверки

| команда | результат |
|---|---|
| `npm run typecheck` | без ошибок |
| `npm test` | 13 файлов, 226/226 |
| `npm run verify:deployed` | `VERIFY: PASS` |
| `npx vite build` | собрано; `src/ui/buildInfo.ts` не изменён |
