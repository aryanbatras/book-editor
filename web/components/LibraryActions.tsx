"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { IconPlus, IconDownload, IconX } from "./icons";

type Mode = "new" | "import" | null;

export function LibraryActions() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<Mode>(null);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [source, setSource] = useState("");
  const [pasted, setPasted] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function open(next: Exclude<Mode, null>) {
    setMode(next);
    setError(null);
    dialog.current?.showModal();
  }

  function close() {
    dialog.current?.close();
    setMode(null);
    setPending(false);
    setError(null);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/books", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "new"
            ? { action: "new", title, author }
            : { action: "import", source, text: pasted, title, author },
        ),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error?.message ?? "The request failed.");
      close();
      router.push(`/books/${payload.slug}`);
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "The request failed.");
      setPending(false);
    }
  }

  return (
    <>
      <button type="button" className="btn btn-primary" onClick={() => open("new")}>
        <IconPlus size={16} /> New book
      </button>
      <button type="button" className="btn btn-quiet" onClick={() => open("import")}>
        <IconDownload size={16} /> Import
      </button>

      <dialog ref={dialog} className="sheet" onClose={() => setMode(null)}>
        <form onSubmit={submit} className="sheet-form">
          <div className="sheet-head">
            <div>
              <p className="eyebrow">{mode === "new" ? "A new book" : "Bring a manuscript"}</p>
              <h2>{mode === "new" ? "Start from nothing" : "Import a source"}</h2>
            </div>
            <button type="button" className="icon-btn lg" onClick={close} aria-label="Close">
              <IconX size={16} />
            </button>
          </div>

          {mode === "import" && (
            <>
              <label className="field">
                <span>File or project folder</span>
                <input
                  type="text"
                  value={source}
                  onChange={(event) => setSource(event.target.value)}
                  placeholder="/path/to/manuscript.source"
                  autoComplete="off"
                />
              </label>
              <p className="note">
                A <code>@@</code> annotation file, a Markdown section, or a folder with a <code>book.yaml</code>.
              </p>
              <label className="field">
                <span>Or paste the manuscript</span>
                <textarea
                  rows={5}
                  value={pasted}
                  onChange={(event) => setPasted(event.target.value)}
                  placeholder="Paste @@PROSE … @@END text here"
                />
              </label>
            </>
          )}

          <div className="field-row">
            <label className="field">
              <span>Title</span>
              <input type="text" value={title} onChange={(event) => setTitle(event.target.value)} autoComplete="off" />
            </label>
            <label className="field">
              <span>Author</span>
              <input type="text" value={author} onChange={(event) => setAuthor(event.target.value)} autoComplete="off" />
            </label>
          </div>

          {error && <p className="form-error">{error}</p>}

          <div className="sheet-actions">
            <button type="button" className="btn btn-quiet" onClick={close}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={pending || (mode === "new" ? !title.trim() : !source.trim() && !pasted.trim())}>
              {pending ? "Working…" : mode === "new" ? "Create book" : "Import manuscript"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
