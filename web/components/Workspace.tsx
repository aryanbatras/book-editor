"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  IconArrowLeft,
  IconChevronDown,
  IconEye,
  IconLayers,
  IconPen,
  IconPlus,
  IconRedo,
  IconSearch,
  IconTrash,
  IconUndo,
  IconX,
} from "./icons";
import { CoverFace } from "./CoverFace";
import { SearchDialog } from "./SearchDialog";
import { SectionPreview } from "./SectionPreview";
import { ThemeToggle } from "./ThemeToggle";
import { RichText } from "./RichText";
import {
  BLOCK_KINDS,
  GROUP_LABELS,
  GROUP_ORDER,
  bookWords,
  sectionInfo,
  sectionName,
  sectionWords,
  SECTION_KINDS,
} from "@/lib/model";
import type { Block, BlockKind, Book, Section, SectionGroup, SectionKind } from "@/lib/model";
import { newBlock } from "@/lib/ids";

type BuildResult = {
  docx: string;
  pdf: string | null;
  pages: number | null;
  warnings: string[];
  preview?: string[];
  build?: string;
  buildHistory?: { name: string; at: string; docx: boolean; pdf: boolean }[];
};
type TreeNode = { section: Section; children: TreeNode[] };
type Check = { level: "error" | "warn" | "ok"; text: string };
type Version = { name: string; savedAt: string; words: number };
type Drop = { id: string; edge: "before" | "after" };

const MAJOR: SectionKind[] = [
  "dedication",
  "epigraph",
  "foreword",
  "preface",
  "acknowledgements",
  "introduction",
  "prologue",
  "part",
  "chapter",
  "epilogue",
  "afterword",
  "appendix",
  "glossary",
  "bibliography",
  "index",
  "about_author",
];

const READ_SIZES = [1.08, 1.22, 1.36, 1.52, 1.7];

function treeOf(sections: Section[]): TreeNode[] {
  const nodes: TreeNode[] = [];
  let part: TreeNode | null = null;
  let holder: TreeNode | null = null;

  for (const section of sections) {
    if (section.kind === "part") {
      part = { section, children: [] };
      holder = part;
      nodes.push(part);
      continue;
    }
    if (section.kind === "chapter") {
      const chapter: TreeNode = { section, children: [] };
      if (part) part.children.push(chapter);
      else nodes.push(chapter);
      holder = chapter;
      continue;
    }
    if (MAJOR.includes(section.kind)) {
      holder = { section, children: [] };
      nodes.push(holder);
      continue;
    }
    if (holder) holder.children.push({ section, children: [] });
    else nodes.push({ section, children: [] });
  }
  return nodes;
}

function outline(sections: Section[]): { section: Section; depth: number }[] {
  const rows: { section: Section; depth: number }[] = [];
  let part = false;
  let holder: "chapter" | "major" | null = null;

  for (const section of sections) {
    if (section.kind === "part") {
      rows.push({ section, depth: 0 });
      part = true;
      holder = null;
      continue;
    }
    if (section.kind === "chapter") {
      rows.push({ section, depth: part ? 1 : 0 });
      holder = "chapter";
      continue;
    }
    if (MAJOR.includes(section.kind)) {
      rows.push({ section, depth: 0 });
      part = false;
      holder = "major";
      continue;
    }
    rows.push({ section, depth: holder === "chapter" ? 2 : part ? 1 : 0 });
  }
  return rows;
}

/** The sections that sit under one section in the outline. */
function inside(rows: { section: Section; depth: number }[], section: Section, deep: boolean): Section[] {
  const start = rows.findIndex((row) => row.section.id === section.id);
  if (start < 0) return [];
  const base = rows[start].depth;
  const found: Section[] = [];
  for (let index = start + 1; index < rows.length; index += 1) {
    if (rows[index].depth <= base) break;
    if (deep || rows[index].depth === base + 1) found.push(rows[index].section);
  }
  return found;
}

const VERSE_KINDS: BlockKind[] = ["poem", "stanzas", "voice"];

function AutoText({
  value,
  onChange,
  className,
  placeholder,
  rows = 2,
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
  rows?: number;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${node.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      className={className}
      rows={rows}
      value={value}
      placeholder={placeholder}
      spellCheck
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function when(iso: string): string {
  if (!iso) return "Just now";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function Workspace({ slug, initialBook }: { slug: string; initialBook: Book }) {
  const [book, setBook] = useState<Book>(initialBook);
  const [activeId, setActiveId] = useState<string>(
    initialBook.sections.find((section) => section.blocks.some((block) => block.text.trim()))?.id ??
      initialBook.sections[0]?.id ??
      "",
  );
  const [mode, setMode] = useState<"write" | "read">("write");
  const [railOpen, setRailOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [buildOpen, setBuildOpen] = useState(false);
  const [previewPage, setPreviewPage] = useState(0);
  const [realPage, setRealPage] = useState(0);
  const [bookOpen, setBookOpen] = useState(false);
  const [subtitleFor, setSubtitleFor] = useState<string | null>(null);
  const [addGroup, setAddGroup] = useState<SectionGroup | null>(null);
  const [saveError, setSaveError] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [conflict, setConflict] = useState<Section | null>(null);
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [history, setHistory] = useState({ undo: 0, redo: 0 });
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<Drop | null>(null);
  const [readSize, setReadSize] = useState(1);
  const [readWide, setReadWide] = useState(false);
  const [focus, setFocus] = useState(false);

  const [building, setBuilding] = useState(false);
  const [buildResult, setBuildResult] = useState<BuildResult | null>(null);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [buildFormat, setBuildFormat] = useState<"both" | "docx" | "pdf">("both");
  const buildDialog = useRef<HTMLDialogElement>(null);

  const bookRef = useRef(book);
  const dirty = useRef<Set<string>>(new Set());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef<Promise<void> | null>(null);
  const confirmed = useRef<Record<string, string>>({});
  const undoRef = useRef<string[]>([]);
  const redoRef = useRef<string[]>([]);
  const lastPush = useRef({ id: "", at: 0 });
  const dragIds = useRef<string[]>([]);

  useEffect(() => {
    bookRef.current = book;
  }, [book]);

  useEffect(() => {
    if (Object.keys(confirmed.current).length) return;
    for (const section of initialBook.sections) confirmed.current[section.id] = section.updatedAt;
  }, [initialBook]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("book-editor:read");
      if (!raw) return;
      const saved = JSON.parse(raw) as { size?: number; wide?: boolean };
      if (typeof saved.size === "number") setReadSize(Math.max(0, Math.min(READ_SIZES.length - 1, saved.size)));
      if (typeof saved.wide === "boolean") setReadWide(saved.wide);
    } catch {
      /* a fresh browser has no setting yet */
    }
  }, []);

  const active = book.sections.find((section) => section.id === activeId) ?? book.sections[0];
  const rows = useMemo(() => outline(book.sections), [book.sections]);
  const children = useMemo(() => (active ? inside(rows, active, false) : []), [rows, active]);
  const descendants = useMemo(() => (active ? inside(rows, active, true) : []), [rows, active]);

  const groups = useMemo(
    () =>
      GROUP_ORDER.map((group) => ({
        group,
        label: GROUP_LABELS[group],
        nodes: treeOf(book.sections.filter((section) => sectionInfo(section.kind).group === group)),
      })),
    [book.sections],
  );

  const flush = useCallback(async (): Promise<void> => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (inFlight.current) await inFlight.current;
    const ids = [...dirty.current];
    if (!ids.length) return;
    dirty.current.clear();
    const payloads = ids
      .map((id) => bookRef.current.sections.find((section) => section.id === id))
      .filter((section): section is Section => Boolean(section));

    const run = (async () => {
      for (const section of payloads) {
        try {
          const response = await fetch(`/api/books/${slug}/sections/${section.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              kind: section.kind,
              label: section.label,
              title: section.title,
              subtitle: section.subtitle,
              epigraph: section.epigraph,
              epigraphSource: section.epigraphSource,
              topics: section.topics,
              tags: section.tags,
              blocks: section.blocks,
              expectUpdatedAt: confirmed.current[section.id],
            }),
          });
          if (response.status === 409) {
            const payload = await response.json().catch(() => ({}));
            if (payload?.section) setConflict(payload.section as Section);
            confirmed.current[section.id] = String(payload?.section?.updatedAt ?? "");
            continue;
          }
          if (!response.ok) throw new Error("save failed");
          const payload = await response.json().catch(() => ({}));
          if (payload?.savedAt) confirmed.current[section.id] = String(payload.savedAt);
          setSaveError(false);
        } catch {
          dirty.current.add(section.id);
          setSaveError(true);
        }
      }
    })();
    inFlight.current = run;
    await run;
    inFlight.current = null;
    if (dirty.current.size) timer.current = setTimeout(() => void flush(), 2000);
  }, [slug]);

  const queueSave = useCallback(
    (id: string) => {
      dirty.current.add(id);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 800);
    },
    [flush],
  );

  function remember(id = ""): void {
    const now = Date.now();
    if (id && lastPush.current.id === id && now - lastPush.current.at < 1500) {
      lastPush.current.at = now;
      return;
    }
    lastPush.current = { id, at: now };
    undoRef.current.push(JSON.stringify(bookRef.current));
    if (undoRef.current.length > 80) undoRef.current.shift();
    redoRef.current.length = 0;
    setHistory({ undo: undoRef.current.length, redo: 0 });
  }

  const adopt = useCallback((next: Book) => {
    setBook(next);
    bookRef.current = next;
    for (const section of next.sections) confirmed.current[section.id] = section.updatedAt;
  }, []);

  const applySnapshot = useCallback(
    async (snapshot: string) => {
      await flush();
      const next = JSON.parse(snapshot) as Book;
      try {
        const response = await fetch(`/api/books/${slug}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ book: next }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error("undo failed");
        adopt(payload.book as Book);
        setSaveError(false);
      } catch {
        setSaveError(true);
      }
    },
    [adopt, flush, slug],
  );

  function undo(): void {
    const snapshot = undoRef.current.pop();
    if (!snapshot) return;
    redoRef.current.push(JSON.stringify(bookRef.current));
    setHistory({ undo: undoRef.current.length, redo: redoRef.current.length });
    void applySnapshot(snapshot);
  }

  function redo(): void {
    const snapshot = redoRef.current.pop();
    if (!snapshot) return;
    undoRef.current.push(JSON.stringify(bookRef.current));
    setHistory({ undo: undoRef.current.length, redo: redoRef.current.length });
    void applySnapshot(snapshot);
  }

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
      // Leaving the book must not drop the last few seconds of writing.
      if (dirty.current.size) void flush();
    };
  }, [flush]);

  useEffect(() => {
    if (window.innerWidth < 900) setRailOpen(false);
    if (window.innerWidth < 1180) setInspectorOpen(false);
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const meta = event.metaKey || event.ctrlKey;
      if (!meta) return;
      const key = event.key.toLowerCase();
      const target = event.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

      if (key === "s") {
        event.preventDefault();
        void flush();
        return;
      }
      if (key === "f" && !event.shiftKey) {
        event.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (key === "z" && !typing) {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (key === "enter" && !typing) {
        event.preventDefault();
        addBlock("prose");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flush, applySnapshot, activeId]);

  function updateSection(id: string, patch: Partial<Section>): void {
    remember(id);
    setBook((current) => ({
      ...current,
      sections: current.sections.map((section) =>
        section.id === id ? { ...section, ...patch, updatedAt: new Date().toISOString() } : section,
      ),
    }));
    queueSave(id);
  }

  function updateBlock(sectionId: string, blockId: string, patch: Partial<Block>): void {
    const section = bookRef.current.sections.find((item) => item.id === sectionId);
    if (!section) return;
    updateSection(sectionId, {
      blocks: section.blocks.map((block) => (block.id === blockId ? { ...block, ...patch } : block)),
    });
  }

  function addBlock(kind: BlockKind = "prose"): void {
    if (!active) return;
    remember();
    const blocks = [...active.blocks, newBlock(kind, "")];
    updateSection(active.id, { blocks });
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(`[data-block="${blocks[blocks.length - 1].id}"]`)?.focus();
    });
  }

  function removeBlock(blockId: string): void {
    if (!active) return;
    remember();
    const blocks = active.blocks.filter((block) => block.id !== blockId);
    updateSection(active.id, { blocks: blocks.length ? blocks : [newBlock("prose", "")] });
  }

  function moveBlock(blockId: string, direction: "up" | "down"): void {
    if (!active) return;
    remember();
    const blocks = [...active.blocks];
    const index = blocks.findIndex((block) => block.id === blockId);
    const target = direction === "up" ? index - 1 : index + 1;
    if (index < 0 || target < 0 || target >= blocks.length) return;
    const [block] = blocks.splice(index, 1);
    blocks.splice(target, 0, block);
    updateSection(active.id, { blocks });
  }

  function openBookDetails(): void {
    setBookOpen(true);
    setInspectorOpen(true);
    setVersions(null);
    void fetch(`/api/books/${slug}/versions`)
      .then((response) => response.json())
      .then((payload) => setVersions((payload.versions ?? []) as Version[]))
      .catch(() => setVersions([]));
  }

  async function structure(body: Record<string, unknown>): Promise<void> {
    remember();
    await flush();
    const response = await fetch(`/api/books/${slug}/sections`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setSaveError(true);
      return;
    }
    setBook(payload.book as Book);
    setSaveError(false);
    if (typeof payload.sectionId === "string" && payload.sectionId) {
      setActiveId(payload.sectionId);
      setMode("write");
    }
  }

  async function addSection(kind: SectionKind, afterId?: string): Promise<void> {
    setAddGroup(null);
    await structure({ action: "add", kind, afterId });
  }

  async function addChild(node: TreeNode): Promise<void> {
    const kind: SectionKind = node.section.kind === "chapter" ? "piece" : "chapter";
    const afterId = node.children.length
      ? node.children[node.children.length - 1].section.id
      : node.section.id;
    await structure({ action: "add", kind, afterId });
  }

  async function removeSection(id: string): Promise<void> {
    const section = book.sections.find((item) => item.id === id);
    if (!section) return;
    if (!window.confirm(`Move "${sectionName(section)}" to the trash? It stays for a week.`)) return;
    const index = book.sections.findIndex((item) => item.id === id);
    const neighbour = book.sections[index + 1] ?? book.sections[index - 1];
    await flush();
    dirty.current.delete(id);
    await structure({ action: "trash", id });
    if (neighbour) setActiveId(neighbour.id);
  }

  async function patchBookFields(changes: Partial<Book>): Promise<void> {
    remember();
    setBook((current) => ({ ...current, ...changes }));
    try {
      const response = await fetch(`/api/books/${slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      if (!response.ok) throw new Error("save failed");
    } catch {
      setSaveError(true);
    }
  }

  async function openBuild(): Promise<void> {
    setPreviewPage(0);
    setBuildOpen(true);
    setChecks(null);
    buildDialog.current?.showModal();
    try {
      const response = await fetch(`/api/books/${slug}/check`);
      const payload = await response.json().catch(() => ({}));
      setChecks((payload.checks ?? []) as Check[]);
    } catch {
      setChecks([{ level: "warn", text: "The check did not answer." }]);
    }
  }

  async function runBuild(): Promise<void> {
    setBuilding(true);
    setBuildError(null);
    try {
      await flush();
      const response = await fetch(`/api/books/${slug}/build`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format: buildFormat }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error?.message ?? "The build failed.");
      setBuildResult(payload as BuildResult);
      setRealPage(0);
    } catch (error) {
      setBuildError(error instanceof Error ? error.message : "The build failed.");
    } finally {
      setBuilding(false);
    }
  }

  async function loadNewer(): Promise<void> {
    if (!conflict) return;
    try {
      const response = await fetch(`/api/books/${slug}`);
      const payload = await response.json();
      const fresh = (payload.book as Book).sections.find((section) => section.id === conflict.id);
      if (fresh) {
        setBook((current) => ({
          ...current,
          sections: current.sections.map((section) => (section.id === fresh.id ? fresh : section)),
        }));
        confirmed.current[fresh.id] = fresh.updatedAt;
      }
      setConflict(null);
    } catch {
      setSaveError(true);
    }
  }

  function keepMine(): void {
    if (!conflict) return;
    confirmed.current[conflict.id] = conflict.updatedAt;
    setConflict(null);
    queueSave(conflict.id);
  }

  async function restoreVersion(name: string): Promise<void> {
    if (!window.confirm("Replace the whole book with this saved version?")) return;
    await flush();
    const response = await fetch(`/api/books/${slug}/versions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setSaveError(true);
      return;
    }
    adopt(payload.book as Book);
    setVersions(null);
    void fetch(`/api/books/${slug}/versions`)
      .then((result) => result.json())
      .then((data) => setVersions((data.versions ?? []) as Version[]))
      .catch(() => setVersions([]));
  }

  function saveReadPrefs(size: number, wide: boolean): void {
    try {
      localStorage.setItem("book-editor:read", JSON.stringify({ size, wide }));
    } catch {
      /* the page still changes */
    }
  }

  function dragStart(event: React.DragEvent, section: Section): void {
    const ids = [section.id, ...inside(rows, section, true).map((child) => child.id)];
    dragIds.current = ids;
    setDragging(section.id);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", section.id);
  }

  function dragOver(event: React.DragEvent, section: Section): void {
    if (dragIds.current.includes(section.id)) return;
    event.preventDefault();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const edge = event.clientY - rect.top < rect.height / 2 ? "before" : "after";
    setDropTarget({ id: section.id, edge });
  }

  function endDrag(): void {
    dragIds.current = [];
    setDragging(null);
    setDropTarget(null);
  }

  async function drop(event: React.DragEvent, section: Section): Promise<void> {
    event.preventDefault();
    const ids = dragIds.current;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const edge = event.clientY - rect.top < rect.height / 2 ? "before" : "after";
    endDrag();
    if (!ids.length || ids.includes(section.id)) return;
    let afterId: string | null = section.id;
    if (edge === "before") {
      let index = bookRef.current.sections.findIndex((item) => item.id === section.id) - 1;
      while (index >= 0 && ids.includes(bookRef.current.sections[index].id)) index -= 1;
      afterId = index >= 0 ? bookRef.current.sections[index].id : null;
    }
    await structure({ action: "place", ids, afterId });
  }

  const words = bookWords(book);

  function renderNode(node: TreeNode, depth = 0): React.ReactNode {
    const section = node.section;
    const selected = section.id === active?.id;
    const isMajor = depth === 0;
    const draggable = sectionInfo(section.kind).group === "body";
    const isDrop = dropTarget?.id === section.id;
    return (
      <li key={section.id}>
        <div
          className={`tree-row ${isMajor ? "" : "tree-row-minor"} ${selected ? "is-active" : ""} ${
            dragging === section.id ? "is-dragging" : ""
          } ${isDrop ? `is-drop-${dropTarget?.edge}` : ""}`}
          draggable={draggable}
          onDragStart={(event) => dragStart(event, section)}
          onDragEnd={endDrag}
          onDragOver={(event) => dragOver(event, section)}
          onDrop={(event) => void drop(event, section)}
        >
          <button type="button" className="tree-main" onClick={() => setActiveId(section.id)} aria-current={selected ? "true" : undefined}>
            {depth < 2 && <span className="tree-kind">{section.label || sectionInfo(section.kind).label}</span>}
            <span className="tree-title">{section.title || sectionInfo(section.kind).label}</span>
          </button>
          <span className="tree-actions">
            {depth === 0 && (
              <button type="button" className="ghost-icon" title="Add inside" onClick={() => void addChild(node)}>
                <IconPlus size={13} />
              </button>
            )}
            <button
              type="button"
              className="ghost-icon"
              title="Move up"
              onClick={() => void structure({ action: "move", id: section.id, direction: "up" })}
            >
              <IconChevronDown size={13} className="flip" />
            </button>
            <button
              type="button"
              className="ghost-icon"
              title="Move down"
              onClick={() => void structure({ action: "move", id: section.id, direction: "down" })}
            >
              <IconChevronDown size={13} />
            </button>
            <button type="button" className="ghost-icon" title="Move to trash" onClick={() => void removeSection(section.id)}>
              <IconX size={13} />
            </button>
          </span>
        </div>
        {node.children.length > 0 && (
          <ul className="tree-children">{node.children.map((child) => renderNode(child, depth + 1))}</ul>
        )}
      </li>
    );
  }

  const trim = book.design.trim;
  const realPages = buildResult?.preview ?? [];

  return (
    <div
      className={`studio ${railOpen ? "" : "rail-closed"} ${inspectorOpen ? "" : "inspector-closed"} ${
        focus ? "is-focus" : ""
      }`}
    >
      <aside className="rail" aria-label="Book contents">
        <div className="rail-top">
          <Link href="/" className="quiet-link">
            <IconArrowLeft size={15} /> Library
          </Link>
          <button type="button" className="ghost-icon" onClick={() => setRailOpen(false)} aria-label="Hide contents">
            <IconX size={16} />
          </button>
        </div>
        <div className="rail-book">
          <div className="rail-book-head">
            <h1>{book.title}</h1>
            <button
              type="button"
              className="ghost-icon"
              onClick={openBookDetails}
              aria-label="Edit the book details"
              title="Edit the book details"
            >
              <IconPen size={14} />
            </button>
          </div>
          <p>
            {book.author || "No author"} <span>·</span> {words.toLocaleString("en-GB")} words
          </p>
        </div>
        <div className="rail-scroll">
          <button type="button" className="rail-search" onClick={() => setSearchOpen(true)}>
            <IconSearch size={14} /> Find in the book
            <kbd>⌘F</kbd>
          </button>

          {groups.map(({ group, label, nodes }) => (
            <section className="rail-group" key={group}>
              <div className="rail-group-head">
                <h2>{label}</h2>
                <button
                  type="button"
                  className="ghost-icon"
                  onClick={() => setAddGroup((current) => (current === group ? null : group))}
                  aria-label={`Add to ${label}`}
                >
                  <IconPlus size={14} />
                </button>
              </div>
              {addGroup === group && (
                <div className="add-menu">
                  {Object.values(SECTION_KINDS)
                    .filter((info) => info.group === group)
                    .map((info) => (
                      <button
                        type="button"
                        key={info.kind}
                        className="add-menu-item"
                        onClick={() => void addSection(info.kind, active?.id)}
                      >
                        {info.label}
                      </button>
                    ))}
                </div>
              )}
              {nodes.length === 0 ? (
                <p className="tree-empty">{group === "back" ? "Nothing yet" : ""}</p>
              ) : (
                <ul className="tree">{nodes.map((node) => renderNode(node))}</ul>
              )}
            </section>
          ))}

          {book.trash.length > 0 && (
            <section className="rail-group trash-group">
              <div className="rail-group-head">
                <h2>Trash · {book.trash.length}</h2>
                <IconTrash size={13} />
              </div>
              <ul className="tree">
                {book.trash.map((entry) => (
                  <li key={entry.section.id}>
                    <div className="tree-row tree-row-minor">
                      <div className="tree-main">
                        <span className="tree-kind">Deleted {when(entry.deletedAt)}</span>
                        <span className="tree-title">{entry.section.title || entry.section.label || "Untitled"}</span>
                      </div>
                      <span className="tree-actions trash-actions">
                        <button
                          type="button"
                          className="text-action"
                          onClick={() => void structure({ action: "restore", id: entry.section.id })}
                        >
                          Restore
                        </button>
                        <button
                          type="button"
                          className="ghost-icon"
                          title="Delete for good"
                          onClick={() => {
                            if (window.confirm("Delete this part for good?")) {
                              void structure({ action: "purge", id: entry.section.id });
                            }
                          }}
                        >
                          <IconX size={13} />
                        </button>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </aside>

      <main className="stage">
        <header className="stage-bar">
          {!railOpen && (
            <button type="button" className="ghost-icon" onClick={() => setRailOpen(true)} aria-label="Show contents">
              <IconLayers size={17} />
            </button>
          )}
          <p className="stage-crumb">{active ? sectionName(active) : book.title}</p>
          {saveError && <span className="stage-error">Not saved</span>}

          <div className="stage-actions">
            <button
              type="button"
              className="ghost-icon"
              title="Undo (⌘Z)"
              aria-label="Undo"
              disabled={history.undo === 0}
              onClick={undo}
            >
              <IconUndo size={16} />
            </button>
            <button
              type="button"
              className="ghost-icon"
              title="Redo (⇧⌘Z)"
              aria-label="Redo"
              disabled={history.redo === 0}
              onClick={redo}
            >
              <IconRedo size={16} />
            </button>
            <button
              type="button"
              className="ghost-icon"
              title="Find in the book (⌘F)"
              aria-label="Find in the book"
              onClick={() => setSearchOpen(true)}
            >
              <IconSearch size={16} />
            </button>
            <div className="mode-switch">
              <button type="button" aria-pressed={mode === "write"} onClick={() => setMode("write")}>
                Write
              </button>
              <button
                type="button"
                aria-pressed={mode === "read"}
                onClick={() => {
                  setMode("read");
                  setFocus(false);
                }}
              >
                Read
              </button>
            </div>
            <ThemeToggle />
            <button type="button" className="btn btn-solid btn-compact" onClick={() => void openBuild()}>
              Build
            </button>
            {!inspectorOpen && (
              <button type="button" className="ghost-icon" onClick={() => setInspectorOpen(true)} aria-label="Show details">
                <IconPen size={16} />
              </button>
            )}
          </div>
        </header>

        {conflict && (
          <div className="conflict-bar" role="alert">
            <p>“{sectionName(conflict)}” changed in another window.</p>
            <div className="conflict-actions">
              <button type="button" className="text-action" onClick={() => void loadNewer()}>
                Load the other text
              </button>
              <button type="button" className="text-action" onClick={keepMine}>
                Keep mine
              </button>
            </div>
          </div>
        )}

        <div className="stage-scroll">
          {!active ? (
            <div className="stage-empty">
              <h2>Start the book</h2>
              <p>Add a chapter, a part, or a preface. Everything stays on this machine as JSON.</p>
              <button type="button" className="btn btn-solid" onClick={() => void addSection("chapter")}>
                Add Chapter One
              </button>
            </div>
          ) : mode === "read" ? (
            <article
              className="book-page"
              style={
                {
                  "--read-size": `${READ_SIZES[readSize]}rem`,
                  "--read-width": readWide ? "47rem" : "37rem",
                } as React.CSSProperties
              }
            >
              <div className="read-tools" role="group" aria-label="Reading settings">
                <button
                  type="button"
                  aria-label="Smaller text"
                  title="Smaller text"
                  disabled={readSize === 0}
                  onClick={() => {
                    const next = Math.max(0, readSize - 1);
                    setReadSize(next);
                    saveReadPrefs(next, readWide);
                  }}
                >
                  A−
                </button>
                <button
                  type="button"
                  aria-label="Bigger text"
                  title="Bigger text"
                  disabled={readSize === READ_SIZES.length - 1}
                  onClick={() => {
                    const next = Math.min(READ_SIZES.length - 1, readSize + 1);
                    setReadSize(next);
                    saveReadPrefs(next, readWide);
                  }}
                >
                  A+
                </button>
                <button
                  type="button"
                  aria-pressed={readWide}
                  onClick={() => {
                    setReadWide(!readWide);
                    saveReadPrefs(readSize, !readWide);
                  }}
                >
                  Wide
                </button>
                <button type="button" onClick={() => setFocus(true)}>
                  Focus
                </button>
              </div>
              <SectionPreview section={active} />
              {descendants.map((child) => (
                <div className="read-child" key={child.id}>
                  <SectionPreview section={child} />
                </div>
              ))}
            </article>
          ) : (
            <div className="write">
              <div className="write-head">
                <div className="write-meta">
                  <select
                    className="bare-select"
                    value={active.kind}
                    onChange={(event) => updateSection(active.id, { kind: event.target.value as SectionKind })}
                    aria-label="Section kind"
                  >
                    {Object.values(SECTION_KINDS).map((info) => (
                      <option key={info.kind} value={info.kind}>
                        {info.label}
                      </option>
                    ))}
                  </select>
                  <span className="write-count">{sectionWords(active).toLocaleString("en-GB")} words</span>
                </div>
                <AutoText
                  className="write-title"
                  value={active.title}
                  placeholder="Untitled"
                  onChange={(value) => updateSection(active.id, { title: value })}
                  rows={1}
                />
                {active.subtitle || subtitleFor === active.id ? (
                  <input
                    className="write-subtitle"
                    value={active.subtitle}
                    placeholder=""
                    autoFocus={subtitleFor === active.id}
                    onChange={(event) => updateSection(active.id, { subtitle: event.target.value })}
                    onBlur={() => {
                      if (!active.subtitle) setSubtitleFor(null);
                    }}
                    aria-label="Subtitle"
                  />
                ) : (
                  <button type="button" className="write-add-subtitle" onClick={() => setSubtitleFor(active.id)}>
                    Add a subtitle
                  </button>
                )}
              </div>

              {children.length > 0 && (
                <section className="part-nav" aria-label="Inside this part">
                  <p className="part-nav-head">
                    <span>{sectionInfo(active.kind).label}</span>· {children.length}{" "}
                    {children.length === 1 ? "section" : "sections"}
                  </p>
                  <ul>
                    {children.map((child) => (
                      <li key={child.id}>
                        <button type="button" className="part-nav-row" onClick={() => setActiveId(child.id)}>
                          <span className="part-nav-kind">{child.label || sectionInfo(child.kind).label}</span>
                          <span className="part-nav-title">{child.title || "Untitled"}</span>
                          <span className="part-nav-words">{sectionWords(child).toLocaleString("en-GB")}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <div className="write-body">
                {active.blocks.map((block, index) => (
                  <div className={`block block-${block.kind}`} key={block.id}>
                    <div className="block-tools">
                      <select
                        value={block.kind}
                        onChange={(event) => updateBlock(active.id, block.id, { kind: event.target.value as BlockKind })}
                        aria-label="Block kind"
                      >
                        {BLOCK_KINDS.map((item) => (
                          <option key={item.kind} value={item.kind}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                      {block.kind === "code" && (
                        <input
                          className="block-lang"
                          type="text"
                          value={block.language ?? ""}
                          placeholder="language"
                          aria-label="Code language"
                          onChange={(event) => updateBlock(active.id, block.id, { language: event.target.value })}
                        />
                      )}
                      <button type="button" className="ghost-icon" title="Move up" disabled={index === 0} onClick={() => moveBlock(block.id, "up")}>
                        <IconChevronDown size={13} className="flip" />
                      </button>
                      <button
                        type="button"
                        className="ghost-icon"
                        title="Move down"
                        disabled={index === active.blocks.length - 1}
                        onClick={() => moveBlock(block.id, "down")}
                      >
                        <IconChevronDown size={13} />
                      </button>
                      <button type="button" className="ghost-icon" title="Delete block" onClick={() => removeBlock(block.id)}>
                        <IconX size={13} />
                      </button>
                    </div>
                    {block.kind === "code" ? (
                      <AutoText
                        className={`block-text block-text-${block.kind}`}
                        value={block.text}
                        onChange={(text) => updateBlock(active.id, block.id, { text })}
                        placeholder="Paste code here. It stays exactly as written."
                        rows={3}
                      />
                    ) : (
                      <RichText
                        key={block.id}
                        dataBlock={block.id}
                        className={`block-text block-text-${block.kind}`}
                        value={block.text}
                        onChange={(text) => updateBlock(active.id, block.id, { text })}
                        verse={VERSE_KINDS.includes(block.kind)}
                        placeholder={
                          block.kind === "prose"
                            ? "Write here."
                            : block.kind === "poem"
                              ? "One line per line"
                              : block.kind === "heading"
                                ? "Heading"
                                : "Write here."
                        }
                      />
                    )}
                  </div>
                ))}
                <div className="block-add">
                  {BLOCK_KINDS.map((item) => (
                    <button type="button" key={item.kind} className="text-action" onClick={() => addBlock(item.kind)}>
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
        {focus && (
          <button type="button" className="focus-exit" onClick={() => setFocus(false)}>
            Exit focus
          </button>
        )}
      </main>

      <aside className="inspector" aria-label="Details">
        <div className="rail-top">
          <h2>Details</h2>
          <button type="button" className="ghost-icon" onClick={() => setInspectorOpen(false)} aria-label="Hide details">
            <IconX size={16} />
          </button>
        </div>
        <div className="inspector-scroll">
          {bookOpen && (
            <section className="panel-flat book-panel">
              <div className="panel-flat-head">
                <h3>Book details</h3>
                <button type="button" className="text-action" onClick={() => setBookOpen(false)}>
                  Done
                </button>
              </div>
              <CoverFace
                source={{
                  title: book.title,
                  subtitle: book.subtitle,
                  author: book.author,
                  seed: book.coverSeed,
                  preset: book.coverPreset,
                  file: book.coverFile,
                  slug,
                  version: book.updatedAt,
                }}
                className="inspector-cover"
              />
              <label className="field">
                <span>Title</span>
                <input type="text" value={book.title} onChange={(event) => void patchBookFields({ title: event.target.value })} />
              </label>
              <label className="field">
                <span>Subtitle</span>
                <input
                  type="text"
                  value={book.subtitle}
                  onChange={(event) => void patchBookFields({ subtitle: event.target.value })}
                />
              </label>
              <label className="field">
                <span>Author</span>
                <input type="text" value={book.author} onChange={(event) => void patchBookFields({ author: event.target.value })} />
              </label>
              <label className="field">
                <span>Edition</span>
                <input type="text" value={book.edition} onChange={(event) => void patchBookFields({ edition: event.target.value })} />
              </label>
              <label className="field">
                <span>Description</span>
                <AutoText value={book.description} onChange={(value) => void patchBookFields({ description: value })} rows={3} />
              </label>
              <Link href="/" className="quiet-link">
                Cover and picture in the library
              </Link>
              {book.sections[0] && (
                <div className="book-first-page">
                  <p className="panel-mini-head">First page</p>
                  <div className="page-sim" aria-hidden>
                    <SectionPreview section={book.sections[0]} />
                  </div>
                </div>
              )}

              <div className="history-block">
                <p className="panel-mini-head">Saved versions</p>
                {versions === null ? (
                  <p className="note">Reading the shelf…</p>
                ) : versions.length === 0 ? (
                  <p className="note">A copy is kept every ten minutes of work.</p>
                ) : (
                  <ul className="version-list">
                    {versions.slice(0, 6).map((version) => (
                      <li key={version.name}>
                        <span>
                          {when(version.savedAt)} · {version.words.toLocaleString("en-GB")} words
                        </span>
                        <button type="button" className="text-action" onClick={() => void restoreVersion(version.name)}>
                          Restore
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}

          {active && mode === "write" && (
            <>
              <section className="panel-flat">
                <h3>This part</h3>
                <label className="field">
                  <span>Label</span>
                  <input
                    type="text"
                    value={active.label}
                    placeholder={sectionInfo(active.kind).label}
                    onChange={(event) => updateSection(active.id, { label: event.target.value })}
                  />
                </label>
                <label className="field">
                  <span>Epigraph</span>
                  <AutoText
                    value={active.epigraph}
                    onChange={(value) => updateSection(active.id, { epigraph: value })}
                    placeholder="A quotation"
                    rows={2}
                  />
                </label>
                <label className="field">
                  <span>Source</span>
                  <input
                    type="text"
                    value={active.epigraphSource}
                    onChange={(event) => updateSection(active.id, { epigraphSource: event.target.value })}
                    placeholder="Who said it"
                  />
                </label>
                <label className="field">
                  <span>Topics, one per line</span>
                  <AutoText
                    value={active.topics.join("\n")}
                    onChange={(value) =>
                      updateSection(active.id, { topics: value.split("\n").map((line) => line.trim()).filter(Boolean) })
                    }
                    rows={3}
                  />
                </label>
                <TagsEditor tags={active.tags} onChange={(tags) => updateSection(active.id, { tags })} />
                <button type="button" className="text-action danger" onClick={() => void removeSection(active.id)}>
                  Delete this part
                </button>
              </section>

              <section className="panel-flat">
                <h3>Export this part</h3>
                <div className="text-row">
                  <a className="text-action" href={`/api/books/${slug}/export?kind=section&format=md&id=${active.id}`}>Markdown</a>
                  <a className="text-action" href={`/api/books/${slug}/export?kind=section&format=engine&id=${active.id}`}>Engine</a>
                  <a className="text-action" href={`/api/books/${slug}/export?kind=section&format=annotations&id=${active.id}`}>@@</a>
                  <a className="text-action" href={`/api/books/${slug}/export?kind=section&format=txt&id=${active.id}`}>Text</a>
                </div>
              </section>
            </>
          )}

          <section className="panel-flat">
            <h3>Export the book</h3>
            <div className="text-row">
              <a className="text-action" href={`/api/books/${slug}/export?kind=book&format=md`}>Markdown</a>
              <a className="text-action" href={`/api/books/${slug}/export?kind=book&format=engine`}>Engine</a>
              <a className="text-action" href={`/api/books/${slug}/export?kind=book&format=annotations`}>@@ source</a>
              <a className="text-action" href={`/api/books/${slug}/export?kind=book&format=txt`}>Text</a>
              <a className="text-action" href={`/api/books/${slug}/export?kind=book&format=epub`}>EPUB</a>
            </div>
          </section>
        </div>
      </aside>

      <SearchDialog
        open={searchOpen}
        slug={slug}
        book={book}
        onClose={() => setSearchOpen(false)}
        onJump={(id) => {
          setActiveId(id);
          setMode("write");
        }}
        onReplaced={(next) => adopt(next)}
      />

      <dialog ref={buildDialog} className="modal modal-wide" onClose={() => setBuildOpen(false)}>
        {buildOpen && (
          <div className="build-sheet">
            <div className="modal-head">
              <h2>Build</h2>
              <button type="button" className="ghost-icon" onClick={() => buildDialog.current?.close()} aria-label="Close">
                <IconX size={18} />
              </button>
            </div>

            <div className="build-sheet-grid">
              <div className="build-controls">
                <p className="build-note">
                  {book.sections.length} parts · {words.toLocaleString("en-GB")} words · {trim.width} × {trim.height}
                </p>

                <div className="preflight" aria-live="polite">
                  <p className="build-preview-head">Before the build</p>
                  {checks === null ? (
                    <p className="note">Checking the book…</p>
                  ) : (
                    <ul>
                      {checks.map((check) => (
                        <li className={`preflight-row is-${check.level}`} key={check.text}>
                          <span className="preflight-mark" aria-hidden>
                            {check.level === "ok" ? "✓" : check.level === "warn" ? "!" : "×"}
                          </span>
                          <span>{check.text}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="build-choice">
                  {(["both", "docx", "pdf"] as const).map((format) => (
                    <button
                      key={format}
                      type="button"
                      className="text-action"
                      aria-pressed={buildFormat === format}
                      onClick={() => setBuildFormat(format)}
                    >
                      {format === "both" ? "DOCX and PDF" : format.toUpperCase()}
                    </button>
                  ))}
                </div>
                <button type="button" className="btn btn-solid" onClick={() => void runBuild()} disabled={building}>
                  {building ? "Building…" : "Build the book"}
                </button>
                {buildError && <p className="form-error">{buildError}</p>}
                {buildResult && (
                  <div className="build-done">
                    <p className="build-pages">{buildResult.pages ? `${buildResult.pages} pages` : "Done"}</p>
                    {buildResult.warnings.map((warning) => (
                      <p className="build-warning" key={warning}>
                        {warning}
                      </p>
                    ))}
                    <div className="text-row">
                      <a className="text-action" href={`/api/books/${slug}/download?format=docx`}>Download DOCX</a>
                      {buildResult.pdf && (
                        <a className="text-action" href={`/api/books/${slug}/download?format=pdf`}>Download PDF</a>
                      )}
                      <a className="text-action" href={`/api/books/${slug}/export?kind=book&format=epub`}>Download EPUB</a>
                    </div>
                    {buildResult.buildHistory && buildResult.buildHistory.length > 1 && (
                      <div className="build-history">
                        <p className="panel-mini-head">Earlier builds</p>
                        <ul>
                          {buildResult.buildHistory.slice(1, 6).map((build) => (
                            <li key={build.name}>
                              <span>{build.at}</span>
                              {build.pdf && (
                                <a
                                  className="text-action"
                                  href={`/api/books/${slug}/download?format=pdf&build=${encodeURIComponent(build.name)}`}
                                >
                                  PDF
                                </a>
                              )}
                              {build.docx && (
                                <a
                                  className="text-action"
                                  href={`/api/books/${slug}/download?format=docx&build=${encodeURIComponent(build.name)}`}
                                >
                                  DOCX
                                </a>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
                <Link href={`/books/${slug}/build`} className="quiet-link build-more">
                  Design and full build page
                </Link>
              </div>

              <div className="build-preview">
                <p className="build-preview-head">
                  <IconEye size={14} /> Book preview
                </p>
                {previewPage === 0 ? (
                  <div className="build-cover-frame">
                    <CoverFace
                      source={{
                        title: book.title,
                        subtitle: book.subtitle,
                        author: book.author,
                        seed: book.coverSeed,
                        preset: book.coverPreset,
                        file: book.coverFile,
                        slug,
                        version: book.updatedAt,
                      }}
                    />
                  </div>
                ) : (
                  <div
                    className="page-sim"
                    style={{
                      aspectRatio: `${{ "5in": 5, "5.5in": 5.5, "6in": 6, "148mm": 5.83, "210mm": 8.27 }[trim.width] ?? 5} / ${{ "8in": 8, "8.5in": 8.5, "9in": 9, "210mm": 8.27, "297mm": 11.69 }[trim.height] ?? 8}`,
                    }}
                  >
                    {book.sections[previewPage - 1] ? <SectionPreview section={book.sections[previewPage - 1]} /> : null}
                  </div>
                )}
                <div className="preview-nav">
                  <button
                    type="button"
                    className="ghost-icon"
                    aria-label="Previous page"
                    disabled={previewPage === 0}
                    onClick={() => setPreviewPage((page) => Math.max(0, page - 1))}
                  >
                    <IconChevronDown size={16} className="flip" />
                  </button>
                  <p>
                    {previewPage === 0
                      ? "Cover"
                      : `${sectionName(book.sections[previewPage - 1])} · ${previewPage} of ${book.sections.length}`}
                  </p>
                  <button
                    type="button"
                    className="ghost-icon"
                    aria-label="Next page"
                    disabled={previewPage >= book.sections.length}
                    onClick={() => setPreviewPage((page) => Math.min(book.sections.length, page + 1))}
                  >
                    <IconChevronDown size={16} />
                  </button>
                </div>
                <p className="build-preview-note">Approximate. The build sets the exact type.</p>

                {realPages.length > 0 && (
                  <div className="real-pages">
                    <p className="build-preview-head">
                      <IconEye size={14} /> Real pages
                    </p>
                    <img
                      src={`/api/books/${slug}/pages/${realPages[realPage] ?? realPages[0]}`}
                      alt={`Page ${realPage + 1}`}
                      className="real-page"
                    />
                    <div className="preview-nav">
                      <button
                        type="button"
                        className="ghost-icon"
                        aria-label="Previous real page"
                        disabled={realPage === 0}
                        onClick={() => setRealPage((page) => Math.max(0, page - 1))}
                      >
                        <IconChevronDown size={16} className="flip" />
                      </button>
                      <p>
                        Page {realPage + 1} of {buildResult?.pages ?? realPages.length}
                      </p>
                      <button
                        type="button"
                        className="ghost-icon"
                        aria-label="Next real page"
                        disabled={realPage >= realPages.length - 1}
                        onClick={() => setRealPage((page) => Math.min(realPages.length - 1, page + 1))}
                      >
                        <IconChevronDown size={16} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

function TagsEditor({ tags, onChange }: { tags: string[]; onChange: (tags: string[]) => void }) {
  const [value, setValue] = useState("");
  return (
    <div className="field">
      <span>Tags</span>
      {tags.length > 0 && (
        <div className="tag-row">
          {tags.map((tag) => (
            <button type="button" className="tag" key={tag} onClick={() => onChange(tags.filter((item) => item !== tag))}>
              {tag} ×
            </button>
          ))}
        </div>
      )}
      <form
        className="tag-form"
        onSubmit={(event) => {
          event.preventDefault();
          const clean = value.trim();
          if (!clean) return;
          if (!tags.includes(clean)) onChange([...tags, clean]);
          setValue("");
        }}
      >
        <input type="text" value={value} onChange={(event) => setValue(event.target.value)} placeholder="Add a tag" aria-label="Add a tag" />
      </form>
    </div>
  );
}
