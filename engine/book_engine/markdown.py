"""Read and write a markdown manuscript: one file per section."""

from __future__ import annotations

import re
from pathlib import Path

import yaml
from yaml import YAMLError

from .model import BLOCK_KINDS, Block, Section
from .annotations import ParseError


FRONT_MATTER = re.compile(r"^---\s*\n(.*?)\n---\s*\n", re.S)
FENCE_OPEN = re.compile(r"^:::\s*([a-z]+)(?:\s+([A-Za-z0-9+#._/-]+))?\s*$")
_SLUG = re.compile(r"[^a-z0-9]+")


def slugify(value: str) -> str:
    slug = _SLUG.sub("-", value.lower()).strip("-")
    return slug or "section"


def split_front_matter(text: str, path: str = "") -> tuple[dict, str, int]:
    match = FRONT_MATTER.match(text)
    if not match:
        raise ParseError("markdown file needs --- frontmatter ---", path=path, line=1)
    try:
        meta = yaml.safe_load(match.group(1)) or {}
    except YAMLError as error:
        raise ParseError(f"bad frontmatter: {error}", path=path, line=1) from error
    if not isinstance(meta, dict):
        raise ParseError("frontmatter must be a mapping", path=path, line=1)
    line_offset = text.count("\n", 0, match.end()) + 1
    return meta, text[match.end():], line_offset


def parse_blocks(body: str, path: str = "", *, first_line: int = 1) -> tuple[str, list[Block]]:
    lines = body.splitlines()
    blocks: list[Block] = []
    intro = ""
    index = 0
    while index < len(lines):
        line = lines[index]
        if not line.strip():
            index += 1
            continue
        match = FENCE_OPEN.match(line)
        if not match:
            raise ParseError(
                f"text outside a block: {line!r}", path=path, line=first_line + index
            )
        kind = match.group(1)
        language = (match.group(2) or "").strip()
        if kind != "intro" and kind not in BLOCK_KINDS:
            raise ParseError(
                f"unknown block kind {kind!r}", path=path, line=first_line + index
            )
        content: list[str] = []
        index += 1
        while index < len(lines) and lines[index].strip() != ":::":
            content.append(lines[index])
            index += 1
        if index >= len(lines):
            raise ParseError(
                f"{kind} block has no closing :::", path=path, line=first_line + index
            )
        text = "\n".join(content).strip("\n")
        if kind == "intro":
            intro = text
        else:
            blocks.append(Block(kind, text, language))
        index += 1
    return intro, blocks


def parse_section_text(text: str, path: str = "") -> Section:
    meta, body, first_line = split_front_matter(text, path)
    kind = meta.get("kind")
    if not isinstance(kind, str) or not kind:
        raise ParseError("frontmatter needs a kind", path=path, line=1)
    intro, blocks = parse_blocks(body, path, first_line=first_line)
    try:
        section = Section(
            kind=kind,
            label=str(meta.get("label") or ""),
            title=str(meta.get("title") or ""),
            subtitle=str(meta.get("subtitle") or ""),
            note=str(meta.get("note") or ""),
            intro=intro,
            epigraph=str(meta.get("epigraph") or ""),
            epigraph_source=str(meta.get("epigraph_source") or ""),
            echo_source=str(meta.get("echo_source") or ""),
            topics=[str(t) for t in meta.get("topics") or []],
            tags=[str(t) for t in meta.get("tags") or []],
            blocks=blocks,
            source=path,
            order=float(meta.get("order") or 0.0),
        )
    except ValueError as error:
        raise ParseError(str(error), path=path, line=1) from error
    return section


def replace_frontmatter(text: str, updates: dict, path: str = "") -> str:
    """Change frontmatter keys, leaving the manuscript body untouched."""
    meta, _, _ = split_front_matter(text, path)
    for key, value in updates.items():
        if value in ("", None, []):
            meta.pop(key, None)
        else:
            meta[key] = value
    front = yaml.safe_dump(meta, sort_keys=False, allow_unicode=True, width=88)
    match = FRONT_MATTER.match(text)
    return f"---\n{front}---\n" + text[match.end():]


def parse_section(path: Path) -> Section:
    return parse_section_text(path.read_text(encoding="utf-8-sig"), str(path))


def order_of(section: Section, path: Path) -> float:
    if section.order:
        return section.order
    prefix = path.name.split("-", 1)[0]
    return float(prefix) if prefix.isdigit() else 0.0


def load_manuscript(root: Path) -> tuple[list[Section], list[Path]]:
    folder = root / "manuscript"
    if not folder.is_dir():
        raise ParseError("project has no manuscript/ folder", path=str(root))
    files = sorted(folder.glob("*.md"))
    if not files:
        raise ParseError("manuscript/ has no .md files", path=str(folder))
    sections: list[Section] = []
    for path in files:
        section = parse_section(path)
        section.order = order_of(section, path)
        sections.append(section)
    sections.sort(key=lambda s: (s.order, s.source))
    return sections, files


def render_section(section: Section, order: float) -> str:
    meta: dict = {"kind": section.kind, "order": order}
    for key in (
        "label",
        "title",
        "subtitle",
        "note",
        "epigraph",
        "epigraph_source",
        "echo_source",
    ):
        value = getattr(section, key)
        if value:
            meta[key] = value
    if section.topics:
        meta["topics"] = list(section.topics)
    if section.tags:
        meta["tags"] = list(section.tags)

    front = yaml.safe_dump(meta, sort_keys=False, allow_unicode=True, width=88)
    parts = [f"---\n{front}---\n"]
    if section.intro:
        parts.append("::: intro\n" + section.intro.rstrip("\n") + "\n:::\n")
    for block in section.blocks:
        info = f" {block.language}" if block.kind == "code" and block.language else ""
        parts.append(
            f"::: {block.kind}{info}\n" + block.text.rstrip("\n") + "\n:::\n"
        )
    return "\n".join(parts)


def section_filename(section: Section, order: float) -> str:
    name = section.title or section.label or section.kind
    return f"{int(order):02d}-{slugify(name)}.md"
