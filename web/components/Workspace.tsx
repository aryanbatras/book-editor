"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { IconArrowLeft, IconChevronDown, IconCopy, IconDownload, IconEye, IconLayers, IconPen, IconPlus, IconTrash, IconX } from "./icons";
import { SectionPreview } from "./SectionPreview";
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

type SaveState = "saved" | "saving" | "error" | "offline";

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

function SectionRow({
  section,
  active,
  onSelect,
  onMove,
  onDuplicate,
  onRemove,
}: {
  section: Section;
  active: boolean;
  onSelect: () => void;
  onMove: (direction: "up" | "down") => void;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const info = sectionInfo(section.kind);
  return (
    <li className={`rail-item ${active ? "is-active" : ""}`}>
      <button type="button" className="rail-item-main" onClick={onSelect} aria-current={active ? "true" : undefined}>
        <span className={`rail-dot rail-dot-${info.group}`} aria-hidden />
        <span className="rail-item-text">
          <span className="rail-item-kind">{section.label || info.label}</span>
          {section.title && <span className="rail-item-title">{section.title}</span>}
        </span>
      </button>
      <span className="rail-item-actions">
        <button type="button" className="icon-btn" title="Move up" onClick={() => onMove("up")}>
          <IconChevronDown size={14} className="flip" />
        </button>
        <button type="button" className="icon-btn" title="Move down" onClick={() => onMove("down")}>
          <IconChevronDown size={14} />
        </button>
        <button type="button" className="icon-btn" title="Duplicate" onClick={onDuplicate}>
          <IconCopy size={14} />
        </button>
        <button type="button" className="icon-btn danger" title="Delete" onClick={onRemove}>
          <IconTrash size={14} />
        </button>
      </span>
    </li>
  );
}

export function Workspace({ slug, initialBook }: { slug: string; initialBook: Book }) {
  const [book, setBook] = useState<Book>(initialBook);
  const [activeId, setActiveId] = useState<string>(
    initialBook.sections.find((section) => section.blocks.some((block) => block.text.trim()))?.id ??
      initialBook.sections[0]?.id ??
      "",
  );
  const [mode, setMode] = useState<"write" | "read">("write");
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [addGroup, setAddGroup] = useState<SectionGroup | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);

  const bookRef = useRef(book);
  const dirty = useRef<Set<string>>(new Set());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef<Promise<void> | null>(null);

  useEffect(() => {
    bookRef.current = book;
  }, [book]);

  const active = book.sections.find((section) => section.id === activeId) ?? book.sections[0];

  const groups = useMemo(() => {
    return GROUP_ORDER.map((group) => ({
      group,
      label: GROUP_LABELS[group],
      sections: book.sections.filter((section) => sectionInfo(section.kind).group === group),
    }));
  }, [book.sections]);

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
            }),
          });
          if (!response.ok) throw new Error("save failed");
        } catch {
          dirty.current.add(section.id);
          setSaveState("error");
        }
      }
    })();
    inFlight.current = run;
    await run;
    inFlight.current = null;
    if (dirty.current.size) {
      setSaveState("saving");
      timer.current = setTimeout(() => void flush(), 1500);
    } else {
      setSaveState("saved");
    }
  }, [slug]);

  const queueSave = useCallback(
    (id: string) => {
      dirty.current.add(id);
      setSaveState("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 900);
    },
    [flush],
  );

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void flush();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flush]);

  useEffect(() => {
    if (saveState !== "saving") return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saveState]);

  function updateSection(id: string, patch: Partial<Section>): void {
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
    const blocks = [...active.blocks, newBlock(kind, "")];
    updateSection(active.id, { blocks });
    requestAnimationFrame(() => {
      document.querySelector<HTMLTextAreaElement>(`[data-block="${blocks[blocks.length - 1].id}"]`)?.focus();
    });
  }

  function removeBlock(blockId: string): void {
    if (!active) return;
    const blocks = active.blocks.filter((block) => block.id !== blockId);
    updateSection(active.id, { blocks: blocks.length ? blocks : [newBlock("prose", "")] });
  }

  function moveBlock(blockId: string, direction: "up" | "down"): void {
    if (!active) return;
    const blocks = [...active.blocks];
    const index = blocks.findIndex((block) => block.id === blockId);
    const target = direction === "up" ? index - 1 : index + 1;
    if (index < 0 || target < 0 || target >= blocks.length) return;
    const [block] = blocks.splice(index, 1);
    blocks.splice(target, 0, block);
    updateSection(active.id, { blocks });
  }

  async function structure(body: Record<string, unknown>): Promise<void> {
    await flush();
    const response = await fetch(`/api/books/${slug}/sections`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setSaveState("error");
      return;
    }
    setBook(payload.book as Book);
    dirty.current.clear();
    setSaveState("saved");
    if (typeof payload.sectionId === "string" && payload.sectionId) {
      setActiveId(payload.sectionId);
      setMode("write");
    }
  }

  async function addSection(kind: SectionKind): Promise<void> {
    setAddGroup(null);
    await structure({ action: "add", kind, afterId: active?.id });
  }

  async function removeSection(id: string): Promise<void> {
    const section = book.sections.find((item) => item.id === id);
    if (!section) return;
    if (!window.confirm(`Delete “${sectionName(section)}”? This cannot be undone.`)) return;
    const index = book.sections.findIndex((item) => item.id === id);
    const neighbour = book.sections[index + 1] ?? book.sections[index - 1];
    await flush();
    dirty.current.delete(id);
    await structure({ action: "remove", id });
    if (neighbour) setActiveId(neighbour.id);
  }

  async function patchBookFields(changes: Partial<Book>): Promise<void> {
    setBook((current) => ({ ...current, ...changes }));
    try {
      const response = await fetch(`/api/books/${slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      if (!response.ok) throw new Error("save failed");
      setSaveState("saved");
    } catch {
      setSaveState("error");
    }
  }

  const words = bookWords(book);
  const sectionCount = book.sections.length;
  const base = book.design.basename || "book";

  return (
    <div className="studio">
      <aside className="rail" aria-label="Book contents">
        <div className="rail-head">
          <Link href="/" className="rail-back">
            <IconArrowLeft size={15} />
            Library
          </Link>
          <h1 className="rail-title">{book.title}</h1>
          <p className="rail-meta">
            {book.author || "No author"} · {sectionCount} {sectionCount === 1 ? "part" : "parts"} ·{" "}
            {words.toLocaleString("en-GB")} words
          </p>
        </div>

        <div className="rail-scroll">
          {groups.map(({ group, label, sections }) => (
            <section className="rail-group" key={group}>
              <div className="rail-group-head">
                <span>{label}</span>
                <button
                  type="button"
                  className="icon-btn"
                  title={`Add to ${label.toLowerCase()}`}
                  onClick={() => setAddGroup((current) => (current === group ? null : group))}
                >
                  <IconPlus size={14} />
                </button>
              </div>
              {addGroup === group && (
                <div className="add-menu" role="menu">
                  <div className="add-menu-head">
                    <span>Add a part</span>
                    <button type="button" className="icon-btn" onClick={() => setAddGroup(null)} aria-label="Close">
                      <IconX size={13} />
                    </button>
                  </div>
                  {(Object.values(SECTION_KINDS) as (typeof SECTION_KINDS)[SectionKind][])
                    .filter((info) => info.group === group)
                    .map((info) => (
                      <button
                        type="button"
                        key={info.kind}
                        className="add-menu-item"
                        onClick={() => void addSection(info.kind)}
                      >
                        <span>{info.label}</span>
                        <small>{info.hint}</small>
                      </button>
                    ))}
                </div>
              )}
              {sections.length === 0 ? (
                <p className="rail-empty">{group === "front" ? "No front matter" : group === "back" ? "No back matter" : "Empty"}</p>
              ) : (
                <ul className="rail-list">
                  {sections.map((section) => (
                    <SectionRow
                      key={section.id}
                      section={section}
                      active={section.id === active?.id}
                      onSelect={() => {
                        setActiveId(section.id);
                        setMode("write");
                      }}
                      onMove={(direction) => void structure({ action: "move", id: section.id, direction })}
                      onDuplicate={() => void structure({ action: "duplicate", id: section.id })}
                      onRemove={() => void removeSection(section.id)}
                    />
                  ))}
                </ul>
              )}
            </section>
          ))}
          {book.sections.length === 0 && (
            <div className="rail-start">
              <p>This book has no parts yet.</p>
              <button type="button" className="btn btn-primary" onClick={() => setAddGroup("body")}>
                <IconPlus size={16} /> Add a chapter
              </button>
            </div>
          )}
        </div>

        <div className="rail-foot">
          <Link href={`/books/${slug}/build`} className="btn btn-quiet btn-block">
            <IconLayers size={16} /> Design &amp; build
          </Link>
        </div>
      </aside>

      <main className="canvas">
        <div className="canvas-bar">
          <div className="seg" role="group" aria-label="View">
            <button type="button" aria-pressed={mode === "write"} onClick={() => setMode("write")}>
              <IconPen size={14} /> Write
            </button>
            <button type="button" aria-pressed={mode === "read"} onClick={() => setMode("read")}>
              <IconEye size={14} /> Read
            </button>
          </div>

          <span className={`save-pill ${saveState}`} role="status" aria-live="polite">
            <span className="save-dot" />
            {saveState === "saved" ? "Saved to disk" : saveState === "saving" ? "Saving…" : "Not saved — retry"}
          </span>

          <div className="canvas-bar-actions">
            <a className="icon-btn lg" href={`/api/books/${slug}/export?kind=book&format=md`} title="Export the book as Markdown">
              <IconDownload size={17} />
            </a>
            <button type="button" className="icon-btn lg inspector-toggle" onClick={() => setInspectorOpen((open) => !open)} title="Details">
              <IconLayers size={17} />
            </button>
            <Link href={`/books/${slug}/build`} className="btn btn-primary btn-sm">
              Build
            </Link>
          </div>
        </div>

        <div className="canvas-scroll">
          {!active ? (
            <div className="paper">
              <div className="empty-state">
                <h2>Start the book</h2>
                <p>Add a chapter, a prologue, or a part. Everything is stored as JSON on this machine.</p>
                <button type="button" className="btn btn-primary" onClick={() => void addSection("chapter")}>
                  <IconPlus size={16} /> Add Chapter One
                </button>
              </div>
            </div>
          ) : mode === "read" ? (
            <div className="paper">
              <SectionPreview section={active} />
            </div>
          ) : (
            <div className="paper paper-write">
              <div className="write-head">
                <div className="write-head-row">
                  <select
                    className="kind-select"
                    value={active.kind}
                    onChange={(event) => updateSection(active.id, { kind: event.target.value as SectionKind })}
                    aria-label="Section kind"
                  >
                    {(Object.values(SECTION_KINDS) as (typeof SECTION_KINDS)[SectionKind][]).map((info) => (
                      <option key={info.kind} value={info.kind}>
                        {info.label}
                      </option>
                    ))}
                  </select>
                  <span className="write-count">{sectionWords(active).toLocaleString("en-GB")} words</span>
                </div>
                <input
                  className="write-label"
                  value={active.label}
                  placeholder={sectionInfo(active.kind).label}
                  onChange={(event) => updateSection(active.id, { label: event.target.value })}
                  aria-label="Label"
                />
                <input
                  className="write-title"
                  value={active.title}
                  placeholder="Untitled"
                  onChange={(event) => updateSection(active.id, { title: event.target.value })}
                  aria-label="Title"
                />
                <input
                  className="write-subtitle"
                  value={active.subtitle}
                  placeholder="Add a subtitle"
                  onChange={(event) => updateSection(active.id, { subtitle: event.target.value })}
                  aria-label="Subtitle"
                />
              </div>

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
                      <button type="button" className="icon-btn" title="Move up" disabled={index === 0} onClick={() => moveBlock(block.id, "up")}>
                        <IconChevronDown size={13} className="flip" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        title="Move down"
                        disabled={index === active.blocks.length - 1}
                        onClick={() => moveBlock(block.id, "down")}
                      >
                        <IconChevronDown size={13} />
                      </button>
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
                      <button type="button" className="icon-btn danger" title="Delete block" onClick={() => removeBlock(block.id)}>
                        <IconTrash size={13} />
                      </button>
                    </div>
                    <AutoText
                      className={`block-text block-text-${block.kind}`}
                      value={block.text}
                      onChange={(text) => updateBlock(active.id, block.id, { text })}
                      placeholder={
                        block.kind === "prose"
                          ? "Write here. Leave an empty line to start a new paragraph."
                          : block.kind === "poem"
                            ? "One line of verse per line."
                            : block.kind === "heading"
                              ? "Heading"
                              : "Write here."
                      }
                      rows={block.kind === "prose" ? 3 : 2}
                    />
                  </div>
                ))}

                {active.blocks.length === 0 && (
                  <button type="button" className="write-empty" onClick={() => addBlock("prose")}>
                    <span>This {sectionInfo(active.kind).label.toLowerCase()} has no text yet.</span>
                    <span className="write-empty-cta">Start writing</span>
                  </button>
                )}

                <div className="block-add">
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => addBlock("prose")}>
                    <IconPlus size={14} /> Paragraph
                  </button>
                  {BLOCK_KINDS.filter((item) => item.kind !== "prose").map((item) => (
                    <button type="button" key={item.kind} className="chip-btn" onClick={() => addBlock(item.kind)}>
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <aside className={`inspector ${inspectorOpen ? "is-open" : ""}`} aria-label="Details">
        <div className="inspector-scroll">
          {active && mode === "write" && (
            <>
              <section className="inspect-block">
                <h2>This part</h2>
                <label className="field">
                  <span>Epigraph</span>
                  <AutoText
                    value={active.epigraph}
                    onChange={(value) => updateSection(active.id, { epigraph: value })}
                    placeholder="A quotation that opens the part"
                    rows={2}
                  />
                </label>
                <label className="field">
                  <span>Epigraph source</span>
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
                    placeholder="I. Wisdom"
                    rows={3}
                  />
                </label>
                <TagsEditor
                  tags={active.tags}
                  onChange={(tags) => updateSection(active.id, { tags })}
                />
                <button type="button" className="btn btn-danger btn-sm btn-block" onClick={() => void removeSection(active.id)}>
                  <IconTrash size={14} /> Delete this part
                </button>
              </section>

              <section className="inspect-block">
                <h2>Export this part</h2>
                <div className="export-row">
                  <a className="chip-btn" href={`/api/books/${slug}/export?kind=section&format=md&id=${active.id}`}>
                    Markdown
                  </a>
                  <a className="chip-btn" href={`/api/books/${slug}/export?kind=section&format=engine&id=${active.id}`}>
                    Engine
                  </a>
                  <a className="chip-btn" href={`/api/books/${slug}/export?kind=section&format=annotations&id=${active.id}`}>
                    @@
                  </a>
                  <a className="chip-btn" href={`/api/books/${slug}/export?kind=section&format=txt&id=${active.id}`}>
                    Text
                  </a>
                  <a className="chip-btn" href={`/api/books/${slug}/export?kind=section&format=json&id=${active.id}`}>
                    JSON
                  </a>
                </div>
              </section>
            </>
          )}

          <section className="inspect-block">
            <h2>Book details</h2>
            <label className="field">
              <span>Title</span>
              <input type="text" value={book.title} onChange={(event) => void patchBookFields({ title: event.target.value })} />
            </label>
            <label className="field">
              <span>Subtitle</span>
              <input type="text" value={book.subtitle} onChange={(event) => void patchBookFields({ subtitle: event.target.value })} />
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
              <AutoText
                value={book.description}
                onChange={(value) => void patchBookFields({ description: value })}
                placeholder="One line for the library shelf"
                rows={2}
              />
            </label>
          </section>

          <section className="inspect-block">
            <h2>The whole book</h2>
            <div className="export-row">
              <a className="chip-btn" href={`/api/books/${slug}/export?kind=book&format=md`}>
                Markdown
              </a>
              <a className="chip-btn" href={`/api/books/${slug}/export?kind=book&format=engine`}>
                Engine
              </a>
              <a className="chip-btn" href={`/api/books/${slug}/export?kind=book&format=annotations`}>
                @@ source
              </a>
              <a className="chip-btn" href={`/api/books/${slug}/export?kind=book&format=txt`}>
                Text
              </a>
              <a className="chip-btn" href={`/api/books/${slug}/export?kind=book&format=json`}>
                JSON
              </a>
            </div>
            <p className="note">
              {base}.md · {base}.txt · {sectionCount} parts
            </p>
          </section>

          <p className="note">Everything is saved as JSON in this book&apos;s folder. Cmd or Ctrl + S saves now.</p>
        </div>
      </aside>
    </div>
  );
}

function TagsEditor({ tags, onChange }: { tags: string[]; onChange: (tags: string[]) => void }) {
  const [value, setValue] = useState("");
  return (
    <div className="field">
      <span>Tags</span>
      {tags.length > 0 && (
        <ul className="tag-list">
          {tags.map((tag) => (
            <li key={tag}>
              {tag}
              <button type="button" aria-label={`Remove ${tag}`} onClick={() => onChange(tags.filter((item) => item !== tag))}>
                <IconX size={11} />
              </button>
            </li>
          ))}
        </ul>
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
        <input
          type="text"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Add a tag"
          aria-label="Add a tag"
        />
        <button type="submit" disabled={!value.trim()}>
          Add
        </button>
      </form>
    </div>
  );
}

