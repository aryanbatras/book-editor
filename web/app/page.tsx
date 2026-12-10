import Link from "next/link";

import { CreateBook } from "@/components/CreateBook";
import { listBooks } from "@/lib/books";
import { projectRoot } from "@/lib/registry";

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  const books = await listBooks();

  return (
    <div className="shell">
      <header className="page-head">
        <div>
          <p className="eyebrow">Local library</p>
          <h1>A book is a folder.</h1>
          <p className="lede">
            Write in plain text, change the print design, and build a DOCX and PDF on this machine. No account,
            no cloud, no AI in the text.
          </p>
        </div>
      </header>

      <div className="columns">
        <section aria-labelledby="your-books">
          <h2 id="your-books" className="eyebrow" style={{ marginBottom: "0.75rem" }}>
            Books
          </h2>
          {books.length === 0 ? (
            <div className="empty">
              <p>No books yet. Create one in the panel, or import an existing @@ source.</p>
              <p className="note">
                A sample book lives at <code>examples/the-book-of-examples</code>. Its PDF is built by the tests.
              </p>
            </div>
          ) : (
            <ul className="book-list">
              {books.map((book) => (
                <li className="book-row" key={book.slug}>
                  <Link href={`/books/${book.slug}`}>
                    <h2>{book.title}</h2>
                    {book.author && <p className="author">{book.author}</p>}
                    <p className="book-meta">
                      <span>{book.format === "annotations" ? "@@ annotations" : "Markdown"}</span>
                      <span>
                        {book.chapters} {book.chapters === 1 ? "chapter" : "chapters"}
                      </span>
                      <span>{book.words.toLocaleString("en-GB")} words</span>
                    </p>
                    {book.error && <p className="error">This project cannot be read: {book.error}</p>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside aria-label="Create or import">
          <CreateBook />
          <p className="note">
            Projects live under <code>{projectRoot}</code>. Every file stays readable outside this app.
          </p>
        </aside>
      </div>
    </div>
  );
}
