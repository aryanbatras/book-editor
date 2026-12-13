import Link from "next/link";

import { LibraryActions } from "@/components/LibraryActions";
import { coverStyle } from "@/lib/cover";
import { listBooks } from "@/lib/store";

export const dynamic = "force-dynamic";

function dateLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default async function LibraryPage() {
  const books = await listBooks();
  const totalWords = books.reduce((sum, book) => sum + book.words, 0);

  return (
    <div className="page">
      <header className="library-head">
        <div>
          <p className="eyebrow">Your shelf</p>
          <h1>Books</h1>
          <p className="lede">
            {books.length === 0
              ? "Write a book here. It stays on this machine as plain JSON, and builds to a print-ready PDF."
              : `${books.length} ${books.length === 1 ? "book" : "books"} · ${totalWords.toLocaleString("en-GB")} words written`}
          </p>
        </div>
        <div className="library-actions">
          <LibraryActions />
        </div>
      </header>

      {books.length === 0 ? (
        <div className="shelf-empty">
          <div className="shelf-empty-art" aria-hidden>
            <span />
            <span />
            <span />
          </div>
          <h2>No books yet</h2>
          <p>
            Create a book to get a title page, front matter, chapters, and back matter. Or import an existing
            <code> @@ </code>manuscript to see it parsed.
          </p>
        </div>
      ) : (
        <div className="shelf">
          {books.map((book) => (
            <Link href={`/books/${book.slug}`} className="book-card" key={book.slug}>
              <div className="book-cover" style={coverStyle(book.slug + book.title)}>
                <div className="book-cover-inner">
                  <p className="book-cover-title">{book.title}</p>
                  {book.subtitle && <p className="book-cover-subtitle">{book.subtitle}</p>}
                </div>
                <span className="book-spine" aria-hidden />
                <p className="book-cover-author">{book.author}</p>
              </div>
              <div className="book-card-body">
                <h2>{book.title}</h2>
                <p className="book-card-meta">
                  {book.chapters} {book.chapters === 1 ? "chapter" : "chapters"} · {book.words.toLocaleString("en-GB")}{" "}
                  words
                </p>
                {book.description && <p className="book-card-desc">{book.description}</p>}
                {book.error && <p className="form-error">{book.error}</p>}
                <p className="book-card-date">Edited {dateLabel(book.updatedAt)}</p>
              </div>
            </Link>
          ))}
        </div>
      )}

      {books.length > 0 && (
        <p className="page-note">
          Books live in <code>~/.book-editor/projects</code>. Open Settings to back them up as one JSON file.
        </p>
      )}
    </div>
  );
}
