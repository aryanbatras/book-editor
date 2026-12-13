import Link from "next/link";

import { BookCard } from "@/components/BookCard";
import { LibraryActions } from "@/components/LibraryActions";
import { listBooks } from "@/lib/store";

export const dynamic = "force-dynamic";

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
              ? "Write a book here. It stays on this machine as one JSON file, and builds to a printed page."
              : `${books.length} ${books.length === 1 ? "book" : "books"} · ${totalWords.toLocaleString("en-GB")} words`}
          </p>
        </div>
        <div className="library-actions">
          <LibraryActions />
        </div>
      </header>

      {books.length === 0 ? (
        <div className="shelf-empty">
          <h2>No books yet</h2>
          <p>
            Start a book, or import a manuscript written by an AI. A <code>@@</code> file, Markdown, and a plain
            text file all work.
          </p>
        </div>
      ) : (
        <div className="shelf">
          {books.map((book) => (
            <BookCard book={book} key={book.slug} />
          ))}
        </div>
      )}

      <footer className="site-footer">
        <span className="wordmark">Book Editor</span>
        <nav aria-label="Footer">
          <Link href="/guide">AI guide</Link>
          <Link href="/settings">Settings</Link>
          <span>Local files. No account.</span>
        </nav>
      </footer>
    </div>
  );
}
