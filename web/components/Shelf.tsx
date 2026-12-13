"use client";

import { useMemo, useState } from "react";

import type { BookSummary } from "@/lib/model";

import { BookCard } from "./BookCard";

type Sort = "recent" | "title" | "words";

export function Shelf({ books }: { books: BookSummary[] }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("recent");

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const found = needle
      ? books.filter((book) =>
          `${book.title} ${book.subtitle} ${book.author} ${book.description}`.toLowerCase().includes(needle),
        )
      : [...books];
    if (sort === "title") found.sort((a, b) => a.title.localeCompare(b.title));
    if (sort === "words") found.sort((a, b) => b.words - a.words);
    return found;
  }, [books, query, sort]);

  return (
    <div className="shelf-block">
      {books.length > 3 && (
        <div className="shelf-tools">
          <input
            type="search"
            className="shelf-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Find a book"
            aria-label="Find a book"
          />
          <div className="shelf-sort" role="group" aria-label="Sort books">
            {(["recent", "title", "words"] as const).map((value) => (
              <button
                key={value}
                type="button"
                className="text-action"
                aria-pressed={sort === value}
                onClick={() => setSort(value)}
              >
                {value === "recent" ? "Recent" : value === "title" ? "Title" : "Longest"}
              </button>
            ))}
          </div>
        </div>
      )}

      {shown.length === 0 ? (
        <p className="shelf-none">No book matches “{query}”.</p>
      ) : (
        <div className="shelf">
          {shown.map((book) => (
            <BookCard book={book} key={book.slug} />
          ))}
        </div>
      )}
    </div>
  );
}
