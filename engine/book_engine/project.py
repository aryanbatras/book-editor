"""Create, load, save, convert, and import book projects."""

from __future__ import annotations

from pathlib import Path

from . import annotations, markdown
from .config import ConfigError, Project, merge_config, normalise_config, read_yaml, write_yaml
from .model import Book, Section


MANUSCRIPT = "manuscript"
ANNOTATION_FILE = "manuscript.book"


def resolve_root(root: str | Path) -> Path:
    path = Path(root).expanduser().resolve()
    if path.exists() and not path.is_dir():
        raise ConfigError(f"{path} is not a directory")
    return path


def project_config_path(root: Path) -> Path:
    return root / "book.yaml"


def new_project(
    root: str | Path,
    *,
    title: str = "Untitled",
    author: str = "",
    source_format: str = "markdown",
) -> Project:
    path = resolve_root(root)
    path.mkdir(parents=True, exist_ok=True)
    if (path / "book.yaml").exists():
        raise ConfigError(f"{path} already contains a book.yaml")
    (path / "assets").mkdir(exist_ok=True)
    (path / "out").mkdir(exist_ok=True)
    config = normalise_config(
        {
            "title": title,
            "author": author,
            "format": source_format,
            "output": {"basename": markdown.slugify(title)},
        }
    )
    write_yaml(project_config_path(path), config)

    if source_format == "annotations":
        manuscript = path / MANUSCRIPT
        manuscript.mkdir(exist_ok=True)
        (manuscript / ANNOTATION_FILE).write_text(
            "@@CHAPTER|CHAPTER ONE||\n@@PROSE\nWrite here.\n@@END\n",
            encoding="utf-8",
        )
    else:
        manuscript = path / MANUSCRIPT
        manuscript.mkdir(exist_ok=True)
        first = Section(kind="chapter", label="Chapter One", title="")
        (manuscript / "01-chapter-one.md").write_text(
            markdown.render_section(first, 1.0), encoding="utf-8"
        )

    return load_project(path)


def load_project(root: str | Path) -> Project:
    path = resolve_root(root)
    config_path = project_config_path(path)
    if not config_path.exists():
        raise ConfigError(f"no book.yaml in {path}")
    raw = read_yaml(config_path)
    config = normalise_config(raw)
    source_format = config["format"]

    if source_format == "annotations":
        source = path / MANUSCRIPT / ANNOTATION_FILE
        if not source.exists():
            raise ConfigError(f"no {MANUSCRIPT}/{ANNOTATION_FILE} in {path}")
        sections = annotations.read_annotations(source)
        files = [source]
    else:
        sections, files = markdown.load_manuscript(path)

    book = Book(
        title=str(config.get("title") or "Untitled"),
        author=str(config.get("author") or ""),
        subtitle=str(config.get("subtitle") or ""),
        edition=str(config.get("edition") or ""),
        language=str(config.get("language") or "en"),
        source_format=source_format,
        sections=sections,
        config=config,
    )
    return Project(root=path, config=config, book=book, files=files)


def ensure_inside(root: Path, candidate: Path) -> Path:
    root = root.resolve()
    candidate = candidate.resolve()
    if candidate != root and root not in candidate.parents:
        raise ConfigError(f"{candidate} is outside {root}")
    return candidate


def read_source(project: Project, index: int | None = None) -> dict:
    """Return the raw text the editor should show."""
    if project.source_format == "annotations":
        source = project.root / MANUSCRIPT / ANNOTATION_FILE
        return {
            "whole": True,
            "index": None,
            "kind": "annotations",
            "path": str(source.relative_to(project.root)),
            "text": source.read_text(encoding="utf-8"),
        }

    if index is None:
        index = 0
    section = _section(project, index)
    source = Path(section.source)
    return {
        "whole": False,
        "index": index,
        "kind": section.kind,
        "path": str(source.relative_to(project.root)),
        "text": source.read_text(encoding="utf-8"),
    }


def write_source(project: Project, index: int | None, text: str) -> dict:
    """Validate the edited text, then write it. Returns the new source."""
    if project.source_format == "annotations":
        source = project.root / MANUSCRIPT / ANNOTATION_FILE
        annotations.split_annotations(text, str(source))
        source.write_text(text, encoding="utf-8")
        return read_source(project)

    if index is None:
        raise ConfigError("a markdown project needs a section index")
    section = _section(project, index)
    source = ensure_inside(project.root, Path(section.source))
    markdown.parse_section_text(text, str(source))
    source.write_text(text, encoding="utf-8")
    return read_source(project, index)


def save_sections(project: Project, sections: list[Section]) -> list[Path]:
    """Write every section in the project's current format."""
    if project.source_format == "annotations":
        path = project.root / MANUSCRIPT / ANNOTATION_FILE
        path.write_text(annotations.write_annotations(sections), encoding="utf-8")
        return [path]

    folder = project.root / MANUSCRIPT
    folder.mkdir(exist_ok=True)
    written: list[Path] = []
    used: set[str] = set()
    for order, section in enumerate(sections, start=1):
        section.order = float(order)
        name = markdown.section_filename(section, float(order))
        while name in used:
            name = f"{Path(name).stem}-{len(used)}.md"
        used.add(name)
        path = folder / name
        path.write_text(markdown.render_section(section, float(order)), encoding="utf-8")
        written.append(path)
    return written


def update_config(project: Project, changes: dict) -> Project:
    """Merge print-design changes into book.yaml and reload the project."""
    if not isinstance(changes, dict):
        raise ConfigError("config changes must be a mapping")
    config = normalise_config(merge_config(project.config, changes))
    write_yaml(project_config_path(project.root), config)
    return load_project(project.root)


def edit_tags(
    project: Project,
    index: int,
    *,
    add: list[str] | None = None,
    remove: list[str] | None = None,
) -> dict:
    """Add or remove tags in a Markdown section's frontmatter."""
    if project.source_format != "markdown":
        raise ConfigError("tags live in Markdown frontmatter; convert the book first")
    section = _section(project, index)
    source = ensure_inside(project.root, Path(section.source))
    text = source.read_text(encoding="utf-8")
    parse = markdown.parse_section_text(text, str(source))
    tags = [tag for tag in parse.tags if tag not in (remove or [])]
    for tag in add or []:
        clean = tag.strip()
        if clean and clean not in tags:
            tags.append(clean)
    updated = markdown.replace_frontmatter(text, {"tags": tags}, str(source))
    markdown.parse_section_text(updated, str(source))
    source.write_text(updated, encoding="utf-8")
    return read_source(project, index)


def convert(project: Project, target: str) -> Project:
    if target not in ("markdown", "annotations"):
        raise ConfigError("format must be markdown or annotations")
    if target == project.source_format:
        return project

    sections = project.book.sections
    project.config["format"] = target
    write_yaml(project_config_path(project.root), project.config)

    if target == "annotations":
        path = project.root / MANUSCRIPT / ANNOTATION_FILE
        path.write_text(annotations.write_annotations(sections), encoding="utf-8")
    else:
        save_sections(project, sections)
    return load_project(project.root)


def import_annotations(
    source: str | Path, root: str | Path, *, source_format: str = "markdown",
    title: str = "Untitled", author: str = "",
) -> Project:
    source = Path(source).expanduser().resolve()
    sections = annotations.read_annotations(source)
    path = resolve_root(root)
    if (path / "book.yaml").exists():
        raise ConfigError(f"{path} already contains a book.yaml")
    project = new_project(path, title=title, author=author)
    for old in (path / MANUSCRIPT).glob("*.md"):
        old.unlink()
    project.config = normalise_config({**project.config, "format": source_format})
    project.config["output"]["basename"] = source.stem.replace("_", "-")
    write_yaml(project_config_path(path), project.config)
    if source_format == "annotations":
        target = path / MANUSCRIPT / ANNOTATION_FILE
        target.write_text(source.read_text(encoding="utf-8"), encoding="utf-8")
    else:
        save_sections(project, sections)
    return load_project(path)


def _section(project: Project, index: int) -> Section:
    if index < 0 or index >= len(project.book.sections):
        raise ConfigError(f"section {index} is out of range")
    return project.book.sections[index]
