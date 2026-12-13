"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { IconPlus, IconDownload, IconX } from "./icons";

type Mode = "new" | "import" | null;

export function LibraryActions() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>(null);
  const [fileName, setFileName] = useState("");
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

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("import")) open("import");
  }, []);

  async function upload(file: File | undefined): Promise<void> {
    if (!file) return;
    setFileName(file.name);
    setPasted(await file.text());
    setTitle((current) => current || file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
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
      <button type="button" className="btn btn-solid" onClick={() => open("new")}>
        <IconPlus size={15} /> New book
      </button>
      <button type="button" className="btn btn-text" onClick={() => open("import")}>
        Import
      </button>

      <dialog ref={dialog} className="modal" onClose={() => setMode(null)}>
        {mode && (
          <form onSubmit={submit} className="modal-form">
            <div className="modal-head">
              <h2>{mode === "new" ? "New book" : "Import a manuscript"}</h2>
              <button type="button" className="ghost-icon" onClick={close} aria-label="Close">
                <IconX size={18} />
              </button>
            </div>

            {mode === "import" && (
              <>
                <label className="field">
                  <span>File or folder</span>
                  <input
                    type="text"
                    value={source}
                    onChange={(event) => setSource(event.target.value)}
                    placeholder="/path/to/manuscript.source"
                    autoComplete="off"
                  />
                </label>
                <div className="field">
                  <span className="field-label">Or upload a file</span>
                  <div className="upload-row">
                    <button type="button" className="text-action" onClick={() => picker.current?.click()}>
                      {fileName ? `Replace ${fileName}` : "Choose a file"}
                    </button>
                    <span className="note-quiet">{fileName ? "Loaded into the box below." : "Text, Markdown or @@"}</span>
                  </div>
                  <input
                    ref={picker}
                    type="file"
                    className="visually-hidden"
                    accept=".txt,.md,.markdown,.text,.source,text/plain,text/markdown"
                    onChange={(event) => void upload(event.target.files?.[0])}
                  />
                </div>
                <label className="field">
                  <span>Or paste the text</span>
                  <textarea
                    rows={5}
                    value={pasted}
                    onChange={(event) => setPasted(event.target.value)}
                    placeholder="@@CHAPTER|CHAPTER ONE|Title|"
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

            <div className="modal-row">
              <button type="button" className="text-action" onClick={close}>
                Cancel
              </button>
              <div className="modal-actions">
                <button
                  type="submit"
                  className="btn btn-solid"
                  disabled={pending || (mode === "new" ? !title.trim() : !source.trim() && !pasted.trim())}
                >
                  {pending ? "Working…" : mode === "new" ? "Create" : "Import"}
                </button>
              </div>
            </div>

            {mode === "import" && (
              <p className="note">
                <IconDownload size={13} /> Reads <code>@@</code> files, Markdown, and folders with a{" "}
                <code>book.yaml</code>.
              </p>
            )}
          </form>
        )}
      </dialog>
    </>
  );
}
