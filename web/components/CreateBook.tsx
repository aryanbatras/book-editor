"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Mode = "new" | "import";

async function post(body: unknown): Promise<{ slug?: string; error?: { message?: string; line?: number } }> {
  const response = await fetch("/api/books", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      payload?.error?.message
        ? `${payload.error.message}${payload.error.line ? ` (line ${payload.error.line})` : ""}`
        : "The request failed.",
    );
  }
  return payload;
}

export function CreateBook() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [format, setFormat] = useState("markdown");
  const [source, setSource] = useState("");
  const [importTitle, setImportTitle] = useState("");
  const [importFormat, setImportFormat] = useState("markdown");
  const [pending, setPending] = useState<Mode | null>(null);
  const [status, setStatus] = useState<{ mode: Mode; text: string; error: boolean } | null>(null);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setPending("new");
    setStatus(null);
    try {
      const result = await post({ action: "new", title, author, format });
      router.push(`/books/${result.slug}`);
      router.refresh();
    } catch (error) {
      setStatus({ mode: "new", text: error instanceof Error ? error.message : "Failed.", error: true });
      setPending(null);
    }
  }

  async function importSource(event: React.FormEvent) {
    event.preventDefault();
    setPending("import");
    setStatus(null);
    try {
      const result = await post({
        action: "import",
        source,
        title: importTitle,
        format: importFormat,
      });
      router.push(`/books/${result.slug}`);
      router.refresh();
    } catch (error) {
      setStatus({ mode: "import", text: error instanceof Error ? error.message : "Failed.", error: true });
      setPending(null);
    }
  }

  return (
    <>
      <section className="panel" aria-labelledby="new-book">
        <h2 id="new-book">New book</h2>
        <p className="hint">A folder with a config file and one plain-text manuscript.</p>
        <form onSubmit={create}>
          <label className="field">
            <span>Title</span>
            <input
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              autoComplete="off"
            />
          </label>
          <div className="field-row">
            <label className="field">
              <span>Author</span>
              <input
                type="text"
                value={author}
                onChange={(event) => setAuthor(event.target.value)}
                autoComplete="off"
              />
            </label>
            <label className="field">
              <span>Format</span>
              <select value={format} onChange={(event) => setFormat(event.target.value)}>
                <option value="markdown">Markdown blocks</option>
                <option value="annotations">@@ annotations</option>
              </select>
            </label>
          </div>
          <button className="button" type="submit" disabled={pending !== null}>
            {pending === "new" ? "Creating…" : "Create book"}
          </button>
          {status?.mode === "new" && (
            <p className={`status ${status.error ? "error" : ""}`} role="status">
              {status.text}
            </p>
          )}
        </form>
      </section>

      <section className="panel" aria-labelledby="import-book">
        <h2 id="import-book">Import a manuscript</h2>
        <p className="hint">
          Read an existing <code>@@</code> source and write it into a project. The source file is not changed.
        </p>
        <form onSubmit={importSource}>
          <label className="field">
            <span>Source file</span>
            <input
              type="text"
              value={source}
              onChange={(event) => setSource(event.target.value)}
              placeholder="/path/to/manuscript.source"
              required
              autoComplete="off"
            />
          </label>
          <div className="field-row">
            <label className="field">
              <span>Title</span>
              <input
                type="text"
                value={importTitle}
                onChange={(event) => setImportTitle(event.target.value)}
                autoComplete="off"
              />
            </label>
            <label className="field">
              <span>Write as</span>
              <select value={importFormat} onChange={(event) => setImportFormat(event.target.value)}>
                <option value="markdown">Markdown blocks</option>
                <option value="annotations">@@ annotations</option>
              </select>
            </label>
          </div>
          <button className="button secondary" type="submit" disabled={pending !== null}>
            {pending === "import" ? "Importing…" : "Import"}
          </button>
          {status?.mode === "import" && (
            <p className={`status ${status.error ? "error" : ""}`} role="status">
              {status.text}
            </p>
          )}
        </form>
      </section>
    </>
  );
}
