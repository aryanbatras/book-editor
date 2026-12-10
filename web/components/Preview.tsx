"use client";

type PreviewBlock = { kind: string; text: string };
type PreviewSection = {
  kind: string;
  label: string;
  title: string;
  subtitle: string;
  intro: string;
  epigraph: string;
  epigraphSource: string;
  topics: string[];
  blocks: PreviewBlock[];
};

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function inline(value: string): string {
  return escapeHtml(value)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
}

function frontmatter(text: string): Record<string, string> {
  const match = text.match(/^---\s*\n([\s\S]*?)\n---/);
  const meta: Record<string, string> = {};
  if (!match) return meta;
  for (const line of match[1].split("\n")) {
    const colon = line.indexOf(":");
    if (colon < 1) continue;
    const key = line.slice(0, colon).trim();
    let value = line.slice(colon + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    meta[key] = value;
  }
  return meta;
}

function blankSection(kind: string, label = "", title = "", subtitle = ""): PreviewSection {
  return {
    kind,
    label,
    title,
    subtitle,
    intro: "",
    epigraph: "",
    epigraphSource: "",
    topics: [],
    blocks: [],
  };
}

function parseMarkdown(text: string): PreviewSection[] {
  const match = text.match(/^---\s*\n([\s\S]*?)\n---\s*\n?/);
  if (!match) return [];
  const meta = frontmatter(text);
  const body = text.slice(match[0].length);
  const section = blankSection(
    meta.kind ?? "section",
    meta.label ?? "",
    meta.title ?? "",
    meta.subtitle ?? "",
  );
  section.epigraph = meta.epigraph ?? "";
  section.epigraphSource = meta.epigraph_source ?? "";
  for (const fence of body.matchAll(/^:::\s*([a-z]+)\s*\n([\s\S]*?)\n:::\s*$/gm)) {
    const kind = fence[1];
    const content = fence[2].replace(/\n$/, "");
    if (kind === "intro") section.intro = content;
    else section.blocks.push({ kind, text: content });
  }
  return [section];
}

function parseAnnotations(text: string): PreviewSection[] {
  const lines = text.split("\n");
  const sections: PreviewSection[] = [];
  const stack: PreviewSection[] = [];
  let target: PreviewBlock | null = null;
  let collecting: string[] = [];
  let introMode = false;

  const active = (): PreviewSection | undefined => stack[stack.length - 1];

  function start(section: PreviewSection) {
    sections.push(section);
    stack.push(section);
  }

  for (const line of lines) {
    if (line.startsWith("@@END")) {
      const body = collecting.join("\n").trim();
      const current = active();
      if (introMode && current) current.intro = body;
      else if (target) target.text = body;
      collecting = [];
      target = null;
      introMode = false;
      continue;
    }
    if (target || introMode) {
      collecting.push(line);
      continue;
    }
    if (line.startsWith("@@CHAPTER|") || line.startsWith("@@PROLOGUE|")) {
      const parts = line.slice(2).split("|");
      start(
        blankSection(parts[0] === "PROLOGUE" ? "prologue" : "chapter", parts[1] ?? "", parts[2] ?? "", parts[3] ?? ""),
      );
    } else if (line.startsWith("@@DIVISION|") || line.startsWith("@@PART|")) {
      const parts = line.slice(2).split("|");
      start(blankSection(parts[0] === "DIVISION" ? "division" : "part", parts[1] ?? "", parts[2] ?? ""));
    } else if (line.startsWith("@@PIECE|") || line.startsWith("@@PRACTICE|")) {
      start(blankSection(line.startsWith("@@PIECE|") ? "piece" : "practice", "", line.split("|").slice(1).join("|")));
    } else if (/^@@(SECTION|SUBHEAD|VERSEPART|NOTE)\|/.test(line)) {
      start(blankSection(line.slice(2).split("|")[0].toLowerCase(), "", line.split("|").slice(1).join("|")));
    } else if (line.startsWith("@@INTRO")) {
      introMode = true;
      collecting = [];
    } else if (line.startsWith("@@TOPICS|") && active()) {
      active()?.topics.push(line.split("|").slice(1).join("|"));
    } else if (line.startsWith("@@EPIGRAPH|") && active()) {
      const parts = line.split("|");
      const current = active();
      if (current) {
        current.epigraph = parts[1] ?? "";
        current.epigraphSource = parts[2] ?? "";
      }
    } else if (line.startsWith("@@ECHO|") && active()) {
      target = { kind: "prose", text: "" };
      active()?.blocks.push(target);
      collecting = [];
    } else if (/^@@(PROSE|PASSAGE|LONGFORM|JOURNAL)$/.test(line) && active()) {
      target = { kind: "prose", text: "" };
      active()?.blocks.push(target);
      collecting = [];
    } else if (/^@@(POEM|VERSE|STANZAS)$/.test(line) && active()) {
      target = { kind: "poem", text: "" };
      active()?.blocks.push(target);
      collecting = [];
    } else if (/^@@(QUOTE|VOICE|LIST|NUMBERED|HEADING|CLOSING|TWOCOL)$/.test(line) && active()) {
      const kind = line.slice(2).toLowerCase();
      target = { kind: kind === "closing" ? "heading" : kind, text: "" };
      active()?.blocks.push(target);
      collecting = [];
    }
  }
  return sections;
}

function renderBlock(block: PreviewBlock, key: number) {
  const html = inline(block.text);
  if (block.kind === "prose") {
    return block.text
      .split(/\n\s*\n/)
      .filter((paragraph) => paragraph.trim())
      .map((paragraph, position) => (
        <p key={`${key}-${position}`} dangerouslySetInnerHTML={{ __html: inline(paragraph) }} />
      ));
  }
  if (block.kind === "poem" || block.kind === "stanzas" || block.kind === "voice") {
    return (
      <div
        className={`preview-poem ${block.kind === "voice" ? "preview-voice" : ""}`}
        dangerouslySetInnerHTML={{ __html: html }}
        key={key}
      />
    );
  }
  if (block.kind === "twocol") {
    return <div className="preview-twocol" dangerouslySetInnerHTML={{ __html: html }} key={key} />;
  }
  if (block.kind === "quote") {
    return <blockquote className="preview-quote" dangerouslySetInnerHTML={{ __html: html }} key={key} />;
  }
  if (block.kind === "list" || block.kind === "numbered") {
    const items = block.text.split("\n").filter((line) => line.trim());
    const List = block.kind === "list" ? "ul" : "ol";
    return (
      <List key={key}>
        {items.map((item, position) => (
          <li key={position} dangerouslySetInnerHTML={{ __html: inline(item) }} />
        ))}
      </List>
    );
  }
  if (block.kind === "heading") {
    return <h3 dangerouslySetInnerHTML={{ __html: html }} key={key} />;
  }
  return <p dangerouslySetInnerHTML={{ __html: html }} key={key} />;
}

export function Preview({ text, format }: { text: string; format: string }) {
  const sections = format === "annotations" ? parseAnnotations(text) : parseMarkdown(text);

  if (!sections.length) {
    return <p className="preview-empty">Nothing to preview yet.</p>;
  }

  return (
    <article className="preview" aria-label="Manuscript preview">
      {sections.map((section, index) => (
        <section className={`preview-section preview-${section.kind}`} key={index}>
          {(section.label || section.title) && (
            <header>
              {section.label && <p className="preview-label">{section.label}</p>}
              {section.title && <h2>{section.title}</h2>}
              {section.subtitle && <p className="preview-subtitle">{section.subtitle}</p>}
            </header>
          )}
          {section.epigraph && (
            <blockquote className="preview-epigraph">
              {section.epigraph}
              {section.epigraphSource && <cite>{section.epigraphSource}</cite>}
            </blockquote>
          )}
          {section.topics.length > 0 && <p className="preview-topics">{section.topics.join(" · ")}</p>}
          {section.intro && <p className="preview-intro">{section.intro}</p>}
          {section.blocks.map(renderBlock)}
        </section>
      ))}
    </article>
  );
}
