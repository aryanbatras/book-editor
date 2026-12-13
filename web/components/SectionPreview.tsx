"use client";

import type { Block, Section } from "@/lib/model";
import { sectionInfo } from "@/lib/model";

function inline(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/&lt;(\/?)(strong|em|u|s)&gt;/g, "<$1$2>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
}

function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/\n\s*\n/)
        .filter((part) => part.trim())
        .map((part, index) => (
          <p key={index} dangerouslySetInnerHTML={{ __html: inline(part) }} />
        ))}
    </>
  );
}

function RenderBlock({ block }: { block: Block }) {
  if (block.kind === "code") {
    return (
      <div className="read-code-wrap">
        {block.language && <span className="read-code-lang">{block.language}</span>}
        <pre className="read-code">
          <code>{block.text.replace(/\n+$/, "")}</code>
        </pre>
      </div>
    );
  }
  const html = inline(block.text);
  if (block.kind === "poem" || block.kind === "stanzas" || block.kind === "voice") {
    return (
      <div
        className={`read-verse ${block.kind === "voice" ? "read-voice" : ""}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }
  if (block.kind === "quote") return <blockquote className="read-quote" dangerouslySetInnerHTML={{ __html: html }} />;
  if (block.kind === "heading") return <h3 className="read-heading" dangerouslySetInnerHTML={{ __html: html }} />;
  if (block.kind === "list" || block.kind === "numbered") {
    const items = block.text.split("\n").filter((line) => line.trim());
    const Tag = block.kind === "list" ? "ul" : "ol";
    return (
      <Tag className="read-list">
        {items.map((item, index) => (
          <li key={index} dangerouslySetInnerHTML={{ __html: inline(item) }} />
        ))}
      </Tag>
    );
  }
  if (block.kind === "twocol") {
    return <div className="read-twocol" dangerouslySetInnerHTML={{ __html: html }} />;
  }
  if (!block.text.trim()) {
    return <p className="read-placeholder">This block is empty. Write here.</p>;
  }
  return <Paragraphs text={block.text} />;
}

export function SectionPreview({ section }: { section: Section }) {
  const info = sectionInfo(section.kind);
  const showOpening = section.kind !== "subhead" && section.kind !== "versepart" && section.kind !== "note";
  const blocks = section.blocks.filter((block) => block.text.trim());

  return (
    <article className={`read read-${section.kind}`}>
      {showOpening && (
        <header className="read-opening">
          {section.label && <p className="read-label">{section.label}</p>}
          {section.title && <h1 className="read-title">{section.title}</h1>}
          {section.subtitle && <p className="read-subtitle">{section.subtitle}</p>}
          {section.epigraph && (
            <blockquote className="read-epigraph">
              {section.epigraph}
              {section.epigraphSource && <cite>{section.epigraphSource}</cite>}
            </blockquote>
          )}
          {section.topics.length > 0 && <p className="read-topics">{section.topics.join(" · ")}</p>}
        </header>
      )}
      {!showOpening && (section.title || section.label) && (
        <h2 className="read-inline-head">{section.title || section.label}</h2>
      )}
      <div className="read-body">
        {blocks.length === 0 && <p className="read-placeholder">This {info.label.toLowerCase()} has no text yet.</p>}
        {blocks.map((block) => (
          <RenderBlock block={block} key={block.id} />
        ))}
      </div>
    </article>
  );
}
