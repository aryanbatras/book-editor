import { newBlock, newId } from "./ids";
import { groupOf, sectionInfo } from "./model";
import type { Block, Book, Section, SectionKind } from "./model";

const WORDS = [
  "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen", "Twenty",
];

export function numberWord(value: number): string {
  return WORDS[value - 1] ?? String(value);
}

function nextLabel(book: Book, kind: SectionKind): string {
  if (kind === "chapter" || kind === "part") {
    const count = book.sections.filter((section) => section.kind === kind).length;
    return `${kind === "chapter" ? "Chapter" : "Part"} ${numberWord(count + 1)}`;
  }
  if (kind === "piece") return "Piece";
  if (kind === "appendix") {
    const count = book.sections.filter((section) => section.kind === "appendix").length;
    return `Appendix ${"ABCDEFGHIJKLMNOPQRSTUVWXYZ"[count] ?? count + 1}`;
  }
  return "";
}

export function insertSection(book: Book, kind: SectionKind, afterId?: string): { book: Book; sectionId: string } {
  const now = new Date().toISOString();
  const section: Section = {
    id: newId("s"),
    kind,
    label: nextLabel(book, kind),
    title: "",
    subtitle: "",
    epigraph: "",
    epigraphSource: "",
    topics: [],
    tags: [],
    blocks: [newBlock(kind === "part" ? "prose" : "prose", "")],
    createdAt: now,
    updatedAt: now,
  };
  const sections = [...book.sections];
  const group = groupOf(kind);
  let index: number;

  if (afterId) {
    const found = sections.findIndex((item) => item.id === afterId);
    index = found >= 0 ? found + 1 : sections.length;
  } else {
    let last = -1;
    sections.forEach((item, position) => {
      if (groupOf(item.kind) === group) last = position;
    });
    if (last >= 0) index = last + 1;
    else if (group === "front") index = 0;
    else if (group === "body") {
      const firstBack = sections.findIndex((item) => groupOf(item.kind) === "back");
      index = firstBack >= 0 ? firstBack : sections.length;
    } else index = sections.length;
  }

  sections.splice(index, 0, section);
  return { book: { ...book, sections, updatedAt: now }, sectionId: section.id };
}

export function moveSection(book: Book, id: string, direction: "up" | "down"): Book {
  const sections = [...book.sections];
  const index = sections.findIndex((section) => section.id === id);
  if (index < 0) return book;
  const target = direction === "up" ? index - 1 : index + 1;
  if (target < 0 || target >= sections.length) return book;
  const [section] = sections.splice(index, 1);
  sections.splice(target, 0, section);
  return { ...book, sections, updatedAt: new Date().toISOString() };
}

export function duplicateSection(book: Book, id: string): { book: Book; sectionId: string } {
  const index = book.sections.findIndex((section) => section.id === id);
  if (index < 0) return { book, sectionId: "" };
  const now = new Date().toISOString();
  const source = book.sections[index];
  const copy: Section = {
    ...source,
    id: newId("s"),
    title: source.title ? `${source.title} (copy)` : "",
    blocks: source.blocks.map((block) => ({ ...block, id: newId("b") })),
    createdAt: now,
    updatedAt: now,
  };
  const sections = [...book.sections];
  sections.splice(index + 1, 0, copy);
  return { book: { ...book, sections, updatedAt: now }, sectionId: copy.id };
}

export function removeSection(book: Book, id: string): Book {
  const sections = book.sections.filter((section) => section.id !== id);
  if (sections.length === book.sections.length) return book;
  return { ...book, sections, updatedAt: new Date().toISOString() };
}

/** Delete keeps the section in the trash, so a mistake costs one click. */
export function trashSection(book: Book, id: string): Book {
  const section = book.sections.find((item) => item.id === id);
  if (!section) return book;
  const now = new Date().toISOString();
  return {
    ...book,
    sections: book.sections.filter((item) => item.id !== id),
    trash: [{ section, deletedAt: now }, ...(book.trash ?? [])].slice(0, 60),
    updatedAt: now,
  };
}

/** Put a trashed section back just after `afterId`, or at the end. */
export function restoreSection(book: Book, id: string, afterId?: string): Book {
  const entry = (book.trash ?? []).find((item) => item.section.id === id);
  if (!entry) return book;
  const now = new Date().toISOString();
  const sections = [...book.sections];
  const index = afterId ? sections.findIndex((item) => item.id === afterId) : -1;
  sections.splice(index >= 0 ? index + 1 : sections.length, 0, entry.section);
  return {
    ...book,
    sections,
    trash: (book.trash ?? []).filter((item) => item.section.id !== id),
    updatedAt: now,
  };
}

export function deleteFromTrash(book: Book, id: string): Book {
  const trash = (book.trash ?? []).filter((item) => item.section.id !== id);
  if (trash.length === (book.trash ?? []).length) return book;
  return { ...book, trash, updatedAt: new Date().toISOString() };
}

/** Move sections to a new place in the flat order. Drag and drop uses this. */
export function placeSections(book: Book, ids: string[], afterId: string | null): Book {
  if (!ids.length) return book;
  const moving = ids.filter((id) => id !== afterId);
  if (!moving.length) return book;
  const carried = book.sections.filter((section) => moving.includes(section.id));
  if (!carried.length) return book;
  const rest = book.sections.filter((section) => !moving.includes(section.id));
  const index = afterId === null ? -1 : rest.findIndex((section) => section.id === afterId);
  const at = afterId === null ? 0 : index < 0 ? rest.length : index + 1;
  rest.splice(at, 0, ...carried);
  return { ...book, sections: rest, updatedAt: new Date().toISOString() };
}

export function placeSection(book: Book, id: string, afterId: string | null): Book {
  return placeSections(book, [id], afterId);
}

const SECTION_FIELDS = [
  "kind",
  "label",
  "title",
  "subtitle",
  "epigraph",
  "epigraphSource",
  "topics",
  "tags",
] as const;

export function patchSection(book: Book, id: string, changes: Record<string, unknown>): Book {
  let found = false;
  const sections = book.sections.map((section) => {
    if (section.id !== id) return section;
    found = true;
    const next: Section = { ...section, updatedAt: new Date().toISOString() };
    for (const field of SECTION_FIELDS) {
      const value = changes[field];
      if (value === undefined) continue;
      if (field === "topics" || field === "tags") {
        if (Array.isArray(value)) next[field] = value.map(String).map((item) => item.trim()).filter(Boolean);
      } else if (field === "kind") {
        if (typeof value === "string") next.kind = value as SectionKind;
      } else if (typeof value === "string") {
        next[field] = value;
      }
    }
    if (Array.isArray(changes.blocks)) {
      next.blocks = (changes.blocks as unknown[])
        .filter((block): block is Block => typeof block === "object" && block !== null)
        .map((block) => ({
          id: typeof block.id === "string" && block.id ? block.id : newId("b"),
          kind: block.kind,
          text: typeof block.text === "string" ? block.text : "",
          ...(typeof block.language === "string" && block.language ? { language: block.language } : {}),
        }));
    }
    return next;
  });
  if (!found) return book;
  return { ...book, sections, updatedAt: new Date().toISOString() };
}

const BOOK_FIELDS = [
  "title",
  "subtitle",
  "author",
  "edition",
  "language",
  "description",
  "coverSeed",
  "coverPreset",
  "coverFile",
] as const;

export function patchBook(book: Book, changes: Record<string, unknown>): Book {
  const next: Book = { ...book, updatedAt: new Date().toISOString() };
  for (const field of BOOK_FIELDS) {
    if (typeof changes[field] === "string") next[field] = String(changes[field]);
  }
  if (changes.design && typeof changes.design === "object") {
    const design = changes.design as Partial<Book["design"]>;
    next.design = {
      trim: { ...book.design.trim, ...(design.trim ?? {}) },
      margins: { ...book.design.margins, ...(design.margins ?? {}) },
      typography: { ...book.design.typography, ...(design.typography ?? {}) },
      front_matter: { ...book.design.front_matter, ...(design.front_matter ?? {}) },
      basename: design.basename ?? book.design.basename,
    };
  }
  return next;
}

export function sectionHint(kind: SectionKind): string {
  return sectionInfo(kind).hint;
}
