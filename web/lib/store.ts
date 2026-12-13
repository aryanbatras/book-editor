import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { looksLikeAnnotations, parseAnnotations, parseMarkdownBook, parseMarkdownSection } from "./annotations";
import { engineJson } from "./engine";
import { newBlock, newId, slugify } from "./ids";
import { defaultDesign, type Book, type Block, type BookSummary, type Section, type SectionKind } from "./model";
import { bookWords } from "./model";

type LibraryEntry = {
  slug: string;
  root: string;
  added: string;
};

const home = process.env.BOOK_EDITOR_HOME || path.join(os.homedir(), ".book-editor");
export const projectRoot = path.join(home, "projects");
const libraryPath = path.join(home, "library.json");
const legacyPath = path.join(home, "projects.json");

const SLUG = /^[a-z0-9][a-z0-9-]{0,80}$/;

export class BookError extends Error {
  code: string;
  constructor(message: string, code = "book_error") {
    super(message);
    this.name = "BookError";
    this.code = code;
  }
}

function stamp(): string {
  return new Date().toISOString();
}

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    if (error instanceof SyntaxError) throw new BookError(`${path.basename(file)} is not valid JSON.`, "bad_json");
    throw error;
  }
}

async function writeJson(file: string, data: unknown): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(data, null, 2) + "\n", "utf8");
  await fs.rename(temporary, file);
}

async function readLibrary(): Promise<LibraryEntry[]> {
  await fs.mkdir(projectRoot, { recursive: true });
  const current = await readJson<LibraryEntry[]>(libraryPath);
  if (Array.isArray(current)) return current.filter(validEntry);
  const legacy = await readJson<LibraryEntry[]>(legacyPath);
  const entries = Array.isArray(legacy) ? legacy.filter(validEntry) : [];
  if (entries.length) await writeJson(libraryPath, entries);
  return entries;
}

function validEntry(value: unknown): value is LibraryEntry {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as LibraryEntry;
  return typeof entry.slug === "string" && typeof entry.root === "string";
}

export async function findEntry(slug: string): Promise<LibraryEntry> {
  if (!SLUG.test(slug)) throw new BookError("That book name is not valid.", "bad_slug");
  const entries = await readLibrary();
  const entry = entries.find((item) => item.slug === slug);
  if (!entry) throw new BookError(`No book is called ${slug}.`, "not_found");
  return entry;
}

async function addEntry(root: string): Promise<LibraryEntry> {
  const entries = await readLibrary();
  const absolute = path.resolve(root);
  const existing = entries.find((entry) => entry.root === absolute);
  if (existing) return existing;
  const base = slugify(path.basename(absolute));
  let slug = base;
  let counter = 2;
  while (entries.some((entry) => entry.slug === slug)) {
    slug = `${base}-${counter}`;
    counter += 1;
  }
  const entry: LibraryEntry = { slug, root: absolute, added: stamp() };
  await writeJson(libraryPath, [...entries, entry]);
  return entry;
}

async function uniqueRoot(title: string): Promise<{ slug: string; root: string }> {
  const entries = await readLibrary();
  const base = slugify(title, "book");
  let slug = base;
  let counter = 2;
  while (entries.some((entry) => entry.slug === slug)) {
    slug = `${base}-${counter}`;
    counter += 1;
  }
  return { slug, root: path.join(projectRoot, slug) };
}

export async function createBook(input: {
  title: string;
  author?: string;
  subtitle?: string;
  sections?: Section[];
}): Promise<string> {
  const title = input.title.trim() || "Untitled";
  const { root } = await uniqueRoot(title);
  await fs.mkdir(path.join(root, "out"), { recursive: true });
  const now = stamp();
  const book: Book = {
    schemaVersion: 1,
    title,
    subtitle: input.subtitle?.trim() ?? "",
    author: input.author?.trim() ?? "",
    edition: "",
    language: "en",
    description: "",
    coverSeed: "",
    coverPreset: "",
    coverFile: "",
    design: defaultDesign(title),
    sections: input.sections ?? [
      {
        id: newId("s"),
        kind: "chapter",
        label: "Chapter One",
        title: "",
        subtitle: "",
        epigraph: "",
        epigraphSource: "",
        topics: [],
        tags: [],
        blocks: [newBlock("prose", "")],
        createdAt: now,
        updatedAt: now,
      },
    ],
    trash: [],
    createdAt: now,
    updatedAt: now,
  };
  await writeJson(path.join(root, "book.json"), book);
  const entry = await addEntry(root);
  return entry.slug;
}

export async function duplicateBook(slug: string): Promise<string> {
  const entry = await findEntry(slug);
  const book = await loadBook(slug);
  const { root } = await uniqueRoot(`${book.title} copy`);
  await fs.mkdir(path.join(root, "out"), { recursive: true });
  const now = stamp();
  const copy: Book = {
    ...book,
    title: `${book.title} copy`,
    sections: book.sections.map((section) => ({
      ...section,
      id: newId("s"),
      blocks: section.blocks.map((block) => ({ ...block, id: newId("b") })),
      createdAt: now,
      updatedAt: now,
    })),
    trash: [],
    createdAt: now,
    updatedAt: now,
  };
  void entry;
  await writeJson(path.join(root, "book.json"), copy);
  const created = await addEntry(root);
  return created.slug;
}

export async function listBooks(): Promise<BookSummary[]> {
  const entries = await readLibrary();
  const summaries: BookSummary[] = [];
  for (const entry of entries) {
    try {
      const book = await loadBook(entry.slug);
      summaries.push({
        slug: entry.slug,
        title: book.title,
        subtitle: book.subtitle,
        author: book.author,
        description: book.description,
        coverSeed: book.coverSeed,
        coverPreset: book.coverPreset,
        coverFile: book.coverFile,
        sections: book.sections.length,
        chapters: book.sections.filter((section) => section.kind === "chapter").length,
        words: bookWords(book),
        trash: (book.trash ?? []).length,
        updatedAt: book.updatedAt,
      });
    } catch (error) {
      summaries.push({
        slug: entry.slug,
        title: path.basename(entry.root),
        subtitle: "",
        author: "",
        description: "",
        coverSeed: "",
        coverPreset: "",
        coverFile: "",
        sections: 0,
        chapters: 0,
        words: 0,
        trash: 0,
        updatedAt: entry.added,
        error: error instanceof Error ? error.message : "This book cannot be read.",
      });
    }
  }
  return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

const EDITOR_KINDS: SectionKind[] = [
  "dedication",
  "epigraph",
  "foreword",
  "preface",
  "acknowledgements",
  "introduction",
  "prologue",
  "part",
  "chapter",
  "piece",
  "practice",
  "section",
  "subhead",
  "versepart",
  "epilogue",
  "afterword",
  "appendix",
  "note",
  "glossary",
  "bibliography",
  "index",
  "about_author",
];

function normaliseSection(raw: Partial<Section>): Section {
  const now = stamp();
  const kind = EDITOR_KINDS.includes(raw.kind as SectionKind) ? (raw.kind as SectionKind) : "chapter";
  const blocks = Array.isArray(raw.blocks) ? raw.blocks : [];
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : newId("s"),
    kind,
    label: String(raw.label ?? ""),
    title: String(raw.title ?? ""),
    subtitle: String(raw.subtitle ?? ""),
    epigraph: String(raw.epigraph ?? ""),
    epigraphSource: String(raw.epigraphSource ?? ""),
    topics: Array.isArray(raw.topics) ? raw.topics.map(String) : [],
    tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
    blocks: blocks
      .filter((block): block is Block => typeof block === "object" && block !== null)
      .map((block: Block) => ({
        id: typeof block.id === "string" && block.id ? block.id : newId("b"),
        kind: block.kind ?? "prose",
        text: String(block.text ?? ""),
        ...(block.language ? { language: String(block.language) } : {}),
      })),
    createdAt: raw.createdAt ?? now,
    updatedAt: raw.updatedAt ?? now,
  };
}

export function normaliseBook(raw: Partial<Book>): Book {
  const now = stamp();
  const base = defaultDesign(String(raw.title ?? "Untitled"));
  const design = raw.design ?? base;
  return {
    schemaVersion: 1,
    title: String(raw.title ?? "Untitled"),
    subtitle: String(raw.subtitle ?? ""),
    author: String(raw.author ?? ""),
    edition: String(raw.edition ?? ""),
    language: String(raw.language ?? "en"),
    description: String(raw.description ?? ""),
    coverSeed: String(raw.coverSeed ?? ""),
    coverPreset: String(raw.coverPreset ?? ""),
    coverFile: String(raw.coverFile ?? ""),
    design: {
      trim: { ...base.trim, ...(design.trim ?? {}) },
      margins: { ...base.margins, ...(design.margins ?? {}) },
      typography: { ...base.typography, ...(design.typography ?? {}) },
      front_matter: { ...base.front_matter, ...(design.front_matter ?? {}) },
      basename: design.basename || base.basename,
    },
    sections: Array.isArray(raw.sections) ? raw.sections.map(normaliseSection) : [],
    trash: Array.isArray(raw.trash)
      ? (raw.trash as unknown[])
          .filter(
            (entry) =>
              typeof entry === "object" &&
              entry !== null &&
              typeof (entry as { section?: unknown }).section === "object",
          )
          .map((entry) => {
            const item = entry as { section: Partial<Section>; deletedAt?: string };
            return {
              section: normaliseSection(item.section),
              deletedAt: String(item.deletedAt ?? now),
            };
          })
      : [],
    createdAt: raw.createdAt ?? now,
    updatedAt: raw.updatedAt ?? now,
  };
}

type EngineSection = {
  kind: string;
  label?: string;
  title?: string;
  subtitle?: string;
  note?: string;
  intro?: string;
  epigraph?: string;
  epigraph_source?: string;
  topics?: string[];
  tags?: string[];
  blocks?: { kind: string; text: string }[];
};

type EngineInspect = {
  book: {
    title: string;
    subtitle: string;
    author: string;
    edition: string;
    language: string;
    config: Record<string, unknown>;
    sections: EngineSection[];
  };
};

/** A project made before book.json existed: read it once, then keep JSON. */
async function migrate(entry: LibraryEntry): Promise<Book> {
  const data = await engineJson<EngineInspect>(["inspect", entry.root]);
  const config = data.book.config as {
    trim?: Book["design"]["trim"];
    margins?: Book["design"]["margins"];
    typography?: Book["design"]["typography"];
    front_matter?: Book["design"]["front_matter"];
    output?: { basename?: string };
  };
  const base = defaultDesign(data.book.title);
  const design: Book["design"] = {
    trim: { ...base.trim, ...(config.trim ?? {}) },
    margins: { ...base.margins, ...(config.margins ?? {}) },
    typography: { ...base.typography, ...(config.typography ?? {}) },
    front_matter: { ...base.front_matter, ...(config.front_matter ?? {}) },
    basename: config.output?.basename || base.basename,
  };
  const now = stamp();
  const sections: Section[] = data.book.sections.map((section) => {
    const kindMap: Record<string, SectionKind> = {
      front_matter: "preface",
      division: "part",
      part: "part",
      prologue: "prologue",
      chapter: "chapter",
      piece: "piece",
      practice: "practice",
      section: "section",
      subhead: "subhead",
      versepart: "versepart",
      note: "note",
    };
    const blocks: Block[] = [];
    if (section.intro) blocks.push(newBlock("prose", section.intro));
    for (const block of section.blocks ?? []) {
      blocks.push(newBlock(block.kind as Block["kind"], block.text));
    }
    return {
      id: newId("s"),
      kind: kindMap[section.kind] ?? "chapter",
      label: section.label ?? "",
      title: section.title ?? "",
      subtitle: section.subtitle ?? "",
      epigraph: section.epigraph ?? "",
      epigraphSource: section.epigraph_source ?? "",
      topics: section.topics ?? [],
      tags: section.tags ?? [],
      blocks,
      createdAt: now,
      updatedAt: now,
    };
  });
  const book: Book = {
    schemaVersion: 1,
    title: data.book.title,
    subtitle: data.book.subtitle,
    author: data.book.author,
    edition: data.book.edition,
    language: data.book.language || "en",
    description: "",
    coverSeed: "",
    coverPreset: "",
    coverFile: "",
    design,
    sections,
    trash: [],
    createdAt: now,
    updatedAt: now,
  };
  await writeJson(path.join(entry.root, "book.json"), book);
  return book;
}

export async function loadBook(slug: string): Promise<Book> {
  const entry = await findEntry(slug);
  const raw = await readJson<Partial<Book>>(path.join(entry.root, "book.json"));
  if (!raw) return migrate(entry);
  const book = normaliseBook(raw);
  const cutoff = Date.now() - TRASH_DAYS * 24 * 60 * 60 * 1000;
  const stale = (book.trash ?? []).some((item) => Date.parse(item.deletedAt) < cutoff);
  if (!stale) return book;
  return purgeTrash(slug, book);
}

const SNAPSHOT_GAP = 10 * 60 * 1000;
const SNAPSHOT_KEEP = 40;
const TRASH_DAYS = 7;

export async function versionDir(slug: string): Promise<string> {
  const entry = await findEntry(slug);
  const dir = path.join(entry.root, "versions");
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

/** Keep a dated copy of the book at most every ten minutes. */
async function snapshot(root: string): Promise<void> {
  const file = path.join(root, "book.json");
  const current = await fs.readFile(file, "utf8").catch(() => null);
  if (!current) return;
  const dir = path.join(root, "versions");
  await fs.mkdir(dir, { recursive: true });
  const names = (await fs.readdir(dir)).filter((name) => name.endsWith(".json")).sort();
  const newest = names[names.length - 1];
  if (newest) {
    const info = await fs.stat(path.join(dir, newest)).catch(() => null);
    if (info && Date.now() - info.mtimeMs < SNAPSHOT_GAP) return;
  }
  const name = `${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  await fs.writeFile(path.join(dir, name), current, "utf8");
  for (const old of names.slice(0, Math.max(0, names.length - SNAPSHOT_KEEP + 1))) {
    await fs.rm(path.join(dir, old), { force: true });
  }
}

export async function listVersions(slug: string): Promise<{ name: string; savedAt: string; words: number }[]> {
  const dir = await versionDir(slug);
  const names = (await fs.readdir(dir)).filter((name) => name.endsWith(".json")).sort().reverse();
  const rows: { name: string; savedAt: string; words: number }[] = [];
  for (const name of names.slice(0, 20)) {
    const info = await fs.stat(path.join(dir, name)).catch(() => null);
    const raw = await readJson<Partial<Book>>(path.join(dir, name)).catch(() => null);
    rows.push({
      name,
      savedAt: info ? new Date(info.mtimeMs).toISOString() : "",
      words: raw ? bookWords(normaliseBook(raw)) : 0,
    });
  }
  return rows;
}

export async function restoreVersion(slug: string, name: string): Promise<Book> {
  const dir = await versionDir(slug);
  if (!/^[a-zA-Z0-9._-]+\.json$/.test(name)) throw new BookError("That version name is not valid.", "bad_version");
  const raw = await readJson<Partial<Book>>(path.join(dir, name));
  if (!raw) throw new BookError("That version is gone.", "not_found");
  return saveBook(slug, normaliseBook(raw));
}

/** Trash older than a week leaves for good. */
async function purgeTrash(slug: string, book: Book): Promise<Book> {
  const old = (book.trash ?? []).filter(
    (entry) => Date.now() - Date.parse(entry.deletedAt) > TRASH_DAYS * 24 * 60 * 60 * 1000,
  );
  if (!old.length) return book;
  const kept = (book.trash ?? []).filter((entry) => !old.includes(entry));
  return saveBook(slug, { ...book, trash: kept });
}

export async function saveBook(slug: string, book: Book): Promise<Book> {
  const entry = await findEntry(slug);
  await snapshot(entry.root);
  const next = normaliseBook({ ...book, updatedAt: stamp() });
  await writeJson(path.join(entry.root, "book.json"), next);
  return next;
}

export async function bookRoot(slug: string): Promise<string> {
  const entry = await findEntry(slug);
  return entry.root;
}

async function expandPath(input: string): Promise<string> {
  const trimmed = input.trim();
  if (!trimmed) throw new BookError("A source path is required.", "source_required");
  const expanded = trimmed.startsWith("~") ? path.join(os.homedir(), trimmed.slice(1)) : trimmed;
  return path.resolve(expanded);
}

export async function importBook(input: {
  source?: string;
  text?: string;
  title?: string;
  author?: string;
}): Promise<{ slug: string; warnings: string[] }> {
  const warnings: string[] = [];
  let sections: Section[] = [];
  let title = input.title?.trim() ?? "";

  if (input.text?.trim()) {
    if (looksLikeAnnotations(input.text)) {
      const parsed = parseAnnotations(input.text);
      sections = parsed.sections;
      warnings.push(...parsed.warnings);
    } else {
      const parsed = parseMarkdownBook(input.text);
      warnings.push(...parsed.warnings);
      sections = parsed.sections;
      if (!sections.length) {
        sections.push(normaliseSection({ kind: "chapter", blocks: [newBlock("prose", input.text.trim())] }));
      }
    }
  } else {
    const source = await expandPath(input.source ?? "");
    const stat = await fs.stat(source).catch(() => null);
    if (!stat) throw new BookError(`There is no file at ${source}.`, "not_found");
    if (stat.isDirectory()) {
      await fs.access(path.join(source, "book.yaml")).catch(() => {
        throw new BookError("A folder import needs a book.yaml inside it.", "not_a_project");
      });
      const entry = await addEntry(source);
      const book = await loadBook(entry.slug);
      if (!title) title = book.title;
      return { slug: entry.slug, warnings: ["The folder is linked in place. Its files stay where they are."] };
    }
    const text = await fs.readFile(source, "utf8");
    if (looksLikeAnnotations(text)) {
      const parsed = parseAnnotations(text);
      sections = parsed.sections;
      warnings.push(...parsed.warnings);
    } else {
      const parsed = parseMarkdownBook(text);
      warnings.push(...parsed.warnings);
      sections = parsed.sections;
      if (!sections.length) {
        const single = parseMarkdownSection(text);
        sections.push(single ?? normaliseSection({ kind: "chapter", blocks: [newBlock("prose", text.trim())] }));
      }
    }
    if (!title) title = path.basename(source).replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
  }

  if (!sections.length) throw new BookError("No sections were found in that source.", "empty_import");
  const slug = await createBook({ title: title || "Untitled", author: input.author, sections });
  return { slug, warnings };
}
