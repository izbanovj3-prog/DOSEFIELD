#!/usr/bin/env python3
"""Build the Russian DRAFT of the paper: paper/DOSEFIELD_Daryn_v_next.md → paper/DOSEFIELD_Daryn_v_next.docx.

    python3 scripts/build_paper_ru_docx.py [--out paper/DOSEFIELD_Daryn_v_next.docx]

Needs pandoc (≥ 2.11), python-docx and Pillow. Steps:
  1. every line "{{FIG n}}" becomes figure n of figures/stand/ (PNG scaled to 1890 px = 16 cm at 300 dpi)
     with the caption «Рис. n. <title>. <caption>» from figures/stand/figures.json — the same text as on the
     stand and on the site;
  2. pandoc converts the Markdown (sections numbered, tables, code) with a reference document whose styles
     are Times New Roman 14 pt, 1.5 line spacing, justified;
  3. python-docx marks the draft: «ЧЕРНОВИК (DRAFT)» in every page header, page numbers in the footer,
     yellow highlight on the draft banner and on every [АВТОР ПИШЕТ САМ] plate, borders on the tables.

The text is a DRAFT for the author to rewrite in their own words. Check the numbers afterwards with
    python3 scripts/check_numbers_ru.py paper/DOSEFIELD_Daryn_v_next.docx
"""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
import zipfile

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_COLOR_INDEX
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, Cm
from PIL import Image

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
SRC = os.path.join(REPO, 'paper', 'DOSEFIELD_Daryn_v_next.md')
FIGS = os.path.join(REPO, 'figures', 'stand')
FIG_WIDTH_PX = 1890  # 16 cm at 300 dpi
FONT = 'Times New Roman'
DRAFT_HEADER = 'ЧЕРНОВИК (DRAFT) — переписать своими словами до подачи. Числа сверены с репозиторием DOSEFIELD.'


def md_escape(s: str) -> str:
    return re.sub(r'([\\\[\]*_`<>#])', r'\\\1', s)


def figure_markdown(fig: dict, tmp: str) -> str:
    src = os.path.join(FIGS, fig['file'] + '.png')
    im = Image.open(src).convert('RGB')
    h = round(im.height * FIG_WIDTH_PX / im.width)
    out = os.path.join(tmp, fig['file'] + '.png')
    im.resize((FIG_WIDTH_PX, h), Image.LANCZOS).save(out, dpi=(300, 300), optimize=True)
    caption = f"{fig['title']}. {fig['caption']}"
    return f'![{md_escape(caption)}]({os.path.basename(out)}){{width=16cm}}'  # relative: no temp path in the docx


def set_style_font(style, size_pt=None, bold=None):
    style.font.name = FONT
    rpr = style.element.get_or_add_rPr()
    fonts = rpr.find(qn('w:rFonts'))
    if fonts is None:
        fonts = OxmlElement('w:rFonts')
        rpr.append(fonts)
    for k in ('w:ascii', 'w:hAnsi', 'w:cs', 'w:eastAsia'):
        fonts.set(qn(k), FONT)
    for k in ('w:asciiTheme', 'w:hAnsiTheme', 'w:cstheme', 'w:eastAsiaTheme'):
        if fonts.get(qn(k)) is not None:
            del fonts.attrib[qn(k)]
    if size_pt is not None:
        style.font.size = Pt(size_pt)
    if bold is not None:
        style.font.bold = bold
    style.font.color.rgb = None


def make_reference_docx(path: str) -> None:
    data = subprocess.run(['pandoc', '--print-default-data-file', 'reference.docx'],
                          check=True, capture_output=True).stdout
    with open(path, 'wb') as f:
        f.write(data)
    doc = Document(path)
    for st in doc.styles:
        if st.type != 1:  # paragraph styles only
            continue
        name = st.name
        if name in ('Normal', 'Body Text', 'First Paragraph', 'Compact', 'Block Text'):
            set_style_font(st, 14)
            pf = st.paragraph_format
            pf.line_spacing = 1.5
            pf.space_after = Pt(0)
            pf.space_before = Pt(0)
            if name in ('Body Text', 'First Paragraph'):
                pf.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
                pf.first_line_indent = Cm(1.25)
        elif name == 'Title':
            set_style_font(st, 16, True)
            st.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
        elif name.startswith('Heading'):
            set_style_font(st, 14, True)
            st.paragraph_format.space_before = Pt(12)
            st.paragraph_format.space_after = Pt(6)
        elif name in ('Image Caption', 'Table Caption', 'Caption'):
            set_style_font(st, 12, False)
            st.font.italic = False
            st.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY if name == 'Image Caption' else WD_ALIGN_PARAGRAPH.LEFT
            st.paragraph_format.line_spacing = 1.0
            st.paragraph_format.space_after = Pt(12)
        elif name in ('Source Code',):
            st.font.size = Pt(10)
        elif name == 'Captioned Figure' or name == 'Figure':
            st.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21), Cm(29.7)
    sec.left_margin, sec.right_margin = Cm(3), Cm(1.5)
    sec.top_margin, sec.bottom_margin = Cm(2), Cm(2)
    doc.save(path)


def add_page_number(paragraph) -> None:
    run = paragraph.add_run()
    for tag, text in (('begin', None), (None, 'PAGE'), ('end', None)):
        if tag:
            el = OxmlElement('w:fldChar')
            el.set(qn('w:fldCharType'), tag)
        else:
            el = OxmlElement('w:instrText')
            el.set(qn('xml:space'), 'preserve')
            el.text = text
        run._r.append(el)


def table_borders(table) -> None:
    tblPr = table._tbl.tblPr
    borders = OxmlElement('w:tblBorders')
    for edge in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV'):
        el = OxmlElement(f'w:{edge}')
        el.set(qn('w:val'), 'single')
        el.set(qn('w:sz'), '4')
        el.set(qn('w:color'), '000000')
        borders.append(el)
    old = tblPr.find(qn('w:tblBorders'))
    if old is not None:
        tblPr.remove(old)
    tblPr.append(borders)
    # full text width (pandoc gives pipe tables an automatic, often very narrow width)
    tblW = tblPr.find(qn('w:tblW'))
    if tblW is None:
        tblW = OxmlElement('w:tblW')
        tblPr.append(tblW)
    tblW.set(qn('w:type'), 'pct')
    tblW.set(qn('w:w'), '5000')
    layout = tblPr.find(qn('w:tblLayout'))
    if layout is None:
        layout = OxmlElement('w:tblLayout')
        tblPr.append(layout)
    layout.set(qn('w:type'), 'autofit')
    # column widths by content length (sqrt-damped), over 16.5 cm of text width = 9355 twips
    ncol = len(table.columns)
    lens = [max(len(row.cells[c].text) for row in table.rows) for c in range(ncol)]
    weights = [max(7.0, min(L, 400) ** 0.5) for L in lens]
    widths = [round(9355 * w / sum(weights)) for w in weights]
    grid = table._tbl.tblGrid
    for gc, wd in zip(grid.findall(qn('w:gridCol')), widths):
        gc.set(qn('w:w'), str(wd))
    for row in table.rows:
        for c, cell in enumerate(row.cells):
            tcPr = cell._tc.get_or_add_tcPr()
            tcW = tcPr.find(qn('w:tcW'))
            if tcW is None:
                tcW = OxmlElement('w:tcW')
                tcPr.insert(0, tcW)
            tcW.set(qn('w:type'), 'dxa')
            tcW.set(qn('w:w'), str(widths[c]))
    for row in table.rows:
        for cell in row.cells:
            for p in cell.paragraphs:
                p.paragraph_format.first_line_indent = Cm(0)
                p.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT
                p.paragraph_format.line_spacing = 1.0
                for r in p.runs:
                    r.font.size = Pt(11)


def postprocess(path: str) -> None:
    doc = Document(path)
    for sec in doc.sections:
        hp = sec.header.paragraphs[0] if sec.header.paragraphs else sec.header.add_paragraph()
        hp.text = ''
        r = hp.add_run(DRAFT_HEADER)
        r.font.size, r.font.bold, r.font.name = Pt(10), True, FONT
        r.font.highlight_color = WD_COLOR_INDEX.YELLOW
        hp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        fp = sec.footer.paragraphs[0] if sec.footer.paragraphs else sec.footer.add_paragraph()
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        add_page_number(fp)
    # pandoc wraps ::: div blocks only by custom-style; mark them by content instead
    in_refs = False
    for p in doc.paragraphs:
        t = p.text
        if p.style.name.startswith('Heading') and t.strip().endswith('Список литературы'):
            in_refs = True
        plate = '[АВТОР ПИШЕТ САМ' in t or t.startswith('ЧЕРНОВИК (DRAFT).')
        if plate:
            p.paragraph_format.first_line_indent = Cm(0)
            for r in p.runs:
                r.font.highlight_color = WD_COLOR_INDEX.YELLOW
        if in_refs and p.style.name in ('Compact', 'Body Text', 'First Paragraph'):
            p.paragraph_format.first_line_indent = Cm(0)
            p.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT
        if p.style.name in ('Captioned Figure', 'Figure'):
            p.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.first_line_indent = Cm(0)
    for t in doc.tables:
        table_borders(t)
    core = doc.core_properties
    core.title = 'DOSEFIELD — черновик работы «Дарын» (DRAFT)'
    core.author = 'DOSEFIELD'
    core.comments = 'DRAFT: собрано scripts/build_paper_ru_docx.py; автор переписывает текст своими словами.'
    doc.save(path)


def normalize_zip(path: str) -> None:
    """Same bytes on every build: fixed entry dates and order (python-docx stamps the current time)."""
    with zipfile.ZipFile(path) as z:
        entries = [(i.filename, z.read(i.filename)) for i in z.infolist()]
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        for name, data in entries:
            info = zipfile.ZipInfo(name, date_time=(2026, 12, 7, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, data)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=os.path.join(REPO, 'paper', 'DOSEFIELD_Daryn_v_next.docx'))
    a = ap.parse_args()
    figs = {f['n']: f for f in json.load(open(os.path.join(FIGS, 'figures.json'), encoding='utf-8'))}
    md = open(SRC, encoding='utf-8').read()
    with tempfile.TemporaryDirectory() as tmp:
        used = []

        def sub(m):
            n = int(m.group(1))
            used.append(n)
            return figure_markdown(figs[n], tmp)

        md = re.sub(r'^\{\{FIG (\d+)\}\}$', sub, md, flags=re.M)
        if sorted(used) != sorted(figs):
            print(f'рисунки в тексте {sorted(used)} ≠ рисунки в figures.json {sorted(figs)}', file=sys.stderr)
            return 1
        if used != sorted(used):
            print(f'рисунки идут не по порядку: {used}', file=sys.stderr)
            return 1
        for n in figs:  # every figure is referred to in the text before it appears
            first_ref = re.search(rf'Рис\. {n}\b', md)
            first_fig = md.find(figs[n]['file'] + '.png')
            if not first_ref or first_ref.start() > first_fig:
                print(f'на Рис. {n} нет ссылки в тексте до самого рисунка', file=sys.stderr)
                return 1
        src = os.path.join(tmp, 'paper.md')
        open(src, 'w', encoding='utf-8').write(md)
        ref = os.path.join(tmp, 'reference.docx')
        make_reference_docx(ref)
        env = dict(os.environ, SOURCE_DATE_EPOCH='1796601600')  # fixed date → same core.xml on every build
        subprocess.run(['pandoc', src, '-f', 'markdown', '-t', 'docx', '--number-sections',
                        f'--reference-doc={ref}', '-o', os.path.abspath(a.out)], check=True, env=env, cwd=tmp)
    postprocess(a.out)
    normalize_zip(a.out)
    print(f'{os.path.relpath(a.out, REPO)}: {len(figs)} рисунков, DRAFT в колонтитуле')
    return 0


if __name__ == '__main__':
    sys.exit(main())
