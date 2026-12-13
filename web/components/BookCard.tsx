"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { coverPalette, randomSeed } from "@/lib/cover";
import type { BookSummary } from "@/lib/model";

import { IconCopy, IconPen, IconX } from "./icons";

export function BookCard({ book }: { book: BookSummary }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: book.title,
    subtitle: book.subtitle,
    author: book.author,
    edition: "",
    description: book.description,
    coverSeed: book.coverSeed || "",
  });
  const palette = coverPalette(form.coverSeed || book.slug + book.title);

  function open(): void {
    setError(null);
    setEditing(true);
    dialog.current?.showModal();
  }

  function close(): void {
    dialog.current?.close();
    setEditing(false);
  }

  async function save(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/books/${book.slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error?.message ?? "The details were not saved.");
      close();
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The details were not saved.");
    } finally {
      setPending(false);
    }
  }

  async function duplicate(): Promise<void> {
    setPending(true);
    try {
      const response = await fetch("/api/books", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "duplicate", slug: book.slug }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error?.message ?? "The copy failed.");
      router.refresh();
    } catch (copyError) {
      setError(copyError instanceof Error ? copyError.message : "The copy failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <article className="shelf-item">
      <div className="shelf-cover-wrap">
        <Link href={`/books/${book.slug}`} className="shelf-cover" style={{ background: palette.bg, color: palette.ink }}>
          <span className="shelf-cover-title">{book.title}</span>
          {book.subtitle && <span className="shelf-cover-subtitle">{book.subtitle}</span>}
          <span className="shelf-cover-author">{book.author}</span>
        </Link>
        <div className="shelf-menu">
          <button type="button" className="ghost-icon" onClick={open} aria-label={`Edit ${book.title}`}>
            <IconPen size={16} />
          </button>
          <button type="button" className="ghost-icon" onClick={() => void duplicate()} aria-label={`Duplicate ${book.title}`}>
            <IconCopy size={16} />
          </button>
        </div>
      </div>
      <Link href={`/books/${book.slug}`} className="shelf-caption">
        <h2>{book.title}</h2>
        <p>
          {book.chapters} {book.chapters === 1 ? "chapter" : "chapters"} ·{" "}
          {book.words.toLocaleString("en-GB")} words
        </p>
      </Link>

      <dialog ref={dialog} className="modal" onClose={() => setEditing(false)}>
        {editing && (
          <form className="modal-form" onSubmit={save}>
            <div className="modal-head">
              <h2>Book details</h2>
              <button type="button" className="ghost-icon" onClick={close} aria-label="Close">
                <IconX size={18} />
              </button>
            </div>

            <div className="modal-cover" style={{ background: palette.bg, color: palette.ink }}>
              <span className="shelf-cover-title">{form.title || "Untitled"}</span>
              {form.subtitle && <span className="shelf-cover-subtitle">{form.subtitle}</span>}
              <span className="shelf-cover-author">{form.author}</span>
            </div>

            <label className="field">
              <span>Title</span>
              <input
                type="text"
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
                required
              />
            </label>
            <label className="field">
              <span>Subtitle</span>
              <input type="text" value={form.subtitle} onChange={(event) => setForm({ ...form, subtitle: event.target.value })} />
            </label>
            <div className="field-row">
              <label className="field">
                <span>Author</span>
                <input type="text" value={form.author} onChange={(event) => setForm({ ...form, author: event.target.value })} />
              </label>
              <label className="field">
                <span>Edition</span>
                <input type="text" value={form.edition} onChange={(event) => setForm({ ...form, edition: event.target.value })} />
              </label>
            </div>
            <label className="field">
              <span>Description</span>
              <textarea
                rows={3}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                placeholder="One line for the shelf"
              />
            </label>

            <div className="modal-row">
              <button
                type="button"
                className="btn btn-text"
                onClick={() => setForm({ ...form, coverSeed: randomSeed() })}
              >
                Change cover
              </button>
              {error && <p className="form-error">{error}</p>}
              <div className="modal-actions">
                <button type="button" className="btn btn-text" onClick={close}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-solid" disabled={pending}>
                  {pending ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          </form>
        )}
      </dialog>
    </article>
  );
}
