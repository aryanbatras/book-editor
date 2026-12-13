# Book Editor — Specification

**Status:** Implemented v0.2
**Date:** 2026-12-13
**Working name:** Book Editor

## 1. Goal

A local-first book editor and compiler. A writer can keep a whole book — front
matter, chapters, back matter — as one JSON document, write it in a local
browser studio, change the print design, export it as Markdown or text, and
build a typeset DOCX and PDF without an account or a cloud service.

This is the book system after `book-publish`. `book-publish` stays the private
Rose pipeline. This project is the general editor that can open that book and
show its structure.

## 2. Users

- A writer with a manuscript in the `@@` annotation format, Markdown, or nothing.
- A designer who wants trim, margins, fonts, and chapter openings without
  editing a 5,700-line Python file.
- A developer who wants the compiler as a CLI and the book as a Git-friendly
  JSON file.

## 3. Non-goals for this version

- AI writing, editing, or layout.
- Accounts, collaboration, or a hosted service.
- MOBI or retailer upload.
- A full WYSIWYG word processor.
- Automatic index generation and the Rose signature rules.
- Undo history across page loads (versions cover a reload).

## 4. Product shape

```
book-editor/
  web/        Next.js 16 studio and API routes
  engine/     Python 3.12+ compiler and CLI
  examples/   a short sample book
  docs/       this specification and screenshots
```

The web app binds to `127.0.0.1:4311`. The browser talks to Next route
handlers. Next writes the compiler files, then spawns the Python CLI and reads
its JSON. There is no database: the filesystem is the source of truth.

Install and run:

```sh
python3 -m venv .venv
.venv/bin/pip install -e engine
npm --prefix web install
npm --prefix web run dev
```

LibreOffice (`soffice`) is required for PDF. Without it, DOCX still builds and
the build result says what is missing.

## 5. The book document

A book is a folder under `~/.book-editor/projects/<slug>`:

```
book.json        the source of truth
out/             built DOCX and PDF
book.yaml        generated from book.json at build time
manuscript/      generated from book.json at build time
```

`book.json`:

```json
{
  "schemaVersion": 1,
  "title": "The Book of Rose",
  "subtitle": "",
  "author": "Aryan Batra",
  "edition": "",
  "language": "en",
  "description": "",
  "design": {
    "trim": { "width": "5in", "height": "8in" },
    "margins": { "top": "0.76in", "bottom": "0.76in", "inside": "0.76in",
                 "outside": "0.6in", "gutter": "0.14in" },
    "typography": { "body_font": "Charter", "display_font": "Baskerville",
                    "body_size": 9, "body_leading": 0.975, "poem_size": 9.2,
                    "chapter_opening": "plain", "first_line_indent": "0.18in" },
    "front_matter": { "title_page": true, "copyright": true,
                      "copyright_text": "", "dedication": "", "contents": true },
    "basename": "the-book-of-rose"
  },
  "sections": [
    {
      "id": "s_9k2m1a",
      "kind": "chapter",
      "label": "Chapter Two",
      "title": "The \"I\" is in everything, // Except Love.",
      "subtitle": "",
      "epigraph": "",
      "epigraphSource": "",
      "topics": ["I. Wisdom", "II. Dream"],
      "tags": [],
      "blocks": [{ "id": "b_1f3", "kind": "prose", "text": "Let one define a rose…" }],
      "createdAt": "2026-12-13T05:50:00.000Z",
      "updatedAt": "2026-12-13T05:50:00.000Z"
    }
  ],
  "createdAt": "…",
  "updatedAt": "…"
}
```

Section kinds and their group:

| Group | Kinds |
| --- | --- |
| front | dedication, epigraph, foreword, preface, acknowledgements, introduction, prologue |
| body | part, chapter, piece, practice, section, subhead, versepart |
| back | epilogue, afterword, appendix, note, glossary, bibliography, index, about_author |

Block kinds: `prose`, `poem`, `quote`, `heading`, `list`, `numbered`,
`stanzas`, `voice`, `twocol`, `code`. A code block carries an optional
`language` and is stored literally: no inline parsing, spaces and symbols kept.

The library registry is `~/.book-editor/library.json`. A folder that already
has `book.yaml` but no `book.json` is read once with `book_engine inspect` and
then kept as JSON.

## 6. The compiler bridge

The compiler still reads `book.yaml` and `manuscript/*.md`. Before every build
the web layer writes both from the JSON:

- frontmatter carries `kind` (mapped to an engine kind), `label`, `title`,
  `subtitle`, `epigraph`, `epigraph_source`, `topics`, `tags`;
- each block becomes a `::: kind` fence.

Mapping: front-matter kinds and back-matter kinds compile as `chapter`
openings; `prologue`, `part`, `chapter`, `piece`, `practice`, `section`,
`subhead`, `versepart`, `note` keep their engine kind. `division` in an
imported source becomes `part`.

The importer reads the `@@` annotation language: `@@PROLOGUE`, `@@CHAPTER`,
`@@DIVISION`, `@@PART`, `@@PIECE`, `@@PRACTICE`, `@@SECTION`, `@@SUBHEAD`,
`@@VERSEPART`, `@@NOTE`, `@@INTRO`, `@@ECHO`, `@@TOPICS`, `@@EPIGRAPH`, and the
block markers, including `@@CODE|language`. Prose lines are paragraphs, verse
keeps its line structure, code keeps every character. Unknown lines are
reported as warnings, not fatal errors.

A source writes `@@CHAPTER` for everything. The importer moves a part by its
label: `PREFACE`, `FOREWORD`, `ACKNOWLEDGEMENTS`, `INTRODUCTION`, and
`DEDICATION` go to front matter; `EPILOGUE`, `AFTERWORD`, `APPENDIX`,
`GLOSSARY`, `BIBLIOGRAPHY`, and `INDEX` go to back matter.

Engine Markdown (with a `<!-- book-section -->` separator) and `@@` source both
import again. Readable Markdown, text, and JSON are outputs, not imports; JSON
returns through the backup restore.

## 7. Local UI

- `/` — library. Cover shelf, word totals, new book, import (path or paste).
- `/books/[slug]` — studio. Left: the book tree, grouped into front matter, the
  book, and back matter, with add, reorder, duplicate, delete. Centre: the
  writing page (label, title, subtitle, blocks) or the read view. Right:
  epigraph, topics, tags, book details, and export.
- `/books/[slug]/build` — design, build, downloads, compiler health, the
  manuscript list.
- `/guide` — the AI guide: a copy-paste prompt, the full `@@` language, block
  reference, print options, and a complete example, with copy buttons.
- `/settings` — paths, compiler health, backup and restore.

Writes are explicit in the model and automatic in practice: a change is saved
after a short pause, and Cmd or Ctrl + S saves at once. A structural change
waits for pending text to save first.

The visual language: warm paper, soft raised cards, hairline borders, one rose
accent, system UI type for the chrome, a serif for the manuscript, calm
1800s-editorial spacing. Light and dark follow the system setting.

## 8. API

All routes return JSON; files are downloads.

```
GET    /api/books                     list the library
POST   /api/books                     new | import | duplicate
GET    /api/books/:slug               the whole book
PATCH  /api/books/:slug               title, subtitle, author, edition, design
POST   /api/books/:slug/sections      add | move | duplicate | remove
PATCH  /api/books/:slug/sections/:id  section fields and blocks
POST   /api/books/:slug/build         docx | pdf | both
GET    /api/books/:slug/download      format=docx|pdf
GET    /api/books/:slug/export        kind=book|section,
                                      format=md|engine|annotations|txt|json
GET    /api/backup                    every book as one JSON file
POST   /api/backup                    restore a backup
GET    /api/guide                     part=prompt|full, as a download
```

Slugs are checked against `^[a-z0-9][a-z0-9-]{0,80}$` before any path is
built. No route reads outside the project root except an explicit import path.

## 9. Security and privacy

- Server binds to `127.0.0.1` only.
- No telemetry, no remote fonts, no request from the app to the network.
- Imported paths are resolved and read; nothing is uploaded.
- The compiler runs as an argument array, never a shell string.
- Project files are the only persistence. No database, no hidden state.

## 10. Testing done for v0.2

- Python: 30 unit tests pass.
- TypeScript: `tsc --noEmit` passes; `next build` passes.
- Import: the 1,884-line `book_of_rose_condensed.source` imports with no
  warnings, 168 sections, 43,748 words.
- Build: DOCX and PDF build in 9.5 s, 126 pages, no warnings, trim 360 × 576 pt.
- Export: the Markdown book writes 236 KB with 168 headings.
- API: section patch, add, move, remove, and backup routes answer correctly.
- Code: the sample AI book imports with 3 code blocks and their languages,
  builds 10 pages, and the PDF text uses a monospaced font.
- Round trip: the sample book exports to `@@` source and to engine Markdown,
  imports again, and keeps every part, block kind, language, and code line.

## 11. Next

- Live cloud sync of `book.json`, and direct Google Drive upload.
- Index generation and page mapping from the built PDF.
- The Rose signature and practice-page rules as a built-in template.
- DOCX import and retailer upload.
- An edit log that makes every keystroke undoable across a reload.
