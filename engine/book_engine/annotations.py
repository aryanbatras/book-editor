"""Read and write the @@ annotation source format."""

from __future__ import annotations

from pathlib import Path

from .model import Block, Section


BLOCK_MARKERS = {
    "@@PROSE": "prose",
    "@@PASSAGE": "prose",
    "@@LONGFORM": "prose",
    "@@JOURNAL": "prose",
    "@@VERSE": "poem",
    "@@HEADING": "heading",
    "@@POEM": "poem",
    "@@TWOCOL": "twocol",
    "@@QUOTE": "quote",
    "@@VOICE": "voice",
    "@@LIST": "list",
    "@@NUMBERED": "numbered",
    "@@STANZAS": "stanzas",
    "@@CLOSING": "heading",
    "@@CODE": "code",
    "@@SNIPPET": "code",
}

KIND_MARKERS = {
    "prose": "@@PROSE",
    "poem": "@@POEM",
    "quote": "@@QUOTE",
    "list": "@@LIST",
    "numbered": "@@NUMBERED",
    "stanzas": "@@STANZAS",
    "twocol": "@@TWOCOL",
    "voice": "@@VOICE",
    "heading": "@@HEADING",
    "code": "@@CODE",
}

STRUCTURAL_PREFIXES = (
    "@@PROLOGUE|",
    "@@CHAPTER|",
    "@@DIVISION|",
    "@@PART|",
    "@@PIECE|",
    "@@PRACTICE|",
    "@@SECTION|",
    "@@SUBHEAD|",
    "@@VERSEPART|",
    "@@NOTE|",
)


class ParseError(ValueError):
    def __init__(self, message: str, *, path: str = "", line: int = 0) -> None:
        self.message = message
        self.path = path
        self.line = line
        location = f"{path}:{line}" if path and line else (path or str(line))
        super().__init__(f"{location}: {message}" if location else message)

    def to_dict(self) -> dict:
        return {
            "code": "parse_error",
            "message": self.message,
            "path": self.path,
            "line": self.line,
        }


def _read_block(
    lines: list[str], start: int, marker: str, path: str = ""
) -> tuple[str, int]:
    body: list[str] = []
    index = start + 1
    while index < len(lines) and lines[index].strip() != "@@END":
        body.append(lines[index])
        index += 1
    if index >= len(lines):
        raise ParseError(f"{marker} has no @@END", path=path, line=start + 1)
    return "\n".join(body).strip("\n"), index + 1


def _canonical(kind: str, text: str) -> str:
    """Prose lines are paragraphs; poems keep their line structure."""
    if kind in ("prose", "quote", "voice"):
        lines = [line.strip() for line in text.splitlines() if line.strip()]
        return "\n\n".join(lines)
    return text


def split_annotations(text: str, path: str = "") -> list[Section]:
    lines = text.splitlines()
    sections: list[Section] = []
    current: Section | None = None
    index = 0

    def push(section: Section) -> None:
        nonlocal current
        sections.append(section)
        current = section

    while index < len(lines):
        line = lines[index]
        if not line.strip():
            index += 1
            continue

        if line.startswith(("@@CHAPTER|", "@@PROLOGUE|")):
            parts = line[2:].split("|", 3)
            kind = "prologue" if parts[0] == "PROLOGUE" else "chapter"
            section = Section(
                kind=kind,
                label=parts[1] if len(parts) > 1 else "",
                title=parts[2] if len(parts) > 2 else "",
                subtitle=parts[3] if len(parts) > 3 else "",
            )
            index += 1
            while index < len(lines) and not lines[index].strip():
                index += 1
            if index < len(lines) and lines[index] == "@@INTRO":
                section.intro, index = _read_block(lines, index, "@@INTRO", path)
            push(section)
            continue

        if line.startswith("@@TOPICS|"):
            if current is None:
                raise ParseError("@@TOPICS before any chapter", path=path, line=index + 1)
            current.topics.append(line[len("@@TOPICS|"):])
            index += 1
            continue

        if line.startswith("@@EPIGRAPH|"):
            parts = line.split("|", 2)
            if current is None:
                raise ParseError("@@EPIGRAPH before any chapter", path=path, line=index + 1)
            current.epigraph = parts[1] if len(parts) > 1 else ""
            current.epigraph_source = parts[2] if len(parts) > 2 else ""
            index += 1
            continue

        if line.startswith("@@DIVISION|") or line.startswith("@@PART|"):
            parts = line[2:].split("|")
            push(Section(
                kind="division" if parts[0] == "DIVISION" else "part",
                label=parts[1] if len(parts) > 1 else "",
                title=parts[2] if len(parts) > 2 else "",
            ))
            index += 1
            continue

        if line.startswith(("@@PIECE|", "@@PRACTICE|")):
            kind = "piece" if line.startswith("@@PIECE|") else "practice"
            push(Section(kind=kind, title=line.split("|", 1)[1]))
            index += 1
            continue

        if line.startswith("@@ECHO|"):
            source = line.split("|", 1)[1]
            body, index = _read_block(lines, index, "@@ECHO", path)
            if current is None:
                raise ParseError("@@ECHO before any piece", path=path, line=index)
            current.echo_source = source
            current.blocks.append(Block("prose", _canonical("prose", body)))
            continue

        single = {
            "@@SECTION|": "section",
            "@@SUBHEAD|": "subhead",
            "@@VERSEPART|": "versepart",
            "@@NOTE|": "note",
        }
        matched = next((key for key in single if line.startswith(key)), None)
        if matched:
            push(Section(kind=single[matched], title=line.split("|", 1)[1]))
            index += 1
            continue

        marker = line.split("|", 1)[0] if line.startswith(("@@CODE|", "@@SNIPPET|")) else line
        if marker in BLOCK_MARKERS:
            body, index = _read_block(lines, index, marker, path)
            kind = BLOCK_MARKERS[marker]
            language = line.split("|", 1)[1].strip() if "|" in line else ""
            block = Block(kind, _canonical(kind, body), language)
            if current is None:
                push(Section(kind="section", blocks=[block]))
            else:
                current.blocks.append(block)
            continue

        if line == "@@END":
            index += 1
            continue

        raise ParseError(
            f"unknown marker or text outside a block: {line!r}", path=path, line=index + 1
        )

    return sections


def read_annotations(path: Path) -> list[Section]:
    try:
        text = path.read_text(encoding="utf-8-sig")
    except OSError as error:
        raise ParseError(str(error), path=str(path)) from error
    return split_annotations(text, str(path))


def write_annotations(sections: list[Section]) -> str:
    out: list[str] = []

    def blank() -> None:
        if out and out[-1] != "":
            out.append("")

    for section in sections:
        if section.kind == "front_matter":
            continue
        if section.kind == "chapter":
            out.append(f"@@CHAPTER|{section.label}|{section.title}|{section.subtitle}")
        elif section.kind == "prologue":
            out.append(f"@@PROLOGUE|{section.label or 'PROLOGUE'}|{section.title}|{section.subtitle}")
        elif section.kind == "division":
            out.append(f"@@DIVISION|{section.label}|{section.title}")
        elif section.kind == "part":
            out.append(f"@@PART|{section.label}|{section.title}")
        elif section.kind == "piece":
            out.append(f"@@PIECE|{section.title}")
        elif section.kind == "practice":
            out.append(f"@@PRACTICE|{section.title}")
        elif section.kind == "section":
            out.append(f"@@SECTION|{section.title}")
        elif section.kind == "subhead":
            out.append(f"@@SUBHEAD|{section.title}")
        elif section.kind == "versepart":
            out.append(f"@@VERSEPART|{section.title}")
        elif section.kind == "note":
            out.append(f"@@NOTE|{section.title}")
        else:
            raise ValueError(f"cannot write section kind {section.kind}")

        if section.intro:
            out.append("@@INTRO")
            out.extend(section.intro.split("\n"))
            out.append("@@END")
        for topic in section.topics:
            out.append(f"@@TOPICS|{topic}")
        if section.epigraph:
            out.append(f"@@EPIGRAPH|{section.epigraph}|{section.epigraph_source}")
        blocks = list(section.blocks)
        if section.echo_source:
            out.append(f"@@ECHO|{section.echo_source}")
            if blocks:
                out.extend(blocks[0].text.split("\n"))
                blocks = blocks[1:]
            out.append("@@END")
            blank()
        for block in blocks:
            marker = KIND_MARKERS[block.kind]
            if block.kind == "code" and block.language:
                marker = f"{marker}|{block.language}"
            out.append(marker)
            out.extend(block.text.split("\n"))
            out.append("@@END")
            blank()

    return "\n".join(out).rstrip("\n") + "\n"
