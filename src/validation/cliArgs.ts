/**
 * Strict command-line flags for the Daryn analysis CLIs (scripts/*.ts).
 *
 * A mistyped flag must never fall back to the official run (which writes into evidence/daryn/):
 *   - only declared flags are accepted; an unknown flag or a stray positional argument is an error;
 *   - a boolean flag is `--name`, `--name=true` or `--name=false`; any other value is an error
 *     (`--quick=yes` is refused, and in `--quick foo` the `foo` is a stray argument);
 *   - a string flag is `--name <value>` or `--name=<value>`; a missing or empty value is an error;
 *   - a flag given twice is an error.
 * Errors are `CliArgError`; `parseFlagsOrExit` prints them (with the usage line) and exits with code 2.
 * Problem texts are user-facing and therefore in Russian.
 */
import { basename, isAbsolute, join, relative, resolve } from 'node:path';

export type FlagKind = 'boolean' | 'string';
export type FlagSpec = Record<string, FlagKind>;
export type ParsedFlags = Record<string, string | boolean>;

export class CliArgError extends Error {}

/** Parse `argv` (without node and the script path) against `spec`; throws CliArgError. */
export function parseFlags(argv: readonly string[], spec: FlagSpec): ParsedFlags {
  const out: ParsedFlags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (!a.startsWith('--') || a === '--') throw new CliArgError(`лишний аргумент «${a}» (флаги пишутся как --имя или --имя=значение)`);
    const eq = a.indexOf('=');
    const name = eq > 0 ? a.slice(2, eq) : a.slice(2);
    const kind = Object.prototype.hasOwnProperty.call(spec, name) ? spec[name] : undefined;
    if (kind === undefined) {
      const known = Object.keys(spec).map((k) => `--${k}`).join(', ');
      throw new CliArgError(`неизвестный флаг «--${name}»${known ? ` (допустимы: ${known})` : ''}`);
    }
    if (Object.prototype.hasOwnProperty.call(out, name)) throw new CliArgError(`флаг --${name} задан дважды`);
    if (kind === 'boolean') {
      if (eq < 0) out[name] = true;
      else {
        const v = a.slice(eq + 1);
        if (v === 'true') out[name] = true;
        else if (v === 'false') out[name] = false;
        else throw new CliArgError(`--${name}=${v}: у логического флага допустимо только --${name}, --${name}=true или --${name}=false`);
      }
      continue;
    }
    let v: string | undefined;
    if (eq > 0) v = a.slice(eq + 1);
    else {
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        v = next;
        i++;
      }
    }
    if (v === undefined || v.length === 0) throw new CliArgError(`флагу --${name} нужно значение: --${name} <значение> или --${name}=<значение>`);
    out[name] = v;
  }
  return out;
}

/** `parseFlags`, but on an error prints it and the usage text to stderr and exits with code 2. */
export function parseFlagsOrExit(argv: readonly string[], spec: FlagSpec, usage: string): ParsedFlags {
  try {
    return parseFlags(argv, spec);
  } catch (e) {
    if (!(e instanceof CliArgError)) throw e;
    console.error(`Ошибка: ${e.message}`);
    console.error(`Использование: ${usage}`);
    process.exit(2);
  }
}

export const flagString = (f: ParsedFlags, name: string): string | undefined => (typeof f[name] === 'string' ? (f[name] as string) : undefined);
export const flagBool = (f: ParsedFlags, name: string): boolean => f[name] === true;

/**
 * Arguments of an analysis CLI that writes <dir>/results.json and <dir>/RESULTS.md:
 * `--out <dir>` and `--quick` plus `extra` flags. `--out` takes a directory (a path ending in .json
 * is refused, exit 1). Default dir: evidence/daryn/<id>/ for a full run, runs/<UTC>_<id>_quick/
 * with --quick (a quick run never lands in evidence/daryn/ by default). `--quick` together with an
 * `--out` inside evidence/ is refused (exit 1): a quick result must never replace an official one.
 */
export function parseAnalysisArgs(
  argv: readonly string[],
  id: string,
  repoRoot: string,
  extra: FlagSpec = {},
): { outDir: string; quick: boolean; flags: ParsedFlags } {
  const spec: FlagSpec = { out: 'string', quick: 'boolean', ...extra };
  const usage = `npx tsx scripts/${basename(process.argv[1] ?? '<скрипт>.ts')} ${Object.entries(spec).map(([k, kind]) => (kind === 'boolean' ? `[--${k}]` : `[--${k} <значение>]`)).join(' ')}`;
  const flags = parseFlagsOrExit(argv, spec, usage);
  const quick = flagBool(flags, 'quick');
  const out = flagString(flags, 'out');
  // --out takes a directory: results.json and RESULTS.md are written into it
  if (out !== undefined && /\.json$/i.test(out)) {
    console.error(`--out ожидает папку, а не файл: «${out}». Пример: --out /tmp/out/${id}`);
    process.exit(1);
  }
  if (quick && out !== undefined) {
    const rel = relative(join(repoRoot, 'evidence'), resolve(out));
    if (rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))) {
      console.error(`--quick пишет только вне evidence/: «${out}» — официальная папка результатов. Уберите --out (быстрый прогон уйдёт в runs/) или укажите другую папку.`);
      process.exit(1);
    }
  }
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const outDir = out !== undefined
    ? resolve(out)
    : quick
      ? join(repoRoot, 'runs', `${stamp}_${id}_quick`)
      : join(repoRoot, 'evidence', 'daryn', id);
  return { outDir, quick, flags };
}
