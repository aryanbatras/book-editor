# Book Editor

A local-first editor for books. Write chapters and front matter, change the print
design, and build a typeset DOCX and PDF on your own machine. A book is one
JSON file. Nothing needs an account, a cloud service, or an AI.

![The library](docs/screenshots/library.png)

## What it does

- **Write.** A quiet studio with a soft paper page, a live "Read" view, and
  autosave to disk.
- **Structure a whole book.** Front matter (dedication, epigraph, foreword,
  preface, acknowledgements, introduction, prologue), the body (parts, chapters,
  pieces, practices, sections, subheads, verse parts), and back matter
  (epilogue, afterword, appendix, notes, glossary, bibliography, index, about
  the author). Add, reorder, duplicate, and delete any part.
- **Format inside a part.** Prose, poem, quote, heading, list, numbered list,
  stanzas, two columns, and voice blocks, with bold and italic inline.
- **Design the page.** Trim size, margins, body and display fonts, size,
  leading, poem size, chapter ornament, title page, copyright page, dedication,
  and contents.
- **Export.** The whole book or one part, as Markdown, plain text, or JSON.
- **Build.** The compiler writes a DOCX interior and converts it to PDF with
  LibreOffice, with mirrored margins, running heads, and page numbers.
- **Back up.** One JSON file holds every book and every word. Restore it later
  on any machine.

![The studio](docs/screenshots/studio.png)

![Read view](docs/screenshots/read.png)

![Design and build](docs/screenshots/build.png)

A built chapter in the PDF:

![A chapter page](docs/screenshots/pdf-chapter-page.png)

## How a book is stored

Every book is a folder under `~/.book-editor/projects/<slug>`:

```
the-book-of-rose/
  book.json        the whole book: text, structure, design
  out/             the built DOCX and PDF
  book.yaml        written from book.json at build time
  manuscript/      written from book.json at build time
```

`book.json` is the source of truth. `book.yaml` and `manuscript/` exist only so
the Python compiler gets plain Markdown files it already understands.

```json
{
  "schemaVersion": 1,
  "title": "The Book of Rose",
  "author": "Aryan Batra",
  "design": { "trim": { "width": "5in", "height": "8in" } },
  "sections": [
    {
      "id": "s_9k2m1a",
      "kind": "chapter",
      "label": "Chapter Two",
      "title": "The \"I\" is in everything, // Except Love.",
      "blocks": [{ "id": "b_1f3", "kind": "prose", "text": "Let one define a rose…" }]
    }
  ]
}
```

## Run it

```sh
python3 -m venv .venv
.venv/bin/pip install -e engine
npm --prefix web install
npm --prefix web run dev
```

Open <http://127.0.0.1:4311>.

PDF output needs LibreOffice (`soffice`). The fonts named in the design must be
installed on the machine; the build never downloads one.

## Import an existing manuscript

Use **Import** on the library page with a path, or paste the text. The importer
reads the `@@` annotation format and Markdown sections. The source file is not
changed.

The Book of Rose was used as the test case:

```sh
curl -s -X POST http://127.0.0.1:4311/api/books \
  -H 'Content-Type: application/json' \
  -d '{"action":"import",
       "source":"/path/to/book_of_rose_condensed.source",
       "title":"The Book of Rose",
       "author":"Aryan Batra"}'
```

It imports as 168 parts and 43,748 words: 1 prologue, 4 parts, 11 chapters,
10 verse parts, 129 pieces, 13 practices. The prologue, chapter openings,
topics, verse parts, and the epilogue and appendix all survive. The build
produces 126 pages at 5 × 8 in. The original `book-publish` build is 108 pages,
because that build has Rose-only rules (practice pages, signature breaks, page
map) that this general compiler does not implement yet.

## Checks

```sh
.venv/bin/python -m unittest discover -s engine/tests
npm --prefix web run typecheck
npm --prefix web run build
```

## Layout

```
book-editor/
  web/        Next.js 16 studio and API
  engine/     Python compiler and CLI (DOCX, PDF, doctor)
  examples/   a short sample book
  docs/       specification and screenshots
```

The web app binds to `127.0.0.1` only. There is no telemetry, no remote font,
and no request that leaves the machine.

## Not built yet

- **Live cloud sync.** Today the backup is one JSON file that you keep in
  iCloud, Dropbox, or Google Drive. A synced account is the next step.
- **Direct Google Drive upload.** Planned.
- **Index generation from the built PDF**, and the Rose signature rules.
- **EPUB and MOBI export**, cover upload, and DOCX import.
- **Undo history.** Saves go to disk; there is no undo stack across reloads.

Read [docs/spec.md](docs/spec.md) for the full design.
