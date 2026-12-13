"use client";

import { useState, type ReactNode } from "react";

import { IconCheck, IconCopy, IconDownload } from "./icons";

type Section = { id: string; title: string; body: string };

function inline(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
}

function renderBody(body: string): ReactNode[] {
  const lines = body.split("\n");
  const out: ReactNode[] = [];
  let paragraph: string[] = [];
  let key = 0;

  function flush(): void {
    if (!paragraph.length) return;
    out.push(
      <p key={key++} dangerouslySetInnerHTML={{ __html: inline(paragraph.join(" ")) }} />,
    );
    paragraph = [];
  }

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trimStart().startsWith("```")) {
      flush();
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].trimStart().startsWith("```")) {
        code.push(lines[index]);
        index += 1;
      }
      out.push(
        <pre className="guide-code" key={key++}>
          <code>{code.join("\n")}</code>
        </pre>,
      );
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    if (line.startsWith("- ")) {
      flush();
      const items: string[] = [];
      let cursor = index;
      while (cursor < lines.length && lines[cursor].startsWith("- ")) {
        items.push(lines[cursor].slice(2));
        cursor += 1;
      }
      out.push(
        <ul className="guide-list" key={key++}>
          {items.map((item, position) => (
            <li key={position} dangerouslySetInnerHTML={{ __html: inline(item) }} />
          ))}
        </ul>,
      );
      index = cursor - 1;
      continue;
    }
    if (/^\d+\.\s/.test(line)) {
      flush();
      const items: string[] = [];
      let cursor = index;
      while (cursor < lines.length && /^\d+\.\s/.test(lines[cursor])) {
        items.push(lines[cursor].replace(/^\d+\.\s/, ""));
        cursor += 1;
      }
      out.push(
        <ol className="guide-list numbered" key={key++}>
          {items.map((item, position) => (
            <li key={position} dangerouslySetInnerHTML={{ __html: inline(item) }} />
          ))}
        </ol>,
      );
      index = cursor - 1;
      continue;
    }
    paragraph.push(line.trim());
  }
  flush();
  return out;
}

function CopyButton({ text, label, primary }: { text: string; label: string; primary?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={`btn ${primary ? "btn-primary" : "btn-quiet"}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          window.setTimeout(() => setDone(false), 1800);
        } catch {
          setDone(false);
        }
      }}
    >
      {done ? <IconCheck size={15} /> : <IconCopy size={15} />}
      {done ? "Copied" : label}
    </button>
  );
}

export function GuideView({ intro, sections, prompt }: { intro: string; sections: Section[]; prompt: string }) {
  return (
    <div className="page">
      <header className="guide-head">
        <div>
          <p className="eyebrow">For AI writers</p>
          <h1>Teach an AI to write the book.</h1>
          <p className="lede">
            Give a model this guide, or just the prompt. It writes one <code>@@</code> file. Import that file and
            the book is here, with parts, chapters, verse, and code in the right place.
          </p>
        </div>
        <div className="guide-actions">
          {prompt && <CopyButton text={prompt} label="Copy the prompt" primary />}
          <CopyButton text={[intro, ...sections.map((section) => `## ${section.title}\n\n${section.body}`)].join("\n\n")} label="Copy the guide" />
          <a className="btn btn-quiet" href="/api/guide?part=full">
            <IconDownload size={15} /> Download
          </a>
        </div>
      </header>

      <div className="guide-layout">
        <nav className="guide-nav" aria-label="Guide contents">
          <p className="eyebrow">Contents</p>
          <ul>
            {sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`}>{section.title}</a>
              </li>
            ))}
          </ul>
          <div className="guide-nav-note">
            <p>The importer reads <code>@@</code> files, Markdown, and folders with a <code>book.yaml</code>.</p>
          </div>
        </nav>

        <article className="guide-doc">
          <p className="guide-intro">{intro}</p>
          {sections.map((section) => (
            <section className="guide-section" id={section.id} key={section.id}>
              <div className="guide-section-head">
                <h2>{section.title}</h2>
                <CopyButton text={section.body} label="Copy" />
              </div>
              <div className="guide-body">{renderBody(section.body)}</div>
            </section>
          ))}
          <div className="guide-end">
            <p>That is everything an AI needs. The rest is your voice.</p>
            <a className="btn btn-primary" href="/">
              Go to the library
            </a>
          </div>
        </article>
      </div>
    </div>
  );
}
