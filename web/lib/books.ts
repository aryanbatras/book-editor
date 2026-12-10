import fs from "node:fs/promises";
import path from "node:path";

import { EngineError, engineJson } from "./engine";
import { addProject, findProject, projectRoot, readRegistry, uniqueSlug, type ProjectEntry } from "./registry";

export type Block = { kind: string; text: string };

export type Section = {
  kind: string;
  label: string;
  title: string;
  subtitle: string;
  note: string;
  intro: string;
  epigraph: string;
  source: string;
  order: number;
  tags: string[];
  topics: string[];
  blocks: Block[];
};

export type BookConfig = {
  trim: { width: string; height: string };
  margins: Record<string, string>;
  typography: {
    body_font: string;
    display_font: string;
    body_size: number;
    body_leading: number;
    poem_size: number;
    chapter_opening: string;
  };
  front_matter: Record<string, unknown>;
  output: { basename: string };
  format: string;
};

export type Inspect = {
  root: string;
  format: "markdown" | "annotations";
  book: {
    title: string;
    author: string;
    subtitle: string;
    edition: string;
    language: string;
    format: string;
    config: BookConfig;
    sections: Section[];
  };
  stats: { sections: number; chapters: number; words: number; tags: string[] };
  files: string[];
};

export type SourcePayload = {
  whole: boolean;
  index: number | null;
  kind: string;
  path: string;
  text: string;
};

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

export type BookSummary = {
  slug: string;
  root: string;
  title: string;
  author: string;
  format: string;
  chapters: number;
  words: number;
  error?: string;
};

export async function listBooks(): Promise<BookSummary[]> {
  const entries = await readRegistry();
  const books: BookSummary[] = [];
  for (const entry of entries) {
    try {
      const data = await engineJson<Inspect>(["inspect", entry.root]);
      books.push({
        slug: entry.slug,
        root: entry.root,
        title: data.book.title,
        author: data.book.author,
        format: data.format,
        chapters: data.stats.chapters,
        words: data.stats.words,
      });
    } catch (error) {
      books.push({
        slug: entry.slug,
        root: entry.root,
        title: path.basename(entry.root),
        author: "",
        format: "",
        chapters: 0,
        words: 0,
        error: error instanceof Error ? error.message : "Cannot read this book.",
      });
    }
  }
  return books;
}

export async function loadBook(slug: string): Promise<{ entry: ProjectEntry; data: Inspect }> {
  const entry = await findProject(slug);
  if (!entry) throw new NotFound(`No book is registered as ${slug}.`);
  const data = await engineJson<Inspect>(["inspect", entry.root]);
  return { entry, data };
}

export async function readSource(slug: string, index: number | null): Promise<{ entry: ProjectEntry; data: Inspect; source: SourcePayload }> {
  const { entry, data } = await loadBook(slug);
  const args = ["source", entry.root];
  if (index !== null && index >= 0) args.push("--index", String(index));
  const source = await engineJson<SourcePayload>(args);
  return { entry, data, source };
}

export async function createBook(input: {
  title: string;
  author: string;
  format: "markdown" | "annotations";
}): Promise<string> {
  const title = input.title.trim();
  if (!title) throw new EngineError({ code: "title_required", message: "A title is required." });
  const slug = await uniqueSlug(title);
  const root = path.join(projectRoot, slug);
  await engineJson(["new", root, "--title", title, "--author", input.author.trim(), "--format", input.format]);
  const entry = await addProject(root);
  return entry.slug;
}

export async function importBook(input: {
  source: string;
  title: string;
  author: string;
  format: "markdown" | "annotations";
}): Promise<string> {
  const source = input.source.trim();
  const title = input.title.trim() || "Untitled";
  if (!source) throw new EngineError({ code: "source_required", message: "A source path is required." });
  const expanded = source.startsWith("~") ? path.join(process.env.HOME ?? "", source.slice(1)) : source;
  const resolved = path.resolve(expanded);

  // A project path is registered in place; its files are not copied.
  try {
    const stat = await fs.stat(resolved);
    if (stat.isDirectory()) {
      await fs.access(path.join(resolved, "book.yaml"));
      await engineJson<Inspect>(["inspect", resolved]);
      const entry = await addProject(resolved);
      return entry.slug;
    }
  } catch (error) {
    if (error instanceof EngineError) throw error;
  }

  const slug = await uniqueSlug(title);
  const root = path.join(projectRoot, slug);
  await engineJson([
    "import",
    source,
    root,
    "--title",
    title,
    "--author",
    input.author.trim(),
    "--format",
    input.format,
  ]);
  const entry = await addProject(root);
  return entry.slug;
}

export async function updateConfig(slug: string, changes: Record<string, unknown>): Promise<Inspect> {
  const entry = await findProject(slug);
  if (!entry) throw new NotFound(`No book is registered as ${slug}.`);
  return engineJson<Inspect>(["config", entry.root], JSON.stringify(changes));
}

export async function editTags(
  slug: string,
  index: number,
  change: { add?: string[]; remove?: string[] },
): Promise<SourcePayload> {
  const entry = await findProject(slug);
  if (!entry) throw new NotFound(`No book is registered as ${slug}.`);
  const args = ["tag", entry.root, "--index", String(index)];
  for (const tag of change.add ?? []) args.push("--add", tag);
  for (const tag of change.remove ?? []) args.push("--remove", tag);
  return engineJson<SourcePayload>(args);
}

export async function saveSource(slug: string, index: number | null, text: string): Promise<SourcePayload> {
  const entry = await findProject(slug);
  if (!entry) throw new NotFound(`No book is registered as ${slug}.`);
  const args = ["save", entry.root];
  if (index !== null && index >= 0) args.push("--index", String(index));
  return engineJson<SourcePayload>(args, text);
}

export async function buildBook(slug: string, format: "docx" | "pdf" | "both"): Promise<BuildResult> {
  const entry = await findProject(slug);
  if (!entry) throw new NotFound(`No book is registered as ${slug}.`);
  return engineJson<BuildResult>(["build", entry.root, "--format", format]);
}

export async function doctor(): Promise<Doctor> {
  return engineJson<Doctor>(["doctor"]);
}

export async function outputFile(slug: string, format: "pdf" | "docx"): Promise<{ file: string; name: string }> {
  const { entry, data } = await loadBook(slug);
  const basename = data.book.config.output.basename;
  const out = path.join(entry.root, "out");
  const file = path.join(out, `${basename}.${format}`);
  if (!file.startsWith(out + path.sep)) throw new NotFound("The output path is invalid.");
  await fs.access(file);
  return { file, name: `${basename}.${format}` };
}

export class NotFound extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFound";
  }
}

export function underlying(error: unknown): string {
  if (error instanceof EngineError || error instanceof NotFound) return error.message;
  return error instanceof Error ? error.message : "Unexpected error.";
}
