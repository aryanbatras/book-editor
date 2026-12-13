"""Command line interface. The web app reads its JSON, never its prose."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from . import __version__
from .annotations import ParseError
from .config import ConfigError
from .epub import write_epub
from .layout import BuildError, build, doctor
from .project import (
    convert,
    edit_tags,
    import_annotations,
    load_project,
    new_project,
    read_source,
    update_config,
    write_source,
)
from .model import Section


def _payload(project) -> dict:
    book = project.book
    return {
        "ok": True,
        "root": str(project.root),
        "format": project.source_format,
        "book": book.to_dict(),
        "stats": book.stats(),
        "files": [str(path.relative_to(project.root)) for path in project.files],
    }


def _print(data: dict, *, json_mode: bool) -> None:
    if json_mode:
        print(json.dumps(data, ensure_ascii=False))
        return
    print(json.dumps(data, ensure_ascii=False, indent=2))


def _fail(error: Exception, *, json_mode: bool) -> int:
    if isinstance(error, ParseError):
        detail = error.to_dict()
    elif isinstance(error, BuildError):
        detail = error.to_dict()
    elif isinstance(error, ConfigError):
        detail = {"code": "config_error", "message": str(error)}
    else:
        detail = {"code": "error", "message": str(error)}
    if json_mode:
        print(json.dumps({"ok": False, "error": detail}, ensure_ascii=False))
    else:
        print(f"error: {detail['message']}", file=sys.stderr)
    return 1


def _add_common(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--json", action="store_true", help="print one JSON object")


def parser() -> argparse.ArgumentParser:
    root = argparse.ArgumentParser(prog="book-engine", description="Compile a book locally.")
    root.add_argument("--version", action="version", version=__version__)
    commands = root.add_subparsers(dest="command", required=True)

    new = commands.add_parser("new", help="create a book project")
    new.add_argument("path")
    new.add_argument("--title", default="Untitled")
    new.add_argument("--author", default="")
    new.add_argument("--format", choices=("markdown", "annotations"), default="markdown")
    _add_common(new)

    inspect = commands.add_parser("inspect", help="read a project and print the model")
    inspect.add_argument("path")
    _add_common(inspect)

    source = commands.add_parser("source", help="print the editable source")
    source.add_argument("path")
    source.add_argument("--index", type=int, default=None)
    _add_common(source)

    save = commands.add_parser("save", help="validate and save source text from stdin")
    save.add_argument("path")
    save.add_argument("--index", type=int, default=None)
    _add_common(save)

    build_cmd = commands.add_parser("build", help="write DOCX and PDF")
    build_cmd.add_argument("path")
    build_cmd.add_argument("--format", choices=("docx", "pdf", "both"), default="both")
    _add_common(build_cmd)

    epub_cmd = commands.add_parser("epub", help="write an EPUB for readers")
    epub_cmd.add_argument("path")
    _add_common(epub_cmd)

    import_cmd = commands.add_parser("import", help="import an @@ annotation source")
    import_cmd.add_argument("source")
    import_cmd.add_argument("path")
    import_cmd.add_argument("--format", choices=("markdown", "annotations"), default="markdown")
    import_cmd.add_argument("--title", default="Untitled")
    import_cmd.add_argument("--author", default="")
    _add_common(import_cmd)

    convert_cmd = commands.add_parser("convert", help="convert a project to the other format")
    convert_cmd.add_argument("path")
    convert_cmd.add_argument("--format", choices=("markdown", "annotations"), required=True)
    _add_common(convert_cmd)

    config_cmd = commands.add_parser("config", help="merge print-design changes from stdin JSON")
    config_cmd.add_argument("path")
    _add_common(config_cmd)

    tag_cmd = commands.add_parser("tag", help="add or remove a section tag")
    tag_cmd.add_argument("path")
    tag_cmd.add_argument("--index", type=int, required=True)
    tag_cmd.add_argument("--add", action="append", default=[])
    tag_cmd.add_argument("--remove", action="append", default=[])
    _add_common(tag_cmd)

    doc = commands.add_parser("doctor", help="report LibreOffice, fonts, and modules")
    _add_common(doc)

    return root


def main(argv: list[str] | None = None) -> int:
    args = parser().parse_args(argv)
    json_mode = getattr(args, "json", False)
    try:
        if args.command == "new":
            project = new_project(
                args.path,
                title=args.title,
                author=args.author,
                source_format=args.format,
            )
            _print(_payload(project), json_mode=json_mode)
        elif args.command == "inspect":
            _print(_payload(load_project(args.path)), json_mode=json_mode)
        elif args.command == "source":
            project = load_project(args.path)
            _print(read_source(project, args.index), json_mode=json_mode)
        elif args.command == "save":
            project = load_project(args.path)
            text = sys.stdin.read()
            data = write_source(project, args.index, text)
            _print(data, json_mode=json_mode)
        elif args.command == "build":
            project = load_project(args.path)
            _print(build(project, formats=args.format), json_mode=json_mode)
        elif args.command == "epub":
            project = load_project(args.path)
            target = project.root / "out" / f"{project.config['output']['basename']}.epub"
            path = write_epub(project, target)
            _print({"ok": True, "epub": str(path)}, json_mode=json_mode)
        elif args.command == "import":
            project = import_annotations(
                args.source, args.path, source_format=args.format,
                title=args.title, author=args.author,
            )
            _print(_payload(project), json_mode=json_mode)
        elif args.command == "convert":
            project = convert(load_project(args.path), args.format)
            _print(_payload(project), json_mode=json_mode)
        elif args.command == "config":
            try:
                changes = json.loads(sys.stdin.read() or "{}")
            except json.JSONDecodeError as error:
                raise ConfigError(f"config needs JSON: {error}") from error
            project = update_config(load_project(args.path), changes)
            _print(_payload(project), json_mode=json_mode)
        elif args.command == "tag":
            _print(
                edit_tags(
                    load_project(args.path),
                    args.index,
                    add=args.add,
                    remove=args.remove,
                ),
                json_mode=json_mode,
            )
        elif args.command == "doctor":
            _print(doctor(), json_mode=json_mode)
        else:
            raise ConfigError(f"unknown command {args.command}")
        return 0
    except (ConfigError, ParseError, BuildError, OSError) as error:
        return _fail(error, json_mode=json_mode)


if __name__ == "__main__":
    raise SystemExit(main())
