# Book Editor: guide for AI writers

This guide has everything an AI needs to write a book that this editor can read.
Paste the prompt, or the whole guide, into any chat model. The model writes one
text file. Import that file and the book appears, with parts, chapters, poems,
and code blocks in the right place.

## 1. What you are making

You are making one plain text file. It can be `.md` or `.txt`. It holds the
whole book: front matter, chapters, and back matter.

The file uses a small markup called the `@@` annotations. A marker starts a
part. A block marker starts a piece of text and ends with `@@END`.

The importer is forgiving. It reads headings, prose, poems, lists, quotes, and
code. Code is never reinterpreted: spaces, brackets, tabs, and symbols stay
exactly as written.

## 2. The prompt to give an AI

Copy everything inside the next block into the chat, then add your topic.

```text
You are writing a complete book for the Book Editor. Output one plain text
file only, in the @@ annotation format. Do not use Markdown headings (#).
Do not add commentary outside the markers.

Structure:
- Start with @@PROLOGUE|PROLOGUE|Title of the prologue|
- Add @@PART|PART ONE|Title of the part
- Add chapters as @@CHAPTER|CHAPTER ONE|Chapter title|Optional subtitle
- Add back matter as @@CHAPTER|EPILOGUE|Title| or @@PART|APPENDIX A|Title
- Every chapter must have at least one text block.

Text blocks, each closed by @@END:
- @@PROSE then one paragraph per line, then @@END
- @@POEM then one verse line per line, then @@END
- @@QUOTE then quoted lines, then @@END
- @@LIST then one item per line, then @@END
- @@CODE|language then literal code lines, then @@END

Inside a chapter you may use:
- @@TOPICS|I. First idea
- @@EPIGRAPH|A quotation.|Who said it
- @@INTRO after the chapter line, for a short opening paragraph

Rules:
1. Prose: one paragraph per line. Blank lines are ignored inside a prose block.
2. Poems: one line per line. The line breaks are kept in the printed book.
3. Code: put real code between @@CODE|python and @@END. Keep indentation.
   Never put prose inside a code block.
4. No empty headings. No marker without @@END.
5. Use **bold** and *italic* inside prose only, on one line.
6. Keep the language simple and the paragraphs short.
7. End the file after the last @@END.

Write about: [YOUR TOPIC HERE]
Length: [NUMBER] chapters, about [NUMBER] words each.
```

## 3. The @@ language

A heading line starts a new part. The fields are separated by a pipe `|`.

- `@@PROLOGUE|label|title|subtitle` starts a prologue.
- `@@CHAPTER|label|title|subtitle` starts a chapter. Example:
  `@@CHAPTER|CHAPTER TWO|The quiet house|A short subtitle`
- `@@PART|label|title` starts a part divider.
- `@@DIVISION|label|title` is the older name for a part. Both are read.
- `@@PIECE|title` starts a short piece inside the flow.
- `@@PRACTICE|title` starts an exercise page.
- `@@SECTION|title` starts an in-line section head.
- `@@SUBHEAD|title` starts a small subhead.
- `@@VERSEPART|title` starts a titled group of poems.
- `@@NOTE|title` starts a note.

Chapter and prologue may carry a short opening paragraph:

```text
@@CHAPTER|CHAPTER ONE|The world and the self|An opening
@@INTRO
This paragraph sits under the title.
@@END
```

Extra lines that belong to the current chapter:

- `@@TOPICS|I. Seeing` adds one line of topics. Repeat for each.
- `@@EPIGRAPH|A quotation.|A notebook` sets a quotation and its source.

## 4. Blocks

Every block starts with a marker and ends with `@@END`. The markers:

- `@@PROSE` is body text. One line is one paragraph.
- `@@PASSAGE`, `@@LONGFORM`, `@@JOURNAL` are other names for prose.
- `@@POEM` is verse. Line breaks and blank lines are kept.
- `@@VERSE`, `@@STANZAS` are other names for verse.
- `@@VOICE` is an italic spoken passage.
- `@@QUOTE` is a quotation block.
- `@@LIST` is a bullet list. One line is one item.
- `@@NUMBERED` is a numbered list.
- `@@HEADING` is a small bold heading.
- `@@CLOSING` is another name for a heading.
- `@@TWOCOL` is a two-column block, half the text in each column.
- `@@CODE|language` is a code block, set in a monospaced font.
- `@@SNIPPET|language` is another name for a code block.

A code block is literal. Inline bold and italic are not read inside it, and the
text is not changed in any way. This is what makes technical books work:

```text
@@CODE|python
def greet(name):
    if name:
        print(f"Hello, {name}")
@@END
```

## 5. A complete example

```text
@@PROLOGUE|PROLOGUE|Before the work|
@@PROSE
Every book begins with a question. This one begins with a small one.
What does it mean to build a thing well?
@@END

@@PART|PART ONE|The first habits
@@CHAPTER|CHAPTER ONE|Begin with the reader|A short opening
@@TOPICS|I. The reader
@@TOPICS|II. The page
@@EPIGRAPH|A book is a machine to think with.|A teacher
@@PROSE
A book is a promise. The reader gives hours, and the writer gives order.
@@END
@@POEM
A page is white
until a hand arrives.
@@END
@@CHAPTER|CHAPTER TWO|A small program|
@@PROSE
Here is the whole idea in six lines.
@@END
@@CODE|python
def total(words):
    return sum(len(word) for word in words)
@@END

@@CHAPTER|EPILOGUE|After the work|
@@PROSE
Close the book gently. Leave one question open.
@@END
```

## 6. Print design options

The editor stores the print design next to the text. An AI does not need to
write it, but the names help when a book asks for a specific page.

- `trim`: page size, for example `5in` by `8in`. Presets are 5x8, 5.5x8.5,
  6x9, A5, and A4.
- `margins`: `top`, `bottom`, `inside`, `outside`, and `gutter`.
- `typography`: `body_font`, `display_font`, `body_size` (points),
  `body_leading`, `poem_size`, `chapter_opening` (`plain` or `ornament`).
- `front_matter`: `title_page`, `copyright`, `copyright_text`, `dedication`,
  `contents`.
- `output.basename`: the file name of the built DOCX and PDF.

Fonts must be installed on the machine. The build never downloads a font.

## 7. How the compiler lays out each part

- A part gets its own page, with the label, a large title, and an ornament
  when the design asks for one.
- A chapter or prologue starts on a new page with a centred label, title,
  subtitle, epigraph, topics, then the text. `//` in a title becomes a line
  break.
- A piece gets a running heading, not a new page.
- A verse part is a centred italic title above the poems.
- A section head is a bold small-caps line. A subhead is a smaller bold line.
- A note is a small italic line.
- The contents page lists parts, chapters, prologues, practices, and pieces.
- Front matter pages come before the body: title page, copyright, dedication,
  contents.

## 8. What the importer accepts

- One `@@` file, as above, in `.txt` or `.md`.
- A folder that already holds `book.yaml`.
- Markdown that this app exported, with `---` frontmatter and `::: kind`
  blocks, or with the `<!-- book-section -->` separator.

The importer reports warnings for lines it cannot read. It does not stop the
import for a warning.

## 9. What the editor exports

- **Markdown** (`.md`): clean Markdown for readers, with `#` headings, lists,
  quotes, and fenced code.
- **Engine Markdown** (`-engine.md`): the same files the compiler reads, with
  `---` frontmatter and `::: kind` blocks. Import it again to get the book
  back.
- **`@@` source** (`.source`): the single-file annotation format. This is the
  file to give another AI as an example.
- **Text** (`.txt`): plain words, no markup.
- **JSON** (`.json`): the whole book document.

Exports work for the whole book and for one part.
