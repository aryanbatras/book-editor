# Book Editor — Specification

**Status:** Draft for review
**Date:** 2026-12-10
**Working name:** Book Editor

## 1. Goal

Turn the private Rose typesetting engine into a general, local-first book
composition tool. A writer can keep a book as plain files, edit it in a local
browser UI, see its chapters and tags, change the print design, and build a
DOCX and PDF without an AI service or a cloud account.

This is the fourth local system after Resume Automation, Job Automation, and
Prompt Saving. It is a tool for making books, not an AI writing tool.

## 2. Users

- A writer who has a manuscript in Markdown or in the existing `@@` format.
- A designer who wants trim size, margins, fonts, leading, and chapter openings
  without editing a 5,700-line Python file.
- A developer who wants the compiler as a CLI and the project as Git-friendly
  files.

## 3. Non-goals for v1

- AI writing, AI editing, or AI layout.
- Cloud sync, accounts, collaboration, or a hosted service.
- EPUB, MOBI, cover design, or retailer upload.
- A full WYSIWYG word processor.
- Automatic index generation and Rose's signature rules. These are v2.
- Moving the existing Rose book text into this public repository.

## 4. Product shape

A monorepo with two applications:

```
book-editor/
  web/        Next.js 16 local UI
  engine/     Python 3.12 compiler and CLI
  examples/   a short public-domain sample book
  scripts/    setup and verification
```

The web app binds to `127.0.0.1`. The browser talks to Next route handlers.
Next spawns the Python CLI and reads its JSON. No database; the filesystem is
the source of truth.

Install and run:

```sh
npm install
python3 -m venv .venv
.venv/bin/pip install -e engine
npm run dev
```

The UI opens at `http://127.0.0.1:4311`.

LibreOffice (`soffice`) is required for PDF. Without it, DOCX still builds and
the build result says how to install LibreOffice. The app checks this once at
startup and shows the state in the build panel.

## 5. Book project format

A book is a folder:

```
my-book/
  book.yaml
  manuscript/
    00-front-matter.md
    01-part-one.md
    02-chapter-one.md
  assets/
  out/
```

`book.yaml`:

```yaml
title: The Book of Examples
subtitle: A short demonstration
author: A. Writer
edition: First edition, 2026
language: en
format: markdown            # markdown | annotations
trim:
  width: 5in
  height: 8in
margins:
  top: 0.76in
  bottom: 0.76in
  inside: 0.76in
  outside: 0.6in
  gutter: 0.14in
typography:
  body_font: Charter
  display_font: Baskerville
  body_size: 9
  body_leading: 0.975
  poem_size: 9.2
  chapter_opening: plain     # plain | ornament
front_matter:
  title_page: true
  copyright: true
  dedication: ""
  contents: true
output:
  basename: the-book-of-examples
```

`format: markdown` stores one file per section. Each file starts with YAML
frontmatter:

```markdown
---
kind: chapter
label: Chapter One
title: The world and the self
subtitle: ""
tags: [Non Self, Love]
order: 2
---

::: prose
The first paragraph.
:::

::: poem
A line
and another.
:::
```

Supported v1 block kinds: `prose`, `poem`, `quote`, `list`, `numbered`,
`stanzas`, `twocol`, `voice`, `heading`. An unknown block kind fails validation
with the file and line number.

`format: annotations` stores one `manuscript.book` file in the existing `@@`
syntax. The parser reads `@@PROLOGUE`, `@@DIVISION`, `@@PART`, `@@CHAPTER`,
`@@TOPICS`, `@@EPIGRAPH`, `@@PIECE`, `@@PRACTICE`, `@@SECTION`, `@@SUBHEAD`,
`@@VERSEPART`, `@@NOTE`, `@@INTRO`, `@@ECHO`, and the block markers. The writer
can keep the single-file form; the UI shows it as one source editor.

Both formats load into the same model. `book_editor convert` converts either
way without changing the text.

The Rose source is imported with:

```sh
python -m book_engine import /path/to/book_of_rose_condensed.source my-rose-book
```

The importer copies no book text into this repository.

## 6. Compiler

The compiler owns layout only. It never rewrites the writer's text.

- `python-docx` creates the interior: page size, mirrored margins, title page,
  copyright page, contents, part openings, chapter openings, running heads,
  page numbers, block layout.
- LibreOffice headless converts DOCX to PDF.
- `pymupdf` reads the PDF page count and restores the exact trim box after
  LibreOffice's rounding.
- Build output goes to `out/` with the configured basename.
- Build result includes the DOCX path, PDF path when available, page count, and
  warnings.

v1 layout supports:

- trim presets `5x8`, `5.5x8.5`, `6x9`, `a5`, `a4`, plus custom inches;
- mirrored inside/outside margins and a gutter;
- body and display fonts installed on the machine;
- body size, leading, poem size;
- title page, copyright page, dedication, contents;
- parts, chapters, pieces, sections, subheads, verse parts;
- prose, poem, quote, list, numbered, stanzas, two-column, voice blocks;
- running heads and page numbers.

The existing Rose rules for poem signatures, practice pages, index generation,
and the page map are explicitly out of v1. The internal block model leaves room
for them.

## 7. Local UI

Routes:

- `/` — library. Recent books, create, import. The app owns a project root at
  `~/.book-editor/projects` and a registry at `~/.book-editor/projects.json`.
  Import accepts a path to an existing project or a `@@` source.
- `/books/[slug]` — workspace. Left: book tree (front matter, parts, chapters,
  pieces). Center: source editor with block toolbar and live HTML preview.
  Right: metadata, tags, block help. Saves are explicit and show an unsaved
  state.
- `/books/[slug]/build` — build panel. Format, basename, trim summary, font
  check, build button, progress, page count, DOCX/PDF download.
- `/settings` — local paths and LibreOffice status.

No route may read or write outside the project root except an explicit import
path. Path traversal is rejected before any filesystem call.

The UI is editorial, light, and quiet: paper background, ink text, one accent,
a serif for manuscript preview, a grotesque for interface. No gradients, no
glass, no stock photography, no fake counters. It must render without a build
step for the reader? No — the UI is a Next app and requires JavaScript, but the
book files stay readable without it.

## 8. CLI contract

The CLI is the only bridge between web and compiler.

```sh
python -m book_engine new <path> --title <title> --author <author> [--format markdown|annotations]
python -m book_engine inspect <path> --json
python -m book_engine build <path> --format docx|pdf|both --json
python -m book_engine import <source> <path> [--format markdown|annotations]
python -m book_engine convert <path> --format markdown|annotations
python -m book_engine doctor --json
```

Every command that supports `--json` prints one object to stdout:

```json
{"ok": true, "book": {...}, "output": {...}, "warnings": []}
```

On failure it prints:

```json
{"ok": false, "error": {"code": "invalid_block", "message": "...", "path": "...", "line": 12}}
```

and exits non-zero. Human-readable output goes to stderr only. The web bridge
parses stdout, never stderr, so a LibreOffice warning cannot corrupt the result.

## 9. Security and privacy

- Server binds to `127.0.0.1` only.
- No telemetry, no remote fonts, no external requests from the app.
- Uploaded paths are resolved and checked against the project root.
- Build commands are argument arrays, never shell strings.
- Project files are the only persistence. No database, no hidden state.
- Deleting a book is not in v1.

## 10. Testing

- Python unit tests for config, both parsers, writer round-trips, block
  validation, and DOCX generation.
- PDF conversion test runs only when `soffice` exists; otherwise marked skip.
- CLI tests spawn the module and assert JSON/exit codes.
- Web unit tests for the registry, path safety, and engine JSON parsing.
- Playwright: create a book, edit a chapter, add a tag, build DOCX, verify the
  file exists and contains the text.
- A design check asserts light mode, one accent, no external asset requests, and
  no horizontal overflow at 390, 768, 1024, and 1440 px.

## 11. V2

- Index generation and page mapping from the built PDF.
- Rose signature and practice-page rules as a built-in template.
- EPUB export.
- Cover upload and full-bleed front matter.
- Template files that can be shared without Python changes.
- Import from DOCX.

## 12. Risks

- LibreOffice's PDF output differs across versions. The compiler pins the trim
  box and tests page size, not pixel-identical output.
- Fonts must exist on the machine. The doctor command lists missing fonts and
  falls back to a bundled open font only when the configured font is absent.
- The two source formats can drift. Round-trip tests cover both directions and
  the model is the only shared representation.
- A 5,700-line Rose script cannot be ported wholesale. v1 extracts primitives;
  Rose-specific rules stay in `book-publish` until v2 proves the general model.
