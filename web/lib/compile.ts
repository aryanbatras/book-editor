import fs from "node:fs/promises";
import path from "node:path";

import { coverPreset } from "./cover";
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
  type CoverInfo,
} from "./format";
import { BookError, bookRoot, findEntry, loadBook, saveBook } from "./store";
import type { Book, Section } from "./model";

export type BuildResult = {
  docx: string;
  pdf: string | null;
  pages: number | null;
  warnings: string[];
  preview?: string[];
  build?: string;
  buildHistory?: BuildRecord[];
};

export type BuildRecord = { name: string; at: string; docx: boolean; pdf: boolean };

export type Doctor = {
  python: string;
  libreoffice: string | null;
  fonts: Record<string, string>;
  pymupdf: string;
  docx: string;
};

/** Copy the chosen cover into the project so the compiler can print it. */
async function placeCover(book: Book, root: string): Promise<CoverInfo> {
  const preset = coverPreset(book.coverPreset);
  const assets = path.join(root, "assets");
  await fs.mkdir(assets, { recursive: true });
  let source: string | null = null;
  let name = "cover.jpg";

  if (book.coverFile) {
    source = path.join(root, path.basename(book.coverFile));
    name = `cover${path.extname(source) || ".jpg"}`;
  } else if (preset) {
    source = path.join(process.cwd(), "public", "covers", `${preset.key}.jpg`);
  }

  if (source) {
    const data = await fs.readFile(source).catch(() => null);
    if (data) {
      await fs.writeFile(path.join(assets, name), data);
      return {
        image: `assets/${name}`,
        background: preset?.bg ?? "#20201f",
        ink: preset?.ink ?? "#fffaf3",
      };
    }
  }

  const palette = preset ? { bg: preset.bg, ink: preset.ink } : null;
  return {
    image: "",
    background: palette?.bg ?? "#c8322a",
    ink: palette?.ink ?? "#fff6f2",
  };
}

async function writeEngineProject(book: Book, root: string): Promise<void> {
  const cover = await placeCover(book, root);
  const { config, files } = engineFiles(book, cover);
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

async function keepBuild(root: string, result: BuildResult): Promise<string> {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const folder = path.join(root, "out", "history", stamp);
  await fs.mkdir(folder, { recursive: true });
  for (const file of [result.docx, result.pdf]) {
    if (!file) continue;
    await fs.copyFile(file, path.join(folder, path.basename(file))).catch(() => null);
  }
  const all = (await fs.readdir(path.join(root, "out", "history"))).sort();
  for (const old of all.slice(0, Math.max(0, all.length - 10))) {
    await fs.rm(path.join(root, "out", "history", old), { recursive: true, force: true });
  }
  return stamp;
}

export async function listBuilds(slug: string): Promise<BuildRecord[]> {
  const root = await bookRoot(slug);
  const folder = path.join(root, "out", "history");
  const names = await fs.readdir(folder).catch(() => [] as string[]);
  const rows: BuildRecord[] = [];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  for (const name of names.sort().reverse().slice(0, 10)) {
    const files = await fs.readdir(path.join(folder, name)).catch(() => [] as string[]);
    const [day = "", clock = ""] = name.split("T");
    const [year = "", month = "", date = ""] = day.split("-");
    rows.push({
      name,
      at: `${date} ${months[Number(month) - 1] ?? month} ${year}, ${clock.slice(0, 2)}:${clock.slice(3, 5)}`,
      docx: files.some((file) => file.endsWith(".docx")),
      pdf: files.some((file) => file.endsWith(".pdf")),
    });
  }
  return rows;
}

export async function buildBook(slug: string, format: "docx" | "pdf" | "both"): Promise<BuildResult> {
  const book = await loadBook(slug);
  if (!book.sections.length) throw new BookError("Add a section before you build.", "empty_book");
  const root = await bookRoot(slug);
  await writeEngineProject(book, root);
  const result = await engineJson<BuildResult>(["build", root, "--format", format]);
  result.build = await keepBuild(root, result);
  result.buildHistory = await listBuilds(slug);
  return result;
}

/** Write an EPUB for readers and Kindle tools. */
export async function epubBook(slug: string): Promise<{ file: string; name: string }> {
  const book = await loadBook(slug);
  if (!book.sections.length) throw new BookError("Add a section before you export.", "empty_book");
  const root = await bookRoot(slug);
  await writeEngineProject(book, root);
  const result = await engineJson<{ epub: string }>(["epub", root]);
  await fs.access(result.epub).catch(() => {
    throw new BookError("The EPUB was not written.", "not_found");
  });
  return { file: result.epub, name: `${book.design.basename || "book"}.epub` };
}

export function doctor(): Promise<Doctor> {
  return engineJson<Doctor>(["doctor"]);
}

export async function outputFile(
  slug: string,
  format: "pdf" | "docx" | "epub",
  build?: string,
): Promise<{ file: string; name: string }> {
  const entry = await findEntry(slug);
  const book = await loadBook(slug);
  const out = path.join(entry.root, "out");
  const name = `${book.design.basename}.${format}`;
  const file = build
    ? path.join(out, "history", path.basename(build), name)
    : path.join(out, name);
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
