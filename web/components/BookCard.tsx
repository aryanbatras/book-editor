"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { COVER_PRESETS, randomSeed } from "@/lib/cover";
import type { BookSummary } from "@/lib/model";

import { CoverFace } from "./CoverFace";
import { IconCopy, IconPen, IconX } from "./icons";

export function BookCard({ book }: { book: BookSummary }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [upload, setUpload] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [clearFile, setClearFile] = useState(false);
  const [form, setForm] = useState({
    title: book.title,
    subtitle: book.subtitle,
    author: book.author,
    edition: "",
    description: book.description,
    coverSeed: book.coverSeed || "",
    coverPreset: book.coverPreset || "",
  });

  useEffect(() => {
    if (!upload) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(upload);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [upload]);

  function open(): void {
    setError(null);
    setForm({
      title: book.title,
      subtitle: book.subtitle,
      author: book.author,
      edition: "",
      description: book.description,
      coverSeed: book.coverSeed || "",
      coverPreset: book.coverPreset || "",
    });
    setUpload(null);
    setClearFile(false);
    setEditing(true);
    dialog.current?.showModal();
  }

  function close(): void {
    dialog.current?.close();
    setEditing(false);
  }

  function choosePreset(key: string): void {
    setUpload(null);
    setClearFile(true);
    setForm((current) => ({ ...current, coverPreset: key }));
  }

  function chooseColour(): void {
    setUpload(null);
    setClearFile(true);
    setForm((current) => ({ ...current, coverPreset: "", coverSeed: randomSeed() }));
  }

  function chooseFile(file: File | null): void {
    if (!file) return;
    setUpload(file);
    setClearFile(false);
    setForm((current) => ({ ...current, coverPreset: "" }));
  }

  async function save(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      if (upload) {
        const data = new FormData();
        data.append("file", upload);
        const response = await fetch(`/api/books/${book.slug}/cover`, { method: "POST", body: data });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload?.error?.message ?? "The picture was not saved.");
      }
      const response = await fetch(`/api/books/${book.slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title,
          subtitle: form.subtitle,
          author: form.author,
          edition: form.edition,
          description: form.description,
          coverSeed: form.coverSeed,
          coverPreset: form.coverPreset,
          ...(clearFile && !upload ? { coverFile: "" } : {}),
        }),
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

  const shownFile = clearFile ? "" : book.coverFile;
  const cover = {
    title: form.title,
    subtitle: form.subtitle,
    author: form.author,
    seed: form.coverSeed,
    preset: form.coverPreset,
    file: shownFile,
    slug: book.slug,
    version: book.updatedAt,
  };

  return (
    <article className="shelf-item">
      <div className="shelf-cover-wrap">
        <Link href={`/books/${book.slug}`} className="shelf-cover" aria-label={book.title}>
          <CoverFace
            source={{
              title: book.title,
              subtitle: book.subtitle,
              author: book.author,
              seed: book.coverSeed,
              preset: book.coverPreset,
              file: book.coverFile,
              slug: book.slug,
              version: book.updatedAt,
            }}
          />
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

            <div className="cover-editor">
              <div className="cover-editor-preview">
                {preview ? (
                  <img className="cover-editor-photo" src={preview} alt="" />
                ) : (
                  <CoverFace source={cover} />
                )}
              </div>
              <div className="cover-editor-side">
                <p className="cover-editor-head">Cover</p>
                <p className="cover-editor-note">Choose a picture, upload your own, or keep a plain colour.</p>
                <div className="cover-swatches">
                  {COVER_PRESETS.map((preset) => (
                    <button
                      type="button"
                      key={preset.key}
                      className="cover-swatch"
                      aria-pressed={!upload && form.coverPreset === preset.key && !form.coverSeed}
                      aria-label={preset.label}
                      onClick={() => choosePreset(preset.key)}
                    >
                      <img src={preset.image} alt="" />
                    </button>
                  ))}
                  <button type="button" className="cover-swatch cover-swatch-plain" aria-label="Plain colour" onClick={chooseColour}>
                    <span>Colour</span>
                  </button>
                </div>
                <div className="cover-editor-actions">
                  <button type="button" className="text-action" onClick={() => picker.current?.click()}>
                    Upload a photo
                  </button>
                  {(upload || book.coverFile) && (
                    <button
                      type="button"
                      className="text-action"
                      onClick={() => {
                        setUpload(null);
                        setClearFile(true);
                      }}
                    >
                      Remove the photo
                    </button>
                  )}
                </div>
                <input
                  ref={picker}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="visually-hidden"
                  onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
                />
              </div>
            </div>

            <div className="field-row">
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
                <span>Author</span>
                <input type="text" value={form.author} onChange={(event) => setForm({ ...form, author: event.target.value })} />
              </label>
            </div>
            <div className="field-row">
              <label className="field">
                <span>Subtitle</span>
                <input type="text" value={form.subtitle} onChange={(event) => setForm({ ...form, subtitle: event.target.value })} />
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
                placeholder="What the book is about"
              />
            </label>

            <div className="modal-row">
              {error ? <p className="form-error">{error}</p> : <span />}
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
