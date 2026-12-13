"""Render the front cover as one picture the build can place on page one."""

from __future__ import annotations

from pathlib import Path

from .config import Project, dimension_inches


def _colour(value: str) -> tuple[float, float, float]:
    """Turn #rrggbb into a value PyMuPDF understands, clamped."""
    text = (value or "").strip().lstrip("#")
    if len(text) == 3:
        text = "".join(char * 2 for char in text)
    if len(text) != 6:
        return (0.78, 0.20, 0.16)
    try:
        red, green, blue = (int(text[i : i + 2], 16) / 255 for i in (0, 2, 4))
    except ValueError:
        return (0.78, 0.20, 0.16)
    return (red, green, blue)


def _wrap(text: str, width: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    line = ""
    for word in words:
        trial = f"{line} {word}".strip()
        if len(trial) > width and line:
            lines.append(line)
            line = word
        else:
            line = trial
    if line:
        lines.append(line)
    return lines


def render_cover(project: Project, folder: Path) -> Path | None:
    """Draw title, author, and the picture (if any) at the trim size."""
    import pymupdf as fitz

    config = project.config
    cover = config.get("cover") or {}
    book = project.book
    width = dimension_inches(config["trim"]["width"], field_name="trim.width")
    height = dimension_inches(config["trim"]["height"], field_name="trim.height")

    image: Path | None = None
    if cover.get("image"):
        candidate = (project.root / str(cover["image"])).resolve()
        if candidate.is_file():
            image = candidate

    folder.mkdir(parents=True, exist_ok=True)
    target = folder / "cover-page.png"

    page_width = width * 72.0
    page_height = height * 72.0
    document = fitz.open()
    page = document.new_page(width=page_width, height=page_height)

    background = _colour(str(cover.get("background") or "#c8322a"))
    page.draw_rect(page.rect, color=None, fill=background)

    if image is not None:
        try:
            page.insert_image(page.rect, filename=str(image), keep_proportion=False)
        except Exception:
            pass
        # A quiet scrim keeps light type readable over any picture.
        page.draw_rect(page.rect, color=None, fill=(0.05, 0.05, 0.04), fill_opacity=0.28)

    ink = _colour(str(cover.get("ink") or "#fffaf3"))

    inset = page_width * 0.09
    title_size = max(16.0, min(34.0, page_width * 0.13))
    top = page_height * 0.11
    step = title_size * 1.28

    title = (book.title or "Untitled").strip()
    lines = _wrap(title, 18 if len(title) > 30 else 22)[:6]
    for index, line in enumerate(lines):
        page.insert_text(
            (inset, top + index * step + title_size),
            line,
            fontsize=title_size,
            fontname="tiro",
            color=ink,
        )

    if book.subtitle:
        sub_top = top + len(lines) * step + 6
        page.insert_text(
            (inset, sub_top + title_size * 0.42),
            book.subtitle,
            fontsize=title_size * 0.42,
            fontname="tiit",
            color=ink,
        )

    if book.author:
        page.insert_text(
            (inset, page_height * 0.87),
            book.author.upper(),
            fontsize=max(7.5, page_width * 0.028),
            fontname="helv",
            color=ink,
        )

    pixmap = page.get_pixmap(dpi=220)
    pixmap.save(str(target))
    document.close()
    return target
