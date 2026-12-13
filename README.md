# Book Editor

A local-first editor for books. Write chapters and front matter, change the print
design, and build a typeset DOCX and PDF on your own machine. A book is one
JSON file. Nothing needs an account, a cloud service, or an AI.

<https://bookeditor.aryanbatras.com>

![The library](docs/screenshots/library.png)

## Why

A book is usually trapped in a word processor. Here it is one JSON file you own, with the print pipeline beside the text. Write the chapters, design the page, build the DOCX and PDF, and keep every word on your machine.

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
- **Find and replace.** Search every part and block, jump to a hit, or replace
  every match at once.
- **Undo, versions, and a trash.** Cmd+Z undoes an edit or a structural change.
  A dated copy of the book is kept every ten minutes. A deleted part waits in
  the trash for a week.
- **Covers.** Four printed covers, your own photo, or a plain colour. The cover
  is printed as the first page of the PDF and DOCX, and it travels in the
  backup.
- **Keep two windows safe.** If a part changed in another window, the studio
  says so before it writes over the newer text.
- **Design the page.** Trim size, margins, body and display fonts, size,
  leading, poem size, chapter ornament, title page, copyright page, dedication,
  and contents.
- **Write with an AI.** A built-in guide holds a copy-paste prompt and the full
  `@@` language. An AI writes one text file; import it and the book is here.
- **Keep code literal.** A code block is never reinterpreted. Spaces, tabs,
  symbols, and HTML stay exactly as written, for technical books.
- **Export.** The whole book or one part, as Markdown, engine Markdown, `@@`
  source, plain text, JSON, or EPUB for readers and Kindle tools.
- **Build.** The compiler writes a DOCX interior and converts it to PDF with
  LibreOffice, with mirrored margins, running heads, and page numbers. A check
  list runs before the build, and the sheet shows the real pages afterwards.
  Earlier builds stay in `out/history`.
- **Back up.** One JSON file holds every book and every word. Restore it later
  on any machine.

![The studio](docs/screenshots/studio.png)

![Read view](docs/screenshots/read.png)

![Design and build](docs/screenshots/build.png)

## AI native

The editor is built for an AI writer. The page at `/guide` holds the whole
format and a prompt you can copy in one click.

![The AI guide](docs/screenshots/guide.png)

Give a model the prompt. It writes a `.md` or `.txt` file with `@@` markers.
Import that file and the editor reads every part: front matter, parts,
chapters, poems, lists, and code. A chapter labelled `PREFACE` goes to front
matter. A chapter labelled `EPILOGUE` or `APPENDIX` goes to back matter.

Code stays literal inside a code block:

```text
@@CODE|python
def add(a, b):
    return a + b
@@END
```

![A code block in the studio](docs/screenshots/code-block.png)

That code is set in a monospaced font on the page:

![A code page in the PDF](docs/screenshots/pdf-code-page.png)

The guide is also a file: <code>docs/ai-guide.md</code>. It is served at
`/api/guide?part=prompt` and `/api/guide?part=full`.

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
reads the `@@` annotation format, Markdown sections, and the engine Markdown
that this app exports. The source file is not changed.

Engine Markdown and `@@` source import again, and the round trip keeps the part
kinds, the block kinds, the code languages, and the code text. Readable
Markdown and text are for readers, and JSON is for the backup restore.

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
- **MOBI export and DOCX import.**
- **Undo across a reload.** The in-session history and the ten-minute versions
  cover it today; a full edit log would go further.
- **Syntax colour in code blocks.** Code is set in one colour, in the studio
  and in the PDF.

Read [docs/spec.md](docs/spec.md) for the full design.

## Licence

MIT. See [LICENSE](LICENSE).
