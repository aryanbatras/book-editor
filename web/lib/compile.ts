import fs from "node:fs/promises";
import path from "node:path";

import { engineJson } from "./engine";
import {
  annotationsSource,
  bookEngineMarkdown,
  bookMarkdown,
  bookText,
  engineFiles,
  sectionMarkdown,
  sectionMarkdownForReaders,
  sectionText,
} from "./format";
import { BookError, bookRoot, findEntry, loadBook, saveBook } from "./store";
import type { Book, Section } from "./model";

export type BuildResult = {
  docx: string;
  pdf: string | null;
  pages: number | null;
  warnings: string[];
};

export type Doctor = {
  python: string;
  libreoffice: string | null;
  fonts: Record<string, string>;
  pymupdf: string;
  docx: string;
};

async function writeEngineProject(book: Book, root: string): Promise<void> {
  const { config, files } = engineFiles(book);
  const manuscript = path.join(root, "manuscript");
  await fs.mkdir(manuscript, { recursive: true });
  await fs.mkdir(path.join(root, "out"), { recursive: true });
  for (const name of await fs.readdir(manuscript)) {
    if (name.endsWith(".md")) await fs.unlink(path.join(manuscript, name));
  }
  await fs.writeFile(path.join(root, "book.yaml"), config, "utf8");
  for (const file of files) {
    await fs.writeFile(path.join(manuscript, file.name), file.content, "utf8");
  }
}

export async function buildBook(slug: string, format: "docx" | "pdf" | "both"): Promise<BuildResult> {
  const book = await loadBook(slug);
  if (!book.sections.length) throw new BookError("Add a section before you build.", "empty_book");
  const root = await bookRoot(slug);
  await writeEngineProject(book, root);
  return engineJson<BuildResult>(["build", root, "--format", format]);
}

export function doctor(): Promise<Doctor> {
  return engineJson<Doctor>(["doctor"]);
}

export async function outputFile(slug: string, format: "pdf" | "docx"): Promise<{ file: string; name: string }> {
  const entry = await findEntry(slug);
  const book = await loadBook(slug);
  const out = path.join(entry.root, "out");
  const name = `${book.design.basename}.${format}`;
  const file = path.join(out, name);
  if (!file.startsWith(out + path.sep)) throw new BookError("The output path is not valid.", "bad_path");
  await fs.access(file).catch(() => {
    throw new BookError(`There is no ${format.toUpperCase()} yet. Build the book first.`, "not_found");
  });
  return { file, name };
}

export type ExportKind = "book" | "section";
export type ExportFormat = "md" | "engine" | "annotations" | "txt" | "json";

export async function exportDocument(
  slug: string,
  kind: ExportKind,
  format: ExportFormat,
  sectionId?: string,
): Promise<{ filename: string; type: string; content: string }> {
  const book = await loadBook(slug);
  const base = book.design.basename || "book";

  if (kind === "book") {
    if (format === "json") {
      return { filename: `${base}.json`, type: "application/json", content: JSON.stringify(book, null, 2) + "\n" };
    }
    if (format === "txt") return { filename: `${base}.txt`, type: "text/plain", content: bookText(book) };
    if (format === "annotations") {
      return { filename: `${base}.source`, type: "text/plain", content: annotationsSource(book.sections) };
    }
    if (format === "engine") {
      return { filename: `${base}-engine.md`, type: "text/markdown", content: bookEngineMarkdown(book) };
    }
    return { filename: `${base}.md`, type: "text/markdown", content: bookMarkdown(book) };
  }

  const section = book.sections.find((item) => item.id === sectionId);
  if (!section) throw new BookError("That section does not exist.", "not_found");
  const name = (section.title || section.label || "section").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const stem = `${base}-${name || "section"}`;
  if (format === "json") {
    return { filename: `${stem}.json`, type: "application/json", content: JSON.stringify(section, null, 2) + "\n" };
  }
  if (format === "txt") return { filename: `${stem}.txt`, type: "text/plain", content: sectionText(section) };
  if (format === "annotations") {
    return { filename: `${stem}.source`, type: "text/plain", content: annotationsSource([section]) };
  }
  if (format === "engine") {
    return { filename: `${stem}-engine.md`, type: "text/markdown", content: sectionMarkdown(section, 1) };
  }
  return { filename: `${stem}.md`, type: "text/markdown", content: sectionMarkdownForReaders(section) };
}

/** Save the whole book, then write the compiler files as a side effect. */
export async function saveAndSync(slug: string, book: Book): Promise<Book> {
  const saved = await saveBook(slug, book);
  return saved;
}

export function newSectionIds(sections: Section[]): Set<string> {
  return new Set(sections.map((section) => section.id));
}
