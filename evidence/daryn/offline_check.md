# Работа сайта без интернета

## Метод

Production-сборка (`npx vite build`, base `/DOSEFIELD/`) раздавалась локально под `/DOSEFIELD/`.
В Chromium (Playwright) каждый запрос не к `localhost` / `127.0.0.1` обрывался
(`context.route('**/*', …abort)`): так закрыты `fonts.googleapis.com`, `fonts.gstatic.com` и любые
другие внешние адреса. После загрузки скрипт ждал статуса READY и заполненного главного показания,
затем проверял показания, рисунок на холстах и шрифты, которыми браузер реально отрисовал текст
(`CSS.getPlatformFontsForNode` через CDP). Скрипт:
`/tmp/claude-0/s/508183519164/scratchpad/ui-shots/offline.cjs <url> [снимок]`.

## Результат: сайт работает офлайн

| что | результат |
|---|---|
| заблокированные запросы | только `fonts.googleapis.com` (до `fonts.gstatic.com` дело не дошло: CSS шрифтов не загрузился). Других внешних запросов нет |
| расчёт | READY; H = 1,96 мЗв/сут, D = 0,406 мГр/сут, ⟨Q⟩ = 4,82, самопроверки 5/5 — те же числа, что онлайн |
| рисунки | на всех четырёх холстах есть рисунок: Fig. 1 — 17,5 % непрозрачных пикселей, Fig. 2 — 7,8 %, Fig. 3 — 5,3 %, Fig. 4 — 5,7 % |
| ошибки в консоли | одна: `net::ERR_FAILED` на заблокированный CSS Google Fonts. Ошибок JavaScript нет |
| страница Methods | открывается; встроенный METHODS.md отрисован (14 разделов `h2`, 14 таблиц) |
| снимок | `screens/offline.png` (1440 × 900, DSF 2) |

Без сети `document.fonts` пуст: веб-шрифты не подключены. Текст рисуется системными шрифтами из
стеков `styles.css`.

### Какими шрифтами отрисовано (этот Linux-контейнер)

| роль | стек в `styles.css` | чем отрисовано |
|---|---|---|
| заголовки, `--serif` | `"Source Serif 4", "Source Serif Pro", Georgia, "Times New Roman", serif` | Liberation Serif (fontconfig подставляет её вместо Georgia / Times New Roman) |
| текст и подписи, `--ui` | `"IBM Plex Sans", "Segoe UI", system-ui, sans-serif` | Inter (системный `system-ui` контейнера) |
| числа-показания, `--mono` | `"IBM Plex Mono", ui-monospace, Consolas, monospace` | DejaVu Sans Mono |

На Windows-ноутбуке у стенда по тем же стекам будут Georgia, Segoe UI и Consolas. Шрифты на
холстах (`main.ts`: `"IBM Plex Sans", system-ui, sans-serif`) уходят в `system-ui`: на Windows это
Segoe UI. Вид офлайн почти не отличается от онлайн-снимка (`screens/desktop_light.png`): заголовки
жирнее и уже (Liberation Serif вместо Source Serif 4), гротеск чуть шире.

### Фолбэки в стеках

Во всех четырёх стеках (`--serif`, `--ui`, `--prose`, `--mono`) есть и шрифты класса Windows
(Georgia / Segoe UI / Consolas), и родовое семейство в конце (`serif`, `sans-serif`, `monospace`).
Добавлять нечего, отдельного патча нет. Шрифты не встраиваются (решение плана).

## Открытие через `file://` не работает

| что открыто | результат |
|---|---|
| `dist/index.html` (base `/DOSEFIELD/`) | пустая страница: пути `/DOSEFIELD/assets/…` указывают от корня диска, CSS и JS заблокированы политикой CORS для `origin 'null'` |
| сборка с `--base ./` | то же: Chromium не загружает модульные скрипты (`type="module"`) и модульный воркер с `file://` («Cross origin requests are only supported for … http, https») |

Значит, нужен любой локальный HTTP-сервер.

## `npm run preview`: была ошибка, исправлено (коммит e4b1581)

`vite.config.ts` задаёт `base: command === 'build' ? '/DOSEFIELD/' : '/'`. `vite preview` запускается
с `command === 'serve'`, получает base `/` и на `/DOSEFIELD/assets/main-….js` отдаёт `index.html`
(`text/html`) вместо скрипта. Страница открывается, но ничего не считает: проверено,
`computed: false`, ошибки 404 / неверный MIME. Ошибка была и до переноса (`vite.config.ts` не
менялся), и `CONTEXT.md` («`npm run build && npm run preview`») её не замечает.

- Обход без правки: `npx vite preview --base /DOSEFIELD/` — проверено, сайт считает и рисует
  офлайн.
- Исправление применено (коммит e4b1581): `base: command === 'build' || isPreview ? '/DOSEFIELD/' : '/'`.
  Сборка та же, `vite preview` отдаёт скрипт как `text/javascript`, `vite` (dev) по-прежнему на `/`.
  Проверено после коммита: `npm run preview` → сайт считает (H 1,96), нет горизонтальной прокрутки
  при 390 px (`scrollWidth` 390).

Также проверено: `python3 -m http.server` в папке, где `dist/` лежит как `DOSEFIELD/`, — сайт
считает и рисует офлайн.

## Черновик для README: «Как открыть офлайн»

> ### Как открыть офлайн
>
> Сайт целиком работает без интернета: расчёт идёт в браузере (Web Worker), данные встроены в
> сборку. Из сети подгружаются только шрифты Google; без них текст рисуется системными шрифтами
> (Georgia, Segoe UI, Consolas или их аналоги), числа и графики те же.
>
> 1. Один раз, пока есть интернет: `npm ci`.
> 2. Собрать: `npm run build` (папка `dist/`).
> 3. Запустить локальный сервер: `npm run preview` и открыть
>    http://localhost:4173/DOSEFIELD/. Подойдёт и любой статический сервер, если `dist/` отдаётся
>    по пути `/DOSEFIELD/`. Например:
>    `mkdir -p site && cp -r dist site/DOSEFIELD && cd site && python3 -m http.server 8080` →
>    http://localhost:8080/DOSEFIELD/.
>
> Открыть `dist/index.html` двойным щелчком (`file://`) нельзя: браузер не загружает модульные
> скрипты и воркер с локального диска, страница останется пустой.

## Размер страницы Evidence

Рисунки стенда на странице Evidence — SVG с текстом в кривых (печать не зависит от шрифтов). Из-за
контуров букв они крупнее: 10 файлов — 4,8 МБ (≈ 1,5 МБ в gzip), против ≈ 0,9 МБ, когда текст был
текстом. Картинки грузятся лениво (`loading="lazy"`), калькулятор (`index.html`) их не загружает.
Офлайн через `npm run preview` это не важно; по медленному каналу страница Evidence открывается
дольше остальных.
