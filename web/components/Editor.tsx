"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Preview } from "./Preview";

type Props = {
  slug: string;
  index: number | null;
  initialText: string;
  whole: boolean;
  path: string;
  format: string;
};

const BLOCKS = ["prose", "poem", "quote", "list", "heading"];

export function Editor({ slug, index, initialText, whole, path, format }: Props) {
  const router = useRouter();
  const area = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(initialText);
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [mode, setMode] = useState<"source" | "preview">("source");
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save() {
    if (pending) return;
    setPending(true);
    setStatus(null);
    try {
      const response = await fetch(`/api/books/${slug}/source`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ index, text }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = payload?.error?.line ? ` (line ${payload.error.line})` : "";
        throw new Error((payload?.error?.message ?? "The save failed.") + detail);
      }
      setDirty(false);
      setStatus({ text: "Saved.", error: false });
      router.refresh();
    } catch (error) {
      setStatus({ text: error instanceof Error ? error.message : "The save failed.", error: true });
    } finally {
      setPending(false);
    }
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void save();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function insert(kind: string) {
    const node = area.current;
    if (!node) return;
    const start = node.selectionStart;
    const end = node.selectionEnd;
    const chosen = text.slice(start, end) || "Write here.";
    const fence = `\n\n::: ${kind}\n${chosen}\n:::\n`;
    const next = text.slice(0, start) + fence + text.slice(end);
    setText(next);
    setDirty(true);
    requestAnimationFrame(() => {
      node.focus();
      const caret = start + fence.length;
      node.setSelectionRange(caret, caret);
    });
  }

  return (
    <section aria-labelledby="editor-title">
      <h2 id="editor-title" className="visually-hidden">
        Manuscript source
      </h2>
      <div className="editor-bar">
        <span className="mono path">{path}</span>
        <div className="editor-tools" aria-label="Editor mode">
          <button type="button" aria-pressed={mode === "source"} onClick={() => setMode("source")}>
            Source
          </button>
          <button type="button" aria-pressed={mode === "preview"} onClick={() => setMode("preview")}>
            Preview
          </button>
        </div>
        {!whole && mode === "source" && (
          <div className="editor-tools" aria-label="Insert a block">
            {BLOCKS.map((kind) => (
              <button key={kind} type="button" onClick={() => insert(kind)}>
                {kind}
              </button>
            ))}
          </div>
        )}
      </div>
      <label className="visually-hidden" htmlFor="manuscript">
        Manuscript source
      </label>
      {mode === "source" ? (
        <textarea
          id="manuscript"
          ref={area}
          className="editor-textarea"
          value={text}
          spellCheck
          onChange={(event) => {
            setText(event.target.value);
            setDirty(true);
            setStatus(null);
          }}
        />
      ) : (
        <div className="preview-frame">
          <Preview text={text} format={format} />
        </div>
      )}
      <div className="editor-actions">
        <button className="button" type="button" onClick={() => void save()} disabled={!dirty || pending}>
          {pending ? "Saving…" : "Save"}
        </button>
        <p className={`status ${status?.error ? "error" : status ? "ok" : ""}`} role="status">
          {status?.text ?? (dirty ? "Unsaved changes" : "Saved")}
        </p>
      </div>
      {whole && format === "annotations" && (
        <p className="note">
          This book is one annotated file. The tree shows how the compiler reads it; edit the markers here.
        </p>
      )}
    </section>
  );
}
