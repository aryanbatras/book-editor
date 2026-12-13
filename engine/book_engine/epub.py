"""Write an EPUB from the same model the print build uses."""

from __future__ import annotations

import html
import re
import uuid
import zipfile
from pathlib import Path

from .config import Project
from .cover import render_cover
from .model import Section


def _inline(text: str) -> str:
    safe = html.escape(text)
    safe = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", safe)
    safe = re.sub(r"(^|[^*])\*([^*\n]+)\*", r"\1<em>\2</em>", safe)
    return safe


def _paragraphs(section: Section) -> str:
    parts: list[str] = []
    for block in section.blocks:
        text = block.text.rstrip()
        if not text.strip():
            continue
        if block.kind == "code":
            parts.append(f"<pre><code>{html.escape(text)}</code></pre>")
        elif block.kind in ("poem", "stanzas", "voice"):
            parts.append(f'<p class="verse">{_inline(text).replace(chr(10), "<br/>")}</p>')
        elif block.kind == "quote":
            parts.append(f"<blockquote><p>{_inline(text)}</p></blockquote>")
        elif block.kind == "heading":
            parts.append(f"<h3>{_inline(text)}</h3>")
        elif block.kind in ("list", "numbered"):
            tag = "ul" if block.kind == "list" else "ol"
            items = "".join(f"<li>{_inline(line)}</li>" for line in text.splitlines() if line.strip())
            parts.append(f"<{tag}>{items}</{tag}>")
        else:
            for piece in re.split(r"\n\s*\n", text):
                clean = piece.replace("\n", " ").strip()
                if clean:
                    parts.append(f"<p>{_inline(clean)}</p>")
    return "\n".join(parts)


def _chapter(section: Section, language: str) -> str:
    head: list[str] = []
    if section.label:
        head.append(f'<p class="label">{html.escape(section.label)}</p>')
    if section.title:
        head.append(f"<h2>{html.escape(section.title).replace(chr(10), '<br/>')}</h2>")
    if section.subtitle:
        head.append(f'<p class="subtitle">{html.escape(section.subtitle)}</p>')
    if section.epigraph:
        source = f"<cite>{html.escape(section.epigraph_source)}</cite>" if section.epigraph_source else ""
        head.append(f"<blockquote><p>{html.escape(section.epigraph)}</p>{source}</blockquote>")
    body = _paragraphs(section)
    return (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<!DOCTYPE html>\n'
        f'<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="{language}" lang="{language}">'
        f"<head><title>{html.escape(section.title or section.label or 'Untitled')}</title>"
        '<link rel="stylesheet" type="text/css" href="style.css"/></head><body>'
        f"<section>{''.join(head)}{body}</section></body></html>"
    )


CSS = """body{font-family:serif;line-height:1.55;margin:5% 7%;}
h2{font-weight:500;line-height:1.1;margin:1.6em 0 .5em;}
.label{font-family:sans-serif;font-size:.7em;letter-spacing:.16em;text-transform:uppercase;opacity:.6;margin:0 0 .8em;}
.subtitle{font-style:italic;opacity:.75;margin:0 0 1.4em;}
blockquote{margin:1.2em 2em;font-style:italic;}
blockquote cite{display:block;font-style:normal;font-size:.85em;opacity:.7;margin-top:.4em;}
.verse{white-space:pre-wrap;font-style:italic;margin:1em 0 1em 1.4em;}
pre{font-family:monospace;font-size:.85em;background:#f2f0eb;padding:.8em;overflow-x:auto;white-space:pre-wrap;}
p{margin:0 0 .2em;text-indent:1.2em;}
h2+p,.subtitle+p,blockquote+p,.verse,p:first-of-type{text-indent:0;}
.cover{margin:0;text-align:center;}
.cover img{max-width:100%;max-height:100%;}
"""


def write_epub(project: Project, out_path: Path) -> Path:
    book = project.book
    sections = [section for section in book.sections if section.kind != "front_matter"]
    identifier = f"urn:uuid:{uuid.uuid5(uuid.NAMESPACE_URL, project.root.name + book.title)}"
    language = book.language or "en"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    try:
        cover = render_cover(project, project.root / "out" / "epub-cover")
    except ImportError:
        cover = None
    files: list[str] = []
    for index, section in enumerate(sections, start=1):
        name = f"text-{index:03d}.xhtml"
        files.append(name)

    manifest = "\n".join(
        f'    <item id="c{index}" href="{name}" media-type="application/xhtml+xml"/>'
        for index, name in enumerate(files, start=1)
    )
    spine = "\n".join(f'    <itemref idref="c{index}"/>' for index in range(1, len(files) + 1))
    cover_meta = (
        '    <meta name="cover" content="cover-image"/>\n'
        '    <item id="cover-image" href="cover.png" media-type="image/png"/>\n'
        '    <item id="cover-page" href="cover.xhtml" media-type="application/xhtml+xml"/>\n'
        if cover
        else ""
    )
    cover_spine = '    <itemref idref="cover-page"/>\n' if cover else ""

    opf = f"""<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">{identifier}</dc:identifier>
    <dc:title>{html.escape(book.title or "Untitled")}</dc:title>
    <dc:language>{language}</dc:language>
    <dc:creator>{html.escape(book.author)}</dc:creator>
    <dc:description>{html.escape(project.config.get("description", "")) if project.config.get("description") else ""}</dc:description>
    <meta property="dcterms:modified">{__import__("datetime").datetime.now().strftime("%Y-%m-%dT%H:%M:%SZ")}</meta>
{cover_meta}  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="css" href="style.css" media-type="text/css"/>
{manifest}
  </manifest>
  <spine>
{cover_spine}{spine}
  </spine>
</package>
"""

    nav_items = "\n".join(
        f'      <li><a href="{name}">{html.escape(section.title or section.label or "Untitled")}</a></li>'
        for name, section in zip(files, sections)
    )
    nav = f"""<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="{language}">
<head><title>Contents</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body><nav epub:type="toc" id="toc"><h1>Contents</h1><ol>
{nav_items}
    </ol></nav></body></html>"""

    cover_page = (
        '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n'
        '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Cover</title>'
        '<link rel="stylesheet" type="text/css" href="style.css"/></head>'
        '<body class="cover"><img src="cover.png" alt="Cover"/></body></html>'
    )

    with zipfile.ZipFile(out_path, "w") as archive:
        archive.writestr("mimetype", "application/epub+zip", compress_type=zipfile.ZIP_STORED)
        archive.writestr(
            "META-INF/container.xml",
            '<?xml version="1.0" encoding="utf-8"?>\n'
            '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0">'
            '<rootfiles><rootfile full-path="OEBPS/content.opf" '
            'media-type="application/oebps-package+xml"/></rootfiles></container>',
        )
        archive.writestr("OEBPS/content.opf", opf)
        archive.writestr("OEBPS/nav.xhtml", nav)
        archive.writestr("OEBPS/style.css", CSS)
        for name, section in zip(files, sections):
            archive.writestr(f"OEBPS/{name}", _chapter(section, language))
        if cover:
            archive.write(cover, "OEBPS/cover.png")
            archive.writestr("OEBPS/cover.xhtml", cover_page)

    return out_path
