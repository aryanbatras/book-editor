// Turn the JSON model into plain files: a Markdown book, a plain text book,
// or the book.yaml + manuscript/ folder that the Python compiler reads.

import { slugify } from "./ids";
import { sectionInfo } from "./model";
import type { Book, Section } from "./model";

function quote(value: string): string {
  return JSON.stringify(value);
}

function yamlScalar(value: boolean | number | string): string {
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "0";
  if (value === "") return "''";
  if (/^[A-Za-z0-9][A-Za-z0-9 ._/-]*$/.test(value) && !/^(true|false|null|yes|no)$/i.test(value)) return value;
  return quote(value);
}

function yamlMap(data: Record<string, unknown>, indent = 0): string[] {
  const pad = " ".repeat(indent);
  const lines: string[] = [];
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      if (!value.length) continue;
      lines.push(`${pad}${key}:`);
      for (const item of value) lines.push(`${pad}  - ${yamlScalar(String(item))}`);
    } else if (typeof value === "object") {
      lines.push(`${pad}${key}:`);
      lines.push(...yamlMap(value as Record<string, unknown>, indent + 2));
    } else {
      lines.push(`${pad}${key}: ${yamlScalar(value as boolean | number | string)}`);
    }
  }
  return lines;
}

export type CoverInfo = { image: string; background: string; ink: string } | null;

export function bookYaml(book: Book, cover: CoverInfo = null): string {
  const design = book.design;
  const data = {
    title: book.title || "Untitled",
    subtitle: book.subtitle,
    author: book.author,
    edition: book.edition,
    language: book.language || "en",
    format: "markdown",
    trim: { width: design.trim.width, height: design.trim.height },
    margins: design.margins,
    typography: design.typography,
    front_matter: design.front_matter,
    ...(cover ? { cover } : {}),
    output: { basename: design.basename || slugify(book.title) },
  };
  return yamlMap(data).join("\n") + "\n";
}

function frontLines(section: Section, order: number): string[] {
  const meta: Record<string, unknown> = {
    kind: sectionInfo(section.kind).engine,
    order,
  };
  for (const key of ["label", "title", "subtitle", "epigraph"] as const) {
    if (section[key]) meta[key] = section[key];
  }
  if (section.epigraphSource) meta.epigraph_source = section.epigraphSource;
  if (section.topics.length) meta.topics = section.topics;
  if (section.tags.length) meta.tags = section.tags;
  return yamlMap(meta);
}

export function sectionFrontmatter(section: Section, order: number): string {
  return `---\n${frontLines(section, order).join("\n")}\n---\n`;
}

/** The block body that both the compiler and an export understand. */
export function sectionBlocks(section: Section): string {
  const parts: string[] = [];
  for (const block of section.blocks) {
    const text = block.text.replace(/\n+$/, "");
    if (!text.trim()) continue;
    const info = block.kind === "code" && block.language ? ` ${block.language}` : "";
    parts.push(`::: ${block.kind}${info}\n${text}\n:::\n`);
  }
  return parts.join("\n");
}

export function sectionMarkdown(section: Section, order: number): string {
  return `${sectionFrontmatter(section, order)}\n${sectionBlocks(section)}`;
}

export function sectionFilename(section: Section, order: number): string {
  const name = section.title || section.label || sectionInfo(section.kind).label;
  return `${String(order).padStart(2, "0")}-${slugify(name, "section")}.md`;
}

/** book.yaml plus one markdown file per section, ready for the compiler. */
export function engineFiles(
  book: Book,
  cover: CoverInfo = null,
): { config: string; files: { name: string; content: string }[] } {
  const used = new Set<string>();
  const files = book.sections.map((section, position) => {
    const order = position + 1;
    let name = sectionFilename(section, order);
    while (used.has(name)) name = name.replace(/\.md$/, `-${used.size}.md`);
    used.add(name);
    return { name, content: sectionMarkdown(section, order) };
  });
  return { config: bookYaml(book, cover), files };
}

function blockToMarkdown(section: Section): string[] {
  const out: string[] = [];
  for (const block of section.blocks) {
    const text = block.text.replace(/\n+$/, "");
    if (!text.trim()) continue;
    switch (block.kind) {
      case "heading":
        out.push(`### ${text.replace(/\n+/g, " ")}`, "");
        break;
      case "list":
        out.push(...text.split("\n").filter(Boolean).map((line) => `- ${line.replace(/^[-*]\s*/, "")}`), "");
        break;
      case "numbered":
        out.push(...text.split("\n").filter(Boolean).map((line, i) => `${i + 1}. ${line.replace(/^\d+[.)]\s*/, "")}`), "");
        break;
      case "quote":
        out.push(...text.split("\n").filter(Boolean).map((line) => `> ${line}`), "");
        break;
      case "poem":
      case "stanzas":
      case "voice":
        out.push(text, "");
        break;
      case "code": {
        const info = block.language || "";
        out.push(`\`\`\`${info}`, text, "\`\`\`", "");
        break;
      }
      default:
        out.push(text, "");
        break;
    }
  }
  return out;
}

export function sectionMarkdownForReaders(section: Section): string {
  const head: string[] = [];
  const title = section.title || section.label || "Untitled";
  head.push(`# ${title}`, "");
  if (section.label && section.title) head.unshift(`*${section.label}*`, "");
  if (section.subtitle) head.push(`*${section.subtitle}*`, "");
  if (section.epigraph) head.push(`> ${section.epigraph}`, section.epigraphSource ? `> — ${section.epigraphSource}` : "", "");
  if (section.topics.length) head.push(section.topics.join(" · "), "");
  return [...head, ...blockToMarkdown(section)].join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

export function bookMarkdown(book: Book): string {
  const parts: string[] = [`# ${book.title || "Untitled"}`, ""];
  if (book.subtitle) parts.push(`## ${book.subtitle}`, "");
  if (book.author) parts.push(`*${book.author}*`, "");
  if (book.edition) parts.push(book.edition, "");
  parts.push("");
  const contents = book.sections.filter((section) => section.title || section.label);
  if (contents.length) {
    parts.push("## Contents", "");
    contents.forEach((section) => {
      const name = section.title && section.label ? `${section.label} — ${section.title}` : section.title || section.label;
      parts.push(`- ${name}`);
    });
    parts.push("");
  }
  for (const section of book.sections) {
    parts.push("---", "", sectionMarkdownForReaders(section).trim(), "");
  }
  return parts.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

export const SECTION_MARKER: Record<string, string> = {
  chapter: "@@CHAPTER",
  prologue: "@@PROLOGUE",
  part: "@@PART",
  piece: "@@PIECE",
  practice: "@@PRACTICE",
  section: "@@SECTION",
  subhead: "@@SUBHEAD",
  versepart: "@@VERSEPART",
  note: "@@NOTE",
};

const BLOCK_MARKER: Record<string, string> = {
  prose: "@@PROSE",
  poem: "@@POEM",
  quote: "@@QUOTE",
  list: "@@LIST",
  numbered: "@@NUMBERED",
  stanzas: "@@STANZAS",
  twocol: "@@TWOCOL",
  voice: "@@VOICE",
  heading: "@@HEADING",
  code: "@@CODE",
};

/** One line only: a title line break becomes a space in the @@ header. */
function oneLine(text: string): string {
  return text.replace(/\s*\n\s*/g, " ");
}

function annotationHead(section: Section): string {
  const engine = sectionInfo(section.kind).engine;
  const title = oneLine(section.title);
  const label = oneLine(section.label);
  const subtitle = oneLine(section.subtitle);
  if (engine === "part" || section.kind === "part") {
    return `@@PART|${label}|${title}`;
  }
  if (engine === "piece") return `@@PIECE|${title}`;
  if (engine === "practice") return `@@PRACTICE|${title}`;
  if (engine === "section") return `@@SECTION|${title}`;
  if (engine === "subhead") return `@@SUBHEAD|${title}`;
  if (engine === "versepart") return `@@VERSEPART|${title}`;
  if (engine === "note") return `@@NOTE|${title}`;
  const marker = section.kind === "prologue" ? "@@PROLOGUE" : "@@CHAPTER";
  return `${marker}|${label}|${title}|${subtitle}`;
}

/** The single-file @@ source that the compiler and the importer both read. */
export function annotationsSource(sections: Section[]): string {
  const out: string[] = [];
  for (const section of sections) {
    out.push(annotationHead(section));
    if (section.epigraph) {
      out.push(`@@EPIGRAPH|${section.epigraph}|${section.epigraphSource}`);
    }
    for (const topic of section.topics) out.push(`@@TOPICS|${topic}`);
    for (const block of section.blocks) {
      const text = block.text.replace(/\n+$/, "");
      if (!text.trim()) continue;
      const marker = BLOCK_MARKER[block.kind] ?? "@@PROSE";
      const head = block.kind === "code" && block.language ? `${marker}|${block.language}` : marker;
      out.push(head, ...(block.kind === "code" ? text.split("\n") : canonLines(block.kind, text)), "@@END", "");
    }
    out.push("");
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

function canonLines(kind: string, text: string): string[] {
  if (kind === "prose" || kind === "quote" || kind === "voice") {
    return text.split(/\n\s*\n/).map((part) => part.replace(/\n/g, " ").trim()).filter(Boolean);
  }
  return text.split("\n");
}

/** Engine-readable Markdown: every section with frontmatter, split by a marker. */
export function bookEngineMarkdown(book: Book): string {
  const parts = book.sections.map((section, index) => sectionMarkdown(section, index + 1).trim());
  return parts.join("\n\n<!-- book-section -->\n\n") + "\n";
}

export function sectionText(section: Section): string {
  const head = section.title || section.label;
  const lines = [head, section.subtitle, section.epigraph].filter(Boolean);
  const body = section.blocks.map((block) => block.text.trim()).filter(Boolean);
  return `${[...lines, "", ...body].join("\n\n").trim()}\n`;
}

export function bookText(book: Book): string {
  const head = [book.title, book.subtitle, book.author, book.edition].filter(Boolean).join("\n");
  const parts = [head, ""];
  for (const section of book.sections) {
    parts.push("", sectionText(section).trim(), "");
  }
  return parts.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}
