"""Lay out a book as DOCX and convert it to PDF with LibreOffice."""

from __future__ import annotations

import copy
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Inches, Pt, RGBColor

from .config import Project, dimension_inches
from .cover import render_cover
from .model import Block, Section


INK = RGBColor(0x00, 0x00, 0x00)
MUTED = RGBColor(0x33, 0x33, 0x33)
INLINE = re.compile(r"(\*\*.+?\*\*|\*.+?\*)")


class BuildError(RuntimeError):
    def __init__(self, message: str, *, code: str = "build_error", detail: str = "") -> None:
        self.message = message
        self.code = code
        self.detail = detail
        super().__init__(message)

    def to_dict(self) -> dict:
        return {"code": self.code, "message": self.message, "detail": self.detail}


# ---------------------------------------------------------------------------
# Geometry


class Geometry:
    def __init__(self, config: dict) -> None:
        trim = config["trim"]
        margins = config["margins"]
        self.page_w = dimension_inches(trim["width"], field_name="trim.width")
        self.page_h = dimension_inches(trim["height"], field_name="trim.height")
        self.top = dimension_inches(margins["top"], field_name="margins.top")
        self.bottom = dimension_inches(margins["bottom"], field_name="margins.bottom")
        self.inside = dimension_inches(margins["inside"], field_name="margins.inside")
        self.outside = dimension_inches(margins["outside"], field_name="margins.outside")
        self.gutter = dimension_inches(margins["gutter"], field_name="margins.gutter")
        self.text_w = self.page_w - self.inside - self.outside - self.gutter
        typography = config["typography"]
        self.body_font = typography["body_font"]
        self.display_font = typography["display_font"]
        self.body_size = typography["body_size"]
        self.body_leading = typography["body_leading"]
        self.poem_size = typography["poem_size"]
        self.first_indent = dimension_inches(
            typography.get("first_line_indent", "0.18in"), field_name="typography.first_line_indent"
        )
        self.ornament = typography.get("chapter_opening") == "ornament"
        if self.text_w <= 0:
            raise BuildError("margins and gutter leave no text width", code="invalid_geometry")


# ---------------------------------------------------------------------------
# Low-level DOCX helpers


def _set_run(run, *, font: str, size: float, italic: bool = False, bold: bool = False,
             small_caps: bool = False, spacing: float = 0.0, color: RGBColor = INK):
    run.font.name = font
    run.font.size = Pt(size)
    run.font.italic = italic
    run.font.bold = bold
    run.font.color.rgb = color
    rpr = run._element.get_or_add_rPr()
    fonts = rpr.find(qn("w:rFonts"))
    if fonts is None:
        fonts = OxmlElement("w:rFonts")
        rpr.insert(0, fonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        fonts.set(qn(attr), font)
    if small_caps:
        caps = OxmlElement("w:smallCaps")
        rpr.append(caps)
    if spacing:
        spacing_el = OxmlElement("w:spacing")
        spacing_el.set(qn("w:val"), str(int(spacing * 20)))
        rpr.append(spacing_el)


def _add_inline(paragraph, text: str, *, font: str, size: float, italic: bool = False,
                color: RGBColor = INK, spacing: float = 0.0) -> None:
    for chunk in INLINE.split(text):
        if not chunk:
            continue
        bold = chunk.startswith("**") and chunk.endswith("**") and len(chunk) > 4
        em = not bold and chunk.startswith("*") and chunk.endswith("*") and len(chunk) > 2
        inner = chunk[2:-2] if bold else (chunk[1:-1] if em else chunk)
        run = paragraph.add_run(inner)
        _set_run(run, font=font, size=size, italic=italic or em, bold=bold,
                 color=color, spacing=spacing)


def _para(container, text: str = "", *, font: str, size: float, italic: bool = False,
          bold: bool = False, align=None, space_before: float = 0.0,
          space_after: float = 0.0, line_spacing: float | None = None,
          first_indent: float = 0.0, left_indent: float = 0.0,
          right_indent: float = 0.0, small_caps: bool = False,
          spacing: float = 0.0, keep_with_next: bool = False,
          break_before: bool = False):
    paragraph = container.add_paragraph()
    fmt = paragraph.paragraph_format
    if break_before:
        fmt.page_break_before = True
    fmt.space_before = Pt(space_before)
    fmt.space_after = Pt(space_after)
    if line_spacing:
        fmt.line_spacing = line_spacing
    if first_indent:
        fmt.first_line_indent = Inches(first_indent)
    if left_indent:
        fmt.left_margin = Inches(left_indent)
    if right_indent:
        fmt.right_margin = Inches(right_indent)
    if align is not None:
        paragraph.alignment = align
    if keep_with_next:
        fmt.keep_with_next = True
    if text:
        for chunk in INLINE.split(text):
            if not chunk:
                continue
            is_bold = bold or (chunk.startswith("**") and chunk.endswith("**") and len(chunk) > 4)
            is_em = italic or (not is_bold and chunk.startswith("*") and chunk.endswith("*") and len(chunk) > 2)
            inner = chunk[2:-2] if chunk.startswith("**") and chunk.endswith("**") and len(chunk) > 4 else (
                chunk[1:-1] if chunk.startswith("*") and chunk.endswith("*") and len(chunk) > 2 else chunk
            )
            run = paragraph.add_run(inner)
            _set_run(run, font=font, size=size, italic=is_em, bold=is_bold,
                     small_caps=small_caps, spacing=spacing)
    return paragraph


def _enable_even_odd(doc: Document) -> None:
    settings = doc.settings.element
    if settings.find(qn("w:evenAndOddHeaders")) is None:
        settings.append(OxmlElement("w:evenAndOddHeaders"))


def _enable_mirror_margins(doc: Document) -> None:
    settings = doc.settings.element
    if settings.find(qn("w:mirrorMargins")) is not None:
        return
    mirror = OxmlElement("w:mirrorMargins")
    zoom = settings.find(qn("w:zoom"))
    if zoom is not None:
        zoom.addnext(mirror)
    else:
        settings.insert(0, mirror)


def _configure_section(section, geometry: Geometry) -> None:
    section.page_width = Inches(geometry.page_w)
    section.page_height = Inches(geometry.page_h)
    section.left_margin = Inches(geometry.inside)
    section.right_margin = Inches(geometry.outside)
    section.top_margin = Inches(geometry.top)
    section.bottom_margin = Inches(geometry.bottom)
    section.header_distance = Inches(0.35)
    section.footer_distance = Inches(0.35)
    section.gutter = Inches(geometry.gutter)


def _clear_footer(footer) -> None:
    for paragraph in footer.paragraphs:
        for run in list(paragraph.runs):
            run._element.getparent().remove(run._element)


def _page_field(paragraph, font: str, size: float) -> None:
    field = OxmlElement("w:fldSimple")
    field.set(qn("w:instr"), " PAGE ")
    run = OxmlElement("w:r")
    rpr = OxmlElement("w:rPr")
    fonts = OxmlElement("w:rFonts")
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        fonts.set(qn(attr), font)
    rpr.append(fonts)
    size_el = OxmlElement("w:sz")
    size_el.set(qn("w:val"), str(int(size * 2)))
    rpr.append(size_el)
    run.append(rpr)
    text = OxmlElement("w:t")
    text.text = "1"
    run.append(text)
    field.append(run)
    paragraph._p.append(field)


def _set_page_numbers(section, start: int | None = None) -> None:
    if start is None:
        return
    pg = section._sectPr.find(qn("w:pgNumType"))
    if pg is None:
        pg = OxmlElement("w:pgNumType")
        section._sectPr.append(pg)
    pg.set(qn("w:start"), str(start))


def _footers(section, geometry: Geometry, *, title: str) -> None:
    section.footer.is_linked_to_previous = False
    section.even_page_footer.is_linked_to_previous = False

    odd = section.footer.paragraphs[0]
    _clear_footer(section.footer)
    odd.paragraph_format.space_before = Pt(0)
    odd.paragraph_format.space_after = Pt(0)
    odd.paragraph_format.tab_stops.add_tab_stop(
        Inches(geometry.text_w), WD_TAB_ALIGNMENT.RIGHT
    )
    run = odd.add_run(title)
    _set_run(run, font=geometry.body_font, size=7.4, small_caps=True, spacing=0.6)
    odd.add_run("\t")
    _page_field(odd, geometry.body_font, 8.0)

    even = section.even_page_footer.paragraphs[0]
    _clear_footer(section.even_page_footer)
    even.paragraph_format.space_before = Pt(0)
    even.paragraph_format.space_after = Pt(0)
    even.paragraph_format.tab_stops.add_tab_stop(
        Inches(geometry.text_w), WD_TAB_ALIGNMENT.RIGHT
    )
    _page_field(even, geometry.body_font, 8.0)
    run = even.add_run("\t" + title)
    _set_run(run, font=geometry.body_font, size=7.4, small_caps=True, spacing=0.6)


def _no_borders(table) -> None:
    tbl_pr = table._tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        element = OxmlElement(f"w:{edge}")
        element.set(qn("w:val"), "nil")
        borders.append(element)
    tbl_pr.insert_element_before(borders, "w:shd", "w:tblLayout", "w:tblCellMar", "w:tblLook")


# ---------------------------------------------------------------------------
# Block layout


def _paragraphs(text: str) -> list[str]:
    return [part.strip() for part in re.split(r"\n\s*\n", text.strip()) if part.strip()]


def _prose(doc, text: str, config: dict, geometry: Geometry, *, first: bool = False,
           italic: bool = False) -> bool:
    for index, part in enumerate(_paragraphs(text)):
        indent = 0.0 if (first and index == 0) else geometry.first_indent
        _para(
            doc,
            part.replace("\n", " "),
            font=geometry.body_font,
            size=geometry.body_size,
            italic=italic,
            line_spacing=geometry.body_leading,
            first_indent=indent,
            space_after=0,
        )
    return False


def _poem(doc, text: str, geometry: Geometry) -> None:
    for stanza in _paragraphs(text):
        lines = [line for line in stanza.split("\n")]
        paragraph = _para(
            doc,
            "",
            font=geometry.body_font,
            size=geometry.poem_size,
            line_spacing=1.18,
            space_after=6,
        )
        for index, line in enumerate(lines):
            stripped = line.strip()
            indent = 0.0
            if line.startswith("  "):
                indent = 0.22
            if indent:
                paragraph.paragraph_format.left_indent = Inches(indent)
            _add_inline(paragraph, stripped, font=geometry.body_font, size=geometry.poem_size)
            if index < len(lines) - 1:
                paragraph.add_run().add_break()


def _quote(doc, text: str, geometry: Geometry) -> None:
    for part in _paragraphs(text):
        _para(
            doc,
            part.replace("\n", " "),
            font=geometry.body_font,
            size=geometry.body_size - 0.4,
            italic=True,
            left_indent=0.32,
            right_indent=0.32,
            line_spacing=geometry.body_leading,
            space_after=6,
        )


def _list(doc, text: str, geometry: Geometry, *, numbered: bool = False) -> None:
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    for index, line in enumerate(lines, start=1):
        marker = f"{index}. " if numbered else "\u2014  "
        _para(
            doc,
            marker + line,
            font=geometry.body_font,
            size=geometry.body_size,
            line_spacing=geometry.body_leading,
            left_indent=0.26,
            space_after=2,
        )


def _twocol(doc, text: str, geometry: Geometry) -> None:
    parts = _paragraphs(text) or [text.strip()]
    half = max(1, (len(parts) + 1) // 2)
    columns = [parts[:half], parts[half:]]
    table = doc.add_table(rows=1, cols=2)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    _no_borders(table)
    col_w = geometry.text_w / 2
    for grid_column in table.columns:
        grid_column.width = Inches(col_w)
    for cell, chunks in zip(table.rows[0].cells, columns):
        cell.width = Inches(col_w)
        for chunk in chunks:
            paragraph = cell.paragraphs[0] if not cell.paragraphs[0].text else cell.add_paragraph()
            paragraph.paragraph_format.space_before = Pt(0)
            paragraph.paragraph_format.space_after = Pt(6)
            paragraph.paragraph_format.line_spacing = 1.18
            lines = chunk.split("\n")
            for index, line in enumerate(lines):
                _add_inline(paragraph, line, font=geometry.body_font, size=geometry.poem_size)
                if index < len(lines) - 1:
                    paragraph.add_run().add_break()
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(0)


def _code(doc, block: Block, geometry: Geometry) -> None:
    """A code block is literal: no inline parsing, spaces kept, one line each."""
    size = max(7.0, geometry.body_size - 1.0)
    lines = block.text.replace("\t", "    ").split("\n")
    for index, line in enumerate(lines):
        paragraph = doc.add_paragraph()
        fmt = paragraph.paragraph_format
        fmt.space_before = Pt(0)
        fmt.space_after = Pt(0)
        fmt.line_spacing = 1.06
        fmt.left_indent = Inches(0.14)
        fmt.right_indent = Inches(0.14)
        fmt.first_line_indent = Inches(0)
        fmt.keep_together = True
        if index < len(lines) - 1:
            fmt.keep_with_next = True
        run = paragraph.add_run(line if line else " ")
        run.font.name = "Courier New"
        run.font.size = Pt(size)
        run.font.color.rgb = RGBColor(0x22, 0x22, 0x22)
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(0)
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.line_spacing = 0.7


def _block(doc, block: Block, config: dict, geometry: Geometry, *, first: bool = False) -> bool:
    if block.kind == "prose":
        return _prose(doc, block.text, config, geometry, first=first)
    if block.kind == "code":
        _code(doc, block, geometry)
        return False
    if block.kind == "poem" or block.kind == "stanzas":
        _poem(doc, block.text, geometry)
    elif block.kind == "quote":
        _quote(doc, block.text, geometry)
    elif block.kind == "list":
        _list(doc, block.text, geometry)
    elif block.kind == "numbered":
        _list(doc, block.text, geometry, numbered=True)
    elif block.kind == "twocol":
        _twocol(doc, block.text, geometry)
    elif block.kind == "voice":
        _prose(doc, block.text, config, geometry, first=first, italic=True)
    elif block.kind == "heading":
        _para(doc, block.text, font=geometry.body_font, size=geometry.body_size + 1,
              bold=True, small_caps=True, space_before=10, space_after=4)
    return False


# ---------------------------------------------------------------------------
# Section layout


def _opening(doc, section: Section, config: dict, geometry: Geometry) -> None:
    label = section.label.strip()
    title = section.title.strip().replace(" // ", "\n")
    subtitle = section.subtitle.strip()
    pending = {"break": True}

    def opening(text: str, **kwargs) -> None:
        _para(doc, text, break_before=pending["break"], **kwargs)
        pending["break"] = False

    if section.kind in ("part", "division"):
        for _ in range(12):
            opening("", font=geometry.body_font, size=geometry.body_size)
        if label:
            opening(label, font=geometry.body_font, size=9,
                    align=WD_ALIGN_PARAGRAPH.CENTER, small_caps=True,
                    spacing=1.8, space_after=10)
        if geometry.ornament:
            opening("\u2766", font=geometry.display_font, size=12,
                    align=WD_ALIGN_PARAGRAPH.CENTER, space_after=10)
        if title:
            for line in title.split("\n"):
                opening(line, font=geometry.display_font, size=20,
                        align=WD_ALIGN_PARAGRAPH.CENTER, line_spacing=1.05, space_after=2)
        if section.note:
            opening(section.note, font=geometry.body_font, size=9, italic=True,
                    align=WD_ALIGN_PARAGRAPH.CENTER, space_before=12)
        if pending["break"]:
            opening("", font=geometry.body_font, size=1)
        return

    for _ in range(2):
        opening("", font=geometry.body_font, size=geometry.body_size)
    if label:
        opening(label, font=geometry.body_font, size=8.6,
                align=WD_ALIGN_PARAGRAPH.CENTER, small_caps=True, spacing=1.6,
                space_before=22, space_after=8, keep_with_next=True)
    if geometry.ornament and section.kind in ("chapter", "prologue"):
        opening("\u2766", font=geometry.display_font, size=11,
                align=WD_ALIGN_PARAGRAPH.CENTER, space_after=6, keep_with_next=True)
    if title:
        for line in title.split("\n"):
            opening(line, font=geometry.display_font, size=16.5,
                    align=WD_ALIGN_PARAGRAPH.CENTER, line_spacing=1.06,
                    space_after=2, keep_with_next=True)
    if subtitle:
        opening(subtitle, font=geometry.body_font, size=9.5, italic=True,
                align=WD_ALIGN_PARAGRAPH.CENTER, space_before=4, space_after=6,
                keep_with_next=True)
    if section.epigraph:
        opening(section.epigraph, font=geometry.body_font, size=9.2, italic=True,
                align=WD_ALIGN_PARAGRAPH.CENTER, space_before=12, space_after=2,
                left_indent=0.5, right_indent=0.5, keep_with_next=True)
        if section.epigraph_source:
            opening("\u2014 " + section.epigraph_source, font=geometry.body_font,
                    size=8.4, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=10)
    if section.topics:
        opening(" \u00b7 ".join(section.topics), font=geometry.body_font, size=8.2,
                align=WD_ALIGN_PARAGRAPH.CENTER, spacing=0.4, space_before=6, space_after=10)
    if section.note:
        opening(section.note, font=geometry.body_font, size=9, italic=True,
                align=WD_ALIGN_PARAGRAPH.CENTER, space_after=8)
    if pending["break"]:
        opening("", font=geometry.body_font, size=1)
    _para(doc, "", font=geometry.body_font, size=geometry.body_size * 0.4, space_after=0)


def _piece_heading(doc, section: Section, geometry: Geometry) -> None:
    _para(doc, section.title or section.label, font=geometry.display_font, size=12,
          space_before=18, space_after=6, line_spacing=1.05, keep_with_next=True)
    if section.subtitle:
        _para(doc, section.subtitle, font=geometry.body_font, size=9, italic=True,
              space_after=6, keep_with_next=True)


def _contents_entries(doc, sections: list[Section], geometry: Geometry,
                      numbers: dict[int, int] | None) -> None:
    _para(doc, "Contents", font=geometry.display_font, size=18, space_after=18)
    entries = [
        (index, section) for index, section in enumerate(sections)
        if section.kind in ("division", "part", "chapter", "prologue", "practice", "piece")
    ]
    # A long book lists its chapters, not every piece inside them.
    if len(entries) > 60:
        entries = [(i, s) for i, s in entries if s.kind != "piece"]
    for index, section in entries:
        heading = section.heading.replace(" // ", " ")
        if section.label and section.title:
            heading = f"{section.label}  {section.title.replace(' // ', ' ')}"
        if not heading:
            continue
        if section.kind in ("part", "division"):
            indent, before = 0.0, 10.0
        elif section.kind in ("piece", "practice"):
            indent, before = 0.28, 0.0
        else:
            indent, before = 0.12, 0.0
        paragraph = _para(
            doc,
            heading,
            font=geometry.body_font,
            size=9.4 if section.kind in ("part", "division") else 9.2,
            left_indent=indent,
            space_before=before,
            space_after=5,
        )
        paragraph.paragraph_format.tab_stops.add_tab_stop(
            Inches(geometry.text_w), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS
        )
        number = numbers.get(index) if numbers else None
        paragraph.add_run("\t" + (str(number) if number else ""))


def write_docx(
    project: Project,
    path: Path,
    *,
    page_numbers: dict[int, int] | None = None,
) -> None:
    config = project.config
    book = project.book
    geometry = Geometry(config)
    document = Document()

    _enable_mirror_margins(document)
    _enable_even_odd(document)

    normal = document.styles["Normal"]
    normal.font.name = geometry.body_font
    normal.font.size = Pt(geometry.body_size)
    normal.font.color.rgb = INK
    normal.paragraph_format.space_before = Pt(0)
    normal.paragraph_format.space_after = Pt(0)
    normal.paragraph_format.line_spacing = geometry.body_leading
    rpr = normal.element.get_or_add_rPr()
    fonts = rpr.find(qn("w:rFonts"))
    if fonts is None:
        fonts = OxmlElement("w:rFonts")
        rpr.insert(0, fonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        fonts.set(qn(attr), geometry.body_font)

    # Front cover: one picture at the exact trim size, with no margins.
    try:
        cover_png = render_cover(project, project.root / "out")
    except ImportError:
        cover_png = None
    if cover_png:
        cover_section = document.sections[0]
        cover_section.page_width = Inches(geometry.page_w)
        cover_section.page_height = Inches(geometry.page_h)
        cover_section.left_margin = Inches(0)
        cover_section.right_margin = Inches(0)
        cover_section.top_margin = Inches(0)
        cover_section.bottom_margin = Inches(0)
        cover_section.header_distance = Inches(0)
        cover_section.footer_distance = Inches(0)
        cover_section.gutter = Inches(0)
        holder = document.add_paragraph()
        holder.paragraph_format.space_before = Pt(0)
        holder.paragraph_format.space_after = Pt(0)
        holder.paragraph_format.line_spacing = 1.0
        picture = holder.add_run().add_picture(
            str(cover_png), width=Inches(geometry.page_w), height=Inches(geometry.page_h)
        )
        _float_on_page(picture)
        first_section = document.add_section(WD_SECTION.NEW_PAGE)
    else:
        first_section = document.sections[0]
    _configure_section(first_section, geometry)
    _clear_footer(first_section.footer)
    _clear_footer(first_section.even_page_footer)

    # Title page
    for _ in range(7):
        _para(document, "", font=geometry.body_font, size=geometry.body_size)
    _para(document, book.title, font=geometry.display_font, size=25,
          align=WD_ALIGN_PARAGRAPH.CENTER, line_spacing=1.05, space_after=10)
    if book.subtitle:
        _para(document, book.subtitle, font=geometry.display_font, size=12.5, italic=True,
              align=WD_ALIGN_PARAGRAPH.CENTER, space_after=18)
    if book.author:
        _para(document, book.author, font=geometry.body_font, size=10.5,
              align=WD_ALIGN_PARAGRAPH.CENTER, small_caps=True, spacing=1.6)
    if book.edition:
        _para(document, book.edition, font=geometry.body_font, size=8.6,
              align=WD_ALIGN_PARAGRAPH.CENTER, space_before=8)

    # Copyright page
    if config["front_matter"].get("copyright"):
        for i in range(14):
            _para(document, "", font=geometry.body_font, size=geometry.body_size,
                  break_before=(i == 0))
        text = config["front_matter"].get("copyright_text") or ""
        if not text:
            text = f"{book.title}"
            if book.edition:
                text += f"\n{book.edition}"
            text += "\nAll rights reserved."
        for line in text.splitlines():
            _para(document, line.strip(), font=geometry.body_font, size=8,
                  align=WD_ALIGN_PARAGRAPH.CENTER, space_after=3)

    dedication = config["front_matter"].get("dedication") or ""
    if dedication:
        for i in range(10):
            _para(document, "", font=geometry.body_font, size=geometry.body_size,
                  break_before=(i == 0))
        for line in dedication.splitlines():
            _para(document, line.strip(), font=geometry.display_font, size=11.5, italic=True,
                  align=WD_ALIGN_PARAGRAPH.CENTER, space_after=4)

    if config["front_matter"].get("contents"):
        _para(document, "", font=geometry.body_font, size=1, break_before=True)
        _contents_entries(document, book.sections, geometry, page_numbers)

    # Body
    body = document.add_section(WD_SECTION.NEW_PAGE)
    _configure_section(body, geometry)
    _set_page_numbers(body, 1)
    _footers(body, geometry, title=book.title)

    for index, section in enumerate(book.sections):
        if section.kind == "front_matter":
            continue
        if section.kind in ("part", "division", "chapter", "prologue", "practice"):
            _opening(document, section, config, geometry)
            first_block = True
        elif section.kind == "piece":
            if not _is_at_page_start(document):
                _para(document, "", font=geometry.body_font, size=geometry.body_size, space_before=4)
            _piece_heading(document, section, geometry)
            first_block = True
        elif section.kind == "versepart":
            _para(document, section.title, font=geometry.body_font, size=10.5, italic=True,
                  align=WD_ALIGN_PARAGRAPH.CENTER, space_before=16, space_after=8,
                  keep_with_next=True)
            first_block = False
        elif section.kind == "section":
            _para(document, section.title, font=geometry.body_font, size=11, bold=True,
                  small_caps=True, space_before=14, space_after=4, keep_with_next=True)
            first_block = True
        elif section.kind == "subhead":
            _para(document, section.title, font=geometry.body_font, size=9.6, bold=True,
                  space_before=10, space_after=3, keep_with_next=True)
            first_block = True
        elif section.kind == "note":
            _para(document, section.title, font=geometry.body_font, size=8.8, italic=True,
                  space_before=10, space_after=4)
            first_block = False
        else:
            first_block = True

        if section.intro:
            _prose(document, section.intro, config, geometry, first=first_block)
            first_block = False
        for block in section.blocks:
            _block(document, block, config, geometry, first=first_block)
            first_block = False

    document.core_properties.title = book.title
    document.core_properties.author = book.author
    document.core_properties.language = book.language
    document.save(path)


def _float_on_page(picture) -> None:
    """Pin the cover to the page corner, behind the text, so it bleeds."""
    inline = picture._inline
    drawing = inline.getparent()
    extent = inline.find(qn("wp:extent"))
    cx = extent.get("cx")
    cy = extent.get("cy")
    anchor = parse_xml(
        f'<wp:anchor {nsdecls("wp", "a", "pic", "r")} distT="0" distB="0" distL="0" '
        f'distR="0" simplePos="0" relativeHeight="1" behindDoc="1" locked="0" '
        f'layoutInCell="1" allowOverlap="1">'
        f'<wp:simplePos x="0" y="0"/>'
        f'<wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH>'
        f'<wp:positionV relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionV>'
        f'<wp:extent cx="{cx}" cy="{cy}"/>'
        f'<wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/>'
        f"</wp:anchor>"
    )
    for tag in ("wp:docPr", "wp:cNvGraphicFramePr", "a:graphic"):
        child = inline.find(qn(tag))
        if child is not None:
            anchor.append(copy.deepcopy(child))
    drawing.replace(inline, anchor)


def _is_at_page_start(document) -> bool:
    body = document.element.body
    paragraphs = [p for p in body.iterchildren(qn("w:p"))]
    if not paragraphs:
        return True
    last = paragraphs[-1]
    for node in last.iter():
        if node.tag == qn("w:br") and node.get(qn("w:type")) == "page":
            return True
    return False


# ---------------------------------------------------------------------------
# PDF


def soffice_path() -> str | None:
    found = shutil.which("soffice") or shutil.which("libreoffice")
    if found:
        return found
    mac = Path("/Applications/LibreOffice.app/Contents/MacOS/soffice")
    return str(mac) if mac.exists() else None


def convert_pdf(docx_path: Path) -> Path:
    binary = soffice_path()
    if not binary:
        raise BuildError(
            "LibreOffice (soffice) was not found, so no PDF was made",
            code="no_libreoffice",
        )
    profile = Path(tempfile.mkdtemp(prefix="book-editor-lo-"))
    command = [
        binary,
        "--headless",
        f"-env:UserInstallation={profile.as_uri()}",
        "--convert-to",
        "pdf",
        "--outdir",
        str(docx_path.parent),
        str(docx_path),
    ]
    result = subprocess.run(command, capture_output=True, text=True, timeout=300)
    pdf_path = docx_path.with_suffix(".pdf")
    if result.returncode != 0 or not pdf_path.exists():
        raise BuildError(
            "LibreOffice could not convert the DOCX to PDF",
            code="pdf_failed",
            detail=(result.stderr or result.stdout).strip()[-800:],
        )
    shutil.rmtree(profile, ignore_errors=True)
    return pdf_path


def _norm(text: str) -> str:
    text = text.replace("\u2019", "'").replace("\u201c", '"').replace("\u201d", '"')
    return re.sub(r"\s+", " ", text).strip().lower()


def _squash(text: str) -> str:
    """Match headings across line wraps, letter spacing, and small caps."""
    return re.sub(r"[^a-z0-9]", "", _norm(text))


def pdf_page_numbers(pdf_path: Path, sections: list[Section], config: dict) -> tuple[dict[int, int], int]:
    import pymupdf as fitz

    document = fitz.open(pdf_path)
    try:
        pages = [_norm(page.get_text()) for page in document]
        squashed = [_squash(page) for page in pages]

        contents_at = None
        if config["front_matter"].get("contents"):
            contents_at = next((i for i, text in enumerate(pages) if text.startswith("contents")), None)

        first_heading = _squash(
            next((s.heading for s in sections if s.heading and s.kind != "front_matter"), "")
        )
        body_start = None
        for index, text in enumerate(squashed):
            if contents_at is not None and index <= contents_at:
                continue
            if first_heading and first_heading in text:
                body_start = index
                break
        if body_start is None:
            body_start = (contents_at + 2) if contents_at is not None else 0

        numbers: dict[int, int] = {}
        cursor = body_start
        for index, section in enumerate(sections):
            heading = _squash(section.heading)
            if not heading or section.kind == "front_matter":
                continue
            for page_index in range(cursor, len(pages)):
                if heading in squashed[page_index]:
                    numbers[index] = page_index - body_start + 1
                    cursor = page_index
                    break
        return numbers, len(pages)
    finally:
        document.close()


def fix_trim(pdf_path: Path, geometry: Geometry) -> None:
    import pymupdf as fitz

    document = fitz.open(pdf_path)
    try:
        width = geometry.page_w * 72.0
        height = geometry.page_h * 72.0
        for page in document:
            page.set_mediabox(fitz.Rect(0, 0, width, height))
            page.set_cropbox(fitz.Rect(0, 0, width, height))
        document.saveIncr()
    finally:
        document.close()


def build(project: Project, *, formats: str = "both") -> dict:
    if formats not in ("docx", "pdf", "both"):
        raise BuildError("formats must be docx, pdf, or both", code="invalid_format")
    geometry = Geometry(project.config)
    out = project.root / "out"
    out.mkdir(parents=True, exist_ok=True)
    basename = project.config["output"]["basename"]
    docx_path = out / f"{basename}.docx"
    warnings: list[str] = []

    write_docx(project, docx_path)
    pdf_path: Path | None = None
    pages: int | None = None

    if formats in ("pdf", "both"):
        if not soffice_path():
            warnings.append("PDF skipped: LibreOffice (soffice) was not found.")
            if formats == "pdf":
                write_docx(project, docx_path)
                return {
                    "docx": str(docx_path),
                    "pdf": None,
                    "pages": None,
                    "warnings": warnings,
                }
        else:
            pdf_path = convert_pdf(docx_path)
            numbers, pages = pdf_page_numbers(pdf_path, project.book.sections, project.config)
            docx_path.unlink()
            write_docx(project, docx_path, page_numbers=numbers)
            pdf_path = convert_pdf(docx_path)
            _, pages = pdf_page_numbers(pdf_path, project.book.sections, project.config)
            fix_trim(pdf_path, geometry)

    preview: list[str] = []
    if pdf_path and pdf_path.exists():
        preview = write_previews(pdf_path, out / "preview")

    return {
        "docx": str(docx_path),
        "pdf": str(pdf_path) if pdf_path else None,
        "pages": pages,
        "warnings": warnings,
        "preview": preview,
    }


def write_previews(pdf_path: Path, folder: Path, *, limit: int = 60, dpi: int = 100) -> list[str]:
    """Small PNG of each page, so the app can show the real type."""
    import pymupdf as fitz

    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob("page-*.png"):
        old.unlink()
    names: list[str] = []
    with fitz.open(pdf_path) as document:
        for index, page in enumerate(document):
            if index >= limit:
                break
            pixmap = page.get_pixmap(dpi=dpi)
            name = f"page-{index + 1:03d}.png"
            pixmap.save(str(folder / name))
            names.append(name)
    return names


def doctor() -> dict:
    binary = soffice_path()
    fonts: dict[str, str] = {}
    for name in ("Charter", "Baskerville"):
        fonts[name] = _font_status(name)
    return {
        "python": f"{os.sys.version_info.major}.{os.sys.version_info.minor}.{os.sys.version_info.micro}",
        "libreoffice": binary,
        "fonts": fonts,
        "pymupdf": _module_status("fitz"),
        "docx": _module_status("docx"),
    }


def _module_status(name: str) -> str:
    try:
        module = __import__(name)
        return getattr(module, "__version__", "installed")
    except Exception:
        return "missing"


def _font_status(name: str) -> str:
    binary = shutil.which("fc-match")
    if binary:
        result = subprocess.run([binary, name], capture_output=True, text=True, timeout=10)
        found = result.stdout.strip()
        return found if found else "missing"
    for folder in (
        Path("/System/Library/Fonts"),
        Path("/System/Library/Fonts/Supplemental"),
        Path("/Library/Fonts"),
        Path.home() / "Library" / "Fonts",
    ):
        if folder.is_dir():
            for path in folder.iterdir():
                if name.lower() in path.stem.lower():
                    return path.name
    return "unknown"
