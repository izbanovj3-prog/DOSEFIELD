#!/usr/bin/env python3
"""Cross-check every number printed in a .docx against the computed results (ARCHITECTURE.md §6).

    python3 scripts/check_numbers_ru.py <file.docx> [--json paper1_results.json] [--evidence evidence/daryn]
                                        [--only-problems]

Standard library only. The text of word/document.xml is joined per paragraph (w:t runs; w:tab and
w:br count as spaces). Numbers are recognised with a decimal comma or point, an optional sign, a
trailing % or ×, and thin/no-break-space thousands groups. Each number is looked up among ALL numeric
leaves of the results JSON (default: the frozen evidence/paper1_results_0130722.json; a root
paper1_results.json only via --json) and of every evidence/daryn/**/results.json, with a tolerance of
half a unit of the last printed digit (a number printed with a % is also compared with leaf × 100).
The sign counts: "−42.4" matches only −42.4; a number that equals a leaf only up to sign is
reported separately as «совпало по модулю».
Ignored: years (1900-2100), integers below 10 or with a leading zero (unless printed with decimals), section/figure/table/
equation numbers, page numbers, identifiers (DOIs, versions) and everything after the references
heading. A "1,234"-style number is also tried as the integer 1234 (English thousands separator).

The .docx is refused (message, exit 0) if its members exceed 50 MB uncompressed in total or 25 MB
each, or if it has more than 10 000 members (zip-bomb guard).

Report: matched / matched up to sign / mismatched-close (nearest leaf within max(10 x tolerance, 1 %)) / not found, each with
+-40 characters of context. A match can be coincidental (thousands of leaves); a "not found" number may
be a literature value, an input or a derived quantity — read the context. Exit code 0 always: the script
reports, a person decides.
"""
import argparse
import bisect
import glob
import json
import math
import os
import re
import sys
import zipfile
import xml.etree.ElementTree as ET

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
MAX_TOTAL_BYTES = 50 * 1024 * 1024
MAX_MEMBER_BYTES = 25 * 1024 * 1024
MAX_MEMBERS = 10000
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))

GROUP = '   '
NUM_RE = re.compile(
    r'(?<![\w.,/\\\-−])'            # not glued to a word, another number, a path or a hyphen
    r'([−+\-]?)'                     # sign (U+2212 minus, ASCII hyphen-minus, plus)
    r'(\d+(?:[' + GROUP + r']\d{3})*)'    # integer part, optional thin/no-break-space groups
    r'(?:([.,])(\d+))?'                   # decimal part (comma or point)
    r'(?![\w/⁰-₟²³¹]|[.,]\d)'  # not followed by letters, '/', superscripts, more digits
)
PREFIX_IGNORE = re.compile(
    r'(?:Fig\.?|Figs\.?|Figure|Table|Tab\.|Eq\.|Eqs\.|Equation|Section|Sec\.|§|Рис\.|Рисунок|Табл\.|Таблица|'
    r'разд\.|раздел|п\.|pp?\.|стр\.|с\.|vol\.|No\.|№|v|ver\.|version|Appendix|Приложение|ref\.|refs\.)\s*[\(\[]?\s*$',
    re.IGNORECASE)
REFERENCES = re.compile(r'^\s*(\d+\.?\s*)?(references|bibliography|список литературы|литература|'
                        r'список использованных источников|библиография)\s*$', re.IGNORECASE)
HEADING_NUM = re.compile(r'^\s*\d+(?:\.\d+)*\.?\s+\S')


class DocxTooLarge(Exception):
    pass


def paragraphs(docx):
    with zipfile.ZipFile(docx) as z:
        infos = z.infolist()
        if len(infos) > MAX_MEMBERS:
            raise DocxTooLarge(f'в архиве {len(infos)} файлов (допустимо {MAX_MEMBERS})')
        total = sum(i.file_size for i in infos)
        if total > MAX_TOTAL_BYTES:
            raise DocxTooLarge(f'распакованный объём {total / 2**20:.1f} МБ (допустимо {MAX_TOTAL_BYTES // 2**20} МБ)')
        doc = z.getinfo('word/document.xml')
        if doc.file_size > MAX_MEMBER_BYTES:
            raise DocxTooLarge(f'word/document.xml — {doc.file_size / 2**20:.1f} МБ (допустимо {MAX_MEMBER_BYTES // 2**20} МБ)')
        with z.open(doc) as fh:
            data = fh.read(MAX_MEMBER_BYTES + 1)  # never trust the header alone
        if len(data) > MAX_MEMBER_BYTES:
            raise DocxTooLarge('word/document.xml больше допустимого после распаковки')
        root = ET.fromstring(data)
    out = []
    for p in root.iter(W + 'p'):
        parts = []
        for el in p.iter():
            if el.tag == W + 't':
                parts.append(el.text or '')
            elif el.tag in (W + 'tab', W + 'br', W + 'cr'):
                parts.append(' ')
        text = ''.join(parts)
        if text.strip():
            out.append(text)
    return out


def leaves(obj, path, out):
    if isinstance(obj, bool):
        return
    if isinstance(obj, (int, float)):
        if math.isfinite(obj):
            out.append((float(obj), path))
        return
    if isinstance(obj, dict):
        for k, v in obj.items():
            leaves(v, f'{path}.{k}' if path else str(k), out)
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            leaves(v, f'{path}[{i}]', out)


def load_leaves(json_path, evidence_dir):
    out, sources = [], []
    files = [json_path] + sorted(glob.glob(os.path.join(evidence_dir, '**', 'results.json'), recursive=True))
    for f in files:
        if not f or not os.path.exists(f):
            continue
        with open(f, encoding='utf-8') as fh:
            data = json.load(fh)
        rel = os.path.relpath(f, REPO)
        n0 = len(out)
        leaves(data, '', out)
        out[n0:] = [(v, f'{rel}:{p}') for v, p in out[n0:]]
        sources.append((rel, len(out) - n0))
    out.sort(key=lambda t: t[0])
    return out, sources


def within(table, keys, x, tol):
    """Leaves with value in [x - tol, x + tol] (signed)."""
    lo = bisect.bisect_left(keys, x - tol - 1e-12)
    hi = bisect.bisect_right(keys, x + tol + 1e-12)
    return table[lo:hi]


def nearest(table, keys, x):
    i = bisect.bisect_left(keys, x)
    cands = table[max(0, i - 1):i + 1]
    return min(cands, key=lambda t: abs(t[0] - x)) if cands else None


def candidates(sign, ip, sep, frac, percent):
    """(signed value, tolerance, label) interpretations of a printed number."""
    ip_digits = re.sub('[' + GROUP + ']', '', ip)
    out = []
    if frac is not None:
        v = float(f'{ip_digits}.{frac}')
        tol = 0.5 * 10 ** (-len(frac))
        out.append((v, tol, ''))
        if sep == ',' and len(frac) == 3 and len(ip_digits) <= 3 and ip_digits != '0':
            out.append((float(ip_digits + frac), 0.5, ' (как целое с разделителем тысяч)'))
    else:
        out.append((float(ip_digits), 0.5, ''))
    if percent:
        out += [(v / 100, tol / 100, ' (как доля)') for v, tol, _ in list(out)]
    if sign in ('-', '\u2212'):
        out = [(-v, tol, how) for v, tol, how in out]
    return out


def fmt_ctx(text, s, e):
    a, b = max(0, s - 40), min(len(text), e + 40)
    return ('…' if a > 0 else '') + text[a:s] + '[' + text[s:e] + ']' + text[e:b] + ('…' if b < len(text) else '')


def main():
    ap = argparse.ArgumentParser(description='Сверка чисел в .docx с results.json')
    ap.add_argument('docx')
    ap.add_argument('--json', default=None, help='JSON результатов (по умолчанию — замороженный evidence/paper1_results_0130722.json)')
    ap.add_argument('--evidence', default=os.path.join(REPO, 'evidence', 'daryn'))
    ap.add_argument('--only-problems', action='store_true', help='не печатать совпавшие')
    a = ap.parse_args()

    json_path = a.json
    if json_path is None:
        json_path = os.path.join(REPO, 'evidence', 'paper1_results_0130722.json')
    if not os.path.exists(a.docx):
        print(f'файл не найден: {a.docx}')
        return 0
    try:
        paras = paragraphs(a.docx)
    except DocxTooLarge as e:
        print(f'документ не проверяется: {e}')
        return 0
    except (zipfile.BadZipFile, KeyError, ET.ParseError) as e:
        print(f'документ не читается как .docx: {e}')
        return 0
    table, sources = load_leaves(json_path, a.evidence)
    table.sort(key=lambda t: t[0])
    keys = [t[0] for t in table]
    print(f'Документ: {a.docx}')
    for rel, n in sources:
        print(f'  JSON: {rel} — {n} числовых значений')
    if not table:
        print('нет данных: не найден ни один JSON с результатами')
        return 0

    matched, by_abs, close, missing = [], [], [], []
    ignored = 0
    in_refs = False
    for text in paras:
        if REFERENCES.match(text):
            in_refs = True
            continue
        if in_refs:
            continue
        for m in NUM_RE.finditer(text):
            sign, ip, sep, frac = m.group(1), m.group(2), m.group(3), m.group(4)
            s, e = m.start(), m.end()
            tail = text[e:e + 2]
            percent = tail.lstrip(' ' + GROUP).startswith('%')
            times = tail.lstrip(' ').startswith('×') or text[max(0, s - 1):s] == '×'
            ip_digits = re.sub('[' + GROUP + ']', '', ip)
            before = text[max(0, s - 14):s]
            if frac is None:
                iv = int(ip_digits)
                # leading zero = an identifier (commit id, code), not a quantity
                if iv < 10 or 1900 <= iv <= 2100 or (len(ip_digits) > 1 and ip_digits[0] == '0'):
                    ignored += 1
                    continue
            if PREFIX_IGNORE.search(before) or (s == len(text) - len(text.lstrip()) and HEADING_NUM.match(text)):
                ignored += 1
                continue
            shown = text[s:e] + ('%' if percent else '') + ('×' if times and not text[s - 1:s] == '×' else '')
            ctx = fmt_ctx(text, s, e)
            hit = None
            for v, tol, how in candidates(sign, ip, sep, frac, percent):
                found = within(table, keys, v, tol)
                if found:
                    hit = (found, how)
                    break
            def fmt_paths(found):
                return ', '.join(f'{p} = {val:.6g}' for val, p in found[:3]) + (f' (+{len(found) - 3})' if len(found) > 3 else '')
            if hit:
                found, how = hit
                matched.append((shown, fmt_paths(found) + how, ctx))
                continue
            flipped = None
            for v, tol, how in candidates(sign, ip, sep, frac, percent):
                found = within(table, keys, -v, tol) if v != 0 else []
                if found:
                    flipped = (found, how)
                    break
            if flipped:
                found, how = flipped
                by_abs.append((shown, fmt_paths(found) + how + ' — знак другой', ctx))
                continue
            best = None
            for v, tol, how in candidates(sign, ip, sep, frac, percent):
                nb = nearest(table, keys, v)
                if nb and abs(nb[0] - v) <= max(10 * tol, 0.01 * abs(v)):
                    if best is None or abs(nb[0] - v) / max(tol, 1e-300) < best[0]:
                        best = (abs(nb[0] - v) / max(tol, 1e-300), nb, how)
            if best:
                _, (val, p), how = best
                close.append((shown, f'ближайшее {p} = {val:.6g}{how}', ctx))
            else:
                missing.append((shown, '', ctx))

    def section(title, rows, show):
        print(f'\n== {title}: {len(rows)}')
        if show:
            for shown, info, ctx in rows:
                print(f'  {shown}  {info}\n      {ctx}')

    section('совпало с JSON', matched, not a.only_problems)
    section('совпало по модулю (знак в тексте и в JSON разный)', by_abs, True)
    section('расхождение (близко, но вне округления)', close, True)
    section('не найдено в JSON', missing, True)
    print(f'\nИтого: совпало {len(matched)}, совпало по модулю {len(by_abs)}, расхождений {len(close)}, не найдено {len(missing)}, '
          f'пропущено (годы, целые < 10, номера разделов/рисунков/страниц) {ignored}; список литературы не проверялся.')
    print('Совпадение может быть случайным, «не найдено» — ещё не ошибка (литература, входы): решает человек по контексту.')
    return 0


if __name__ == '__main__':
    if hasattr(__import__('signal'), 'SIGPIPE'):  # quiet exit when piped into `head`
        import signal
        signal.signal(signal.SIGPIPE, signal.SIG_DFL)
    sys.exit(main())
