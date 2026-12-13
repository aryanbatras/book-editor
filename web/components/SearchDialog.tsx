"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import type { Book, Section } from "@/lib/model";
import { sectionInfo } from "@/lib/model";

import { IconX } from "./icons";

type Hit = { section: Section; where: string; text: string };

function snippet(text: string, find: string, matchCase: boolean): string {
  const at = (matchCase ? text : text.toLowerCase()).indexOf(matchCase ? find : find.toLowerCase());
  if (at < 0) return text.slice(0, 140);
  const start = Math.max(0, at - 40);
  return `${start > 0 ? "…" : ""}${text.slice(start, start + 160).replace(/\s+/g, " ").trim()}`;
}

export function SearchDialog({
  open,
  slug,
  book,
  onClose,
  onJump,
  onReplaced,
}: {
  open: boolean;
  slug: string;
  book: Book;
  onClose: () => void;
  onJump: (sectionId: string) => void;
  onReplaced: (book: Book) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [find, setFind] = useState("");
  const [replace, setReplace] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!dialog.current) return;
    if (open && !dialog.current.open) {
      dialog.current.showModal();
      setStatus(null);
      requestAnimationFrame(() => field.current?.select());
    }
    if (!open && dialog.current.open) dialog.current.close();
  }, [open]);

  const hits = useMemo(() => {
    const query = find.trim();
    if (!query) return [] as Hit[];
    const needle = matchCase ? query : query.toLowerCase();
    const found: Hit[] = [];
    for (const section of book.sections) {
      const push = (where: string, text: string) => {
        if (!text) return;
        if ((matchCase ? text : text.toLowerCase()).includes(needle)) {
          found.push({ section, where, text: snippet(text, query, matchCase) });
        }
      };
      push("Title", section.title);
      push("Subtitle", section.subtitle);
      push("Label", section.label);
      push("Epigraph", section.epigraph);
      for (const block of section.blocks) {
        push(sectionInfo(section.kind).label + " · " + block.kind, block.text);
      }
    }
    return found.slice(0, 60);
  }, [book, find, matchCase]);

  async function replaceAll(): Promise<void> {
    if (!find.trim()) return;
    setBusy(true);
    setStatus(null);
    try {
      const response = await fetch(`/api/books/${slug}/replace`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ find, replace, matchCase }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error?.message ?? "The replace failed.");
      onReplaced(payload.book as Book);
      setStatus(payload.count ? `Replaced ${payload.count} time${payload.count === 1 ? "" : "s"}.` : "Nothing to replace.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The replace failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="modal modal-wide find-modal"
      onClose={onClose}
      onCancel={onClose}
    >
      {open && (
        <div className="find">
          <div className="modal-head">
            <h2>Find</h2>
            <button type="button" className="ghost-icon" onClick={onClose} aria-label="Close">
              <IconX size={18} />
            </button>
          </div>

          <div className="find-fields">
            <label className="field">
              <span>Find</span>
              <input
                ref={field}
                type="text"
                value={find}
                onChange={(event) => setFind(event.target.value)}
                placeholder="A name, a line, a phrase"
              />
            </label>
            <label className="field">
              <span>Replace with</span>
              <input type="text" value={replace} onChange={(event) => setReplace(event.target.value)} />
            </label>
            <label className="check">
              <input type="checkbox" checked={matchCase} onChange={(event) => setMatchCase(event.target.checked)} />
              Match case
            </label>
            <button
              type="button"
              className="btn btn-solid btn-compact"
              onClick={() => void replaceAll()}
              disabled={busy || !find.trim() || hits.length === 0}
            >
              {busy ? "Working…" : "Replace all"}
            </button>
          </div>

          {status && <p className="find-status">{status}</p>}

          <div className="find-results">
            <p className="find-count">
              {find.trim()
                ? `${hits.length} ${hits.length === 1 ? "match" : "matches"}${hits.length === 60 ? " (first 60)" : ""}`
                : "Type to search every part and block."}
            </p>
            {hits.length > 0 && (
              <ul>
                {hits.map((hit, index) => (
                  <li key={`${hit.section.id}-${index}`}>
                    <button
                      type="button"
                      className="find-hit"
                      onClick={() => {
                        onJump(hit.section.id);
                        onClose();
                      }}
                    >
                      <span className="find-where">
                        {hit.section.label || sectionInfo(hit.section.kind).label} · {hit.where}
                      </span>
                      <span className="find-text">{hit.text}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
