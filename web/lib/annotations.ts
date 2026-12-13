// Import an existing @@ annotation manuscript into the JSON model.
// The parser mirrors engine/book_engine/annotations.py so a Rose source
// imports with the same structure the compiler sees.

import { newBlock, newId } from "./ids";
import type { Block, BlockKind, Section, SectionKind } from "./model";

const BLOCK_MARKERS: Record<string, BlockKind> = {
  "@@PROSE": "prose",
  "@@PASSAGE": "prose",
  "@@LONGFORM": "prose",
  "@@JOURNAL": "prose",
  "@@VERSE": "poem",
  "@@POEM": "poem",
  "@@TWOCOL": "twocol",
  "@@QUOTE": "quote",
  "@@VOICE": "voice",
  "@@LIST": "list",
  "@@NUMBERED": "numbered",
  "@@STANZAS": "stanzas",
  "@@HEADING": "heading",
  "@@CLOSING": "heading",
};

const SINGLE: Record<string, SectionKind> = {
  "@@SECTION|": "section",
  "@@SUBHEAD|": "subhead",
  "@@VERSEPART|": "versepart",
  "@@NOTE|": "note",
};

export type ImportResult = {
  sections: Section[];
  warnings: string[];
};

function canonical(kind: BlockKind, text: string): string {
  if (kind === "prose" || kind === "quote" || kind === "voice") {
    return text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .join("\n\n");
  }
  return text;
}

function emptySection(kind: SectionKind, fields: Partial<Section> = {}): Section {
  const now = new Date().toISOString();
  return {
    id: newId("s"),
    kind,
    label: "",
    title: "",
    subtitle: "",
    epigraph: "",
    epigraphSource: "",
    topics: [],
    tags: [],
    blocks: [],
    createdAt: now,
    updatedAt: now,
    ...fields,
  };
}

export function looksLikeAnnotations(text: string): boolean {
  return /^@@(PROLOGUE|CHAPTER|PART|DIVISION|PIECE|PRACTICE)\|/m.test(text);
}

export function parseAnnotations(text: string): ImportResult {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const sections: Section[] = [];
  const warnings: string[] = [];
  let current: Section | null = null;
  let index = 0;

  function push(section: Section): void {
    sections.push(section);
    current = section;
  }

  function readBlock(start: number, marker: string): [string, number] | null {
    const body: string[] = [];
    let cursor = start + 1;
    while (cursor < lines.length && lines[cursor].trim() !== "@@END") {
      body.push(lines[cursor]);
      cursor += 1;
    }
    if (cursor >= lines.length) {
      warnings.push(`${marker} at line ${start + 1} has no @@END.`);
      return null;
    }
    return [body.join("\n").replace(/^\n+|\n+$/g, ""), cursor + 1];
  }

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }

    if (line.startsWith("@@CHAPTER|") || line.startsWith("@@PROLOGUE|")) {
      const parts = line.slice(2).split("|", 4);
      const kind: SectionKind = parts[0] === "PROLOGUE" ? "prologue" : "chapter";
      const section = emptySection(kind, {
        label: parts[1] ?? "",
        title: parts[2] ?? "",
        subtitle: parts[3] ?? "",
      });
      push(section);
      index += 1;
      continue;
    }

    if (line === "@@INTRO") {
      const block = readBlock(index, "@@INTRO");
      if (!block) break;
      const [body, next] = block;
      if (current !== null) {
        (current as Section).blocks.unshift(newBlock("prose", canonical("prose", body)));
      }
      index = next;
      continue;
    }

    if (line.startsWith("@@TOPICS|")) {
      const value = line.slice("@@TOPICS|".length).trim();
      if (current !== null && value) (current as Section).topics.push(value);
      else warnings.push(`@@TOPICS at line ${index + 1} has no text.`);
      index += 1;
      continue;
    }

    if (line.startsWith("@@EPIGRAPH|")) {
      const parts = line.split("|", 3);
      if (current !== null) {
        const section = current as Section;
        section.epigraph = parts[1] ?? "";
        section.epigraphSource = parts[2] ?? "";
      }
      index += 1;
      continue;
    }

    if (line.startsWith("@@DIVISION|") || line.startsWith("@@PART|")) {
      const parts = line.slice(2).split("|");
      push(
        emptySection("part", {
          label: parts[1] ?? "",
          title: parts[2] ?? "",
        }),
      );
      index += 1;
      continue;
    }

    if (line.startsWith("@@PIECE|") || line.startsWith("@@PRACTICE|")) {
      const kind: SectionKind = line.startsWith("@@PIECE|") ? "piece" : "practice";
      push(emptySection(kind, { title: line.split("|").slice(1).join("|").trim() }));
      index += 1;
      continue;
    }

    const singleKey = Object.keys(SINGLE).find((key) => line.startsWith(key));
    if (singleKey) {
      const title = line.split("|").slice(1).join("|").trim();
      const found = SINGLE[singleKey];
      if (current === null || (current as Section).kind === "chapter" || (current as Section).kind === "prologue") {
        push(emptySection(found, { title }));
      } else {
        const section = current as Section;
        section.blocks.push(newBlock("heading", title));
      }
      index += 1;
      continue;
    }

    if (line.startsWith("@@ECHO|")) {
      const block = readBlock(index, "@@ECHO");
      if (!block) break;
      const [body, next] = block;
      if (current !== null) (current as Section).blocks.push(newBlock("prose", canonical("prose", body)));
      index = next;
      continue;
    }

    if (BLOCK_MARKERS[line]) {
      const block = readBlock(index, line);
      if (!block) break;
      const [body, next] = block;
      const kind = BLOCK_MARKERS[line];
      const built: Block = newBlock(kind, canonical(kind, body));
      if (current === null) push(emptySection("section", { blocks: [built] }));
      else (current as Section).blocks.push(built);
      index = next;
      continue;
    }

    if (line === "@@END") {
      index += 1;
      continue;
    }

    warnings.push(`Line ${index + 1} ignored: ${line.slice(0, 60)}`);
    index += 1;
  }

  return { sections, warnings };
}

/** Read a markdown section with `---` frontmatter and `::: kind` fences. */
export function parseMarkdownSection(text: string): Section | null {
  const match = text.match(/^---\s*\n([\s\S]*?)\n---\s*\n?/);
  const meta: Record<string, string | string[]> = {};
  let body = text;
  if (match) {
    body = text.slice(match[0].length);
    let key = "";
    for (const line of match[1].split("\n")) {
      const item = line.match(/^\s*-\s+(.*)$/);
      if (item && key) {
        const existing = meta[key];
        meta[key] = Array.isArray(existing) ? [...existing, item[1]] : [item[1]];
        continue;
      }
      const pair = line.match(/^([A-Za-z_]+):\s*(.*)$/);
      if (!pair) continue;
      key = pair[1];
      let value = pair[2].trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      meta[key] = value;
    }
  }
  const kind = typeof meta.kind === "string" ? meta.kind : "";
  const blocks: Block[] = [];
  for (const fence of body.matchAll(/^:::\s*([a-z]+)\s*\n([\s\S]*?)\n:::[ \t]*$/gm)) {
    const blockKind = fence[1] as BlockKind;
    if (fence[1] === "intro") {
      blocks.unshift(newBlock("prose", fence[2].replace(/\n$/, "")));
      continue;
    }
    const known = ["prose", "poem", "quote", "list", "numbered", "stanzas", "twocol", "voice", "heading"];
    if (!known.includes(blockKind)) continue;
    blocks.push(newBlock(blockKind, fence[2].replace(/\n$/, "")));
  }
  if (!blocks.length && !kind) return null;
  const section = emptySection((kind as SectionKind) || "chapter", {
    label: String(meta.label ?? ""),
    title: String(meta.title ?? ""),
    subtitle: String(meta.subtitle ?? ""),
    epigraph: String(meta.epigraph ?? ""),
    epigraphSource: String(meta.epigraph_source ?? ""),
    topics: Array.isArray(meta.topics) ? meta.topics : [],
    tags: Array.isArray(meta.tags) ? meta.tags : [],
    blocks,
  });
  return section;
}
