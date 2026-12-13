"""The shared book model. Both source formats load into these objects."""

from __future__ import annotations

from dataclasses import dataclass, field


BLOCK_KINDS = {
    "prose",
    "code",
    "poem",
    "quote",
    "list",
    "numbered",
    "stanzas",
    "twocol",
    "voice",
    "heading",
}

SECTION_KINDS = {
    "front_matter",
    "division",
    "part",
    "prologue",
    "chapter",
    "piece",
    "practice",
    "section",
    "subhead",
    "versepart",
    "note",
}

# Markers that start a new structural item in the annotation format.
STRUCTURAL_KINDS = {
    "prologue",
    "division",
    "part",
    "chapter",
    "piece",
    "practice",
    "section",
    "subhead",
    "versepart",
    "note",
}


@dataclass
class Block:
    kind: str
    text: str
    language: str = ""

    def __post_init__(self) -> None:
        if self.kind not in BLOCK_KINDS:
            raise ValueError(f"unknown block kind: {self.kind}")

    def to_dict(self) -> dict:
        data = {"kind": self.kind, "text": self.text}
        if self.language:
            data["language"] = self.language
        return data


@dataclass
class Section:
    kind: str
    label: str = ""
    title: str = ""
    subtitle: str = ""
    note: str = ""
    intro: str = ""
    epigraph: str = ""
    epigraph_source: str = ""
    echo_source: str = ""
    topics: list[str] = field(default_factory=list)
    tags: list[str] = field(default_factory=list)
    blocks: list[Block] = field(default_factory=list)
    source: str = ""
    order: float = 0.0

    def __post_init__(self) -> None:
        if self.kind not in SECTION_KINDS:
            raise ValueError(f"unknown section kind: {self.kind}")

    @property
    def heading(self) -> str:
        return self.title or self.label

    def to_dict(self) -> dict:
        return {
            "kind": self.kind,
            "label": self.label,
            "title": self.title,
            "subtitle": self.subtitle,
            "note": self.note,
            "intro": self.intro,
            "epigraph": self.epigraph,
            "epigraph_source": self.epigraph_source,
            "echo_source": self.echo_source,
            "topics": list(self.topics),
            "tags": list(self.tags),
            "blocks": [block.to_dict() for block in self.blocks],
            "source": self.source,
            "order": self.order,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "Section":
        return cls(
            kind=data["kind"],
            label=data.get("label", ""),
            title=data.get("title", ""),
            subtitle=data.get("subtitle", ""),
            note=data.get("note", ""),
            intro=data.get("intro", ""),
            epigraph=data.get("epigraph", ""),
            epigraph_source=data.get("epigraph_source", ""),
            echo_source=data.get("echo_source", ""),
            topics=list(data.get("topics", [])),
            tags=list(data.get("tags", [])),
            blocks=[
                Block(b["kind"], b["text"], b.get("language", ""))
                for b in data.get("blocks", [])
            ],
            source=data.get("source", ""),
            order=float(data.get("order", 0.0)),
        )


@dataclass
class Book:
    """A manuscript with its print configuration."""

    title: str
    author: str = ""
    subtitle: str = ""
    edition: str = ""
    language: str = "en"
    source_format: str = "markdown"
    sections: list[Section] = field(default_factory=list)
    config: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        return {
            "title": self.title,
            "author": self.author,
            "subtitle": self.subtitle,
            "edition": self.edition,
            "language": self.language,
            "format": self.source_format,
            "config": dict(self.config),
            "sections": [section.to_dict() for section in self.sections],
        }

    def stats(self) -> dict:
        words = 0
        for section in self.sections:
            for text in (section.title, section.intro, section.epigraph):
                words += len(text.split())
            for block in section.blocks:
                words += len(block.text.split())
            for line in section.topics:
                words += len(line.split())
        return {
            "sections": len(self.sections),
            "chapters": sum(1 for s in self.sections if s.kind == "chapter"),
            "words": words,
            "tags": sorted({tag for s in self.sections for tag in s.tags}),
        }
