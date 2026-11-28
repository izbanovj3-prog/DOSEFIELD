/**
 * Build DOSEFIELD_SSRN_Paper.pdf from DOSEFIELD_SSRN_Paper.md.
 *
 *   npx tsx scripts/build_ssrn_pdf.ts [in.md] [out.pdf]
 *
 * Markdown → HTML with `marked` (already a devDependency), formulas typeset by KaTeX in the page,
 * then printed to PDF by headless Microsoft Edge or Google Chrome. Needs network once per build:
 * the page loads KaTeX 0.16.11 from cdn.jsdelivr.net (pinned version; nothing is uploaded).
 * Set EDGE_PATH to override the browser executable.
 */
import { readFileSync, writeFileSync, existsSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { marked } from 'marked';

const input = resolve(process.argv[2] ?? 'DOSEFIELD_SSRN_Paper.md');
const output = resolve(process.argv[3] ?? 'DOSEFIELD_SSRN_Paper.pdf');
const KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

let src = readFileSync(input, 'utf8').replace(/\r\n/g, '\n');

// YAML front matter: title, author, date
const meta: Record<string, string> = {};
const fm = /^---\n([\s\S]*?)\n---\n/.exec(src);
if (fm) {
  for (const line of fm[1]!.split('\n')) {
    const m = /^(\w+):\s*"?(.*?)"?\s*$/.exec(line);
    if (m) meta[m[1]!] = m[2]!;
  }
  src = src.slice(fm[0].length);
}

// Protect TeX from the Markdown parser (underscores and asterisks inside formulas).
const tex: { body: string; display: boolean }[] = [];
const hold = (body: string, display: boolean) => {
  tex.push({ body, display });
  return `MATHPH${tex.length - 1}END`;
};
src = src.replace(/\$\$([\s\S]+?)\$\$/g, (_, b: string) => hold(b.trim(), true));
// inline math may wrap onto the next source line, but never across a blank line (paragraph)
src = src.replace(/(?<![\\$])\$((?:[^$\n]|\n(?!\n))+?)\$/g, (_, b: string) => hold(b.replace(/\n/g, ' '), false));
if (/(?<!\\)\$/.test(src.replace(/`[^`]*`/g, ''))) {
  const at = /(?<!\\)\$/.exec(src)!.index;
  throw new Error(`unmatched $ near: ${JSON.stringify(src.slice(Math.max(0, at - 40), at + 40))}`);
}

let html = marked.parse(src, { gfm: true }) as string;
html = html.replace(/<p>MATHPH(\d+)END<\/p>/g, (_, i: string) => `<div class="m" data-d="1" data-tex="${esc(tex[+i]!.body)}"></div>`);
html = html.replace(/MATHPH(\d+)END/g, (_, i: string) => {
  const t = tex[+i]!;
  return t.display
    ? `<div class="m" data-d="1" data-tex="${esc(t.body)}"></div>`
    : `<span class="m" data-d="0" data-tex="${esc(t.body)}"></span>`;
});
const leftover = /MATHPH\d+END/.exec(html);
if (leftover) throw new Error(`unrestored formula placeholder: ${leftover[0]}`);

const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>${esc(meta.title ?? 'DOSEFIELD')}</title>
<link rel="stylesheet" href="${KATEX}/katex.min.css">
<script src="${KATEX}/katex.min.js"></script>
<style>
  @page { size: A4; margin: 20mm 19mm 20mm 19mm; }
  html { font-family: "Times New Roman", Times, serif; font-size: 10.6pt; color: #111; }
  body { margin: 0; line-height: 1.38; text-align: justify; hyphens: auto; }
  header { text-align: center; margin: 0 0 14pt; }
  header h1.title { font-size: 16pt; line-height: 1.25; margin: 0 0 8pt; text-align: center; }
  header .author { font-size: 11pt; }
  header .date { font-size: 9.5pt; color: #444; margin-top: 3pt; }
  h1 { font-size: 13pt; margin: 16pt 0 6pt; break-after: avoid; text-align: left; }
  h2 { font-size: 11.5pt; margin: 12pt 0 4pt; break-after: avoid; text-align: left; }
  h3 { font-size: 10.8pt; margin: 10pt 0 3pt; break-after: avoid; }
  p { margin: 0 0 6pt; orphans: 3; widows: 3; }
  ul, ol { margin: 0 0 6pt 16pt; padding: 0; }
  li { margin: 0 0 2pt; }
  code { font-family: Consolas, "Courier New", monospace; font-size: 9pt; }
  pre { font-size: 8.6pt; background: #f4f4f4; padding: 5pt 7pt; white-space: pre-wrap; break-inside: avoid; }
  table { width: 100%; border-collapse: collapse; margin: 6pt 0 10pt; font-size: 8.6pt; line-height: 1.25; text-align: left; }
  th, td { border: 0.5pt solid #888; padding: 2.5pt 4pt; vertical-align: top; }
  th { background: #eee; }
  tr { break-inside: avoid; }
  hr { border: 0; border-top: 0.5pt solid #999; margin: 12pt 0; }
  blockquote { margin: 6pt 12pt; color: #333; }
  a { color: #0b3d91; text-decoration: none; word-break: break-all; }
  div.m { margin: 6pt 0; text-align: center; overflow-x: hidden; }
  .katex { font-size: 1.04em; }
</style></head>
<body>
<header>
  <h1 class="title">${esc(meta.title ?? '')}</h1>
  <div class="author">${esc(meta.author ?? '')}</div>
  <div class="date">${esc(meta.date ?? '')}</div>
</header>
${html}
<script>
  let bad = 0;
  for (const el of document.querySelectorAll('.m')) {
    try { katex.render(el.dataset.tex, el, { displayMode: el.dataset.d === '1', throwOnError: true }); }
    catch (e) { bad++; el.textContent = '[[KATEX ERROR: ' + e.message + ']]'; }
  }
  document.title = bad ? 'KATEX-ERRORS-' + bad : document.title;
</script>
</body></html>`;

const work = mkdtempSync(join(tmpdir(), 'dosefield-pdf-'));
const htmlPath = join(work, 'paper.html');
writeFileSync(htmlPath, page);

const candidates = [
  process.env.EDGE_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter((x): x is string => !!x);
const browser = candidates.find((p) => existsSync(p));
if (!browser) throw new Error('no Edge/Chrome found; set EDGE_PATH');

execFileSync(
  browser,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    `--user-data-dir=${join(work, 'profile')}`,
    '--no-pdf-header-footer',
    '--virtual-time-budget=20000',
    `--print-to-pdf=${output}`,
    pathToFileURL(htmlPath).href,
  ],
  { stdio: 'inherit' },
);

console.log(`formulas: ${tex.length} (${tex.filter((t) => t.display).length} display)`);
console.log(`html: ${htmlPath}`);
console.log(`pdf:  ${output} (${statSync(output).size} bytes)`);
